/* Community Signals Phase 2 browser QA: school votes, zero-count rendering, Phase 1 credit-post signals. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA, emulateHumanVisitor} = require('./test-support/human-visitor.cjs');

const ROOT = __dirname, ORIGIN = 'http://127.0.0.1:8146';
const OUTPUT = path.join(ROOT, 'outputs/community-signals/browser');
const pages = [
  ['/rankings/', 'rankings'],
  ['/schools/liberty-university/', 'school'],
  ['/degree-plans/liberty-business-residential/', 'plan']
];

async function fits(page, label) {
  const size = await page.evaluate(() => ({width: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth}));
  assert(size.document <= size.width + 1 && size.body <= size.width + 1, `${label} fits its viewport: ${JSON.stringify(size)}`);
}

async function axeClean(page, label) {
  const axe = require('axe-core');
  await page.addScriptTag({content: axe.source});
  const result = await page.evaluate(async () => await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}}));
  assert.equal(result.violations.length, 0, `${label} axe: ${result.violations.map(item => item.id + ' ' + item.help).join('; ')}`);
}

async function open(browser, viewport, {votes, posted} = {}) {
  const context = await browser.newContext({viewport, userAgent: HUMAN_VISITOR_UA, serviceWorkers: 'block'});
  await emulateHumanVisitor(context);
  await mountOfflineSite(context, {origin: ORIGIN});
  const state = {votes: votes || {}, posted: posted || 0};
  await context.route('**/api/community/**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === '/api/community/school-votes' && request.method() === 'GET') {
      const ids = String(url.searchParams.get('schoolIds') || '').split(',').filter(Boolean);
      return route.fulfill({json: {items: ids.map(schoolId => ({schoolId, up: state.votes[schoolId]?.up || 0, down: state.votes[schoolId]?.down || 0, total: (state.votes[schoolId]?.up || 0) + (state.votes[schoolId]?.down || 0), own: state.votes[schoolId]?.own || null}))}});
    }
    if (url.pathname === '/api/community/school-votes' && request.method() === 'POST') {
      const body = request.postDataJSON();
      const current = state.votes[body.schoolId] || {up: 0, down: 0, own: null};
      if (current.own === body.vote) state.votes[body.schoolId] = {up: 0, down: 0, own: null};
      else {
        const next = {up: current.own === 'up' ? 0 : current.up, down: current.own === 'down' ? 0 : current.down, own: body.vote};
        if (body.vote === 'up') next.up += 1; else next.down += 1;
        state.votes[body.schoolId] = next;
      }
      const item = state.votes[body.schoolId];
      return route.fulfill({json: {item: {schoolId: body.schoolId, ...item, total: item.up + item.down}, ignored: false}});
    }
    if (url.pathname === '/api/community/credit-posts/school' || url.pathname === '/api/community/credit-posts/batch') {
      return route.fulfill({json: {schoolId: 'liberty', summary: {reportCount: state.posted, posted: state.posted, partial: 0, notPosted: 0}, items: [{schoolId: 'liberty', courseKey: 'sophia:soph0012', summary: {reportCount: state.posted, posted: state.posted}}]}});
    }
    return route.fulfill({status: 503, json: {error: 'Unexpected community API in signals QA.'}});
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  return {context, page, state};
}

(async () => {
  await fs.mkdir(OUTPUT, {recursive: true});
  const {chromium} = require('playwright');
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    for (const [width, height, device] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
      const {context, page} = await open(browser, {width, height});
      for (const [pathname, name] of pages) {
        const response = await page.goto(ORIGIN + pathname, {waitUntil: 'networkidle'});
        assert.equal(response?.status(), 200, pathname);
        if (name === 'rankings') await page.locator('[data-rankings-ready="true"]').waitFor();
        await fits(page, `${device} ${pathname} load`);
        await axeClean(page, `${device} ${pathname} load`);
        const details = page.locator('details').filter({visible: true}).first();
        if (await details.count()) {
          await details.locator(':scope > summary').click();
          await fits(page, `${device} ${pathname} details`);
          await axeClean(page, `${device} ${pathname} details`);
        }
        if (name !== 'plan') {
          if (name === 'rankings') {
            const notes = page.locator('#rankings-results details.rankings-row-details').first();
            if (!(await notes.evaluate(node => node.open))) await notes.locator(':scope > summary').click();
          }
          assert.match(await page.locator('[data-school-vote]').first().innerText(), /Be the first student to rate this school/);
          assert.doesNotMatch(await page.locator('body').innerText(), /\b0 recommend\b|\b0 votes\b/);
        }
        if (name !== 'rankings') {
          const signal = page.locator('[data-credit-post-signal]').first();
          assert.equal(await signal.count(), 1, pathname + ' has a credit-post signal host');
          assert.equal(await signal.isHidden(), true, pathname + ' hides a zero credit-post count');
        }
        await page.screenshot({path: path.join(OUTPUT, `${name}-${device}.png`), fullPage: false});
      }
      await context.close();
    }

    const vote = await open(browser, {width: 1440, height: 900});
    await vote.page.goto(ORIGIN + '/schools/liberty-university/', {waitUntil: 'networkidle'});
    await vote.page.locator('[data-school-vote] [data-vote="up"]').click();
    await vote.page.locator('[data-school-vote-summary]').filter({hasText: '1 recommend'}).waitFor();
    await vote.page.locator('[data-school-vote] [data-vote="down"]').click();
    await vote.page.locator('[data-school-vote-summary]').filter({hasText: '1 flags a concern'}).waitFor();
    await vote.context.close();

    const filled = await open(browser, {width: 390, height: 844}, {posted: 3, votes: {liberty: {up: 4, down: 1, own: null}}});
    await filled.page.goto(ORIGIN + '/degree-plans/liberty-business-residential/', {waitUntil: 'networkidle'});
    await filled.page.locator('[data-credit-post-signal]').filter({hasText: '3 students confirmed this credit posted'}).waitFor();
    await filled.page.goto(ORIGIN + '/schools/liberty-university/', {waitUntil: 'networkidle'});
    await filled.page.locator('[data-school-vote-summary]').filter({hasText: '4 recommend · 1 flags a concern'}).waitFor();
    await filled.context.close();
    console.log(JSON.stringify({ok: true, pages: pages.map(item => item[0]), viewports: [1440, 390]}));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
