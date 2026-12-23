import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const json = async path => JSON.parse(await read(path));
const hash = data => createHash('sha256').update(data).digest('hex');
const review = await json('content/research-batches/liberty-vccs-placements-2026-12-13.json');
const kit = 'content/pathway-kits/liberty/';
const healthId = 'curriculum-liberty-healthcare-administration-bs-online';
const businessId = 'curriculum-liberty-business-aa-online-univ104';
const wytheville = 'liberty-wytheville-ite-215-busi-201';

async function retained(source) {
  const text = await read(source.capture);
  const receipt = await json(source.capture.replace(/\.txt$/, '.json'));
  assert.equal(receipt.status, 200);
  assert.equal(receipt.url, source.url);
  assert.equal(receipt.sha256, hash(text));
  assert.equal(receipt.sha256, source.captureSha256);
  return text;
}

test('each Liberty placement matches its own named requirement, award and online section', async () => {
  const school = await json(kit + 'school.json');
  const providers = await Promise.all(['brightpoint-community-college', 'wytheville-community-college']
    .map(name => json('content/pathway-kits/providers/' + name + '.json')));
  const {equivalencies} = await json(kit + 'equivalencies.json');
  const added = equivalencies.filter(row => row.mappingReviewId === review.id);
  assert.deepEqual(added.map(row => row.id).sort(), review.placements.flatMap(p => p.equivalencies).sort());
  const sources = new Map([...school.sources, ...providers.flatMap(item => item.sources)].map(s => [s.id, s]));
  const policy = await retained(sources.get(review.policySourceId));
  assert.match(policy, /submit a Future Course Request to guarantee transferability/);
  assert.match(policy, /Grades: Grade of ‘C-‘ or higher/);
  for (const scope of review.placements) {
    const program = await json(kit + 'programs/' + scope.slug + '.json');
    for (const source of program.sources) sources.set(source.id, source);
    const degree = sources.get(scope.degreeSourceId);
    assert.equal(degree.checked, scope.degreeCheckedOn);
    if (program.modelId === healthId) {
      const data = await read(scope.snapshot);
      assert.equal(hash(data), scope.snapshotSha256);
      const snapshot = JSON.parse(data);
      assert.equal(snapshot.sourceUrl, degree.url);
      assert.equal(snapshot.catalog, review.catalogYear);
      assert.deepEqual([snapshot.foundations[0], ...snapshot.majorCore.slice(0, 2)].map(([code,, credits]) => [code, credits]),
        [['BUSI 201', 3], ['ACCT 211', 3], ['ACCT 212', 3]]);
    } else {
      assert.equal(program.modelId, businessId);
      const curriculum = await retained(degree);
      assert.match(curriculum, /BUSI 201 Intermediate Business Computer Applications 1 3/);
      assert.match(curriculum, /25% Of major taken through Liberty University/);
    }
    for (const id of scope.equivalencies) {
      const row = added.find(item => item.id === id);
      const expected = review.awards.find(item => item.course === row.code);
      assert.deepEqual(row.scope, {programs: [scope.slug], catalogs: [program.catalog], levels: [program.level], modalities: ['online']});
      assert.equal(row.mappingChecked, review.awardsCheckedOn);
      assert.equal(row.extra.eligibilityReview.individualApproval, false);
      assert.equal(row.extra.preapprovalRequired, true);
      assert.equal(row.extra.degreePlacementEvidence.modelId, program.modelId);
      assert.deepEqual(row.extra.degreePlacementEvidence.sourceIds, [degree.id]);
      assert.equal(row.mappingEvidence.modelId, program.modelId);
      assert.equal(row.receivingCode, expected.receiving);
      assert.deepEqual(row.mappingEvidence.sourceIds.map(key => new URL(sources.get(key).url).searchParams.get('term')), expected.calculatorTerms);
      for (const key of row.mappingEvidence.sourceIds) {
        const source = sources.get(key);
        assert.equal(new URL(source.url).hostname, 'webapi.liberty.edu');
        assert.equal(source.checked, review.awardsCheckedOn);
        const matches = JSON.parse(await retained(source)).filter(item => item.SHBTATC_GROUP === row.code.replace(' ', ''));
        assert.equal(matches.length, 1);
        const [award] = matches;
        assert.equal(award.SHBTATC_SBGI_CODE, expected.institution);
        assert.equal(award.STVLEVL_DESC, 'Undergraduate');
        assert.equal(award.INST_CRSE_EQUIV, expected.receiving.replace(' ', ''));
        assert.deepEqual([award.CREDIT_HRS_LOW, award.CREDIT_HRS_HIGH], ['3', '3']);
      }
      assert(row.extra.eligibilityReview.sourceIds.includes(expected.offeringSourceId));
      const offering = await retained(sources.get(expected.offeringSourceId));
      for (const [section, date] of Object.entries(expected.onlineSections)) {
        const lines = offering.split('\n' + section + '\n')[1].split('\n');
        assert(lines[0].startsWith(expected.course + '-'));
        assert.equal(lines[1], '3');
        const start = lines.findIndex(line => /^\d{4}-\d{2}-\d{2}$/.test(line));
        assert([3, 4].includes(start));
        assert.equal(lines[start], date);
        assert.match(lines[start + 1], /Virtual/);
      }
      if (expected.course === 'ACC 212') {
        assert.match(offering, /Prerequisite: ACC 211/);
        assert.deepEqual(row.extra.prerequisites, ['acct-211']);
        assert(row.extra.conditions.some(c => c.includes('CLEP')));
      }
    }
  }
});

