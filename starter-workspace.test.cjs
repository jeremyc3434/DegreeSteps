const test=require('node:test');
const assert=require('node:assert/strict');
const Starter=require('./dist/plan-starter.js');
const Workspace=require('./dist/plan-starter-workspace.js');
const Audit=require('./dist/audit-curriculum.js');
const Sheet=require('./dist/sheet-state.js');

function fixture(){
  const snapshot={kind:'degree-plan-starter',version:1,schoolId:'example',schoolName:'Example University',programName:'Business BS',catalogYear:'2026-2027',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:12,sourceUrl:'https://example.edu/catalog/business',requirements:[{id:'humanities',title:'Humanities',credits:6,section:'General education'},{id:'business',code:'BUS 300',title:'Business core',credits:3,section:'Major requirements'}],policies:{externalMaxCredits:{value:9,status:'published',sourceUrl:'https://example.edu/transfer'},institutionMinCredits:{value:3,status:'published',sourceUrl:'https://example.edu/graduation'},alternativeMaxCredits:{value:6,status:'published',sourceUrl:'https://example.edu/transfer'}},choices:[]};
  const state=Sheet.initialize(null,null,{pathways:[]});state.learning=[{id:'previous-record',provider:'College',code:'ENG 101',title:'Previous English',credits:3,creditSystem:'semester',status:'earned',evaluations:[]}];
  const prepared=Workspace.prepareItem(state,{id:'example-starter',revision:1,author:{alias:'DegreeSteps Research'},snapshot},{seed:true,catalog:{pathways:[]}});
  return {...prepared,snapshot};
}
const entry=state=>Workspace.entryFor(state);
const choice=(code,title='Art history')=>({provider:'Sophia',code,title,credits:3,creditSystem:'semester',sourceUrl:'https://www.sophia.org/online-courses/'+code,creditOrigin:'alternative',upperLevel:false});
const add=(state,code,title)=>Workspace.chooseCourse(state,entry(state),'humanities',choice(code,title));

test('zero-choice partial outline forks, survives reload and preserves prior learning without university suggestions',()=>{
  const f=fixture(),roundTrip=Sheet.initialize(JSON.stringify(f.state),null,Audit.attach({pathways:[]},f.state)),model=entry(roundTrip).model;
  assert.equal(model.requirements.length,2);assert.equal(model.unallocatedRequirementCredits,3);
  assert.ok(model.requirements.every(row=>row.options.length===0));assert.equal(Starter.exportSnapshot(entry(roundTrip)).choices.length,0);
  assert.equal(roundTrip.learning[0].id,'previous-record');assert.equal(Audit.validatePrivateWork(roundTrip),true);
  assert.equal(Workspace.rowsFor(roundTrip,entry(roundTrip)).reduce((n,row)=>n+row.credits,0),9);
});

test('six-credit block supports two independent three-credit choices and rejects a third or reused source',()=>{
  let {state}=fixture();state=add(state,'ART1');state=add(state,'REL1','Religions');
  const rows=Workspace.rowsFor(state,entry(state));assert.equal(rows.filter(row=>row.requirementId==='humanities').length,2);
  assert.equal(rows.filter(row=>row.requirementId==='humanities').reduce((n,row)=>n+row.credits,0),6);
  assert.throws(()=>add(state,'ART2','Art history II'),/fit within|requirement credits/);
  assert.throws(()=>add(state,'ART1'),/already in|same source/);
  assert.equal(Workspace.capacityFor(state,entry(state)).plannedCredits,6);
});

test('Finished with unknown original credits is learning progress, never school acceptance',()=>{
  let {state}=fixture();state=add(state,'ART1');const c=Starter.exportSnapshot(entry(state)).choices[0];
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'finished',originalCredits:'',originalCreditSystem:''});
  let result=Workspace.capacityFor(state,entry(state));assert.equal(result.acceptedCredits,0);assert.equal(result.reportedCredits,3);
  const record=state.learning.find(row=>row.code==='ART1');assert.equal(record.status,'earned');assert.equal(record.credits,null);assert.equal(record.creditSystem,null);
  assert.throws(()=>Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'finished',accepted:true,originalCredits:'',originalCreditSystem:''}),/original source credits/);
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'not-started',originalCredits:'',originalCreditSystem:''});
  result=Workspace.capacityFor(state,entry(state));assert.equal(result.acceptedCredits,0);assert.equal(result.reportedCredits,0);assert.equal(result.plannedCredits,3);
});

