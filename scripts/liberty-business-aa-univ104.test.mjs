import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const historicalId = 'curriculum-liberty-business-aa-online';
const reviewedId = historicalId + '-univ104';

test('only the reviewed Business scenario uses Brightpoint BUS 240 for BUSI 301', async () => {
  const curriculum = await read('dist/data/curricula/liberty-business-aa-univ104.json');
  const model = curriculum.models.find(item => item.id === reviewedId);
  const sources = new Map(model.sources.map(item => [item.id, item]));
  const requirement = model.requirements.find(row => row.id === 'busi-301');
  const option = requirement.options.find(row => row.provider === 'Brightpoint Community College');
  assert.equal(option.sourceCredits, 3);
  assert.equal(option.sourceCreditSystem, 'semester');
  assert.equal(option.credits, 3);
  assert.equal(option.creditSystem, 'semester');
  assert.equal(option.creditOrigin, 'institutional');
  assert.equal(option.sourceUpper, false);
  assert.equal(option.upper, true);
  assert.equal(option.preapprovalRequired, true);
  assert.equal(option.minimumTransferGrade, 'C');
  assert.deepEqual(requirement.prerequisites, ['busi-105']);
  assert.equal(option.degreePlacementEvidence.modelId, reviewedId);
  assert.equal(option.degreePlacementEvidence.requirementId, requirement.id);

  async function retained(id) {
    const source = sources.get(id);
    const bytes = await readFile(new URL('../' + source.capture, import.meta.url));
    const digest = createHash('sha256').update(bytes).digest('hex');
    const receipt = await read(source.capture.replace(/\.txt$/, '.json'));
    assert.equal(digest, source.captureSha256);
    assert.equal(receipt.sha256, digest);
    assert.equal(receipt.url, source.url);
    assert.equal(receipt.status, 200);
    return bytes.toString();
  }
  assert.match(await retained('liberty-vccs-bus240-award-20261206'), /BUS 240 Introduction to Business Law 3 BUSI 301 Business Law 3/);
  const offering = await retained('brightpoint-bus240-online-20261206');
  assert.match(offering, /BUS 240 - Introduction to Business Law[\s\S]*\n3 credits\n/);
  assert.match(offering, /Spring 2027 ➜[\s\S]*2027-01-13[\s\S]*no scheduled Zoom or on-campus meetings/);
  assert.match(await retained('liberty-business-aa-63-degree-20261206'), /Total Hours 60-63/);

  const historical = (await read('dist/data/curricula/liberty.json')).models.find(item => item.id === historicalId);
  assert.equal(historical.totalCredits, 60);
  assert(!historical.requirements.some(row => row.id === 'univ-104'));
  assert(!historical.requirements.some(row => row.options.some(item => item.provider === option.provider)));
  assert(historical.unresolved.some(item => item.id === 'liberty-business-aa-online-specific-research-hold-2026-11-25'));
  assert(historical.requirements.find(row => row.id === 'theo-104').options.some(item => item.id === 'liberty-cli-the-101-to-theo-104' && item.evidence === 'conditional'));
});

test('the Business publication contains one complete 63-credit baseline and keeps Brightpoint pricing partial', async () => {
  const [index, publication, quality, curriculum] = await Promise.all([
    read('dist/data/baseline-index.json'),
    read('dist/data/publication-index.json'),
    read('dist/data/pathway-quality-report.json'),
    read('dist/data/curricula/liberty-business-aa-univ104.json')
  ]);
  assert.deepEqual(publication.plans.filter(plan => [historicalId, reviewedId].includes(plan.modelId)).map(plan => plan.modelId), [reviewedId]);
  const baseline = Object.values(index.baselines).find(item => item.modelId === reviewedId);
  assert.equal(baseline.researchStatus, 'research-ready');
  assert.equal(baseline.summary.totalCredits, 63);
  assert.equal(baseline.summary.transferCredits, 39);
  assert.equal(baseline.summary.universityCredits, 24);
  assert(baseline.rows.every(row => row.status === 'planned'));
  assert.equal(baseline.rows.find(row => row.requirementId === 'univ-104').provider, 'University');
  assert.equal(baseline.rows.find(row => row.requirementId === 'busi-301').code, 'BUS 240');
  assert.equal(baseline.rows.find(row => row.requirementId === 'busi-310').code, 'BUS 200');
  assert.equal(baseline.rows.find(row => row.requirementId === 'acct-211').optionId, 'clep-clep-0039');
  assert.equal(baseline.rows.find(row => row.requirementId === 'acct-212').optionId, 'university-acct-212');
  assert.equal(baseline.rows.find(row => row.requirementId === 'busi-300').optionId, 'university-busi-300');
  const model = curriculum.models.find(item => item.id === reviewedId);
  const picks = Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]));
  assert.equal(model.reviewedBaselineChoices.preferForPublication, true);
  assert.deepEqual(picks, model.reviewedBaselineChoices.optionSelections);
  const preferences = {providers: model.defaultProviders, allowConditional: false, completed: []};
  const planned = Planner.generate(model, {...preferences, optionSelections: picks});
  assert.equal(planned.totals.majorInstitutional, 9);
  assert.equal(planned.validation.academicCountsValid, true);
  for (const [requirementId, providerCode, receivingCode, institution] of [
    ['acct-212', 'ACC 212', 'ACCT 212', 'Brightpoint Community College'],
    ['busi-300', 'CST 227', 'BUSI 300', 'Virginia Peninsula Community College'],
    ['busi-310', 'BUS 200', 'BUSI 310', 'Brightpoint Community College']
  ]) {
    const requirement = model.requirements.find(row => row.id === requirementId);
    const option = requirement.options.find(item => item.provider === institution && item.code === providerCode);
    assert.equal(option.evidence, 'published');
    assert.equal(option.sourceCredits, 3);
    assert.equal(option.credits, 3);
    assert.equal(option.receivingCode, receivingCode);
    assert.equal(option.sourceUpper, false);
    assert.equal(option.upper, requirement.upper);
    assert.equal(option.preapprovalRequired, true);
    if (requirementId === 'acct-212') assert(option.conditions.some(condition => condition.includes('ACC 211')));
    const alternate = Planner.generate(model, {...preferences, optionSelections: {
      ...picks, 'busi-310': 'university-busi-310', [requirementId]: option.id
    }});
    assert.equal(alternate.validation.academicCountsValid, true);
    assert.equal(alternate.totals.external, 39);
    assert.equal(alternate.totals.majorInstitutional, 9);
  }
  const report = quality.programs.find(item => item.modelId === reviewedId);
  assert.equal(report.estimates.cost.status, 'partial-estimate');
  assert.equal(report.estimates.planning.status, 'partial-range');
});
