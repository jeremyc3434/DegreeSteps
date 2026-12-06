import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Catalog from '../dist/program-catalog.js';
import Journey from '../dist/journey-engine.js';
import Planner from '../dist/planner.js';
import View from '../dist/course-plan-view.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const historicalId = 'curriculum-liberty-psychology-aa-online';
const reviewedId = historicalId + '-univ104';
const historicalRoute = 'liberty-catalog-c8df4d8834411386-online';
const reviewedRoute = historicalRoute + '-univ104';
const electiveAwards = [
  ['psychology-elective-1', 'SDCM-0182', 'PSYC 312'],
  ['psychology-elective-2', 'SDCM-0183', 'PSYC 365'],
  ['psychology-elective-3', 'SDCM-0181', 'PSYC 380']
];

test('the 63-credit Psychology scenario has its own route, ledger and retained source evidence', async () => {
  const historical = await read('content/pathway-kits/liberty/programs/psychology-aa-online.json');
  const reviewed = await read('content/pathway-kits/liberty/programs/psychology-aa-online-univ104.json');
  assert.equal(historical.modelId, historicalId);
  assert.deepEqual(historical.routeIds, [historicalRoute]);
  assert.equal(historical.totalCredits, 60);
  assert(!historical.requirements.some(row => row.id === 'univ-104'));
  assert(historical.modelFields.unresolved.some(note => note.status === 'unresolved' && note.field === 'requirements'));
  assert.equal(reviewed.modelId, reviewedId);
  assert.deepEqual(reviewed.routeIds, [reviewedRoute]);
  assert.equal(reviewed.totalCredits, 63);
  assert.equal(reviewed.modelFields.minimumDegreeCredits, 60);
  assert.equal(reviewed.modelFields.externalMaxCredits, 45);
  assert.deepEqual(reviewed.requirements.filter(row => row.id !== 'univ-104').map(row => [row.id, row.credits]),
    historical.requirements.map(row => [row.id, row.credits]));
  const technology = reviewed.requirements.find(row => row.id === 'univ-104');
  assert.equal(technology.credits, 3);
  assert.equal(technology.code, 'UNIV 104');
  assert.equal(technology.optionRows.length, 0);
  assert(reviewed.modelFields.overlaps.some(row => row.requirementId === 'biol-102' && row.creditsCountedOnce === 3));

  for (const source of reviewed.sources) {
    const body = await readFile(new URL('../' + source.capture, import.meta.url));
    assert.equal(createHash('sha256').update(body).digest('hex'), source.captureSha256);
    const receipt = await read(source.capture.replace(/\.txt$/, '.json'));
    assert.equal(receipt.sha256, source.captureSha256);
    assert.equal(receipt.url, source.url);
    assert.equal(receipt.status, 200);
    const flat = body.toString().replace(/\s+/g, ' ');
    for (const quote of reviewed.quotes.filter(item => item.sourceId === source.id)) {
      assert(flat.includes(quote.text));
    }
  }
  for (const id of ['psyc-221', 'psyc-341', 'psychology-elective-1', 'psychology-elective-2', 'psychology-elective-3']) {
    const row = reviewed.requirements.find(item => item.id === id);
    assert.deepEqual(row.prerequisites, ['psyc-101', 'psyc-255']);
    assert.equal(row.prerequisitePolicy.format, 'Online');
  }
});

