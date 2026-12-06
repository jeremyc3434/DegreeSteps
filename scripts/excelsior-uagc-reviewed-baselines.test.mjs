import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';
import CoursePlanView from '../dist/course-plan-view.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const targets = [
  ['excelsior', 'bs-business-no-concentration', 87, 33],
  ['excelsior', 'bs-criminal-justice-no-concentration', 66, 54],
  ['excelsior', 'bs-liberal-arts-no-concentration', 90, 30],
  ['excelsior', 'bs-psychology', 78, 42],
  ['uagc', 'ba-business-administration', 90, 30]
];
const publication = read('dist/data/publication-index.json');
const baselines = read('dist/data/baseline-index.json');

for (const [school, slug, outside, university] of targets) {
  const modelId = 'curriculum-' + school + '-' + slug;

  test(modelId + ' publishes distinct reviewed university courses', async () => {
    const [published, compiled, curriculum] = await Promise.all([
      publication, baselines, read('dist/data/curricula/' + school + '.json')
    ]);
    const model = curriculum.models.find(candidate => candidate.id === modelId);
    const baseline = Object.values(compiled.baselines).find(candidate => candidate.modelId === modelId);
    assert(published.plans.some(candidate => candidate.modelId === modelId));
    assert(!published.confirmationPlans.some(candidate => candidate.modelId === modelId));
    assert.equal(baseline.researchStatus, 'research-ready');
    assert.deepEqual([baseline.summary.totalCredits, baseline.summary.transferCredits, baseline.summary.universityCredits], [120, outside, university]);
    const selections = Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]));
    assert.deepEqual(selections, model.reviewedBaselineChoices.optionSelections);

    const providers = [...new Set(model.requirements.flatMap(requirement => requirement.options.map(option => option.provider)))]
      .filter(provider => provider !== 'University');
    const plan = Planner.generate(model, {providers, allowConditional: false, optionSelections: selections});
    assert.equal(plan.validation.academicCountsValid, true);
    assert.equal(plan.validation.policyChecksComplete, true);
    assert(!plan.sequence.some(step => step.executionBlocked));
    assert(plan.rows.every(row => row.option.evidence === 'published'));
    assert.deepEqual(CoursePlanView.build({program: model, plan, state: {learning: []}, match: {completed: []}}).curriculumIssues, []);
    const universityRows = plan.rows.filter(row => row.option.provider === 'University');
    const nativeCodes = new Set(universityRows.map(row => row.option.code));
    assert.equal(nativeCodes.size, universityRows.length);
    assert(universityRows.every(row => row.option.sourceIds.length));
    if (school === 'excelsior') {
      assert(nativeCodes.has('BIO 111'));
      assert(nativeCodes.has('BIO 115L'));
    } else {
      assert(!nativeCodes.has('GEN 101'));
      assert.deepEqual(['CRJ 201', 'HIM 105', 'HIS 205', 'POL 201', 'BUS 250'].filter(code => nativeCodes.has(code)),
        ['CRJ 201', 'HIM 105', 'HIS 205', 'POL 201', 'BUS 250']);
      assert.equal(plan.totals.upper, 30);
    }
  });
}
