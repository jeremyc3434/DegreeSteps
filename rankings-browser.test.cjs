/* Curated college rankings QA against the actual built pages and checked-in data.
 * All resources are served by the offline route harness. No real API, account,
 * analytics, college website, or third-party request can receive these journeys.
 * The request receipt distinguishes existing mocked read services and anonymous
 * growth counters from unexpected API calls, remote requests, and writes.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA, emulateHumanVisitor} = require('./test-support/human-visitor.cjs');
const {runDevicePool} = require('./test-support/browser-device-pool.cjs');

const ROOT = __dirname, ORIGIN = 'http://127.0.0.1:8133';
const OUTPUT = path.join(ROOT, 'outputs/rankings/browser');
const DATA_PATH = '/data/college-rankings.json', RANKINGS_PATH = '/rankings/';
const GUIDE_KEY = 'degreepath-guide-v3';
const normal = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const publicName = school => school.displayName || school.name;
const isoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value));
const ids = page => page.locator('#rankings-results [data-school-id]').evaluateAll(nodes => nodes.map(node => node.dataset.schoolId));
const cards = page => page.locator('#rankings-results [data-school-id]');
const snapshot = page => page.evaluate(key => localStorage.getItem(key), GUIDE_KEY);
const sourcesFor = (data, school) => [...(school.sources || []), ...(data.sources || []).filter(source => (school.sourceIds || []).includes(source.id))];
const badgesFor = (data, school) => (school.military?.badges || []).map(badge => ({...(data.militaryBadgeDefinitions?.[badge.id] || {}), ...badge}));
const activeAgencies = accreditation => (accreditation?.agencies || []).filter(agency => ['reported-active', 'source-reviewed-institutional'].includes(agency.status));
const events = {requests: [], mockedReads: [], growth: [], writes: [], remote: [], unexpectedAPI: [], expectedFailures: []};
const errors = [], failures = [], results = [];
let journeyCount = 0, browser;

function mark(device, name, details = {}) {
  journeyCount++;
  results.push({device, name, ...details});
  console.log(`PASS ${device} ${name}`);
}

async function responsive(page, label) {
  const dimensions = await page.evaluate(() => ({width: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth}));
  assert(dimensions.document <= dimensions.width + 1 && dimensions.body <= dimensions.width + 1, `${label} fits its viewport: ${JSON.stringify(dimensions)}`);
}

async function mount(context, device, {sourceFailure = false} = {}) {
  let failSource = sourceFailure;
  await mountOfflineSite(context, {origin: ORIGIN});
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    const event = {device, method, path: url.pathname + url.search};
    events.requests.push(event);
    if (url.origin !== ORIGIN) {
      events.remote.push({...event, url: request.url()});
      return route.abort('blockedbyclient');
    }
    if (url.pathname === '/api/growth/events' && method === 'POST') {
      events.growth.push({device, body: request.postDataJSON()});
      return route.fulfill({status: 202, json: {accepted: true}});
    }
    if (!['GET', 'HEAD'].includes(method)) {
      events.writes.push(event);
      return route.fulfill({status: 405, json: {error: 'Unexpected write blocked by rankings QA.'}});
    }
    if (url.pathname === DATA_PATH && failSource) {
      events.expectedFailures.push(event);
      return route.fulfill({status: 503, json: {error: 'Synthetic source outage for the retry journey.'}});
    }
    // School and outline pages retain their existing anonymous read services.
    // Fixtures contain no accounts, student posts, college organizations or PII.
    const readFixtures = {
      '/api/auth/status': {configured: false, user: null, providers: {email: false, google: false}},
      '/api/portal/session': {user: null, authConfigured: false, limits: {maxPlans: 10, maxStateBytes: 524288}},
      '/api/colleges/status': {configured: false, user: null, organizations: [], interests: []},
      '/api/community/session': {configured: false, user: null},
      '/api/community/context-summary': {posts: 0, comments: 0, members: 0, starterDiscussions: 0},
      '/api/community/context': {summary: {posts: 0, comments: 0, likes: 0, upvotes: 0, starterDiscussions: 0}},
      '/api/community/comments': {items: [], nextCursor: null},
      '/api/community/feed': {items: [], nextCursor: null},
      '/api/community/school-votes': {items: [], disclaimer: 'Student votes. They do not change a college rating.'},
      '/api/templates/requests': {configured: false, items: []}
    };
    if (Object.hasOwn(readFixtures, url.pathname)) {
      events.mockedReads.push(event);
      return route.fulfill({json: readFixtures[url.pathname]});
    }
    if (url.pathname.startsWith('/api/')) {
      events.unexpectedAPI.push(event);
      return route.fulfill({status: 503, json: {error: 'Unexpected API blocked by rankings QA.'}});
    }
    return route.fallback();
  });
  return {restoreSource: () => {failSource = false;}};
}

async function navigate(page, pathname = RANKINGS_PATH, {ready = true} = {}) {
  const response = await page.goto(ORIGIN + pathname, {waitUntil: 'networkidle'});
  assert.equal(response?.status(), 200, pathname + ' loads the actual built page.');
  if (ready) await page.locator('[data-rankings-ready="true"]').waitFor();
  assert.equal(await page.locator('h1:visible').count(), 1, 'There is one visible page title.');
  await responsive(page, pathname);
}

async function keyboardDialog(page, opener, dialog, check) {
  assert(await opener.isVisible(), 'The disclosure has a visible native control.');
  await opener.focus();
  await opener.press('Enter');
  await dialog.waitFor({state: 'visible'});
  assert(await dialog.evaluate(element => element.open), 'The disclosure opens as a native modal dialog.');
  assert(await dialog.evaluate(element => element.contains(document.activeElement)), 'Keyboard focus moves into the dialog.');
  if (check) await check(dialog);
  await responsive(page, 'an open rankings dialog');
  // The dialog's native close event is queued after Escape and restores focus to
  // the opener a second time. Wait for it so the next step's typing cannot be
  // redirected to the opener (the cause of an intermittent search('') timeout).
  await dialog.evaluate(element => { element.dataset.testClosed = 'false'; element.addEventListener('close', () => { element.dataset.testClosed = 'true'; }, {once: true}); });
  await page.keyboard.press('Escape');
  await dialog.waitFor({state: 'hidden'});
  await dialog.evaluate(element => new Promise(resolve => { if (element.dataset.testClosed === 'true') resolve(); else element.addEventListener('close', resolve, {once: true}); }));
  assert(await opener.evaluate(element => element === document.activeElement), 'Escape closes the dialog and restores its initiating control.');
}

async function select(page, selector, value) {
  const control = page.locator(selector);
  if (await control.evaluate(element => Boolean(element.closest('details:not([open])')))) await page.locator('.rankings-more-filters > summary').click();
  await control.selectOption(value);
  // The UI updates synchronously on change; a locator read waits for the event.
  await page.locator('[data-rankings-ready="true"]').waitFor();
}

async function search(page, query) {
  const input = page.locator('#rankings-query');
  if (await input.inputValue() === query && (new URL(page.url()).searchParams.get('q') || '') === query) return;
  // A fill('') once landed while focus was still returning from a closing dialog,
  // leaving the old name in the field, so the URL could never clear. Confirm the
  // student-visible field holds the query before waiting on results.
  for (let attempt = 0; attempt < 3 && await input.inputValue() !== query; attempt++) {
    await input.focus();
    await input.fill(query);
  }
  assert.equal(await input.inputValue(), query, 'The college search field holds the typed query.');
  await page.waitForFunction(value => (new URL(location.href).searchParams.get('q') || '') === value, query);
}

async function reset(page) {
  await search(page, '');
  for (const [selector, value] of [
    ['#rankings-state', ''], ['#rankings-level', 'bachelor'],
    ['#rankings-modality', 'any'], ['#rankings-sort', 'rating'],
    ['#rankings-athletics', 'any'], ['#rankings-military', 'any'], ['#rankings-plans', 'any'],
    ['#rankings-coverage', 'any']
  ]) await select(page, selector, value);
  if (await page.locator('#rankings-accreditation').count()) await select(page, '#rankings-accreditation', 'any');
}

// Each journey below asserts visible student outcomes and the selected school's
// source facts. Engine arithmetic and adversarial schema tests live separately.

async function fixtures(data) {
  assert(Array.isArray(data.schools) && data.schools.length >= 50 && data.schools.length <= 200, 'The public list stays near the requested hundred relevant colleges.');
  assert.equal(data.curation?.active, true, 'The public research set is explicitly curated.');
  assert.equal(data.curation.publishedInstitutions, data.schools.length, 'The visible selection count matches the actual public rows.');
  assert.equal(new Set(data.schools.map(school => school.id)).size, data.schools.length, 'Listed school identities are unique.');
  assert(data.schools.some(school => school.actions.readyTemplates === 0), 'Having a DegreeSteps template is not an eligibility gate.');
  assert(isoDate(data.asOf), 'The dataset has a real review date.');
  for (const school of data.schools) {
    assert.equal(school.status, 'qualified-degree-institution');
    const action = new URL(school.actions.href, ORIGIN);
    assert.equal(action.origin, ORIGIN, 'The national school next step remains on this site.');
    assert.equal(action.pathname, '/school.html');
    assert.equal(action.searchParams.get('school'), school.id, 'Every national school next step retains its exact canonical identity.');
    const sources = sourcesFor(data, school);
    assert(sources.length > 0, school.id + ' has published qualification evidence.');
    assert(['reported-active', 'source-reviewed-institutional'].includes(school.accreditation?.status) && activeAgencies(school.accreditation).length > 0, school.id + ' meets the research set’s positive institutional-accreditation criterion.');
    for (const id of school.accreditation.sourceIds) assert(sources.some(source => source.id === id && source.kind === 'official'), 'Institutional-accreditation eligibility has official evidence.');
    const relevance = school.relevance;
    assert.equal(relevance?.status, 'curated-opportunity', school.id + ' has an explicit reason for inclusion in the relevant research set.');
    assert(relevance.reasons.length > 0 && relevance.sourceIds.length > 0, 'Curated inclusion is backed by a policy, format or provider research source.');
    for (const id of relevance.sourceIds) assert(sources.some(source => source.id === id && ['official', 'provider'].includes(source.kind)), school.id + ' relevance resolves to an official or provider source.');
    for (const reason of relevance.reasons) {
      assert(reason.kind && reason.label && reason.scope && reason.sourceIds.length > 0, 'An inclusion reason explains its type, scope and evidence.');
      for (const id of reason.sourceIds) assert(sources.some(source => source.id === id), 'Every inclusion reason has a resolvable citation.');
    }
    for (const source of sources) {
      const url = new URL(source.url);
      assert(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password);
      assert(isoDate(source.checkedOn), school.id + ' has an explicit source check date.');
    }
  }
  for (const irrelevant of ['Harvard University', 'Stanford University']) assert(!data.schools.some(school => school.name === irrelevant), 'The curated list does not expand into unrelated national directory entries.');
  const html = await fs.readFile(path.join(ROOT, 'dist', RANKINGS_PATH, 'index.html'), 'utf8');
  assert(html.includes('rel="canonical" href="https://degreesteps.com' + RANKINGS_PATH + '"'), 'Rankings has its own public canonical URL.');
  assert((html.match(/data-school-id=/g) || []).length >= 12, 'The initial actual school results are indexable without a JavaScript fetch.');
  const publicIds = new Set(data.schools.map(school => school.id));
  // Colleges with a school page link to /schools/<slug>/ (ids in the embedded map); the rest keep the school view.
  const schoolPages = JSON.parse(await fs.readFile(path.join(ROOT, 'dist/data/school-pages.json'), 'utf8')).ids;
  const staticIds = new Set([...html.matchAll(/href="\/school\.html\?school=([^"]+)"/g)].map(match => decodeURIComponent(match[1])));
  for (const [id, page] of Object.entries(schoolPages)) assert(html.includes('href="' + page + '"'), id + ' links to its school page.'), staticIds.add(id);
  const unexpectedIds = [...staticIds].filter(id => !publicIds.has(id)), missingIds = [...publicIds].filter(id => !staticIds.has(id));
  assert.equal(unexpectedIds.length, 0, `Static school links contain only the curated set; unexpected examples: ${unexpectedIds.slice(0, 5).join(', ')}`);
  assert.equal(missingIds.length, 0, `The no-script directory includes every curated school; missing examples: ${missingIds.slice(0, 5).join(', ')}`);
  const sitemap = await fs.readFile(path.join(ROOT, 'dist/sitemap.xml'), 'utf8');
  assert(sitemap.includes('<loc>https://degreesteps.com' + RANKINGS_PATH + '</loc>'));
  console.log(`PASS curated data, ${data.schools.length} unique sourced colleges, indexable initial results and canonical discovery`);
}

async function national(page, device, data, byId) {
  await navigate(page);
  assert.equal(await cards(page).count(), 12, 'The initial national results are a manageable page.');
  const main = normal(await page.locator('main').innerText());
  assert.match(main, /provisional/i, 'The preliminary nature of the assessment is visible.');
  assert.match(main, /coverage|confidence/i, 'Readers can see evidence limits beside ratings.');
  assert.doesNotMatch(main, /\b[1-5](?:\.\d)?\s*(?:stars|out of 5)\b/i, 'Planning assessments do not impersonate student star reviews.');
  for (const id of await ids(page)) assert(byId.has(id), 'Every visible result is an actual national school.');
  const schoolPagesById = JSON.parse(await fs.readFile(path.join(ROOT, 'dist/data/school-pages.json'), 'utf8')).ids;
  const noTemplate = data.schools.find(school => hasLevel(school.levels, 'bachelor') && school.actions.readyTemplates === 0 && data.schools.filter(other => other.name === school.name).length === 1 && !schoolPagesById[school.id]);
  assert(noTemplate);
  await search(page, noTemplate.name);
  assert((await ids(page)).includes(noTemplate.id), 'A school without a ready DegreeSteps plan remains findable.');
  const match = cards(page).filter({has: page.getByRole('heading', {name: noTemplate.name, exact: true})});
  assert(await match.isVisible());
  const profileLink = match.locator('a[href*="school.html?school="]').first();
  assert.equal(new URL(await profileLink.getAttribute('href'), ORIGIN).searchParams.get('school'), noTemplate.id, 'The school handoff keeps the actual national ID.');
  const leadOnly = data.schools.find(school => hasLevel(school.levels, 'bachelor') && school.relevance.providerLeadOnly && data.schools.filter(other => other.name === school.name).length === 1);
  assert(leadOnly, 'The research set includes a real provider lead whose exact institutional transfer policy remains to be verified.');
  await search(page, leadOnly.name);
  const leadCard = page.locator(`[data-school-id="${leadOnly.id}"]`), leadCopy = normal(await leadCard.innerText());
  assert.match(leadCopy, /provider.*(?:research )?lead/i, 'Provider directory evidence is visibly a research lead.');
  assert.match(leadCopy, /acceptance.*confirm|confirm.*acceptance|degree.*confirm/i, 'A provider listing does not become an acceptance guarantee.');
  await keyboardDialog(page, leadCard.locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
    const content = normal(await dialog.innerText());
    assert.match(content, /why this college is included/i);
    for (const reason of leadOnly.relevance.reasons) assert(content.includes(normal(reason.label)), 'The actual inclusion reason is available to the reader.');
  });
  const wgu = byId.get('wgu'), reviewedPolicy = wgu?.transferPolicy;
  assert(reviewedPolicy?.sourceIds.length > 0 && reviewedPolicy.levels.includes('bachelor') && reviewedPolicy.modalities.includes('online'), 'The WGU regression uses its actual reviewed undergraduate online transfer policy.');
  await select(page, '#rankings-modality', 'online');
  await search(page, wgu.name);
  const wguCard = page.locator('[data-school-id="wgu"]');
  assert.equal(normal(await wguCard.locator('.rankings-fact-text').innerText()), 'Program-specific transfer limits', 'A reviewed WGU policy remains visible without making its Project Management example a universal transfer limit.');
  assert.match(normal(await wguCard.innerText()), /Reviewed bachelor’s online policy/i, 'The card keeps the reviewed degree level and delivery scope.');
  assert(!normal(await wguCard.innerText()).includes(normal(reviewedPolicy.label)), 'The example-specific CU count is reserved for its qualified source disclosure.');
  await keyboardDialog(page, wguCard.locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
    const content = normal(await dialog.innerText());
    assert(content.includes(normal(reviewedPolicy.label)) && content.includes(normal(reviewedPolicy.note)), 'The policy retains its degree example and theoretical-bound qualification.');
    const transferComponent = dialog.locator('.rankings-component-list > div').filter({hasText: 'Transfer opportunity'});
    assert.equal(await transferComponent.count(), 1);
    assert.match(normal(await transferComponent.innerText()), /Unknown.*neutral prior/i, 'Showing the reviewed WGU policy does not invent a comparable transfer score.');
    const links = await dialog.locator('a[href]').evaluateAll(nodes => nodes.map(node => node.href));
    for (const sourceId of reviewedPolicy.sourceIds) {
      const source = sourcesFor(data, wgu).find(source => source.id === sourceId);
      assert(source?.kind === 'official' && links.includes(new URL(source.url).href), 'The displayed policy keeps its original official citations.');
    }
  });
  mark(device, 'curated list and a relevant school without a ready plan', {listedColleges: data.schools.length, schoolId: noTemplate.id, providerLeadId: leadOnly.id, reviewedTransferPolicySchool: 'wgu'});
  return noTemplate;
}

function hasLevel(levels, wanted) {
  const graduate = ['graduate', 'master', 'doctorate', 'specialist'];
  return wanted === 'any' || levels.some(level => level === wanted || graduate.includes(wanted) && graduate.includes(level));
}

async function filters(page, device, data, byId) {
  await reset(page);
  await select(page, '#rankings-state', 'CA');
  assert((await ids(page)).length > 0, 'State filtering finds colleges in California.');
  for (const id of await ids(page)) assert.equal(byId.get(id).state, 'CA');
  mark(device, 'state filter returns the selected state');
  await select(page, '#rankings-state', '');
  for (const level of ['associate', 'graduate']) {
    await select(page, '#rankings-level', level);
    assert((await ids(page)).length > 0, 'The national population contains ' + level + ' institutions.');
    for (const id of await ids(page)) assert(hasLevel(byId.get(id).levels, level), 'Displayed school offers the selected level.');
  }
  const wgu = byId.get('wgu');
  await search(page, wgu.name);
  const graduateWgu = page.locator('[data-school-id="wgu"]');
  assert.match(normal(await graduateWgu.locator('.rankings-fact-text').innerText()), /Not yet confirmed/i, 'WGU graduate results do not inherit the undergraduate Project Management transfer example.');
  assert(!normal(await graduateWgu.innerText()).includes(normal(wgu.transferPolicy.label)));
  await keyboardDialog(page, graduateWgu.locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
    assert(!normal(await dialog.innerText()).includes(normal(wgu.transferPolicy.label)), 'The graduate source disclosure does not apply an undergraduate policy to that cohort.');
  });
  await select(page, '#rankings-level', 'bachelor');
  await select(page, '#rankings-modality', 'campus');
  const umpi = byId.get('umpi');
  assert(umpi?.transferPolicy?.modalities.includes('online') && !umpi.transferPolicy.modalities.includes('campus'));
  await search(page, umpi.name);
  const campusUmpi = page.locator('[data-school-id="umpi"]');
  assert.match(normal(await campusUmpi.locator('.rankings-fact-text').innerText()), /Not yet confirmed/i, 'A campus discovery result does not inherit the reviewed online-family transfer policy.');
  assert(!normal(await campusUmpi.innerText()).includes(normal(umpi.transferPolicy.label)));
  await keyboardDialog(page, campusUmpi.locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
    assert(!normal(await dialog.innerText()).includes(normal(umpi.transferPolicy.label)), 'The campus source disclosure keeps the online policy outside the selected scope.');
  });
  await search(page, '');
  await select(page, '#rankings-modality', 'any');
  mark(device, 'associate and graduate level scope');
  await select(page, '#rankings-level', 'bachelor');
  for (const modality of ['online', 'campus']) {
    await select(page, '#rankings-modality', modality);
    assert((await ids(page)).length > 0, 'There are nationally sourced ' + modality + ' options.');
    for (const id of await ids(page)) {
      const school = byId.get(id), exact = school.programScopes.some(scope => hasLevel(scope.levels, 'bachelor') && scope.modalities.includes(modality));
      assert(exact || school.modalities.includes(modality), 'A delivery discovery result needs exact or explicitly institution-wide evidence.');
      if (!exact) assert.match(normal(await page.locator(`[data-school-id="${id}"]`).innerText()), /selected degree format still needs confirmation|degree.*format.*confirm/i, 'Institution-wide options do not claim the selected degree format has been verified.');
    }
  }
  mark(device, 'online and campus discovery keep the selected degree scope explicit');
  await select(page, '#rankings-modality', 'any');
  await select(page, '#rankings-plans', 'ready');
  assert((await ids(page)).length > 0);
  for (const id of await ids(page)) assert(byId.get(id).actions.readyTemplates > 0);
  await select(page, '#rankings-plans', 'any');
  assert.equal(await cards(page).count(), 12, 'Clearing the plan filter restores the wider national market.');
  mark(device, 'optional ready-plan filter does not become the default market');
}

async function closedPrograms(page, device, data) {
  await reset(page);
  await select(page, '#rankings-modality', 'online');
  await search(page, 'Northern Arizona University');
  assert(data.schools.some(school => school.id === 'ipeds-105330'), 'NAU remains a relevant institution.');
  for (const level of ['bachelor', 'graduate']) {
    await select(page, '#rankings-level', level);
    const card = page.locator('[data-school-id="ipeds-105330"]');
    await keyboardDialog(page, card.locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
      const notice = dialog.locator('.rankings-program-availability');
      assert.equal(await notice.count(), 1);
      const text = normal(await notice.innerText());
      assert.match(text, /Excluded from current format ratings/);
      assert.match(text, /Checked 2026-12-05/);
      assert.match(text, level === 'bachelor' ? /after summer 2024/i : /May 31, 2027/);
      const citations = await notice.locator('a').evaluateAll(links => links.map(link => link.href));
      assert(citations.length > 0, 'The closure notice retains official citations.');
      for (const href of citations) assert.equal(new URL(href).hostname, 'catalog.nau.edu');
      assert.doesNotMatch(normal(await dialog.innerText()), /A documented self-paced or competency format is available in this cohort/);
      if (level === 'bachelor') await page.screenshot({path: path.join(OUTPUT, 'nau-availability-' + device + '.png'), fullPage: false});
    });
  }
  await select(page, '#rankings-modality', 'campus');
  await keyboardDialog(page, page.locator('[data-rating-id="ipeds-105330"]'), page.locator('#rankings-evidence'), async dialog => {
    assert.equal(await dialog.locator('.rankings-program-availability').count(), 0, 'Online closures do not imply that NAU campus degrees closed.');
  });
  mark(device, 'closed self-paced programs are excluded and explained without hiding NAU or its campus options');
}

async function pagination(page, device, data) {
  await reset(page);
  const first = await ids(page);
  assert.equal(first.length, 12);
  await page.locator('[data-rankings-more]').click();
  const expanded = await ids(page);
  assert.equal(expanded.length, 24, 'Show more exposes the next page of actual colleges.');
  assert.deepEqual(expanded.slice(0, 12), first, 'Pagination retains the previous order.');
  assert.equal(new Set(expanded).size, expanded.length, 'Pagination does not repeat schools.');
  await select(page, '#rankings-state', 'CA');
  assert.equal(await cards(page).count(), Math.min(12, data.schools.filter(school => school.state === 'CA' && hasLevel(school.levels, 'bachelor')).length), 'Changing a filter starts at the first results page.');
  await responsive(page, 'paginated rankings');
  mark(device, 'pagination is stable, unique and resets with filters');
}

async function orderAndEvidenceFilters(page, device, data, byId) {
  await reset(page);
  const initial = await ids(page);
  await select(page, '#rankings-sort', 'name');
  const alphabetical = (await ids(page)).map(id => publicName(byId.get(id)));
  assert.deepEqual(alphabetical, [...alphabetical].sort((a, b) => a.localeCompare(b)), 'Name sort produces the requested alphabetic order.');
  await select(page, '#rankings-sort', 'rating');
  assert.deepEqual(await ids(page), initial, 'Returning to rating restores the same stable school order.');
  await page.locator('[data-rankings-more]').click();
  const displayed = await cards(page).evaluateAll(nodes => nodes.map(node => ({id: node.dataset.schoolId, score: parseInt(node.querySelector('.rankings-score strong').textContent, 10)})));
  let tiedPairs = 0;
  const tierOf = school => school.transferEvidence.state === 'published-limit' ? 0 : school.transferEvidence.tier;
  const evidenced = value => ['documented', 'reported'].includes(value.status);
  const campusPriority = school => (evidenced(school.campus) ? 1 : 0) + (evidenced(school.campus) && evidenced(school.athletics) ? 1 : 0);
  for (let index = 1; index < displayed.length; index++) {
    const before = displayed[index - 1], current = displayed[index];
    const beforeTier = tierOf(byId.get(before.id)), currentTier = tierOf(byId.get(current.id));
    assert(beforeTier <= currentTier, 'Colleges with a confirmed transfer policy are listed before those without one.');
    if (beforeTier === currentTier) assert(before.score >= current.score, 'Rating order is descending within each transfer-evidence group.');
    if (beforeTier === currentTier && before.score === current.score) {
      tiedPairs++;
      assert(campusPriority(byId.get(before.id)) >= campusPriority(byId.get(current.id)), 'Documented teaching campus and then varsity athletics break equal whole-number scores.');
    }
  }
  assert(tiedPairs > 0, 'The real national sample exercises at least one score tie.');
  mark(device, 'alphabetical sort and stable campus/athletics tie order', {tiedPairs});
  await select(page, '#rankings-athletics', 'varsity');
  assert((await ids(page)).length > 0);
  for (const id of await ids(page)) assert(['documented', 'reported'].includes(byId.get(id).athletics.status), 'The athletics filter uses explicit sourced positive evidence.');
  await select(page, '#rankings-athletics', 'any');
  const coverageOption = await page.locator('#rankings-coverage option').evaluateAll(nodes => nodes.map(node => node.value).find(value => Number(value) > 0));
  assert(coverageOption, 'Readers can filter evidence coverage.');
  await select(page, '#rankings-coverage', coverageOption);
  assert((await ids(page)).length > 0);
  for (const text of await cards(page).locator('[data-rating-id]').allInnerTexts()) assert(Number(text.match(/(\d+)%/)[1]) >= Number(coverageOption));
  await select(page, '#rankings-coverage', 'any');
  const hasAccreditationFilter = await page.locator('#rankings-accreditation').count() > 0;
  if (hasAccreditationFilter) await select(page, '#rankings-accreditation', 'regional');
  else {
    assert(data.schools.every(school => ['reported-active', 'source-reviewed-institutional'].includes(school.accreditation?.status) && activeAgencies(school.accreditation).length > 0), 'An omitted accreditation filter is appropriate only when every included college meets the criterion.');
    assert(await page.locator('[data-accreditation-eligibility]').isVisible(), 'All-included accreditation eligibility remains visible.');
  }
  const accredited = await ids(page);
  assert(accredited.length > 0, 'The optional accreditation filter finds official positive matches.');
  for (const id of accredited) {
    const school = byId.get(id), accreditation = school.accreditation;
    assert(['reported-active', 'source-reviewed-institutional'].includes(accreditation?.status), 'An accreditation filter result needs positive institution evidence.');
    assert(activeAgencies(accreditation).length > 0 && accreditation.sourceIds.length > 0, 'A positive accreditation result identifies an active agency and evidence.');
    for (const sourceId of accreditation.sourceIds) assert(sourcesFor(data, school).some(source => source.id === sourceId && source.kind === 'official'), 'The accreditation match resolves to official source evidence.');
  }
  const firstAccredited = byId.get(accredited[0]), accreditation = firstAccredited.accreditation;
  await keyboardDialog(page, page.locator(`[data-rating-id="${firstAccredited.id}"]`), page.locator('#rankings-evidence'), async dialog => {
    const content = normal(await dialog.innerText());
    assert.match(content, /institutional accreditation/i);
    for (const agency of activeAgencies(accreditation)) assert(content.includes(agency.name), 'The actual active accrediting agency is named.');
    assert(content.includes(accreditation.checkedOn), 'The accreditation evidence check date is visible.');
    assert.match(content, /institution|location|branch|scope/i, 'The agency record keeps its institution or location scope.');
  });
  const priorScore = displayed.find(item => item.id === firstAccredited.id);
  if (priorScore) assert.equal(parseInt(await page.locator(`[data-school-id="${firstAccredited.id}"] .rankings-score strong`).innerText(), 10), priorScore.score, 'Filtering accreditation does not add points to the opportunity score.');
  if (hasAccreditationFilter) await select(page, '#rankings-accreditation', 'any');
  assert.deepEqual(await ids(page), initial, 'Clearing accreditation restores the wider market, including schools whose accreditation has not been matched.');
  const unmatchedAccreditation = data.schools.find(school => hasLevel(school.levels, 'bachelor') && !activeAgencies(school.accreditation).length && data.schools.filter(other => other.name === school.name).length === 1);
  if (unmatchedAccreditation) {
    await search(page, unmatchedAccreditation.name);
    await keyboardDialog(page, page.locator(`[data-rating-id="${unmatchedAccreditation.id}"]`), page.locator('#rankings-evidence'), async dialog => {
      const content = normal(await dialog.innerText());
      assert.match(content, /accreditation has not been confirmed/i, 'Missing accreditation evidence is explicitly unconfirmed.');
      assert.match(content, /not a determination.*unaccredited/i, 'The missing record is not presented as a finding that the institution is unaccredited.');
    });
    await search(page, '');
  }
  mark(device, 'sourced athletics, coverage and institutional accreditation', {accreditationFilterAvailable: hasAccreditationFilter, unmatchedAccreditationInResearchSet: Boolean(unmatchedAccreditation)});
}

async function compare(page, device, byId) {
  await reset(page);
  const first = (await ids(page)).slice(0, 3);
  for (const id of first) await page.locator(`[data-compare-id="${id}"]`).click();
  const tray = page.locator('[data-compare-tray]');
  assert(await tray.isVisible());
  assert.match(await tray.innerText(), /3 of 3 colleges selected/);
  assert(await cards(page).nth(3).locator('[data-compare-id]').isDisabled(), 'The shortlist enforces the three-college limit.');
  assert.equal(new URL(page.url()).searchParams.get('compare'), first.join(','), 'A shared URL retains the selected school identities.');
  await keyboardDialog(page, page.locator('[data-open-comparison]'), page.locator('#rankings-comparison'), async dialog => {
    const columns = await dialog.locator('thead th[scope="col"] a').allInnerTexts();
    assert.deepEqual(columns, first.map(id => publicName(byId.get(id))), 'The comparison keeps all three chosen colleges in order.');
    const content = normal(await dialog.innerText());
    for (const term of [/Evidence coverage/i, /Possible score range/i, /Published tuition/i, /Transfer opportunity/i, /Teaching campus/i, /Military evidence/i, /Your next step/i]) assert.match(content, term);
    assert.match(content, /institutional accreditation/i, 'Institutional accreditation is a separate comparison fact.');
    for (const id of first) for (const agency of activeAgencies(byId.get(id).accreditation)) assert(content.includes(agency.name) || content.includes(agency.code), 'The comparison identifies the actual active accrediting agency.');
    assert.match(content, /not personal finish-price estimates/i);
    assert.equal(await dialog.locator('tbody tr:last-child a').count(), 3, 'Every compared school has a next step.');
    const region = dialog.locator('[role="region"]');
    assert.equal(await region.getAttribute('tabindex'), '0', 'A narrow comparison table is reachable by keyboard.');
    if (await region.evaluate(element => element.scrollWidth > element.clientWidth + 1)) {
      await region.focus();
      await region.press('ArrowRight');
      const deadline = Date.now() + 1500;
      while (await region.evaluate(element => element.scrollLeft === 0) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
      assert(await region.evaluate(element => element.scrollLeft > 0), 'ArrowRight actually scrolls the focused comparison region.');
    }
  });
  await page.locator('[data-clear-comparison]').click();
  assert.equal(await tray.isVisible(), false, 'The reader can clear the shortlist.');
  assert.equal(new URL(page.url()).searchParams.has('compare'), false);
  mark(device, 'three-college comparison with keyboard dismissal and complete next steps');
}

async function disclosures(page, device, data, byId) {
  await reset(page);
  await keyboardDialog(page, page.locator('[data-open-methodology]').first(), page.locator('#rankings-methodology'), async dialog => {
    const content = normal(await dialog.innerText());
    for (const term of [/30%|30\s*%/, /25%|25\s*%/, /50\/100|neutral/i, /unknown|missing/i, /recognition|reputation/i, /campus/i, /athletics/i]) assert.match(content, term, 'The visible method explains how the ordering works.');
  });
  const id = (await ids(page))[0], school = byId.get(id);
  await keyboardDialog(page, page.locator(`[data-rating-id="${id}"]`), page.locator('#rankings-evidence'), async dialog => {
    assert.equal(normal(await dialog.locator('h2').innerText()), publicName(school));
    const content = normal(await dialog.innerText());
    for (const term of [/provisional/i, /evidence confidence/i, /possible score range/i, /unknown.*neutral prior/i, /not.*statistical confidence interval/i, /not.*personalized cost to finish|separate from.*personalized cost to finish/i]) assert.match(content, term);
    const range = content.match(/possible score range is (\d+)–(\d+)/i);
    assert(range && Number(range[2]) - Number(range[1]) >= 10, 'The unscored recognition dimension remains inside the visible uncertainty range.');
    assert.match(content, /Recognition and outcomes.*Unknown/i, 'Unavailable reputation/outcomes evidence is visibly unknown.');
    const sourceLinks = await dialog.locator('.rankings-sources a').evaluateAll(nodes => nodes.map(node => node.href));
    assert(sourceLinks.length > 0);
    assert.match(content, /IPEDS|National Center for Education Statistics|federal/i, 'The source disclosure exposes national provenance.');
    for (const source of sourcesFor(data, school)) {
      assert(sourceLinks.includes(new URL(source.url).href), 'The school citation is exposed as a real source link.');
      assert(content.includes(source.checkedOn), 'The source check date is visible.');
    }
    if (school.tuition?.amount != null) {
      assert(content.includes(new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}).format(school.tuition.amount)));
      assert.match(content, /\/ year/);
      assert(content.includes(String(school.tuition.academicYear || school.tuition.year)), 'Published tuition retains its data year.');
    }
  });
  const pricedSchool = data.schools.find(item => item.tuition?.amount != null && hasLevel(item.levels, 'bachelor') && data.schools.filter(other => other.name === item.name).length === 1);
  assert(pricedSchool, 'Positive published-price QA needs the pending national annual tuition import; the HD directory alone has no prices.');
  await search(page, pricedSchool.name);
  const pricedCard = page.locator(`[data-school-id="${pricedSchool.id}"]`);
  const publishedPrice = normal(await pricedCard.locator('.rankings-facts > div').first().innerText());
  assert(publishedPrice.includes(new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}).format(pricedSchool.tuition.amount)));
  assert.match(publishedPrice, /\/ year/, 'The annual institutional figure is labelled per year.');
  assert(publishedPrice.includes(String(pricedSchool.tuition.academicYear || pricedSchool.tuition.year)), 'The published annual figure retains its actual academic year.');
  if (pricedSchool.tuition.basis) assert(publishedPrice.includes(pricedSchool.tuition.basis), 'The published in-state, out-of-state or other cohort basis remains visible.');
  let unknownPrice = data.schools.find(item => item.tuition?.amount == null && data.schools.filter(other => other.name === item.name).length === 1), unknownPriceLevel = 'any';
  if (!unknownPrice) {
    unknownPrice = data.schools.find(item => hasLevel(item.levels, 'graduate') && !(item.tuition?.levels || []).includes('graduate') && data.schools.filter(other => other.name === item.name).length === 1);
    unknownPriceLevel = 'graduate';
  }
  assert(unknownPrice, 'The actual research set includes a degree cohort whose tuition has not been reported.');
  await select(page, '#rankings-level', unknownPriceLevel);
  await search(page, unknownPrice.name);
  const unknownCard = page.locator(`[data-school-id="${unknownPrice.id}"]`);
  await unknownCard.waitFor();
  const displayedPrice = normal(await unknownCard.locator('.rankings-facts > div').first().innerText());
  assert.match(displayedPrice, /Not yet confirmed|unknown/i);
  assert.doesNotMatch(displayedPrice, /\$0\b|\bfree\b/i, 'Missing tuition does not become a free college.');
  await navigate(page, '/rankings/methodology/', {ready: false});
  const fullMethod = normal(await page.locator('main').innerText());
  for (const term of [/historical/i, /academic year/i, /in-state|residency/i, /50\/100/, /not.*statistical confidence interval/i, /not.*reputation|reputation.*not invented/i]) assert.match(fullMethod, term, 'The full method discloses the material comparison limits.');
  assert(fullMethod.includes(data.asOf), 'The full methodology retains the dataset review date.');
  const weightRows = page.locator('.rankings-method-table tbody tr');
  assert.equal(await weightRows.count(), 5);
  for (const row of await weightRows.all()) {
    assert.equal(await row.locator('th,td').count(), 3, 'Every weight has its own readable explanation cell.');
    assert.equal(await row.locator('th[scope="row"]').count(), 1, 'Weight labels retain semantic row headers.');
  }
  await navigate(page);
  mark(device, 'methodology and school sources expose provisional scores, unknowns, dates and annual tuition');
}

async function military(page, device, data, byId) {
  await reset(page);
  await select(page, '#rankings-military', 'credit');
  assert((await ids(page)).length > 0, 'There are documented military-credit policies to investigate.');
  for (const id of await ids(page)) {
    const school = byId.get(id), badge = badgesFor(data, school).find(badge => ['documented', 'reported'].includes(badge.status) && /credit|jst|ccaf/i.test(badge.id + ' ' + badge.label));
    assert(badge && badge.sourceIds.length > 0, 'The military-credit filter requires an explicit sourced military-credit signal.');
    for (const sourceId of badge.sourceIds) assert(sourcesFor(data, school).some(source => source.id === sourceId && source.kind === 'official'), 'The positive military signal resolves to official evidence.');
    if (badge.status === 'reported') assert.match(badge.label, /reported.*20\d\d/i, 'Historical reported support keeps its evidence year.');
  }
  const militaryLink = page.locator('[data-rankings-view-link="military"]');
  assert(await militaryLink.isVisible(), 'A distinct military-support view is discoverable.');
  await militaryLink.click();
  await page.waitForLoadState('networkidle');
  await page.locator('[data-rankings-ready="true"]').waitFor();
  assert.match(await page.locator('h1').innerText(), /military|supports your service/i);
  assert.equal(await page.locator('[data-rankings-root]').getAttribute('data-rankings-view'), 'military', 'The military link opens its distinct support view.');
  assert.match(normal(await cards(page).first().innerText()), /Support rating|military support/i);
  await keyboardDialog(page, cards(page).first().locator('[data-rating-id]'), page.locator('#rankings-evidence'), async dialog => {
    const content = normal(await dialog.innerText());
    assert.match(content, /Provisional military support rating/);
    assert.match(content, /do not establish universal VA approval|individual eligibility/i);
    assert.match(content, /military training credit|military.*contact/i, 'Support dimensions are explicit.');
  });
  mark(device, 'military credit filtering and a distinct provisional support view');
}

async function schoolHandoffs(page, device, data) {
  const insights = JSON.parse(await fs.readFile(path.join(ROOT, 'dist/data/school-insights.json'), 'utf8'));
  const knownNames = new Set(insights.schools.map(item => normal(item.name).toLowerCase()));
  const broad = data.schools.filter(item => item.actions.readyTemplates === 0 && item.name.length < 110 && !knownNames.has(normal(item.name).toLowerCase())).slice(0, 2);
  assert.equal(broad.length, 2, 'Broad national handoffs exercise institutions outside the original insight profiles.');
  for (const school of broad) {
    await navigate(page, '/school.html?school=' + encodeURIComponent(school.id), {ready: false});
    await page.getByRole('heading', {name: school.name, exact: true, level: 1}).waitFor();
    const plans = page.locator('#school-plans');
    assert.match(normal(await plans.innerText()), /no complete|not available|0 ready|0 complete|no.*template/i, 'The absence of a complete degree template is clear.');
    const build = plans.locator('a[href*="degree-audit.html"]');
    const request = plans.locator('a[href*="request-plan.html"]');
    assert(await build.isVisible() && await request.isVisible(), 'The school has both a build-outline path and an official-degree research path.');
    for (const action of [build, request]) assert.equal(new URL(await action.getAttribute('href'), ORIGIN).searchParams.get('school'), school.name, 'Next steps retain the chosen national school name.');
    const source = page.locator('#school-content a[target="_blank"]').first();
    if (school.programsUrl || school.website) assert(await source.count() > 0, 'The broad profile exposes a published college information link.');
    const currentDraft = await snapshot(page);
    await build.click();
    await page.waitForURL('**/degree-audit.html?school=*');
    await page.locator('#audit-import-form [name="school"]').waitFor();
    assert.equal(await page.locator('#audit-import-form [name="school"]').inputValue(), school.name, 'Build outline starts with the actual selected institution.');
    assert.equal(await snapshot(page), currentDraft, 'Opening the outline form does not change the saved degree draft.');
  }
  await navigate(page, '/school.html?school=qa-no-such-national-school', {ready: false});
  assert.match(normal(await page.locator('#school-content').innerText()), /not matched|not.*sourced profile|not.*matched|could not.*match/i, 'An unknown school ID has an honest, nonfatal fallback.');
  assert(await page.locator('#school-content a[href*="degree-audit.html"]').count() > 0, 'Unknown identity still has a useful degree outline next step.');
  assert.equal(await snapshot(page), null, 'School insights and outline forms do not create or replace a private degree draft.');
  mark(device, 'national schools without templates open the correct profile and safe outline form', {schools: broad.map(item => item.id)});
}

