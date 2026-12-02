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
async function fits(page, label) {
  const size = await page.evaluate(() => ({width: innerWidth, document: document.documentElement.scrollWidth}));
  assert(size.document <= size.width + 1, `${label} fits its viewport: ${JSON.stringify(size)}`);
}
async function cardRows(page) {
  return page.locator('#rankings-results [data-school-id]').evaluateAll(nodes => nodes.map(node => ({id: node.dataset.schoolId, position: node.querySelector('.rankings-position').textContent.trim(), score: parseInt(node.querySelector('.rankings-score strong').textContent, 10), control: node.querySelector('.reputation-control')?.dataset.control || null, ownership: node.querySelector('.reputation-control')?.textContent.replace(/\s+/g, ' ').trim() || ''})));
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
    await page.goto(ORIGIN + '/rankings/?show=200');
    await ready(page);
    const all = await cardRows(page);
    assert.equal(all.length, expected.length, 'Every bachelor’s college is listed');
    assert.deepEqual(all.map(row => row.id), expected.map(item => item.id), 'The list order matches the engine order');
    for (const row of all) {
      const item = byId.get(row.id);
      assert.equal(row.control, item.control, `${row.id} shows its IPEDS ownership`);
      assert.equal(row.ownership, `${LABELS[item.control]} (IPEDS 2025)`);
      assert.equal(row.score, item.rating.score, `${row.id} keeps its rating`);
    }
    results.push({device, journey: 'every card shows ownership and the engine order'});
    await page.screenshot({path: path.join(OUTPUT, `rankings-${device}.png`)});

    for (const value of Object.keys(LABELS)) {
      if (await page.locator('.rankings-more-filters:not([open]) > summary').count()) await page.locator('.rankings-more-filters > summary').click();
      await page.locator('#rankings-ownership').selectOption(value);
      await ready(page);
      await page.waitForFunction(wanted => new URL(location.href).searchParams.get('ownership') === wanted, value);
      const rows = await cardRows(page);
      const wanted = expected.filter(item => item.control === value);
      // A filter change shows the first page of 12 again; the count line states the full match.
      assert(rows.length > 0 && rows.length === Math.min(12, wanted.length), `${value}: ${rows.length} cards for ${wanted.length} colleges`);
      assert.match(await page.locator('[data-rankings-count]').innerText(), new RegExp(`of ${wanted.length} bachelor’s-degree colleges`));
      assert.deepEqual(rows.map(row => row.id), wanted.slice(0, rows.length).map(item => item.id), `${value}: relative order is unchanged`);
      for (const row of rows) {
        const item = byId.get(row.id);
        assert.equal(row.control, value);
        assert.equal(row.score, item.rating.score, 'Filtering never changes a rating');
        assert.equal(row.position, item.rank == null ? '—' : String(item.rank), 'Filtering never renumbers a rank');
      }
      await fits(page, `${device} ${value} filter`);
    }
    results.push({device, journey: 'ownership filter keeps ratings, rank numbers and order'});

    await page.goto(ORIGIN + '/rankings/?ownership=public');
    await ready(page);
    assert.equal(await page.locator('#rankings-ownership').inputValue(), 'public', 'A shared link restores the ownership filter');
    assert(await page.locator('.rankings-more-filters').evaluate(node => node.open), 'A shared link opens the filters so the active filter is visible');
    assert.match(await page.locator('[data-rankings-count]').innerText(), /of \d+ bachelor’s-degree colleges/);
    await page.locator('[data-rankings-reset]').first().click();
    await ready(page);
    assert.equal(await page.locator('#rankings-ownership').inputValue(), 'any', 'Clear filters resets ownership');
    assert.equal(new URL(page.url()).searchParams.get('ownership'), null);
    results.push({device, journey: 'shared link and clear filters'});

    const first = expected[0];
    await page.locator(`[data-rating-id="${first.id}"]`).click();
    const dialog = page.locator('#rankings-evidence');
    await dialog.waitFor({state: 'visible'});
    const text = (await dialog.innerText()).replace(/\s+/g, ' ');
    assert.match(text, new RegExp(`${LABELS[first.control]} institution, as reported to the U\\.S\\. Department of Education’s IPEDS 2025 institutional directory`));
    assert.match(text, /does not change any rating, rank or list order/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    results.push({device, journey: 'rating dialog explains ownership and its source'});

    // Legal and regulatory record: collapsed on every card, keyboard operable, filterable without renumbering.
    await page.goto(ORIGIN + '/rankings/?show=200');
    await ready(page);
    const legalRows = await page.locator('#rankings-results [data-school-id]').evaluateAll(nodes => nodes.map(node => { const details = node.querySelector('details.reputation-legal'); return {id: node.dataset.schoolId, state: details?.dataset.legalState || null, open: !!details?.open, label: details?.querySelector('.reputation-legal-count')?.textContent.trim() || ''}; }));
    for (const row of legalRows) {
      const entry = Rep.find(reputation, [row.id]);
      if (entry.legal.state === 'not-checked') { assert.equal(row.state, null); continue; }
      assert.equal(row.state, entry.legal.state, `${row.id} shows its record state`);
      assert.equal(row.open, false, `${row.id} record starts collapsed`);
      assert.equal(row.label, Rep.legalLabel(entry));
    }
    const withRecord = expected.find(item => Rep.find(reputation, [item.id]).legal.entries.length);
    const card = page.locator(`[data-school-id="${withRecord.id}"]`);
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
    results.push({device, journey: 'collapsed legal record on every card, opened by keyboard'});

    for (const value of ['no-open', 'none-found']) {
      if (await page.locator('.rankings-more-filters:not([open]) > summary').count()) await page.locator('.rankings-more-filters > summary').click();
      await page.locator('#rankings-record').selectOption(value);
      await ready(page);
      await page.waitForFunction(wanted => new URL(location.href).searchParams.get('record') === wanted, value);
      const rows = await cardRows(page);
      const wanted = expected.filter(item => Rep.legalMatches(Rep.find(reputation, [item.id]), value));
      assert(rows.length > 0 && rows.length === Math.min(12, wanted.length), `${value}: ${rows.length} cards for ${wanted.length} colleges`);
      assert.match(await page.locator('[data-rankings-count]').innerText(), new RegExp(`of ${wanted.length} bachelor’s-degree colleges`));
      assert.deepEqual(rows.map(row => row.id), wanted.slice(0, rows.length).map(item => item.id), `${value}: relative order is unchanged`);
      for (const row of rows) {
        const item = byId.get(row.id);
        assert.equal(row.score, item.rating.score, 'The record filter never changes a rating');
        assert.equal(row.position, item.rank == null ? '—' : String(item.rank), 'The record filter never renumbers a rank');
      }
      assert.equal(await page.locator('#rankings-results .reputation-legal-entry[data-status="open"]').count(), 0, `${value}: no open records are shown`);
      await fits(page, `${device} ${value} record filter`);
    }
    await page.locator('#rankings-record').selectOption('any');
    await ready(page);
    await page.goto(ORIGIN + '/rankings/?record=no-open');
    await ready(page);
    assert.equal(await page.locator('#rankings-record').inputValue(), 'no-open', 'A shared link restores the record filter');
    assert(await page.locator('.rankings-more-filters').evaluate(node => node.open));
    results.push({device, journey: 'record filter keeps ratings, rank numbers and order'});

    await page.goto(ORIGIN + '/rankings/');
    await ready(page);
    await page.locator(`[data-rating-id="${expected[0].id}"]`).click();
    await dialog.waitFor({state: 'visible'});
    assert.match((await dialog.innerText()).replace(/\s+/g, ' '), /Legal and regulatory record/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    results.push({device, journey: 'rating dialog includes the legal record'});

    await page.goto(ORIGIN + '/rankings/?discussion=has-themes&show=200');
    await ready(page);
    assert.equal(await page.locator('#rankings-discussion').inputValue(), 'has-themes', 'A shared link restores the discussion filter');
    const themedRows = await cardRows(page);
    const themedIds = new Set(reputation.schools.filter(school => school.sentiment && school.sentiment.state === 'themes').map(school => school.id));
    assert(themedRows.length > 0 && themedRows.every(row => themedIds.has(row.id)), 'Only colleges with a discussion summary remain');
    const allRows = new Map(expected.map(item => [item.id, item.rank == null ? '—' : String(item.rank)]));
    for (const row of themedRows) if (allRows.has(row.id)) assert.equal(row.position, allRows.get(row.id), `${row.id} keeps its rank number`);
    const sentiment = page.locator('#rankings-results details.reputation-sentiment').first();
    await sentiment.locator('summary').click();
    const sentimentText = (await sentiment.innerText()).replace(/\s+/g, ' ');
    assert.match(sentimentText, /self-selected posts, not a survey/);
    assert.match(sentimentText, /Sample: \d+ public threads reviewed/);
    assert.doesNotMatch(sentimentText, /★|\b\d(\.\d)?\s*\/\s*5\b/);
    await fits(page, `${device} discussion themes`);
    await page.screenshot({path: path.join(OUTPUT, `sentiment-card-${device}.png`)});
    results.push({device, journey: 'discussion filter keeps rank numbers; themes show caveat and sample, no score'});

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
