/* Assignment stepper in real Chromium against shipped assets (offline harness) with a stateful synthetic
 * /api/learning. No account, AI, payment or network writes. Checks one primary action per step, never-locked
 * steps, collapsed details and phone layout. It verifies interface behavior, not AI quality. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const ORIGIN='http://127.0.0.1:8134',OUTPUT=path.join(__dirname,'outputs/assignment/browser');
fs.mkdirSync(OUTPUT,{recursive:true});
const COURSE='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',PAPER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',SET='cccccccc-cccc-4ccc-8ccc-cccccccccccc',RUN='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const prompt='Analyze one decision by a company you know. Use two course concepts such as SWOT. Write 1,000-1,250 words in APA style with at least 2 scholarly sources.';
const rubric='Analysis (40%): applies two concepts accurately.\nEvidence (30%): cites scholarly sources.\nWriting (30%): clear, APA formatted.';
const crypto=require('node:crypto');
const basis=(p,r)=>crypto.createHash('sha256').update(JSON.stringify([p,r])).digest('hex');
function brief(kind,p=prompt,r=rubric){return{action:'understand',summary:'Write a case analysis of one company decision using two course concepts.',content:'',nextStep:'',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[],coach:{version:1,step:'understand',promptVersion:'understand-v1-2026-12-02',task:kind==='study'?'Solve each problem and show your work.':'Write a case analysis of one company decision using two course concepts.',wants:['Pick one specific company decision','Apply two course concepts accurately','Support claims with scholarly sources'],requirements:[{label:'Length',value:'1,000-1,250 words'},{label:'Style',value:'APA'},{label:'Sources',value:'At least 2 scholarly sources'}],rubric:[{criterion:'Analysis (40%)',lookFor:'Both concepts applied accurately to the decision.'},{criterion:'Evidence (30%)',lookFor:'Claims cite scholarly sources.'}],questions:['Which decision do you know well enough to analyze?'],unclear:['Does the word cap include references?'],basisDigest:basis(p,r)}};}
function outlineResult(notes){return{action:'outline',summary:'Outline from your notes',content:'',nextStep:'Write the SWOT section first.',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[],coach:{version:1,step:'outline',promptVersion:'outline-v1-2026-12-02',mode:'outline',sections:[{heading:'Intro: your claim',points:['Netflix decision to stop DVD rentals'],gap:'What is your main claim about this decision?'},{heading:'SWOT strengths',points:['streaming brand was the strength'],gap:''},{heading:'Threats and rivals',points:['threat was cheaper rivals'],gap:''}],rubricMissing:['Evidence (30%)'],nextStep:'Write the SWOT section first.',droppedPoints:0,notesDigest:crypto.createHash('sha256').update(notes).digest('hex')}};}
const NOTES='Netflix decision to stop DVD rentals. SWOT: streaming brand was the strength, threat was cheaper rivals.';
function account({signedIn=true,projects}){
 const state={projects:new Map(projects.map(item=>[item.id,{revision:1,courseId:COURSE,rubric,prompt,studentNotes:'',sources:[],artifact:null,status:'draft',...item}])),history:new Map(),runs:[],failNext:false};
 return{state,async handle(route){
  const request=route.request(),url=new URL(request.url()),p=url.pathname.replace('/api/learning','');
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(p==='/status')return json({enabled:true,authenticated:signedIn,signedIn,user:signedIn?{id:'synthetic'}:null,storageReady:true});
  if(!signedIn)return json({error:'Sign in to open your private course workspace.',code:'sign_in_required'},401);
  if(p==='/courses/'+COURSE)return json({item:{id:COURSE,title:'BUS 210 · Strategy',provider:'Synthetic College',syllabus:'',revision:1}});
  let m=p.match(/^\/projects\/([^/]+)$/);if(m){const item=state.projects.get(m[1]);if(!item)return json({error:'Not found.',code:'project_not_found'},404);
   if(request.method()==='PATCH'){const body=JSON.parse(request.postData());assert.deepEqual(Object.keys(body).sort(),['revision','studentNotes']);assert.equal(body.revision,item.revision);state.patches=(state.patches||0)+1;const next={...item,studentNotes:body.studentNotes,revision:item.revision+1};state.projects.set(item.id,next);return json({item:next});}
   return json({item});}
  m=p.match(/^\/projects\/([^/]+)\/history$/);if(m)return json({items:(state.history.get(m[1])||[]).map(({artifact,...rest})=>rest)});
  m=p.match(/^\/projects\/([^/]+)\/history\/([^/]+)$/);if(m){const run=(state.history.get(m[1])||[]).find(item=>item.id===m[2]);return json({item:run});}
  m=p.match(/^\/projects\/([^/]+)\/run$/);if(m){
   const body=JSON.parse(request.postData()),item=state.projects.get(m[1]);state.runs.push(body);
   assert.equal(body.revision,item.revision);assert.match(body.requestId,/^[a-f0-9-]{36}$/);
   await new Promise(resolve=>setTimeout(resolve,300));
   if(state.failNext){state.failNext=false;return json({error:'The coach returned a result that needs another attempt. Your saved work is intact.',code:'invalid_ai_response'},502);}
   const artifact=body.action==='outline'?outlineResult(item.studentNotes):brief(item.kind,item.prompt,item.rubric);const next={...item,artifact,revision:item.revision+2,status:'ready'};state.projects.set(item.id,next);
   state.history.set(item.id,[{id:body.requestId,action:body.action,status:'completed',artifact},...(state.history.get(item.id)||[])]);return json({item:next});
  }
  return json({error:'Not found.',code:'not_found'},404);
 }};
}
const primaries=page=>page.locator('main [data-primary]:visible');
const noOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
let browser,passed=0;const errors=[];
async function open(viewport,acct,query){
 const context=await browser.newContext({viewport,timezoneId:'America/New_York'});await mountOfflineSite(context,{origin:ORIGIN});
 await context.route('**/api/learning/**',route=>acct.handle(route));
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/503|502|401|Failed to load resource/.test(message.text()))errors.push(message.text());});
 await page.goto(ORIGIN+'/assignment.html'+query);return{context,page};
}
async function test(name,fn){await fn();passed++;console.log('PASS '+name);}

(async()=>{try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 await test('desktop: step 1 explains the assignment, then suggests the outline with one primary action each time',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis'}]}),{context,page}=await open({width:1280,height:900},acct,'?id='+PAPER);
  await page.locator('#assignment-view').waitFor();
  assert.equal(await page.locator('#assignment-title').textContent(),'Case analysis');assert.equal(await page.locator('#assignment-course').textContent(),'BUS 210 · Strategy');
  assert.deepEqual(await page.locator('#assignment-steps .assignment-step-label').allTextContents(),['Understand','Outline','Write','Check']);
  assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'understand');
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Explain my assignment');
  assert.equal(await page.locator('[data-shell-nav="week"][aria-current="page"]:visible').count(),1,'The stepper lives under This week');
  await page.screenshot({path:path.join(OUTPUT,'understand-empty-1280.png'),fullPage:true});
  await primaries(page).click();await page.locator('.assignment-working').waitFor();
  await page.locator('.assignment-task').waitFor();assert.equal(acct.state.runs.length,1);assert.equal(acct.state.runs[0].action,'understand');
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Start my outline');
  assert.equal(await page.locator('.assignment-reqs li').count(),3);assert.equal(await page.locator('#assignment-panel details[open]').count(),0,'Details start collapsed');
  assert.match(await page.locator('#assignment-panel details summary').first().textContent(),/Rubric checklist \(2\)/);
  assert.equal(await page.locator('#assignment-steps li.is-done').count(),1);
  await page.screenshot({path:path.join(OUTPUT,'understand-brief-1280.png'),fullPage:true});
  await primaries(page).click();assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'outline');
  assert.match(page.url(),/step=outline/);assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Build my outline');
  await page.locator('[data-step="write"]').click();assert.equal(await primaries(page).getAttribute('href'),'learn.html?course='+COURSE+'&project='+PAPER,'Write opens the course workspace until it ships');
  await page.locator('[data-step="check"]').click();assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'check','Steps are never locked');
  await page.locator('[data-step="understand"]').click();await page.locator('.assignment-task').waitFor();
  assert(await noOverflow(page));await context.close();
 });
 await test('phone: a saved brief loads from history, the paper draft stays the project result, and nothing overflows',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis with a long title that wraps on a phone screen',artifact:{action:'draft',summary:'Earlier draft',content:'Text',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[]}}]});
  acct.state.history.set(PAPER,[{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:390,height:844},acct,'?id='+PAPER);
  await page.locator('#assignment-view').waitFor();
  assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'outline','A finished brief suggests the next step');
  assert(await noOverflow(page));await page.screenshot({path:path.join(OUTPUT,'outline-placeholder-390.png'),fullPage:true});
  await page.locator('[data-step="understand"]').click();await page.locator('.assignment-task').waitFor();
  assert.equal(await primaries(page).count(),1);assert.equal(await page.locator('[role="note"]').count(),0,'Unchanged prompt shows no refresh note');
  assert(await noOverflow(page),'No horizontal scroll at 390px');
  assert(await page.evaluate(()=>[...document.querySelectorAll('.assignment-step-label')].every(el=>el.scrollWidth<=el.clientWidth+1)),'Step labels fit their buttons');
  await page.setViewportSize({width:360,height:740});assert(await noOverflow(page));assert(await page.evaluate(()=>[...document.querySelectorAll('.assignment-step-label')].every(el=>el.scrollWidth<=el.clientWidth+1)),'Step labels fit at 360px');await page.setViewportSize({width:390,height:844});
  const box=await primaries(page).boundingBox();assert(box.height>=44,'Tap target at least 44px');
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(OUTPUT,'understand-brief-390.png'),fullPage:true});
  await page.locator('#assignment-panel details summary').first().click();await page.screenshot({path:path.join(OUTPUT,'understand-rubric-open-390.png'),fullPage:true});
  await context.close();
 });
 await test('outline: notes are required and saved, the outline keeps gaps as questions, and editing notes offers an update',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis'}]});
  acct.state.history.set(PAPER,[{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:1280,height:900},acct,'?id='+PAPER+'&step=outline');
  await page.locator('#assignment-notes').waitFor();assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Build my outline');
  await page.screenshot({path:path.join(OUTPUT,'outline-notes-1280.png'),fullPage:true});
  await page.locator('#assignment-notes').fill('too short');await primaries(page).click();
  await page.locator('#assignment-error').waitFor({state:'visible'});assert.match(await page.locator('#assignment-error').textContent(),/at least 20 characters/);assert.equal(acct.state.runs.length,0,'No coach call without enough notes');
  await page.locator('#assignment-notes').fill(NOTES);
  await page.locator('[data-step="understand"]').click();await page.locator('[data-step="outline"]').click();
  assert.equal(await page.locator('#assignment-notes').inputValue(),NOTES,'Unsaved notes survive switching steps');
  await primaries(page).click();await page.locator('.assignment-outline').waitFor();
  assert.equal(acct.state.patches,1,'Notes are saved before the outline runs');assert.equal(acct.state.runs.at(-1).action,'outline');assert.equal(acct.state.runs.at(-1).revision,2);
  assert.equal(await page.locator('.assignment-outline > li').count(),3);assert.equal(await page.locator('.assignment-gap').count(),1);
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Start writing');
  assert.equal(await page.locator('#assignment-panel details[open]').count(),0,'Notes and rubric gaps start collapsed');assert.equal(await page.locator('[role="note"]').count(),0);
  assert.equal(await page.locator('#assignment-steps li.is-done').count(),2);
  await page.screenshot({path:path.join(OUTPUT,'outline-result-1280.png'),fullPage:true});
  await page.locator('[data-notes] summary').click();await page.locator('#assignment-notes').fill(NOTES+' Porter five forces for rivals.');
  await page.locator('[data-notes] [data-action="outline"]').click();await page.locator('.assignment-outline').waitFor();
  assert.equal(acct.state.patches,2);assert.equal(acct.state.runs.length,2);assert.equal(await primaries(page).count(),1);
  await primaries(page).click();assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'write');
  assert(await noOverflow(page));await context.close();
 });
 await test('phone: a saved outline loads from history, flags changed notes and fits 390px',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis',studentNotes:NOTES+' Added later.'}]});
  acct.state.history.set(PAPER,[{id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',action:'outline',status:'completed',artifact:outlineResult(NOTES)},{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:390,height:844},acct,'?id='+PAPER);
  await page.locator('#assignment-view').waitFor();
  assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'write','With an outline done, the next step is Write');
  await page.locator('[data-step="outline"]').click();await page.locator('.assignment-outline').waitFor();
  assert.equal(await page.locator('[role="note"]').count(),1,'Changed notes offer an outline update');assert.equal(await primaries(page).count(),1);
  assert(await noOverflow(page));const box=await primaries(page).boundingBox();assert(box.height>=44);
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(OUTPUT,'outline-result-390.png'),fullPage:true});
  await page.setViewportSize({width:360,height:740});assert(await noOverflow(page));await context.close();
 });
 await test('problem sets use the shorter flow',async()=>{
  const acct=account({projects:[{id:SET,kind:'study',title:'Unit 4 problem set'}]}),{context,page}=await open({width:390,height:844},acct,'?id='+SET);
  await page.locator('#assignment-view').waitFor();
  assert.deepEqual(await page.locator('#assignment-steps .assignment-step-label').allTextContents(),['Understand','Work it','Check answers']);
  await primaries(page).click();await page.locator('.assignment-task').waitFor();
  assert.equal(await primaries(page).textContent(),'Start the first problem');assert(await noOverflow(page));
  await page.screenshot({path:path.join(OUTPUT,'problems-brief-390.png'),fullPage:true});await context.close();
 });
 await test('a changed prompt offers a refresh, and a failed run keeps the step usable',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis',prompt:prompt+' Include a recommendation.'}]});
  acct.state.history.set(PAPER,[{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:1280,height:900},acct,'?id='+PAPER+'&step=understand');
  await page.locator('[role="note"]').waitFor();acct.state.failNext=true;
  await page.locator('[role="note"] [data-action="understand"]').click();await page.locator('#assignment-error').waitFor({state:'visible'});
  assert.match(await page.locator('#assignment-error').textContent(),/saved work is intact/);
  assert.equal(await page.locator('.assignment-task').count(),1,'The earlier brief stays visible');assert.equal(await primaries(page).count(),1);
  await page.locator('[role="note"] [data-action="understand"]').click();await page.waitForFunction(()=>!document.querySelector('[role="note"]'));
  assert.equal(acct.state.runs.length,2);await context.close();
 });
 await test('signed out and unknown assignments get one clear way forward',async()=>{
  let {context,page}=await open({width:390,height:844},account({signedIn:false,projects:[]}),'?id='+PAPER);
  await page.locator('#assignment-gate').waitFor();assert.equal(await primaries(page).textContent(),'Sign in');
  assert.match(await primaries(page).getAttribute('href'),/^account\.html\?returnTo=%2Fassignment\.html%3Fid%3D/);await context.close();
  ({context,page}=await open({width:390,height:844},account({projects:[]}),''));
  await page.locator('#assignment-gate').waitFor();assert.equal(await primaries(page).textContent(),'Open This week');await context.close();
  ({context,page}=await open({width:390,height:844},account({projects:[]}),'?id='+PAPER));
  await page.locator('#assignment-error').waitFor({state:'visible'});assert.match(await page.locator('#assignment-error').textContent(),/isn’t in your account/);await context.close();
 });
 assert.deepEqual(errors,[]);console.log(passed+' assignment stepper browser checks passed');
}catch(error){console.error(error);process.exitCode=1;}finally{await browser?.close();}})();
