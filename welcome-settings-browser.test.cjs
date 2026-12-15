/* The account page uses fake portal and email endpoints. No provider calls. */
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const origin = 'http://127.0.0.1:8133';
async function check(browser,width) {
  const context = await browser.newContext({viewport:{width,height:880},serviceWorkers:'block'});
  await mountOfflineSite(context,{origin});
  const errors = [], writes = [];
  let enabled = true, active = false, fail = false;
  const items = [{id:'saved-plan-a',title:'Business',updatedAt:300},{id:'saved-plan-b',title:'History',updatedAt:400}];
  const stub = (path,json) => context.route(origin+path,route => route.fulfill({json}));
  await stub('/api/portal/session',{user:{id:'student-a',alias:'Demo'},authConfigured:true});
  await stub('/api/portal/plans',{items});
  await stub('/api/portal/migration',{});
  await context.route(origin+'/api/welcome',async route => {
    const request = route.request();
    if (request.method()==='POST') {
      writes.push(request.postDataJSON());
      assert.equal(request.headers()['x-portal-request'],'1');
      if (fail) return route.fulfill({status:503,json:{}});
      active = writes.at(-1).subscribe;
    }
    return route.fulfill({json:{enabled,active,portalPlanId:active?'saved-plan-a':null,consentText:'Send me four planning tips over 21 days.',consentVersion:'planning-tips-v1'}});
  });
  const page = await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    await page.goto(origin+'/account.html');
    const panel = page.locator('#planning-tips'), consent = panel.getByRole('checkbox');
    await consent.waitFor();
    assert.equal(await consent.isChecked(),false);
    assert.equal(await panel.locator('select').inputValue(),'saved-plan-b');
    await panel.getByText('Send me tips',{exact:true}).click();
    await consent.check();
    await panel.locator('select').selectOption('saved-plan-a');
    assert.equal(await consent.isChecked(),false);
    assert.equal(writes.length,0);
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await consent.check();
    await panel.getByText('Send me tips',{exact:true}).click();
    await panel.getByText(/first tip/).waitFor();
    assert.deepEqual(writes,[{subscribe:true,portalPlanId:'saved-plan-a',consentVersion:'planning-tips-v1'}]);
    enabled = false;
    await page.reload();
    await panel.getByText(/paused for Business/).waitFor();
    fail = true;
    await panel.getByText('Stop planning tips').click();
    await panel.getByText(/couldn’t confirm/).waitFor();
    fail = false;
    await panel.getByText('Check settings again').click();
    await panel.getByText('Stop planning tips').click();
    await panel.getByText('Planning tips are off.').waitFor();
    assert.deepEqual(writes.slice(1),[{subscribe:false},{subscribe:false}]);
    await page.reload();
    await page.waitForLoadState('networkidle');
    assert.equal(await panel.isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS opt-in, plan change, cancellation while paused and recovery',width);
  } catch (error) {
    console.error(errors,await page.evaluate(()=>({path:location.pathname,ready:!!window.DegreeWelcome,panel:document.getElementById('planning-tips')?.outerHTML.slice(0,250),heading:document.querySelector('h1')?.textContent})));
    throw error;
  } finally { await context.close(); }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {for (const width of [390,1440]) await check(browser,width);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