test('explicit school acceptance applies only three credits inside a six-credit requirement and can be undone',()=>{
  let {state}=fixture();state=add(state,'ART1');state=add(state,'REL1','Religions');const c=Starter.exportSnapshot(entry(state)).choices[0];
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'finished',accepted:true,originalCredits:3,originalCreditSystem:'semester'});
  let result=Workspace.capacityFor(state,entry(state));assert.equal(result.acceptedCredits,3);assert.equal(result.plannedCredits,3);assert.equal(result.remainingCapacity,3);
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'not-started',originalCredits:3,originalCreditSystem:'semester'});
  result=Workspace.capacityFor(state,entry(state));assert.equal(result.acceptedCredits,0);assert.equal(result.plannedCredits,6);assert.equal(state.learning.find(row=>row.code==='ART1').status,'planned');
});

test('explicit receiving award retains original quarter units without deriving a conversion',()=>{
  let {state}=fixture();state=add(state,'ART1');const c=Starter.exportSnapshot(entry(state)).choices[0];
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'finished',accepted:true,originalCredits:4.5,originalCreditSystem:'quarter'});
  assert.equal(Workspace.capacityFor(state,entry(state)).acceptedCredits,3);
  const record=state.learning.find(row=>row.code==='ART1');assert.equal(record.credits,4.5);assert.equal(record.creditSystem,'quarter');
  assert.equal(Starter.exportSnapshot(entry(state)).choices[0].creditSystem,'semester');
});

test('editing an original source invalidates a prior private acceptance instead of retargeting it',()=>{
  let {state}=fixture();state=add(state,'ART1');const c=Starter.exportSnapshot(entry(state)).choices[0];
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(c),status:'finished',accepted:true,originalCredits:3,originalCreditSystem:'semester'});
  assert.equal(Workspace.capacityFor(state,entry(state)).acceptedCredits,3);
  const record=state.learning.find(row=>row.code==='ART1');state=Sheet.updateLearning(state,{...record,credits:null,creditSystem:null});
  assert.equal(Workspace.capacityFor(state,entry(state)).acceptedCredits,0);
});

test('two uncoded courses keep their real catalog IDs and independent source progress',()=>{
  let {state}=fixture();
  for(const [catalogId,title]of [['real-art-course','Art history'],['real-religion-course','Religious studies']])state=Workspace.chooseCourse(state,entry(state),'humanities',{provider:'CLEP',code:'',catalogId,title,credits:3,creditSystem:'semester',creditOrigin:'exam',upperLevel:false});
  const choices=Starter.exportSnapshot(entry(state)).choices;
  assert.equal(Workspace.capacityFor(state,entry(state)).remainingCapacity,3);
  assert.equal(Workspace.rowsFor(state,entry(state))[0].option.catalogCourseId,'real-art-course');
  state=Workspace.changeProgress(state,entry(state),'humanities',{choiceKey:Workspace.courseKey(choices[0]),status:'finished',accepted:true,originalCredits:3,originalCreditSystem:'semester'});
  assert.equal(Workspace.capacityFor(state,entry(state)).acceptedCredits,3);
  assert.equal(Workspace.rowsFor(state,entry(state)).find(row=>row.option?.title==='Religious studies').status,'planned');
  assert.equal(state.learning.find(row=>row.title==='Art history').code,'');
  assert.deepEqual(Starter.exportSnapshot(entry(state)).choices.map(row=>row.catalogId),['real-art-course','real-religion-course']);
});

test('private policy assumptions and public projection preserve their distinct meaning',()=>{
  let {state}=fixture();state=add(state,'ART1');state=Workspace.policyScenario(state,entry(state),{externalMaxCredits:'3',institutionMinCredits:'3',alternativeMaxCredits:'3',sourceUrl:'https://example.edu/transfer'});
  state.sheet.notes={private:'Do not publish this note'};state.profile.email='private@example.org';
  const result=Workspace.capacityFor(state,entry(state));assert.equal(result.remainingCapacity,0);assert.equal(result.policyBasis,'student-provided');
  const snapshot=Workspace.publicSnapshot(state,entry(state)),raw=JSON.stringify(snapshot);assert.equal(snapshot.policies.externalMaxCredits.status,'proposed');assert.equal(snapshot.policies.externalMaxCredits.value,3);
  for(const secret of ['Do not publish','private@example.org','previous-record','starterCourseProgress','evaluations'])assert.equal(raw.includes(secret),false);
  assert.equal(snapshot.choices[0].status,'proposed');
});

