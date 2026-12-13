/* Actual priority-starter journeys with local assets and synthetic in-memory accounts.
 * No remote traffic, university awards, real OAuth, or production writes occur.
 * This is browser/product QA; separate server suites test authorization and D1. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright'),{mountOfflineSite}=require('./test-support/offline-site.cjs');
const Starter=require('./dist/plan-starter.js'),Audit=require('./dist/audit-curriculum.js');
const SEEDS=require('./dist/data/plan-starters.json').items,publication=require('./dist/data/publication-index.json'),registry=require('./dist/data/curriculum-registry.json');
const ORIGIN='http://127.0.0.1:8133',KEY='degreepath-guide-v3',TESU='seed-tesu-international-business',LIBERTY='seed-liberty-accounting-aa-online';
const OUT=process.env.DEGREESTEPS_PRIORITY_STARTER_ARTIFACTS||'/tmp/degreesteps-priority-starter-browser';
const clone=value=>JSON.parse(JSON.stringify(value)),results=[],pageErrors=[],unexpectedWrites=[],privateRequests=[],contexts=[];
const reviewed=publication.plans.filter(plan=>plan.publicationReady===true),readySchools=[...new Set(reviewed.map(plan=>registry.models.find(model=>model.id===plan.modelId)?.school))].sort();
const expectedSchools=[...new Set([...readySchools,...SEEDS.map(seed=>seed.snapshot.schoolName)])].sort();
const stored=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY),entry=value=>value.customCurricula.find(item=>item.model.id===value.selectedPathwayId);
const csv='Provider,Course code,Course title,Credits,Credit units,Status,Completion date,Grade\nSynthetic Former RA College,ENG101,English Composition,4.5,quarter,completed,1999-05-14,B\nSynthetic Former RA College,BUS201,Business Foundations,3,semester,completed,2024-06-01,A\n';
let browser,active;

function fixture(){return{plans:new Map(),publications:new Map(),accountWrites:[],publicWrites:[],user:{id:'priority-synthetic-student',displayName:'QA Student',alias:'QA Student'}};}
async function mount(context,memory){
 await mountOfflineSite(context,{origin:ORIGIN});
 await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1',configurable:true}));
 await context.route(ORIGIN+'/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method(),body=method==='GET'?null:request.postDataJSON();
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(/Synthetic Former RA College|Original transcript private note/.test(request.url()+' '+(request.postData()||''))&&!/^\/api\/portal\/plans(?:\/priority-account-plan)?$/.test(url.pathname))privateRequests.push({path:url.pathname,method});
  if(url.pathname==='/api/auth/status')return json({configured:true,user:memory.user,providers:['email','google'],recovery:false});
  if(url.pathname==='/api/auth/session'||url.pathname==='/api/community/session')return json({user:memory.user,authConfigured:true});
  if(url.pathname==='/api/portal/session')return json({user:memory.user,authConfigured:true,limits:{maxPlans:10,maxStateBytes:524288}});
  if(url.pathname==='/api/coach/status')return json({enabled:false});
  if(url.pathname==='/api/owner/session')return json({authorized:false},403);
  if(url.pathname==='/api/portal/migration')return json({error:'No synthetic historical account plans.'},404);
  if(url.pathname==='/api/portal/plans'&&method==='GET')return json({items:[...memory.plans.values()].map(({state,...metadata})=>metadata)});
  if(/^\/api\/portal\/plans(?:\/priority-account-plan)?$/.test(url.pathname)&&['POST','PUT'].includes(method)){
   assert.equal(body.state?.version,3);assert.equal(Audit.validatePrivateWork(body.state),true);if(method==='POST')assert.equal(body.consent,true);
   const previous=memory.plans.get('priority-account-plan'),item={id:'priority-account-plan',title:body.title,school:body.state.profile.school,degree:body.state.profile.degree,revision:(previous?.revision||0)+1,createdAt:'2026-12-05T12:00:00Z',updatedAt:'2026-12-05T12:00:00Z',state:clone(body.state)};
   memory.plans.set(item.id,item);memory.accountWrites.push({method,path:url.pathname});return json({item},method==='POST'?201:200);
  }
  if(url.pathname==='/api/portal/plans/priority-account-plan'&&method==='GET')return json({item:memory.plans.get('priority-account-plan')});
  if(url.pathname==='/api/plan-starters'&&method==='GET')return json({items:[...memory.publications.values()].map(({snapshot,...metadata})=>metadata),cursor:null});
  if(url.pathname==='/api/plan-starters'&&method==='POST'){
   assert.equal(body.consent,true);assert.deepEqual(body.parent,{id:LIBERTY,revision:1});
   const snapshot=Starter.normalize(body.snapshot,{publicSubmission:true}),id='priority-community-'+(memory.publications.size+1);
   assert.equal(snapshot.totalCredits,60);assert(snapshot.details.includes('Liberty has confirmed your UNIV 104 waiver'));
   const item={id,revision:1,...Starter.summary(snapshot),snapshot,reviewStatus:'community',author:{alias:body.alias,isYou:true},parent:{kind:'seed',...body.parent}};
   memory.publications.set(id,item);memory.publicWrites.push({method,path:url.pathname,parent:clone(body.parent)});return json({item},201);
  }
  if(url.pathname.startsWith('/api/plan-starters/')&&method==='GET'){const item=memory.publications.get(url.pathname.split('/').pop());return item?json({item}):json({error:'Synthetic public starter not found.'},404);}
  if(!['GET','HEAD'].includes(method))unexpectedWrites.push({path:url.pathname,method});
  return json({error:'No remote service is connected to this synthetic test.'},503);
 });
}
async function makePage(width,memory){const context=await browser.newContext({viewport:{width,height:width<700?844:1000},reducedMotion:'reduce'});contexts.push(context);await mount(context,memory);const page=await context.newPage();active=page;page.setDefaultTimeout(30000);page.on('pageerror',error=>pageErrors.push({url:page.url(),message:error.message}));return{context,page};}
async function fits(page,label){const sizes=await page.evaluate(()=>({width:innerWidth,page:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert(sizes.page<=sizes.width+1&&sizes.body<=sizes.width+1,label+' fits the viewport: '+JSON.stringify(sizes));}
async function go(page,relative,{starter=false}={}){const response=await page.goto(ORIGIN+'/'+relative,{waitUntil:'networkidle'});assert.equal(response.status(),200,relative+' loads the actual built page');if(starter){await page.locator('.starter-plan-title h1').waitFor();assert.equal(await page.locator('#sheet-error').isVisible(),false);}await fits(page,relative);}
async function shot(page,name){await fs.mkdir(OUT,{recursive:true});await page.screenshot({path:path.join(OUT,name+'.png'),animations:'disabled'});}
function requirement(page,id){return page.locator('.starter-requirement[data-requirement="'+id+'"]');}
async function form(page,kind){const value=page.locator('form[data-starter-form="'+kind+'"]');await value.waitFor({state:'visible'});return value;}
async function submit(page,kind){await(await form(page,kind)).locator('[type="submit"]').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});}
async function editRequirement(page,id,title){await requirement(page,id).locator('[data-starter-action="requirement"]').click();await(await form(page,'requirement')).locator('[name="title"]').fill(title);await submit(page,'requirement');}
async function report(){await fs.mkdir(OUT,{recursive:true});await fs.writeFile(path.join(OUT,'report.json'),JSON.stringify({syntheticOnly:true,humanParticipants:0,realOAuth:false,realAccountWrites:0,productionWrites:0,sourceRevision:publication.registryRevision,reviewedModelCount:reviewed.length,seedCount:SEEDS.length,results,pageErrors,unexpectedWrites,privateRequests},null,2)+'\n');}
async function test(name,run){const start=Date.now();try{await run();results.push({name,status:'passed',durationMs:Date.now()-start});console.log('PASS '+name);}catch(error){results.push({name,status:'failed',durationMs:Date.now()-start,error:String(error.stack||error)});if(active&&!active.isClosed()){await shot(active,name.replace(/[^a-z0-9]+/gi,'-')+'-failure').catch(()=>{});await fs.writeFile(path.join(OUT,name.replace(/[^a-z0-9]+/gi,'-')+'-failure.txt'),await active.locator('body').innerText().catch(()=>''));}throw error;}finally{await report();}}

(async()=>{try{
 assert.deepEqual(SEEDS.map(seed=>seed.id).sort(),require('./test-support/editorial-starter-inventory.cjs').currentStarterIds());assert.equal(SEEDS.find(seed=>seed.id===TESU).snapshot.requirements.filter(row=>row.transferRequired).reduce((sum,row)=>sum+row.credits,0),12);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of[390,1440]){
  const frozen=require('./test-support/editorial-starter-inventory.cjs').releasedStarterHashes;
  for(const seed of SEEDS.filter(seed=>!Object.hasOwn(frozen,seed.id))){
   await test('new outline opens from finder and remains editable '+seed.id+' '+width,async()=>{
    const fresh=await makePage(width,fixture()),campusPage=fresh.page;
    try{
     await go(campusPage,'programs.html');await campusPage.locator('#program-school').selectOption(seed.schoolName);
     const card=campusPage.locator('[data-plan-starter="'+seed.id+'"]');await card.waitFor();
     assert.match(await card.innerText(),/DegreeSteps starter/);assert.match(await card.innerText(),/All degree credits outlined/);
     await card.getByRole('link',{name:'Customize this plan',exact:true}).click();await campusPage.locator('.starter-plan-title h1').waitFor();await fits(campusPage,'New degree starter');
     const before=await stored(campusPage),model=entry(before).model,snapshot=Starter.exportSnapshot(entry(before));
     assert.equal(model.totalCredits,seed.totalCredits);assert.equal(snapshot.requirements.reduce((n,row)=>n+row.credits,0),seed.totalCredits);assert.deepEqual(snapshot.choices,[]);
     assert.equal(model.auditProvenance.independentlyVerified,false);assert.equal(model.completeExecutablePathway,false);
     const capacity=await campusPage.evaluate(key=>{const state=JSON.parse(localStorage.getItem(key));return DegreeStarterWorkspace.capacityFor(state,DegreeStarterWorkspace.entryFor(state));},KEY);
     assert.equal(capacity.acceptedCredits,0);assert.equal(capacity.plannedCredits,0);
     // A reviewed requirements outline can exist before numeric policy evidence.
     // Compare against the source seed so dropping a known limit still fails.
     const {externalMaxCredits,institutionMinCredits}=seed.snapshot.policies;
     assert.equal(snapshot.policies.externalMaxCredits?.value,externalMaxCredits?.value);
     assert.equal(snapshot.policies.institutionMinCredits?.value,institutionMinCredits?.value);
     if(!externalMaxCredits||!institutionMinCredits){
      assert.equal(capacity.transferLimit,null);
      assert.equal(capacity.remainingCapacity,null);
      assert.equal(capacity.verifiedPolicy,false);
      assert.equal(await campusPage.locator('#sheet-summary .starter-capacity-room dd').innerText(),'Not set');
     }else{
      assert.equal(capacity.remainingCapacity,Math.min(externalMaxCredits.value,snapshot.totalCredits-institutionMinCredits.value));
     }
     if(seed.schoolId==='tiffin'){assert.equal(capacity.constraints.fourYear.status,'known');assert.equal(capacity.constraints.fourYear.minimum,48);assert.equal(capacity.constraints.fourYear.includesReceiving,true);}
     const choice=snapshot.requirements.find(row=>!row.code);assert(choice,'An open published category stays editable');
     await requirement(campusPage,choice.id).locator('details summary').click();assert.equal(await requirement(campusPage,choice.id).getByRole('link',{name:'Open university requirements'}).getAttribute('href'),choice.sourceUrl);
     await editRequirement(campusPage,choice.id,'My planning note');await go(campusPage,'plan.html',{starter:true});
     const after=await stored(campusPage);assert.equal(after.selectedPathwayId,before.selectedPathwayId);assert.equal(entry(after).model.requirements.find(row=>row.id===choice.id).title,'My planning note');assert.deepEqual(Starter.exportSnapshot(entry(after)).choices,[]);
     await shot(campusPage,'new-campus-'+seed.schoolId+'-'+width);
    }finally{await fresh.context.close();contexts.splice(contexts.indexOf(fresh.context),1);active=null;}
   });
  }
  const memory=fixture(),{context,page}=await makePage(width,memory);let tesuId,defaultId,waivedId,originalRecords;
  await test('reviewed plans lead while starter-only schools remain filterable '+width,async()=>{
   await go(page,'programs.html');await page.locator('#program-results [data-program]').first().waitFor();await page.locator('[data-plan-starter="'+TESU+'"]').waitFor();
   assert(await page.locator('#program-results').evaluate(node=>Boolean(node.compareDocumentPosition(document.getElementById('program-starters'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   await page.locator('#program-coverage > summary').click();
   assert.match(await page.locator('#program-coverage').innerText(),new RegExp(reviewed.length+' complete, reviewed degree plans at '+readySchools.length+' schools'));
   assert.deepEqual((await page.locator('#program-school option').evaluateAll(options=>options.map(option=>option.value).filter(Boolean))).sort(),expectedSchools);
   await page.locator('#program-school').selectOption('Upper Iowa University');await page.locator('[data-plan-starter="seed-uiu-business-campus-120"]').waitFor();
   assert.equal(await page.locator('#program-results [data-program]').count(),0);await fits(page,'Starter-only school filter');await shot(page,'finder-starter-school-'+width);
  });
  await test('TESU transfer-only blocks stay actionable and uploaded old credits return to the same plan '+width,async()=>{
   await go(page,'plan.html?starterSeed='+TESU+'&revision=1',{starter:true});const start=await stored(page);tesuId=start.selectedPathwayId;
   assert.equal(entry(start).model.totalCredits,120);assert.equal(entry(start).model.requirements.length,24);assert.match(await page.locator('#sheet-summary').innerText(),/120 of 120 credits outlined/);
   const transferRows=entry(start).model.requirements.filter(row=>row.transferRequired);assert.equal(transferRows.length,2);assert.equal(transferRows.reduce((sum,row)=>sum+row.credits,0),12);
   const id=transferRows.find(row=>row.credits===3).id;await requirement(page,id).locator('[data-starter-action="course"]').click();let value=await form(page,'course');
   assert.match(await value.innerText(),/Transfer credit required/);assert.equal(await value.locator('#starter-providers option[value="University"]').count(),0);
   await value.locator('[name="provider"]').fill('University');await value.locator('[name="code"]').fill('QA301');await value.locator('[name="title"]').fill('Synthetic international business choice');await value.locator('[type="submit"]').click();
   await value.getByRole('alert').filter({hasText:/transfer credit from another/}).waitFor();assert.equal(Starter.exportSnapshot(entry(await stored(page))).choices.length,0);
   await value.locator('[name="provider"]').fill('ASU Universal Learner');await value.locator('[name="creditOrigin"]').selectOption('institutional');await submit(page,'course');
   const chosen=await stored(page),snapshot=Starter.exportSnapshot(entry(chosen));assert.equal(snapshot.choices.length,1);assert.equal(snapshot.choices[0].status,'proposed');assert.equal(snapshot.choices[0].provider,'ASU Universal Learner');
   await page.locator('#sheet-toolbar [data-starter-action="upload-courses"]').click();await page.waitForURL('**/import-courses.html?from=plan');assert.equal((await stored(page)).selectedPathwayId,tesuId);
   await page.locator('#import-files').setInputFiles({name:'synthetic-original-course-records.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await page.locator('#import-review').waitFor();await page.waitForFunction(()=>document.querySelector('#import-review-count')?.textContent.startsWith('2 courses'));
   assert.deepEqual((await stored(page)).learning,chosen.learning,'Reading a file is not a record import.');await fits(page,'Original course review');await page.locator('#import-apply').click();await page.locator('#import-success').waitFor();
   originalRecords=clone((await stored(page)).learning);assert.equal(originalRecords.length,2);assert(originalRecords.some(record=>record.credits===4.5&&record.creditSystem==='quarter'&&record.completedOn==='1999-05-14'&&record.grade==='B'));
   assert(originalRecords.some(record=>record.credits===3&&record.creditSystem==='semester'));assert(originalRecords.every(record=>(record.evaluations||[]).length===0));
   assert.equal(await page.locator('#import-next').getAttribute('href'),'plan.html');await page.locator('#import-next').click();await page.waitForURL('**/plan.html');await page.locator('.starter-plan-title').waitFor();
   const returned=await stored(page);assert.equal(returned.selectedPathwayId,tesuId);assert.deepEqual(returned.learning,originalRecords);assert.deepEqual(Starter.exportSnapshot(entry(returned)).choices,snapshot.choices);
   const budget=await page.evaluate(key=>{const state=JSON.parse(localStorage.getItem(key));return DegreeStarterWorkspace.capacityFor(state,DegreeStarterWorkspace.entryFor(state));},KEY);assert.equal(budget.acceptedCredits,0);assert.equal(budget.plannedCredits,3);await fits(page,'Returned starter');await shot(page,'tesu-transfer-and-upload-'+width);
  });
  await test('explicit account save and account reopen retain the starter, choices and original units '+width,async()=>{
   const before=await stored(page);await page.locator('#sheet-titlebar [data-action="save-plan"]').first().click();const dialog=page.locator('#degree-plan-save-dialog');await dialog.locator('#plan-save-form').waitFor();assert.equal(memory.plans.size,0);
   await dialog.locator('[name="consent"]').check();await dialog.locator('#plan-save-form [type="submit"]').click();await dialog.locator('.plan-save-success').waitFor();assert.equal(memory.plans.size,1);
   const saved=clone(memory.plans.get('priority-account-plan').state);assert.equal(saved.selectedPathwayId,tesuId);assert.deepEqual(saved.learning,originalRecords);assert.deepEqual(Starter.exportSnapshot(entry(saved)).choices,Starter.exportSnapshot(entry(before)).choices);
   await dialog.getByRole('link',{name:'My saved plans',exact:true}).click();
   await page.waitForURL('**/account.html#saved-plans');await page.locator('.account-saved[open]').waitFor();
   await page.locator('.account-saved [data-open-plan="priority-account-plan"]').click();const confirmation=page.locator('[data-confirm-open="priority-account-plan"]');if(await confirmation.isVisible().catch(()=>false))await confirmation.click();
   await page.waitForURL(/\/(?:plan|portal)\.html/);if(new URL(page.url()).pathname==='/portal.html')await page.waitForURL('**/plan.html');await page.locator('.starter-plan-title').waitFor();
   const reopened=await stored(page);assert.equal(reopened.selectedPathwayId,tesuId);assert.deepEqual(reopened.learning,saved.learning);assert.deepEqual(Starter.exportSnapshot(entry(reopened)).choices,Starter.exportSnapshot(entry(saved)).choices);await fits(page,'Restored account starter');
  });
  await test('Liberty default and conditional outlines keep separate edited copies and preserve all original credits '+width,async()=>{
   await go(page,'plan.html?starterSeed='+LIBERTY+'&revision=1',{starter:true});let value=await stored(page);defaultId=value.selectedPathwayId;assert.equal(entry(value).model.totalCredits,63);assert(entry(value).model.requirements.some(row=>row.code==='UNIV 104'));
   const first=entry(value).model.requirements[0].id;await editRequirement(page,first,'My default outline note');
   await go(page,'plan.html?starterSeed='+LIBERTY+'&starterVariant=univ104-waived&revision=1',{starter:true});value=await stored(page);waivedId=value.selectedPathwayId;assert.notEqual(waivedId,defaultId);assert.equal(entry(value).model.totalCredits,60);assert(!entry(value).model.requirements.some(row=>row.code==='UNIV 104'));
   assert.match(await page.locator('.starter-plan-title').innerText(),/Conditional outline: Liberty confirmed my UNIV104 waiver/);assert.match(await page.locator('.starter-plan-title').innerText(),/DegreeSteps has not verified this waiver/);
   await editRequirement(page,first,'My conditional outline note');await go(page,'plan.html?starterSeed='+LIBERTY+'&revision=1',{starter:true});value=await stored(page);assert.equal(value.selectedPathwayId,defaultId);assert.equal(entry(value).model.requirements[0].title,'My default outline note');
   await go(page,'plan.html?starterSeed='+LIBERTY+'&starterVariant=univ104-waived&revision=1',{starter:true});value=await stored(page);assert.equal(value.selectedPathwayId,waivedId);assert.equal(entry(value).model.requirements[0].title,'My conditional outline note');assert.deepEqual(value.learning,originalRecords);assert(value.customCurricula.some(item=>item.model.id===tesuId));assert.equal(entry(value).model.auditProvenance.independentlyVerified,false);await shot(page,'liberty-conditional-outline-'+width);
  });
  await test('sharing a conditional outline preserves source conditions in the existing community disclosure '+width,async()=>{
   await page.locator('#sheet-toolbar [data-starter-action="publish"]').click();const value=await form(page,'publish');await value.locator('[name="alias"]').fill('Synthetic Learner');await value.locator('[name="consent"]').check();await submit(page,'publish');
   assert.equal(memory.publications.size,1);const shared=[...memory.publications.values()][0];assert.deepEqual(shared.parent,{kind:'seed',id:LIBERTY,revision:1});assert(shared.snapshot.details.includes('Liberty has confirmed your UNIV 104 waiver'));
   const reader=await makePage(width,memory);active=reader.page;await go(reader.page,'plan.html?starter='+shared.id+'&revision=1',{starter:true});const fresh=await stored(reader.page);assert.equal(fresh.templateOrigin.seed,false);assert.equal(entry(fresh).model.totalCredits,60);assert.equal(entry(fresh).model.auditProvenance.independentlyVerified,false);
   const disclosure=reader.page.locator('#sheet-context details');assert.equal(await disclosure.locator('summary').isVisible(),true);assert.equal(await reader.page.locator('#sheet-context').isVisible(),true);await disclosure.locator('summary').click();
   assert.match(await disclosure.innerText(),/use only after Liberty has confirmed your UNIV 104 waiver/);assert.match(await disclosure.innerText(),/No waiver is inferred from projected transfer credits/);await fits(reader.page,'Community conditional assumptions');await shot(reader.page,'community-waiver-source-details-'+width);await reader.context.close();contexts.splice(contexts.indexOf(reader.context),1);active=page;
  });
  await test('stale and failed-save upload clicks stay on the plan without replacing saved work '+width,async()=>{
   const beforeURL=page.url();await page.evaluate(key=>{const state=JSON.parse(localStorage.getItem(key));state.sheet.notes={...state.sheet.notes,'priority-newer-tab':'Newer work stays safe'};localStorage.setItem(key,JSON.stringify(state));},KEY);
   await page.locator('#sheet-toolbar [data-starter-action="upload-courses"]').click();assert.equal(page.url(),beforeURL);await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).sheet.notes['priority-newer-tab']==='Newer work stays safe',KEY);assert.equal(new URL(page.url()).pathname,'/plan.html');
   const failed=await makePage(width,memory);active=failed.page;await failed.context.addInitScript(key=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(name,value){if(name===key)throw new DOMException('Synthetic storage quota','QuotaExceededError');return original.call(this,name,value);};},KEY);
   await go(failed.page,'plan.html?starterSeed='+LIBERTY+'&revision=1',{starter:true});const failedURL=failed.page.url();await failed.page.locator('#sheet-toolbar [data-starter-action="upload-courses"]').click();
   const alert=failed.page.locator('#starter-upload-error');await alert.waitFor({state:'visible'});assert.match(await alert.innerText(),/could not be saved/);assert.equal(failed.page.url(),failedURL);assert.equal(await stored(failed.page),null);await shot(failed.page,'starter-upload-save-block-'+width);await failed.context.close();contexts.splice(contexts.indexOf(failed.context),1);active=page;
  });
  await context.close();contexts.splice(contexts.indexOf(context),1);active=null;
 }
 assert.deepEqual(pageErrors,[],'No uncaught application errors.');assert.deepEqual(unexpectedWrites,[],'Only deliberate synthetic account saves and public shares are allowed.');assert.deepEqual(privateRequests,[],'Original course records never enter public or unrelated API requests.');console.log(JSON.stringify({passed:results.length,failed:0,report:path.join(OUT,'report.json'),realAccountWrites:0,productionWrites:0}));
}finally{for(const context of contexts)await context.close();await browser?.close();await report();}})().catch(error=>{console.error(error);process.exitCode=1;});
