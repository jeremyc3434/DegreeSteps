/* Home -> finder with real local assets. No credentials, outside network or student writes. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const origin='http://127.0.0.1:8133';

async function check(browser,width,scripts=true){
  const context=await browser.newContext({
    viewport:{width,height:844},serviceWorkers:'block',javaScriptEnabled:scripts,reducedMotion:'reduce'
  });
  try{
    await mountOfflineSite(context,{origin});
    const errors=[];
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.goto(origin+'/');
    const hero=page.locator('#home-step-1');
    const search=page.getByRole('searchbox',{name:'School or subject'});
    const submit=page.getByRole('button',{name:'Search'});
    const example=hero.locator('.home-featured-plan');
    const checkWidth=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal scrolling at '+width+'px');
    assert.equal(await page.locator('main h1').count(),1);
    assert.equal(await hero.locator('h1').innerText(),'Finish your college degree faster and for less');
    assert.match(await page.locator('main').innerText(),/Carson Collins/);
    assert.equal(await page.locator('a[href="/authors/carson-collins/"]').count()>0,true);
    assert.doesNotMatch(await page.content(),/Jeremy Collins|jeremy-collins/i);
    assert.match(await example.locator('h2').innerText(),/WGU Accounting/);
    assert.equal(await hero.getByRole('link',{name:'Find my plan in 60 seconds'}).getAttribute('href'),'/start.html?step=quiz');
    assert.equal(await hero.getByRole('link',{name:'Already have college credits? Match them'}).getAttribute('href'),'/credit-matcher/');
    for(const control of [hero.getByRole('link',{name:'Find my plan in 60 seconds'}),hero.getByRole('link',{name:'Already have college credits? Match them'})]){
      const box=await control.boundingBox();
      assert(box && box.height>=44,'Primary actions stay tappable at '+width+'px');
    }
    assert(await example.locator('.home-featured-stats').isVisible());
    assert.equal(await example.locator('.home-stack-path').count(),0);
    const planSelect=example.getByLabel('Degree plan');
    assert.equal(await planSelect.inputValue(),'wgu-accounting');
    if(scripts){
      await planSelect.selectOption('wgu-computer-science');
      assert.match(await example.locator('h2').innerText(),/WGU Computer Science/);
      await example.getByRole('button',{name:'30 cr'}).click();
      assert.equal(await example.getByRole('button',{name:'30 cr'}).getAttribute('aria-pressed'),'true');
      await planSelect.selectOption('wgu-accounting');
      assert.match(await example.locator('h2').innerText(),/WGU Accounting/);
    }
    await checkWidth();
    if(scripts && process.env.DS_ASSESSMENT_CAPTURES){
      await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/home-'+width+'.png'});
    }
    await page.locator('.home-featured-notes > summary').click();
    assert(await page.locator('.home-featured-notes p').first().isVisible());
    const question=page.locator('.home-questions details').first();
    await question.locator('summary').click();
    assert(await question.locator('p').isVisible());
    await checkWidth();
    if(scripts){
      assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations===Infinity).length),0);
      const typed=width!==320;
      if(typed)await search.fill('psychology');
      await submit.click();
      await page.locator('#start-step-degree:not([hidden])').waitFor();
      assert.equal(new URL(page.url()).pathname,'/start.html');
      assert.equal(await page.locator('#start-q').inputValue(),typed?'psychology':'');
    }else{
      await page.locator('footer a[href="/resources/"]').first().click();
      await page.waitForURL(origin+'/resources/');
      assert(await page.locator('main h1').isVisible());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width,scripts?'visible search, course choice and finder handoff':'native disclosures and navigation without scripts');
  }finally{await context.close();}
}
async function returning(browser,width,hasPlan){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    await mountOfflineSite(context,{origin});
    const key='degreepath-guide-v3',errors=[],writes=[],leaks=[];
    const draft=JSON.stringify({
      version:3,profile:{name:'PRIVATE-TESTER',...(hasPlan?{school:'PRIVATE-SCHOOL',degree:'PRIVATE-DEGREE'}:{})},
      ...(hasPlan?{selectedPathwayId:'liberty-criminal-justice-online',sheet:{isExample:false,notes:{course:'PRIVATE-NOTE'}}}:{}),
      learning:[{id:'PRIVATE-ID',title:'PRIVATE-COURSE',provider:'PRIVATE-PROVIDER',credits:3,creditSystem:'semester',status:'earned'}]
    });
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{
      const url=new URL(request.url());
      if(/PRIVATE-/.test(request.url()+JSON.stringify(request.headers())+(request.postData()||'')))leaks.push(url.pathname);
      if(url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/growth/') && !['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(url.pathname);
    });
    await page.addInitScript(({key,draft})=>localStorage.setItem(key,draft),{key,draft});
    await page.goto(origin+'/');
    const resume=page.locator('#home-resume'),link=resume.locator('[data-home-continue]');
    const toggle=resume.getByRole('button',{name:'Explore other degrees'});
    const hero=page.locator('#home-step-1'),search=page.getByRole('searchbox',{name:'School or subject'});
    const checkLayout=async()=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.doesNotMatch(await page.content(),/PRIVATE-/);
    };
    await link.waitFor();
    assert.equal(await link.innerText(),hasPlan?'Continue my plan':'See matching degrees');
    assert.equal(await link.getAttribute('href'),hasPlan?'/plan.html#plan-next-action':'/start.html?sort=fit&fit=1');
    assert(await search.isHidden());assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    for(const control of [link,toggle]){
      const box=await control.boundingBox();
      assert(box && box.height>=44 && box.y+box.height<=844,'Returning actions fit the first screen at '+width);
    }
    await checkLayout();
    if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:process.env.DS_ASSESSMENT_CAPTURES+'/'+(hasPlan?'resume':'resume-courses')+'-'+width+'.png'});
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert(await search.evaluate(el=>el===document.activeElement));
    await search.fill('psychology');await checkLayout();
    await toggle.click();assert(await search.isHidden());
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),draft);
    await page.evaluate(({key,hasPlan})=>{
      localStorage.removeItem(key);
      window.dispatchEvent(hasPlan?new PageTransitionEvent('pageshow',{persisted:true}):new StorageEvent('storage',{key,newValue:null}));
    },{key,hasPlan});
    assert(await resume.isHidden());assert.equal(await link.count(),0);
    assert.equal(await hero.locator('h1').innerText(),'Finish your college degree faster and for less');
    assert(await search.isVisible());assert.equal(await search.inputValue(),'psychology');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
    await checkLayout();assert.deepEqual(errors,[]);assert.deepEqual(leaks,[]);assert.deepEqual(writes,[]);
    console.log('PASS',width,hasPlan?'return to plan and refresh on pageshow':'match courses and clear stale draft');
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    for(const width of [320,390,768,1440])await check(browser,width);
    await check(browser,390,false);
    for(const width of [390,1440])for(const hasPlan of [true,false])await returning(browser,width,hasPlan);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
