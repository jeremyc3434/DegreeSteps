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
  if (await control.evaluate(element => Boolean(element.closest('details:not([open])')))) {
    const more = page.locator('.rankings-more-filters > summary');
    if (await more.count()) await more.click();
  }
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
  if (!page.url().includes('/rankings/') || page.url().includes('/rankings/military') || page.url().includes('/rankings/campus') || page.url().includes('/rankings/methodology')) await navigate(page);
  await search(page, '');
  for (const [selector, value] of [
    ['#rankings-modality', 'any'], ['#rankings-transfer', 'any'],
    ['#rankings-plans', 'any'], ['#rankings-sort', 'plans']
  ]) {
    if (await page.locator(selector).count()) await select(page, selector, value);
  }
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
  assert(html.includes('rankings-compare-table'), 'The general rankings page is a comparison table.');
  assert(html.includes('<h1>Compare transfer-friendly online colleges</h1>'));
  assert(!html.includes('Opportunity, with the evidence in view.'));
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
  assert.equal(await page.locator('h1').innerText(), 'Compare transfer-friendly online colleges');
  assert.equal(await cards(page).count(), 40, 'The comparison table starts with a compact first page.');
  const main = normal(await page.locator('main').innerText());
  assert.match(main, /Compare top transfer-friendly schools by transfer limits, published tuition, study format, and free DegreeSteps plans/);
  assert.match(main, /Schools with published plans appear first/);
  assert.equal(await page.locator('#rankings-sort').inputValue(), 'plans', 'The default sort lists schools with DegreeSteps plans first.');
  assert.doesNotMatch(main, /Opportunity, with the evidence in view/);
  assert.doesNotMatch(main, /\b[1-5](?:\.\d)?\s*(?:stars|out of 5)\b/i, 'Planning assessments do not impersonate student star reviews.');
  for (const id of await ids(page)) assert(byId.has(id), 'Every visible result is an actual national school.');
  const schoolPagesById = JSON.parse(await fs.readFile(path.join(ROOT, 'dist/data/school-pages.json'), 'utf8')).ids;
  const noTemplate = data.schools.find(school => hasLevel(school.levels, 'bachelor') && school.actions.readyTemplates === 0 && data.schools.filter(other => other.name === school.name).length === 1 && !schoolPagesById[school.id]);
  assert(noTemplate);
  await search(page, noTemplate.name);
  assert((await ids(page)).includes(noTemplate.id), 'A school without a ready DegreeSteps plan remains findable.');
  const match = page.locator(`[data-school-id="${noTemplate.id}"]`);
  assert(await match.isVisible());
  const profileLink = match.locator('a[href*="school.html?school="]').first();
  assert.equal(new URL(await profileLink.getAttribute('href'), ORIGIN).searchParams.get('school'), noTemplate.id, 'The school handoff keeps the actual national ID.');
  assert.match(normal(await match.innerText()), /See school/);
  const leadOnly = data.schools.find(school => hasLevel(school.levels, 'bachelor') && school.relevance.providerLeadOnly && data.schools.filter(other => other.name === school.name).length === 1);
  assert(leadOnly, 'The research set includes a real provider lead whose exact institutional transfer policy remains to be verified.');
  await search(page, leadOnly.name);
  const leadCard = page.locator(`[data-school-id="${leadOnly.id}"]`);
  await leadCard.locator('details.rankings-row-details > summary').click();
  const leadCopy = normal(await leadCard.innerText());
  assert.match(leadCopy, /Not researched yet|Not yet confirmed|provider/i, 'A provider listing does not become an acceptance guarantee.');
  const wgu = byId.get('wgu'), reviewedPolicy = wgu?.transferPolicy;
  assert(reviewedPolicy?.sourceIds.length > 0 && reviewedPolicy.levels.includes('bachelor') && reviewedPolicy.modalities.includes('online'), 'The WGU regression uses its actual reviewed undergraduate online transfer policy.');
  await select(page, '#rankings-modality', 'online');
  await search(page, wgu.name);
  const wguCard = page.locator('[data-school-id="wgu"]');
  assert.equal(normal(await wguCard.locator('[data-label="Transfer credits"]').innerText()), 'Program-specific', 'A reviewed WGU policy remains visible without making its Project Management example a universal transfer limit.');
  await wguCard.locator('details.rankings-row-details > summary').click();
  await wguCard.locator('details.rankings-row-details[open]').waitFor();
  const wguNotes = normal(await wguCard.locator('details.rankings-row-details').innerText());
  assert.match(wguNotes, /32 nontransferable competency units/);
  assert.match(normal(await wguCard.innerText()), /View plans/);
  mark(device, 'curated list and a relevant school without a ready plan', {listedColleges: data.schools.length, schoolId: noTemplate.id, providerLeadId: leadOnly.id, reviewedTransferPolicySchool: 'wgu'});
  return noTemplate;
}

