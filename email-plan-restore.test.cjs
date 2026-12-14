const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Audit=require('./dist/audit-curriculum.js');
const Catalog=require('./dist/program-catalog.js');
const source=fs.readFileSync('dist/account-client.js','utf8');
const DRAFT='degreepath-guide-v3',LINK='degreepath-account-link-v1',INTENT='degreesteps-plan-save-intent-v1';
const clone=value=>JSON.parse(JSON.stringify(value));
const course=(patch={})=>({id:'english',provider:'Former College',institution:'Original College',code:'ENG101',title:'Composition',credits:4.5,creditSystem:'quarter',status:'in-progress',completedOn:'',evaluations:[],...patch});
const plan=(patch={})=>({version:3,profile:{school:'Current University',degree:'Business',pathwayId:'current-business'},learning:[course()],sheet:{notes:{current:{english:'My current note'}}},...patch});
function fixture(local,options={}){
  const store=new Map(),session=new Map([[INTENT,JSON.stringify({version:1,path:'/plan.html',consent:true,expiresAt:9999999999999})]]),writes=[],requests=[];
  if(local!==undefined)store.set(DRAFT,typeof local==='string'?local:JSON.stringify(local));
  store.set(LINK,JSON.stringify({ownerId:'existing-account',planId:'existing-plan',revision:9}));
  const context={TextEncoder,DegreeProgramCatalog:options.withCatalog===false?undefined:Catalog,AuditCurriculum:options.withAudit===false?undefined:Audit,
    localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>{writes.push(['set',key]);store.set(key,String(value));},removeItem:key=>{writes.push(['remove',key]);store.delete(key);}},
    sessionStorage:{getItem:key=>session.get(key)??null,setItem:(key,value)=>{writes.push(['session-set',key]);session.set(key,String(value));},removeItem:key=>{writes.push(['session-remove',key]);session.delete(key);}},
    fetch:async(...args)=>{requests.push(args);throw new Error('External draft restore must never call an account API.');}
  };
  vm.compileFunction(source,['globalThis'])(context);
  return{api:context.DegreeAccount,context,store,session,writes,requests};
}

test('received plans require a separate local review and explicit consent; preparation never saves or uploads',()=>{
  const local=plan(),incoming=plan({profile:{school:'Emailed University',degree:'History'},learning:[]}),f=fixture(local);
  const before=f.store.get(DRAFT),link=f.store.get(LINK),intent=f.session.get(INTENT),review=f.api.prepareExternalDraftRestore(incoming);
  assert.equal(review.needsConfirmation,true);assert.equal(review.coursesPreserved,1);
  assert.equal(Object.isFrozen(review),true);assert(!JSON.stringify(review).includes('My current note'));
  assert.throws(()=>f.api.commitExternalDraftRestore(review),error=>error.code==='restore_consent_required');
  assert.equal(f.store.get(DRAFT),before);assert.equal(f.store.get(LINK),link);assert.equal(f.session.get(INTENT),intent);
  assert.deepEqual(f.writes,[]);assert.deepEqual(f.requests,[]);
});

test('profile-only or notes-only drafts are protected rather than treated as an empty device',()=>{
  for(const local of [plan({learning:[]}),{version:3,profile:{},learning:[],sheet:{notes:{private:'Unfinished notes'}}}]){
    const f=fixture(local),review=f.api.prepareExternalDraftRestore(plan({profile:{degree:'Different degree'}}));
    assert.equal(review.needsConfirmation,true);assert.deepEqual(JSON.parse(f.store.get(DRAFT)),local);assert.deepEqual(f.writes,[]);
  }
});