test('the publication gate exposes one reviewed Psychology AA and preserves the historical worksheet', async () => {
  const [registry, publication, baselineIndex, pathways, directory, starterData] = await Promise.all([
    read('dist/data/curriculum-registry.json'),
    read('dist/data/publication-index.json'),
    read('dist/data/baseline-index.json'),
    read('dist/data/pathways.json'),
    read('dist/data/program-catalog.json'),
    read('dist/data/plan-starters.json')
  ]);
  const catalog = Catalog.attachPublicationIndex(Catalog.attachRegistry(Catalog.merge(pathways, directory), registry), publication, registry);
  const matching = Catalog.planLibraryRoutes(catalog).filter(route => [historicalId, reviewedId].includes(route.modelId));
  assert.deepEqual(matching.map(route => route.id), [reviewedRoute]);
  assert(!starterData.items.some(item => [historicalId, reviewedId].includes(item.snapshot.programId)));
  const previous = registry.models.find(item => item.id === historicalId);
  assert.deepEqual(previous.routeIds, [historicalRoute]);
  assert.equal(previous.degreeCredits, 60);
  const old = (await read('dist/' + previous.path)).models.find(model => model.id === historicalId);
  const theo = old.requirements.find(row => row.id === 'theo-104');
  assert(theo.options.some(option => option.id === 'liberty-cli-the-101-to-theo-104' && option.evidence === 'conditional'));
  const oldRoute = catalog.pathways.find(route => route.id === historicalRoute);
  const saved = Journey.selectRoute(Journey.initialize(null, null, catalog), oldRoute, catalog);
  saved.scenarios[historicalId] = {optionSelections: {'theo-104': 'university-theo-104'}};
  saved.sheet.notes[historicalId] = {'theo-104': 'My existing course note'};
  saved.learning = [{
    id: 'earlier-record', provider: 'Former College', title: 'Prior academic credit',
    code: 'PRIOR301', credits: 4, creditSystem: 'quarter', status: 'earned',
    grade: 'B', evaluations: [{programId: historicalId, requirementId: 'psyc-210', status: 'confirmed'}]
  }];
  const restored = Journey.initialize(JSON.stringify(saved), null, catalog);
  const draft = Journey.buildDraft(restored, catalog, [old]);
  assert.equal(restored.selectedPathwayId, historicalRoute);
  assert.equal(draft.program.id, historicalId);
  assert.equal(draft.program.totalCredits, 60);
  assert.deepEqual(restored.scenarios[historicalId], saved.scenarios[historicalId]);
  assert.deepEqual(restored.sheet.notes[historicalId], saved.sheet.notes[historicalId]);
  assert.deepEqual(restored.learning, saved.learning);

  const baseline = Object.values(baselineIndex.baselines).find(item => item.modelId === reviewedId);
  assert.equal(baseline.researchStatus, 'research-ready');
  assert.equal(baseline.summary.totalCredits, 63);
  assert.equal(baseline.summary.transferCredits, 39);
  assert.equal(baseline.summary.universityCredits, 24);
  assert.equal(baseline.rows.length, 20);
  assert(baseline.rows.every(row => row.status === 'planned'));
  const entry = registry.models.find(item => item.id === reviewedId);
  const program = (await read('dist/' + entry.path)).models[0];
  const plan = Planner.generate(program, {
    providers: ['Study.com'],
    completed: [],
    optionSelections: Object.fromEntries(baseline.rows.map(row => [row.requirementId, row.optionId]))
  });
  const view = View.build({program, plan, state: {learning: []}, match: {completed: []}});
  assert.deepEqual(view.curriculumIssues, []);
  assert.equal(view.totals.accounted, 63);
  assert.equal(view.progress.completedCredits, 0);
  assert.equal(plan.totals.majorInstitutional, 9);
  assert(!plan.sequence.some(step => step.executionBlocked));
  assert.equal(plan.rows.find(row => row.requirementId === 'psyc-255').option.id, 'studycom-sdcm-0043');
  const codes = Object.fromEntries(baseline.rows.filter(row => row.provider === 'University').map(row => [row.requirementId, row.code]));
  assert.equal(codes['univ-104'], 'UNIV 104');
  assert.equal(codes['theo-104'], 'THEO 104');
  assert.equal(codes['psyc-221'], 'PSYC 221');
  assert.equal(codes['psychology-elective-3'], 'PSYC 380');
  for (const [id, sourceCode, receivingCode] of electiveAwards) {
    const requirement = program.requirements.find(row => row.id === id);
    const native = requirement.options.find(option => option.provider === 'University');
    const award = requirement.options.find(option => option.provider === 'Study.com');
    assert.equal(native.code, receivingCode);
    assert.equal(native.id, 'university-aa-choice-' + receivingCode.toLowerCase().replace(' ', '-'));
    assert.deepEqual([award.code, award.receivingCode, award.credits, award.sourceCredits, award.evidence], [sourceCode, receivingCode, 3, 3, 'published']);
    assert.equal(award.eligibilityReview.eligibleToStart, true);
    assert.equal(award.degreePlacementEvidence.modelId, reviewedId);
    assert.equal(award.degreePlacementEvidence.requirementId, id);
    const selected = plan.rows.find(row => row.requirementId === id);
    assert.equal(selected.option.id, id === 'psychology-elective-3' ? native.id : award.id);
  }
});
