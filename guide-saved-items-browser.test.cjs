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
const jacksonvilleName = 'Jacksonville State University Dual Enrollment';
const jacksonville = '#program-jacksonville-state-university-dual-enrollment';
const checklist = homeschool + 'application-checklist/';
const ohioSpring = '?state=oh&program=columbus-state&term=spring-2027#oh-columbus-state-spring-2027';
const note = 'Ask which English course transfers to my target college.';
const updatedNote = 'Ask about the English Composition transfer equivalency.';
const credentials = {email:'student@example.invalid',password:'synthetic guide login password'};
const loginDestination = highSchool + '?save=1' + alabama;
const artifactDir = process.env.DEGREESTEPS_SAVED_SCREENSHOTS;

async function viewer(browser, { viewport, session, items, signInUser }) {
  const context = await browser.newContext({ viewport, reducedMotion:'reduce' });
  await mountOfflineSite(context, { origin });
  await context.route('**/api/portal/session', route => route.fulfill({ json:{ user:session.user } }));
  await context.route('**/api/auth/status', route => route.fulfill({ json:{ configured:true, providers:['email'], user:session.user } }));
  if (signInUser) {
    await context.route('**/api/auth/login', async route => {
      const request = route.request();
      assert.equal(request.method(), 'POST');
      assert.deepEqual(request.postDataJSON(), {...credentials, returnTo:loginDestination});
      session.user = signInUser;
      return route.fulfill({ json:{ ok:true, user:signInUser, returnTo:loginDestination } });
    });
  }
  await context.route('**/api/portal/saved-items', async route => {
    const request = route.request();
    if (!session.user) {
      return route.fulfill({ status:401, json:{ error:'Sign in to open saved items.', code:'sign_in_required' } });
    }
    assert.equal(request.headers()['x-portal-owner'], session.user.id);
    if (request.method() === 'GET') {
      return route.fulfill({ json:{ items:[...items.values()] } });
    }
    const { href, title, note, revision } = request.postDataJSON();
    const previous = items.get(href);
    if (request.method() === 'DELETE') {
      assert.equal(revision, previous?.revision);
      assert(items.delete(href));
      return route.fulfill({ json:{ deleted:true } });
    }
    assert.equal(request.method(), 'POST');
    if (previous && revision === undefined) return route.fulfill({ json:{ item:previous } });
    assert.equal(revision, previous?.revision);
    const stamp = Date.now();
    const item = {
      href, title, note:note ?? previous?.note ?? '',
      revision:(previous?.revision ?? 0) + 1,
      createdAt:previous?.createdAt ?? stamp,
      updatedAt:stamp
    };
    items.set(href, item);
    return route.fulfill({ json:{ item } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors };
}

async function clickBookmark(page) {
  const bookmark = page.getByRole('button', { name:'Save a section', exact:true });
  assert.equal(await bookmark.count(), 1);
  assert.equal((await bookmark.innerText()).trim(), 'Save');
  await bookmark.click();
}

async function openSavePanel(page, target) {
  await clickBookmark(page);
  const panel = page.getByRole('dialog');
  if (target) await page.getByRole('dialog', {name:target,exact:true}).waitFor();
  else await panel.waitFor();
  return panel;
}

async function checkChooserClosed(panel) {
  await panel.getByLabel('Section or program', {exact:true}).waitFor({state:'hidden'});
  assert.equal(await panel.locator('button[aria-controls="guide-save-picker"]').getAttribute('aria-expanded'), 'false');
}

async function openChooser(panel) {
  const disclosure = panel.getByRole('button', {name:'Choose another section',exact:true});
  await checkChooserClosed(panel);
  await disclosure.press('Enter');
  const chooser = panel.getByLabel('Section or program', {exact:true});
  await chooser.waitFor();
  assert.equal(await disclosure.getAttribute('aria-expanded'), 'true');
  return chooser;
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
    const user = {id:'synthetic-student',alias:'Student'};
    const session = {user:null};
    const items = new Map();
    const primary = await viewer(browser, { viewport:{width:1440,height:950}, session, items, signInUser:user });
    const {page} = primary;
    await page.goto(origin + '/saved.html');
    await page.getByRole('heading', {name:'Sign in to open Saved'}).waitFor();
    assert.equal(await page.locator('#saved-sign-in').getByRole('link', {name:'Sign in',exact:true}).getAttribute('href'), '/account.html?returnTo=%2Fsaved.html');

    await page.goto(origin + highSchool);
    const alabamaRow = page.locator(alabama);
    await alabamaRow.evaluate(element => element.scrollIntoView({block:'start', behavior:'instant'}));
    const gate = await openSavePanel(page, alabamaName);
    const login = gate.getByRole('link', {name:'Sign in to save',exact:true});
    await login.waitFor();
    await checkChooserClosed(gate);
    assert.equal(new URL(await login.getAttribute('href'), origin).searchParams.get('returnTo'), loginDestination);
    const alternate = await openChooser(gate);
    await alternate.press('ArrowUp');
    await page.getByRole('dialog', {name:jacksonvilleName,exact:true}).waitFor();
    await checkChooserClosed(gate);
    assert.equal(new URL(await login.getAttribute('href'), origin).searchParams.get('returnTo'), highSchool + '?save=1' + jacksonville);
    await (await openChooser(gate)).press('ArrowDown');
    await page.getByRole('dialog', {name:alabamaName,exact:true}).waitFor();
    await checkChooserClosed(gate);
    const loginUrl = new URL(await login.getAttribute('href'), origin);
    const resume = loginUrl.searchParams.get('returnTo');
    assert.equal(loginUrl.pathname, '/account.html');
    assert.equal(resume, loginDestination);
    assert.equal(await gate.getByRole('textbox', {name:'Note',exact:true}).count(), 0);
    assert.equal(await gate.getByRole('button', {name:/^Save\b|^Add a note$/}).count(), 0);
    assert.equal(items.size, 0);
    await page.setViewportSize({width:390,height:844});
    await capture(page, 'alabama-sign-in-to-save-mobile.png');

    await login.click();
    await page.waitForURL(loginUrl.href);
    await page.getByRole('heading', {name:'Save to your portal',exact:true}).waitFor();
    const form = page.locator('#account-auth-form');
    await form.getByLabel('Email address').fill(credentials.email);
    await form.getByLabel('Password', {exact:true}).fill(credentials.password);
    await form.getByRole('button', {name:'Sign in',exact:true}).click();
    const picker = page.getByRole('dialog', {name:alabamaName,exact:true});
    await picker.waitFor();
    assert.equal(page.url(), origin + highSchool + alabama);
    await checkChooserClosed(picker);
    assert.equal(await picker.getByRole('textbox', {name:'Note',exact:true}).count(), 0);
    await picker.getByRole('button', {name:'Add a note'}).click();
    await picker.getByLabel('Note', {exact:true}).fill(note);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await capture(page, 'alabama-save-note-mobile.png');
    await picker.getByRole('button', {name:'Save ' + alabamaName,exact:true}).click();
    await goToSaved(page);
    await page.getByRole('link', {name:alabamaName,exact:true}).waitFor();
    assert(await page.getByText(note, {exact:true}).isVisible());
    assert.equal(items.get(highSchool + alabama).revision, 1);
    await page.getByRole('button', {name:'Edit note',exact:true}).click();
    await page.getByLabel('Note', {exact:true}).fill(updatedNote);
    await page.getByRole('button', {name:'Save note'}).click();
    await page.getByText(updatedNote, {exact:true}).waitFor();
    assert.equal(items.get(highSchool + alabama).revision, 2);
    await page.getByRole('link', {name:alabamaName,exact:true}).click();
    await page.waitForURL(origin + highSchool + alabama);
    assert(await alabamaRow.getByRole('link', {name:'Start UA Early College’s application'}).isVisible());

    await page.goto(origin + checklist + ohioSpring);
    const ohioTerm = page.locator('#oh-columbus-state-spring-2027');
    await ohioTerm.evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const ohioName = 'Columbus State Community College · Ohio · Spring 2027';
    const checklistPicker = await openSavePanel(page, ohioName);
    await checkChooserClosed(checklistPicker);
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
    const example = page.locator('article[data-guide-save-title]').nth(1);
    const exampleId = await example.getAttribute('id');
    const exampleName = await example.getAttribute('data-guide-save-title');
    await page.locator('article[data-guide-save-title]').first().evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const examplesPicker = await openSavePanel(page);
    const examplesChooser = await openChooser(examplesPicker);
    await examplesChooser.selectOption(examples + '#' + exampleId);
    await page.getByRole('dialog', {name:exampleName,exact:true}).waitFor();
    await checkChooserClosed(examplesPicker);
    await examplesPicker.getByRole('button', {name:'Save ' + exampleName,exact:true}).click();
    await goToSaved(page);
    const exampleItem = page.getByRole('listitem').filter({ has:page.getByRole('link', {name:exampleName,exact:true}) });
    assert.equal(await exampleItem.getByRole('link').getAttribute('href'), examples + '#' + exampleId);
    await exampleItem.getByRole('button', {name:'Remove',exact:true}).click();
    await exampleItem.getByRole('button', {name:'Remove item',exact:true}).click();
    await exampleItem.waitFor({state:'detached'});
    assert(!items.has(examples + '#' + exampleId));
    assert.equal(await page.evaluate(() => localStorage.getItem('degreesteps-guest-saved-items-v1')), null);
    assert.deepEqual(primary.errors, []);
    await primary.context.close();

    const desktop = await viewer(browser, { viewport:{width:1440,height:950}, session, items });
    await desktop.page.goto(origin + '/saved.html');
    await desktop.page.getByText(updatedNote, {exact:true}).waitFor();
    assert.equal(await desktop.page.getByRole('link', {name:alabamaName,exact:true}).getAttribute('href'), highSchool + alabama);
    assert.equal(await desktop.page.getByRole('link', {name:ohioName,exact:true}).getAttribute('href'), checklist + ohioSpring);
    await capture(desktop.page, 'saved-portal-desktop.png');

    await desktop.page.getByRole('link', {name:alabamaName,exact:true}).click();
    await desktop.page.waitForURL(origin + highSchool + alabama);
    await desktop.page.getByRole('button', {name:'Save a section',exact:true}).waitFor({state:'attached'});
    await desktop.page.locator(alabama).evaluate(element => {
      window.scrollBy({top:element.getBoundingClientRect().top - 250,behavior:'instant'});
    });
    const openedNote = await openSavePanel(desktop.page, alabamaName);
    await checkChooserClosed(openedNote);
    await openedNote.getByRole('button', {name:'Edit note',exact:true}).click();
    assert.equal(await openedNote.getByLabel('Note', {exact:true}).inputValue(), updatedNote);
    session.user = null;
    await desktop.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await openedNote.getByRole('link', {name:'Sign in to save',exact:true}).waitFor();
    assert.equal(await desktop.page.locator('#guide-save-note').inputValue(), '');
    await desktop.page.getByRole('button', {name:'Close save panel'}).click();

    session.user = user;
    await desktop.page.goto(origin + highSchool + jacksonville);
    await desktop.page.locator(jacksonville).evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
    const expiredPicker = await openSavePanel(desktop.page, jacksonvilleName);
    await checkChooserClosed(expiredPicker);
    const expiredSave = expiredPicker.getByRole('button', {name:'Save ' + jacksonvilleName,exact:true});
    await expiredSave.waitFor();
    session.user = null;
    await expiredSave.click();
    const retrySignIn = expiredPicker.getByRole('link', {name:'Sign in to save',exact:true});
    await retrySignIn.waitFor();
    const retryUrl = new URL(await retrySignIn.getAttribute('href'), origin);
    assert.equal(retryUrl.searchParams.get('returnTo'), highSchool + '?save=1' + jacksonville);
    assert(!items.has(highSchool + jacksonville));
    assert.equal(await desktop.page.evaluate(() => localStorage.getItem('degreesteps-guest-saved-items-v1')), null);
    assert.deepEqual(desktop.errors, []);
    await desktop.context.close();
    console.log('Verified Alabama from a plain guide visit, keyboard target switching, signed-in save and edit, exact Ohio return, and account-only persistence.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