test('restoring an older emailed plan conserves corrected original credits, progress, school awards and private work',()=>{
  const currentCourse=course({evaluations:[{programId:'current-business',requirementId:'writing',status:'reported'}]}),oldCourse=course({credits:6,status:'earned',completedOn:'2026-01-01',evaluations:[{programId:'old-history',requirementId:'writing',status:'confirmed'}]});
  const local=plan({learning:[currentCourse],sheet:{notes:{current:{english:'Current wording'},other:{one:'Retain this'}},slotChoices:{'current-business':{open:'current-choice'}}},
    scenarios:{'current-business':{priority:'speed'}},savings:{'current-business':{budget:100}},
    checklist:{version:1,plans:{'current-business':{tasks:[]}}},whatIf:{version:1,snapshots:[{id:'current-version',label:'Keep this version'}]}});
  const incoming=plan({profile:{school:'Emailed University',degree:'History',pathwayId:'old-history'},selectedPathwayId:'old-history',learning:[oldCourse,course({id:'math',code:'MAT101',title:'Algebra',credits:3,creditSystem:'semester',status:'saved'})],
    sheet:{notes:{current:{english:'Old wording'},emailed:{one:'Old plan note'}},slotChoices:{'old-history':{open:'emailed-choice'}}},
    scenarios:{'old-history':{priority:'cost'}},checklist:{version:1,plans:{'current-business':{tasks:[{id:'deleted-task',title:'Do not revive this'}]},'old-history':{tasks:[{id:'history-task',done:false}]}}},
    whatIf:{version:1,snapshots:[{id:'emailed-version',label:'History version'}]},journey:{planReviewed:true,schoolContacted:true}});
  const localBefore=clone(local),incomingBefore=clone(incoming),f=fixture(local),review=f.api.prepareExternalDraftRestore(incoming);
  const receipt=f.api.commitExternalDraftRestore(review,{consent:true}),opened=JSON.parse(f.store.get(DRAFT));
  assert.equal(opened.profile.degree,'History');assert.deepEqual(opened.learning[0],currentCourse);
  assert.equal(opened.learning.length,2);assert.deepEqual(opened.accountRestoreReview.courses[0].savedRecord,oldCourse);
  assert.equal(opened.learning[0].creditSystem,'quarter');assert.equal(opened.learning[0].credits,4.5);assert.equal(opened.learning[0].status,'in-progress');
  assert.equal(opened.learning[0].evaluations.some(value=>value.status==='confirmed'),false);
  assert.equal(opened.sheet.notes.current.english,'Current wording');assert.equal(opened.sheet.notes.other.one,'Retain this');assert.equal(opened.sheet.notes.emailed.one,'Old plan note');
  assert.deepEqual(opened.checklist.plans['current-business'].tasks,[]);assert.equal(opened.checklist.plans['old-history'].tasks.length,1);
  assert.deepEqual(opened.whatIf.snapshots.slice(0,2).map(value=>value.id),['emailed-version','current-version']);
  assert.equal(opened.whatIf.snapshots.length,3);assert.equal(opened.whatIf.snapshots[2].pathwayId,'current-business');
  assert.equal(opened.scenarios['current-business'].priority,'speed');assert.equal(opened.sheet.slotChoices['current-business'].open,'current-choice');
  assert.equal(opened.journey.planReviewed,false);assert.equal(opened.journey.schoolContacted,false);assert.equal(receipt.coursesPreserved,1);assert.equal(receipt.conflicts,2);
  assert.equal(f.store.has(LINK),false);assert.equal(f.session.has(INTENT),false);assert.deepEqual(f.requests,[]);
  assert.deepEqual(local,localBefore);assert.deepEqual(incoming,incomingBefore);
});

test('email restoration keeps private requirements drafts and imported curriculum through shared validation',()=>{
  const target={school:'Private University',degree:'Biology',programId:'private-biology',catalog:'2026',creditSystem:'semester',level:'bachelor',modality:'online',sourceUrl:'https://example.edu/biology/'};
  const local=Audit.saveDraft(plan(),target,{metadata:{school:target.school,title:target.degree,programId:target.programId,catalog:target.catalog,creditSystem:target.creditSystem,level:target.level,modality:target.modality,totalCredits:''},mode:'paste',csv:'My unfinished requirements',rows:[]});
  const imported=Audit.create([{section:'Major',code:'BIO301',title:'Research methods',credits:3}],{id:'student-audit-emailed',school:'Private University',title:'Biology',level:'bachelor',creditSystem:'semester',modality:'online',catalog:'2026',sourceUrl:target.sourceUrl,totalCredits:3,reviewedByStudent:true});
  const incoming=plan({profile:{degree:'Biology'},customCurricula:[imported]}),f=fixture(local),review=f.api.prepareExternalDraftRestore(incoming);
  f.api.commitExternalDraftRestore(review,{consent:true});
  const opened=JSON.parse(f.store.get(DRAFT));assert.deepEqual(opened.auditDrafts,local.auditDrafts);assert.deepEqual(opened.customCurricula,[imported]);
  assert.equal(Audit.validatePrivateWork(opened),true);assert.equal(opened.learning.some(value=>value.code==='BIO301'),false);
  const missing=fixture(local,{withAudit:false});assert.throws(()=>missing.api.prepareExternalDraftRestore(incoming),/Refresh your account page/);assert.deepEqual(missing.writes,[]);
});

