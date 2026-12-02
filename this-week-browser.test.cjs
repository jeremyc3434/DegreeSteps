/* This week in real Chromium against shipped assets (offline harness). Synthetic private plan only; no account,
 * AI, payment or network writes. Checks the three-tab shell, one primary action per screen and phone layout. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {loadData}=require('./scripts/audit-student-confirmations.cjs');
const Catalog=require('./dist/program-catalog.js'),Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js');
const KEY='degreepath-guide-v3',ORIGIN='http://127.0.0.1:8133',OUTPUT=path.join(__dirname,'outputs/this-week/browser');
fs.mkdirSync(OUTPUT,{recursive:true});
const {catalog:baseCatalog,models}=loadData();
const catalog=Catalog.attachPublicationIndex(baseCatalog,require('./dist/data/publication-index.json'),require('./dist/data/curriculum-registry.json'));
const model=models.find(item=>item.id==='curriculum-wgu-catalog-ecceaa488637ac83'),route=catalog.pathways.find(item=>item.modelId===model?.id);

function seed(){
 let state=Journey.selectRoute(Journey.initialize(null,null,catalog),route,catalog);
 state=Journey.setPriorCredits(state,'none');state.journey.completed=true;
 const draft=Journey.buildDraft(state,catalog,models),row=draft.plan.rows.find(item=>item.option.provider==='University'),req=model.requirements.find(item=>item.id===row.requirementId);
 state=Sheet.recordProgress(draft.state,model,req,row.option,'in-progress');
 return {state,taking:row};
}
const primaries=page=>page.locator('main .ds-btn-primary:visible');
const noOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
let browser,passed=0;const errors=[];
async function open(state,viewport){
 const context=await browser.newContext({viewport,timezoneId:'America/New_York'});await mountOfflineSite(context,{origin:ORIGIN});
 if(state)await context.addInitScript(([key,value])=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem(key,value);sessionStorage.setItem('seeded','1');}},[KEY,JSON.stringify(state)]);
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/503|Failed to load resource/.test(message.text()))errors.push(message.text());});
 await page.goto(ORIGIN+'/week.html');return {context,page};
}
async function test(name,fn){await fn();passed++;console.log('PASS '+name);}

(async()=>{try{
 assert(model&&route,'Use the registered WGU route.');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 await test('without a plan, This week offers one action: build the plan',async()=>{
  const {context,page}=await open(null,{width:390,height:844});
  await page.locator('#week-noplan').waitFor();
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).first().textContent(),'Build my plan');
  assert.equal(await page.locator('#degree-app-shell .dp-shell-bottom [data-shell-nav]').count(),3);
  assert.equal(await page.locator('#degree-app-shell .dp-shell-bottom [data-shell-nav="week"]').getAttribute('aria-current'),'page');
  await context.close();
 });
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const label=viewport.width>500?'desktop':'phone';
  await test(label+': set a pace, see targets, re-plan, and keep the plan untouched',async()=>{
   const {state,taking}=seed(),{context,page}=await open(state,viewport);
   await page.locator('#week-setup').waitFor();
   assert.equal(await primaries(page).count(),1);
   assert.equal(await page.locator('input[name="format"][value="self-paced"]').isChecked(),true,'Competency units default to self-paced');
   await page.locator('#week-setup button[type=submit]').click();
   assert.match(await page.locator('#week-setup-error').textContent(),/1 and 80/);
   await page.locator('#week-hours').fill('10');await page.locator('#week-goal').fill('2027-06-01');
   await page.locator('#week-setup button[type=submit]').click();
   await page.locator('#week-view').waitFor();
   const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
   assert.equal(saved.pace.hoursPerWeek,10);assert.equal(saved.pace.format,'self-paced');assert.equal(saved.pace.goalDate,'2027-06-01');
   assert.deepEqual({...saved,pace:undefined},{...state,pace:undefined},'Only the pace settings change');
   assert.match(await page.locator('#week-state').textContent(),/Behind pace/);
   assert.match(await page.locator('#week-courses').textContent(),new RegExp(taking.option.title.slice(0,20).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
   assert.equal(await primaries(page).count(),1);assert.match(await primaries(page).first().textContent(),/^Continue: /);
   assert(await noOverflow(page),'No horizontal overflow');
   await page.screenshot({path:path.join(OUTPUT,label+'-week.png'),fullPage:true});await page.screenshot({path:path.join(OUTPUT,label+'-week-viewport.png')});
   await page.locator('#week-replan-open').click();
   assert.equal(await primaries(page).count(),1,'The re-plan panel replaces the main action');
   await page.locator('#week-replan .week-option',{hasText:'Keep 10 hours a week'}).locator('input').check();
   await page.locator('#week-replan button[type=submit]').click();
   const after=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
   assert.equal(after.pace.hoursPerWeek,10);assert.notEqual(after.pace.goalDate,'2027-06-01','Moving the goal keeps the hours');
   assert.doesNotMatch(await page.locator('#week-state').textContent(),/Behind pace/);
   await page.screenshot({path:path.join(OUTPUT,label+'-replanned.png'),fullPage:true});
   await page.locator('#week-edit').click();await page.locator('#week-setup').waitFor();
   assert.equal(await page.locator('#week-hours').inputValue(),'10');
   await context.close();
  });
 }
 await test('My courses, Course help and Community stay reachable from the More menu',async()=>{
  const {context,page}=await open(seed().state,{width:390,height:844});
  await page.locator('#week-setup').waitFor();
  await page.locator('#degree-app-shell .dp-shell-more-toggle').click();
  for(const name of ['My courses','Course help','Community'])assert(await page.locator('#dp-shell-more-menu').getByRole('link',{name}).isVisible(),name);
  await context.close();
 });
 assert.deepEqual(errors,[]);
 console.log(passed+' This week browser checks passed.');
}catch(error){console.error(error);process.exitCode=1;}finally{await browser?.close();}})();
