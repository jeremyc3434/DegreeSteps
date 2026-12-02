'use strict';
/* Student discussion themes (Reddit, DegreeForum) are context only. Owner decision: shown on cards, in the rating
 * dialog and on school pages and usable as a filter, but never a score and never a change to ratings or order.
 * These tests also pin the evidence rules: 2–5 themes, 2+ different linked threads per theme, short exact quotes,
 * no usernames, a sample size and date range, and an honest caveat. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const Engine = require('./dist/rankings-engine.js'), UI = require('./dist/rankings.js'), Rep = require('./dist/reputation.js');
const rankings = require('./dist/data/college-rankings.json'), reputation = require('./dist/data/school-reputation.json');
const content = require('./content/rankings/reputation/student-sentiment.json');
const OPTIONS = [{level: 'bachelor'}, {level: 'graduate'}, {level: 'any'}, {level: 'bachelor', view: 'campus'}, {level: 'bachelor', view: 'military'}];
const shape = result => result.items.map(item => [item.id, item.rating.score, item.rating.coverage, item.position, item.cohortPosition, item.rank]);
const clone = value => JSON.parse(JSON.stringify(value));
const themed = () => reputation.schools.filter(school => school.sentiment && school.sentiment.state === 'themes');

test('themes are context only and follow the evidence rules', () => {
  assert.equal(content.affectsRatings, false);
  assert.match(content.caveat, /self-selected/);
  assert(themed().length >= 5, 'at least the first batch of colleges has themes');
  for (const school of themed()) {
    const s = school.sentiment;
    assert(s.themes.length >= 2 && s.themes.length <= 5, `${school.id} has 2 to 5 themes`);
    assert(s.threadsReviewed >= 2, `${school.id} states a sample size`);
    assert(s.dateRange && s.dateRange.from <= s.dateRange.to, `${school.id} states a date range`);
    for (const theme of s.themes) {
      assert(['praise', 'concern', 'mixed'].includes(theme.tone));
      assert(new Set(theme.threads.map(thread => thread.url)).size >= 2, `${school.id} ${theme.label} links 2+ threads`);
      for (const thread of theme.threads) {
        assert.match(new URL(thread.url).hostname, /(^|\.)(reddit\.com|degreeforum\.net)$/);
        assert(thread.quote.length <= 220, 'quotes stay short');
        for (const text of [thread.quote, thread.title, theme.label, theme.summary]) {
          assert.doesNotMatch(text, /(^|[\s(])\/?u\/[A-Za-z0-9_-]{3,}/, 'no usernames');
          assert.doesNotMatch(text, /\b\d+(\.\d+)?\s*(\/\s*(5|10|100)|stars?|out of)\b/i, 'no star or numeric scores');
        }
      }
    }
  }
});

test('adding, removing or changing themes never changes ratings, rank numbers or order', () => {
  const variants = [
    data => data.schools.forEach(school => { school.sentiment = {state: 'themes', themes: [{tone: 'concern'}, {tone: 'concern'}]}; }),
    data => data.schools.forEach((school, index) => { school.sentiment = {state: index % 2 ? 'thin' : 'themes'}; }),
    data => data.schools.forEach(school => { delete school.sentiment; })
  ];
  for (const options of OPTIONS) {
    const baseline = shape(Engine.rank(rankings, options));
    for (const mutate of variants) { const data = clone(rankings); mutate(data); assert.deepEqual(shape(Engine.rank(data, options)), baseline); }
  }
  assert.doesNotMatch(fs.readFileSync('dist/rankings-engine.js', 'utf8'), /sentiment|student-sentiment|DegreeReputation/);
});

test('the discussion filter hides colleges without renumbering the ones that remain', () => {
  const result = Engine.rank(rankings, {level: 'bachelor'});
  const before = new Map(result.items.map(item => [item.id, [item.rank, item.position, item.rating.score]]));
  const kept = result.items.filter(item => Rep.sentimentMatches(Rep.find(reputation, [item.id]), 'has-themes'));
  assert(kept.length > 0 && kept.length < result.items.length);
  for (const item of kept) {
    assert.deepEqual([item.rank, item.position, item.rating.score], before.get(item.id));
    const html = UI.renderCard(item, 0, {reputation});
    assert.equal(html.match(/class="rankings-position"[^>]*>([^<]*)</)[1], item.rank == null ? '—' : String(item.rank));
    assert.match(html, /<details class="reputation-sentiment" data-sentiment-state="themes">/, 'collapsed on the card');
  }
  const page = fs.readFileSync('scripts/rankings-page.mjs', 'utf8');
  assert.match(page, /select\('discussion','Student discussion \(Reddit, DegreeForum\)',Reputation\.SENTIMENT_FILTERS\)/);
  assert.doesNotMatch(page, /sort[^;]*sentiment/i, 'discussion is never a sort option');
});

test('cards, dialogs and school pages show the caveat, sample and links but no score; unchecked colleges show nothing', () => {
  const school = themed()[0];
  const html = Rep.sentimentHTML(school, reputation, {compact: true});
  assert.match(html, /self-selected posts, not a survey/);
  assert.match(html, /Sample: \d+ public threads reviewed, dated [A-Z][a-z]+ \d{4} to [A-Z][a-z]+ \d{4}\. Checked [A-Z][a-z]+ \d{1,2}, \d{4}\./);
  assert.match(html, /rel="noopener noreferrer nofollow"/);
  assert.doesNotMatch(html.replace(/<q>[\s\S]*?<\/q>/g, ''), /\b\d+(\.\d+)?\s*\/\s*(5|10)\b|★/);
  assert.match(Rep.schoolSectionHTML(school, reputation), /<h3>What students say online<\/h3>/);
  const unchecked = reputation.schools.find(item => item.sentiment.state === 'not-checked');
  assert.equal(Rep.sentimentHTML(unchecked, reputation), '');
  const thin = Rep.sentimentHTML({sentiment: {state: 'thin', checkedOn: '2026-12-01', threadsReviewed: 1, searched: ['Reddit', 'DegreeForum'], themes: []}}, reputation);
  assert.match(thin, /Not enough discussion found\./);
  assert.match(fs.readFileSync('dist/rankings/methodology/index.html', 'utf8'), /id="student-discussion"/);
});