test('a different tab draft or changed account receipt blocks commit before altering either copy',()=>{
  for(const change of ['draft','account']){
    const local=plan(),f=fixture(local),review=f.api.prepareExternalDraftRestore(plan({profile:{degree:'History'}}));
    const newer=plan({sheet:{notes:{latest:'Changed after confirmation opened'}}});
    if(change==='draft')f.store.set(DRAFT,JSON.stringify(newer));else f.store.set(LINK,JSON.stringify({ownerId:'another-account',planId:'another-plan',revision:1}));
    const before=f.store.get(DRAFT),link=f.store.get(LINK);
    assert.throws(()=>f.api.commitExternalDraftRestore(review,{consent:true}),error=>error.code===(change==='draft'?'draft_changed':'account_changed'));
    assert.equal(f.store.get(DRAFT),before);assert.equal(f.store.get(LINK),link);assert.deepEqual(f.writes,[]);
  }
});

test('malformed drafts, invalid records and storage read failures never count as no existing work',()=>{
  for(const raw of ['{broken',JSON.stringify({version:3,learning:[]}),JSON.stringify(plan({learning:[null]}))]){
    const f=fixture(raw);assert.throws(()=>f.api.prepareExternalDraftRestore(plan()),/not been replaced|not changed/);assert.equal(f.store.get(DRAFT),raw);assert.deepEqual(f.writes,[]);
  }
  const f=fixture(plan()),before=f.store.get(DRAFT);f.context.localStorage.getItem=()=>{throw new Error('Blocked');};
  assert.throws(()=>f.api.prepareExternalDraftRestore(plan()),/storage is unavailable/);assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.writes,[]);
  for(const incoming of [{version:2},plan({learning:[null]}),plan({checklist:{version:2,plans:{}}}),plan({whatIf:{snapshots:[{}]}})]){
    const f=fixture(plan()),before=f.store.get(DRAFT);assert.throws(()=>f.api.prepareExternalDraftRestore(incoming),/could not be read|recovery|not changed/);assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.writes,[]);
  }
});

test('quota or metadata-clear failures preserve student state and never establish an account save',()=>{
  for(const failure of ['quota','metadata']){
    const local=plan(),f=fixture(local),review=f.api.prepareExternalDraftRestore(plan({profile:{degree:'History'}})),before=f.store.get(DRAFT);
    if(failure==='quota')f.context.localStorage.setItem=()=>{throw new Error('Quota exceeded');};else f.context.sessionStorage.removeItem=()=>{throw new Error('Blocked session storage');};
    assert.throws(()=>f.api.commitExternalDraftRestore(review,{consent:true}),error=>error.code==='storage_unavailable');
    assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.requests,[]);
  }
});

test('saved-version or combined UTF-8 size overflow fails before touching current private work',()=>{
  const local=plan({whatIf:{snapshots:Array.from({length:11},(_,n)=>({id:'local-'+n}))}}),incoming=plan({whatIf:{snapshots:Array.from({length:10},(_,n)=>({id:'email-'+n}))}}),f=fixture(local);
  assert.throws(()=>f.api.prepareExternalDraftRestore(incoming),/too many saved versions/);assert.deepEqual(f.writes,[]);
  const large=fixture(plan({sheet:{notes:{local:'😀'.repeat(65000)}}}));
  assert.throws(()=>large.api.prepareExternalDraftRestore(plan({sheet:{notes:{incoming:'😀'.repeat(65000)}}})),error=>error.code==='restore_too_large');
  assert.deepEqual(large.writes,[]);
});