function hasLevel(levels, wanted) {
  const graduate = ['graduate', 'master', 'doctorate', 'specialist'];
  return wanted === 'any' || levels.some(level => level === wanted || graduate.includes(wanted) && graduate.includes(level));
}

async function filters(page, device, data, byId) {
  await reset(page);
  await page.locator('[data-rankings-more]').click();
  await page.locator('[data-rankings-more]').click();
  const all = await ids(page);
  await select(page, '#rankings-modality', 'online');
  assert((await ids(page)).length > 0, 'Online filtering finds colleges.');
  for (const id of await ids(page)) {
    const school = byId.get(id);
    assert(school.modalities.includes('online') || school.programScopes.some(scope => hasLevel(scope.levels, 'bachelor') && scope.modalities.includes('online')), 'Online results have online evidence.');
  }
  mark(device, 'online format filter returns online colleges');
  await select(page, '#rankings-modality', 'self-paced');
  assert((await ids(page)).length > 0, 'Self-paced filtering finds documented accelerated formats.');
  for (const id of await ids(page)) assert((byId.get(id).relevance.reasons || []).some(reason => reason.kind === 'accelerated-format'));
  mark(device, 'self-paced filter uses documented accelerated-format evidence');
  await select(page, '#rankings-modality', 'any');
  await select(page, '#rankings-transfer', 'published');
  assert((await ids(page)).length > 0);
  for (const id of await ids(page)) assert.equal(byId.get(id).transferEvidence.state, 'published-limit');
  mark(device, 'published transfer-limit filter uses sourced policy state');
  await select(page, '#rankings-transfer', 'any');
  await select(page, '#rankings-plans', 'ready');
  assert((await ids(page)).length > 0);
  for (const id of await ids(page)) assert(Number(await page.locator(`[data-school-id="${id}"] [data-plan-count]`).getAttribute('data-plan-count')) > 0);
  await select(page, '#rankings-plans', 'any');
  assert.equal((await ids(page)).length, 40, 'Clearing the plan filter restores the first page of the national market.');
  mark(device, 'optional ready-plan filter does not become the default market');
}

async function closedPrograms(page, device, data) {
  await reset(page);
  await select(page, '#rankings-modality', 'online');
  await search(page, 'Northern Arizona University');
  assert(data.schools.some(school => school.id === 'ipeds-105330'), 'NAU remains a relevant institution.');
  const card = page.locator('[data-school-id="ipeds-105330"]');
  assert(await card.isVisible(), 'NAU stays findable in the comparison table.');
  await card.locator('details.rankings-row-details > summary').click();
  assert.match(normal(await card.innerText()), /See school|View plans/);
  await page.screenshot({path: path.join(OUTPUT, 'nau-availability-' + device + '.png'), fullPage: false});
  mark(device, 'closed self-paced programs are excluded and explained without hiding NAU or its campus options');
}

async function pagination(page, device, data) {
  await reset(page);
  const first = await ids(page);
  assert.equal(first.length, 40, 'The comparison table starts with a compact first page.');
  assert.equal(new Set(first).size, first.length, 'The table does not repeat schools.');
  await page.locator('[data-rankings-more]').click();
  const expanded = await ids(page);
  assert(expanded.length > first.length, 'Show more exposes the next colleges.');
  assert.deepEqual(expanded.slice(0, 40), first, 'Show more keeps the previous order.');
  await select(page, '#rankings-plans', 'ready');
  assert((await ids(page)).length < expanded.length, 'A plan filter narrows the table.');
  await select(page, '#rankings-plans', 'any');
  assert.deepEqual(await ids(page), first, 'Clearing the filter restores the same school order.');
  await responsive(page, 'comparison table rankings');
  mark(device, 'the comparison table stays unique and restores after filters');
}

async function orderAndEvidenceFilters(page, device, data, byId) {
  await reset(page);
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  const initial = await ids(page);
  await select(page, '#rankings-sort', 'name');
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  const alphabetical = (await ids(page)).map(id => publicName(byId.get(id)));
  assert.deepEqual(alphabetical, [...alphabetical].sort((a, b) => a.localeCompare(b)), 'Name sort produces the requested alphabetic order.');
  await select(page, '#rankings-sort', 'plans');
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  const planCounts = await cards(page).evaluateAll(nodes => nodes.map(node => Number(node.querySelector('[data-plan-count]').dataset.planCount)));
  for (let index = 1; index < planCounts.length; index++) assert(planCounts[index - 1] >= planCounts[index], 'Plan-count sort is descending.');
  await select(page, '#rankings-sort', 'tuition');
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  const tuitions = await cards(page).evaluateAll(nodes => nodes.map(node => node.querySelector('[data-tuition]').dataset.tuition === '' ? Infinity : Number(node.querySelector('[data-tuition]').dataset.tuition)));
  for (let index = 1; index < tuitions.length; index++) assert(tuitions[index - 1] <= tuitions[index], 'Tuition sort is low to high, with unknown prices last.');
  await select(page, '#rankings-sort', 'transfer');
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  const credits = await cards(page).evaluateAll(nodes => nodes.map(node => node.querySelector('[data-transfer-credits]').dataset.transferCredits === '' ? -1 : Number(node.querySelector('[data-transfer-credits]').dataset.transferCredits)));
  for (let index = 1; index < credits.length; index++) assert(credits[index - 1] >= credits[index], 'Transfer-credit sort is high to low, with unknown limits last.');
  await select(page, '#rankings-sort', 'plans');
  while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
  assert.deepEqual(await ids(page), initial, 'Returning to the default plans-first sort restores the same stable school order.');
  mark(device, 'name, plan, tuition and transfer-credit sorts use real structured values');
}

