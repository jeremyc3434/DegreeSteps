const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mountOfflineSite } = require('./test-support/offline-site.cjs');

const origin = 'http://127.0.0.1:8133';
const guide = '/high-school/homeschool-dual-enrollment/';
const storageKey = 'degreesteps-homeschool-state';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mountOfflineSite(context, { origin });
    const page = await context.newPage();
    const errors = [];
    const growthEvents = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.url().endsWith('/api/growth/events')) growthEvents.push(request.postDataJSON());
    });
    assert.equal((await page.goto(origin + guide)).status(), 200);
    const statePicker = page.getByLabel('Where is the student homeschooled?');
    await statePicker.waitFor();
    assert.equal(await statePicker.inputValue(), '');
    const stateOptions = await statePicker.locator('option:not([value=""])').evaluateAll(options =>
      options.map(option => ({ code: option.value, name: option.textContent }))
    );
    assert.equal(new Set(stateOptions.map(option => option.code)).size, 50);

    for (const { code, name } of stateOptions) {
      await statePicker.selectOption(code);
      assert.equal(await page.locator('#hs-state-result-title').textContent(), 'Where to start in ' + name);
      const selected = page.locator('#hs-state-result-options .hs-state-option').first();
      const evidence = page.locator(`[data-hs-state="${code}"] .hs-state-option`).first();
      assert.equal(await selected.textContent(), await evidence.textContent(), code);
      assert.match(await selected.getByRole('link').first().getAttribute('href'), /^https:\/\//, code);
    }

    await statePicker.selectOption('OH');
    assert.equal(await page.locator('#hs-state-result').getByRole('link', { name: 'Read our Ohio application guide' }).getAttribute('href'), guide + 'ohio/');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), 'OH');
    assert.equal(page.url(), origin + guide);
    await page.reload();
    await statePicker.waitFor();
    assert.equal(await statePicker.inputValue(), 'OH');
    assert.equal(await page.locator('#hs-state-result-title').textContent(), 'Where to start in Ohio');
    assert(await page.getByRole('link', { name: 'Compare online options', exact: true }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await statePicker.selectOption('');
    assert(await page.locator('#hs-state-result').isHidden());
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
    assert.deepEqual(growthEvents, Array(2).fill({ event: 'landing_view', context: 'homeschool' }));
    assert.deepEqual(errors, []);
    await context.close();

    const simpleContext = await browser.newContext({ javaScriptEnabled: false });
    await mountOfflineSite(simpleContext, { origin });
    const simplePage = await simpleContext.newPage();
    assert.equal((await simplePage.goto(origin + guide)).status(), 200);
    assert(await simplePage.locator('#hs-state-control').isHidden());
    await simplePage.getByRole('link', { name: 'Browse all 50 states' }).click();
    assert.equal(new URL(simplePage.url()).hash, '#hs-state-directory');
    await simplePage.locator('[data-hs-state="FL"] summary').press('Enter');
    assert(await simplePage.locator('[data-hs-state="FL"] a[href^="https://"]').first().isVisible());
    assert.equal(await simplePage.locator('[data-hs-state]').count(), 50);
    await simpleContext.close();
    console.log('All 50 state recommendations, device persistence, and the script-free directory passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