test('a prepared receipt is bound to its private candidate; caller mutation or a forged receipt cannot replace it',()=>{
  const incoming=plan({profile:{degree:'Original received degree'}}),f=fixture(),review=f.api.prepareExternalDraftRestore(incoming);
  assert.equal(review.needsConfirmation,false);incoming.profile.degree='Changed after review';incoming.learning.push(course({id:'unexpected'}));
  assert.throws(()=>f.api.commitExternalDraftRestore({...review},{consent:true}),error=>error.code==='invalid_restore');
  f.api.commitExternalDraftRestore(review,{consent:true});const opened=JSON.parse(f.store.get(DRAFT));
  assert.equal(opened.profile.degree,'Original received degree');assert.equal(opened.learning.length,1);assert.equal(f.store.has(LINK),false);
  assert.throws(()=>f.api.commitExternalDraftRestore(review,{consent:true}),error=>error.code==='invalid_restore');
});

test('ordinary account restoration also retains saved versions without requiring a private audit',async()=>{
  const local=plan({whatIf:{snapshots:[{id:'current-version'}]}}),incoming=plan({profile:{degree:'History'},whatIf:{snapshots:[{id:'older-version'}]}}),f=fixture(local);
  f.context.fetch=async path=>({ok:true,status:200,json:async()=>path.endsWith('/session')?{user:{id:'existing-account'}}:{item:{id:'older-plan',revision:1,state:incoming}}});
  await f.api.openPlan('older-plan');assert.deepEqual(JSON.parse(f.store.get(DRAFT)).whatIf.snapshots,[{id:'older-version'},{id:'current-version'}]);
});

function discovery(programId='official-business',requirementsHash='b'.repeat(64),padding=0){
  const id='source-curriculum-'+requirementsHash.slice(0,32),url='https://example.edu/business/';
  const model={id,school:'Example University',title:'Business B.S.',totalCredits:3,creditSystem:'semester',institutionMinCredits:0,
    sources:[{id:'degree',url}],requirements:[{id:'composition',title:'Composition',code:'ENG101',credits:3,category:'general',options:[{id:'university-english',provider:'University',code:'ENG101',title:'Composition',credits:3,evidence:'published',sourceIds:['degree']}]}],...(padding?{retainedText:'x'.repeat(padding)}:{})};
  return Catalog.validateDiscovery({version:1,status:'ready',programId,model,route:{id:programId+'-source-'+requirementsHash.slice(0,16),parentId:programId,modelId:id,school:model.school,title:model.title,level:'bachelor',modalities:['online'],url},
    source:{url,hash:'a'.repeat(64),requirementsHash,algorithm:'sha256',checkedOn:'2026-11-09',reviewStatus:'automated-public-source'}});
}

test('local-first source curricula survive emailed and account restores without becoming reviewed transfer paths',async()=>{
  const current=discovery('current-parent','b'.repeat(64)),emailed=discovery('email-parent','c'.repeat(64));
  for(const channel of ['email','account']){
    const local=plan({sourceCurricula:[current]}),incoming=plan({profile:{degree:'History'},sourceCurricula:[emailed,current]}),f=fixture(local);
    if(channel==='email')f.api.commitExternalDraftRestore(f.api.prepareExternalDraftRestore(incoming),{consent:true});
    else{f.context.fetch=async path=>({ok:true,status:200,json:async()=>path.endsWith('/session')?{user:{id:'existing-account'}}:{item:{id:'older-plan',revision:1,state:incoming}}});await f.api.openPlan('older-plan');}
    const opened=JSON.parse(f.store.get(DRAFT));assert.deepEqual(opened.sourceCurricula,[current,emailed]);
    assert(opened.sourceCurricula.every(value=>value.source.reviewStatus==='automated-public-source'&&value.model.completeExecutablePathway===false));
    assert.deepEqual(opened.learning,local.learning);
  }
});

test('a same-model or same-route collision rejects restoration instead of replacing the current source observation',()=>{
  const existing=discovery(),sameModel=discovery('different-parent'),sameRoute=discovery('official-business','b'.repeat(16)+'c'.repeat(48));
  for(const incoming of [sameModel,sameRoute,{...clone(existing),source:{...existing.source,hash:'c'.repeat(64)}}]){
    const f=fixture(plan({sourceCurricula:[existing]})),before=f.store.get(DRAFT),link=f.store.get(LINK);
    assert.throws(()=>f.api.prepareExternalDraftRestore(plan({sourceCurricula:[incoming]})),/share a model or route ID/);
    assert.equal(f.store.get(DRAFT),before);assert.equal(f.store.get(LINK),link);assert.deepEqual(f.writes,[]);
  }
});

