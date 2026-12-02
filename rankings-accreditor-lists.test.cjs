'use strict';
/* Every Rankings college is checked against its own regional accreditor's current public list of institutions on
 * warning, probation, notice or show cause, not only against the Department of Education export (DAPIP), which lags
 * and relabels some actions (it listed Sullivan University's SACSCOC warning as "Heightened Monitoring"). The captures
 * live in content/rankings/reputation/accreditor-captures/; scripts/research/build-legal-record.py reads them. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto'), path = require('node:path');
const DIR = path.join(__dirname, 'content/rankings/reputation/accreditor-captures');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const lists = JSON.parse(fs.readFileSync(path.join(DIR, 'lists.json'), 'utf8'));
const content = require('./content/rankings/reputation/legal-actions.json');
const rankings = require('./dist/data/college-rankings.json'), reputation = require('./dist/data/school-reputation.json');
const read = file => fs.readFileSync(path.join(DIR, file), 'utf8');
const flat = text => text.replace(/[#\-:;|]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const norm = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\b(the|of|at|in)\b/g, ' ').replace(/\s+/g, ' ').trim();
const FLAGGED = ['warning', 'probation', 'show-cause', 'on-notice', 'notice-of-concern', 'designation', 'adverse'];
const CODES = {'Southern Association of Colleges and Schools Commission on Colleges (SACSCOC)': 'SACSCOC', 'New England Commission of Higher Education (NECHE)': 'NECHE', 'Middle States Commission on Higher Education (MSCHE)': 'MSCHE', 'WASC Senior College and University Commission (WSCUC)': 'WSCUC', 'Higher Learning Commission (HLC)': 'HLC', 'Northwest Commission on Colleges and Universities (NWCCU)': 'NWCCU'};

test('each capture has a URL, accessed date, quote found in the text and a hash that matches the file', () => {
  assert(manifest.captures.length >= 14);
  const agencies = new Set(manifest.captures.map(capture => capture.agency));
  for (const code of ['SACSCOC', 'HLC', 'MSCHE', 'NECHE', 'NWCCU', 'WSCUC', 'ACCJC']) assert(agencies.has(code), `${code} list is captured`);
  for (const capture of manifest.captures) {
    const text = read(capture.file);
    assert.equal(crypto.createHash('sha256').update(text).digest('hex'), capture.textSha256, `${capture.file} hash`);
    assert(/^https:\/\//.test(capture.url) && !/[@]/.test(capture.url), `${capture.file} URL`);
    assert(/^\d{4}-\d{2}-\d{2}$/.test(capture.accessed), `${capture.file} accessed date`);
    assert(capture.title && capture.hashBasis && capture.asOf, `${capture.file} describes itself`);
    assert(flat(text).includes(flat(capture.quote)), `${capture.file} quote is in the capture`);
    if (capture.originalFile) assert(/^[0-9a-f]{64}$/.test(capture.originalSha256), `${capture.file} keeps the hash of the downloaded original`);
    else assert(/Text capture/.test(capture.hashBasis), `${capture.file} without an original says it is a text capture`);
  }
  const published = content.sources.accreditor.captures;
  assert.deepEqual(published.map(capture => [capture.file, capture.textSha256, capture.originalSha256, capture.url]), manifest.captures.map(capture => [capture.file, capture.textSha256, capture.originalSha256, capture.url]), 'the published source lists the same captures');
});

test('every reviewed Rankings college lists the accreditor lists among the sources checked', () => {
  const reviewed = new Set(content.schools.map(school => school.id));
  // A college added after this check says "Not yet checked" (at most a handful, as in rankings-legal-record.test.cjs) until it is researched.
  for (const school of reputation.schools.filter(school => !reviewed.has(school.id))) assert.equal(school.legal.state, 'not-checked');
  for (const school of reputation.schools.filter(school => reviewed.has(school.id))) assert(school.legal.sourcesChecked.includes('accreditor'), `${school.id} was checked against its accreditor's list`);
  const covered = new Set(manifest.captures.map(capture => capture.agency));
  for (const school of rankings.schools) for (const agency of school.accreditation.agencies) assert(covered.has(agency.code), `${school.id}: no captured list for ${agency.code}`);
});

test('the parsed lists match what the capture text says (guards against a parser that skips rows)', () => {
  const sacscoc = read('sacscoc-roll-2026-10-29.txt').split('\n');
  const rows = sacscoc.filter(line => /^ ?\S.*, [A-Z]{2}\s{2,}/.test(line));
  const warnings = rows.filter(line => /,\s+[A-Z]{2}\s{2,}Warning\b/.test(line)).length;
  const goodCause = sacscoc.filter(line => /^\s+Good Cause\s*$/.test(line)).length;
  const parsed = kind => lists.entries.filter(entry => entry.agency === 'SACSCOC' && entry.kind === kind).length;
  assert(rows.length > 700, 'the roll was read');
  assert.equal(parsed('warning'), warnings, 'every SACSCOC Warning row is parsed');
  assert.equal(parsed('probation'), goodCause + sacscoc.filter(line => /,\s+[A-Z]{2}\s{2,}Probation\b/.test(line)).length, 'every SACSCOC Probation row is parsed');
  const hlc = read('hlc-public-disclosure-notices.txt');
  const section = name => (hlc.split(`#### ${name}`)[1] || '').split('####')[0].split('\n').filter(line => line.startsWith('- ')).length;
  for (const [kind, name] of [['on-notice', 'On Notice'], ['probation', 'On Probation'], ['show-cause', 'Show-Cause Order']]) assert.equal(lists.entries.filter(entry => entry.agency === 'HLC' && entry.kind === kind).length, section(name), `HLC ${name}`);
  const msche = read('msche-noncompliance.txt');
  const mscheBlock = msche.slice(msche.indexOf('Non-Compliance Warning\n'), msche.indexOf('Recent Meetings')).split('\n').map(line => line.trim()).filter(Boolean);
  assert.equal(lists.entries.filter(entry => entry.agency === 'MSCHE').length, mscheBlock.filter(line => !/^(Non-Compliance (Warning|Probation|Show Cause)|Adverse Action)$/.test(line)).length, 'every MSCHE row is parsed');
  for (const entry of lists.entries) assert(flat(read(entry.capture)).includes(flat(entry.name)), `${entry.agency} ${entry.name} appears in ${entry.capture}`);
});

test('a Rankings college that an accreditor lists as flagged has an open accreditor record that cites that accreditor', () => {
  const byId = new Map(reputation.schools.map(school => [school.id, school]));
  const independent = new Map();
  for (const school of rankings.schools) for (const name of [school.name, ...(school.aliases || []).filter(alias => typeof alias === 'string')]) independent.set(norm(name), school.id);
  let flagged = 0;
  for (const entry of lists.entries) {
    const byName = independent.get(norm(entry.name));
    if (byName) assert.equal(entry.matchedSchool, byName, `${entry.agency} ${entry.name}: the generator matched the same college by name`);
    if (!entry.matchedSchool || !FLAGGED.includes(entry.kind)) continue;
    flagged += 1;
    const school = byId.get(entry.matchedSchool);
    assert(school, `${entry.name} is in Rankings`);
    const open = school.legal.entries.filter(item => item.kind === 'accreditor' && item.status === 'open' && CODES[item.agency] === entry.agency);
    assert(open.length >= 1, `${school.id} (${entry.name}) is ${entry.label} on ${entry.agency}'s list and needs an open record`);
  }
  assert(flagged >= 6, 'the known flagged colleges are all matched');
  const sullivan = lists.entries.find(entry => entry.name === 'Sullivan University');
  assert.equal(sullivan.matchedSchool, 'ipeds-157793'); assert.equal(sullivan.kind, 'warning');
  const sou = byId.get('ipeds-210146').legal.entries.find(item => item.kind === 'accreditor' && item.status === 'open');
  assert(/probation/i.test(sou.title));
});

test('an open accreditor record must be backed by the accreditor\'s own current list', () => {
  const flagged = new Set(lists.entries.filter(entry => entry.matchedSchool && FLAGGED.includes(entry.kind)).map(entry => `${entry.matchedSchool}|${entry.agency}`));
  for (const school of reputation.schools) for (const item of school.legal.entries.filter(item => item.kind === 'accreditor' && item.status === 'open')) {
    assert(flagged.has(`${school.id}|${CODES[item.agency]}`), `${school.id} has an open accreditor record that is not on ${item.agency}'s current list`);
  }
});
