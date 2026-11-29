import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {safeResearchToolHref, validateResearchContent} from './public-research.mjs';

const readJSON = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const manifest = validateResearchContent(await readJSON('content/research/reports.json'));
const comparisons = await readJSON('dist/data/cost-comparisons.json');
const Cost = createRequire(import.meta.url)('../dist/cost-engine.js');
const finish = manifest.reports.find(report => report.id === 'thirty-credit-university-finish-costs-2026');
const cbe = manifest.reports.find(report => report.id === 'cbe-billing-periods-2026');
const receipt = await readJSON('content/research/reviews/costs-2026-11-29.json');
const prose = report => [...report.sections.flatMap(section => section.paragraphs), ...report.methods, ...report.limitations].map(item => typeof item === 'string' ? item : item.text).join('\n');
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');

test('published cost data and source references match their dated review receipt', () => {
  assert.equal(receipt.reviewedOn, '2026-11-29');
  assert.equal(receipt.reports.length, 2);
  for (const review of receipt.reports) {
    const report = manifest.reports.find(item => item.id === review.reportId);
    assert(report);
    assert.equal(digest(report.dataset), review.datasetSha256, 'Price, billing-unit, inclusion or scenario changes need an updated factual review.');
    assert.equal(digest(report.sources), review.sourcesSha256, 'The published source versions must match the reviewed evidence.');
    assert.equal(report.dataset.rows.length, review.verifiedScenarioRows);
  }
});

test('remaining-credit scenarios use the flat-rate band or per-credit price that matches each stated load', () => {
  assert(finish);
  assert.equal(finish.findings[0].value, '$0');
  assert.equal(finish.findings[0].unit, 'tuition and listed fees saved');
  assert.equal(finish.dataset.rows.length, 5);
  const tesu = comparisons.entries.find(entry => entry.id === 'tesu-standard');
  assert(tesu);
  for (const row of finish.dataset.rows) {
    let tuition;
    if (row.scenario.startsWith('TESU')) {
      const isNJ = row.scenario.includes('New Jersey');
      const entry = structuredClone(tesu);
      entry.model.termRate = isNJ ? 3595 : 4652;
      entry.model.partTimeRate = isNJ ? 449 : 584;
      const load = row.remainingCredits / 2;
      assert([12,15].includes(load));
      // Financial cross-check only: 96 prior credits require an eligible source mix,
      // and do not change the published calculator's 90-credit scenario limit.
      entry.scenarioTransferLimit = 120 - row.remainingCredits;
      const result = Cost.calculate(entry, {transferUnits:120-row.remainingCredits, unitsPerTerm:load, outsideBudget:0});
      assert.deepEqual(result.afterLoads, [load, load]);
      tuition = result.afterTuition;
      assert.equal(row.standardFees, 50 + 98, 'Application and graduation audit are included once.');
      assert.notEqual(tuition, row.remainingCredits * entry.model.partTimeRate, 'Both 12- and 15-credit loads receive automatic flat-rate tuition.');
      assert.match(row.programSchedule, /January 2027.*May 2027/);
    } else {
      assert(row.scenario.startsWith('UMGC'));
      assert.equal(row.remainingCredits,30);
      const rate = row.scenario.includes('Maryland') ? 337 : 499;
      const result = Cost.calculate({model:{type:'per-credit', rate}, totalUnits:120, scenarioTransferLimit:90, pace:{defaultUnits:15, min:1, max:18}}, {transferUnits:90, unitsPerTerm:15, outsideBudget:0});
      tuition = result.afterTuition;
      assert.equal(row.standardFees, 30 * 15 + 50 + 50, 'Technology is per credit; application and diploma charges are one-time.');
      assert.match(row.programSchedule, /Fall 2026.*Spring 2027/);
    }
    assert.equal(row.tuition, tuition);
    assert.equal(row.modeledSubtotal, tuition + row.standardFees);
    assert(row.excludedCosts.length > 40, 'Unpriced and individual costs remain explicit.');
  }
  assert.deepEqual(finish.dataset.rows.slice(0,2).map(row=>row.remainingCredits),[30,24]);
  assert.equal(finish.dataset.rows[0].modeledSubtotal,finish.dataset.rows[1].modeledSubtotal);
  assert.match(prose(finish), /96.*eligible mix|eligible.*mix.*96/);
  assert.match(prose(finish), /combined limit.*90|90-credit combined noncollegiate cap/);
  assert.equal(tesu.scenarioTransferLimit,90,'An illustrative mixed-source case must not expand the live outside-credit calculator.');
  assert.deepEqual(finish.dataset.rows.map(row => row.modeledSubtotal).sort((a,b) => a-b), [7338, 9452, 9452, 10660, 15520]);
});