async function sourceOutage(device, viewport) {
  const context = await browser.newContext({viewport, serviceWorkers: 'block', userAgent: HUMAN_VISITOR_UA});
  await emulateHumanVisitor(context);
  let page;
  try {
    const fixture = await mount(context, device + '-source-outage', {sourceFailure: true});
    page = await context.newPage();
    page.on('pageerror', error => errors.push({device, message: error.message}));
    await navigate(page, RANKINGS_PATH, {ready: false});
    await page.locator('[data-rankings-error]').waitFor({state: 'visible'});
    const text = normal(await page.locator('[data-rankings-error]').innerText());
    assert.match(text, /load|unavailable|could|try/i, 'The unavailable source is explained visibly.');
    assert(await page.locator('[data-rankings-retry]').isVisible());
    assert.doesNotMatch(normal(await page.locator('main').innerText()), /\b0 (?:ranked )?colleges\b|Showing 0 of 0/i, 'A failed data load does not pretend that the national market is empty.');
    fixture.restoreSource();
    await page.locator('[data-rankings-retry]').click();
    await page.locator('[data-rankings-ready="true"]').waitFor();
    assert.equal(await page.locator('[data-rankings-error]').isVisible(), false);
    assert.equal(await cards(page).count(), 12, 'Retry restores real source-backed national results.');
    await responsive(page, 'source retry');
    mark(device, 'source outage is visible and retry restores real results');
  } catch (error) {
    if (page) await page.screenshot({path: path.join(OUTPUT, 'failure-' + device + '-source-outage.png'), fullPage: true}).catch(() => {});
    throw error;
  } finally {await context.close();}
}

