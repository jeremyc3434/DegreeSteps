import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { schoolVoteMarkup, creditPostSignalMarkup, planCourseKeys, schoolIdForName } from './scripts/community-signals.mjs';
import { renderSchoolLanding } from './scripts/school-landing.mjs';
import { readFileSync } from 'node:fs';

const Signals = createRequire(import.meta.url)('./dist/community-signals.js');
const Rankings = createRequire(import.meta.url)('./dist/rankings.js');

test('vote and credit-post copy never fabricates counts', () => {
  assert.equal(Signals.voteSummaryText({ up: 0, down: 0 }), 'Be the first student to rate this school');
  assert.equal(Signals.voteSummaryText({ up: 3, down: 1 }), '3 recommend · 1 flags a concern');
  assert.equal(Signals.creditSignalText({ posted: 0 }), '');
  assert.equal(Signals.creditSignalText({ posted: 1 }), '1 student confirmed this credit posted');
  assert.equal(Signals.creditSignalText({ posted: 4 }), '4 students confirmed this credit posted');
  assert.doesNotMatch(Signals.voteSummaryText({ up: 0, down: 0 }), /\b0\b/);
});

test('school and plan markup stay compact until real counts exist', () => {
  const vote = schoolVoteMarkup('liberty');
  assert.match(vote, /Be the first student to rate this school/);
  assert.match(vote, /Recommend/);
  assert.match(vote, /Flag concern/);
  assert.match(vote, /<details class="school-vote-about">/);
  const signal = creditPostSignalMarkup('liberty', ['sophia:soph0012']);
  assert.match(signal, /hidden/);
  assert.doesNotMatch(signal, /0 students/);
  const landing = renderSchoolLanding(JSON.parse(readFileSync(new URL('./content/school-landing/liberty.json', import.meta.url), 'utf8')), {
    asOf: '2026-12-12', schoolId: 'liberty', voteHTML: vote, creditSignalHTML: signal
  });
  assert.match(landing.body, /data-school-vote/);
  assert.match(landing.body, /data-credit-post-signal/);
});

test('rankings cards invite the first vote and keep ratings independent', () => {
  const html = Rankings.renderCard({ id: 'liberty', name: 'Liberty University', city: 'Lynchburg', state: 'VA', rating: { score: 70, coverage: 50, components: [] }, actions: {} }, 0, {});
  assert.match(html, /data-school-vote/);
  assert.match(html, /Be the first student to rate this school/);
  assert.match(html, /70/);
  assert.doesNotMatch(html, /0 recommend/);
});

test('plan course keys stay aligned with Phase 1 posting reports', () => {
  const keys = planCourseKeys({ view: { sections: [{ entries: [{ provider: 'Sophia', code: 'SOPH-0012' }, { provider: 'University', code: 'BUSI 301' }] }] } });
  assert.deepEqual(keys, ['sophia:soph0012']);
  assert.equal(schoolIdForName({ schools: [{ id: 'liberty', name: 'Liberty University' }] }, 'Liberty University'), 'liberty');
});