async function route(file, id) {
  const {models} = await json('dist/data/curricula/' + file + '.json');
  const model = models.find(item => item.id === id);
  const {baselines} = await json('dist/data/baseline-index.json');
  const baseline = Object.values(baselines).find(item => item.modelId === id);
  assert.equal(baseline.researchStatus, 'research-ready');
  const derived = new Set(Planner.creditBalancePolicy(model)?.balanceRequirementIds || []);
  const picks = Object.fromEntries(baseline.rows.filter(row => !derived.has(row.requirementId)).map(row => [row.requirementId, row.optionId]));
  assert.deepEqual(picks, model.reviewedBaselineChoices.optionSelections);
  const generate = (overrides = {}) => Planner.generate(model, {
    providers: model.defaultProviders, allowConditional: false, optionSelections: {...picks, ...overrides}
  });
  return {baseline, model, generate};
}

test('Healthcare counts only six additional credits, preserves the earlier CLEP option and sequences both Brightpoint courses', async () => {
  const {baseline, model, generate} = await route('liberty-online-expansion', healthId);
  assert.equal(model.reviewedBaselineChoices.previousReviewId, review.id);
  assert.equal(model.reviewedBaselineChoices.reviewId, model.degreeCreditBalancePolicy.reviewId);
  const withoutLes = generate({'theo-104': 'university-theo-104'});
  assert.deepEqual([withoutLes.totals.external, withoutLes.totals.institutional], [78, 42]);
  assert.deepEqual([baseline.summary.transferCredits, baseline.summary.universityCredits], [81, 39]);
  const plan = Planner.generate(model, {providers: model.defaultProviders, allowConditional: false});
  assert.equal(plan.validation.academicCountsValid, true);
  assert.deepEqual([plan.totals.external, plan.totals.institutional], [81, 39]);
  assert.equal(plan.totals.confirmed, 0);
  assert.equal(plan.totals.upper, 48);
  assert(plan.totals.majorInstitutional >= model.majorResidencyBasisCredits * 0.25);
  assert(!plan.sequence.some(step => step.executionBlocked));
  const step = id => plan.sequence.find(item => item.requirementIds.includes(id));
  assert(step('acct-211').order < step('acct-212').order);
  for (const award of review.awards) {
    const {option} = plan.rows.find(row => row.option.code === award.course);
    assert.equal(option.evidence, 'published');
    assert.equal(option.creditOrigin, 'institutional');
    assert.equal(option.receivingCode, award.receiving);
    assert.deepEqual([option.sourceCredits, option.credits], [award.sourceCredits, award.receivingCredits]);
    assert.equal(option.sourceCreditSystem, 'semester');
    assert.equal(option.creditSystem, 'semester');
    assert.equal(option.sourceUpper, false);
    assert.equal(option.upper, false);
    assert.equal(option.preapprovalRequired, true);
  }
  const earlier = generate({'theo-104': 'university-theo-104', 'busi-201': 'university-busi-201', 'acct-211': 'clep-clep-0039', 'acct-212': 'university-acct-212'});
  assert.equal(earlier.validation.academicCountsValid, true);
  assert.deepEqual([earlier.totals.external, earlier.totals.institutional], [72, 48]);
  const savedProviders = Planner.generate(model, {providers: ['Sophia', 'Study.com', 'CLEP'], allowConditional: false});
  assert.equal(savedProviders.validation.academicCountsValid, true);
  assert.deepEqual([savedProviders.totals.external, savedProviders.totals.institutional], [72, 48]);
});

test('Business A.A. permits a Wytheville swap only when enough major credits stay at Liberty', async () => {
  const {baseline, model, generate} = await route('liberty-business-aa-univ104', businessId);
  assert.deepEqual([baseline.summary.transferCredits, baseline.summary.universityCredits], [39, 24]);
  const rebalanced = Planner.generate(model, {providers: model.defaultProviders, allowConditional: false, optionSelections: {'busi-201': wytheville}});
  assert.equal(rebalanced.validation.academicCountsValid, true);
  assert.equal(rebalanced.totals.majorInstitutional, 9);
  assert.equal(rebalanced.rows.find(row => row.requirementId === 'busi-201').option.code, 'ITE 215');
  const excess = generate({'busi-201': wytheville});
  assert.equal(excess.validation.academicCountsValid, false);
  assert(excess.validation.errors.some(error => error.code === 'major_residency'));
  const swap = generate({'busi-201': wytheville, 'busi-310': 'university-busi-310'});
  assert.equal(swap.validation.academicCountsValid, true);
  assert.deepEqual([swap.totals.external, swap.totals.majorInstitutional], [39, 9]);
  assert.equal(swap.rows.find(row => row.requirementId === 'busi-201').option.code, 'ITE 215');
});
