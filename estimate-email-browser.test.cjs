/* Full browser -> plan email API -> in-memory SQL -> simulated provider -> new
 * browser. Use the reviewed index and real forms. No secrets or live traffic. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA,emulateHumanVisitor}=require('./test-support/human-visitor.cjs');
const {plans}=require('./dist/data/savings-assessment.json');
const origin='http://127.0.0.1:8133';
const byId=id=>plans.find(plan=>plan.id===id);
const draftKey='degreepath-guide-v3';

async function check(browser,width){
  const {createTrustedDatabase}=await import('./scripts/d1-snapshot.mjs');
  const {handlePlanEmail}=await import('./server/plan-email.mjs');
  const db=createTrustedDatabase();
  const DB={prepare(sql){
    const statement=db.prepare(sql);
    return {bind(...values){return {
      first:async()=>statement.get(...values)||null,
      all:async()=>({results:statement.all(...values)}),
      run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})
    };}};
  }};
  const sent=[],errors=[],traffic=[],contexts=[],events=[];
  const env={DB,LEADS_HASH_SALT:'synthetic-salt-for-mail',RESEND_API_KEY:'fixture',
    PLAN_EMAIL_DATA:async()=>({planTitle:id=>byId(id)?.title,estimateFor:byId}),
    EMAIL_FETCH:async(_,init)=>{
      sent.push(JSON.parse(init.body));
      return Response.json({id:'synthetic-message'});
    }};
  async function fresh(){
    const context=await browser.newContext({viewport:{width,height:870},serviceWorkers:'block',userAgent:HUMAN_VISITOR_UA});
    await emulateHumanVisitor(context);
    contexts.push(context);
    await mountOfflineSite(context,{origin});
    await context.route(origin+'/api/plan-email**',async route=>{
      const req=route.request();
      traffic.push(req.postDataJSON());
      const res=await handlePlanEmail(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postData()}),env,{now:Date.now()});
      if(!res.ok)errors.push(res.status);
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
    });
    await context.route(origin+'/api/growth/events',route=>{
      events.push(route.request().postDataJSON());
      return route.fulfill({status:204});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>errors.push(e.message));
    return page;
  }
  try{
    const page=await fresh();
    const panel=page.locator('#ds-savings');
    const fits=async node=>assert(await node.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no horizontal scrolling');
    const capture=async name=>{if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/'+name+'-'+width+'.png'});};
    await page.goto(origin+'/compare/#estimate-savings');
    await panel.locator('#sa-subject').selectOption('business');
    await panel.getByRole('radio',{name:'Online'}).check();
    await panel.locator('#sa-credits').fill('45');
    await panel.locator('.sa-goals summary').click();
    await panel.locator('#sa-budget').fill('20000');
    await panel.locator('#sa-months').fill('36');
    await fits(panel);await capture('targets');
    await panel.getByRole('button',{name:/Show my options/}).click();
    const summary=panel.locator('.sa-fit');
    await summary.waitFor();
    assert.match(await summary.innerText(),/Within budget/);
    assert.match(await summary.innerText(),/Within goal/);
    await fits(panel);await capture('fit');
    const choices=panel.locator('#sa-compare');
    const first=await panel.locator('[data-build-estimate]').getAttribute('href');
    await choices.selectOption({index:1});
    const chosen=await panel.locator('[data-build-estimate]').getAttribute('href');
    assert.notEqual(first,chosen);
    const plan=byId(new URL(chosen,origin).searchParams.get('usePlan'));
    assert.equal(await panel.locator('[data-save-estimate]').getAttribute('href'),plan.builder+'&then=save');
    assert.equal(await panel.locator('h3').innerText(),plan.title);
    await panel.getByRole('button',{name:'Email me this estimate'}).click();
    const form=panel.locator('[data-plan-email-form]');
    assert.equal(await form.locator('[name=updates]').isChecked(),false);
    await form.locator('[type=email]').fill('student@example.invalid');
    await fits(panel);await capture('mail');
    await form.getByRole('button',{name:'Send estimate'}).click();
    await form.locator('.ds-plan-email-status:not(:empty)').waitFor();
    assert.match(await form.locator('.ds-plan-email-status').innerText(),/Check your inbox/);
    assert.equal(sent.length,1);
    assert(sent[0].text.includes(plan.title)&&sent[0].text.includes(plan.school));
    assert(!sent[0].text.includes('20,000 budget'));
    assert.deepEqual(traffic,[{sourcePath:plan.page,planId:plan.id,consentVersion:'plan-email-estimate-v1',email:'student@example.invalid',updates:false,website:''}]);
    // Before a second browser opens the email, only the first browser has searched.
    // The estimate, selected plan, target budget and email never enter the milestone.
    const steps=['entry_day','entry_to_search','search_day'];
    const discovery=events.filter(e=>steps.includes(e.event)).sort((a,b)=>a.event.localeCompare(b.event));
    assert.deepEqual(discovery,steps.map(event=>({event,context:'workspace'})));
    const receipt=db.prepare('SELECT * FROM plan_email_requests').get();
    assert.equal(receipt.plan_snapshot_json,null);
    assert.equal(receipt.updates_opt_in,0);
    const link=await form.locator('input[readonly]').inputValue();
    assert(sent[0].text.includes(link));
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'detached'});
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),draftKey),null);
    const other=await fresh();
    const original=JSON.stringify({version:3,profile:{degree:'Existing degree'},learning:[],sheet:{notes:{old:'Keep me'}}});
    await other.addInitScript(({key,value})=>{
      if(location.pathname==='/reopen-plan.html')localStorage.setItem(key,value);
    },{key:draftKey,value:original});
    await other.goto(link);
    await other.waitForURL(origin+plan.page+'#estimate-savings');
    const reopened=other.locator('#ds-savings');
    assert.equal(await reopened.locator('h3').innerText(),plan.title);
    assert.equal(await reopened.locator('[data-build-estimate]').getAttribute('href'),chosen);
    assert.equal(await reopened.locator('.sa-fit').count(),0);
    assert.equal(await other.evaluate(k=>localStorage.getItem(k),draftKey),original);
    assert.deepEqual(traffic[1],{token:new URL(link).hash.slice(1)});
    assert(!events.some(e=>e.event==='assessment_exit_results'));
    await fits(reopened);
    await reopened.locator('[data-edit-estimate]').click();
    assert.equal(await reopened.locator('#sa-credits').inputValue(),'');
    await reopened.locator('.sa-goals summary').click();
    await reopened.locator('#sa-budget').fill('0');
    await reopened.getByRole('button',{name:/Show my options/}).click();
    assert.match(await reopened.locator('.sa-match-count').innerText(),/couldn’t confirm a fit/);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'targets, changed selection, real email service with stub provider, no opt-in and cross-device reopen');
  }finally{
    for(const context of contexts)await context.close();
    db.close();
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{for(const width of [320,390,1440])await check(browser,width);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
