/* Real public homepage, catalog, switch review and worksheet. No account or live APIs. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA,emulateHumanVisitor}=require('./test-support/human-visitor.cjs');
const {shortlist}=require('./dist/savings-assessment-engine.js');
const catalog=require('./dist/data/savings-assessment.json');
const origin='http://127.0.0.1:8133';
const match=priority=>shortlist(catalog,{level:'bachelor',subject:'business',modality:'online',priority}).plans;
async function check(browser,width){
  const context=await browser.newContext({viewport:{width,height:width===320?620:850},serviceWorkers:'block',reducedMotion:'reduce',userAgent:HUMAN_VISITOR_UA});
  await emulateHumanVisitor(context);
  const events=[],errors=[];
  try{
    await mountOfflineSite(context,{origin});
    await context.route(origin+'/api/portal/session',route=>route.fulfill({json:{user:null,authConfigured:true}}));
    await context.route(origin+'/api/growth/events',route=>{
      events.push(route.request().postDataJSON());
      return route.fulfill({json:{ok:true}});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(16000);
    page.on('pageerror',error=>errors.push(error.message));
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('degreepath-guide-v3')));
    const trigger=page.locator('[data-home-match]'),dialog=page.locator('#home-match');
    const select=value=>dialog.locator('[data-choice="'+value+'"]').click();
    const back=()=>dialog.locator('.hm-bar .hm-back').click();
    const seeAll=dialog.locator('.hm-body > .hm-link');
    const cards=dialog.locator('.hm-cards>.hm-plan');
    const openPlan=dialog.locator('.hm-plan[open] .hm-main');
    const fits=async()=>assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().width<=innerWidth));
    const capture=async(name)=>{
      await fits();
      if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/'+name+'-'+width+'.png'});
    };
    const worksheet=async id=>{
      await page.waitForURL(origin+'/plan.html');
      await page.locator('#sheet-workspace').waitFor();
      assert.equal((await read()).selectedPathwayId,id);
      assert.equal(await page.locator('#degree-plan-save-dialog[open]').count(),0);
    };
    await page.goto(origin+'/');
    assert.equal(await trigger.getAttribute('href'),'/start.html?step=quiz');
    if(width===320){
      await page.route(origin+'/data/savings-assessment.json',route=>route.fulfill({status:503,body:''}),{times:1});
      await trigger.click();
      await dialog.getByText('Try the degree finder',{exact:true}).waitFor();
      assert.equal(await dialog.locator('.hm-main').getAttribute('href'),'/start.html');
      await dialog.getByRole('button',{name:'Try again'}).click();
    }else await trigger.click();
    await dialog.locator('.hm-subjects').waitFor();
    await capture('match-subjects');
    await dialog.getByRole('button',{name:'Associate',exact:true}).click();
    await select('business');await select('campus');
    await dialog.getByText('No exact match yet').waitFor();
    await fits();
    await dialog.getByRole('button',{name:'Change subject'}).click();
    await dialog.locator('.hm-level button').first().click();
    await select('business');await select('campus');
    assert(await dialog.locator('[data-choice=time]').isDisabled());
    await back();await select('online');
    await capture('match-options');
    await select('outside');
    const outside=match('outside')[0];
    assert((await cards.first().innerText()).includes(outside.outside+' of '+outside.total+' '+outside.unitLabel));
    await back();
    assert(!new URL(await seeAll.getAttribute('href'),origin).searchParams.has('sort'));
    await select('time');
    await dialog.getByRole('button',{name:'Start over'}).click();
    await select('business');await select('online');
    assert(!new URL(await seeAll.getAttribute('href'),origin).searchParams.has('sort'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-home-match]'));
    await trigger.click();
    await select('business');await select('online');
    await select('cost');await capture('match-results');
    const ranked=match('cost');
    assert.equal(await cards.count(),3);
    for(const [i,plan] of ranked.entries()){
      assert.equal(await cards.nth(i).locator('.hm-main').getAttribute('href'),plan.builder+'&then=review');
      assert.equal(await cards.nth(i).locator('.hm-link').getAttribute('href'),plan.page);
    }
    const params=new URL(await seeAll.getAttribute('href'),origin).searchParams;
    assert.deepEqual(Object.fromEntries(params),{level:'bachelor',subject:'business',format:'online',confirm:'0',fit:'0',sort:'cost'});
    assert.match(await seeAll.textContent(),/starting cost/);
    assert.deepEqual(events.filter(e=>['guided_quiz_started','guided_results'].includes(e.event)),[
      {event:'guided_quiz_started',context:'home'},{event:'guided_results',context:'home'}
    ]);
    assert.equal(await read(),null);
    await cards.nth(1).locator('summary').first().click();
    await cards.nth(1).locator('.hm-main').waitFor();await fits();
    if(width===320){
      await seeAll.click();
      await page.waitForURL(/\/start\.html\?/);
      assert.equal(await read(),null);
    }else{
      const selected=ranked[1].id;
      await cards.nth(1).locator('.hm-main').click();
      await worksheet(selected);
      await page.goto(origin+'/');
      const resume=page.locator('#home-resume');
      await resume.waitFor();
      assert.equal(await resume.locator('a').getAttribute('href'),'/plan.html#plan-next-action');
      assert(!(await page.locator('#home-search-q').isVisible()));
      assert(!(await page.locator('.home-goal-copy').innerText()).includes(ranked[1].title));
      if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/resume-after-match-'+width+'.png'});
      await resume.getByRole('button',{name:'Explore other degrees'}).click();
      assert(await page.locator('#home-search-q').evaluate(input=>input===document.activeElement));
      await trigger.click();await select('business');await select('online');await select('cost');
      assert.equal(await openPlan.getAttribute('href'),ranked[0].builder+'&then=review');
      const original=await read();
      await openPlan.click();
      const change=page.locator('#estimate-switch');
      await change.waitFor();
      assert.deepEqual(await read(),original);
      if(width===390){
        await page.locator('.portal-actions a[href="plan.html"]').first().click();
        await worksheet(selected);
      }else{
        await change.click();
        await worksheet(ranked[0].id);
        assert((await read()).whatIf.snapshots.some(row=>row.pathwayId===selected));
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Homepage matches passed at '+width+'px');
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{for(const width of [320,390,1440])await check(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
