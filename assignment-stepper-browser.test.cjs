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
// A minimal .docx (zip with word/document.xml, deflated) built in memory for the import check.
function docx(paragraphs){
 const zlib=require('node:zlib');const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+W+'"><w:body>'+paragraphs.map(text=>'<w:p><w:r><w:t xml:space="preserve">'+text.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</w:t></w:r></w:p>').join('')+'<w:p><w:del><w:r><w:delText>deleted text</w:delText></w:r></w:del></w:p></w:body></w:document>';
 const files=[['[Content_Types].xml',Buffer.from('<Types/>')],['word/document.xml',Buffer.from(xml)]];
 const locals=[],centrals=[];let offset=0;
 for(const [name,data] of files){const packed=zlib.deflateRawSync(data),nameBytes=Buffer.from(name),crc=zlib.crc32?zlib.crc32(data):0;
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(nameBytes.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(nameBytes.length,28);central.writeUInt32LE(offset,42);
  locals.push(local,nameBytes,packed);centrals.push(central,nameBytes);offset+=30+nameBytes.length+packed.length;}
 const directory=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,directory,end]);
}
function checkResult(version){return{action:'check',summary:'2 to fix before you submit',content:'',nextStep:'',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[],coach:{version:1,step:'check',promptVersion:'readiness-v1-2026-12-02',versionId:version.id,contentHash:version.contentHash,
 fix:[{id:'rubric-0',kind:'rubric',severity:'fix',title:'Needs more: Analysis (40%)',detail:'Name your second course concept and apply it to the decision.',quote:'streaming was its strength'},{id:'length',kind:'length',severity:'fix',title:'Add about 990 words',detail:'Your paper has 10 words. The assignment asks for 1,000–1,250 words (references not counted).'}],
 consider:[{id:'issue-0',kind:'evidence',severity:'consider',title:'Which source shows rivals were cheaper?',detail:''}],passed:[{id:'thesis',kind:'structure',severity:'ok',title:'Main point stated',detail:'',quote:'Netflix stopped renting DVDs'}],stats:{words:10,sentences:1,averageWords:10,paragraphs:1}}};}
