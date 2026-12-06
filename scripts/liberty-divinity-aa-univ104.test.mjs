import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';
import {compileInstitutionOption, compileProgram} from './pathway-factory/compile.mjs';
import {loadKit, resolveKitDir} from './pathway-factory/lib.mjs';
import {assessPathwayQuality} from './pathway-quality.mjs';

const kit = await loadKit(resolveKitDir('liberty'));
const specifications = [
  {name: 'Apologetics', slug: 'apologetics-aa-online', route: 'liberty-catalog-09af568a433b790e', upper: 21},
  {name: 'Religion', slug: 'religion-aa-online', route: 'liberty-catalog-048aa55ff75b7f01', upper: 12}
];
const communityCollegeAwards = [
  ['bibl-105', 'REL 101', 'BIBL 105', 2],
  ['apol-220', 'REL 205', 'APOL 220', 3],
  ['bibl-360', 'REL 217', 'BIBL 360', 3]
];

for (const {name, slug, route, upper} of specifications) {
  const historical = kit.programs.find(program => program.slug === slug);
  const program = kit.programs.find(program => program.slug === slug + '-univ104');
  const modelId = 'curriculum-liberty-' + slug + '-univ104';
  const routeId = route + '-online-univ104';

  test(`${name} keeps its 60-credit model and records the exact 63-credit curriculum separately`, async () => {
    assert.equal(historical.totalCredits, 60);
    assert.deepEqual(historical.routeIds, [route]);
    assert.equal(program.totalCredits, 63);
    assert.equal(program.modelId, modelId);
    assert.deepEqual(program.routeIds, [routeId]);
    assert.deepEqual(program.requirements.filter(row => row.id !== 'univ-104').map(row => row.id), historical.requirements.map(row => row.id));
    const {minimumDegreeCredits, institutionMinCredits, externalMaxCredits, majorResidencyBasisCredits} = program.modelFields;
    assert.deepEqual([minimumDegreeCredits, institutionMinCredits, externalMaxCredits, majorResidencyBasisCredits], [60, 15, 45, 24]);
    const rows = new Map(program.requirements.map(row => [row.id, row]));
    const subtotal = category => program.requirements.filter(row => row.category === category).reduce((credits, row) => credits + row.credits, 0);
    assert.deepEqual([subtotal('general'), subtotal('major')], [39, 24]);
    assert.equal(rows.get('bibl-105').credits, 2);
    assert.equal(rows.get('univ-104').credits, 3);
    assert.deepEqual(rows.get('univ-104').optionRows, []);
    for (const row of program.requirements.filter(row => row.category === 'major' && row.upper)) {
      assert.equal(row.minimumGrade, 'C');
    }

    assert.deepEqual(rows.get('rlgn-301').prerequisites, ['bibl-105', 'bibl-110', 'engl-101', 'theo-201', 'theo-202', 'univ-104']);
    assert.deepEqual(rows.get('bibl-360').prerequisites, ['bibl-105', 'bibl-110', 'rlgn-301']);
    assert.deepEqual(rows.get('theo-360').prerequisites, ['rlgn-301', 'bibl-360', 'bibl-105', 'bibl-110']);
    if (name === 'Apologetics') {
      for (const course of ['apol-310', 'apol-320', 'apol-330', 'rlgn-340']) {
        assert.deepEqual(rows.get(course).prerequisites, ['apol-220']);
      }
    } else {
      assert.deepEqual(rows.get('rlgn-360').prerequisites, ['rlgn-301', 'theo-360', 'bibl-360', 'bibl-105', 'bibl-110']);
    }

    for (const source of program.sources) {
      const capture = new URL('../' + source.capture, import.meta.url);
      const bytes = await readFile(capture);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), source.captureSha256);
      const receipt = JSON.parse(await readFile(new URL(capture.href.replace(/\.txt$/, '.json')), 'utf8'));
      assert.equal(receipt.status, 200);
      assert.equal(receipt.url, source.url);
      assert.equal(receipt.sha256, source.captureSha256);
    }
  });

  test(`${name} compiles a valid published-evidence baseline with 32 outside and 31 Liberty credits`, () => {
    const model = compileProgram(kit, program);
    for (const row of model.requirements) {
      row.options.push(compileInstitutionOption(kit, program, row));
    }
    const plan = Planner.generate(model, {providers: model.defaultProviders, allowConditional: false, priority: 'transfer', completed: [], optimizationNodeBudget: 12000});
    const {accounted, external, institutional, alternative, majorInstitutional} = plan.totals;
    assert.deepEqual([accounted, external, institutional, alternative, majorInstitutional, plan.totals.upper], [63, 32, 31, 24, 18, upper]);
    assert.equal(plan.validation.academicCountsValid, true);
    assert.equal(plan.validation.policyChecksComplete, true);
    assert(plan.rows.every(row => row.status === 'planned' && row.option.evidence === 'published'));
    assert(!plan.sequence.some(step => step.executionBlocked));
    const sequence = plan.sequence.flatMap(step => step.requirementIds);
    assert(sequence.indexOf('theo-202') < sequence.indexOf('rlgn-301'));
    assert(sequence.indexOf('univ-104') < sequence.indexOf('rlgn-301'));
    assert(sequence.indexOf('rlgn-301') < sequence.indexOf('theo-360'));

    const options = new Map(plan.rows.map(row => [row.requirementId, row.option]));
    assert.equal(options.get('univ-104').provider, 'University');
    const collegeRows = plan.rows.filter(row => row.option.provider === 'Community Christian College');
    assert.equal(collegeRows.length, communityCollegeAwards.length);
    for (const [requirementId, code, receivingCode, credits] of communityCollegeAwards) {
      const award = options.get(requirementId);
      assert.equal(award.provider, 'Community Christian College');
      assert.deepEqual([award.code, award.sourceCredits, award.sourceCreditSystem, award.receivingCode, award.credits, award.creditSystem], [code, 4.5, 'quarter', receivingCode, credits, 'semester']);
      assert.equal(award.preapprovalRequired, true);
      assert.equal(award.degreePlacementEvidence.modelId, modelId);
      assert.equal(award.degreePlacementEvidence.requirementId, requirementId);
    }
    for (const id of ['liberty-future-course-request', 'ccc-admission-and-term-seat']) {
      assert(plan.validation.personalTasks.some(task => task.id === id));
    }
    const publicRoute = {id: routeId, modelId, school: model.school, level: model.level, modalities: ['online']};
    assert.equal(assessPathwayQuality({model, plan, route: publicRoute, asOf: '2026-12-06'}).publication.ready, true);
  });
}
