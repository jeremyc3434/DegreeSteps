'use strict';
/* Official legal and regulatory records are context only. These tests pin the owner decision: the record is shown
 * on cards, in the rating dialog and on school pages, and it can filter the list, but it never changes a rating,
 * a rank number or the list order. They also pin the evidence rules for every entry. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const Engine = require('./dist/rankings-engine.js'), UI = require('./dist/rankings.js'), Rep = require('./dist/reputation.js');
const rankings = require('./dist/data/college-rankings.json'), reputation = require('./dist/data/school-reputation.json');
const content = require('./content/rankings/reputation/legal-actions.json');
const STATUSES = ['open', 'settled', 'resolved', 'closed'];
const OPTIONS = [{level: 'bachelor'}, {level: 'associate'}, {level: 'graduate'}, {level: 'any'}, {level: 'bachelor', modality: 'online'}, {level: 'bachelor', view: 'campus'}, {level: 'bachelor', view: 'military'}, {level: 'bachelor', minCoverage: 45}];
const shape = result => result.items.map(item => [item.id, item.rating.score, item.rating.coverage, item.rating.transferTier, item.position, item.cohortPosition, item.rank]);
const clone = value => JSON.parse(JSON.stringify(value));
const entries = () => reputation.schools.flatMap(school => school.legal.entries.map(entry => ({school, entry})));
const JUDGMENT = /predatory|scam|avoid|beware|risky|shady|trustworth|clean record|red flag|stay away|bad actor|fraud/i;

test('every Rankings college has a checked legal and regulatory record', () => {
  assert.equal(content.affectsRatings, false);
  const reviewed = new Set(content.schools.map(school => school.id));
  const counts = {};
  // Colleges added to Rankings after the last check say "Not yet checked" until they are researched.
  const unchecked = reputation.schools.filter(school => !reviewed.has(school.id));
  assert(unchecked.length <= 10, `At most a handful of newly added colleges wait for a check: ${unchecked.map(school => school.id)}`);
  for (const school of unchecked) { assert.equal(school.legal.state, 'not-checked'); counts['not-checked'] = (counts['not-checked'] || 0) + 1; }
  for (const school of reputation.schools.filter(school => reviewed.has(school.id))) {
    assert(['open', 'records', 'none-found'].includes(school.legal.state), `${school.id} was checked`);
    assert.equal(school.legal.checkedOn, content.checkedOn);
    assert(school.legal.sourcesChecked.length >= 5, `${school.id} lists the sources checked`);
    for (const id of school.legal.sourcesChecked) assert(reputation.legal.sources.some(source => source.id === id), `${id} is a described source`);
    assert.equal(school.legal.openCount, school.legal.entries.filter(entry => entry.status === 'open').length);
    if (school.legal.state === 'none-found') assert.equal(school.legal.entries.length, 0);
    counts[school.legal.state] = (counts[school.legal.state] || 0) + 1;
  }
  assert.deepEqual(reputation.summary.legal, counts);
  assert(reputation.legal.exclusions.length >= 5, 'What was left out is stated');
});

test('each entry has a date, agency, plain summary, status, link, quote, access date, hash and recheck date', () => {
  const list = entries();
  assert(list.length >= 30);
  const ids = new Set();
  for (const {school, entry} of list) {
    const where = `${school.id} ${entry.id}`;
    assert(!ids.has(entry.id), `${where} id is unique`); ids.add(entry.id);
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    assert(entry.date >= '2012-01-01', `${where} is inside the stated window`);
    for (const key of ['agency', 'title', 'summary', 'statusDetail', 'sourceTitle', 'quote']) assert(entry[key] && entry[key].trim(), `${where} has ${key}`);
    assert(STATUSES.includes(entry.status), `${where} status`);
    assert.match(new URL(entry.url).protocol, /^https:$/);
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    assert.match(entry.accessed, /^\d{4}-\d{2}-\d{2}$/);
    assert(entry.recheckBy > content.checkedOn, `${where} has a future recheck date`);
    assert(entry.quote.length <= 400, `${where} keeps the quote short`);
    if (entry.status === 'open') assert(!entry.older, 'Open records are never marked older');
    if (entry.older) assert(['settled', 'resolved', 'closed'].includes(entry.status));
  }
});

test('records whose source says there was no admission or finding show that quote', () => {
  const noAdmission = entries().filter(({entry}) => entry.noAdmission);
  assert(noAdmission.length >= 8);
  for (const {entry} of noAdmission) {
    assert.match(entry.admissionQuote || entry.quote, /neither admit nor deny|without admitting or denying|Nothing in this Agreement constitutes an admission|denying any liability or wrongdoing|expressly deny|denied the allegations|no binding or official determination of misconduct/i, `${entry.id} quotes the no-admission language`);
    assert(entry.admission, `${entry.id} says plainly that there was no admission`);
    const html = Rep.legalHTML({legal: {state: 'records', openCount: 0, entries: [entry], sourcesChecked: []}}, reputation, {compact: true});
    assert(html.includes('Admission of wrongdoing:'), `${entry.id} shows the admission note on cards`);
  }
  for (const id of ['liberty', 'uagc', 'university-of-phoenix']) assert(entries().some(({school, entry}) => school.id === id && entry.admissionQuote && /^https:/.test(entry.admissionUrl)), `${id} links the admission language`);
  const sweet = entries().filter(({entry}) => /Sweet v\. Cardona/.test(entry.title));
  assert.deepEqual(sweet.map(({school}) => school.id).sort(), ['capella', 'gcu', 'ipeds-126827', 'ipeds-445027', 'ipeds-454227', 'purdue-global', 'uagc', 'university-of-phoenix', 'walden-university']);
  for (const {entry} of sweet) assert.match(entry.summary, /was not a party to the case/);
  for (const {entry} of sweet) assert.equal(entry.quote, 'Here, there is no binding or official determination of misconduct against the schools.');
  const gcu = entries().filter(({school, entry}) => school.id === 'gcu' && entry.kind === 'regulator');
  assert(gcu.length && gcu.every(({entry}) => /dismissed/i.test(entry.title) && entry.status === 'closed'), 'the dismissed FTC case is shown as dismissed');
  for (const {entry} of entries().filter(({entry}) => entry.status === 'resolved' && entry.kind === 'accreditor' && entry.resolvedOn)) assert.match(entry.statusDetail, /removed|renewed|Accredited|focused monitoring/i, `${entry.id} says how it was resolved`);
});

test('our own wording is plain and neutral; only quoted official text can use stronger words', () => {
  for (const {entry} of entries()) for (const key of ['title', 'summary', 'statusDetail']) assert.doesNotMatch(entry[key], JUDGMENT, `${entry.id} ${key}`);
  for (const school of reputation.schools) {
    const html = Rep.legalHTML(school, reputation, {compact: true}).replace(/<blockquote[\s\S]*?<\/blockquote>/g, '');
    assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), JUDGMENT, `${school.id} card text`);
  }
  assert.doesNotMatch(Rep.LEGAL_CAVEAT, JUDGMENT);
});

test('adding, removing or changing legal records never changes ratings, rank numbers or order', () => {
  const variants = [
    data => data.schools.forEach(school => { school.legal = {state: 'open', openCount: 5, entries: [{status: 'open'}]}; }),
    data => data.schools.forEach((school, index) => { school.legal = index % 2 ? {state: 'none-found'} : {state: 'records'}; school.legalRecord = {open: index}; }),
    data => data.schools.forEach(school => { delete school.legal; })
  ];
  for (const options of OPTIONS) {
    const baseline = shape(Engine.rank(rankings, options));
    for (const mutate of variants) {
      const data = clone(rankings); mutate(data);
      assert.deepEqual(shape(Engine.rank(data, options)), baseline, `Legal records leave ${JSON.stringify(options)} unchanged`);
    }
  }
  const source = fs.readFileSync('dist/rankings-engine.js', 'utf8');
  assert.doesNotMatch(source, /school-reputation|legal-actions|DegreeReputation/);
});

test('the record filter hides colleges without renumbering the ones that remain', () => {
  const result = Engine.rank(rankings, {level: 'bachelor'});
  const before = new Map(result.items.map(item => [item.id, [item.rank, item.position, item.rating.score]]));
  for (const [value] of Rep.LEGAL_FILTERS.filter(([value]) => value !== 'any')) {
    const kept = result.items.filter(item => Rep.legalMatches(Rep.find(reputation, [item.id]), value));
    assert(kept.length > 0 && kept.length < result.items.length, `${value} keeps some, not all, colleges`);
    assert.deepEqual(kept.map(item => item.id), result.items.map(item => item.id).filter(id => kept.some(item => item.id === id)), 'Relative order is preserved');
    for (const item of kept) {
      assert.deepEqual([item.rank, item.position, item.rating.score], before.get(item.id));
      const html = UI.renderCard(item, 0, {reputation});
      const position = html.match(/class="rankings-position"[^>]*>([^<]*)</)[1];
      assert.equal(position, item.rank == null ? '—' : String(item.rank));
      if (value === 'no-open') assert.doesNotMatch(html, /data-status="open"/);
    }
  }
  const page = fs.readFileSync('scripts/rankings-page.mjs', 'utf8');
  assert.match(page, /select\('record','Official legal and regulatory record',Reputation\.LEGAL_FILTERS\)/);
  assert.doesNotMatch(page, /\['record'|sort.*legal/i, 'The record is never a sort option');
});

test('cards show a collapsed record; dialogs and school pages add hashes and the sources checked', () => {
  const items = Engine.rank(rankings, {level: 'any'}).items;
  for (const item of items) {
    const entry = Rep.find(reputation, [item.id]);
    const card = UI.renderCard(item, 0, {reputation});
    if (entry.legal.state === 'not-checked') { assert.doesNotMatch(card, /reputation-legal/); continue; }
    assert.match(card, /<details class="reputation-legal" data-legal-state="(open|records|none-found)"><summary>/, `${item.id} card has a collapsed record`);
    assert.doesNotMatch(card, /<details class="reputation-legal"[^>]* open/);
    assert(card.includes(Rep.legalLabel(entry)));
    if (entry.legal.state === 'none-found') {
      assert.match(card, /None found in checked sources/);
      assert.match(card, /Sources checked/);
      assert.match(card, /does not mean no record exists/);
    }
    for (const record of entry.legal.entries) {
      assert(card.includes('href="' + Rep.esc(new URL(record.url).href) + '"'), `${record.id} links its source`);
      if (record.older) assert.match(card, /Older record/);
    }
    const dialog = UI.renderEvidence(item, rankings, 'general', reputation);
    assert.match(dialog, /<h3>Legal and regulatory record<\/h3>/);
    if (entry.legal.entries.length) assert.match(dialog, /SHA-256 <code>[0-9a-f]{12}…<\/code>/);
    assert.equal(UI.renderCard(item, 0, {}).includes('reputation-legal'), false, 'Without the record file, cards stay as before');
  }
  const phoenix = Rep.schoolSectionHTML(Rep.find(reputation, ['university-of-phoenix']), reputation);
  assert.match(phoenix, /Ownership and public record/);
  assert.match(phoenix, /neither admit nor deny/);
  assert.match(phoenix, /ftc\.gov/);
  const table = UI.comparisonTable(items.slice(0, 3), 'general', reputation);
  assert.match(table, /Official legal and regulatory record/);
  assert.equal(Rep.legalHTML({}, reputation), '', 'Unchecked colleges show nothing on cards');
  assert.equal(Rep.formatDate('2026-06-01'), 'June 1, 2026');
});

test('heightened cash monitoring entries match the latest list and say what the list means', () => {
  const hcm = entries().filter(({entry}) => entry.kind === 'hcm');
  assert(hcm.length >= 10);
  for (const {entry} of hcm) {
    assert.match(entry.url, /^https:\/\/studentaid\.gov\/sites\/default\/files\//);
    assert.match(entry.context, /some of which may be serious and others that may be less troublesome/);
    const level = /Heightened Cash Monitoring 2 \(HCM2\)/.test(entry.title) ? /Under HCM2, the college no longer receives aid in advance; after it pays students from its own money, it must send the Department a reimbursement request/ : /Under HCM1, the college pays aid to students from its own money first/;
    assert.match(entry.summary, /^Heightened Cash Monitoring \(HCM\) is extra oversight of how a college receives federal student aid\. /);
    assert.match(entry.summary, level);
    if (entry.status === 'open') assert.match(entry.statusDetail, /On the June 1, 2026 list/);
    else assert.match(entry.statusDetail, /Not on the June 1, 2026 list/);
  }
});
