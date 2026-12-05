const test=require('node:test');
const assert=require('node:assert/strict');
const Starter=require('./dist/plan-starter.js');
const Workspace=require('./dist/plan-starter-workspace.js');
const Audit=require('./dist/audit-curriculum.js');
const Sheet=require('./dist/sheet-state.js');

function snapshot(){return {
 kind:'degree-plan-starter',version:1,schoolId:'school-tesu',schoolName:'Thomas Edison State University',
 programName:'Synthetic full requirements outline',catalogYear:'2026-2027',modality:'online',level:'bachelor',creditSystem:'semester',totalCredits:120,
 sourceUrl:'https://www.tesu.edu/academics/catalog',
 requirements:[{id:'other',title:'Other published requirements',credits:108,section:'Requirements'},
  {id:'transfer-area',title:'Transfer-required major coursework',credits:12,section:'Area of study',transferRequired:true,details:'These credits must be transferred. Specific courses have not been selected.'}],
 policies:{externalMaxCredits:{value:105,status:'published',sourceUrl:'https://www.tesu.edu/transfer'},institutionMinCredits:{value:15,status:'published',sourceUrl:'https://www.tesu.edu/transfer'}},choices:[]
};}
const choice=(provider='ASU Universal Learner')=>({requirementId:'transfer-area',provider,code:'INT 301',title:'Proposed international business course',credits:3,creditSystem:'semester',creditOrigin:'institutional',status:'proposed'});
function fixture(){
 const state=Sheet.initialize(null,null,{pathways:[]});
 state.learning=[{id:'old-original',provider:'Former College',code:'ENG 101',title:'English Composition',credits:4.5,creditSystem:'quarter',status:'earned',grade:'B',completedOn:'1999-05-14',evaluations:[]}];
 return Workspace.prepareItem(state,{id:'transfer-outline',revision:1,snapshot:snapshot()},{seed:true,catalog:{pathways:[]}});
}

test('full outlines retain transfer-required slots through private storage and public export without inventing courses',()=>{
 const value=snapshot(),before=structuredClone(value),entry=Starter.createEntry(value);
 assert.deepEqual(value,before);
 assert.equal(Starter.summary(value).outlinedCredits,120);assert.equal(Starter.summary(value).completeRequirements,true);
 assert.equal(entry.model.requirements.find(row=>row.id==='transfer-area').transferRequired,true);
 assert(entry.model.requirements.every(row=>row.options.length===0&&row.starterChoices.length===0));
 assert.equal(Starter.exportSnapshot(JSON.parse(JSON.stringify(entry))).requirements.find(row=>row.id==='transfer-area').transferRequired,true);
 assert.equal(Starter.normalize(value,{publicSubmission:true}).requirements[1].transferRequired,true);
 assert.doesNotThrow(()=>Audit.validateEntry(entry));
 const legacy=snapshot();delete legacy.requirements[1].transferRequired;
 assert.equal(Object.hasOwn(Starter.normalize(legacy).requirements[1],'transferRequired'),false,'Existing payloads do not gain a new false field or change their hashes.');
});

test('contradictory rules and receiving-university course choices fail without changing the outline',()=>{
 const both=snapshot();both.requirements[1].requiredAtUniversity=true;
 assert.throws(()=>Starter.normalize(both),/cannot both require transfer credit/);
 for(const value of ['yes',1,null]){const bad=snapshot();bad.requirements[1].transferRequired=value;assert.throws(()=>Starter.normalize(bad),/true or false/);}
 for(const provider of ['University',' university ','Thomas Edison State University','TESU','school-tesu']){
  const value=snapshot();value.choices=[choice(provider)];const before=JSON.stringify(value);
  assert.throws(()=>Starter.normalize(value),/transfer credit from another college or provider/);
  assert.equal(JSON.stringify(value),before);
 }
});

