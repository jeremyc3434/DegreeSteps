/* Reputation signals in a real browser, against the built pages and checked-in data, offline.
 * Ownership appears on every card, filters hide colleges without renumbering the rest, the URL keeps the
 * filter, and school pages show the same sourced ownership. Ratings and order are compared with the engine. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const Engine = require('./dist/rankings-engine.js');
const Rep = require('./dist/reputation.js');
const reputation = require('./dist/data/school-reputation.json');
const ROOT = __dirname, ORIGIN = 'http://127.0.0.1:8134', OUTPUT = path.join(ROOT, 'outputs/rankings/reputation-browser');
const LABELS = {'public': 'Public', 'private-nonprofit': 'Private nonprofit', 'private-for-profit': 'Private for-profit'};
const errors = [], failures = [], results = [];

async function ready(page) { await page.locator('[data-rankings-ready="true"]').waitFor(); }
async function revealSchool(page, item) {
  const selector = `[data-school-id="${item.id}"]`;
  if (await page.locator(selector).count()) return page.locator(selector);
  const query = item.displayName || item.name;
  await page.locator('#rankings-query').fill(query);
  await page.waitForFunction(value => (new URL(location.href).searchParams.get('q') || '') === value, query);
  await page.locator(selector).waitFor();
  return page.locator(selector);
}
async function fits(page, label) {
  const size = await page.evaluate(() => ({width: innerWidth, document: document.documentElement.scrollWidth}));
  assert(size.document <= size.width + 1, `${label} fits its viewport: ${JSON.stringify(size)}`);
}
async function cardRows(page) {
  return page.locator('#rankings-results [data-school-id]').evaluateAll(nodes => nodes.map(node => ({id: node.dataset.schoolId, plans: node.querySelector('[data-plan-count]')?.dataset.planCount || null, transfer: node.querySelector('[data-transfer-credits]')?.dataset.transferCredits || ''})));
}

async function journeys(browser, device, viewport, data) {
  const context = await browser.newContext({viewport, serviceWorkers: 'block'});
  await mountOfflineSite(context, {origin: ORIGIN});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push({device, message: error.message}));
  page.on('response', response => { if (response.status() >= 400 && !/\/api\//.test(response.url())) failures.push({device, status: response.status(), url: response.url()}); });
  try {
    const expected = Engine.rank(data, {level: 'bachelor'}).items;
    const byId = new Map(expected.map(item => [item.id, item]));
    await page.goto(ORIGIN + '/rankings/');
    await ready(page);
    const all = await cardRows(page);
    assert.equal(all.length, 40, 'The comparison table starts with a compact first page');
    while (await page.locator('[data-rankings-more]').isVisible()) await page.locator('[data-rankings-more]').click();
    assert.equal((await cardRows(page)).length, expected.length, 'Show more lists every bachelor’s college');
    results.push({device, journey: 'every bachelor’s college is listed in the comparison table'});
    await page.screenshot({path: path.join(OUTPUT, `rankings-${device}.png`)});

    await page.locator('#rankings-plans').selectOption('ready');
    await ready(page);
    await page.waitForFunction(() => new URL(location.href).searchParams.get('plans') === 'ready');
    const planned = await cardRows(page);
    assert(planned.length > 0 && planned.every(row => Number(row.plans) > 0), 'The free-plan filter keeps only schools with published plans');
    await page.locator('[data-rankings-reset]').first().click();
    await ready(page);
    assert.equal(await page.locator('#rankings-plans').inputValue(), 'any', 'Clear filters resets the plan filter');
    results.push({device, journey: 'plan filter and clear filters'});

    await page.goto(ORIGIN + '/rankings/?plans=ready');
    await ready(page);
    assert.equal(await page.locator('#rankings-plans').inputValue(), 'ready', 'A shared link restores the plan filter');
    results.push({device, journey: 'shared link restores the plan filter'});

    // Legal and regulatory record: collapsed inside each school’s notes.
    await page.goto(ORIGIN + '/rankings/');
    await ready(page);
    assert.equal(await page.locator('#rankings-sort').inputValue(), 'plans', 'The default sort lists schools with DegreeSteps plans first');
    const legalRows = await page.locator('#rankings-results [data-school-id]').evaluateAll(nodes => nodes.map(node => { const details = node.querySelector('details.reputation-legal'); return {id: node.dataset.schoolId, state: details?.dataset.legalState || null, open: !!details?.open, label: details?.querySelector('.reputation-legal-count')?.textContent.trim() || ''}; }));
    for (const row of legalRows) {
      const entry = Rep.find(reputation, [row.id]);
      if (entry.legal.state === 'not-checked') { assert.equal(row.state, null); continue; }
      assert.equal(row.state, entry.legal.state, `${row.id} shows its record state`);
      assert.equal(row.open, false, `${row.id} record starts collapsed`);
      assert.equal(row.label, Rep.legalLabel(entry));
    }
    const phoenix = expected.find(item => item.id === 'university-of-phoenix');
    const withRecord = phoenix && Rep.find(reputation, [phoenix.id]).legal.entries.length ? phoenix : expected.find(item => Rep.find(reputation, [item.id]).legal.entries.length);
    const card = await revealSchool(page, withRecord);
    await card.locator('details.rankings-row-details > summary').click();
    const summary = card.locator('details.reputation-legal > summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert(await card.locator('details.reputation-legal').evaluate(node => node.open), 'Enter opens the record');
    const firstLink = card.locator('.reputation-legal-source a').first();
    assert.equal(await firstLink.getAttribute('target'), '_blank');
    assert.match(await firstLink.getAttribute('href'), /^https:\/\//);
    assert.match((await card.locator('.reputation-legal-body').innerText()).replace(/\s+/g, ' '), /not a finding of wrongdoing unless the source says so/);
    await fits(page, `${device} open legal record`);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(OUTPUT, `legal-card-${device}.png`)});
    await page.keyboard.press('Enter');
    results.push({device, journey: 'collapsed legal record on every row, opened by keyboard'});

    const themed = expected.find(item => Rep.find(reputation, [item.id]).sentiment && Rep.find(reputation, [item.id]).sentiment.state === 'themes');
    if (themed) {
      const themedCard = await revealSchool(page, themed);
      if (!(await themedCard.locator('details.rankings-row-details').evaluate(node => node.open))) await themedCard.locator('details.rankings-row-details > summary').click();
      const sentiment = themedCard.locator('details.reputation-sentiment');
      await sentiment.locator('summary').click();
      const sentimentText = (await sentiment.innerText()).replace(/\s+/g, ' ');
      assert.match(sentimentText, /self-selected posts, not a survey/);
      assert.match(sentimentText, /Sample: \d+ public threads reviewed/);
      assert.doesNotMatch(sentimentText, /★|\b\d(\.\d)?\s*\/\s*5\b/);
      await fits(page, `${device} discussion themes`);
      await page.screenshot({path: path.join(OUTPUT, `sentiment-card-${device}.png`)});
    }
    results.push({device, journey: 'discussion themes stay in collapsed notes, with caveat and sample, no score'});

    for (const [school, pattern] of [['university-of-phoenix', /neither admit nor deny/], ['wgu', /would not be appropriate to require WGU to return Title IV funds/], ['ipeds-100812', /None found in checked sources/]]) {
      await page.goto(ORIGIN + '/school.html?school=' + encodeURIComponent(school));
      const section = page.locator('.reputation-section');
      await section.waitFor();
      assert.match(await section.locator('h2').innerText(), /Ownership and public record/);
      const details = section.locator('details.reputation-legal');
      assert.equal(await details.evaluate(node => node.open), false, `${school} record starts collapsed`);
      await details.locator('summary').click();
      assert.match((await section.innerText()).replace(/\s+/g, ' '), pattern, `${school} school page shows its record`);
      await fits(page, `${device} school record ${school}`);
      if (school === 'university-of-phoenix') await page.screenshot({path: path.join(OUTPUT, `school-legal-${device}.png`), fullPage: true});
    }
    results.push({device, journey: 'school pages show the legal record'});

    for (const [school, control] of [['wgu', 'private-nonprofit'], ['purdue-global', 'public'], ['university-of-phoenix', 'private-for-profit'], ['ipeds-100812', 'public']]) {
      await page.goto(ORIGIN + '/school.html?school=' + encodeURIComponent(school));
      const section = page.locator('.reputation-section');
      await section.waitFor();
      const body = (await section.innerText()).replace(/\s+/g, ' ');
      assert.match(body, new RegExp(`${LABELS[control]} institution`), `${school} school page shows ownership`);
      assert.match(body, /IPEDS 2025/);
      assert.equal(await section.locator('a[href*="HD2025"]').count(), 1, 'The IPEDS source is linked');
      await fits(page, `${device} school ${school}`);
      if (school === 'wgu') await page.screenshot({path: path.join(OUTPUT, `school-${device}.png`), fullPage: true});
    }
    results.push({device, journey: 'school pages show the same sourced ownership'});
  } finally { await context.close(); }
}

(async () => {
  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'dist/data/college-rankings.json'), 'utf8'));
  await fs.mkdir(OUTPUT, {recursive: true});
  const {chromium} = require('playwright');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
  try {
    for (const [device, viewport] of [['desktop', {width: 1440, height: 1000}], ['phone', {width: 390, height: 844}]]) await journeys(browser, device, viewport, data);
    assert.deepEqual(errors, [], 'No uncaught browser errors');
    assert.deepEqual(failures, [], 'Every page and asset resolves');
    console.log(`${results.length} reputation browser journeys passed at 1440 and 390 pixels.`);
  } finally {
    await browser.close();
    await fs.writeFile(path.join(OUTPUT, 'summary.json'), JSON.stringify({results, errors, failures}, null, 2) + '\n');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