test('a saved public origin reopens the same private copy without replacing edits',()=>{
  let f=fixture(),state=f.state;state=Workspace.updateRequirement(state,entry(state),'business',{title:'My business requirement',code:'BUS 300',credits:3,section:'Major requirements',sourceUrl:f.snapshot.sourceUrl});
  const model=entry(state).model;state.scenarios[model.id].starterPublicOrigin={id:'my-public-template',revision:2,seed:false};
  const next=Workspace.prepareItem(state,{id:'my-public-template',revision:2,author:{alias:'Alice',isYou:true},snapshot:f.snapshot},{catalog:Audit.attach({pathways:[]},state)});
  assert.equal(next.reused,true);assert.equal(next.entry.model.id,model.id);assert.equal(next.entry.model.requirements.find(row=>row.id==='business').title,'My business requirement');
});

test('unsourced personal limits remain private and never prevent publishing the public outline',()=>{
  let {state}=fixture();state=Workspace.policyScenario(state,entry(state),{externalMaxCredits:'3',institutionMinCredits:'3',alternativeMaxCredits:'3'});
  assert.equal(Workspace.capacityFor(state,entry(state)).transferLimit,3);
  const snapshot=Workspace.publicSnapshot(state,entry(state));
  assert.equal(snapshot.policies.externalMaxCredits.value,9);
  assert.equal(snapshot.policies.externalMaxCredits.sourceUrl,'https://example.edu/transfer');
  assert.equal(Object.hasOwn(snapshot,'policyScenario'),false);
});

test('private imported audit creates a separate requirements-only starter and preserves original choices and learning',()=>{
  const f=fixture(),imported=Audit.create(Audit.parseCSV('section,code,title,credits,sourceUrl,requiredAtUniversity\nGeneral education,ENG101,English composition,3,https://example.edu/eng,no\nMajor,BUS300,Management,3,,no\nUniversity,CAP400,Capstone,3,,yes\n').rows,{school:'Example University',title:'BS Business',level:'bachelor',modality:'online',creditSystem:'semester',catalog:'2024-2025',totalCredits:9,sourceUrl:'https://example.edu/catalog/business',reviewedByStudent:true});
  let state=Audit.commit(f.state,imported,{catalog:Audit.attach({pathways:[]},f.state)});state.scenarios[imported.model.id]={optionSelections:{'audit-row-1':'audit-university-1'}};state.sheet.notes={private:'Private advisor note'};
  const before=structuredClone(state),next=Workspace.copyPrivateAudit(state,imported,{catalog:Audit.attach({pathways:[]},state)}),copied=entry(next),snapshot=Workspace.publicSnapshot(next,copied);
  assert.notEqual(copied.model.id,imported.model.id);assert.equal(next.templateOrigin.kind,'private-starter');assert.equal(next.templateOrigin.id,undefined);
  assert.deepEqual(next.customCurricula.find(value=>value.model.id===imported.model.id),imported);
  assert.deepEqual(state,before);assert.deepEqual(next.learning,before.learning);assert.deepEqual(next.scenarios[imported.model.id],before.scenarios[imported.model.id]);assert.deepEqual(next.sheet.notes,before.sheet.notes);
  assert.deepEqual(snapshot.requirements.map(row=>row.id),imported.model.requirements.map(row=>row.id));assert.equal(snapshot.requirements[0].section,'General education');assert.equal(snapshot.requirements[0].sourceUrl,'https://example.edu/eng');assert.equal(snapshot.requirements[2].requiredAtUniversity,true);
  assert.equal(snapshot.choices.length,0);assert.ok(copied.model.requirements.every(row=>row.options.length===0));assert.equal(snapshot.catalogYear,'2024-2025');assert.equal(Audit.validatePrivateWork(next),true);
  assert.equal(Workspace.privateAuditEntry(state,'canonical-plan'),null);assert.throws(()=>Workspace.copyPrivateAudit(state,{route:{id:'canonical-plan'}}),/saved private degree outline/);
});

test('a publication retry keeps one request ID for identical data and changes it for a revised payload',()=>{
  const form={},body={snapshot:fixture().snapshot,consent:true,alias:'Student researcher'},first=Workspace.publicationRequest(form,body),retry=Workspace.publicationRequest(form,structuredClone(body));
  assert.equal(first.requestId,retry.requestId);assert.match(first.requestId,/^publish-/);
  const changed=Workspace.publicationRequest(form,{...body,alias:'Another name'});assert.notEqual(changed.requestId,first.requestId);
  assert.notEqual(Workspace.publicationRequest({},body).requestId,first.requestId);assert.equal(Object.hasOwn(body,'requestId'),false);
});

