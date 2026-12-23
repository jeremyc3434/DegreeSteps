/* Real public plan, email form, reopen page and worksheet, with synthetic private data only.
 * The offline site fixture serves dist and blocks all external traffic. No email is sent. */
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mountOfflineSite } = require('./test-support/offline-site.cjs');

const origin = 'http://127.0.0.1:8133';
const degree = '/degree-plans/liberty-history-bs-online/';
const token = 't'.repeat(43);
const link = origin + '/reopen-plan.html#' + token;
const publicToken = 'p'.repeat(43);
const publicLink = origin + '/reopen-plan.html#' + publicToken;
const hasToken = value => value?.includes(token) || value?.includes(publicToken);
const key = 'degreepath-guide-v3';
const account = 'degreepath-account-link-v1';
const intent = 'degreesteps-plan-save-intent-v1';
const local = {version:3, profile:{school:'My School', degree:'My degree'}, learning:[],
  sheet:{notes:{local:{one:'Private local note'}}}};
const course = {id:'english',provider:'Sophia',code:'ENG1001',title:'English Composition I',credits:3,
  creditSystem:'semester',status:'in-progress',evaluations:[]};
const read = page => page.evaluate(name => JSON.parse(localStorage.getItem(name)), key);
const fits = async page => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  'The email and recovery controls fit without horizontal scrolling.');

