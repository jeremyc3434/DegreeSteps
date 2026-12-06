import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const oldId = 'curriculum-liberty-criminal-justice-aa-online';
const id = oldId + '-univ104';
const routeId = 'liberty-catalog-f6de078c6efda116-online-univ104';

test('the new Criminal Justice schedule keeps the old ledger separate and retains the exact prerequisites', async () => {
  const old = await read('content/pathway-kits/liberty/programs/criminal-justice-aa-online.json');
  const reviewed = await read('content/pathway-kits/liberty/programs/criminal-justice-aa-online-univ104.json');
  assert.equal(old.totalCredits, 60);
  assert.deepEqual(old.routeIds, ['liberty-catalog-f6de078c6efda116']);
  assert(!old.requirements.some(row => row.id === 'univ-104'));
  assert.equal(reviewed.modelId, id);
  assert.deepEqual(reviewed.routeIds, [routeId]);
  assert.equal(reviewed.modelFields.minimumDegreeCredits, 60);
  assert.deepEqual(reviewed.modelFields.publishedCreditRange, [60, 63]);
  assert.equal(reviewed.totalCredits, 63);
  assert.equal(reviewed.requirements.reduce((credits, row) => credits + row.credits, 0), 63);
  const rows = new Map(reviewed.requirements.map(row => [row.id, row]));
  assert.equal(rows.get('univ-104').credits, 3);
  assert.deepEqual(rows.get('univ-104').optionRows, []);
  const overlap = reviewed.modelFields.overlaps.find(row => row.requirementId === 'govt-220');
  assert.equal(overlap.alsoSatisfies, 'Cultural Studies Elective');
  assert.equal(overlap.creditsCountedOnce, 3);
  assert.equal(reviewed.modelFields.institutionMinCredits, 15);
  assert.equal(reviewed.modelFields.externalMaxCredits, 45);
  assert.equal(reviewed.modelFields.majorResidencyBasisCredits, 27);
  const major = reviewed.requirements.filter(row => row.category === 'major');
  assert.equal(major.reduce((credits, row) => credits + row.credits, 0), 27);
  assert(major.every(row => row.minimumGrade === 'C'));
  assert.deepEqual(rows.get('govt-220').prerequisites, ['govt-200']);
  for (const code of ['cjus-320', 'cjus-330', 'cjus-340', 'cjus-400']) {
    assert.deepEqual(rows.get(code).prerequisites, ['cjus-200', 'cjus-230']);
  }
  assert.deepEqual(rows.get('cjus-400').prerequisitePolicy.rule.anyOf[1].allOf.map(item => item.code), ['GOVT 200', 'GOVT 346']);
  for (const source of reviewed.sources) {
    const bytes = await readFile(new URL('../' + source.capture, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.captureSha256);
    const receipt = await read(source.capture.replace(/\.txt$/, '.json'));
    assert.equal(receipt.url, source.url);
    assert.equal(receipt.status, 200);
    assert.equal(receipt.sha256, source.captureSha256);
  }
});

test('the reviewed Criminal Justice baseline uses 39 published outside credits and preserves native course sequencing', async () => {
  const publication = await read('dist/data/publication-index.json');
  assert(!publication.plans.some(plan => plan.modelId === oldId));
  assert.deepEqual(publication.plans.find(plan => plan.modelId === id).routeIds, [routeId]);
  const baselineData = await read('dist/data/baseline-index.json');
  const baseline = baselineData.baselines[[id, routeId, 'online'].join('|')];
  assert.equal(baseline.researchStatus, 'research-ready');
  assert.equal(baseline.rows.length, 20);
  assert.equal(baseline.summary.totalCredits, 63);
  assert.equal(baseline.summary.transferCredits, 39);
  assert.equal(baseline.summary.universityCredits, 24);
  assert(baseline.rows.every(row => row.status === 'planned'));
  const {models:[program]} = await read('dist/data/curricula/liberty-criminal-justice-aa-univ104.json');
  const plan = Planner.generate(program, {
    providers: program.defaultProviders,
    allowConditional: false,
    completed: [],
    optionSelections: Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]))
  });
  assert.equal(plan.validation.academicCountsValid, true);
  assert(!plan.sequence.some(step => step.executionBlocked));
  assert.equal(plan.totals.majorInstitutional, 9);
  assert.equal(plan.rows.find(row => row.requirementId === 'univ-104').option.provider, 'University');
  assert.equal(plan.rows.find(row => row.requirementId === 'theo-104').option.provider, 'University');
  const corrections = plan.rows.find(row => row.requirementId === 'cjus-320').option;
  assert.equal(corrections.provider, 'Brightpoint Community College');
  assert.equal(corrections.code, 'ADJ 140');
  assert.equal(corrections.receivingCredits ?? corrections.credits, 3);
  assert.equal(corrections.sourceCredits, 3);
  assert.equal(corrections.minimumTransferGrade, 'C');
  assert.equal(corrections.preapprovalRequired, true);
  for (const [requirementId, provider, code, receivingCode] of [
    ['cjus-330', 'Virginia Western Community College', 'ADJ 120', 'CJUS 330'],
    ['cjus-340', 'Brightpoint Community College', 'ADJ 201', 'CJUS 340']
  ]) {
    const option = plan.rows.find(row => row.requirementId === requirementId).option;
    assert.equal(option.provider, provider);
    assert.equal(option.code, code);
    assert.equal(option.receivingCode, receivingCode);
    assert.equal(option.sourceCredits, 3);
    assert.equal(option.credits, 3);
    assert.equal(option.sourceUpper, false);
    assert.equal(option.upper, true);
    assert.equal(option.minimumTransferGrade, 'C');
    assert.equal(option.preapprovalRequired, true);
  }
});
