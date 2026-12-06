const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { mountOfflineSite } = require('./test-support/offline-site.cjs');

const origin = 'http://127.0.0.1:8133';
const highSchool = '/high-school/dual-enrollment/';
const homeschool = '/high-school/homeschool-dual-enrollment/';
const alabamaName = 'University of Alabama Early College';
const alabama = '#program-university-of-alabama-early-college';
const checklist = homeschool + 'application-checklist/';
const ohioSpring = '?state=oh&program=columbus-state&term=spring-2027#oh-columbus-state-spring-2027';
const note = 'Ask which English course transfers to my target college.';
const artifactDir = process.env.DEGREESTEPS_SAVED_SCREENSHOTS;

async function viewer(browser, { viewport, user = null, items = null }) {
  const context = await browser.newContext({ viewport, reducedMotion:'reduce' });
  await mountOfflineSite(context, { origin });
  await context.route('**/api/portal/session', route => route.fulfill({ json:{ user } }));
  if (user) {
    await context.route('**/api/portal/saved-items', async route => {
      const request = route.request();
      assert.equal(request.headers()['x-portal-owner'], user.id);
      if (request.method() === 'GET') {
        return route.fulfill({ json:{ items:[...items.values()] } });
      }
      assert.equal(request.method(), 'POST');
      const body = request.postDataJSON();
      const item = { ...body, revision:1, createdAt:Date.now(), updatedAt:Date.now() };
      items.set(item.href, item);
      return route.fulfill({ json:{ item } });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors };
}

async function openSavePanel(page) {
  const bookmark = page.getByRole('button', { name:'Save a section', exact:true });
  assert.equal(await bookmark.count(), 1);
  await bookmark.click();
  const panel = page.getByRole('dialog', { name:'Save to your portal' });
  await panel.waitFor();
  return panel;
}

async function goToSaved(page) {
  const toast = page.locator('.guide-save-toast');
  await toast.getByText('Saved to your portal').waitFor();
  await toast.getByRole('link', { name:'View saved' }).click();
  await page.waitForURL(origin + '/saved.html');
}

async function capture(page, filename) {
  if (!artifactDir) return;
  await mkdir(artifactDir, { recursive:true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path:join(artifactDir, filename), animations:'disabled' });
}

(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args:['--no-sandbox']
  });
  try {
    const mobile = await viewer(browser, { viewport:{width:390,height:844} });
    const {page} = mobile;
    await page.goto(origin + highSchool + '?credit=college-only&signature=not-required' + alabama);
    const alabamaRow = page.locator(alabama);
    await alabamaRow.evaluate(element => element.scrollIntoView({block:'start', behavior:'instant'}));
    const picker = await openSavePanel(page);
    assert.equal(await picker.getByLabel('Section or program').inputValue(), highSchool + alabama);
    assert.equal(await picker.getByRole('textbox', {name:'Note',exact:true}).count(), 0);
    await picker.getByRole('button', {name:'Add a note'}).click();
    await picker.getByLabel('Note', {exact:true}).fill(note);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await capture(page, 'alabama-save-note-mobile.png');
    await picker.getByRole('button', {name:'Save ' + alabamaName,exact:true}).click();
    await goToSaved(page);
    await page.getByRole('link', {name:alabamaName,exact:true}).waitFor();
    assert(await page.getByText(note, {exact:true}).isVisible());
    await page.getByRole('button', {name:'Edit note',exact:true}).click();
    const updated = 'Ask about the English Composition transfer equivalency.';
    await page.getByLabel('Note', {exact:true}).fill(updated);
    await page.getByRole('button', {name:'Save note'}).click();
    await page.getByText(updated, {exact:true}).waitFor();
    await page.getByRole('link', {name:alabamaName,exact:true}).click();
    await page.waitForURL(origin + highSchool + alabama);
    assert(await alabamaRow.getByRole('link', {name:'Start UA Early College’s application'}).isVisible());

    await page.goto(origin + checklist + ohioSpring);
    const ohioTerm = page.locator('#oh-columbus-state-spring-2027');
    await ohioTerm.evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const ohioName = 'Columbus State Community College · Ohio · Spring 2027';
    const checklistPicker = await openSavePanel(page);
    assert.equal(await checklistPicker.getByLabel('Section or program').inputValue(), checklist + ohioSpring);
    await checklistPicker.getByRole('button', {name:'Save ' + ohioName,exact:true}).click();
    await goToSaved(page);
    await page.getByRole('link', {name:ohioName,exact:true}).click();
    await page.waitForURL(origin + checklist + ohioSpring);
    assert.equal(await page.getByRole('combobox', {name:'State',exact:true}).inputValue(), 'OH');
    assert.equal(await page.getByRole('combobox', {name:'Program',exact:true}).inputValue(), 'columbus-state');
    assert.equal(await page.getByRole('combobox', {name:'Term',exact:true}).inputValue(), 'spring-2027');
    assert(await ohioTerm.isVisible());

    const examples = homeschool + 'course-examples/';
    await page.goto(origin + examples);
    const example = page.locator('article[data-guide-save-title]').first();
    const exampleId = await example.getAttribute('id');
    const exampleName = await example.getAttribute('data-guide-save-title');
    await example.evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const examplesPicker = await openSavePanel(page);
    await examplesPicker.getByLabel('Section or program').selectOption(examples + '#' + exampleId);
    await examplesPicker.getByRole('button', {name:'Save ' + exampleName,exact:true}).click();
    await goToSaved(page);
    const exampleItem = page.getByRole('listitem').filter({ has:page.getByRole('link', {name:exampleName,exact:true}) });
    assert.equal(await exampleItem.getByRole('link').getAttribute('href'), examples + '#' + exampleId);
    await exampleItem.getByRole('button', {name:'Remove',exact:true}).click();
    await exampleItem.getByRole('button', {name:'Remove item',exact:true}).click();
    await exampleItem.waitFor({state:'detached'});
    assert.deepEqual(mobile.errors, []);
    await mobile.context.close();

    const user = {id:'synthetic-student',alias:'Student'};
    const items = new Map();
    const desktop = { viewport:{width:1440,height:950}, user, items };
    const first = await viewer(browser, desktop);
    await first.page.goto(origin + highSchool + alabama);
    await first.page.locator(alabama).evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const accountPicker = await openSavePanel(first.page);
    await accountPicker.getByLabel('Section or program').selectOption(highSchool + alabama);
    await accountPicker.getByRole('button', {name:'Add a note'}).click();
    await accountPicker.getByLabel('Note', {exact:true}).fill(note);
    await accountPicker.getByRole('button', {name:'Save ' + alabamaName,exact:true}).click();
    await goToSaved(first.page);
    await first.page.getByText(note, {exact:true}).waitFor();
    assert.equal(await first.page.evaluate(() => localStorage.getItem('degreesteps-guest-saved-items-v1')), null);
    assert.deepEqual(first.errors, []);
    await first.context.close();

    const second = await viewer(browser, desktop);
    await second.page.goto(origin + '/saved.html');
    await second.page.getByText(note, {exact:true}).waitFor();
    assert.equal(await second.page.getByRole('link', {name:alabamaName,exact:true}).getAttribute('href'), highSchool + alabama);
    await capture(second.page, 'saved-portal-desktop.png');
    assert.deepEqual(second.errors, []);
    await second.context.close();
    console.log('Verified one guide bookmark, exact Alabama and Ohio destinations, guest notes and account saves.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