test('outside choices remain proposed, reserve only selected credits and preserve original old quarter credits',()=>{
 let {state,entry}=fixture();const original=JSON.stringify(state.learning);
 assert.equal(Workspace.rowsFor(state,entry).find(row=>row.requirementId==='transfer-area').option,null);
 for(const provider of ['University','Thomas Edison State University','TESU'])assert.throws(()=>Workspace.chooseCourse(state,entry,'transfer-area',choice(provider)),/transfer credit from another/);
 state=Workspace.chooseCourse(state,entry,'transfer-area',choice());entry=Workspace.entryFor(state);
 const rows=Workspace.rowsFor(state,entry).filter(row=>row.requirementId==='transfer-area');
 assert.equal(rows.reduce((sum,row)=>sum+row.credits,0),12);
 assert.equal(rows.find(row=>!row.option).credits,9);
 assert.equal(rows.find(row=>row.option).status,'planned');assert.equal(rows.find(row=>row.option).option.evidence,'conditional');
 assert.equal(Workspace.capacityFor(state,entry).acceptedCredits,0);assert.equal(Workspace.capacityFor(state,entry).plannedCredits,3);
 assert.equal(JSON.stringify(state.learning),original);
 assert.equal(Workspace.publicSnapshot(state,entry).requirements[1].transferRequired,true);
 assert.equal(Workspace.publicSnapshot(state,entry).choices[0].status,'proposed');
});

test('ordinary requirement edits preserve transfer rules and invalid university choices in saved entries are rejected',()=>{
 let {state,entry}=fixture();
 state=Workspace.updateRequirement(state,entry,'transfer-area',{title:'Edited subject label',credits:12,section:'Area of study',sourceUrl:snapshot().sourceUrl});
 entry=Workspace.entryFor(state);assert.equal(Starter.exportSnapshot(entry).requirements[1].transferRequired,true);
 const forged=Starter.createEntry({...snapshot(),choices:[choice()]});
 forged.model.requirements[1].starterChoices[0].provider='University';
 assert.throws(()=>Audit.validateEntry(forged),/transfer credit from another/);
 const malformed=Starter.createEntry(snapshot());malformed.model.requirements[1].transferRequired='true';
 assert.throws(()=>Audit.validateEntry(malformed),/true or false/);
});

test('the course picker explains transfer-only slots, filters receiving-school suggestions and keeps account saving available',async()=>{
 const previous=global.document,previousFetch=global.fetch,previousSuggestions=global.DegreeStarterCourseSuggestions,nodes=new Map(),listeners={};
 const element=()=>({hidden:false,innerHTML:'',classList:{add(){},remove(){}},closest(){return null;},querySelector(){return null;}});
 global.document={body:element(),getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},addEventListener(type,handler){listeners[type]=handler;}};
 delete require.cache[require.resolve('./dist/plan-starter-workspace.js')];
 const UI=require('./dist/plan-starter-workspace.js');
 try{
  const {state,entry}=fixture();let dialog='';
  UI.render({state,entry,saved:true,openDialog(html){dialog=html;},onNotice(message){throw Error(message);}});
  assert.match(nodes.get('sheet-grid').innerHTML,/<strong>Transfer credit required<\/strong>/);
  assert.match(nodes.get('sheet-grid').innerHTML,/12 credits still need a course/);
  assert.match(nodes.get('sheet-titlebar').innerHTML,/data-action="save-plan">Save to my account/);
  await listeners.click({target:{closest(){return {dataset:{starterAction:'course',requirement:'transfer-area'}};}},preventDefault(){},stopImmediatePropagation(){}});
  assert.match(dialog,/Choose a course from another college or provider/);
  assert.match(dialog,/Outside college or course provider/);
  assert.doesNotMatch(dialog,/<option value="University">/);
  assert.match(dialog,/<option value="ASU Universal Learner">/);
  global.fetch=async()=>({ok:true,json:async()=>({courses:[]})});
  global.DegreeStarterCourseSuggestions={suggest:()=>['University','Thomas Edison State University','Study.com'].map((provider,index)=>({id:'candidate-'+index,provider,title:'Candidate '+index,credits:3,creditSystem:'semester',checks:[],sourceUrl:'https://provider.example/course/'+index}))};
  await listeners.click({target:{closest(){return {dataset:{starterAction:'suggestions',requirement:'transfer-area'}};}},preventDefault(){},stopImmediatePropagation(){}});
  assert.doesNotMatch(dialog,/>Candidate 0<|>Candidate 1</);
  assert.match(dialog,/>Candidate 2</);
  assert.match(dialog,/transfer into this degree is not verified/);
 }finally{global.document=previous;global.fetch=previousFetch;global.DegreeStarterCourseSuggestions=previousSuggestions;delete require.cache[require.resolve('./dist/plan-starter-workspace.js')];}
});
