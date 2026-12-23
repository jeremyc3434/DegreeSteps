import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleCommunity } from './community.mjs';

const origin = 'https://degreepath.example';
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const schoolId = 'liberty';
const session = '11111111-1111-4111-8111-111111111111';
const otherSession = '22222222-2222-4222-8222-222222222222';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

class LocalD1 {
  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON');
    this.sqlite.exec(schema);
  }
  prepare(sql) {
    assert.doesNotMatch(sql, /\b(?:CREATE|ALTER|DROP)\b/i, 'Requests must not perform schema DDL');
    const prepared = this.sqlite.prepare(sql);
    return {
      bind: (...args) => ({
        first: async () => prepared.get(...args) || null,
        all: async () => ({ results: prepared.all(...args) }),
        run: async () => ({ meta: { changes: Number(prepared.run(...args).changes) } })
      })
    };
  }
  close() { this.sqlite.close(); }
}

function fixture(t) {
  const DB = new LocalD1();
  t.after(() => DB.close());
  const env = { DB };
  async function call(path, { method = 'GET', body, headers = {}, ua = BROWSER_UA, ip = '203.0.113.10', sessionId = session } = {}) {
    const requestHeaders = { 'User-Agent': ua, 'CF-Connecting-IP': ip, ...headers };
    if (sessionId) requestHeaders['X-School-Vote-Session'] = sessionId;
    if (method !== 'GET') {
      if (!('Origin' in requestHeaders)) requestHeaders.Origin = origin;
      if (!('X-Community-Request' in requestHeaders)) requestHeaders['X-Community-Request'] = '1';
      requestHeaders['Content-Type'] = 'application/json';
    }
    const request = new Request(`${origin}/api/community${path}`, {
      method, headers: requestHeaders, ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const response = await handleCommunity(request, env, {});
    return { status: response.status, body: await response.json(), headers: response.headers };
  }
  return { DB, call };
}

test('anonymous school vote reads start empty and never create members', async t => {
  const { call, DB } = fixture(t);
  const empty = await call(`/school-votes?schoolIds=${schoolId}`);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.items[0], { schoolId, up: 0, down: 0, total: 0, own: null });
  assert.equal(empty.headers.get('Cache-Control'), 'no-store');
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n, 0);
});

test('a browser can recommend, change, and clear a vote without inflating counts', async t => {
  const { call, DB } = fixture(t);
  const first = await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'up' } });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.item.up, 1);
  assert.equal(first.body.item.own, 'up');
  const changed = await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'down' } });
  assert.equal(changed.body.item.up, 0);
  assert.equal(changed.body.item.down, 1);
  assert.equal(changed.body.item.total, 1);
  const cleared = await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'down' } });
  assert.equal(cleared.body.item.total, 0);
  assert.equal(cleared.body.item.own, null);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM school_community_votes').get().n, 0);
  const again = await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'up' } });
  const other = await call('/school-votes', { method: 'POST', sessionId: otherSession, body: { schoolId, vote: 'up' } });
  assert.equal(again.body.item.up, 1);
  assert.equal(other.body.item.up, 2);
});

test('bots, missing user agents, and verified crawlers cannot store votes', async t => {
  const { call, DB } = fixture(t);
  for (const ua of ['', 'Googlebot/2.1', 'curl/8.5.0', 'Mozilla/5.0 HeadlessChrome/131.0.0.0']) {
    const ignored = await call('/school-votes', { method: 'POST', ua, body: { schoolId, vote: 'up' } });
    assert.equal(ignored.status, 200, ua);
    assert.equal(ignored.body.ignored, true, ua);
    assert.equal(ignored.body.item.total, 0, ua);
  }
  const human = await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'up' } });
  assert.equal(human.body.item.up, 1);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM school_community_votes').get().n, 1);
});

test('school votes require a browser session, CSRF, and a real school id, and never require login', async t => {
  const { call } = fixture(t);
  assert.equal((await call('/school-votes', { method: 'POST', sessionId: '', body: { schoolId, vote: 'up' } })).status, 400);
  assert.equal((await call('/school-votes', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: { schoolId, vote: 'up' } })).status, 403);
  assert.equal((await call('/school-votes', { method: 'POST', body: { schoolId: 'Liberty', vote: 'up' } })).status, 400);
  assert.equal((await call('/school-votes', { method: 'POST', body: { schoolId, vote: 'up', userId: 'alice' } })).status, 400);
});

test('school credit-post summaries stay hidden-ready at zero and count only public posted reports', async t => {
  const { call, DB } = fixture(t);
  const empty = await call(`/credit-posts/school?schoolId=${schoolId}`);
  assert.equal(empty.status, 200);
  assert.equal(empty.body.summary.reportCount, 0);
  assert.equal(empty.body.summary.posted, 0);
  DB.sqlite.prepare('INSERT INTO community_users (id, alias, role, created_at, updated_at) VALUES (?,?,?,?,?)').run('alice', 'Alice', 'member', 1, 1);
  DB.sqlite.prepare('INSERT INTO credit_post_reports (id,user_id,school_id,course_key,outcome,term_season,term_year,review_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run('r1', 'alice', schoolId, 'sophia:soph0012', 'posted', 'fall', 2026, 'visible', 1, 1);
  const filled = await call(`/credit-posts/school?schoolId=${schoolId}`);
  assert.equal(filled.body.summary.posted, 1);
  assert.equal(filled.body.summary.reportCount, 1);
});