test('invalid source imports fail closed on either side, including a device with no draft',()=>{
  const valid=discovery();
  for(const bad of [null,{}, {...clone(valid),model:{...valid.model,totalCredits:120}},{...clone(valid),source:{...valid.source,checkedOn:'2026-02-30'}}]){
    for(const side of ['incoming','local']){
      const local=side==='local'?plan({sourceCurricula:[bad]}):plan(),incoming=side==='incoming'?plan({sourceCurricula:[bad]}):plan(),f=fixture(local),before=f.store.get(DRAFT);
      assert.throws(()=>f.api.prepareExternalDraftRestore(incoming));assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.writes,[]);
    }
  }
  const f=fixture();assert.throws(()=>f.api.prepareExternalDraftRestore(plan({sourceCurricula:{}})),/Catalog imports need recovery/);assert.equal(f.store.has(DRAFT),false);assert.deepEqual(f.writes,[]);
  const missing=fixture(plan({sourceCurricula:[valid]}),{withCatalog:false});assert.throws(()=>missing.api.prepareExternalDraftRestore(plan()),/Refresh this page/);assert.deepEqual(missing.writes,[]);
});

test('native source-import capacity and byte limits are checked before replacing student work',()=>{
  const entries=Array.from({length:6},(_,index)=>discovery('program-'+index,String(index+1).repeat(64)));
  const local=plan({sourceCurricula:entries.slice(0,3)}),f=fixture(local),before=f.store.get(DRAFT);
  assert.throws(()=>f.api.prepareExternalDraftRestore(plan({sourceCurricula:entries.slice(3)})),/at most five catalog imports/);
  assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.writes,[]);
  const large=fixture(plan({sourceCurricula:[discovery('large-local','d'.repeat(64),155000)]}));
  assert.throws(()=>large.api.prepareExternalDraftRestore(plan({sourceCurricula:[discovery('large-email','e'.repeat(64),155000)]})),/catalog imports exceed the workspace size limit/);assert.deepEqual(large.writes,[]);
});

test('switching from an active imported degree saves its exact identity and settings as previous-plan history',()=>{
  const imported=discovery(),local=plan({selectedPathwayId:imported.route.id,profile:{school:imported.route.school,degree:imported.route.title,pathwayId:imported.route.id,degreeLevel:'bachelor',modality:'online',priority:'speed'},sourceCurricula:[imported],
    scenarios:{[imported.model.id]:{optionSelections:{composition:'university-english'},priority:'speed'}},savings:{[imported.model.id]:{budget:123}},whatIf:{version:1,snapshots:[]}});
  const before=clone(local),f=fixture(local);f.api.commitExternalDraftRestore(f.api.prepareExternalDraftRestore(plan({profile:{school:'Other University',degree:'History',pathwayId:'history'}})),{consent:true});
  const opened=JSON.parse(f.store.get(DRAFT)),snapshot=opened.whatIf.snapshots[0];
  assert.equal(snapshot.pathwayId,imported.route.id);assert.equal(snapshot.targetIdentity.route.modelId,imported.model.id);assert.equal(snapshot.targetIdentity.route.school,imported.route.school);
  assert.deepEqual(snapshot.settings,local.scenarios[imported.model.id]);assert.deepEqual(snapshot.savings,{budget:123});assert.equal(snapshot.priority,'speed');
  assert.deepEqual(opened.sourceCurricula,[imported]);assert.deepEqual(opened.learning,local.learning);assert.deepEqual(local,before);
  assert.equal(Object.hasOwn(snapshot,'learning'),false,'history reuses the current shared learning collection rather than reviving copied progress');
});

test('a full saved-version collection blocks a degree switch instead of losing the current active plan',()=>{
  const local=plan({whatIf:{version:1,snapshots:Array.from({length:20},(_,n)=>({id:'kept-'+n}))}}),f=fixture(local),before=f.store.get(DRAFT);
  assert.throws(()=>f.api.prepareExternalDraftRestore(plan({profile:{degree:'History'}})),error=>error.code==='restore_history_full');assert.equal(f.store.get(DRAFT),before);assert.deepEqual(f.writes,[]);
});

