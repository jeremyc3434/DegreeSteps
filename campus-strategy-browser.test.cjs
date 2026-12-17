/* Native CI browser QA against real built assets, served through Playwright routes.
 * Anonymous synthetic contexts only; no provider, account or remote API is used.
 * The shared header may read its synthetic draft once to choose a navigation link.
 * Article tools must make no additional private reads and no storage/API writes. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');

const ROOT = __dirname;
const ORIGIN = 'http://127.0.0.1:8133';
const OUTPUT = path.join(ROOT, 'outputs/campus-strategy/browser');
const SLUGS = [
  'campus-transfer-credit-one-year-finish',
  'campus-transfer-budget-and-housing',
  'compare-campus-transfer-credit-limits'
];
const articlePath = article => `/${article.type === 'guide' ? 'guides' : 'blog'}/${article.slug}/`;
const text = value => String(value).replace(/\s+/g, ' ').trim();
const money = amount => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 2}).format(amount);

async function navigate(page, pathname) {
  const response = await page.goto(ORIGIN + pathname, {waitUntil: 'networkidle'});
  assert.equal(response?.status(), 200, `${pathname} must resolve to a real built page.`);
  assert.doesNotMatch((await page.locator('body').innerText()).trim(), /^Not found$/);
  await page.locator('main').waitFor({state: 'visible'});
}

async function responsive(page, pathname) {
  assert.equal(await page.locator('h1:visible').count(), 1, `${pathname} has one visible page heading.`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${pathname} must fit its viewport.`);
}

async function installSafety(context, device, events, {storage = true} = {}) {
  await mountOfflineSite(context, {origin: ORIGIN});
  // This route is registered last so it records and blocks an unexpected request
  // before the read-only offline-site handler can serve a response.
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (!['GET', 'HEAD'].includes(request.method())) {
      events.writes.push({device, method: request.method(), path: url.pathname});
      return route.fulfill({status: 405, json: {error: 'Public article QA blocks writes.'}});
    }
    if (url.origin === ORIGIN && url.pathname.startsWith('/api/')) {
      events.api.push({device, path: url.pathname});
      return route.fulfill({status: 503, json: {error: 'No APIs are connected to public article QA.'}});
    }
    return route.fallback();
  });
  if (!storage) return;
  await context.addInitScript(() => {
    // Respect a browser privacy signal instead of sending optional analytics.
    Object.defineProperty(navigator, 'doNotTrack', {value: '1', configurable: true});
    const key = 'degreepath-guide-v3';
    const marker = 'campus-qa-synthetic-private-record';
    const sentinel = JSON.stringify({profile: {privateProbe: marker}, learning: []});
    const nativeGet = Storage.prototype.getItem;
    const nativeSet = Storage.prototype.setItem;
    nativeSet.call(localStorage, key, sentinel);
    const guard = window.__campusArticleSafety = {reads: [], writes: [], marker};
    guard.unchanged = () => nativeGet.call(localStorage, key) === sentinel;
    Storage.prototype.getItem = function(name) {
      if (/degreepath|profile|draft|transcript|learning/i.test(String(name))) {
        guard.reads.push({key: String(name), caller: String(new Error().stack || '')});
      }
      return nativeGet.call(this, name);
    };
    for (const operation of ['setItem', 'removeItem', 'clear']) {
      const native = Storage.prototype[operation];
      Storage.prototype[operation] = function(...args) {
        guard.writes.push({operation, key: String(args[0] || '')});
        return native.apply(this, args);
      };
    }
  });
}

async function safetySnapshot(page) {
  const snapshot = await page.evaluate(() => ({
    reads: window.__campusArticleSafety.reads,
    writes: window.__campusArticleSafety.writes,
    unchanged: window.__campusArticleSafety.unchanged(),
    leaked: document.body.innerText.includes(window.__campusArticleSafety.marker)
  }));
  assert.equal(snapshot.unchanged, true, 'The synthetic private record must remain byte-for-byte unchanged.');
  assert.equal(snapshot.leaked, false, 'Public article content must not expose the synthetic private record.');
  assert.deepEqual(snapshot.writes, [], 'Public article tools must not write local or session storage.');
  for (const read of snapshot.reads) {
    assert.equal(read.key, 'degreepath-guide-v3', 'Only the shared header’s known synthetic-draft navigation read is allowed.');
    assert.match(read.caller, /\/site-header\.js(?::|\?)/, 'A private read must come from the existing shared header, never an article tool.');
  }
  return snapshot;
}

async function checkFAQ(page, article) {
  const schemas = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(value => JSON.parse(value));
  const faqs = schemas.filter(schema => schema['@type'] === 'FAQPage');
  assert.equal(faqs.length, 1, 'Each article emits one FAQPage.');
  assert.deepEqual(faqs[0].mainEntity.map(item => ({question: item.name, answer: item.acceptedAnswer.text})), article.faq);
  const section = page.locator('#article-faq');
  assert.equal(await section.locator('details').count(), article.faq.length);
  for (let index = 0; index < article.faq.length; index++) {
    const detail = section.locator('details').nth(index), answer = detail.locator('p');
    assert.equal(text(await detail.locator('summary').innerText()), text(article.faq[index].question));
    assert.equal(await detail.evaluate(element => element.open), false, 'FAQs start collapsed.');
    assert.equal(await answer.isVisible(), false);
    await detail.locator('summary').click();
    await answer.waitFor({state: 'visible'});
    assert.equal(text(await answer.innerText()), text(article.faq[index].answer));
    await detail.locator('summary').click();
    assert.equal(await detail.evaluate(element => element.open), false, 'FAQ summaries also collapse the answer.');
  }
}

async function checkBudget(page, device) {
  const calculator = page.locator('[data-campus-finish-calculator]');
  await calculator.waitFor({state: 'visible'});
  const field = name => calculator.locator(`[data-campus-cost-${name}]`);
  const result = calculator.locator('[data-campus-cost-result]');
  const breakdown = calculator.locator('[data-campus-cost-breakdown]');
  for (const name of ['tuition', 'living', 'outside', 'baseline', 'finish']) assert.equal(await field(name).isDisabled(), false);
  assert.equal(await field('tuition').inputValue(), '9875');
  assert.equal(await field('living').inputValue(), '9300');
  assert.equal(await field('outside').inputValue(), '500');
  assert.equal(await field('baseline').inputValue(), '4');
  assert.equal(await field('finish').inputValue(), '1');
  assert.match(await calculator.innerText(), /outside-course budget is illustrative/);
  assert.match(await calculator.innerText(), /not graduation dates/);
  const annual = 9875 + 9300;
  async function entered(finish, outside = 500, baseline = 4) {
    const total = annual * finish + outside, difference = annual * baseline - total;
    await page.waitForFunction(({total, difference}) => {
      const format = value => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 2}).format(value);
      const result = document.querySelector('[data-campus-cost-result]').textContent;
      const detail = document.querySelector('[data-campus-cost-breakdown]').textContent;
      return result.includes(format(total)) && (difference === 0 ? detail.includes('The same entered total') : detail.includes(format(Math.abs(difference)) + (difference > 0 ? ' less than' : ' more than')));
    }, {total, difference});
    assert((await result.innerText()).includes(money(total)));
    assert((await breakdown.innerText()).includes(`${baseline}-year campus-only comparison`));
  }
  await entered(1);
  await calculator.scrollIntoViewIfNeeded();
  await page.screenshot({path: path.join(OUTPUT, `budget-one-year-${device}.png`)});
  await field('finish').fill('2');
  await entered(2);
  await page.screenshot({path: path.join(OUTPUT, `budget-two-years-${device}.png`)});
  await field('finish').fill('5');
  await entered(5);
  assert.match(await breakdown.innerText(), /more than/, 'Higher entered spending must not be described as savings.');
  await field('finish').fill('4');
  await field('outside').fill('0');
  await entered(4, 0);
  await field('finish').fill('1');
  await field('outside').fill('500');
  await field('baseline').fill('2');
  await entered(1, 500, 2);
  await field('baseline').fill('4');
  for (const [name, invalid] of [['finish', '1.5'], ['finish', '0'], ['baseline', '9'], ['tuition', '-1'], ['outside', '1000001'], ['living', '']]) {
    const previous = await field(name).inputValue();
    await field(name).fill(invalid);
    await page.waitForFunction(() => document.querySelector('[data-campus-cost-result]').textContent.includes('Enter nonnegative costs'));
    assert.equal(await breakdown.innerText(), '', 'Invalid inputs clear the stale comparison.');
    await field(name).fill(previous);
    await entered(1);
  }
  // A submit must stay on the article and cannot trigger an API or private save.
  const pathname = page.url();
  await field('finish').press('Enter');
  assert.equal(page.url(), pathname);
  await entered(1);
}

async function publishedCTA(browser, article, viewport, device, events) {
  // Check actual link navigation without executing destination workspace code.
  // The editorial page’s live tools are tested above; this isolates whether the
  // advertised next destination exists, including an app-based plan finder.
  const context = await browser.newContext({viewport, javaScriptEnabled: false});
  await installSafety(context, device + '-cta', events, {storage: false});
  try {
    const page = await context.newPage();
    await navigate(page, articlePath(article));
    const action = page.locator('main .final-cta a.site-button').first();
    const href = await action.getAttribute('href');
    assert.equal(href, article.cta.href);
    const destination = new URL(href, ORIGIN);
    const requestURL = new URL(destination);
    requestURL.hash = '';
    assert.equal(destination.origin, ORIGIN);
    assert(!destination.pathname.startsWith('/api/'));
    const [response] = await Promise.all([
      page.waitForResponse(response => response.url() === requestURL.href && response.request().isNavigationRequest()),
      action.click()
    ]);
    assert.equal(response.status(), 200, 'The published CTA loads a real destination.');
    await page.waitForURL(destination.href);
    assert.doesNotMatch((await page.locator('body').innerText()).trim(), /^Not found$/);
    assert((await page.locator('body').innerText()).trim().length > 100);
    if (destination.pathname === '/start.html') {
      assert.equal(await page.locator('#start-loading').isVisible(), false);
      await page.getByRole('link',{name:'Browse degree plans',exact:true}).click();
      await page.waitForURL(ORIGIN+'/degree-plans/');
      assert(await page.locator('main a[href^="/degree-plans/"]').count() > 1);
    }
  } finally {
    await context.close();
  }
}

(async () => {
  const content = JSON.parse(await fs.readFile(path.join(ROOT, 'content/public-content.json'), 'utf8'));
  const articles = SLUGS.map(slug => {
    const article = content.articles.find(item => item.slug === slug);
    assert(article, `The campus editorial source must exist: ${slug}`);
    return article;
  });
  assert.equal(content.featuredGuide, SLUGS[0]);
  const bySlug = new Map(content.articles.map(article => [article.slug, article]));
  await fs.mkdir(OUTPUT, {recursive: true});
  const events = {api: [], writes: []}, errors = [];
  let journeys = 0;
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
  try {
    for (const [device, viewport] of [['desktop', {width: 1440, height: 1000}], ['phone', {width: 390, height: 844}]]) {
      const context = await browser.newContext({viewport});
      await installSafety(context, device, events);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push({device, message: error.message}));
      try {
        for (const article of articles) {
          const pathname = articlePath(article);
          await navigate(page, pathname);
          await responsive(page, pathname);
          assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://degreesteps.com' + pathname);
          const before = await safetySnapshot(page);
          await page.screenshot({path: path.join(OUTPUT, `${article.slug}-${device}.png`), fullPage: true});
          const comparison = page.locator('main .article-comparison').first();
          assert.equal(await comparison.getAttribute('role'), 'region');
          assert.equal(await comparison.getAttribute('tabindex'), '0');
          assert((await comparison.locator('caption').innerText()).trim().length > 20);
          if (device === 'phone') {
            assert(await comparison.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'Campus comparison cards expose every column without sideways scrolling.');
            for (const row of await comparison.locator('tbody tr').all()) {
              for (const cell of await row.locator('td').all()) {
                assert((await cell.getAttribute('data-column-label')).trim().length > 0);
                assert.equal(await cell.evaluate(element => getComputedStyle(element).display), 'block');
                assert.equal(await cell.evaluate(element => getComputedStyle(element, '::before').content), '"' + await cell.getAttribute('data-column-label') + '"');
              }
            }
          }
          await comparison.scrollIntoViewIfNeeded();
          await page.screenshot({path: path.join(OUTPUT, `${article.slug}-table-${device}.png`)});
          await checkFAQ(page, article);
          if (article.slug === 'campus-transfer-budget-and-housing') await checkBudget(page, device);
          for (const slug of article.related.slice(0, 3)) {
            const target = bySlug.get(slug);
            assert(target, slug);
            assert((await page.locator(`main .resource-grid a[href="${articlePath(target)}"]`).count()) > 0, 'The related article has a rendered link: ' + slug);
            await fs.access(path.join(ROOT, 'dist', articlePath(target), 'index.html'));
          }
          const after = await safetySnapshot(page);
          assert.equal(after.reads.length, before.reads.length, 'FAQ and calculator interactions do not read a private profile.');
          await responsive(page, pathname);
          await publishedCTA(browser, article, viewport, device, events);
          journeys++;
          console.log('PASS ' + device + ' ' + pathname);
        }
        for (const pathname of ['/resources/', '/guides/']) {
          await navigate(page, pathname);
          await responsive(page, pathname);
          const guideLink = page.locator(`main a[href="${articlePath(articles[0])}"]`).first();
          assert.equal(await guideLink.isVisible(), true, 'The featured campus guide appears on ' + pathname);
          if (pathname === '/guides/') assert((await page.locator(`.resource-feature-section a[href="${articlePath(articles[0])}"]`).count()) > 0);
          await safetySnapshot(page);
          await page.screenshot({path: path.join(OUTPUT, `${pathname.slice(1, -1)}-${device}.png`), fullPage: true});
          const [response] = await Promise.all([
            page.waitForResponse(response => response.url() === ORIGIN + articlePath(articles[0]) && response.request().isNavigationRequest()),
            guideLink.click()
          ]);
          assert.equal(response.status(), 200);
          await page.waitForURL(ORIGIN + articlePath(articles[0]));
          journeys++;
          console.log('PASS ' + device + ' featured guide from ' + pathname);
        }
      } catch (error) {
        await page.screenshot({path: path.join(OUTPUT, `failure-${device}.png`), fullPage: true}).catch(() => {});
        throw error;
      } finally {
        await context.close();
      }
    }
    assert.deepEqual(errors, [], 'Public editorial pages have no browser errors.');
    assert.deepEqual(events.api, [], 'Public article and hub journeys make no API requests.');
    assert.deepEqual(events.writes, [], 'Public journeys send no write requests.');
    console.log(JSON.stringify({campusEditorialJourneys: journeys, viewports: [1440, 390], browserErrors: 0, apiRequests: 0, privateWrites: 0, scope: 'Built public articles, featured discovery, FAQ visibility/schema, live budget scenarios and real CTA destinations. Only the known shared-header synthetic draft read is allowed.'}));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
