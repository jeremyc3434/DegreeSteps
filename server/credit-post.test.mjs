import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleCommunity } from './community.mjs';

const origin = 'https://degreepath.example';
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const schoolId = 'liberty';
const courseKey = 'sophia:soph0012';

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
  async batch(statements) {
    this.sqlite.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  close() { this.sqlite.close(); }
}

function fixture(t, environment = {}) {
  const DB = new LocalD1();
  t.after(() => DB.close());
  const env = { DB, COMMUNITY_ADMIN_EMAIL: 'owner@example.org', ...environment };
  async function call(path, { method = 'GET', user, email, body, headers = {} } = {}) {
    const requestHeaders = { ...headers };
    if (user) requestHeaders['oai-authenticated-user-id'] = user;
    if (email) requestHeaders['oai-authenticated-user-email'] = email;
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
  return { DB, env, call };
}

const payload = (overrides = {}) => ({
  schoolId, courseKey, outcome: 'posted', termSeason: 'fall', termYear: 2026, ...overrides
});

test('anonymous posting-report reads start empty and do not create members', async t => {
  const { call, DB } = fixture(t);
  const empty = await call(`/credit-posts?schoolId=${schoolId}&courseKey=${encodeURIComponent(courseKey)}`);
  assert.equal(empty.status, 200);
  assert.equal(empty.body.summary.reportCount, 0);
  assert.equal(empty.body.own, null);
  assert.equal(empty.headers.get('Cache-Control'), 'no-store');
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n, 0);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_evidence').get().n, 0);
});

test('posting reports require sign-in, CSRF, and strict public fields', async t => {
  const { call } = fixture(t);
  assert.equal((await call('/credit-posts', { method: 'POST', body: payload() })).status, 401);
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', headers: { Origin: 'https://evil.example' }, body: payload() })).status, 403);
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', body: { ...payload(), transcript: 'private' } })).status, 400);
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', body: payload({ outcome: 'success' }) })).status, 400);
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', body: payload({ termSeason: 'winter' }) })).status, 400);
  assert.equal((await call('/credit-posts?schoolId=Liberty&courseKey=sophia:soph0012')).status, 400);
});

test('one account upserts a single posting report and public summaries stay uncached', async t => {
  const { call, DB } = fixture(t);
  const first = await call('/credit-posts', { method: 'POST', user: 'alice', body: payload({ note: 'Posted after the fall evaluation.' }) });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.own.outcome, 'posted');
  assert.equal(first.body.summary.reportCount, 1);
  assert.equal(first.body.summary.posted, 1);
  const updated = await call('/credit-posts', { method: 'POST', user: 'alice', body: payload({ outcome: 'partial', termSeason: 'spring', note: 'Only some credits posted.' }) });
  assert.equal(updated.status, 201);
  assert.equal(updated.body.own.outcome, 'partial');
  assert.equal(updated.body.summary.reportCount, 1);
  assert.equal(updated.body.summary.partial, 1);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM credit_post_reports').get().n, 1);
  const bob = await call('/credit-posts', { method: 'POST', user: 'bob', body: payload() });
  assert.equal(bob.body.summary.reportCount, 2);
  const course = await call(`/credit-posts/course?courseKey=${encodeURIComponent(courseKey)}`);
  assert.equal(course.status, 200);
  assert.equal(course.body.items[0].summary.reportCount, 2);
  const batch = await call(`/credit-posts/batch?schoolId=${schoolId}&courseKeys=${encodeURIComponent(courseKey)}`);
  assert.equal(batch.body.items[0].summary.posted, 1);
  assert.equal(batch.body.items[0].summary.partial, 1);
  assert.doesNotMatch(JSON.stringify(course.body), /alice|bob|@/);
});

test('flag-to-hide removes a report from public counts until a moderator restores it', async t => {
  const { call } = fixture(t);
  await call('/session', { user: 'owner', email: 'owner@example.org' });
  const created = await call('/credit-posts', { method: 'POST', user: 'alice', body: payload() });
  const reportId = created.body.own.id;
  assert.equal((await call(`/credit-posts/${reportId}/flags`, { method: 'POST', user: 'alice', body: { reason: 'This is my own report.' } })).status, 403);
  assert.equal((await call(`/credit-posts/${reportId}/flags`, { method: 'POST', user: 'bob', body: { reason: 'The term does not match the public evaluation.' } })).status, 201);
  const hidden = await call(`/credit-posts?schoolId=${schoolId}&courseKey=${encodeURIComponent(courseKey)}`);
  assert.equal(hidden.body.summary.reportCount, 0);
  assert.equal((await call('/moderation/credit-posts')).status, 401);
  assert.equal((await call('/moderation/credit-posts', { user: 'bob' })).status, 403);
  const queue = await call('/moderation/credit-posts', { user: 'owner' });
  assert.equal(queue.status, 200);
  assert.equal(queue.body.items.length, 1);
  assert.equal(queue.body.items[0].flagCount, 1);
  assert.equal((await call(`/credit-posts/${reportId}/review`, { method: 'PATCH', user: 'owner', body: { status: 'visible' } })).status, 200);
  const restored = await call(`/credit-posts?schoolId=${schoolId}&courseKey=${encodeURIComponent(courseKey)}`);
  assert.equal(restored.body.summary.reportCount, 1);
  await call(`/credit-posts/${reportId}/flags`, { method: 'POST', user: 'carol', body: { reason: 'Please hide this posting report.' } });
  assert.equal((await call(`/credit-posts/${reportId}/review`, { method: 'PATCH', user: 'owner', body: { status: 'hidden' } })).status, 200);
  assert.equal((await call(`/credit-posts?schoolId=${schoolId}&courseKey=${encodeURIComponent(courseKey)}`)).body.summary.reportCount, 0);
});

test('credit-post writes use the 12/hour credit_post limit and never write evidence or planner tables', async t => {
  const { call, DB } = fixture(t);
  await call('/session', { user: 'alice' });
  const bucket = Math.floor(Date.now() / 3600000) * 3600000;
  DB.sqlite.prepare('INSERT INTO community_rate_limits (user_id,action,window_start,count) VALUES (?,?,?,?)').run('alice', 'credit_post', bucket, 12);
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', body: payload() })).status, 429);
  DB.sqlite.prepare('UPDATE community_rate_limits SET window_start=? WHERE user_id=? AND action=?').run(bucket - 3600000, 'alice', 'credit_post');
  assert.equal((await call('/credit-posts', { method: 'POST', user: 'alice', body: payload() })).status, 201);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_evidence').get().n, 0);
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='community_evidence'").get().n, 1);
});

test('authors can delete their posting report and official evidence status stays independent', async t => {
  const { call, DB } = fixture(t);
  const created = await call('/credit-posts', { method: 'POST', user: 'alice', body: payload() });
  assert.equal((await call(`/credit-posts/${created.body.own.id}`, { method: 'DELETE', user: 'bob' })).status, 403);
  assert.equal((await call(`/credit-posts/${created.body.own.id}`, { method: 'DELETE', user: 'alice' })).status, 200);
  assert.equal((await call(`/credit-posts?schoolId=${schoolId}&courseKey=${encodeURIComponent(courseKey)}`)).body.summary.reportCount, 0);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_evidence WHERE deleted_at IS NULL').get().n, 0);
});
