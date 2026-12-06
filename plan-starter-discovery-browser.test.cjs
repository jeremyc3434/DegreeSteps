/* The finder keeps reviewed plans prominent while starting templates share real filters. */
const fs=require('node:fs'),path=require('node:path');
const shotDir=path.join(__dirname,'outputs/community-pilot/finder');fs.mkdirSync(shotDir,{recursive:true});
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const Starter=require('./dist/plan-starter.js'),seedPackage=require('./dist/data/plan-starters.json');
const seeds=seedPackage.items.filter(seed=>!seedPackage.archivedSeedIds.includes(seed.id));
const BASE=(process.env.DEGREEPATH_TEST_URL||'http://127.0.0.1:8133/').replace(/\/?$/,'/'),contexts=[],errors=[],writes=[];let browser,count=0;
const publicSnapshot={kind:'degree-plan-starter',version:1,schoolId:'pilot-community-university',schoolName:'Pilot Community University',programName:'Business Administration',catalogYear:'2026–2027',modality:'online',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:'https://college.example/business/',requirements:[{id:'writing',title:'Written Communication',credits:3,section:'General education',sourceUrl:'https://college.example/business/'}],policies:{},choices:[]};
const publicItem={id:'pilot-community-business',revision:3,...Starter.summary(publicSnapshot),author:{alias:'Taylor Learner',isYou:false},community:true,reviewStatus:'community'};
async function page({width=1440,query='',unavailable=false,metadata=publicItem}={}){
 const context=await browser.newContext({viewport:{width,height:1000}});contexts.push(context);await mountOfflineSite(context,{origin:new URL(BASE).origin});
 await context.route('**/api/plan-starters?*',async route=>{
  if(unavailable)return route.fulfill({status:503,json:{error:'Synthetic community outage'}});
  const url=new URL(route.request().url()),q=(url.searchParams.get('q')||'').toLowerCase(),school=url.searchParams.get('school'),modality=url.searchParams.get('modality');
  const matches=(!q||[metadata.schoolName,metadata.programName].join(' ').toLowerCase().includes(q))&&(!school||school===metadata.schoolId||school.toLowerCase()===metadata.schoolName.toLowerCase())&&(!modality||modality===metadata.modality);
  return route.fulfill({json:{items:matches?[metadata]:[],cursor:null}});
 });
 await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(['GET','HEAD'].includes(request.method()))return route.fallback();
  // Existing first-party aggregate counters are synthetic here. They never
  // reach the server; every other write remains blocked and fails the suite.
  if(request.method()==='POST'&&url.origin===new URL(BASE).origin&&url.pathname==='/api/growth/events'&&request.headers()['x-growth-request']==='1')return route.fulfill({status:202,json:{accepted:true}});
  writes.push(request.method()+' '+url.pathname);return route.fulfill({status:403,json:{error:'Browser discovery QA blocks writes.'}});
 });
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(BASE+'programs.html'+query,{waitUntil:'networkidle'});await p.locator('#program-plan-type').waitFor();await p.locator('#program-starter-results [data-plan-starter]').first().waitFor();return p;
}
async function test(name,fn){await fn();count++;console.log('PASS '+name);}
(async()=>{try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 await test('reviewed plans stay first and community cards cannot claim complete mappings or prices',async()=>{
  const p=await page();await p.locator('#program-results [data-program]').first().waitFor();
  assert(await p.locator('#program-results').evaluate((node,sectionId)=>Boolean(node.compareDocumentPosition(document.getElementById(sectionId))&Node.DOCUMENT_POSITION_FOLLOWING),'program-starters'));
  assert.match(await p.locator('#program-ready-heading').innerText(),/Ready-to-use plans/);
  const card=p.locator('[data-plan-starter="'+publicItem.id+'"]');await card.waitFor();const content=await card.innerText();assert.match(content,/Community starter/);assert.match(content,/3 of 120 credits outlined/);assert.match(content,/117 credits of requirements to add/);assert.doesNotMatch(content,/Reviewed plan|Planning estimate|\$|%|earned/i);
  assert.equal(await card.locator('a').getAttribute('href'),'plan.html?starter='+publicItem.id+'&revision=3');assert.match(await p.locator('#program-count').innerText(),/ready-to-use plans.*starting templates/);await p.screenshot({path:path.join(shotDir,'finder-desktop.png')});await p.locator('#program-starters').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(shotDir,'starting-plans-desktop.png')});
 });
 await test('a community-only school is searchable without a ready canonical route',async()=>{
  const p=await page({query:'?school='+encodeURIComponent(publicItem.schoolName)+'&planType=starters'});await p.waitForFunction(name=>document.getElementById('program-school').value===name,publicItem.schoolName);await p.locator('[data-plan-starter="'+publicItem.id+'"] a').waitFor();
  assert.equal(await p.locator('#program-results').isVisible(),false);assert.equal(await p.locator('#program-plan-type').inputValue(),'starters');assert.equal(await p.locator('#program-error').isVisible(),false);assert.equal(await p.locator('#program-school').inputValue(),publicItem.schoolName);
  assert.match(await p.locator('#program-count').innerText(),/0 ready-to-use plans · 1 starting template/);assert.match(p.url(),/school=/);
 });
 await test('ready-only and shared format filters preserve the original reviewed choices',async()=>{
  const p=await page();await p.locator('#program-plan-type').selectOption('ready');assert.equal(await p.locator('#program-starters').isVisible(),false);assert.equal(await p.locator('#program-results').isVisible(),true);assert((await p.locator('#program-results [data-program]').count())>0);
  await p.locator('#program-plan-type').selectOption('');await p.locator('[data-preset="campus"]').click();await p.waitForFunction(id=>!document.querySelector('[data-plan-starter="'+id+'"]'),publicItem.id);
  const campusSeeds=seeds.filter(seed=>seed.snapshot.modality==='campus');assert(campusSeeds.length>0);for(const seed of campusSeeds)await p.locator('[data-plan-starter="'+seed.id+'"]').waitFor();
 });
 await test('unknown community pace and cost cannot pass restrictive finder filters',async()=>{
  const p=await page();await p.locator('[data-preset="self-paced"]').click();assert.equal(await p.locator('[data-plan-starter="'+publicItem.id+'"]').count(),0);assert((await p.locator('#program-results [data-program]').count())>0);
  await p.locator('[data-preset="self-paced"]').click();await p.locator('#program-more-filters').evaluate(node=>node.open=true);await p.locator('#program-budget').selectOption('40000');assert.equal(await p.locator('[data-plan-starter="'+publicItem.id+'"]').count(),0);
 });
 await test('a community service outage leaves ready plans and editorial starters usable',async()=>{
  const p=await page({unavailable:true});await p.locator('#program-results [data-program]').first().waitFor();assert.equal(await p.locator('#program-error').isVisible(),false);assert(seeds.length>0);
  for(const seed of seeds)await p.locator('[data-plan-starter="'+seed.id+'"] a.psd-open-plan').waitFor();assert.match(await p.locator('#program-starter-status').innerText(),/Community plans could not load/);
  for(const id of seedPackage.archivedSeedIds)assert.equal(await p.locator('[data-plan-starter="'+id+'"]').count(),0);
 });
 await test('old Liberty outline links still open their original templates',async()=>{
  const p=await page();
  for(const id of seedPackage.archivedSeedIds){
   const seed=seedPackage.items.find(item=>item.id===id);
   await p.goto(BASE+'plan.html?starterSeed='+id+'&revision='+seed.revision,{waitUntil:'networkidle'});
   const title=p.locator('.starter-plan-title h1');await title.waitFor();
   assert.equal(await title.innerText(),seed.snapshot.programName);
   assert.equal(await p.locator('.starter-requirement').count(),seed.snapshot.requirements.length);
  }
 });
 await test('a slow previous search cannot replace the current community results',async()=>{
  const p=await page();let release,seen=false;
  await p.context().route('**/api/plan-starters?*',async route=>{if(new URL(route.request().url()).searchParams.get('q')!=='previous-search')return route.fallback();seen=true;await new Promise(resolve=>release=async()=>{await route.fulfill({json:{items:[],cursor:null}});resolve();});});
  await p.locator('#program-search').fill('previous-search');for(let i=0;i<30&&!seen;i++)await p.waitForTimeout(50);assert(seen);
  await p.locator('#program-search').fill('business');await p.locator('[data-plan-starter="'+publicItem.id+'"]').waitFor();await release();await p.waitForTimeout(200);
  assert.equal(await p.locator('#program-search').inputValue(),'business');assert.equal(await p.locator('[data-plan-starter="'+publicItem.id+'"]').count(),1);
 });
 await test('starter cards, plan type and shared filters fit small phones',async()=>{
  for(const width of[320,390]){const p=await page({width});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.locator('#program-plan-type').selectOption('starters');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));for(const card of await p.locator('.psd-card').all()){const box=await card.boundingBox();assert(box.x>=0&&box.x+box.width<=width+1);}if(width===390)await p.screenshot({path:path.join(shotDir,'starting-plans-phone.png'),fullPage:true});}
 });
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log(count+' starter-discovery browser journeys passed; zero browser errors or writes.');
}finally{for(const context of contexts)await context.close();await browser?.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