test('the UMGC residency comparison holds the credit load and included fees constant', () => {
  const rows = finish.dataset.rows.filter(row => row.scenario.startsWith('UMGC'));
  const md = rows.find(row => row.scenario.includes('Maryland'));
  const nonresident = rows.find(row => row.scenario.includes('out-of-state'));
  assert.equal(nonresident.modeledSubtotal - md.modeledSubtotal, 30 * (499 - 337));
  assert.equal(md.standardFees, nonresident.standardFees);
  assert.match(prose(finish), /residency questionnaire/);
  assert.match(prose(finish), /through UMGC|at UMGC/);
});

test('CBE examples keep billing durations and fee frequency instead of converting credits or predicting completion', () => {
  assert(cbe);
  assert.equal(cbe.findings[0].value, '$1,800');
  assert.equal(cbe.findings[0].unit, 'per UMPI eight-week session', 'The hub price must not look like a complete-degree price.');
  assert.equal(cbe.dataset.rows.length, 6);
  for (const program of ['UMPI', 'WGU']) {
    const rows = cbe.dataset.rows.filter(row => row.scenario.startsWith(program));
    assert.deepEqual(rows.map(row => row.fullPeriods), [1, 2, 3]);
    for (const row of rows) {
      assert.equal(row.billingPeriod, program === 'UMPI' ? '8 weeks' : '6 calendar months');
      assert.equal(row.tuitionPerPeriod, program === 'UMPI' ? 1800 : 3850);
      assert.equal(row.recurringFeesIncludedPerPeriod, program === 'UMPI' ? 0 : 200);
      assert.equal(row.knownOneTimeChargesIncluded, program === 'UMPI' ? 0 : 65);
      assert.equal(row.tuitionAndIncludedFees, row.fullPeriods * (row.tuitionPerPeriod + row.recurringFeesIncludedPerPeriod) + row.knownOneTimeChargesIncluded);
      if (program === 'WGU') {
        assert.match(row.program, /B\.S\. Business Management/);
        assert.doesNotMatch(row.program, /Project Management/);
      }
    }
    assert.equal(rows[2].tuitionAndIncludedFees - rows[1].tuitionAndIncludedFees, program === 'UMPI' ? 1800 : 4050, 'The application charge is not repeated for another term.');
  }
  assert.match(prose(cbe), /fewer than 12/);
  assert.match(prose(cbe), /fees stay full|fees remain at their full amounts/);
  assert.match(prose(cbe), /according to those units|not by months/);
  assert.match(prose(cbe), /no month, workload or credit conversion|do not convert eight weeks to calendar months/);
});

test('unpriced UMPI charges are excluded rather than represented as a verified zero fee schedule', () => {
  const columns = new Map(cbe.dataset.columns.map(column => [column.key, column]));
  assert.match(columns.get('recurringFeesIncludedPerPeriod').label, /included/i);
  assert.equal(columns.has('mandatoryProgramFeesPerPeriod'), false);
  for (const row of cbe.dataset.rows.filter(row => row.scenario.startsWith('UMPI'))) assert.match(row.scope, /unverified graduation charges.*excluded/i);
  assert.match(prose(cbe), /graduation charge.*excludes|graduation charge.*excluded/);
});

test('the WGU price is tied to the current catalog and exact degree instead of a January marketing table', () => {
  const sources = new Map(cbe.sources.map(source => [source.id, source]));
  assert.equal(sources.get('wgu-business-rate').url, 'https://www.wgu.edu/online-business-degrees/business-management-bachelors-program.html');
  assert.equal(sources.get('wgu-current-catalog').url, 'https://www.wgu.edu/about/institutional-catalog.html');
  assert.match(sources.get('wgu-november-2026-billing').url, /2026\/WGU%20Institutional%20Catalog%20-%20November%202026\.pdf$/);
  assert.equal(Object.hasOwn(sources.get('wgu-november-2026-billing'), 'publishedOn'), false, 'A footer copyright date is not a publication date.');
  assert.match(prose(cbe), /rates effective October 1/);
});

test('every research tool link selects a published comparison entry and preserves the tuition-only boundary', () => {
  const entries = new Map(comparisons.entries.map(entry => [entry.id, entry]));
  const links = manifest.reports.flatMap(report => report.toolLinks || []);
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.equal(safeResearchToolHref(link.href), link.href);
    const id = new URL(link.href, 'https://degreesteps.com').searchParams.get('school');
    assert(entries.has(id), 'The contextual link must select a real comparison, not silently use its default.');
    const result = Cost.calculate(entries.get(id), {outsideBudget:0});
    assert.equal(result.afterTotal, result.afterTuition);
    assert.equal(result.scope, 'university-tuition-plus-outside-budget');
  }
  assert.deepEqual(links.map(link => new URL(link.href, 'https://degreesteps.com').searchParams.get('school')), ['tesu-standard', 'umpi-yourpace']);
  assert(links.every(link => !link.href.includes('wgu-project-management')), 'The Business Management research must not present Project Management as the same program.');
});
