/* Run the real calculator -> event API -> local SQL -> owner report.
 * All browser traffic is intercepted. No live records, credentials or emails. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const origin='http://127.0.0.1:8133';

async function run(browser,width) {
  const {createTrustedDatabase}=await import('./scripts/d1-snapshot.mjs');
  const {handleGrowthMetrics}=await import('./server/growth-metrics.mjs');
  const db=createTrustedDatabase();
  const DB={prepare(sql){
    const statement=db.prepare(sql);
    return {bind(...values){return{
      first:async()=>statement.get(...values)||null,
      all:async()=>({results:statement.all(...values)}),
      run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})
    };}};
  }};
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  let authorized=true;
  const errors=[];
  try {
    await mountOfflineSite(context,{origin});
    const serve=async route=>{
      const req=route.request();
      const init={method:req.method(),headers:req.headers()};
      if (req.method()==='POST') init.body=req.postData();
      const env={DB,PORTAL_USER:req.method()==='GET'?{id:'example-owner'}:null};
      const res=await handleGrowthMetrics(new Request(req.url(),init),env,{ownerAuthorized:authorized});
      if(!res.ok && authorized)errors.push(res.status);
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
    };
    await context.route(origin+'/api/growth/events',serve);
    await context.route(origin+'/api/admin/growth-summary*',serve);
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(8000);
    const sent=key=>page.waitForResponse(r=>r.url()===origin+'/api/growth/events' &&
      r.request().postDataJSON().event===key && r.status()===204);
    await page.goto(origin+'/');
    const panel=page.locator('#ds-savings');
    await page.getByRole('link',{name:'Estimate my savings',exact:true}).click();
    await panel.locator('#sa-subject').selectOption('faith');
    await panel.locator('#sa-credits').fill('37');
    await panel.getByRole('radio',{name:'On campus'}).check();
    await Promise.all([sent('assessment_no_match'),panel.locator('[type=submit]').click()]);
    await Promise.all([sent('assessment_recovered'),sent('assessment_results'),panel.locator('[data-alternative]').first().click()]);
    await Promise.all([sent('assessment_exit_results'),page.keyboard.press('Escape')]);
    const rows=db.prepare("SELECT * FROM growth_daily_counts WHERE event LIKE 'assessment_%'").all();
    assert.equal(rows.length,5);
    for(const row of rows){
      assert.equal(row.context,'home');
      assert.equal(row.count,1);
      assert.equal(row.plan_id,'');
      assert.equal(row.detail,'');
    }
    await page.goto(origin+'/growth.html?ownerEmbed=1');
    const report=page.locator('#growth-report');
    await report.waitFor();
    const html=await report.innerText();
    assert.match(html,/Alternatives chosen\s+1/);
    assert.match(html,/No matching plan\s+1/);
    assert.match(html,/Result exits\s+1/);
    assert.doesNotMatch(html,/Religion & ministry|37 credits|faith/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/owner-'+width+'.png'});
    authorized=false;
    await page.locator('#growth-range-form button').click();
    await page.locator('#growth-gate').waitFor();
    assert.equal(await report.isVisible(),false);
    assert.equal(await page.locator('#growth-conversions').textContent(),'');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'calculator, anonymous SQL counters, owner report and access removal');
  }finally{await context.close();db.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{for(const width of [390,1440])await run(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
