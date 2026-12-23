/* Exercise the calculator → exact worksheet → account path using only local
 * pages, synthetic identities and isolated storage. No external network. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA,emulateHumanVisitor}=require('./test-support/human-visitor.cjs');
const origin='http://127.0.0.1:8133';
const DRAFT='degreepath-guide-v3', INTENT='degreesteps-plan-save-intent-v1';
async function check(browser,width){
  const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce',userAgent:HUMAN_VISITOR_UA});
  await emulateHumanVisitor(context);
  const saves=[],events=[],errors=[];
  let user=null;
  try{
    await mountOfflineSite(context,{origin});
    const json=(path,fn)=>context.route(origin+path,route=>route.fulfill({json:fn(route.request())}));
    await json('/api/portal/session',()=>({user,authConfigured:true}));
    await json('/api/auth/status',()=>({configured:true,providers:['email','google']}));
    await json('/api/growth/events',req=>{events.push(req.postDataJSON());return {ok:true};});
    await json('/api/portal/plans',req=>{
      if(req.method()==='GET')return {items:[]};
      const payload=req.postDataJSON(); saves.push(payload);
      return {item:{id:'private'+saves.length,revision:1,title:payload.title,state:payload.state}};
    });
    await json('/api/portal/plans/*',req=>{
      if(req.method()!=='GET')errors.push('Existing account copy modified');
      const {state,title}=saves[0];
      return {item:{id:'private1',revision:1,title,school:state.profile.school,degree:state.profile.degree,state}};
    });
    await json('/api/auth/signup',req=>{
      assert.equal(req.postDataJSON().returnTo,'/plan.html');
      user={id:'owner',alias:'Alex'};return {ok:true,needsConfirmation:false,user};
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(22000);
    const saveReceipt=()=>page.waitForResponse(response=>response.url()===origin+'/api/growth/events'&&
      response.request().postDataJSON().event==='account_plan_saved');
    const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),DRAFT);
    const panel=page.locator('#ds-savings'),dialog=page.locator('#degree-plan-save-dialog');
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 && [...document.querySelectorAll('dialog[open]')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    const capture=async(name)=>{if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/'+name+'-'+width+'.png'});};
    await page.goto(origin+'/');
    await page.locator('footer a[href="/compare/"]').click();
    await page.waitForURL(origin+'/compare/');
    await page.locator('[data-savings-open]').click();
    await panel.locator('#sa-subject').selectOption('business');
    await panel.locator('#sa-credits').fill('45');
    await panel.getByRole('radio',{name:'Online'}).check();
    await panel.locator('button[type="submit"]').click();
    await panel.locator('#sa-compare').selectOption({index:1});
    const save=panel.locator('[data-save-estimate]'),builder=await panel.locator('[data-build-estimate]').getAttribute('href');
    assert.equal(await save.getAttribute('href'),builder+'&then=save');
    const selected=new URL(builder,origin).searchParams.get('usePlan');
    await save.click();
    await dialog.getByRole('button',{name:'Continue with Google'}).waitFor();
    assert.equal(page.url(),origin+'/plan.html');
    const opened=await read();
    assert.equal(opened.selectedPathwayId,selected);
    assert.deepEqual(opened.learning,[]);
    assert.equal(await dialog.locator('[data-plan-email-form]').count(),0);
    assert.equal(saves.length,0);
    await fits();await capture('guest-save');
    await dialog.getByRole('button',{name:'Create free account'}).click();
    await page.locator('#account-auth-form').waitFor();
    assert.equal(page.url(),origin+'/account.html?returnTo=%2Fplan.html');
    const intent=await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),INTENT);
    assert.deepEqual(Object.keys(intent).sort(),['consent','expiresAt','fingerprint','path','version']);
    assert.equal(saves.length,0);
    await page.locator('#account-auth-form [name=email]').fill('test@example.invalid');
    await page.locator('#account-auth-form [name=password]').fill('synthetic-fixture');
    await Promise.all([saveReceipt(),page.locator('#account-auth-form button[type=submit]').click()]);
    await dialog.getByText('Saved to your account.',{exact:true}).waitFor();
    assert.equal(saves.length,1);assert.equal(saves[0].consent,true);
    assert.equal(saves[0].state.selectedPathwayId,selected);
    assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),INTENT),null);
    await fits();await capture('saved-next-step');
    assert.equal(await dialog.getByRole('link',{name:'My saved plans'}).getAttribute('href'),'account.html#saved-plans');
    const planNext=dialog.locator('[data-plan-save-next="plan"]');
    const arm=(await planNext.innerText())==='What should I do next?'?'b':'a';
    await Promise.all([page.waitForResponse(r=>r.url()===origin+'/api/growth/events'&&r.request().postDataJSON().event==='trial_action_'+arm),planNext.click()]);
    for(const event of ['entry_day','search_day','entry_to_search','search_to_plan','plan_day','signup_day','plan_to_signup','signup_to_save','saved_day','trial_next_'+arm,'save_next_clicked','trial_action_'+arm])
      assert.deepEqual(events.filter(item=>item.event===event),[{event,context:'workspace'}],event);
    assert.equal(await dialog.isVisible(),false);
    await page.waitForFunction(()=>document.activeElement.matches('#plan-next-action .primary, .starter-plan-actions [data-starter-action].primary, #sheet-grid'));
    const previous=await read();
    const other='liberty-criminal-justice-online';
    const switchURL=origin+'/portal.html?usePlan='+other+'&then=save';
    await page.goto(switchURL);
    const switchButton=page.locator('#estimate-switch');
    await switchButton.waitFor();
    assert.deepEqual(await read(),previous);assert.equal(saves.length,1);
    await fits();await capture('switch-save');
    await page.evaluate(key=>{const draft=JSON.parse(localStorage.getItem(key));draft.sheet.notes={old:{note:'Keep me'}};localStorage.setItem(key,JSON.stringify(draft));},DRAFT);
    const changed=await read();
    await switchButton.click();
    await page.getByText(/changed in another tab/).waitFor();
    assert.deepEqual(await read(),changed);assert.equal(saves.length,1);
    await page.goto(switchURL);
    await switchButton.click();
    const consent=dialog.locator('input[name=consent]');
    await consent.waitFor();
    assert.equal(await consent.isChecked(),false);assert.equal(saves.length,1);
    const next=await read();
    assert.equal(next.selectedPathwayId,other);
    assert.equal(next.sheet.notes.old.note,'Keep me');
    assert(next.whatIf.snapshots.some(row=>row.pathwayId===selected));
    await fits();await capture('signed-save');
    await consent.check();await Promise.all([saveReceipt(),dialog.getByRole('button',{name:'Save my plan'}).click()]);
    await dialog.getByText('Saved to your account.',{exact:true}).waitFor();
    assert.equal(saves.length,2);assert.equal(saves[1].state.selectedPathwayId,other);
    assert.equal(events.filter(row=>row.event==='account_plan_saved').length,2);
    assert(events.filter(row=>row.event==='account_plan_saved').every(row=>Object.keys(row).length===2));
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'estimate comparison, consent, signup, stale drafts, switch review and separate account saves');
  }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{for(const width of [390,1440])await check(browser,width);}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
