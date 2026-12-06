import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const json = async path => JSON.parse(await read(path));
const historicalId = 'curriculum-liberty-accounting-aa-online';
const modelId = historicalId + '-univ104';
const manifest = 'content/research-batches/liberty-accounting-aa-univ104-reviewed-2026-12-06.json';
const document = 'dist/data/curricula/liberty-accounting-aa-univ104.json';
const programKit = 'content/pathway-kits/liberty/programs/accounting-aa-online-univ104.json';

async function retained(source) {
  const body = await read(source.capture);
  const receipt = await json(source.capture.replace(/\.txt$/, '.json'));
  const hash = createHash('sha256').update(body).digest('hex');
  assert.equal(source.captureSha256, hash);
  assert.equal(receipt.sha256, hash);
  assert.equal(receipt.url, source.url);
  assert.equal(receipt.status, 200);
  return body;
}

test('the reviewed Accounting ledger reconciles the 60-credit minimum and 63-credit schedule', async () => {
  const [program, historical, evidence] = await Promise.all([
    json(programKit), json(programKit.replace('-univ104', '')), json(manifest)
  ]);
  const degree = await retained(evidence.sourceDegree);
  assert.match(degree, /Total Hours 60-63/);
  assert.match(degree, /60 Total Hours/);
  assert.match(degree, /25% Of major taken through Liberty University/);
  assert.match(degree, /15 Hours must be completed through Liberty University/);
  assert.equal(historical.modelId, historicalId);
  assert.equal(historical.totalCredits, 60);
  assert(!historical.requirements.some(row => row.id === 'univ-104'));
  assert(historical.requirements.find(row => row.id === 'theo-104').optionRows.includes('christian-leaders-institute-the-101-to-theo-104'));

  const rows = new Map(program.requirements.map(row => [row.id, row]));
  const credits = category => program.requirements.filter(row => row.category === category).reduce((sum, row) => sum + row.credits, 0);
  assert.equal(program.totalCredits, 63);
  assert.equal(credits('general'), 36);
  assert.equal(credits('major'), 27);
  assert.equal(program.modelFields.majorResidencyBasisCredits, 27);
  for (const provider of ['Brightpoint Community College', 'Wytheville Community College']) {
    assert(program.modelFields.defaultProviders.includes(provider));
  }
  assert.equal(program.modelFields.policyEvidence.majorInstitutionFraction.value, 0.25);
  assert.deepEqual(program.modelFields.curriculumSections[0].sharedRequirementIds, ['busi-201']);
  assert.deepEqual(program.modelFields.overlaps, [{requirementId: 'busi-201', alsoSatisfies: 'Information Literacy Elective', creditsCountedOnce: 3}]);
  assert.equal(rows.get('univ-104').institutionalOnly, true);
  assert.equal(rows.get('univ-104').credits, 3);
  assert.equal(rows.get('acct-311').publishedRequirementTitle, 'ACCT Elective');

  const qualifications = rows.get('busi-201').prerequisitePolicy.rule.anyOf;
  assert.deepEqual(qualifications.slice(0, 2).map(item => item.code), ['INFT 110', 'INFT 111']);
  assert.deepEqual(qualifications[2].allOf.map(item => [item.name, item.minimumScore]), [
    ['INFT Excel Test', 5], ['INFT PowerPoint Test', 5], ['INFT Word Test', 5]
  ]);
  for (const [id, dependencies] of [
    ['acct-212', ['acct-211']], ['acct-301', ['acct-211', 'acct-212']], ['acct-302', ['acct-301']],
    ['acct-311', ['acct-212']], ['busi-301', ['busi-105']], ['busi-330', ['busi-105']]
  ]) assert.deepEqual(rows.get(id).prerequisites, dependencies);
});

