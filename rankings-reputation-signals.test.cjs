'use strict';
/* Reputation signals (ownership now; legal records and student discussion later) are context only.
 * These tests pin the owner decision: the signals appear on cards and as filters, and they never change a
 * rating, a rank number or the list order. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const Engine = require('./dist/rankings-engine.js'), UI = require('./dist/rankings.js'), Rep = require('./dist/reputation.js');
const rankings = require('./dist/data/college-rankings.json'), reputation = require('./dist/data/school-reputation.json');
const CONTROL = ['public', 'private-nonprofit', 'private-for-profit'];
const OPTIONS = [
  {level: 'bachelor'}, {level: 'associate'}, {level: 'graduate'}, {level: 'any'},
  {level: 'bachelor', modality: 'online'}, {level: 'bachelor', view: 'campus'}, {level: 'bachelor', view: 'military'},
  {level: 'bachelor', minCoverage: 45}, {level: 'graduate', modality: 'online'}
];
const shape = result => result.items.map(item => [item.id, item.rating.score, item.rating.coverage, item.rating.transferTier, item.position, item.cohortPosition, item.rank]);
const clone = value => JSON.parse(JSON.stringify(value));

test('every ranked college has an IPEDS ownership value that matches the ranking record', () => {
  assert.equal(reputation.affectsRatings, false);
  assert.equal(reputation.schools.length, rankings.schools.length);
  const byId = new Map(reputation.schools.map(entry => [entry.id, entry]));
  for (const school of rankings.schools) {
    const entry = byId.get(school.id);
    assert(entry, `${school.id} has a reputation entry`);
    assert(CONTROL.includes(entry.control.value), `${school.id} has a known IPEDS control value`);
    assert.equal(entry.control.value, school.control, `${school.id} ownership matches the ranking record`);
    assert.deepEqual(entry.control.sourceIds, ['nces-hd2025']);
    assert.equal(entry.unitid, school.unitid);
  }
  const hd = reputation.sources.find(source => source.id === 'nces-hd2025');
  assert(hd && /^https:\/\/nces\.ed\.gov\//.test(hd.url) && hd.checkedOn && hd.sha256, 'The IPEDS directory source keeps its URL, check date and hash');
  const total = Object.values(reputation.summary.control).reduce((a, b) => a + b, 0);
  assert.equal(total, rankings.schools.length);
});

test('the ranking engine never reads reputation signals', () => {
  const source = fs.readFileSync('dist/rankings-engine.js', 'utf8');
  // The explanation text may say a rating is "not ... reputation"; no code may read these properties.
  for (const word of ['control', 'reputation', 'legal', 'legalRecord', 'sentiment', 'ownership']) assert(!new RegExp('(\\.|\\[[\'"])' + word + '\\b').test(source), `rankings-engine.js does not read ${word}`);
  assert(!/for-?profit/i.test(source));
});

test('changing or removing ownership never changes ratings, rank numbers or order', () => {
  const variants = [
    data => data.schools.forEach(school => { delete school.control; }),
    data => data.schools.forEach((school, index) => { school.control = CONTROL[index % 3]; }),
    data => data.schools.forEach(school => { school.control = 'private-for-profit'; school.reputation = {legal: {open: 9}, sentiment: {themes: ['negative']}}; }),
    data => data.schools.forEach(school => { school.control = 'public'; })
  ];
  for (const options of OPTIONS) {
    const baseline = shape(Engine.rank(rankings, options));
    assert(baseline.length > 0);
    for (const mutate of variants) {
      const data = clone(rankings); mutate(data);
      assert.deepEqual(shape(Engine.rank(data, options)), baseline, `Ownership changes leave ${JSON.stringify(options)} unchanged`);
    }
  }
});

test('the ownership filter hides colleges without renumbering the ones that remain', () => {
  const result = Engine.rank(rankings, {level: 'bachelor'});
  const before = new Map(result.items.map(item => [item.id, [item.rank, item.position, item.rating.score]]));
  for (const value of CONTROL) {
    const kept = result.items.filter(item => Rep.controlMatches(item, value));
    assert(kept.length > 0, `${value} has at least one bachelor's college`);
    const order = result.items.map(item => item.id).filter(id => kept.some(item => item.id === id));
    assert.deepEqual(kept.map(item => item.id), order, 'Relative order is preserved');
    for (const item of kept) {
      assert.deepEqual([item.rank, item.position, item.rating.score], before.get(item.id));
      const html = UI.renderCard(item, 0, {});
      assert(html.includes('data-control="' + value + '"'), `${item.id} card shows its ownership`);
      const position = html.match(/class="rankings-position"[^>]*>([^<]*)</)[1];
      assert.equal(position, item.rank == null ? '—' : String(item.rank), 'The card keeps the unfiltered rank number');
    }
  }
  assert.equal(result.items.filter(item => Rep.controlMatches(item, 'any')).length, result.items.length);
});

test('ownership wording is plain, sourced and neutral on cards, dialogs, comparisons and school pages', () => {
  const labels = {'public': 'Public', 'private-nonprofit': 'Private nonprofit', 'private-for-profit': 'Private for-profit'};
  for (const item of Engine.rank(rankings, {level: 'any'}).items) {
    const card = UI.renderCard(item, 0, {});
    assert(card.includes(labels[item.control] + ' <span class="reputation-source-note">(IPEDS 2025)</span>'), `${item.id} card names ownership and the IPEDS year`);
    const dialog = UI.renderEvidence(item, rankings, 'general');
    assert.match(dialog, /<h3>Ownership<\/h3>/);
    assert.match(dialog, /IPEDS 2025 institutional directory/);
    assert.match(dialog, /does not change any rating, rank or list order/);
    assert.match(dialog, /HD2025\.zip/);
    for (const text of [Rep.controlInline(item), Rep.controlDetailHTML(item, rankings, 3)]) assert.doesNotMatch(text, /predatory|avoid|warning|risky|scam|beware|better|worse/i, 'No judgment words');
  }
  const table = UI.comparisonTable(Engine.rank(rankings, {level: 'bachelor'}).items.slice(0, 3), 'general');
  assert.match(table, /Ownership \(IPEDS 2025\)/);
  const wgu = Rep.find(reputation, ['Western Governors University']);
  assert.equal(wgu.id, 'wgu');
  const section = Rep.schoolSectionHTML(wgu, reputation);
  assert.match(section, /Private nonprofit institution/);
  assert.match(section, /IPEDS 2025/);
  assert.match(section, /HD2025\.zip/);
  assert.equal(Rep.controlInfo({control: 'something-else'}).known, false);
  assert.match(Rep.controlInline({}), /Ownership not reported/);
});

test('each established school profile resolves to its ownership entry', () => {
  const insights = require('./dist/data/school-insights.json');
  for (const profile of insights.schools) {
    const entry = Rep.find(reputation, [profile.id, profile.name, profile.shortName]);
    assert(entry, `${profile.id} resolves to a reputation entry`);
    assert(CONTROL.includes(entry.control.value));
  }
});

test('the ownership filter is offered with neutral option names and never as a sort', () => {
  const page = fs.readFileSync('scripts/rankings-page.mjs', 'utf8');
  assert.match(page, /select\('ownership','Ownership \(IPEDS\)',Reputation\.CONTROL_FILTERS\)/);
  assert.deepEqual(Rep.CONTROL_FILTERS.map(([value]) => value), ['any', ...CONTROL]);
  assert.doesNotMatch(page, /\['ownership'|sort.*ownership/i);
});
