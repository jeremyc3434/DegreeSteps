import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const modelId = 'curriculum-walden-university-bs-business-administration';

test('Walden course-based Business publishes 95 outside quarter credits with its upper-level minimum met independently', async () => {
  const [curriculum, publication, index] = await Promise.all([
    read('dist/data/curricula/walden-university.json'), read('dist/data/publication-index.json'), read('dist/data/baseline-index.json')
  ]);
  const model = curriculum.models.find(item => item.id === modelId);
  const baseline = Object.values(index.baselines).find(item => item.modelId === modelId);
  assert(publication.plans.some(item => item.modelId === modelId));
  assert.equal(baseline.researchStatus, 'research-ready');
  assert.deepEqual([baseline.summary.totalCredits, baseline.summary.transferCredits, baseline.summary.universityCredits], [181, 95, 86]);

  const finance = model.requirements.find(item => item.id === 'fnce-3001');
  const sophia = finance.options.find(item => item.provider === 'Sophia');
  assert.equal(sophia.evidence, 'published');
  assert.deepEqual([sophia.code, sophia.providerCourseCode, sophia.receivingCode], ['SOPH-0033', 'BUSI1015', 'FNCE 3001']);
  assert.deepEqual([sophia.sourceCredits, sophia.sourceCreditSystem, sophia.sourceUpper], [3, 'semester', false]);
  assert.deepEqual([sophia.credits, sophia.creditSystem, sophia.upper], [5, 'quarter', false]);
  assert.equal(sophia.degreePlacementEvidence.modelId, modelId);
  assert.equal(sophia.preapprovalRequired, true);

  const optionSelections = Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]));
  const plan = Planner.generate(model, {providers: ['Sophia'], allowConditional: false, optionSelections});
  assert.equal(optionSelections[finance.id], sophia.id);
  assert.equal(plan.validation.academicCountsValid, true);
  assert.equal(plan.validation.policyChecksComplete, true);
  assert.equal(plan.totals.upper, 65);
  assert.equal(plan.rows.filter(row => row.option.provider === 'University' && row.option.upper).reduce((total, row) => total + row.credits, 0), 65);
  assert(!plan.sequence.some(step => step.executionBlocked));
});
