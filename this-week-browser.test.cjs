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
 await test('signed in: assignments due in the next 7 days lead the week, and the calendar file holds them',async()=>{
  const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'],course='44444444-4444-4444-8444-444444444444';
  const etDate=offset=>{const now=new Date(Date.now()+offset*86400000),parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
  const endOfDay=date=>{const guess=Date.parse(date+'T23:59:59-05:00');return Number.isFinite(guess)?guess:0;};
  const items=[{id:ids[0],courseId:course,kind:'writing',title:'Case analysis',dueAt:endOfDay(etDate(2))},{id:ids[1],courseId:course,kind:'study',title:'Unit 4 problem set',dueAt:endOfDay(etDate(0))},{id:ids[2],courseId:course,kind:'discussion',title:'Week 6 post',dueAt:endOfDay(etDate(12))}];
  const {state}=seed();state.pace={hoursPerWeek:10,termStart:null,termWeeks:null,goalDate:'2027-06-01',format:'self-paced',updatedAt:1};
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/New_York',acceptDownloads:true});await mountOfflineSite(context,{origin:ORIGIN});
  await context.route('**/api/learning/**',route=>{const p=new URL(route.request().url()).pathname.replace('/api/learning','');const body=p==='/status'?{enabled:true,authenticated:true,signedIn:true,user:{id:'synthetic'},storageReady:true}:p==='/courses'?{items:[{id:course,title:'BUS 210 · Strategy'}]}:p==='/projects'?{items}:null;return route.fulfill({status:body?200:404,contentType:'application/json',body:JSON.stringify(body||{error:'Not found.'})});});
  await context.addInitScript(([key,value])=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem(key,value);sessionStorage.setItem('seeded','1');}},[KEY,JSON.stringify(state)]);
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.goto(ORIGIN+'/week.html');
  await page.locator('#week-due:not([hidden])').waitFor();
  assert.deepEqual(await page.locator('#week-due .week-course-title').allTextContents(),['Unit 4 problem set','Case analysis'],'Soonest first, only the next 7 days');
  assert.equal(await page.locator('#week-due .week-due-day').first().textContent(),'Today');
  assert.equal(await page.locator('#week-due a').first().getAttribute('href'),'assignment.html?id='+ids[1]);
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).first().textContent(),'Continue: Unit 4 problem set');
  assert.equal(await primaries(page).first().getAttribute('href'),'assignment.html?id='+ids[1]);
  assert(await noOverflow(page));await page.screenshot({path:path.join(OUTPUT,'phone-due.png'),fullPage:true});
  await page.locator('#week-calendar summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#week-ics').click()]);
  assert.equal(download.suggestedFilename(),'degreesteps-calendar.ics');
  const ics=fs.readFileSync(await download.path(),'utf8').replace(/\r\n /g,'');
  assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,4,'3 due dates plus the weekly study reminder');
  assert.match(ics,new RegExp('DTSTART;VALUE=DATE:'+etDate(12).replace(/-/g,'')));assert.match(ics,/SUMMARY:Due: Week 6 post/);assert.match(ics,/RRULE:FREQ=WEEKLY;UNTIL=20270601/);
  assert.match(ics,/SUMMARY:Study target: 10 hours this week/);
  await page.screenshot({path:path.join(OUTPUT,'phone-calendar.png'),fullPage:true});
  await page.setViewportSize({width:1280,height:900});await page.screenshot({path:path.join(OUTPUT,'desktop-due.png'),fullPage:true});
  await context.close();
 });
 await test('signed out, This week has no due list and still offers the calendar reminder',async()=>{
  const {state}=seed();state.pace={hoursPerWeek:10,termStart:null,termWeeks:null,goalDate:null,format:'self-paced',updatedAt:1};
  const {context,page}=await open(state,{width:390,height:844});await page.locator('#week-view').waitFor();
  assert.equal(await page.locator('#week-due').isHidden(),true);assert.match(await primaries(page).first().textContent(),/^Continue: /);
  assert.match(await page.locator('#week-calendar-detail').textContent(),/weekly study reminder/);
  await context.close();
 });
 await test('Save plan on This week opens signup with a safe return to the weekly plan',async()=>{
  const {context,page}=await open(seed().state,{width:390,height:844});
  await page.locator('#week-setup').waitFor();
  await page.route('**/api/portal/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/auth/status',route=>route.fulfill({json:{configured:true,providers:['email','google']}}));
  const before=await page.evaluate(key=>localStorage.getItem(key),KEY);
  await page.locator('#degree-app-shell .dp-shell-save-account').click();
  await page.locator('#degree-plan-save-dialog [data-plan-save-signup]').click();
  await page.waitForURL(url=>url.pathname==='/account.html'&&url.searchParams.get('mode')==='signup'&&url.searchParams.get('returnTo')==='/week.html');
  await page.locator('#account-auth-form').waitFor();
  assert.equal(await page.evaluate(()=>window.DegreeAccountReturn.read(sessionStorage,location.origin)),'/week.html');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),before);
  await context.close();
 });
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