(async () => {
  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'dist', DATA_PATH), 'utf8'));
  await fixtures(data);
  if (process.argv.includes('--fixtures-only')) return;
  const {chromium} = require('playwright');
  const byId = new Map(data.schools.map(school => [school.id, school]));
  await fs.mkdir(OUTPUT, {recursive: true});
  const devices = [['desktop', {width: 1440, height: 1000}], ['phone', {width: 390, height: 844}], ['small-phone', {width: 320, height: 844}]];
  const deviceResults = devices.map(([device, viewport]) => ({device, viewport, journeys: 0}));
  const start = performance.now();
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
    const settled = await runDevicePool(devices, async ([device, viewport], index) => {
      const context = await browser.newContext({viewport, serviceWorkers: 'block', userAgent: HUMAN_VISITOR_UA});
      await emulateHumanVisitor(context);
      let page;
      try {
        await mount(context, device);
        page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', error => errors.push({device, message: error.message}));
        page.on('response', response => {if (response.status() >= 400) failures.push({device, status: response.status(), url: response.url()});});
        await national(page, device, data, byId);
        await reset(page);
        if (device !== 'small-phone') {
          await cards(page).first().evaluate(element => scrollTo(0, scrollY + element.getBoundingClientRect().top - 88));
          await page.screenshot({path: path.join(OUTPUT, 'rankings-' + device + '.png'), fullPage: false});
        }
        await filters(page, device, data, byId);
        await closedPrograms(page, device, data);
        await pagination(page, device, data);
        await orderAndEvidenceFilters(page, device, data, byId);
        await compare(page, device, byId);
        await disclosures(page, device, data, byId);
        assert.equal(await snapshot(page), null, 'Browsing, filtering and comparing colleges does not create a private plan.');
        await military(page, device, data, byId);
        await schoolHandoffs(page, device, data);
        await sourceOutage(device, viewport);
        deviceResults[index].journeys = results.filter(result => result.device === device).length;
        await responsive(page, 'school handoff');
      } catch (error) {
        if (page) await page.screenshot({path: path.join(OUTPUT, 'failure-' + device + '.png'), fullPage: true}).catch(() => {});
        throw error;
      } finally {await context.close(); deviceResults[index].contextClosed = true; deviceResults[index].journeys = results.filter(result => result.device === device).length;}
    }, 2);
    settled.forEach((result, index) => {deviceResults[index].status = result.status; if (result.status === 'rejected') deviceResults[index].error = result.reason.stack || String(result.reason);});
    const rejected = settled.filter(result => result.status === 'rejected');
    if (rejected.length) throw new AggregateError(rejected.map(result => result.reason), 'Rankings device journeys failed after every width completed.');
    assert.deepEqual(errors, [], 'Ranking and school journeys have no uncaught browser errors.');
    assert.deepEqual(failures, [], 'Real pages and assets resolve, outside the deliberate outage context.');
    assert.deepEqual(events.writes, [], 'No unexpected write method is attempted.');
    assert.deepEqual(events.remote, [], 'No third-party or college website receives a request.');
    assert.deepEqual(events.unexpectedAPI, [], 'No unexpected account, provider or data API is invoked.');
    assert.equal(events.mockedReads.filter(event => event.path.startsWith('/api/auth/') && !event.path.startsWith('/api/auth/status')).length, 0, 'No account operation is invoked.');
    assert(events.growth.some(({body}) => body.event === 'landing_view'), 'Page views still reach the mocked growth endpoint.');
    assert(events.growth.some(({body}) => body.event === 'entry_day'), 'A fresh visitor records an anonymous entry.');
    for (const event of events.growth) {
      assert.deepEqual(Object.keys(event.body).sort(), ['context', 'event'], 'Anonymous page counters contain no school choices or private records.');
      if (event.body.event === 'entry_day') assert.equal(event.body.context, 'workspace');
      else assert.equal(event.body.event, 'landing_view');
    }
    console.log(`${journeyCount} curated rankings browser journeys passed across 1440, 390 and 320 pixels.`);
  } finally {
    if (browser) await browser.close();
    const summary = {rankingsJourneys: journeyCount, listedColleges: data.schools.length, widths: devices.map(([, viewport]) => viewport.width), screenshots: ['rankings-desktop.png', 'rankings-phone.png'], durationMs: Math.round(performance.now() - start), browserErrors: errors, failedResponses: failures, unexpectedWrites: events.writes.length, unexpectedAPICalls: events.unexpectedAPI.length, externalRequests: events.remote.length, mockedGrowthEvents: events.growth.length, deliberateSourceFailures: events.expectedFailures.length, devices: deviceResults, journeys: results};
    await fs.writeFile(path.join(OUTPUT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    await fs.writeFile(path.join(OUTPUT, 'request-receipt.json'), JSON.stringify(events, null, 2) + '\n');
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
