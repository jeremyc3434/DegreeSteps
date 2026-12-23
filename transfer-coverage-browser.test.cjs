/* Actual compiled student plans in native Chromium. All records are synthetic.
 * Static files use the read-only offline harness; no provider/account is used.
 * Run after regeneration: the reviewed options must exist in the real build. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const {loadData} = require('./scripts/audit-student-confirmations.cjs');
const Catalog = require('./dist/program-catalog.js');
const Sheet = require('./dist/sheet-state.js');
const Journey = require('./dist/journey-engine.js');
const cliReview = require('./content/research-batches/liberty-cli-shortfall-reviewed-2026-11-29.json');
const studyReview = require('./content/research-batches/liberty-human-services-psyc316-reviewed-2026-11-29.json');

const ORIGIN = 'http://127.0.0.1:8133', KEY = 'degreepath-guide-v3';
const OUTPUT = path.join(__dirname, 'outputs/transfer-coverage/browser');
const clone = structuredClone, text = value => String(value).replace(/\s+/g, ' ').trim();
const {catalog: baseCatalog, models} = loadData();
const catalog = Catalog.attachPublicationIndex(baseCatalog, require('./dist/data/publication-index.json'), require('./dist/data/curriculum-registry.json'));
const cliTarget = cliReview.targets.find(target => target.modelId === 'curriculum-liberty-psychology-bs-online');
const studyTarget = studyReview.targets[0], studyPlacement = studyReview.placements.find(item => item.id === studyTarget.placementId);
const errors = [], writes = [], remote = [], contexts = [];
let browser, journeys = 0;

function fixture(modelId, requirementId, optionId) {
  const model = models.find(item => item.id === modelId), route = catalog.pathways.find(item => item.modelId === modelId);
  assert(model && route, 'The actual compiled model and route are required: ' + modelId);
  assert(Catalog.publishedPlans(catalog, [model]).some(item => item.id === route.id), 'The browser journey requires the real published route.');
  const requirement = model.requirements.find(item => item.id === requirementId), option = requirement?.options.find(item => item.id === optionId);
  assert(requirement && option, 'Regenerate the actual reviewed course option before browser QA: ' + optionId);
  const university = requirement.options.find(item => item.provider === 'University');
  assert(university, 'The existing named university course remains available.');
  return {model, route, requirement, option, university};
}

function freshState(config) {
  let state = Journey.selectRoute(Journey.initialize(null, null, catalog), config.route, catalog);
  state = Journey.setPriorCredits(state, 'none');
  state.profile = {...state.profile, goal: 'any-degree', degreeLevel: 'bachelor', modality: 'online', classroomImportance: 'open', priority: 'transfer'};
  state.journey.completed = true;
  state.scenarios = {};
  state.learning = [];
  return state;
}

const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
const row = (page, id) => page.locator(`tr.course-plan-row[data-requirement="${id}"]`);

async function responsive(page) {
  const size = await page.evaluate(() => ({width: innerWidth, body: document.body.scrollWidth, root: document.documentElement.scrollWidth}));
  assert(size.body <= size.width + 1 && size.root <= size.width + 1, 'Student plan fits the viewport: ' + JSON.stringify(size));
}

async function open(config, state, device, viewport) {
  const context = await browser.newContext({viewport, reducedMotion: 'reduce', serviceWorkers: 'block'});
  contexts.push(context);
  await mountOfflineSite(context, {origin: ORIGIN});
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === ORIGIN && url.pathname === '/api/growth/events' && request.method() === 'POST') return route.fulfill({status: 202, json: {accepted: true}});
    if (!['GET', 'HEAD'].includes(request.method())) {
      writes.push({device, method: request.method(), path: url.pathname});
      return route.fulfill({status: 405, json: {error: 'Unexpected writes are blocked in student QA.'}});
    }
    if (url.origin !== ORIGIN) {
      remote.push({device, url: request.url()});
      return route.abort('blockedbyclient');
    }
    return route.fallback();
  });
  await context.addInitScript(({key, state}) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(state));
    Object.defineProperty(navigator, 'doNotTrack', {value: '1', configurable: true});
  }, {key: KEY, state});
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => errors.push({device, modelId: config.model.id, message: error.message}));
  const response = await page.goto(ORIGIN + '/plan.html', {waitUntil: 'networkidle'});
  assert.equal(response?.status(), 200);
  await page.locator('#sheet-workspace:not([hidden])').waitFor();
  await row(page, config.requirement.id).waitFor({state: 'visible'});
  await responsive(page);
  return page;
}

async function ledger(page, expected) {
  const totals = await page.locator('tr.course-plan-row').evaluateAll(rows => rows.reduce((sum, row) => {
    const amount = Number(row.querySelector('.course-plan-credits').textContent.trim()), kind = row.dataset.kind;
    sum.total += amount;
    if (kind === 'transfer') sum.outside += amount;
    if (['universityRequired', 'universityReserved'].includes(kind)) sum.university += amount;
    return sum;
  }, {outside: 0, university: 0, total: 0}));
  assert.deepEqual(totals, expected, 'Rendered course rows retain the exact whole-degree allocation.');
  const state = await saved(page), draft = Journey.buildDraft(state, catalog, models);
  assert.equal(draft.plan.validation.academicCountsValid, true);
  assert.equal(draft.plan.totals.accounted, expected.total);
  assert.equal(draft.plan.totals.reported, 0);
  assert.equal(draft.plan.totals.confirmed, 0, 'Planning does not create student awards.');
  await responsive(page);
  return {state, draft};
}

async function screenshot(page, name, {fullPage = false} = {}) {
  await page.screenshot({path: path.join(OUTPUT, name + '.png'), fullPage});
}

async function compare(page, config, option) {
  await row(page, config.requirement.id).locator(`[data-compare-row="${config.requirement.id}"]`).click();
  const pick = page.locator(`[data-preview-row="${config.requirement.id}"][data-option="${option.id}"]`);
  await pick.waitFor({state: 'visible'});
  await pick.click();
  await page.locator(`[data-preview-row="${config.requirement.id}"][data-option="${option.id}"][aria-pressed="true"]`).waitFor();
  await responsive(page);
}

async function closeDialog(page) {
  await page.locator('#close-sheet-dialog').click();
  await page.locator('#sheet-dialog').waitFor({state: 'hidden'});
}

async function journey(name, fn) {
  await fn(); journeys++; console.log('PASS ' + name);
}

(async () => {
  assert(cliTarget, 'The reviewed Psychology CLI target is required.');
  const psychology = fixture(cliTarget.modelId, cliTarget.requirementId, cliTarget.newOptionId);
  const humanServices = fixture(studyPlacement.modelId, studyPlacement.requirementId, studyTarget.newOptionId);
  const humanTheology = fixture(studyPlacement.modelId, 'theo-104', humanServices.model.reviewedBaselineChoices.optionSelections['theo-104']);
  const humanBalanceIds = humanTheology.model.degreeCreditBalancePolicy.balanceRequirementIds;
  assert.equal(humanBalanceIds.length, 1);
  assert.equal(humanTheology.option.provider, 'Christian Leaders Institute');
  assert.equal(humanTheology.option.sourceCredits, 3);
  assert.equal(humanTheology.option.sourceCreditSystem, 'semester');
  assert.equal(humanTheology.option.universityMapRecord.credits, 4);
  const wgu = fixture('curriculum-wgu-catalog-689e417cff765fc9', 'bsmkt-organizational-behavior', 'wgu-business-bsmkt-soph-0083-c715');
  const business = [
    [fixture('curriculum-snhu-bs-business-administration', 'gen-ecce', 'study-com-sdcm-0055-gen-ecce'), 90],
    [fixture('curriculum-umgc-bachelor-of-science-in-human-resource-management', 'bachelor-of-science-in-human-resource-management-wrtg-112', 'umgc-hrm-sdcm-0089-wrtg-112'), 79],
    [fixture('curriculum-umgc-bachelor-of-science-in-marketing', 'bachelor-of-science-in-marketing-wrtg-112', 'umgc-marketing-sdcm-0089-wrtg-112'), 79]
  ];
  assert.equal(psychology.option.sourceCredits, 3);
  assert.equal(psychology.option.sourceCreditSystem, 'semester');
  assert.equal(psychology.option.universityMapRecord.credits, 4, 'The raw receiving map stays separate from earned source credit.');
  assert.equal(psychology.model.degreeCreditBalancePolicy?.enabled, true);
  await fs.mkdir(OUTPUT, {recursive: true});
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage']});
  try {
    for (const [device, viewport] of [['desktop', {width: 1440, height: 1000}], ['phone', {width: 390, height: 844}]]) {
      let currentPage;
      try {
        for (const [config, outside] of business) {
          await journey(device + ' ' + config.model.title + ' shows its complete proposed allocation', async () => {
            const page = currentPage = await open(config, freshState(config), device, viewport);
            const {state} = await ledger(page, {outside, university:120-outside, total:120});
            assert.deepEqual(state.learning, []);
            assert.match(await row(page, config.requirement.id).innerText(), /Study\.com/);
            assert.equal(await page.locator('tr.course-plan-row[data-kind=unmapped]').count(), 0);
            assert.equal(await page.locator('tr.course-plan-row').count(), config.model.requirements.length);
          });
        }
        await journey(device + ': new Psychology plan uses the reviewed CLI choice and named one-credit balance', async () => {
          const page = currentPage = await open(psychology, freshState(psychology), device, viewport);
          const initial = await ledger(page, {outside: 81, university: 39, total: 120});
          assert.deepEqual(initial.state.learning, []);
          assert.equal(initial.draft.plan.rows.find(item => item.requirementId === cliTarget.requirementId).option.id, cliTarget.newOptionId);
          const theology = row(page, cliTarget.requirementId), balance = row(page, cliTarget.balance.requirementId);
          assert.match(await theology.innerText(), /Christian Leaders Institute/);
          assert.equal(text(await theology.locator('.course-plan-credits').innerText()), '3');
          assert.equal(text(await theology.locator('.course-plan-evidence').innerText()), 'School-listed match');
          assert.equal(text(await page.locator('#sheet-transfer-capacity .starter-capacity-room dd').innerText()), '9 credits');
          assert.doesNotMatch(await page.locator('#sheet-transfer-capacity').innerText(), /Not set|Add the school’s transfer limit/);
          await page.waitForFunction(()=>document.querySelector('[data-summary-cost-label]')?.textContent==='Known charges');
          assert.match(await page.locator('[data-summary-cost-basis]').innerText(), /some prices excluded/);
          assert.equal(await balance.count(), 1);
          assert.match(await balance.innerText(), /INFT\s*151/);
          assert.equal(text(await balance.locator('.course-plan-credits').innerText()), '1');
          await screenshot(page, `psychology-reviewed-${device}`);
          await screenshot(page, `psychology-reviewed-complete-${device}`, {fullPage: true});
          await theology.locator(`[data-row="${cliTarget.requirementId}"]`).first().click();
          assert.match(await page.locator('#sheet-dialog-content').innerText(), /Liberty University.*4 credits.*120 credits/s, 'The source shortfall names the correct school and degree minimum.');
          assert.doesNotMatch(await page.locator('#sheet-dialog-content').innerText(), /GCU course/);
          await closeDialog(page);

          await compare(page, psychology, psychology.university);
          assert.match(text(await page.locator('[data-comparison-mix]').innerText()), /78 outside credits planned.*42 university credits planned/);
          assert.equal((await saved(page)).scenarios[psychology.model.id].optionSelections?.[cliTarget.requirementId], initial.state.scenarios[psychology.model.id].optionSelections?.[cliTarget.requirementId], 'Preview does not apply a course choice.');
          await screenshot(page, `psychology-university-preview-${device}`);
          const apply = page.locator(`[data-apply-course="${cliTarget.requirementId}"][data-option="${psychology.university.id}"]`);
          assert(await apply.isEnabled()); await apply.click(); await closeDialog(page);
          await ledger(page, {outside: 78, university: 42, total: 120});
          assert.equal(text(await page.locator('#sheet-transfer-capacity .starter-capacity-room dd').innerText()), '12 credits');
          await page.waitForFunction(()=>document.querySelector('[data-summary-cost-label]')?.textContent==='Planning estimate');
          assert.equal(await row(page, cliTarget.balance.requirementId).count(), 0, 'No inactive top-up row is displayed.');
          assert.equal(text(await row(page, cliTarget.requirementId).locator('.course-plan-credits').innerText()), '4');
          await page.reload({waitUntil: 'networkidle'});
          await row(page, cliTarget.requirementId).waitFor({state: 'visible'});
          await ledger(page, {outside: 78, university: 42, total: 120});
          assert.equal((await saved(page)).scenarios[psychology.model.id].optionSelections[cliTarget.requirementId], psychology.university.id);
          assert.equal(await row(page, cliTarget.balance.requirementId).count(), 0);
          await screenshot(page, `psychology-university-saved-${device}`, {fullPage: true});
        });

        await journey(device + ': Human Services keeps its Study.com course when switching THEO 104 back to Liberty', async () => {
          const page = currentPage = await open(humanServices, freshState(humanServices), device, viewport);
          const result = await ledger(page, {outside: 66, university: 54, total: 120});
          assert.equal(result.draft.plan.rows.find(item => item.requirementId === studyPlacement.requirementId).option.id, studyTarget.newOptionId);
          assert.match(await row(page, studyPlacement.requirementId).innerText(), /Study\.com/);
          assert.equal(text(await row(page, studyPlacement.requirementId).locator('.course-plan-credits').innerText()), '3');
          assert.deepEqual(result.state.learning, []);
          const balance = row(page, humanBalanceIds[0]), theology = row(page, humanTheology.requirement.id);
          assert.match(await theology.innerText(), /Christian Leaders Institute/);
          assert.equal(text(await theology.locator('.course-plan-credits').innerText()), '3');
          assert.equal(await balance.count(), 1);
          assert.match(await balance.innerText(), /INFT\s*151/);
          assert.equal(text(await balance.locator('.course-plan-credits').innerText()), '1');
          assert.equal(text(await page.locator('#sheet-transfer-capacity .starter-capacity-room dd').innerText()), '24 credits');
          await screenshot(page, `human-services-reviewed-${device}`);
          await screenshot(page, `human-services-reviewed-complete-${device}`, {fullPage: true});
          await compare(page, humanTheology, humanTheology.university);
          assert.match(text(await page.locator('[data-comparison-mix]').innerText()), /63 outside credits planned.*57 university credits planned/);
          assert.deepEqual((await saved(page)).scenarios, result.state.scenarios, 'Preview preserves the saved course choices.');
          const apply = page.locator('[data-apply-course="theo-104"][data-option="' + humanTheology.university.id + '"]');
          assert(await apply.isEnabled()); await apply.click(); await closeDialog(page);
          await ledger(page, {outside: 63, university: 57, total: 120});
          assert.equal(text(await theology.locator('.course-plan-credits').innerText()), '4');
          assert.equal(await balance.count(), 0, 'The one-credit elective is inactive when Liberty teaches THEO 104.');
          assert.equal(text(await page.locator('#sheet-transfer-capacity .starter-capacity-room dd').innerText()), '27 credits');
          await page.waitForFunction(() => document.querySelector('[data-summary-cost]')?.textContent === '$25,868–$27,472');
          await page.reload({waitUntil: 'networkidle'});
          await theology.waitFor({state:'visible'});
          const restored = await ledger(page, {outside: 63, university: 57, total: 120});
          assert.equal(restored.state.scenarios[humanServices.model.id].optionSelections['theo-104'], humanTheology.university.id);
          assert.equal(restored.draft.plan.rows.find(item => item.requirementId === studyPlacement.requirementId).option.id, studyTarget.newOptionId);
          assert.equal(await balance.count(), 0);
          assert.deepEqual(restored.state.learning, []);
        });

        await journey(device + ': explicit empty source preferences and original finished records survive reload', async () => {
          const state = freshState(psychology);
          state.scenarios[psychology.model.id] = {...Sheet.scenario(state, psychology.model.id), providers: [], allowConditional: false, universityRate: 137, fees: 17, optionSelections: {[cliTarget.requirementId]: psychology.university.id}};
          state.learning = [{id: 'synthetic-finished', provider: 'Former College', code: 'PRIVATE101', title: 'Original finished course', credits: 4, creditSystem: 'quarter', grade: 'A', status: 'earned', completedOn: '2025-05-01', evaluations: [{programId: 'other-program', requirementId: 'old-row', status: 'confirmed'}]}, {id: 'synthetic-saved', provider: 'Former provider', code: 'PRIVATE102', title: 'Saved original interest', credits: null, creditSystem: null, status: 'saved', evaluations: []}];
          state.sheet.notes = {[psychology.model.id]: {private: 'Synthetic private note must remain unchanged'}};
          const before = clone(state), page = currentPage = await open(psychology, state, device, viewport);
          for (let attempt = 0; attempt < 2; attempt++) {
            const actual = await saved(page), scenario = actual.scenarios[psychology.model.id];
            assert.deepEqual(scenario.providers, []); assert.deepEqual(scenario.optionSelections, before.scenarios[psychology.model.id].optionSelections);
            assert.equal(scenario.universityRate, 137); assert.equal(scenario.fees, 17);
            assert.deepEqual(actual.learning, before.learning); assert.deepEqual(actual.sheet.notes, before.sheet.notes);
            assert.equal(await row(page, cliTarget.balance.requirementId).count(), 0);
            await page.reload({waitUntil: 'networkidle'}); await row(page, cliTarget.requirementId).waitFor({state: 'visible'});
          }
          await page.locator('#sheet-toolbar').getByRole('button', {name: 'Course preferences', exact: true}).click();
          const form = page.locator('#sheet-options-form'); await form.waitFor({state: 'visible'});
          assert.equal(await form.locator('[name="providers"]:checked').count(), 0, 'No newly mapped source enables itself.');
          assert.equal(await form.locator('[name="allowConditional"]').isChecked(), false);
          await screenshot(page, `psychology-preserved-preferences-${device}`);
          await closeDialog(page); await responsive(page);
        });

        await journey(device + ': WGU comparisons use competency units and do not fabricate tuition', async () => {
          const state = Sheet.setCourse(freshState(wgu), wgu.model.id, wgu.requirement.id, wgu.university.id);
          const page = currentPage = await open(wgu, state, device, viewport), before = await saved(page);
          await compare(page, wgu, wgu.option);
          const dialog = page.locator('#sheet-dialog-content');
          assert.match(text(await dialog.locator('.sheet-comparison-heading').innerText()), /3 degree competency units/);
          assert.match(text(await dialog.locator('[data-comparison-mix]').innerText()), /72 outside competency units planned.*40 university competency units planned/);
          const facts = await dialog.locator('.sheet-course-pick-facts').allTextContents();
          assert(facts.length > 1, 'The comparison renders actual university and outside alternatives.');
          for (const fact of facts) assert.match(text(fact), /^3 competency units · /);
          assert.equal(await dialog.locator('[data-comparison-cost]').count(), 0);
          assert.match(await dialog.locator('[data-comparison-impact]').innerText(), /A tuition estimate is not available for this degree yet/);
          assert.deepEqual((await saved(page)).learning, before.learning);
          assert.deepEqual((await saved(page)).scenarios[wgu.model.id].optionSelections, before.scenarios[wgu.model.id].optionSelections);
          await screenshot(page, `wgu-reviewed-comparison-${device}`);
          await closeDialog(page); await responsive(page);
        });
      } catch (error) {
        if (currentPage) await screenshot(currentPage, `failure-${device}`, {fullPage: true}).catch(() => {});
        throw error;
      }
    }
    assert.deepEqual(errors, [], 'Student journeys produce no browser errors.');
    assert.deepEqual(writes, [], 'No account, provider or other unexpected writes are sent.');
    assert.deepEqual(remote, [], 'All requests remain inside the local checked-out build.');
    const summary = {transferCoverageJourneys: journeys, viewports: [1440, 390], browserErrors: 0, unexpectedWrites: 0, realAccounts: 0, remoteProviderCalls: 0, psychology: {outside: 81, university: 39, total: 120, afterUniversityChoice: {outside: 78, university: 42, total: 120}}, humanServices: {outside: 66, university: 54, total: 120, afterUniversityChoice: {outside: 63, university: 57, total: 120}}, screenshots: 'outputs/transfer-coverage/browser'};
    await fs.writeFile(path.join(OUTPUT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary));
  } finally {
    for (const context of contexts) await context.close();
    await browser?.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
