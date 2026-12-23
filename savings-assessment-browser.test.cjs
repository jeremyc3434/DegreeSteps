/* Public estimates with the real static site, isolated browser storage and no external calls. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA,emulateHumanVisitor}=require('./test-support/human-visitor.cjs');
const origin='http://127.0.0.1:8133';
async function check(browser,width){
  const context=await browser.newContext({viewport:{width,height:860},serviceWorkers:'block',userAgent:HUMAN_VISITOR_UA});
  await emulateHumanVisitor(context);
  const issues=[],events=[],reads=[];
  await mountOfflineSite(context,{origin});
  await context.route(origin+'/api/growth/events',async route=>{
    events.push(route.request().postDataJSON());
    return route.fulfill({status:204});
  });
  context.on('request',r=>reads.push(r.url()));
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>issues.push(e.message));
  const panel=page.locator('#ds-savings');
  const fits=async()=>assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().width<=innerWidth),'calculator fits viewport');
  const take=async name=>{if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/'+name+'-'+width+'.png'});};
  const openFromCompare=async()=>{
    await page.goto(origin+'/');
    await page.locator('footer a[href="/compare/"]').click();
    await page.waitForURL(url=>url.pathname==='/compare/');
    const open=page.locator('[data-savings-open]');
    await open.click();
    return open;
  };
  try{
    await page.goto(origin+'/');
    assert(!reads.some(s=>s.includes('savings-assessment')));
    await page.locator('footer a[href="/compare/"]').click();
    await page.waitForURL(url=>url.pathname==='/compare/');
    assert(!reads.some(s=>s.includes('savings-assessment')));
    const open=page.locator('[data-savings-open]');
    await open.click();
    await panel.locator('#sa-subject').selectOption('business');
    await panel.locator('#sa-credits').fill('45');
    await panel.getByRole('radio',{name:'Online'}).check();
    await fits();await take('form');
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.getByText('Estimated savings before aid').waitFor();
    await fits();await take('result');
    assert.match(await panel.innerText(),/If all 45 credits fit/);
    assert.match(await panel.innerText(),/Prior credits/);
    assert.match(await panel.locator('.sa-cost').innerText(),/Assumes your school accepts/);
    assert.equal(await panel.locator('#sa-compare').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
    assert(!reads.some(url=>/credits=45|subject=business/.test(url)));
    assert.equal(await page.evaluate(()=>localStorage.getItem('degreepath-guide-v3')),null);
    const link=panel.locator('[data-build-estimate]');
    const builder=await link.getAttribute('href');
    assert.match(builder,/^\/portal\.html\?usePlan=[a-z0-9-]+$/);
    await panel.locator('#sa-compare').selectOption({index:1});
    assert.notEqual(await link.getAttribute('href'),builder);
    await panel.locator('[data-edit-estimate]').click();
    assert.equal(await panel.locator('#sa-credits').inputValue(),'45');
    await panel.locator('#sa-subject').selectOption('faith');
    await panel.getByRole('radio',{name:'On campus'}).check();
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.getByText('No reviewed match yet').waitFor();
    assert.equal(await link.count(),0);
    await take('no-match');
    await fits();
    await panel.getByRole('button',{name:/Online.*3 plans/}).click();
    assert.match(await panel.locator('.sa-school').innerText(),/Online/);
    assert.match(await panel.innerText(),/45 credits/);
    await panel.getByRole('button',{name:'Other options'}).click();
    await panel.getByRole('button',{name:/Other subjects.*3 plans/}).click();
    assert.match(await panel.locator('.sa-school').innerText(),/On campus/);
    await panel.locator('[data-edit-estimate]').click();
    assert.equal(await panel.locator('#sa-subject').inputValue(),'faith');
    assert(await panel.getByRole('radio',{name:'On campus'}).isChecked());
    assert.equal(await panel.locator('#sa-credits').inputValue(),'45');
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'detached'});
    assert(await open.evaluate(node=>node===document.activeElement));
    await page.goto(origin+'/degree-plans/liberty-history-bs-online/');
    await page.locator('[data-savings-open]').click();
    await panel.getByRole('button',{name:/Show my options/}).click();
    const current=await link.getAttribute('href');
    assert.equal(current,await page.locator('.public-plan-actions a.site-button').getAttribute('href'));
    await link.click();
    await page.waitForURL(url=>url.pathname==='/portal.html'||url.pathname==='/plan.html');
    for(const event of ['assessment_started','assessment_results','assessment_plan_selected']){
      assert(events.some(data=>data.event===event),event);
      for(const data of events.filter(e=>e.event===event))assert.deepEqual(Object.keys(data).sort(),['context','event']);
    }
    for(const path of ['/degree-plans/columbia-southern-a-s-business-reviewed-2026/','/degree-plans/walden-university-bs-criminal-justice-tempo/']){
      await page.goto(origin+path);
      await page.locator('[data-savings-open]').click();
      await panel.getByRole('button',{name:/Show my options/}).click();
      await panel.getByText(path.includes('columbia')?'Known costs only, before aid':'Estimated cost before aid').waitFor();
      assert.doesNotMatch(await panel.innerText(),/Estimated savings before aid/);
      assert.match(await panel.innerText(),path.includes('columbia')?/Excludes StraighterLine course charges/:/no comparable/);
      assert.equal(await link.getAttribute('href'),await page.locator('.public-plan-actions a.site-button').getAttribute('href'));
    }
    await page.goto(origin+'/degree-plans/wgu-psychology/');
    await page.locator('[data-savings-open]').click();
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.locator('.sa-cost').getByText(/school evaluation/).waitFor();
    for(const path of ['/compare/#estimate-savings','/schools/liberty-university/','/rankings/','/credit-sources/sophia/','/guides/transfer-credit-after-enrolling/','/transfer/']){
      await page.goto(origin+path);
      if(!path.includes('#'))await page.locator('[data-savings-open]').click();
      await panel.locator('#sa-subject').waitFor();
      if(path.includes('/schools/'))assert.equal(await panel.locator('#sa-school').inputValue(),'Liberty University');
      await fits();
    }
    await openFromCompare();
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.locator('.sa-links a').first().click();
    await page.waitForURL(url=>url.pathname.startsWith('/degree-plans/'));
    let failedLoad=false;
    await context.route(origin+'/data/savings-assessment.json',route=>{
      if(failedLoad)return route.fallback();
      failedLoad=true;
      return route.fulfill({status:503,body:'Unavailable'});
    });
    await openFromCompare();
    await panel.getByRole('link',{name:'Browse degree plans'}).waitFor();
    await panel.getByRole('button',{name:'Try again'}).click();
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.getByRole('button',{name:'Close estimate'}).click();
    await panel.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.matches('[data-savings-open]'));
    await page.goto(origin+'/compare/');
    const signalled=events.filter(e=>e.event?.startsWith('assessment_'));
    for(const payload of signalled)assert.deepEqual(Object.keys(payload).sort(),['context','event']);
    for(const key of ['no_match','recovered','exit_form','exit_results','unavailable','courses_opened']){
      assert(signalled.some(e=>e.event==='assessment_'+key),'observed '+key);
    }
    const byHome=key=>signalled.filter(e=>e.context==='home'&&e.event==='assessment_'+key).length;
    assert.equal(byHome('recovered'),1);
    assert.equal(byHome('exit_results'),1,'leaving for course details is not an exit');
    assert.equal(byHome('exit_form'),1);
    assert.equal(byHome('unavailable'),1);
    // Repeating estimates in one browser should record a single discovery, without answers.
    const steps=['entry_day','entry_to_search','search_day'];
    const discovery=events.filter(e=>steps.includes(e.event)).sort((a,b)=>a.event.localeCompare(b.event));
    assert.deepEqual(discovery,steps.map(event=>({event,context:'workspace'})));
    const before=events.length;
    await page.evaluate(()=>localStorage.setItem('degreesteps-growth-choice-v1','off'));
    await page.locator('[data-savings-open]').click();
    await panel.locator('#sa-subject').selectOption('faith');
    await panel.getByRole('radio',{name:'On campus'}).check();
    await panel.getByRole('button',{name:/Show my options/}).click();
    await panel.locator('[data-alternative]').first().click();
    await panel.getByRole('button',{name:'Close estimate'}).click();
    await panel.waitFor({state:'detached'});
    assert(!events.slice(before).some(e=>e.event.startsWith('assessment_')||steps.includes(e.event)));
    assert.deepEqual(issues,[]);
    console.log('PASS calculator, sources, worksheet handoff, drop-off counters, fallback and mobile layout',width);
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{for(const width of [390,1440])await check(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
