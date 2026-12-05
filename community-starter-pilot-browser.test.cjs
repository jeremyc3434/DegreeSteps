/* Real worksheet journeys with synthetic students and in-memory D1 APIs.
 * All static assets come from the checked-out build. No real accounts,
 * receiving-school decisions, provider calls or production writes occur.
 * --fixtures-only validates the API/seed setup without starting a browser. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const Starter=require('./dist/plan-starter.js');
const Audit=require('./dist/audit-curriculum.js');
const Sheet=require('./dist/sheet-state.js');
const Workspace=require('./dist/plan-starter-workspace.js');
const Capacity=require('./dist/transfer-capacity.js');
const Suggestions=require('./dist/starter-course-suggestions.js');

const ROOT=__dirname,ORIGIN='http://127.0.0.1:8133',KEY='degreepath-guide-v3';
const OUTPUT=path.join(ROOT,'outputs/community-pilot/browser');
const SEEDS=JSON.parse(readFileSync(path.join(ROOT,'dist/data/plan-starters.json'),'utf8')).items;
const PARTIAL='seed-cumberlands-business-campus',FULL='seed-uiu-business-campus-120';
const PRIVATE_NOTE='starter-pilot-private-advising-note';
const clone=value=>JSON.parse(JSON.stringify(value));
const state=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
const sourceEntry=value=>value.customCurricula.find(entry=>entry.route.id===value.selectedPathwayId);
function uncodedCatalogSuggestion(){
  const entry=Starter.createEntry(SEEDS.find(seed=>seed.id===FULL).snapshot),requirement=entry.model.requirements.find(row=>row.id==='mkt-208');
  const catalog=JSON.parse(readFileSync(path.join(ROOT,'dist/data/course-catalog.json'),'utf8'));
  const items=Suggestions.suggest({program:entry.model,requirement,catalog}),index=items.findIndex(item=>!item.code&&item.catalogCourseId);
  assert(index>=0,'A real uncoded marketing course must be available to exercise catalog identity.');return{item:items[index],index};
}

class D1 {
  constructor(){
    this.sqlite=new DatabaseSync(':memory:');this.sqlite.exec('PRAGMA foreign_keys=ON');
    const journal=JSON.parse(readFileSync(path.join(ROOT,'drizzle/meta/_journal.json'),'utf8'));
    for(const entry of journal.entries)this.sqlite.exec(readFileSync(path.join(ROOT,'drizzle',entry.tag+'.sql'),'utf8'));
  }
  prepare(query){
    assert.doesNotMatch(query,/\b(?:CREATE|ALTER|DROP)\b/i,'Request handlers cannot execute schema DDL.');
    const prepared=this.sqlite.prepare(query);
    return{bind:(...values)=>({first:async()=>prepared.get(...values)||null,all:async()=>({results:prepared.all(...values)}),run:async()=>({meta:{changes:Number(prepared.run(...values).changes)}})})};
  }
  async batch(statements){this.sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());this.sqlite.exec('COMMIT');return results;}catch(error){this.sqlite.exec('ROLLBACK');throw error;}}
  close(){this.sqlite.close();}
}

async function createFixture(){
  const [{handlePlanStarters},{handlePortal}]=await Promise.all([import('./server/plan-starters.mjs'),import('./server/portal.mjs')]);
  const DB=new D1(),writes=[],users={alice:{id:'pilot-alice',email:'alice@synthetic.invalid',displayName:'Pilot Alice'},bob:{id:'pilot-bob',email:'bob@synthetic.invalid',displayName:'Pilot Bob'}};
  async function call(pathname,{method='GET',body,user='alice',headers={}}={}){
    const request=new Request(ORIGIN+pathname,{method,headers:{...(method==='GET'?{}:{Origin:ORIGIN,'Content-Type':'application/json','X-Community-Request':'1','X-Portal-Request':'1'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const env={DB,PORTAL_USER:user?users[user]:null,PORTAL_AUTH_REQUIRED:true,PORTAL_AUTH_CONFIGURED:true,PLAN_STARTER_SEEDS:SEEDS};
    const response=pathname.startsWith('/api/plan-starters')?await handlePlanStarters(request,env):await handlePortal(request,env);
    return{status:response.status,body:await response.json()};
  }
  async function mount(context,user){
    await mountOfflineSite(context,{origin:ORIGIN});
    await context.route(ORIGIN+'/api/**',async route=>{
      const request=route.request(),url=new URL(request.url()),method=request.method(),headers=request.headers();
      if(url.pathname==='/api/auth/status')return route.fulfill({status:200,json:{configured:true,user:users[user],providers:{email:true,google:true}}});
      if(!url.pathname.startsWith('/api/plan-starters')&&!url.pathname.startsWith('/api/portal/'))return route.fulfill({status:503,json:{error:'No remote services are connected to this synthetic pilot.'}});
      if(!['GET','HEAD'].includes(method))writes.push({user,path:url.pathname,method,body:request.postData()});
      const env={DB,PORTAL_USER:users[user],PORTAL_AUTH_REQUIRED:true,PORTAL_AUTH_CONFIGURED:true,PLAN_STARTER_SEEDS:SEEDS};
      const input=new Request(request.url(),{method,headers,...(!['GET','HEAD'].includes(method)?{body:request.postData()||''}:{})});
      const response=url.pathname.startsWith('/api/plan-starters')?await handlePlanStarters(input,env):await handlePortal(input,env);
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    });
    await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1',configurable:true}));
  }
  return{DB,users,writes,call,mount,close:()=>DB.close()};
}

async function preflight(){
  assert.deepEqual(SEEDS.map(seed=>seed.id).sort(),['seed-uiu-business-campus-120','seed-cumberlands-business-campus','seed-liberty-accounting-aa-online','seed-liberty-apologetics-aa-online','seed-liberty-religion-aa-online','seed-tesu-international-business'].sort(),'The pilot retains both original editorial starters and the four explicit priority outlines.');
  const full=SEEDS.find(seed=>seed.id===FULL),partial=SEEDS.find(seed=>seed.id===PARTIAL);
  assert(full&&partial);assert.equal(Starter.summary(full.snapshot).outlinedCredits,120);assert.equal(Starter.summary(partial.snapshot).outlinedCredits,76);
  assert.equal(Starter.summary(partial.snapshot).unallocatedCredits,44);
  for(const seed of SEEDS){const entry=Starter.createEntry(seed.snapshot);Audit.validateEntry(entry);assert(entry.model.requirements.every(row=>row.options.length===0&&row.starterChoices.length===0));assert.equal(entry.model.completeExecutablePathway,false);}
  const fixture=await createFixture();
  try{
    const publicSnapshot=clone(partial.snapshot);
    const result=await fixture.call('/api/plan-starters',{method:'POST',body:{snapshot:publicSnapshot,consent:true,alias:'Pilot preflight',parent:{id:PARTIAL,revision:1}}});
    assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.item.reviewStatus,'community');
    assert.equal(result.body.item.snapshot.choices.length,0);assert.equal(result.body.item.unallocatedCredits,44);
    assert.equal(result.body.item.parent.kind,'seed');
    const other=await fixture.call('/api/plan-starters/'+result.body.item.id,{method:'PATCH',user:'bob',body:{snapshot:publicSnapshot,expectedRevision:1,consent:true}});
    assert.equal(other.status,403);assert.equal(fixture.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,1);
  }finally{fixture.close();}
  // The card's transfer room is a credit calculation, not mapped coverage or a course-count guess.
  const requirements=Array.from({length:40},(_,i)=>({id:'r'+i,title:'Requirement '+i,credits:3,options:[]}));
  const program={id:'pilot-capacity',creditSystem:'semester',totalCredits:120,externalMaxCredits:90,institutionMinCredits:30,alternativeMaxCredits:90,requirements};
  const rows=Array.from({length:26},(_,i)=>({requirementId:'r'+i,credits:3,status:i<20?'confirmed':'planned',option:{id:'c'+i,provider:'Sophia',code:'PILOT'+i,title:'Synthetic course '+i,credits:3,creditSystem:'semester',creditOrigin:'alternative'}}));
  const capacity=Capacity.evaluate({program,plan:{rows}});assert.equal(capacity.acceptedCredits,60);assert.equal(capacity.plannedCredits,18);assert.equal(capacity.remainingCapacity,12);
  const {item}=uncodedCatalogSuggestion();
  let working=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),full,{seed:true,catalog:{pathways:[]}}).state;
  working=Workspace.chooseCourse(working,sourceEntry(working),'mkt-208',{provider:item.provider,code:'',catalogId:item.catalogCourseId,title:item.title,credits:item.credits,creditSystem:item.creditSystem,sourceUrl:item.sourceUrl,creditOrigin:item.creditOrigin||'alternative',upperLevel:false});
  const chosen=Starter.exportSnapshot(sourceEntry(working)).choices[0];assert.equal(Object.hasOwn(chosen,'code'),false);assert.equal(chosen.catalogId,item.catalogCourseId);
  working=Workspace.changeProgress(working,sourceEntry(working),'mkt-208',{choiceKey:Workspace.courseKey(chosen),status:'finished',accepted:true,originalCredits:4.5,originalCreditSystem:'quarter'});
  const record=working.learning.find(value=>value.title===item.title);assert.equal(record.code,'');assert.equal(record.credits,4.5);assert.equal(record.creditSystem,'quarter');
  assert.equal(Workspace.capacityFor(working,sourceEntry(working)).acceptedCredits,3);
  assert.equal(Starter.exportSnapshot(sourceEntry(working)).choices[0].creditSystem,'semester');
  const accountFixture=await createFixture();
  try{
    const saved=await accountFixture.call('/api/portal/plans',{method:'POST',body:{title:'Synthetic starter account copy',state:working,consent:true}});assert.equal(saved.status,201,JSON.stringify(saved.body));
    const opened=await accountFixture.call('/api/portal/plans/'+saved.body.item.id);assert.equal(opened.status,200);
    const restored=opened.body.item.state,restoredChoice=Starter.exportSnapshot(sourceEntry(restored)).choices[0];
    assert.equal(Object.hasOwn(restoredChoice,'code'),false);assert.equal(restoredChoice.catalogId,item.catalogCourseId);
    assert.equal(Workspace.capacityFor(restored,sourceEntry(restored)).acceptedCredits,3);assert.equal(restored.learning.find(value=>value.title===item.title).creditSystem,'quarter');
  }finally{accountFixture.close();}
  return{seedCount:SEEDS.length,fullOutlined:120,partialOutlined:76,unallocatedCredits:44,transferBudget:'90 - 60 - 18 = 12',uncodedCatalogId:item.catalogCourseId};
}

async function navigate(page,pathname){
  const response=await page.goto(ORIGIN+pathname,{waitUntil:'networkidle'});assert.equal(response?.status(),200,pathname+' returns an actual local page.');
  await page.waitForFunction(()=>document.body.classList.contains('starter-plan-page'));
  await page.locator('#sheet-workspace').waitFor({state:'visible'});await responsive(page);
}
async function responsive(page){assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'The starter workspace must fit the viewport.');assert.equal(await page.locator('h1:visible').count(),1);}
function requirement(page,id){return page.locator('#sheet-grid .starter-requirement[data-requirement="'+id+'"]');}
async function form(page,kind){
  const value=page.locator('form[data-starter-form="'+kind+'"]');await value.waitFor({state:'visible'});
  const bounds=await value.boundingBox(),width=page.viewportSize().width;
  assert(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=width+1,kind+' dialog form must fit the viewport.');return value;
}
async function submit(page,kind){const value=await form(page,kind);await value.locator('[type="submit"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});}
async function addCourse(page,id,{code,title,credits=3}){
  await requirement(page,id).locator('[data-starter-action="course"]:not([data-choice])').click();const value=await form(page,'course');
  await value.locator('[name="provider"]').fill('Sophia');await value.locator('[name="code"]').fill(code);await value.locator('[name="title"]').fill(title);await value.locator('[name="credits"]').fill(String(credits));
  await value.locator('[name="creditOrigin"]').selectOption('alternative');await submit(page,'course');
}
async function progress(page,id,index,status,accepted=false,source={credits:3,units:'semester'}){
  await requirement(page,id).locator('[data-starter-action="progress"]').nth(index).click();const value=await form(page,'progress');
  await value.locator('[name="status"]').selectOption(status);const acceptance=value.locator('[name="accepted"]');
  if(status!=='finished'){assert.equal(accepted,false);assert.equal(await acceptance.isDisabled(),true);assert.equal(await acceptance.isChecked(),false);}
  else{assert.equal(await acceptance.isEnabled(),true);await acceptance.setChecked(accepted);}
  if(accepted){await value.locator('[name="originalCredits"]').fill(String(source.credits));await value.locator('[name="originalCreditSystem"]').selectOption(source.units);}
  const confirmation=value.locator('[name="confirmation"]');if(await confirmation.count())await confirmation.check();await submit(page,'progress');
}
async function budget(page){return page.evaluate(key=>{const state=JSON.parse(localStorage.getItem(key)),entry=DegreeStarterWorkspace.entryFor(state);return DegreeStarterWorkspace.capacityFor(state,entry);},KEY);}
async function saveAccount(page){
  await page.locator('#sheet-titlebar [data-action="save-plan"]').click();const dialog=page.locator('#degree-plan-save-dialog');
  await dialog.locator('#plan-save-form').waitFor({state:'visible'});await dialog.locator('[name="consent"]').check();await dialog.locator('#plan-save-form [type="submit"]').click();
  await dialog.locator('.plan-save-success').waitFor({state:'visible'});await dialog.getByRole('button',{name:'Continue with my plan',exact:true}).click();
}
async function share(page,{alias='Pilot Learner',update=false,expectConsentError=false}={}){
  await page.locator('#sheet-toolbar [data-starter-action="publish"]').click();const value=await form(page,'publish');await value.locator('[name="alias"]').fill(alias);
  if(expectConsentError){await value.locator('[type="submit"]').click();await value.getByRole('alert').filter({hasText:'confirm'}).waitFor();}
  if(update)await value.locator('[name="update"]').check();await value.locator('[name="consent"]').check();await submit(page,'publish');
  return (await state(page)).templateOrigin;
}

async function runDevice(browser,device,viewport,events){
  const fixture=await createFixture(),context=await browser.newContext({viewport,isMobile:device==='phone',hasTouch:device==='phone'});await fixture.mount(context,'alice');
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  let journeys=0;const pass=name=>{journeys++;console.log('PASS '+device+': '+name);};
  try{
    await navigate(page,'/plan.html?starterSeed='+FULL);
    assert.match(await page.locator('#sheet-summary').innerText(),/120 of 120 .*outlined/);
    assert.match(await page.locator('#sheet-summary').innerText(),/0 credits finished/,'A fully outlined degree is not a completed degree.');
    assert.equal(await page.locator('.starter-choice-line').count(),0);assert.equal(await page.locator('#sheet-grid .starter-no-choice').count(),SEEDS.find(seed=>seed.id===FULL).snapshot.requirements.length);
    const fullState=await state(page),fullId=fullState.selectedPathwayId;assert(sourceEntry(fullState).model.requirements.every(row=>row.options.length===0));
    pass('complete official outline opens with no course recommendations');
    await saveAccount(page);assert.equal(fixture.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans').get().n,1);
    await page.reload({waitUntil:'networkidle'});await page.locator('.starter-plan-title').waitFor();assert.equal((await state(page)).selectedPathwayId,fullId);assert.equal(await page.locator('.starter-choice-line').count(),0);
    pass('empty choices save to an account and survive reload without a new private copy');

    await requirement(page,'eng-101').locator('[data-starter-action="suggestions"]').click();
    const suggestions=page.locator('#sheet-dialog-content');await suggestions.getByRole('heading',{name:'Courses to check',exact:true}).waitFor();
    assert.match(await suggestions.innerText(),/transfer into this degree is not verified/i);assert(await suggestions.locator('[data-starter-action="add-suggestion"]').count()>0);
    await suggestions.locator('[data-starter-action="add-suggestion"]').first().click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    assert.equal((await budget(page)).plannedCredits,3);assert.equal((await budget(page)).acceptedCredits,0);
    assert.equal(Starter.exportSnapshot(sourceEntry(await state(page))).choices[0].status,'proposed');assert(sourceEntry(await state(page)).model.requirements.every(row=>row.options.length===0));
    await requirement(page,'eng-101').locator('[data-starter-action="course"][data-choice]').click();
    await (await form(page,'course')).locator('[data-starter-action="remove-course"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    assert.equal(await page.locator('.starter-choice-line').count(),0);pass('catalog suggestions remain proposed subject matches and can be removed');

    const uncoded=uncodedCatalogSuggestion();await requirement(page,'mkt-208').locator('[data-starter-action="suggestions"]').click();
    await suggestions.getByRole('heading',{name:'Courses to check',exact:true}).waitFor();
    await suggestions.locator('[data-starter-action="add-suggestion"][data-suggestion="'+uncoded.index+'"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    let uncodedChoice=Starter.exportSnapshot(sourceEntry(await state(page))).choices[0];assert.equal(Object.hasOwn(uncodedChoice,'code'),false);assert.equal(uncodedChoice.catalogId,uncoded.item.catalogCourseId);
    await requirement(page,'mkt-208').locator('[data-starter-action="course"][data-choice]').click();const uncodedForm=await form(page,'course');
    assert.equal(await uncodedForm.locator('[name="code"]').inputValue(),'');assert.equal(await uncodedForm.locator('[name="catalogId"]').inputValue(),uncoded.item.catalogCourseId);await submit(page,'course');
    await progress(page,'mkt-208',0,'finished',true,{credits:4.5,units:'quarter'});assert.equal((await budget(page)).acceptedCredits,3);
    await page.reload({waitUntil:'networkidle'});await page.locator('.starter-plan-title').waitFor();assert.equal((await budget(page)).acceptedCredits,3);
    const uncodedRecord=(await state(page)).learning.find(record=>record.title===uncoded.item.title);assert.equal(uncodedRecord.code,'');assert.equal(uncodedRecord.credits,4.5);assert.equal(uncodedRecord.creditSystem,'quarter');
    uncodedChoice=Starter.exportSnapshot(sourceEntry(await state(page))).choices[0];assert.equal(Object.hasOwn(uncodedChoice,'code'),false);assert.equal(uncodedChoice.catalogId,uncoded.item.catalogCourseId);assert.equal(uncodedChoice.creditSystem,'semester');
    await progress(page,'mkt-208',0,'not-started');assert.equal((await budget(page)).acceptedCredits,0);
    await requirement(page,'mkt-208').locator('[data-starter-action="course"][data-choice]').click();await (await form(page,'course')).locator('[data-starter-action="remove-course"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    assert.equal(await page.locator('.starter-choice-line').count(),0);pass('uncoded catalog identity and original quarter credits survive edits, acceptance, reload and reversal');

    await navigate(page,'/plan.html?starterSeed='+PARTIAL);
    const bar=page.getByRole('progressbar',{name:'Course credits finished'});assert.equal(await bar.getAttribute('aria-valuenow'),'0');assert.match(await page.locator('#sheet-summary').innerText(),/76 of 120 .*outlined/);assert.equal(await bar.getAttribute('aria-valuemax'),'120');
    assert.match(await page.locator('#sheet-summary').innerText(),/44 .*requirements still to add/);assert.equal(await page.locator('.starter-choice-line').count(),0);
    assert.doesNotMatch(await page.locator('#sheet-summary').innerText(),/guaranteed|100% complete/i);pass('partial outline retains its 44 missing credits without inventing electives');
    await page.screenshot({path:path.join(OUTPUT,device+'-partial-overview.png'),fullPage:false});

    await addCourse(page,'christian-faith',{code:'PILOT-FAITH-A',title:'First synthetic faith course'});
    assert.equal(await requirement(page,'christian-faith').locator('.starter-choice-line').count(),1);assert.match(await requirement(page,'christian-faith').innerText(),/3 .*still need a course/);
    await addCourse(page,'christian-faith',{code:'PILOT-FAITH-B',title:'Second synthetic faith course'});
    assert.equal(await requirement(page,'christian-faith').locator('.starter-choice-line').count(),2);assert.equal(await requirement(page,'christian-faith').locator('[data-starter-action="course"]:not([data-choice])').count(),0);
    assert.equal((await budget(page)).plannedCredits,6);assert.equal((await budget(page)).acceptedCredits,0);pass('two explicit 3-credit courses fill one 6-credit requirement without an academic award');

    await progress(page,'christian-faith',0,'finished');let current=await budget(page);assert.equal(current.acceptedCredits,0);assert.equal(current.reportedCredits,3);assert.equal(await page.getByRole('progressbar',{name:'Course credits finished'}).getAttribute('aria-valuenow'),'3');
    await progress(page,'christian-faith',0,'not-started');assert.equal((await budget(page)).reportedCredits,0);assert.match(await requirement(page,'christian-faith').locator('[data-starter-action="progress"]').first().innerText(),/Planned/);
    await progress(page,'christian-faith',0,'finished',true);current=await budget(page);assert.equal(current.acceptedCredits,3);assert.equal(current.reportedCredits,0);
    assert.equal(current.plannedCredits,3);pass('Finished is reversible and school acceptance remains a separate explicit record');

    await requirement(page,'christian-faith').locator('[data-starter-action="course"][data-choice]').nth(1).click();let value=await form(page,'course');await value.locator('[name="title"]').fill('Edited synthetic faith course');await submit(page,'course');
    assert.match(await requirement(page,'christian-faith').innerText(),/Edited synthetic faith course/);
    await page.reload({waitUntil:'networkidle'});await page.locator('.starter-plan-title').waitFor();assert.equal((await budget(page)).acceptedCredits,3);assert.equal(await requirement(page,'christian-faith').locator('.starter-choice-line').count(),2);
    pass('multi-course edits and acceptance survive real local-state reload');

    await page.locator('[data-starter-action="limits"]').click();value=await form(page,'limits');await value.locator('[name="externalMaxCredits"]').fill('90');await value.locator('[name="institutionMinCredits"]').fill('30');await value.locator('[name="alternativeMaxCredits"]').fill('6');await submit(page,'limits');
    current=await budget(page);assert.equal(current.remainingCapacity,84);assert.equal(current.alternative.remaining,0);assert.equal(current.policyBasis,'student-provided');assert.deepEqual(current.eligibleOpenRequirementIds,[]);
    pass('overall transfer room stays separate from exhausted alternative-credit capacity');

    await page.evaluate(({key,note})=>{const current=JSON.parse(localStorage.getItem(key)),entry=DegreeStarterWorkspace.entryFor(current);localStorage.setItem(key,JSON.stringify(DegreeSheet.setNote(current,entry.model.id,'christian-faith',note)));},{key:KEY,note:PRIVATE_NOTE});
    await page.reload({waitUntil:'networkidle'});await page.locator('.starter-plan-title').waitFor();await saveAccount(page);
    const privateRows=fixture.DB.sqlite.prepare('SELECT state_json FROM portal_plans').all();assert(privateRows.some(row=>row.state_json.includes(PRIVATE_NOTE)),'The private advising note must really exist in account storage.');
    const first=await share(page,{expectConsentError:true});assert.equal(first.revision,1);assert.equal(first.isYou,true);
    const raw=fixture.DB.sqlite.prepare('SELECT snapshot_json FROM community_plan_starters WHERE id=?').get(first.id).snapshot_json,publicCopy=JSON.parse(raw);
    assert(!raw.includes(PRIVATE_NOTE));assert(!raw.includes('starterCourseProgress'));assert(!raw.includes('evaluations'));assert(!raw.includes('pilot-alice'));assert(publicCopy.choices.every(choice=>choice.status==='proposed'));
    assert.equal(publicCopy.policies.externalMaxCredits.status,'proposed');pass('consented public sharing excludes actual private notes, accepted records and learning progress');

    await requirement(page,'christian-faith').locator('[data-starter-action="course"][data-choice]').nth(1).click();value=await form(page,'course');await value.locator('[name="title"]').fill('Second version course title');await submit(page,'course');
    const second=await share(page,{update:true});assert.equal(second.id,first.id);assert.equal(second.revision,2);
    const old=await fixture.call('/api/plan-starters/'+first.id+'?revision=1',{user:null}),latest=await fixture.call('/api/plan-starters/'+first.id,{user:null});
    assert.equal(old.status,200);assert.equal(latest.status,200);assert.equal(old.body.item.snapshot.choices[1].title,'Edited synthetic faith course');assert.equal(latest.body.item.snapshot.choices[1].title,'Second version course title');
    pass('publishing an update preserves an independently reusable first revision');

    const bob=await browser.newContext({viewport,isMobile:device==='phone',hasTouch:device==='phone'});await fixture.mount(bob,'bob');const other=await bob.newPage();other.on('pageerror',error=>errors.push(error.message));
    try{
      await navigate(other,'/plan.html?starter='+encodeURIComponent(first.id)+'&revision=1');const copied=await state(other);assert.equal(copied.learning.length,0);assert.equal((await budget(other)).acceptedCredits,0);assert.equal((await budget(other)).plannedCredits,6);assert.equal(Starter.exportSnapshot(sourceEntry(copied)).choices[1].title,'Edited synthetic faith course');
      assert.equal(copied.templateOrigin.revision,1);assert.equal(copied.templateOrigin.isYou,false);assert.equal(fixture.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,1);
      const denied=await other.evaluate(async({id,snapshot})=>{const response=await fetch('/api/plan-starters/'+id,{method:'PATCH',headers:{'Content-Type':'application/json','X-Community-Request':'1'},body:JSON.stringify({snapshot,expectedRevision:2,consent:true})});return response.status;},{id:first.id,snapshot:latest.body.item.snapshot});assert.equal(denied,403);
      pass('another student copies an exact version with no private records and cannot overwrite its author');
    }finally{await bob.close();}

    await requirement(page,'christian-faith').locator('[data-starter-action="course"][data-choice]').nth(1).click();value=await form(page,'course');await value.locator('[data-starter-action="remove-course"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    assert.equal(await requirement(page,'christian-faith').locator('.starter-choice-line').count(),1);assert.equal((await budget(page)).plannedCredits,0);assert.equal((await budget(page)).acceptedCredits,3);
    assert.equal((await fixture.call('/api/plan-starters/'+first.id,{user:null})).body.item.snapshot.choices.length,2,'Private removal must not silently change the published revision.');
    pass('removing an unstarted choice releases capacity without changing the public template');
    await responsive(page);await page.screenshot({path:path.join(OUTPUT,device+'-working-plan.png'),fullPage:false});await requirement(page,'christian-faith').screenshot({path:path.join(OUTPUT,device+'-grouped-courses.png')});
    assert.deepEqual(errors,[],'The actual worksheet journeys have no browser runtime errors.');
    events.push({device,journeys,privateAccountCopies:fixture.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans').get().n,publicStartingPoints:1,publicRevisions:2,remoteProviderCalls:0,browserErrors:errors});
  }catch(error){await page.screenshot({path:path.join(OUTPUT,device+'-failure.png'),fullPage:false}).catch(()=>{});throw error;}finally{await context.close();fixture.close();}
}

async function main(){
  const fixtures=await preflight();if(process.argv.includes('--fixtures-only')){console.log(JSON.stringify({suite:'community-starter-pilot-fixtures',passed:true,...fixtures}));return;}
  const {chromium}=require('playwright');await fs.mkdir(OUTPUT,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-setuid-sandbox']}),events=[];
  try{await runDevice(browser,'desktop',{width:1366,height:900},events);await runDevice(browser,'phone',{width:390,height:844},events);}
  finally{await browser.close();}
  const summary={suite:'community-starter-pilot-browser',passed:true,journeys:events.reduce((sum,event)=>sum+event.journeys,0),devices:events,fixtures,productionWrites:0,realAccounts:0};
  await fs.writeFile(path.join(OUTPUT,'summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