async function run(browser, width) {
  const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const issues = [], submissions = [], exchanges = [], saves = [];
    let signedIn = false;
    await mountOfflineSite(context, {origin});
    context.on('request', request => {
      const url = new URL(request.url());
      if (hasToken(url.origin + url.pathname + url.search) || hasToken(JSON.stringify(request.headers()))) {
        issues.push('Reopen secret exposed in request URL or headers');
      }
      if (url.pathname !== '/api/plan-email/reopen' && hasToken(request.postData())) issues.push('Secret sent to another route');
      if (url.pathname.startsWith('/api/portal/') && request.method() !== 'GET'
          && !(signedIn && request.method()==='POST' && url.pathname==='/api/portal/plans')) issues.push('Unexpected private account write');
    });
    context.on('page', page => page.on('pageerror', error => issues.push(error.message)));
    await context.route(origin+'/api/auth/status',route=>route.fulfill({json:{configured:true,providers:['email','google']}}));
    await context.route(origin + '/api/portal/session', route => route.fulfill({json:{user:signedIn?{id:'synthetic-owner'}:null,authConfigured:true}}));
    await context.route(origin + '/api/portal/plans', route => {
      if (route.request().method()==='GET') return route.fulfill({json:{items:[]}});
      const save = route.request().postDataJSON();
      saves.push(save);
      return route.fulfill({json:{item:{id:'synthetic-plan',revision:1,state:save.state}}});
    });
    await context.route(origin + '/api/plan-email', route => {
      const request = route.request();
      if (request.method() !== 'POST' || request.headers()['x-plan-email-request'] !== '1') issues.push('Invalid plan email request');
      submissions.push(request.postDataJSON());
      return route.fulfill({json:{ok:true,sent:false,fallback:true,reopenUrl:publicLink}});
    });
    const responses = [];
    await context.route(origin + '/api/plan-email/reopen', route => {
      const request = route.request();
      exchanges.push({method:request.method(), marker:request.headers()['x-plan-email-request'], body:request.postDataJSON()});
      return route.fulfill(responses.shift() || {status:500,json:{error:'Unexpected reopen attempt'}});
    });
    await context.addInitScript(({key,account,intent}) => {
      Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text => {window.copiedLink = text;}}});
      // Capture the actual handoff before the worksheet normalizes a stored plan.
      if (location.pathname === '/plan.html') window.atEntry = {
        plan:JSON.parse(localStorage.getItem(key)),account:localStorage.getItem(account),intent:sessionStorage.getItem(intent)
      };
    }, {key,account,intent});
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin + degree);
    await page.evaluate(({key,local}) => localStorage.setItem(key, JSON.stringify(local)), {key,local});
    const emailFold = page.locator('#email-this-plan details');
    if (await emailFold.count()) await emailFold.evaluate(node => { node.open = true; });
    const form = page.locator('[data-plan-email]:visible').first();
    const planId = await form.getAttribute('data-plan-id');
    assert(planId);
    await form.getByRole('button',{name:'Email me this plan'}).click();
    const updates = form.getByRole('checkbox',{name:/Send me occasional updates.*optional/});
    assert.equal(await updates.isChecked(), false);
    const hint = form.locator('.ds-plan-email-example');
    assert.equal(await updates.getAttribute('aria-describedby'), await hint.getAttribute('id'));
    assert.match(await hint.innerText(), /transfer option.*Unsubscribe anytime/);
    await fits(page);
    await form.getByLabel('Your email').fill('student@example.invalid');
    await form.getByRole('button',{name:'Send plan link',exact:true}).click();
    await form.locator('[data-plan-email-copy]').click();
    assert.equal(await page.evaluate(() => window.copiedLink), publicLink);
    assert.equal(submissions.length, 1);
    assert.equal(submissions[0].sourcePath, degree);
    assert.equal(submissions[0].planId, planId);
    assert.equal(submissions[0].updates, false);
    assert.equal(submissions[0].consentVersion,'plan-email-v1');
    assert.doesNotMatch(await form.locator('.ds-plan-email-status').innerText(), /requested occasional updates/);
    assert(await form.locator('.ds-plan-email-send').isHidden());
    assert(!Object.hasOwn(submissions[0], 'snapshot'), 'Public pages never attach a local draft');
    await fits(page);

    const snapshot = {version:3,selectedPathwayId:planId,profile:{pathwayId:planId},
      learning:[{...course,status:'earned',evaluations:[{programId:'older',status:'confirmed'}]}]};
    const ok = {json:{snapshot,planId,sourcePath:'/plan.html',title:'Liberty University · History, B.S. (Online)'}};
    const confirm = page.locator('[data-reopen-replace]');
    const consent = page.locator('[data-reopen-consent]');
    const retry = page.locator('[data-reopen-retry]');
    responses.push({status:503,json:{code:'plan_email_unavailable'}}, ok);
    if (width === 390) await page.setViewportSize({width:320,height:568});
    await page.goto(link);
    await retry.waitFor();
    assert.equal(page.url(), origin + '/reopen-plan.html');
    assert.doesNotMatch(await page.locator('h1').innerText(), /expired/i);
    assert.deepEqual(await read(page), local);
    await page.keyboard.press('Tab');
    assert(await retry.evaluate(el => el === document.activeElement), 'Retry is the first action after the error heading');
    await page.keyboard.press('Enter');
    await confirm.waitFor();
    assert.equal(await confirm.isDisabled(), true, 'Opening a different draft requires explicit consent');
    assert.equal(exchanges.length, 2, 'Only a deliberate retry repeats the request');
    assert.deepEqual(await read(page), local, 'A profile and notes without courses still require confirmation');
    await page.evaluate(() => document.fonts.ready);
    assert(await consent.evaluate(el => el === document.activeElement));
    assert(await page.evaluate(() => {
      const actions = document.querySelector('.ds-reopen-actions').getBoundingClientRect();
      return scrollY === 0 && actions.top >= 0 && actions.bottom <= innerHeight;
    }), 'Both recovery choices fit on the initial screen, even at 320 × 568');
    await fits(page);
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    assert(await confirm.evaluate(el => el === document.activeElement && !el.disabled));
    if (width === 390) await page.setViewportSize({width,height:900});
    await page.getByRole('link',{name:/keep my current plan/i}).click();
    await page.waitForURL('**/plan.html');
    assert.deepEqual(await page.evaluate(() => window.atEntry.plan), local);

    // Write a new course on a second tab between review and confirmation.
    const second = await context.newPage();
    await second.goto(origin + degree);
    const updated = {...local,learning:[course]};
    await second.evaluate(({key,local,account}) => {
      localStorage.setItem(key, JSON.stringify(local));
      localStorage.setItem(account, JSON.stringify({ownerId:'student-a',planId:'other',revision:3}));
    }, {key,local,account});
    responses.push(ok);
    await page.goto(link);
    await consent.check();
    await page.evaluate(name => sessionStorage.setItem(name, 'pending'), intent);
    await second.evaluate(({key,updated}) => localStorage.setItem(key, JSON.stringify(updated)), {key,updated});
    await confirm.click();
    const review = page.locator('[data-reopen-review]');
    await review.waitFor();
    assert.deepEqual(await read(page), updated, 'A changed draft survives the stale confirmation');
    await review.click();
    await consent.waitFor();
    assert.equal(await consent.isChecked(), false, 'Changed work requires fresh consent');
    await consent.check();
    await confirm.click();
    await page.locator('.ds-plan-email-banner').waitFor();
    const opened = await page.evaluate(() => window.atEntry);
    assert.equal(opened.plan.selectedPathwayId, planId);
    assert.deepEqual(opened.plan.learning, [course], 'An older completion and approval cannot undo a correction');
    assert.deepEqual(opened.plan.sheet.notes, local.sheet.notes);
    assert.equal(opened.account, null);
    assert.equal(opened.intent, null);
    await page.locator('tr.course-plan-row').first().waitFor({timeout:30000});
    assert.equal((await read(page)).learning[0].status, 'in-progress');
    assert.equal(exchanges.length, 3, 'Reviewing local changes does not refetch the link');
    const saveBanner=page.locator('.ds-plan-email-banner-cta');
    const saveDialog=page.locator('#degree-plan-save-dialog');
    await saveBanner.click();
    await saveDialog.locator('[data-plan-save-signup]').waitFor();
    assert.equal(await saveDialog.locator('[data-plan-email-form]').count(),0);
    assert.equal(await page.evaluate(name=>sessionStorage.getItem(name),intent),null);
    await saveDialog.locator('[data-plan-save-cancel]').click();
    assert.equal(saves.length,0,'Reviewing merged work cannot upload it');
    // A write in this tab does not fire a storage event. Check the exact draft
    // again at submit, without relying on timing of a storage notification.
    await page.evaluate(() => window.DegreePlanSave.open());
    const workspace=page.locator('#degree-plan-save-dialog [data-plan-email-form]');
    await workspace.locator('input[type=email]').fill('student@example.invalid');
    assert.equal(await workspace.getByRole('checkbox').isChecked(),false);
    await fits(page);
    const reviewed=await read(page);
    await page.evaluate(key => {
      const changed=JSON.parse(localStorage.getItem(key));
      changed.profile.degree='Different private degree';
      localStorage.setItem(key,JSON.stringify(changed));
    },key);
    await workspace.locator('button[type=submit]').click();
    await workspace.getByText(/Your plan changed/).waitFor();
    assert.equal(submissions.length,1,'A different draft cannot be emailed with stale consent');
    await page.evaluate(({key,reviewed})=>localStorage.setItem(key,JSON.stringify(reviewed)),{key,reviewed});
    await workspace.locator('.ds-plan-email-example').click();
    assert.equal(await workspace.getByRole('checkbox').isChecked(),true);
    await workspace.locator('button[type=submit]').click();
    await workspace.locator('[data-plan-email-copy]').waitFor();
    assert.equal(submissions[1].updates,true);
    assert.match(await workspace.locator('.ds-plan-email-status').innerText(),/requested occasional updates/);
    await fits(page);
    assert.equal(submissions.length,2);
    assert.deepEqual(submissions[1].snapshot,reviewed);
    assert.equal(submissions[1].consentVersion,'plan-email-workspace-v2');
    const beforeExpired = await read(page);
    responses.push({status:404,json:{code:'not_found'}});
    await page.goto(link);
    await page.getByRole('heading',{name:/expired/i}).waitFor();
    assert.equal(await retry.count(), 0);
    assert.deepEqual(await read(page), beforeExpired);
    assert.equal(exchanges.length, 4);
    for (const exchange of exchanges) assert.deepEqual(exchange, {method:'POST',marker:'1',body:{token}});
    // Simulate opening a public template email in another browser without
    // a local copy. Return from synthetic authentication on that same tab.
    await second.close();
    await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
    await page.goto('about:blank');
    responses.push({json:{snapshot:null,planId,sourcePath:degree,title:'History, B.S. (Online)'}});
    await page.goto(publicLink);
    await saveBanner.waitFor({timeout:60000});
    await page.locator('tr.course-plan-row').first().waitFor({timeout:30000});
    assert.equal(page.url(),origin+'/plan.html');
    assert.equal((await read(page)).selectedPathwayId,planId);
    await saveBanner.click();
    await saveDialog.locator('[data-plan-save-signup]').waitFor();
    const reviewedPublic=await read(page);
    assert.equal(saves.length,0,'The link does not imply consent');
    await saveDialog.locator('[data-plan-save-signup]').click();
    await page.waitForURL(origin+'/account.html?mode=signup&returnTo=%2Fplan.html');
    const approved=await page.evaluate(name=>JSON.parse(sessionStorage.getItem(name)),intent);
    assert.equal(approved.path,'/plan.html');
    assert.match(approved.fingerprint,/^[a-f0-9]{64}$/);
    assert.equal(saves.length,0);
    signedIn=true;
    await page.goto(origin+approved.path);
    await saveDialog.locator('.plan-save-success').waitFor({timeout:30000});
    assert.equal(saves.length,1,'Returning from sign-in should save the reviewed version once');
    assert.equal(saves[0].consent,true);
    assert.deepEqual(saves[0].state,reviewedPublic);
    assert.equal(saves[0].state.selectedPathwayId,planId);
    assert.equal(await page.evaluate(name=>sessionStorage.getItem(name),intent),null);
    assert.equal(exchanges.length,5);
    assert.deepEqual(exchanges[4],{method:'POST',marker:'1',body:{token:publicToken}});
    assert.deepEqual(issues, []);
    console.log('PASS ' + width + 'px — public link, retry, keep existing, stale tab, safe reopen, expiry and reviewed account save');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for (const width of [390, 1440]) await run(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode = 1;});
