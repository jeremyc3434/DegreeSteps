/* The degree picker runs against the shipped plan data and an isolated browser. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const origin='http://127.0.0.1:8133';

async function check(browser,width){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    await mountOfflineSite(context,{origin});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(15000);
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page fits '+width);
    const capture=async name=>{
      if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/picker-'+name+'-'+width+'.png'});
    };
    await page.goto(origin+'/start.html');
    const search=page.locator('#start-q'),cards=page.locator('.start-card'),sort=page.locator('#start-sort');
    await cards.first().waitFor();
    assert.equal(await cards.count(),12);
    assert.equal(await cards.locator('[data-build-plan]').count(),12,'first page prioritizes buildable plans');
    assert.equal(await page.locator('#start-filters-drawer').evaluate(el=>el.open),width>=1050);
    const first=await cards.first().boundingBox();
    for(const control of [search,sort])assert((await control.boundingBox()).y<first.y);
    assert(first.y<500,'first result visible without scrolling');
    await fits();await capture('entry');

    // A shortlist survives changing searches and Back. Comparison is a preview only.
    const compare=page.locator('[data-compare-plan]'),tray=page.locator('#start-compare');
    assert(await tray.isHidden());
    await search.fill('WGU');
    const one=await compare.first().getAttribute('data-compare-plan');
    await compare.first().click();
    assert.equal(await compare.first().getAttribute('aria-pressed'),'true');
    assert(await tray.isVisible());assert(await page.locator('#start-compare-link').isHidden());
    await search.fill('Liberty');
    const two=await compare.first().getAttribute('data-compare-plan');
    await compare.first().click();
    assert(await compare.nth(1).isDisabled());
    const link=page.locator('#start-compare-link'),target=new URL(await link.getAttribute('href'),origin);
    assert.equal(target.pathname,'/compare-plans.html');
    assert.deepEqual([...target.searchParams],[['from','courses'],['degree',one],['degree',two]]);
    await fits();await capture('comparison');
    if(width===390||width===1440){
      await link.click();
      const choices=page.locator('#comparison-results article[data-scenario]');
      await choices.nth(1).waitFor({timeout:30000});
      assert.deepEqual((await choices.evaluateAll(nodes=>nodes.map(n=>n.dataset.scenario))).sort(),['route:'+one,'route:'+two].sort());
      assert(await page.locator('#comparison-use').isHidden());
      assert.equal(await page.evaluate(()=>localStorage.getItem('degreepath-guide-v3')),null);
      await page.goBack();await tray.waitFor();
      assert.equal(await search.inputValue(),'Liberty');
    }
    await tray.locator('[data-compare-remove]').first().click();
    assert(await link.isHidden());assert(await compare.nth(1).isEnabled());
    await tray.locator('[data-compare-remove]').first().click();
    assert(await tray.isHidden());await fits();

    // WGU currently has online options only. A conflicting format is recoverable
    // without discarding the school, sort preference or course collection.
    await page.goto(origin+'/start.html?q=WGU&format=campus&confirm=0&sort=cost');
    const restore=page.locator('#start-keep-search');
    await restore.waitFor();
    assert.equal(await search.inputValue(),'WGU');
    assert(await page.locator('[data-clear-filter="confirm"]').isVisible());
    await fits();await capture('recovery');
    await restore.click();
    const params=new URL(page.url()).searchParams;
    assert.equal(params.get('q'),'WGU');assert.equal(params.get('sort'),'cost');
    assert(!params.has('format')&&!params.has('confirm'));
    assert(await cards.count()>0);
    assert((await cards.locator('.start-school').allInnerTexts()).every(s=>s.includes('Western Governors University')));
    await search.fill('Liberty');
    await search.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'start-count');
    assert((await cards.locator('.start-school').allInnerTexts()).every(s=>s.includes('Liberty University')));
    await fits();
    await cards.locator('[data-build-plan]').first().click();
    await page.locator('#start-step-credits').waitFor();
    assert.equal(await page.locator('input[name=prior]:checked').count(),0,'new visitors have not declared zero credits');
    assert.equal(await page.evaluate(()=>localStorage.getItem('degreepath-guide-v3')),null);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'degree picker, conflicts, school search and credit step');
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{for(const width of [320,390,1050,1440])await check(browser,width);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
