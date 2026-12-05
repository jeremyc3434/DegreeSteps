const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mountOfflineSite } = require('./test-support/offline-site.cjs');

const origin = 'http://127.0.0.1:8133';
const hub = '/homeschool/';
const onlinePrograms = '/high-school/dual-enrollment/#homeschool-online-programs';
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
    assert.equal((await page.goto(origin + '/')).status(), 200);
    await page.getByRole('link', { name: 'Plan college credit in high school' }).click();
    await page.waitForURL(origin + hub);
    const goals = page.locator('#hs-hub-goals');
    await goals.waitFor();
    assert.equal(await page.locator('section[data-hs-journey]:visible').count(), 1);
    assert.equal(await goals.getByRole('button', { name: 'Find a program' }).getAttribute('aria-pressed'), 'true');
    await statePicker.selectOption('NC');
    const hubState = page.locator('#hs-state-result');
    assert.match(await hubState.innerText(), /Career and College Promise/);
    assert.equal(await hubState.getByRole('link', { name: 'Read our North Carolina application guide' }).getAttribute('href'), guide + 'north-carolina/');
    const findStep = page.getByRole('checkbox', { name: 'Start with your state’s option' });
    await findStep.check();
    assert.equal(await page.locator('[data-hs-progress]:visible').textContent(), '1 of 3 steps complete');

    await goals.getByRole('button', { name: 'Check a course' }).click();
    assert.equal(await page.locator('section[data-hs-journey]:visible').getAttribute('id'), 'check-course');
    await page.getByRole('checkbox', { name: 'Confirm the high school credit' }).check();
    await page.reload();
    assert.equal(await goals.getByRole('button', { name: 'Check a course' }).getAttribute('aria-pressed'), 'true');
    assert(await page.getByRole('checkbox', { name: 'Confirm the high school credit' }).isChecked());
    await goals.getByRole('button', { name: 'Find a program' }).click();
    assert(await findStep.isChecked());
    assert.equal(await statePicker.inputValue(), 'NC');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    await page.goto(origin + onlinePrograms);
    const programs = page.locator('#hs-homeschool-program-table tbody tr');
    assert.equal(await programs.count(), 10);
    const age = page.getByLabel('Age at enrollment');
    const grade = page.getByLabel('Grade level or equivalent');
    const filterStatus = page.locator('#hs-program-filter-status');
    await age.selectOption('14');
    await grade.selectOption('10');
    assert.match(await filterStatus.textContent(), /^Showing [1-9] of 10 programs/);
    assert(await programs.filter({ hasText: 'Taylor University' }).isHidden());
    await page.getByRole('button', { name: 'Clear filters' }).click();
    assert.equal(await filterStatus.textContent(), 'Showing all 10 programs.');
    assert.equal(await page.locator('#hs-homeschool-program-table tbody tr:visible').count(), 10);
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
    await simplePage.goto(origin + hub);
    assert.equal(await simplePage.locator('section[data-hs-journey]:visible').count(), 4);
    assert.equal(await simplePage.getByRole('navigation', { name: 'Homeschool planning tasks' }).getByRole('link').count(), 4);
    await simplePage.goto(origin + onlinePrograms);
    assert(await simplePage.locator('#hs-program-filters').isHidden());
    assert.equal(await simplePage.locator('#hs-homeschool-program-table tbody tr:visible').count(), 10);
    await simpleContext.close();
    console.log('Passed all 50 state recommendations, hub navigation and saved checklists, program filters, and script-free fallbacks.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