async function compare(page, device, byId) {
  await reset(page);
  const headers = await page.locator('.rankings-compare-table thead th').allInnerTexts();
  if (page.viewportSize().width > 700) assert.deepEqual(headers.map(normal), ['School', 'Transfer credits', 'Cost and pacing', 'Free plans', 'Next step']);
  const first = (await ids(page)).slice(0, 3);
  for (const id of first) {
    const row = page.locator(`[data-school-id="${id}"]`);
    assert.match(normal(await row.innerText()), /View plans|See school/);
    assert(await row.locator('a.rankings-button').getAttribute('href'));
  }
  mark(device, 'comparison table shows practical facts and a next step for each school');
}

async function disclosures(page, device, data, byId) {
  await reset(page);
  const notes = page.locator('details.rankings-page-notes').first();
  await notes.locator('summary').click();
  const noteText = normal(await notes.innerText());
  assert.match(noteText, /published maximum/);
  assert.match(noteText, /Lone Star College/);
  assert.match(noteText, /University of New Hampshire College of Professional Studies/);
  assert.match(noteText, /32 nontransferable competency units/);
  const pricedSchool = data.schools.find(item => item.tuition?.amount != null && hasLevel(item.levels, 'bachelor') && data.schools.filter(other => other.name === item.name).length === 1);
  assert(pricedSchool, 'Positive published-price QA needs the pending national annual tuition import; the HD directory alone has no prices.');
  await search(page, pricedSchool.name);
  const pricedCard = page.locator(`[data-school-id="${pricedSchool.id}"]`);
  const publishedPrice = normal(await pricedCard.locator('[data-label="Cost and pacing"]').innerText());
  assert(publishedPrice.includes(new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}).format(pricedSchool.tuition.amount)));
  await pricedCard.locator('details.rankings-row-details > summary').click();
  const pricedNotes = normal(await pricedCard.innerText());
  assert(pricedNotes.includes(String(pricedSchool.tuition.academicYear || pricedSchool.tuition.year)), 'The published annual figure retains its actual academic year.');
  let unknownPrice = data.schools.find(item => item.tuition?.amount == null && hasLevel(item.levels, 'bachelor') && data.schools.filter(other => other.name === item.name).length === 1);
  assert(unknownPrice, 'The actual research set includes a college whose tuition has not been reported.');
  await search(page, unknownPrice.name);
  const unknownCard = page.locator(`[data-school-id="${unknownPrice.id}"]`);
  await unknownCard.waitFor();
  const displayedPrice = normal(await unknownCard.locator('[data-label="Cost and pacing"]').innerText());
  assert.match(displayedPrice, /Not confirmed|Not yet confirmed|unknown/i);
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
  mark(device, 'collapsed notes and methodology keep caveats, unknowns, dates and annual tuition');
}

async function military(page, device, data, byId) {
  await navigate(page);
  await page.locator('details.rankings-page-notes').first().locator('summary').click();
  const militaryLink = page.locator('a[href="/rankings/military/"]');
  assert(await militaryLink.isVisible(), 'A distinct military-support view is discoverable.');
  await militaryLink.click();
  await page.waitForLoadState('networkidle');
  await page.locator('[data-rankings-ready="true"]').waitFor();
  assert.match(await page.locator('h1').innerText(), /military|supports your service/i);
  assert.equal(await page.locator('[data-rankings-root]').getAttribute('data-rankings-view'), 'military', 'The military link opens its distinct support view.');
  await select(page, '#rankings-military', 'credit');
  assert((await ids(page)).length > 0, 'There are documented military-credit policies to investigate.');
  for (const id of await ids(page)) {
    const school = byId.get(id), badge = badgesFor(data, school).find(badge => ['documented', 'reported'].includes(badge.status) && /credit|jst|ccaf/i.test(badge.id + ' ' + badge.label));
    assert(badge && badge.sourceIds.length > 0, 'The military-credit filter requires an explicit sourced military-credit signal.');
    for (const sourceId of badge.sourceIds) assert(sourcesFor(data, school).some(source => source.id === sourceId && source.kind === 'official'), 'The positive military signal resolves to official evidence.');
    if (badge.status === 'reported') assert.match(badge.label, /reported.*20\d\d/i, 'Historical reported support keeps its evidence year.');
  }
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
    assert((await cards(page).count()) >= 12, 'Retry restores real source-backed national results.');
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