test('the worksheet reports failed saves and shows actual finished progress instead of outline completion',()=>{
  const previous=global.document,nodes=new Map(),element=()=>({hidden:false,innerHTML:'',classList:{add(){},remove(){}},closest(){return null;}});
  global.document={body:element(),getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},addEventListener(){}};
  try{const {state}=fixture();Workspace.render({state,entry:entry(state),saved:false});const title=nodes.get('sheet-titlebar').innerHTML,summary=nodes.get('sheet-summary').innerHTML;
    assert.match(title,/role="alert">Changes could not be saved/);assert.doesNotMatch(title,/>Changes saved</);assert.match(title,/data-starter-action="suggestions"[^>]*>Find courses/);
    assert.match(summary,/9 of 12 credits outlined/);assert.match(summary,/aria-label="Course credits finished" aria-valuenow="0"/);assert.match(summary,/style="width:0%"/);
    Workspace.render({state,entry:entry(state),saved:true});assert.match(nodes.get('sheet-titlebar').innerHTML,/<span id="sheet-save"[^>]* hidden><\/span>/);assert.doesNotMatch(nodes.get('sheet-titlebar').innerHTML,/>Changes saved</);
    assert.doesNotMatch(nodes.get('sheet-context').innerHTML,/data-starter-action="report"/);state.templateOrigin={kind:'community-starter',id:'public-123',revision:1,seed:false};Workspace.render({state,entry:entry(state),saved:true});assert.match(nodes.get('sheet-context').innerHTML,/data-starter-action="report">Report this starting point/);
  }finally{global.document=previous;}
});

test('starter upload uses the existing return path and blocks failed-save or stale-tab navigation without changing the plan',async()=>{
 const previousDocument=global.document,previousLocation=global.location,nodes=new Map(),listeners={},destinations=[],notices=[];
 const element=()=>({hidden:false,innerHTML:'',textContent:'',classList:{add(){},remove(){}},closest(){return null;},querySelector(){return null;}});
 global.document={body:element(),getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},addEventListener(type,handler){listeners[type]=handler;}};
 global.location={assign(url){destinations.push(url);}};
 delete require.cache[require.resolve('./dist/plan-starter-workspace.js')];const UI=require('./dist/plan-starter-workspace.js');
 try{
  const {state}=fixture(),before=JSON.stringify(state),context={state,entry:entry(state),saved:true,onNotice:message=>notices.push(message)};
  let checks=0,stale=true;context.beforeNavigate=()=>{checks++;if(stale)throw Error('Your saved plan changed in another window. Refresh the plan.');};
  UI.render(context);assert.match(nodes.get('sheet-toolbar').innerHTML,/href="import-courses.html\?from=plan"[^>]*>Add my courses/);
  const click=()=>listeners.click({target:{closest(){return{dataset:{starterAction:'upload-courses'}};}},preventDefault(){},stopImmediatePropagation(){}});
  await click();assert.deepEqual(destinations,[]);assert.equal(checks,1);assert.equal(nodes.get('starter-upload-error').hidden,false);assert.match(nodes.get('starter-upload-error').textContent,/changed in another window/);
  UI.render({...context,saved:false});await click();assert.deepEqual(destinations,[]);assert.equal(checks,1);assert.match(nodes.get('starter-upload-error').textContent,/could not be saved/);
  stale=false;UI.render(context);await click();assert.equal(checks,2);assert.deepEqual(destinations,['import-courses.html?from=plan']);assert.equal(nodes.get('starter-upload-error').hidden,true);assert.equal(JSON.stringify(state),before);
  assert.equal(notices.length,2);
 }finally{global.document=previousDocument;if(previousLocation===undefined)delete global.location;else global.location=previousLocation;delete require.cache[require.resolve('./dist/plan-starter-workspace.js')];}
});

test('community report sends only the bounded reason and cannot target a private copy or seed',()=>{
  const {state}=fixture();state.sheet.notes={private:'Private advisor note'};state.profile.email='private@example.org';
  assert.throws(()=>Workspace.reportRequest(state,'Incorrect requirements'),/public community/);
  state.templateOrigin={kind:'private-starter',id:'private-id'};assert.throws(()=>Workspace.reportRequest(state,'Incorrect requirements'),/public community/);
  state.templateOrigin={kind:'community-starter',id:'public-123',revision:2,seed:false};
  const request=Workspace.reportRequest(state,'  The catalog year is outdated.  ');assert.deepEqual(request,{url:'/api/plan-starters/public-123/reports',body:{reason:'The catalog year is outdated.'}});
  assert.throws(()=>Workspace.reportRequest(state,'  x '),/3 to 1,000/);assert.throws(()=>Workspace.reportRequest(state,'x'.repeat(1001)),/3 to 1,000/);
  assert.equal(JSON.stringify(request).includes('private@example.org'),false);assert.equal(JSON.stringify(request).includes('Private advisor note'),false);
});
