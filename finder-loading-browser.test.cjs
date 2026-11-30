/* Finder loading uses real built assets and an offline browser. Only explicitly
 * adopting a plan may load its planning baseline; ordinary browsing does not. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const Catalog=require('./dist/program-catalog.js');
const Sheet=require('./dist/sheet-state.js');
const Journey=require('./dist/journey-engine.js');
const registry=require('./dist/data/curriculum-registry.json');
const publication=require('./dist/data/publication-index.json');
const library=require('./dist/data/plan-library-index.json');
const baselines=require('./dist/data/baseline-index.json');
const catalog=Catalog.attachPublicationIndex(Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),registry),publication,registry);
const ready=publication.plans.filter(plan=>plan.publicationReady===true).map(plan=>catalog.pathways.find(route=>route.id===plan.routeIds[0]));
const baselineByRoute=new Map(Object.values(baselines.baselines).map(value=>[value.pathwayId,value]));
const ORIGIN='http://127.0.0.1:8133',KEY='degreepath-guide-v3';
const OUTPUT=path.join(__dirname,'outputs/finder-loading/browser');
const BASELINE='/data/baseline-index.json',LIBRARY='/data/plan-library-index.json';
const sorted=values=>[...values].sort();
const normalized=value=>value.replace(/\s+/g,' ').trim();
const expectedIds=predicate=>ready.filter(predicate||(()=>true)).map(route=>route.id);
const share=route=>Math.round(library.plans[route.id].start.outside/library.plans[route.id].start.total*100);
const baselineSplit=route=>{const summary=baselineByRoute.get(route.id).summary;return{outside:summary.transferCredits,university:summary.universityCredits,total:summary.totalCredits};};

function assertPlanLink(href,route){
 const url=new URL(href,ORIGIN+'/programs.html'),params=url.searchParams;
 assert.equal(url.origin,ORIGIN,'Plan entry stays on the student app.');
 assert.equal(url.pathname,'/portal.html');assert.equal(url.hash,'');
 if(params.has('usePlan')){
  assert.deepEqual([...params.keys()],['usePlan']);assert.equal(params.get('usePlan'),route.id);
 }else{
  assert.deepEqual([...params.keys()].sort(),['level','program','school']);
  assert.equal(params.get('school'),route.school);assert.equal(params.get('program'),route.id);assert.equal(params.get('level'),route.level);
 }
}

function fixtureChecks(){
 assert(ready.length>=59,'Retain every currently published complete plan.');
 assert(ready.every(Boolean),'Every publication has its canonical route.');
 assert.equal(new Set(ready.map(route=>route.modelId)).size,ready.length,'One finder card per published curriculum.');
 for(const route of ready){
  assert(baselineByRoute.has(route.id),'The independent baseline covers '+route.id);
  assert.deepEqual(library.plans[route.id]?.start,baselineSplit(route),'The small library carries the same initial split as the planning baseline: '+route.id);
  assert(library.plans[route.id]?.fit,'Published fit filters remain testable.');
 }
 assert(ready.some(route=>library.plans[route.id].start.outside===0),'Include valid zero-outside-credit programs.');
 const unused=Object.keys(library.plans).find(id=>!ready.some(route=>route.id===id));
 assert(unused,'A held plan or unused alias exercises the public-only fallback guard.');
 return{publishedPlans:ready.length,libraryEntries:Object.keys(library.plans).length,unusedRoute:unused};
}

function seed(){
 let value=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),ready[0]),null,catalog);
 value.learning=[{id:'synthetic-private-course',provider:'Former college',code:'PRIVATE 101',title:'Keep my original course',credits:4,creditSystem:'quarter',status:'earned',evaluations:[]}];
 value.profile={...value.profile,goal:'any-degree',degreeLevel:'bachelor',modality:'online',priority:'transfer'};
 value.sheet.notes={private:'Keep my original private note'};
 value.journey.completed=true;
 return value;
}

async function showAll(page){
 for(let step=0;step<20&&await page.locator('#program-more').isVisible();step++)await page.locator('#program-more').click();
 assert(!await page.locator('#program-more').isVisible(),'Show more reaches the complete result set.');
 return page.locator('.pf-program').evaluateAll(nodes=>nodes.map(node=>node.dataset.program));
}

async function splitOnCard(page,route){
 const card=page.locator('[data-program="'+route.id+'"]'),wanted=baselineSplit(route);
 const unit=route.school==='Western Governors University'?'competency units':'credits';
 assert.equal(normalized(await card.locator('.pf-split-value strong').innerText()),wanted.outside+' / '+wanted.total+' '+unit,route.id+' outside amount, total and receiving unit');
 assert.equal(Number(await card.locator('.pf-split-text > strong').innerText()),wanted.university,route.id+' university amount');
 // The approved discovery layout hides the redundant percentage label. Check
 // its DOM value and the rendered track independently of the visible amounts.
 assert.match(await card.locator('.pf-split-text > span').textContent(),new RegExp(Math.round(wanted.outside/wanted.total*100)+'% proposed outside'));
 assert.deepEqual(await card.locator('.pf-split-track > span').evaluateAll(nodes=>nodes.map(node=>Number(getComputedStyle(node).flexGrow))),[wanted.outside,wanted.university],route.id+' displayed track keeps the receiving-credit split');
 assertPlanLink(await card.locator('.pf-open-plan').getAttribute('href'),route);
}

async function bounds(page){
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Finder cards, controls and overlays fit the viewport.');
}

async function run(){
 const fixture=fixtureChecks();
 if(process.argv.includes('--fixtures-only')){console.log(JSON.stringify({fixturesOnly:true,...fixture}));return;}
 const {chromium}=require('playwright');
 const contexts=[],errors=[],writes=[],remote=[],receipts=[];
 const baselineAssetRawBytes=(await fs.stat(path.join(__dirname,'dist',BASELINE))).size;
 await fs.mkdir(OUTPUT,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 let journeys=0,current,initialDesktopIds=[];
 async function open(name,{width=1440,state=null,overrides={}}={}){
  const context=await browser.newContext({viewport:{width,height:width===390?844:1000},reducedMotion:'reduce',serviceWorkers:'block'});contexts.push(context);
  await mountOfflineSite(context,{origin:ORIGIN});
  const receipt={name,width,requests:[],staticJsonResponses:[],rawStaticJsonBodyBytes:0,byteMeasurement:'Decoded response-body bytes from offline static JSON fixtures; not compressed wire bytes or a live latency measurement.'};
  receipts.push(receipt);
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   receipt.requests.push({method:request.method(),path:url.pathname});
   if(!['GET','HEAD'].includes(request.method())){writes.push({name,method:request.method(),path:url.pathname});return route.fulfill({status:405,json:{error:'Synthetic finder QA blocks all writes.'}});}
   if(url.origin!==ORIGIN){remote.push({name,origin:url.origin,path:url.pathname});return route.abort('blockedbyclient');}
   const override=overrides[url.pathname];
   return override?route.fulfill(override):route.fallback();
  });
  await context.addInitScript(({key,state})=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1',configurable:true});
   if(state&&localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(state));
  },{key:KEY,state});
  const page=await context.newPage();current=page;page.setDefaultTimeout(25000);
  page.on('pageerror',error=>errors.push({name,message:error.message}));
  const responses=[];
  const recordResponse=response=>{
   const url=new URL(response.url());
   if(url.origin===ORIGIN&&url.pathname.startsWith('/data/')&&url.pathname.endsWith('.json'))responses.push((async()=>{
    const body=await response.body();receipt.staticJsonResponses.push({path:url.pathname,status:response.status(),bodyBytes:body.length});
    if(response.status()===200)receipt.rawStaticJsonBodyBytes+=body.length;
   })().catch(error=>{errors.push({name,message:'Could not measure fixture response: '+error.message});}));
  };
  page.on('response',recordResponse);
  await page.goto(ORIGIN+'/programs.html'+(state?'?fit=0':''),{waitUntil:'networkidle'});
  await page.locator('.pf-program').first().waitFor();
  await Promise.all(responses);
  assert.equal(await page.locator('#program-error').isVisible(),false,'Optional metadata does not break the finder.');
  receipt.initialBaselineRequests=receipt.requests.filter(request=>request.path===BASELINE).length;
  receipt.initialRawStaticJsonBodyBytes=receipt.rawStaticJsonBodyBytes;
  return{page,receipt,stopMeasuring:async()=>{page.off('response',recordResponse);await Promise.all(responses);}};
 }
 async function check(name,fn){
  try{await fn();journeys++;console.log('PASS '+name);}
  catch(error){if(current&&!current.isClosed()){await current.screenshot({path:path.join(OUTPUT,name.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-failure.png')}).catch(()=>{});await fs.writeFile(path.join(OUTPUT,'failure.txt'),String(error.stack||error)+'\nURL: '+current.url()+'\n'+(await current.locator('body').innerText().catch(()=>'')).slice(0,18000));}throw error;}
 }
 try{
  for(const width of[1440,390])await check('Default finder keeps every plan, filter, sort and entry point without the baseline download at '+width+'px',async()=>{
   const{page,receipt,stopMeasuring}=await open('default-'+width,{width});
   assert.equal(receipt.initialBaselineRequests,0,'Fresh browsing does not request the redundant planning baseline.');
   receipt.initialCardIds=await page.locator('.pf-program').evaluateAll(nodes=>nodes.map(node=>node.dataset.program));
   assert.equal(receipt.initialCardIds.length,30,'The initial page remains bounded before Show more.');
   if(width===1440)initialDesktopIds=[...receipt.initialCardIds];
   assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()),'All published plans are reachable, including those beyond the first 30.');
   for(const route of ready)await splitOnCard(page,route);
   await bounds(page);
   await page.screenshot({path:path.join(OUTPUT,'finder-'+width+'.png')});
   const filters=[['cbe',route=>library.plans[route.id].fit.competencyBased===true],['self-paced',route=>library.plans[route.id].fit.selfPaced===true],['subscription',route=>library.plans[route.id].fit.billing==='subscription']];
   for(const[preset,predicate]of filters){
    await page.locator('[data-preset="'+preset+'"]').click();
    assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds(predicate)),preset+' filter retains its precise published matches.');
    await page.locator('[data-preset="'+preset+'"]').click();
   }
   await page.locator('#program-more-summary').click();
   await page.locator('#program-share').selectOption('50');
   await page.locator('#program-sort').selectOption('outside');
   const filtered=await showAll(page),wanted=expectedIds(route=>share(route)>=50);
   assert(wanted.length>0&&wanted.length<ready.length,'Exercise an actual transfer-share filter.');
   assert.deepEqual(sorted(filtered),sorted(wanted));
   const shares=filtered.map(id=>share(ready.find(route=>route.id===id)));
   assert.deepEqual(shares,[...shares].sort((a,b)=>b-a),'Most outside credit still sorts by the displayed receiving-credit percentage.');
   await page.locator('#program-sort').selectOption('az');await showAll(page);
   const titles=await page.locator('.pf-program h2').allTextContents();
   assert.deepEqual(titles,[...titles].sort((a,b)=>a.localeCompare(b)),'Degree A–Z still works after filtering.');
   await page.locator('[data-clear-all]').click();
   assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()));
   const target=ready.find(route=>route.school==='Western Governors University');
   await page.locator('[data-program-details="'+target.id+'"]').click();
   await page.locator('#program-dialog').waitFor();await bounds(page);
   assertPlanLink(await page.locator('#program-dialog [data-choose-program]').getAttribute('href'),target);
   await page.locator('#program-dialog-close').click();
   assert.equal(receipt.requests.filter(request=>request.path===BASELINE).length,0,'Filtering, sorting, Show more and details remain baseline-free.');
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),null,'Browsing never automatically creates or adopts a private plan.');
   await stopMeasuring();
   // This is the explicit student action that starts the actual planner. Its
   // independent baseline/fingerprint loading must remain available.
   receipt.requestsBeforeAdoption=receipt.requests.length;
   await page.locator('[data-program="'+target.id+'"] .pf-open-plan').click();
   await page.waitForURL('**/plan.html**');await page.locator('tr.course-plan-row').first().waitFor();
   assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).selectedPathwayId,KEY),target.id,'See courses still adopts the clicked plan.');
  });

  await check('Browsing keeps saved courses, plan notes and study preferences unchanged',async()=>{
   const initial=seed(),{page,receipt}=await open('saved-courses-browsing',{width:390,state:initial});
   assert.equal(receipt.initialBaselineRequests,0,'fit=0 only browses templates; saved records do not force planner downloads.');
   await page.locator('[data-preset="cbe"]').click();await showAll(page);
   await page.locator('[data-preset="cbe"]').click();await showAll(page);
   await page.locator('[data-program-details="'+ready[0].id+'"]').click();await page.locator('#program-dialog').waitFor();await page.locator('#program-dialog-close').click();
   const actual=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
   for(const key of['learning','profile','sheet','scenarios','selectedPathwayId'])assert.deepEqual(actual[key],initial[key],'Browsing preserves '+key);
   await bounds(page);
  });

  // Use the browser's actual first-page results rather than assuming a school
  // or title sort position. A missing split anywhere in the library matters.
  const target=ready.find(route=>!initialDesktopIds.includes(route.id)&&library.plans[route.id].start.outside>0);
  assert(target,'Exercise a published plan beyond the actual first 30 cards.');
  for(const[variant,change]of[
   ['missing',copy=>{delete copy.plans[target.id].start;}],
   ['malformed',copy=>{copy.plans[target.id].start={outside:'not a number',university:null,total:120};}]
  ])await check('A '+variant+' published split still uses the baseline fallback',async()=>{
   const copy=structuredClone(library);change(copy);
   const{page,receipt}=await open(variant+'-split',{overrides:{[LIBRARY]:{json:copy}}});
   assert.equal(receipt.initialBaselineRequests,1,'A published missing or non-numeric split requests the fallback once.');
   assert.equal(await page.locator('[data-program="'+target.id+'"]').count(),0,'A missing split beyond the first page still triggers fallback.');
   assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()));await splitOnCard(page,target);
  });

  for(const[variant,response]of[
   ['unavailable',{status:503,json:{error:'Synthetic library unavailable'}}],
   ['invalid-json',{status:200,contentType:'application/json',body:'{invalid synthetic JSON'}]
  ])await check('An '+variant+' library remains usable through the baseline fallback',async()=>{
   const{page,receipt}=await open(variant+'-library',{overrides:{[LIBRARY]:response}});
   assert.equal(receipt.initialBaselineRequests,1);assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()));
   for(const route of ready)await splitOnCard(page,route);
  });

  await check('A held plan or unused alias never triggers a public finder fallback',async()=>{
   const copy=structuredClone(library);delete copy.plans[fixture.unusedRoute].start;
   const{page,receipt}=await open('unused-route-missing',{overrides:{[LIBRARY]:{json:copy}}});
   assert.equal(receipt.initialBaselineRequests,0);assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()));
  });

  await check('A failed fallback leaves the finder usable without invented credit ratios',async()=>{
   const copy=structuredClone(library);delete copy.plans[target.id].start;
   const{page,receipt}=await open('failed-fallback',{width:390,overrides:{[LIBRARY]:{json:copy},[BASELINE]:{status:503,json:{error:'Synthetic fallback unavailable'}}}});
   assert.equal(receipt.initialBaselineRequests,1);assert.deepEqual(sorted(await showAll(page)),sorted(expectedIds()));
   const card=page.locator('[data-program="'+target.id+'"]');
   assert.equal(await card.locator('.pf-split').count(),0,'Unknown split stays unknown.');
   assert.doesNotMatch(await card.innerText(),/NaN|undefined|% proposed outside/);
   assertPlanLink(await card.locator('.pf-open-plan').getAttribute('href'),target);
   await card.locator('[data-program-details]').click();await page.locator('#program-dialog').waitFor();await bounds(page);await page.locator('#program-dialog-close').click();
   await page.locator('#program-more-summary').click();await page.locator('#program-share').selectOption('50');
   assert(!(await showAll(page)).includes(target.id),'An unknown ratio cannot claim a transfer-share filter match.');
  });
  assert.deepEqual(errors,[],'No uncaught browser exceptions.');assert.deepEqual(writes,[],'Browsing and explicit local plan adoption make no private API writes.');assert.deepEqual(remote,[],'Synthetic QA contacts no external service.');
  console.log(journeys+' finder-loading browser journeys passed.');
 }finally{
  await fs.writeFile(path.join(OUTPUT,'request-receipt.json'),JSON.stringify({fixture,baselineAssetRawBytes,journeys,errors,writes,remote,receipts},null,2)+'\n');
  for(const context of contexts)await context.close();await browser.close();
 }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