test('failed draft writes recover removed save metadata only while the original local/account context remains unchanged',()=>{
  for(const concurrent of [false,true]){
    const f=fixture(plan()),review=f.api.prepareExternalDraftRestore(plan({profile:{degree:'History'}})),before=f.store.get(DRAFT),link=f.store.get(LINK),intent=f.session.get(INTENT);
    const write=f.context.localStorage.setItem;
    f.context.localStorage.setItem=(key,value)=>{
      if(key===DRAFT){if(concurrent){f.store.set(DRAFT,JSON.stringify(plan({sheet:{notes:{latest:'Another tab'}}})));f.store.set(LINK,JSON.stringify({ownerId:'other-account',planId:'other-plan',revision:1}));}throw new Error('Quota exceeded');}
      write(key,value);
    };
    assert.throws(()=>f.api.commitExternalDraftRestore(review,{consent:true}),error=>error.code==='storage_unavailable');
    if(!concurrent){assert.equal(f.store.get(DRAFT),before);assert.equal(f.store.get(LINK),link);assert.equal(f.session.get(INTENT),intent);}
    else{assert.notEqual(f.store.get(DRAFT),before);assert.equal(JSON.parse(f.store.get(LINK)).ownerId,'other-account');assert.equal(f.session.has(INTENT),false);}
  }
});

const reopenSource=fs.readFileSync('dist/reopen-plan.js','utf8');
async function followEmail(response,local) {
  const f=fixture(local),events=[],replaced=[],exchange=[],redirects=[];
  const node={querySelector:()=>({focus(){},addEventListener(){}}),focus(){}};
  const token='secret'.repeat(7)+'x';
  Object.assign(f.context,{
    location:{pathname:'/reopen-plan.html',hash:'#'+token,replace:path=>redirects.push(path)},
    document:{readyState:'complete',querySelector:()=>node},
    history:{replaceState:(_state,_title,value)=>replaced.push(value)},
    CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},
    dispatchEvent:event=>events.push([event.type,event.detail]),
    fetch:async(path,{method,body})=>{
      exchange.push({path,method,body:JSON.parse(body)});
      return {ok:true,status:200,json:async()=>response};
    }
  });
  vm.compileFunction(reopenSource,['globalThis'])(f.context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(replaced,['/reopen-plan.html']);
  assert.deepEqual(exchange,[{path:'/api/plan-email/reopen',method:'POST',body:{token}}]);
  assert(!JSON.stringify([events,redirects]).includes(token));
  return {f,events:clone(events),redirects};
}
test('an emailed public plan opens its exact worksheet and a guide returns to the article',async()=>{
  for(const [sourcePath,planId,destination] of [
    ['/degree-plans/business/','college-business','/portal.html?usePlan=college-business&then=reopened'],
    ['/blog/credits/','','/blog/credits/'],
    ['/guides/credits/','','/guides/credits/']
  ]){
    const {f,events,redirects}=await followEmail({sourcePath,planId,snapshot:null});
    assert.deepEqual(redirects,[destination]);
    assert.deepEqual(events,[['DegreeSteps:growth',{event:'email_link_opened',context:'workspace'}]]);
    assert.deepEqual(f.writes,[]);
  }
});
test('an emailed private draft records a successful open only after the local review commits',async()=>{
  const incoming=plan(),request={sourcePath:'/plan.html',planId:'current-business',snapshot:incoming};
  const restored=await followEmail(request);
  assert.deepEqual(restored.redirects,['/plan.html?reopened=1']);
  assert.deepEqual(restored.events,[['DegreeSteps:growth',{event:'email_link_opened',context:'workspace'}]]);
  assert.equal(JSON.parse(restored.f.store.get(DRAFT)).profile.degree,'Business');
  for (const result of [
    await followEmail(request,plan({profile:{degree:'Another degree'}})),
    await followEmail({...request,snapshot:null}),
    await followEmail({...request,sourcePath:'/blog/private/'}),
    await followEmail({...request,snapshot:null,sourcePath:'https://another.invalid/'})
  ]){
    assert.deepEqual(result.redirects,[]);
    assert.deepEqual(result.events,[]);
    assert.deepEqual(result.f.writes,[]);
  }
});
