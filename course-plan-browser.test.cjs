/* Real Chromium against the shipped Course help UI with a synthetic billing API.
 * Covers the monthly plan offer, checkout hand-off, the You're in confirmation,
 * Manage plan / Update card and cancelled returns. No real payment is made. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=__dirname,staticRoot=path.join(root,'dist'),shots=path.join(root,'outputs','learning','plan-browser');fs.mkdirSync(shots,{recursive:true});
const origin='https://learning.degreesteps.test',USER='sb-11111111-1111-4111-8111-111111111111',DAY=86400000,now=Date.UTC(2026,11,3,12);
const products=[{id:'writing-project',name:'Writing project',priceCents:1500,currency:'USD',description:'One writing, discussion or presentation project, with up to 12 AI steps and related follow-ups.'},{id:'study-pack',name:'50 study questions',priceCents:900,currency:'USD',description:'50 study projects.'}];
const plan={id:'monthly-plan',name:'Monthly plan',priceCents:999,currency:'USD',interval:'month',available:true};
const freeUsage={projectsRemaining:3,studyQuestionsRemaining:10,studySessionsRemaining:10,followUpsPerProject:12,unlimited:false,plan:null,label:'Pilot allowance · resets monthly'};
const planUsage=extra=>({...freeUsage,unlimited:true,label:'Monthly plan',plan:{status:'active',entitled:true,accessUntil:now+25*DAY,currentPeriodEnd:now+25*DAY,cancelAtPeriodEnd:false,paymentIssue:false,...extra}});
let browser,passed=0;const errors=[];
async function open(width,{usage=freeUsage,confirmAfter=1,query=''}={}){
  const context=await browser.newContext({viewport:{width,height:width<600?844:900},timezoneId:'America/New_York'});const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(width+' '+e.message));
  const state={writes:[],confirms:0,navigations:[]};
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin){state.navigations.push(url.href);return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Stripe</title><p>Stripe page</p>'});}
    if(!url.pathname.startsWith('/api/')){let file=path.resolve(staticRoot,'.'+decodeURIComponent(url.pathname));if(file.endsWith(path.sep))file+='index.html';if(!file.startsWith(staticRoot+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'Not found'});const type=file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':file.endsWith('.svg')?'image/svg+xml':'text/html';return route.fulfill({status:200,contentType:type,body:fs.readFileSync(file)});}
    const p=url.pathname,method=request.method(),data=method==='GET'?null:JSON.parse(request.postData()||'{}'),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    if(data)state.writes.push({path:p,body:data,headers:request.headers()});
    if(p==='/api/auth/session'||p==='/api/portal/session')return json({user:{id:USER,alias:'Avery',displayName:'Avery'},authConfigured:true});
    if(p==='/api/auth/status')return json({configured:true,providers:['email']});
    if(p==='/api/learning/status')return json({enabled:true,signedIn:true,authenticated:true,user:{id:USER,displayName:'Avery'},storageReady:true,paperExportsEnabled:false,draftsEnabled:false,retiredActions:['draft','presentation','discussion'],retiredKinds:['presentation','flashcards'],aiConfigured:true,usage});
    if(p==='/api/learning/courses')return json({items:[]});
    if(p==='/api/learning/billing/status')return json({enabled:true,paymentsEnabled:true,pilotEnabled:true,products,plan,usage});
    if(p==='/api/learning/billing/checkout')return json({url:'https://checkout.stripe.com/c/pay/cs_test_synthetic',sessionId:'cs_test_synthetic'},201);
    if(p==='/api/learning/billing/plan/confirm'){state.confirms++;const ok=state.confirms>confirmAfter;if(ok)usage=planUsage();return json({confirmed:ok,plan:ok?{entitled:true}:null});}
    if(p==='/api/learning/billing/portal')return json({url:'https://billing.stripe.com/p/session/test_synthetic'},201);
    return json({error:'Not found.'},404);
  });
  await page.goto(origin+'/learn.html'+query);await page.locator('#learning-workspace').waitFor();
  return{context,page,state};
}
const primaries=(page,scope)=>page.locator(scope+' .ds-btn-primary:visible');
const noOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
async function check(name,fn){await fn();passed++;console.log('PASS '+name);}
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  try{
    for(const width of [1280,390]){
      await check(width+' plan offer: one primary, packs secondary, checkout hand-off',async()=>{
        const {context,page,state}=await open(width);
        await page.locator('#learning-more-help').click();await page.locator('#learning-billing-dialog').waitFor();
        const text=await page.locator('#learning-billing-dialog').innerText();assert.match(text,/Get unlimited course help/);assert.match(text,/\$9\.99\s*\/month/);assert.match(text,/Cancel anytime/);assert.match(text,/Or pay once/);assert.doesNotMatch(text,/allowance is confirmed/);
        assert.equal(await primaries(page,'#learning-billing-dialog').count(),1);assert.equal(await primaries(page,'#learning-billing-dialog').innerText(),'Start monthly plan');
        assert.equal(await page.locator('#learning-billing-dialog [data-buy-product].ds-btn-secondary').count(),2);
        assert.equal(await page.locator('#learning-billing-dialog .learning-plan-terms[open]').count(),0,'plan details start collapsed');
        assert.equal(await page.locator('#learning-billing-dialog a[href="/terms/#course-help-plan"]').count(),1);assert(await noOverflow(page));
        await page.screenshot({path:path.join(shots,width+'-plan-offer.png')});
        const nav=page.waitForURL(/checkout\.stripe\.com/);await primaries(page,'#learning-billing-dialog').click();await nav;
        const write=state.writes.find(row=>row.path==='/api/learning/billing/checkout');assert.equal(write.body.productId,'monthly-plan');assert.match(write.body.requestId,/^[0-9a-f-]{36}$/);assert.equal(write.body.projectId,undefined);assert.equal(write.headers['x-learning-request'],'1');
        await context.close();
      });
      await check(width+' You’re in: confirms the session, cleans the address, one next step',async()=>{
        const {context,page,state}=await open(width,{query:'?plan=success&session_id=cs_test_synthetic',confirmAfter:1});
        await page.locator('#learning-plan-dialog').waitFor();await page.locator('#learning-plan-start').waitFor({state:'visible'});
        assert.equal(await page.locator('#learning-plan-title').innerText(),'You’re in.');assert.match(await page.locator('#learning-plan-dialog').innerText(),/Unlimited assignments and study help/);
        assert.equal(await primaries(page,'#learning-plan-dialog').count(),1);assert(state.confirms>=2);assert.deepEqual(state.writes.filter(row=>row.path.endsWith('/plan/confirm')).map(row=>row.body),Array(state.confirms).fill({sessionId:'cs_test_synthetic'}));
        assert.equal(new URL(page.url()).search,'','session id is removed from the address bar');assert(await noOverflow(page));
        await page.screenshot({path:path.join(shots,width+'-youre-in.png')});
        await page.locator('#learning-plan-start').click();assert.equal(await page.locator('#learning-plan-dialog').isVisible(),false);
        await page.locator('#learning-usage').waitFor();assert.match(await page.locator('#learning-usage').innerText(),/Monthly plan · unlimited course help/);
        await context.close();
      });
      await check(width+' active plan: Manage plan opens the Stripe billing page',async()=>{
        const {context,page,state}=await open(width,{usage:planUsage()});
        await page.locator('#learning-usage [data-plan-portal="manage"]').waitFor();const text=await page.locator('#learning-usage').innerText();assert.match(text,/Monthly plan · unlimited course help/);assert.match(text,/Renews Dec 28 · \$9\.99\/month/);
        assert.equal(await page.locator('#learning-more-help').count(),0);assert(await noOverflow(page));
        await page.screenshot({path:path.join(shots,width+'-plan-active.png')});
        const nav=page.waitForURL(/billing\.stripe\.com/);await page.locator('#learning-usage [data-plan-portal="manage"]').click();await nav;
        assert.deepEqual(state.writes.find(row=>row.path==='/api/learning/billing/portal').body,{});
        await context.close();
      });
      await check(width+' failed payment: alert and Update card flow; cancelled plan says when it ends',async()=>{
        let {context,page,state}=await open(width,{usage:{...planUsage({status:'past_due',paymentIssue:true,entitled:false,accessUntil:now-DAY}),unlimited:false,label:'Purchased allowance'}});
        await page.locator('#learning-usage [data-plan-portal="update_card"]').waitFor();assert.match(await page.locator('#learning-usage [role="alert"]').innerText(),/last payment didn’t go through\. Update your card to restart it\./);assert.match(await page.locator('#learning-usage').innerText(),/on hold/);assert.doesNotMatch(await page.locator('#learning-usage').innerText(),/keep access/);assert.equal(await page.locator('#learning-usage [data-plan-portal="manage"]').count(),0);assert(await noOverflow(page));
        await page.screenshot({path:path.join(shots,width+'-update-card.png')});
        const nav=page.waitForURL(/billing\.stripe\.com/);await page.locator('#learning-usage [data-plan-portal="update_card"]').click();await nav;assert.deepEqual(state.writes.find(row=>row.path==='/api/learning/billing/portal').body,{flow:'update_card'});
        await context.close();
        ({context,page}=await open(width,{usage:planUsage({cancelAtPeriodEnd:true})}));await page.locator('#learning-usage [data-plan-portal]').waitFor();assert.match(await page.locator('#learning-usage').innerText(),/Ends Dec 28\. You won’t be charged again\./);await context.close();
      });
      await check(width+' cancelled checkout says no charge was made',async()=>{
        const {context,page}=await open(width,{query:'?plan=cancelled'});await page.locator('#learning-status').waitFor({state:'visible'});
        assert.match(await page.locator('#learning-status').innerText(),/No charge was made/);assert.equal(new URL(page.url()).search,'');assert.equal(await page.locator('#learning-plan-dialog').isVisible(),false);await context.close();
      });
    }
    await check('terms explain cancellation, refunds, failed payments and fair use',async()=>{
      const html=fs.readFileSync(path.join(staticRoot,'terms','index.html'),'utf8');assert.match(html,/id="course-help-plan"/);
      for(const phrase of [/\$9\.99 a month/,/Cancel anytime/,/Partial months are not refunded/,/within 14 days of the charge/,/your access ends with the period you paid for/,/fair-use limits/])assert.match(html,phrase);
      assert.match(fs.readFileSync(path.join(staticRoot,'privacy','index.html'),'utf8'),/Stripe processes the payment/);
    });
    assert.deepEqual(errors,[]);console.log(passed+' course plan browser checks passed.');
  }catch(error){console.error(error);console.error(errors);process.exitCode=1;}finally{await browser.close();}
})();