test('exact Accounting transfer awards and online offerings have separate retained evidence', async () => {
  const evidence = await json(manifest);
  const brightpoint = evidence.placementEvidence.filter(item => item.provider === 'Brightpoint Community College');
  assert.deepEqual(brightpoint.map(item => [item.providerCourseCode, item.receivingCode, item.onlineSectionId, item.startsOn, item.receivingUpper]), [
    ['ACC 211', 'ACCT 211', '25614', '2027-01-13', false],
    ['ACC 212', 'ACCT 212', '34272', '2027-06-16', false],
    ['BUS 240', 'BUSI 301', '25886', '2027-01-13', true]
  ]);
  for (const item of brightpoint) {
    const [award] = JSON.parse(await retained(item.awardSource));
    assert.equal(award.SHBTATC_SBGI_CODE, '005342');
    assert.equal(award.SHBTATC_GROUP, item.providerCourseCode.replace(' ', ''));
    assert.equal(award.INST_CRSE_EQUIV, item.receivingCode.replace(' ', ''));
    assert.deepEqual([award.CREDIT_HRS_LOW, award.CREDIT_HRS_HIGH], ['3', '3']);
    const offering = await retained(item.offeringSource);
    const section = offering.split('\n' + item.onlineSectionId + '\n')[1].split('\n\n')[0];
    assert(section.includes(item.startsOn));
    assert.match(section, /\n3\n[\s\S]+asynchronous/i);
    if (item.providerCourseCode === 'ACC 212') assert.match(offering, /Prerequisite: ACC 211/);
  }

  const informationLiteracy = evidence.placementEvidence.find(item => item.receivingCode === 'BUSI 201');
  for (const source of [informationLiteracy.awardSource, informationLiteracy.alternateTermAwardSource]) {
    const [award] = JSON.parse(await retained(source)).filter(row => row.SHBTATC_GROUP === 'ITE215');
    assert.equal(award.SHBTATC_SBGI_CODE, '005917');
    assert.equal(award.INST_CRSE_EQUIV, 'BUSI201');
    assert.deepEqual([award.CREDIT_HRS_LOW, award.CREDIT_HRS_HIGH], ['3', '3']);
  }
  const wytheville = await retained(informationLiteracy.offeringSource);
  assert.match(wytheville, /48448\nITE 215-95\n3[\s\S]*2027-01-11\nVirtual Location\nER/);
  assert.match(wytheville, /36891\nITE 215-95\n3[\s\S]*2027-05-24\nVirtual Location\nER/);
  assert.match(await retained(informationLiteracy.enrollmentSource), /non.degree|transient/i);

  const marketing = evidence.placementEvidence.find(item => item.receivingCode === 'BUSI 330');
  assert.match(await retained(marketing.awardSource), /SOPH-0085 BUSI2020 Principles of Marketing 3 BUSI 330 Principles of Marketing 3/);
  assert.equal(marketing.awardSource.url, 'https://www.liberty.edu/online/wp-content/uploads/Sophia-Learning-Transfer-Equivalencies.pdf');
  assert.match(await retained(marketing.offeringSource), /15 Challenges.*4 Milestones.*1 Touchstone/);
  assert.match(await retained(marketing.syllabusSource), /upper-division baccalaureate category, 3 semester\s+hours/i);
});

test('published Accounting has one complete reviewed schedule and preserves the prior model', async () => {
  const [curriculum, index, publication, historicalRegistry, evidence, report] = await Promise.all([
    json(document), json('dist/data/baseline-index.json'), json('dist/data/publication-index.json'),
    json('dist/data/curricula/liberty-pathway-kit.json'), json(manifest), json('dist/data/pathway-quality-report.json')
  ]);
  const model = curriculum.models.find(item => item.id === modelId);
  const historical = historicalRegistry.models.find(item => item.id === historicalId);
  const baseline = Object.values(index.baselines).find(item => item.modelId === modelId);
  assert.deepEqual(publication.plans.filter(plan => [historicalId, modelId].includes(plan.modelId)).map(plan => plan.modelId), [modelId]);
  assert.equal(historical.totalCredits, 60);
  assert(!historical.requirements.some(row => row.options.some(option => option.provider === 'Brightpoint Community College')));
  assert.equal(baseline.researchStatus, 'research-ready');
  assert.deepEqual([baseline.summary.totalCredits, baseline.summary.transferCredits, baseline.summary.universityCredits], [63, 39, 24]);
  assert(baseline.rows.every(row => row.status === 'planned'));
  const picks = Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]));
  assert.deepEqual(picks, model.reviewedBaselineChoices.optionSelections);
  assert.deepEqual(picks, evidence.plannedSelections);

  const plan = Planner.generate(model, {providers: model.defaultProviders, allowConditional: false, optionSelections: picks});
  assert.equal(plan.validation.academicCountsValid, true);
  assert.equal(plan.totals.majorInstitutional, 9);
  assert(plan.rows.every(row => row.option.evidence === 'published'));
  assert(!plan.sequence.some(step => step.executionBlocked));
  const stepFor = id => plan.sequence.find(step => step.requirementIds.includes(id));
  assert(stepFor('acct-211').order < stepFor('acct-212').order);
  assert(stepFor('acct-212').order < stepFor('acct-301').order);
  assert(stepFor('acct-301').order < stepFor('acct-302').order);
  assert(stepFor('acct-212').order < stepFor('acct-311').order);
  assert.equal(stepFor('busi-201').provider, 'Wytheville Community College');
  assert.deepEqual(stepFor('busi-201').after, []);
  for (const expected of evidence.placementEvidence) {
    const requirement = model.requirements.find(row => row.id === expected.requirementId);
    const option = requirement.options.find(row => row.id === expected.optionId);
    assert.equal(option.evidence, 'published');
    assert.equal(option.sourceCredits, expected.sourceCredits);
    assert.equal(option.sourceCreditSystem, expected.sourceCreditSystem);
    assert.equal(option.credits, expected.receivingCredits);
    assert.equal(option.receivingCode, expected.receivingCode);
    assert.equal(option.upper, expected.receivingUpper);
    assert.equal(option.sourceUpper, expected.sourceUpper);
    assert.equal(option.preapprovalRequired, true);
    assert.equal(option.degreePlacementEvidence.modelId, modelId);
  }
  const quality = report.programs.find(item => item.modelId === modelId);
  assert.equal(quality.estimates.planning.status, 'partial-range');
});