const NOTES='Netflix decision to stop DVD rentals. SWOT: streaming brand was the strength, threat was cheaper rivals.';
function account({signedIn=true,projects}){
  const state={projects:new Map(projects.map(item=>[item.id,{revision:1,courseId:COURSE,rubric,prompt,studentNotes:'',sources:[],artifact:null,status:'draft',...item}])),history:new Map(),runs:[],failNext:false,versions:new Map(),versionPosts:[],clock:Date.parse('2026-12-02T23:00:00-05:00')};
 return{state,async handle(route){
  const request=route.request(),url=new URL(request.url()),p=url.pathname.replace('/api/learning','');
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(p==='/status')return json({enabled:true,authenticated:signedIn,signedIn,user:signedIn?{id:'synthetic'}:null,storageReady:true});
  if(!signedIn)return json({error:'Sign in to open your private course workspace.',code:'sign_in_required'},401);
  if(p==='/courses/'+COURSE)return json({item:{id:COURSE,title:'BUS 210 · Strategy',provider:'Synthetic College',syllabus:'',revision:1}});
  let v=p.match(/^\/projects\/([^/]+)\/versions(?:\/([^/]+))?$/);
  if(v){const list=state.versions.get(v[1])||[];
   if(v[2]){const item=list.find(entry=>entry.id===v[2]);return item?json({item}):json({error:'Saved version not found.',code:'version_not_found'},404);}
   if(request.method()==='POST'){const body=JSON.parse(request.postData());state.versionPosts.push(body);if(state.failVersion){state.failVersion=false;return json({error:'Your course workspace is temporarily unavailable. Try again shortly.',code:'storage_unavailable'},503);}
    const hash=crypto.createHash('sha256').update(body.content).digest('hex');if(list[0]?.contentHash===hash){const {content,...meta}=list[0];return json({item:meta,unchanged:true});}
    const item={id:crypto.randomUUID(),projectId:v[1],content:body.content,wordCount:body.content.trim().split(/\s+/).length,contentHash:hash,origin:body.origin||'typed',createdAt:state.clock+=60000};state.versions.set(v[1],[item,...list]);const {content,...meta}=item;return json({item:meta},201);}
   return json({items:list.map(({content,...meta})=>meta)});}
  let sch=p.match(/^\/projects\/([^/]+)\/schedule$/);if(sch){const item=state.projects.get(sch[1]),body=JSON.parse(request.postData());assert.equal(request.method(),'PATCH');assert.equal(body.revision,item.revision);state.schedules=(state.schedules||[]);state.schedules.push(body);const next={...item,dueAt:body.dueAt,revision:item.revision+1};state.projects.set(item.id,next);return json({item:next});}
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
   if(body.action==='hint'||body.action==='answer_check'){state.unstuck=(state.unstuck||[]);state.unstuck.push(body.unstuck);const u=body.unstuck,problemText=u.problem||'A train travels 240 miles in 4 hours. What is its speed?',prior=(state.history.get(item.id)||[]).filter(h=>h.action==='hint'&&h.artifact.coach.problemText===problemText&&h.artifact.coach.mode==='hint').length;
    const coach=body.action==='answer_check'?{mode:'check',verdict:'incorrect',where:'You multiplied instead of dividing.',nextStep:'Divide the distance by the time.'}:u.mode==='hint'?{mode:'hint',level:prior+1,hint:'Hint '+(prior+1)+': which formula links distance and time?'}:u.mode==='example'?{mode:'example',exampleProblem:'A car goes 150 miles in 3 hours. Speed?',steps:['Speed = distance / time.','150 / 3 = 50.'],answer:'50 mph'}:{mode:'solution',steps:['Speed = distance / time.','240 / 4 = 60.'],answer:'60 mph'};
    const artifact={action:body.action,summary:'',content:'',nextStep:'',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[],coach:{version:1,step:'unstuck',graded:u.graded,problemHash:crypto.createHash('sha256').update(problemText).digest('hex'),problemText,...coach}};
    const next={...item,artifact,revision:item.revision+2,status:'ready',lastRunId:body.requestId};state.projects.set(item.id,next);state.history.set(item.id,[{id:body.requestId,action:body.action,status:'completed',artifact},...(state.history.get(item.id)||[])]);return json({item:next});}
   const artifact=body.action==='check'?checkResult(state.versions.get(item.id)[0]):body.action==='outline'?outlineResult(item.studentNotes):brief(item.kind,item.prompt,item.rubric);const next={...item,artifact,revision:item.revision+2,status:'ready'};state.projects.set(item.id,next);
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
  await page.locator('[data-step="check"]').click();assert.equal(await primaries(page).textContent(),'Go to my draft','Check needs a saved draft first');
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
 await test('write: one editor with word count, saves become versions, typing and imports are kept, and Check saves first',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis',studentNotes:NOTES}]});
  acct.state.history.set(PAPER,[{id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',action:'outline',status:'completed',artifact:outlineResult(NOTES)},{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:1280,height:900},acct,'?id='+PAPER);
  await page.locator('#assignment-draft').waitFor();
  assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'write','After the outline, Write is suggested');
  assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Check my draft');
  assert.equal(await page.locator('#assignment-panel details[open]').count(),0,'Outline, import and versions start collapsed');
  assert.match(await page.locator('#assignment-word-count').textContent(),/^0 words · goal 1,000-1,250 words$/);
  await page.locator('#assignment-draft').fill('Netflix stopped renting DVDs because streaming was its strength.');
  assert.match(await page.locator('#assignment-word-count').textContent(),/^9 words/);assert.equal(await page.locator('#assignment-save-state').textContent(),'Not saved yet');
  await page.locator('[data-save-version]').click();await page.waitForFunction(()=>/^Saved /.test(document.querySelector('#assignment-save-state').textContent));
  assert.equal(acct.state.versionPosts.length,1);assert.equal(acct.state.versionPosts[0].origin,'typed');
  assert.equal(await page.locator('#assignment-steps li.is-done').count(),3,'A saved version marks Write done');
  assert.match(await page.locator('#assignment-versions summary').textContent(),/Saved versions \(1\)/);
  await page.locator('[data-save-version]').click();await page.locator('#assignment-save-state',{hasText:'No changes since your last save'}).waitFor();assert.equal(acct.state.versionPosts.length,1,'Unchanged text is not saved twice');
  await page.screenshot({path:path.join(OUTPUT,'write-1280.png'),fullPage:true});
  await page.locator('#assignment-draft').fill('Netflix stopped renting DVDs because streaming was its strength. Rivals were cheaper.');acct.state.failVersion=true;
  await page.locator('[data-save-version]').click();await page.locator('#assignment-save-state',{hasText:'Not saved.'}).waitFor();
  assert.match(await page.locator('#assignment-draft').inputValue(),/Rivals were cheaper/,'A failed save keeps the text');
  await page.locator('#assignment-panel details summary',{hasText:'Import from Word'}).click();
  await page.locator('#assignment-import').setInputFiles({name:'case-analysis.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx(['Netflix & the DVD decision','Streaming was the strength. Rivals were cheaper.'])});
  await page.locator('#assignment-save-state',{hasText:'Imported case-analysis.docx'}).waitFor();
  assert.equal(await page.locator('#assignment-draft').inputValue(),'Netflix & the DVD decision\n\nStreaming was the strength. Rivals were cheaper.','Paragraphs import; tracked deletions do not');
  assert.equal(acct.state.versionPosts.length,3,'The typed text was saved before the import replaced it');
  await primaries(page).click();await page.waitForFunction(()=>document.querySelector('#assignment-steps [aria-current="step"]')?.dataset.step==='check');
  assert.equal(acct.state.versionPosts.at(-1).origin,'uploaded','Check my draft saves the imported text as an uploaded version first');
  await page.locator('[data-step="write"]').click();await page.locator('#assignment-draft').waitFor();
  assert.match(await page.locator('#assignment-draft').inputValue(),/^Netflix & the DVD decision/);
  await page.locator('#assignment-versions summary').click();assert.equal(await page.locator('[data-open-version]').count(),2,'The latest version has no Open link');
  await page.locator('[data-open-version]').last().click();await page.locator('#assignment-save-state',{hasText:'Opened version 1'}).waitFor();
  assert.equal(await page.locator('#assignment-draft').inputValue(),'Netflix stopped renting DVDs because streaming was its strength.');
  assert.equal(await page.locator('#assignment-versions[open]').count(),1,'The versions list stays open');
  assert(await noOverflow(page));await context.close();
 });
 await test('write on a phone: a saved draft loads, paste is recorded, and nothing overflows at 390 or 360px',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'discussion',title:'Week 3 discussion'}]});
  acct.state.versions.set(PAPER,[{id:'ffffffff-ffff-4fff-8fff-ffffffffffff',projectId:PAPER,content:'My first saved paragraph.',wordCount:4,contentHash:crypto.createHash('sha256').update('My first saved paragraph.').digest('hex'),origin:'typed',createdAt:Date.parse('2026-12-02T22:10:00-05:00')}]);
  const {context,page}=await open({width:390,height:844},acct,'?id='+PAPER+'&step=write');
  await page.locator('#assignment-draft').waitFor();assert.equal(await page.locator('#assignment-draft').inputValue(),'My first saved paragraph.');
  assert.match(await page.locator('#assignment-save-state').textContent(),/^Saved Dec 2, 10:10/);
  await page.evaluate(()=>{const area=document.querySelector('#assignment-draft'),data=new DataTransfer();data.setData('text/plain',' A pasted sentence that is long enough to count as a paste.');area.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true}));area.value+=data.getData('text/plain');area.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-save-version]').click();await page.waitForFunction(()=>/^Saved /.test(document.querySelector('#assignment-save-state').textContent));
  assert.equal(acct.state.versionPosts[0].origin,'pasted');
  assert.equal(await primaries(page).count(),1);const box=await primaries(page).boundingBox();assert(box.height>=44);assert(await noOverflow(page));
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(OUTPUT,'write-390.png'),fullPage:true});
  await page.setViewportSize({width:360,height:740});assert(await noOverflow(page));await context.close();
 });
 await test('check: runs on the latest saved version, leads with one issue, and Fix the first issue selects it in the draft',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis',studentNotes:NOTES}]});
  const text='Netflix stopped renting DVDs because streaming was its strength.';
  acct.state.versions.set(PAPER,[{id:'ffffffff-ffff-4fff-8fff-ffffffffffff',projectId:PAPER,content:text,wordCount:9,contentHash:crypto.createHash('sha256').update(text).digest('hex'),origin:'typed',createdAt:Date.parse('2026-12-02T22:10:00-05:00')}]);
  acct.state.history.set(PAPER,[{id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',action:'outline',status:'completed',artifact:outlineResult(NOTES)},{id:RUN,action:'understand',status:'completed',artifact:brief('writing')}]);
  const {context,page}=await open({width:1280,height:900},acct,'?id='+PAPER+'&step=check');
  await page.locator('#assignment-view').waitFor();assert.equal(await primaries(page).textContent(),'Check my draft');
  await primaries(page).click();await page.locator('.assignment-working').waitFor();
  await page.locator('#assignment-panel h2',{hasText:'2 to fix before you submit'}).waitFor();
  assert.equal(acct.state.runs.at(-1).action,'check');assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Fix the first issue');
  assert.equal(await page.locator('#assignment-panel details[open]').count(),0,'Everything after the first issue is collapsed');
  assert.equal(await page.locator('[role="note"]').count(),0);assert.equal(await page.locator('#assignment-steps li.is-done').count(),3,'Check is not done while issues remain');
  assert.equal(await page.locator('#assignment-panel',{hasText:/detector|AI-writing|likelihood/i}).count(),0,'No AI-writing estimate');
  await page.screenshot({path:path.join(OUTPUT,'check-1280.png'),fullPage:true});
  await primaries(page).click();await page.locator('#assignment-draft').waitFor();
  await page.waitForFunction(()=>{const a=document.querySelector('#assignment-draft');return a&&a.value.slice(a.selectionStart,a.selectionEnd)==='streaming was its strength';});
  assert.equal(await page.locator('#assignment-steps [aria-current="step"]').getAttribute('data-step'),'write');
  await page.locator('#assignment-draft').fill(text+' Rivals were cheaper.');await page.locator('[data-step="check"]').click();
  await page.locator('[role="note"]').waitFor();assert.match(await page.locator('[role="note"]').textContent(),/changed since this check/);
  assert.equal(acct.state.versionPosts.length,1,'Leaving Write saved the change');
  assert(await noOverflow(page));await context.close();
 });
 await test('check on a phone: one primary, collapsed groups, no overflow',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis'}]});
  const text='Netflix stopped renting DVDs because streaming was its strength.',version={id:'ffffffff-ffff-4fff-8fff-ffffffffffff',projectId:PAPER,content:text,wordCount:9,contentHash:crypto.createHash('sha256').update(text).digest('hex'),origin:'typed',createdAt:Date.parse('2026-12-02T22:10:00-05:00')};
  acct.state.versions.set(PAPER,[version]);acct.state.history.set(PAPER,[{id:RUN,action:'check',status:'completed',artifact:checkResult(version)}]);
  const {context,page}=await open({width:390,height:844},acct,'?id='+PAPER+'&step=check');
  await page.locator('#assignment-panel h2',{hasText:'2 to fix'}).waitFor();assert.equal(await primaries(page).count(),1);
  const box=await primaries(page).boundingBox();assert(box.height>=44);assert(await noOverflow(page));
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(OUTPUT,'check-390.png'),fullPage:true});
  await page.locator('#assignment-panel details summary',{hasText:'Worth a look'}).click();await page.screenshot({path:path.join(OUTPUT,'check-open-390.png'),fullPage:true});
  await page.setViewportSize({width:360,height:740});assert(await noOverflow(page));await context.close();
 });
 await test('get unstuck: graded problems get a hint ladder and answer checks, never a solution, and results show in Check answers',async()=>{
  const acct=account({projects:[{id:SET,kind:'study',title:'Unit 4 problem set'}]}),{context,page}=await open({width:1280,height:900},acct,'?id='+SET+'&step=work');
  await page.locator('#unstuck-problem').waitFor();assert.equal(await primaries(page).count(),1);assert.equal(await primaries(page).textContent(),'Get a hint');
  assert.equal(await page.locator('input[name="unstuck-graded"][value="graded"]').isChecked(),true,'Graded is the default');
  await page.screenshot({path:path.join(OUTPUT,'unstuck-empty-1280.png'),fullPage:true});
  await primaries(page).click();await page.locator('#assignment-error').waitFor({state:'visible'});assert.equal(acct.state.runs.length,0,'No run without a problem');
  const problem='A train travels 240 miles in 4 hours. What is its speed?';
  await page.locator('#unstuck-problem').fill(problem);await primaries(page).click();await page.locator('.assignment-help').first().waitFor();
  assert.deepEqual(acct.state.unstuck[0],{problem,graded:true,mode:'hint'});assert.match(await page.locator('.assignment-help').first().textContent(),/Hint 1 of 3/);
  assert.equal(await primaries(page).textContent(),'Check my answer');assert.equal(await page.locator('text=Show full solution').count(),0,'Graded work never offers a solution');
  await page.locator('[data-unstuck="hint"]').click();await page.locator('.assignment-help',{hasText:'Hint 2 of 3'}).waitFor();
  assert.equal(await page.locator('text=Show full solution').count(),0);
  await page.locator('[data-unstuck="example"]').click();await page.locator('.assignment-help',{hasText:'Similar example'}).waitFor();
  await primaries(page).click();await page.locator('#assignment-error',{hasText:'Add your answer'}).waitFor();
  await page.locator('#unstuck-answer').fill('960 mph because 240 x 4');await primaries(page).click();await page.locator('.assignment-help',{hasText:'Not yet'}).waitFor();
  assert.equal(acct.state.unstuck.at(-1).answer,'960 mph because 240 x 4');assert.equal(await primaries(page).count(),1);
  await page.screenshot({path:path.join(OUTPUT,'unstuck-graded-1280.png'),fullPage:true});
  await page.locator('[data-step="answers"]').click();await page.locator('#assignment-panel h2',{hasText:'0 of 1 correct'}).waitFor();
  assert.equal(await primaries(page).textContent(),'Work the next problem');await primaries(page).click();await page.locator('#unstuck-problem').waitFor();
  assert.equal(await page.locator('#assignment-steps li.is-done').count(),2);assert(await noOverflow(page));await context.close();
 });
 await test('get unstuck on a phone: practice opens a full solution after 2 hints, photos are read on the first hint, and it fits 390px',async()=>{
  const acct=account({projects:[{id:SET,kind:'study',title:'Unit 4 problem set'}]}),{context,page}=await open({width:390,height:844},acct,'?id='+SET+'&step=work');
  await page.locator('#unstuck-problem').waitFor();await page.locator('input[name="unstuck-graded"][value="practice"]').check();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC','base64');
  await page.locator('#unstuck-photo').setInputFiles({name:'problem.png',mimeType:'image/png',buffer:png});await page.locator('.assignment-photo').waitFor();
  await primaries(page).click();await page.locator('.assignment-help',{hasText:'Hint 1 of 3'}).waitFor();
  assert.equal(acct.state.unstuck[0].image.mediaType,'image/jpeg');assert.equal(acct.state.unstuck[0].problem,'');assert.equal(acct.state.unstuck[0].graded,false);
  assert.match(await page.locator('.assignment-problem').textContent(),/240 miles/,'The transcribed problem replaces the photo');
  await page.locator('[data-unstuck="hint"]').click();await page.locator('.assignment-help',{hasText:'Hint 2 of 3'}).waitFor();
  assert.equal(acct.state.unstuck[1].image,undefined,'Later hints send the text, not the photo');
  await page.locator('summary',{hasText:'Show full solution'}).click();await page.locator('[data-unstuck="solution"]').click();await page.locator('.assignment-help',{hasText:'Full solution'}).waitFor();
  assert.equal(await primaries(page).count(),1);const box=await primaries(page).boundingBox();assert(box.height>=44);assert(await noOverflow(page));
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(OUTPUT,'unstuck-practice-390.png'),fullPage:true});
  await page.setViewportSize({width:360,height:740});assert(await noOverflow(page));await context.close();
 });
 await test('due date: add, change and remove it from the assignment header without leaving the step',async()=>{
  const acct=account({projects:[{id:PAPER,kind:'writing',title:'Case analysis'}]}),{context,page}=await open({width:390,height:844},acct,'?id='+PAPER);
  await page.locator('#assignment-view').waitFor();await page.locator('#assignment-due [data-due-edit]').waitFor();
  assert.equal(await page.locator('#assignment-due').textContent(),'Add a due date');
  await page.locator('#assignment-due [data-due-edit]').click();await page.locator('#assignment-due-date').fill('2027-01-15');
  assert.equal(await primaries(page).count(),1,'Saving a date is not a second primary action');
  await page.locator('#assignment-due button[type=submit]').click();await page.locator('#assignment-due .assignment-due-date').waitFor();
  assert.equal(await page.locator('#assignment-due .assignment-due-date').textContent(),'Due Fri, Jan 15');
  assert.equal(acct.state.schedules[0].dueAt,new Date('2027-01-15T23:59:59-05:00').getTime(),'Stored as the student’s local end of day');
  assert(await noOverflow(page));await page.screenshot({path:path.join(OUTPUT,'due-date-390.png')});
  await page.locator('#assignment-due [data-due-edit]').click();assert.equal(await page.locator('#assignment-due-date').inputValue(),'2027-01-15');
  await page.locator('#assignment-due [data-due-clear]').click();await page.locator('#assignment-due [data-due-edit]',{hasText:'Add a due date'}).waitFor();
  assert.equal(acct.state.schedules[1].dueAt,null);assert.equal(acct.state.projects.get(PAPER).revision,3);
  await primaries(page).click();await page.locator('.assignment-working').waitFor();await page.locator('.assignment-task').waitFor();
  assert.equal(acct.state.runs[0].revision,3,'Later steps use the new revision');
  await context.close();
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
