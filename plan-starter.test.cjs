const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Starter=require('./dist/plan-starter.js');
const Audit=require('./dist/audit-curriculum.js');

function snapshot(){return{
  kind:'degree-plan-starter',version:1,schoolId:'example',schoolName:'Example University',
  programName:'Business BS',programId:'example-business',catalogYear:'2026-2027',
  modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:6,
  sourceUrl:'https://example.edu/catalog/business/',
  requirements:[
    {id:'eng101',code:'ENG 101',title:'English Composition',credits:3,section:'General education',sourceUrl:'https://example.edu/catalog/eng-101/'},
    {id:'bus300',code:'BUS 300',title:'Business Management',credits:3,section:'Major requirements',upperLevel:true}
  ],
  policies:{externalMaxCredits:{value:3,status:'published',sourceUrl:'https://example.edu/transfer/'}},choices:[]
};}
function choice(requirementId='eng101'){return{
  requirementId,provider:'Sophia',code:'SOPH-0001',title:'Proposed Writing Course',credits:3,
  creditSystem:'semester',sourceUrl:'https://provider.example/writing/',upperLevel:false,
  creditOrigin:'alternative',status:'proposed'
};}
function state(){return{
  version:3,profile:{school:'Previous University',degree:'Previous degree',pathwayId:'old-route'},
  selectedPathwayId:'old-route',learning:[{id:'private-earned',provider:'College',title:'Existing course',credits:3,creditSystem:'semester',status:'earned'}],
  scenarios:{'old-model':{providers:['Sophia'],optionSelections:{r:'old-choice'}}},sheet:{isExample:false,notes:{private:'Advisor note stays private'}},
  savings:{'old-model':{private:100}},whatIf:{snapshots:[]},journey:{completed:true}
};}

test('a real catalog course without a provider code remains a proposed choice without an invented code',()=>{
  const catalog=JSON.parse(fs.readFileSync(require.resolve('./dist/data/course-catalog.json'),'utf8'));
  const course=catalog.courses.find(course=>course.provider==='CLEP'&&!course.code);
  assert.ok(course?.id,'Use an actual uncoded catalog record.');
  const value=snapshot(),selected={...choice(),provider:course.provider,title:course.title,catalogId:course.id,creditOrigin:'exam'};delete selected.code;
  value.choices=[selected];
  const normalized=Starter.normalize(value),entry=Starter.createEntry(normalized),stored=entry.model.requirements[0].starterChoices[0];
  assert.equal(normalized.choices[0].code,undefined);assert.equal(stored.code,undefined);assert.equal(stored.catalogCourseId,course.id);
  assert.equal(stored.evidence,'conditional');assert.deepEqual(entry.model.requirements[0].options,[]);
  const exported=Starter.exportSnapshot(entry);assert.equal(exported.choices[0].catalogId,course.id);assert.equal(exported.choices[0].code,undefined);assert.equal(exported.choices[0].status,'proposed');
  assert.doesNotThrow(()=>Audit.validateEntry(entry));
});

test('an uncoded proposal requires a safe catalog identity and cannot use that identity as a false provider code',()=>{
  for(const mutate of [value=>delete value.choices[0].code,value=>{value.choices[0].code='';value.choices[0].catalogId='https://example.edu/not-an-id';},value=>{value.choices[0].code='---';value.choices[0].catalogId='clep-a76a7cca6f6096155c';}]){
    const value=snapshot();value.choices=[choice()];mutate(value);assert.throws(()=>Starter.normalize(value));
  }
});

test('one catalog record cannot reserve credits twice by changing its title or adding a provider-code alias',()=>{
  for(const addCode of [false,true]){
    const value=snapshot(),first={...choice(),catalogId:'clep-a76a7cca6f6096155c',provider:'CLEP',creditOrigin:'exam'};delete first.code;
    const second={...first,requirementId:'bus300',title:'A different display title',...(addCode?{code:'CLEP-EXAMPLE'}:{})};
    value.choices=[first,second];assert.throws(()=>Starter.normalize(value),/same source course twice/);
  }
});

test('a full outline opens with no selected courses and preserves named university requirements',()=>{
  const value=snapshot(),before=structuredClone(value),entry=Starter.createEntry(value);
  assert.deepEqual(value,before);
  assert.equal(entry.model.starterMode,true);
  assert.equal(entry.model.requirements.length,2);
  assert.deepEqual(entry.model.requirements.map(r=>r.id),['eng101','bus300']);
  assert.equal(entry.model.requirements[1].code,'BUS 300');
  assert.ok(entry.model.requirements.every(r=>Array.isArray(r.options)&&r.options.length===0));
  assert.equal(entry.model.completeExecutablePathway,false);
  assert.equal(entry.model.auditProvenance.independentlyVerified,false);
  assert.equal(Starter.summary(value).completeRequirements,true);
  assert.equal(Starter.summary(value).choiceCount,0);
  assert.equal(Starter.summary(value).openChoiceCount,2);
});

test('a partial outline keeps the true degree total and exposes the unallocated balance without invented electives',()=>{
  const value=snapshot();value.totalCredits=120;
  const entry=Starter.createEntry(value),summary=Starter.summary(value);
  assert.equal(summary.outlinedCredits,6);assert.equal(summary.unallocatedCredits,114);
  assert.equal(summary.requirementCount,2);assert.equal(summary.completeRequirements,false);
  assert.equal(entry.model.totalCredits,120);assert.equal(entry.model.unallocatedRequirementCredits,114);
  assert.equal(entry.model.requirements.length,2);
  assert.ok(!entry.model.requirements.some(r=>/unallocated|unknown|electives/i.test(r.title)));
  assert.doesNotThrow(()=>Audit.validateEntry(entry));
});

test('contradictory totals, duplicate requirements and invalid quantities are rejected',()=>{
  const mutations=[
    v=>v.totalCredits=3,
    v=>v.requirements[1].id=v.requirements[0].id,
    v=>v.requirements[1].code='eng-101',
    v=>v.requirements[0].credits=0,
    v=>v.requirements[0].credits=-3,
    v=>v.requirements[0].credits=Infinity,
    v=>v.totalCredits=NaN,
    v=>v.requirements=[]
  ];
  for(const mutate of mutations){const value=snapshot();mutate(value);assert.throws(()=>Starter.normalize(value));}
});

test('public payloads reject private fields, forged review labels and unsafe source URLs',()=>{
  const mutations=[
    v=>v.transcript={studentId:'do-not-publish'},
    v=>v.learning=[{status:'earned'}],
    v=>v.profile={email:'private@example.org'},
    v=>v.author={role:'owner'},
    v=>v.academicReviewed=true,
    v=>v.requirements[0].grade='A',
    v=>v.requirements[0].notes='Private advisor message',
    v=>v.sourceUrl='javascript:alert(1)',
    v=>v.sourceUrl='https://name:password@example.edu/catalog',
    v=>v.sourceUrl='https://files.example.edu/evaluation.pdf?X-Amz-Signature=private-signature',
    v=>v.sourceUrl='https://files.example.edu/evaluation.pdf?X-Goog-Credential=private-account',
    v=>v.requirements[0].sourceUrl='http://example.edu/catalog'
  ];
  for(const mutate of mutations){const value=snapshot();mutate(value);assert.throws(()=>Starter.normalize(value,{publicSubmission:true}));}
});

test('public submission keeps claims attributed and cannot grant published policy status',()=>{
  const value=snapshot();value.policies.alternativeMaxCredits={value:null,status:'unknown'};
  const normal=Starter.normalize(value,{publicSubmission:true});
  assert.equal(normal.policies.externalMaxCredits.status,'proposed');
  assert.equal(normal.policies.externalMaxCredits.value,3);
  assert.equal(normal.policies.externalMaxCredits.sourceUrl,'https://example.edu/transfer/');
  assert.equal(normal.policies.alternativeMaxCredits.status,'unknown');
  assert.equal(normal.policies.alternativeMaxCredits.value,null);
  assert.equal(value.policies.externalMaxCredits.status,'published');
});

test('known source-bound policy facts inform the private model without approving the whole pathway',()=>{
  const entry=Starter.createEntry(snapshot());
  assert.equal(entry.model.externalMaxCredits,3);
  assert.equal(entry.model.policyEvidence.externalMaxCredits.value,3);
  const ids=entry.model.policyEvidence.externalMaxCredits.sourceIds;
  assert.ok(Array.isArray(ids)&&ids.length>0);
  assert.ok(ids.every(id=>entry.model.sources.some(s=>s.id===id&&s.url==='https://example.edu/transfer/')));
  assert.equal(entry.model.completeExecutablePathway,false);
  assert.equal(entry.model.auditProvenance.independentlyVerified,false);
  assert.notEqual(entry.model.communityTemplate?.academicReviewed,true);
});

test('unknown and proposed policy values do not become established numeric school limits',()=>{
  const value=snapshot();value.policies.externalMaxCredits.status='proposed';
  value.policies.institutionMinCredits={value:null,status:'unknown'};
  const model=Starter.createEntry(value).model;
  assert.equal(model.externalMaxCredits,undefined);assert.equal(model.institutionMinCredits,undefined);
  assert.ok(model.policyReview.some(p=>p.field==='externalMaxCredits'));
  assert.ok(model.policyReview.some(p=>p.field==='institutionMinCredits'));
});

test('course choices stay proposed and cannot invent requirement placement, units or accepted credit',()=>{
  const value=snapshot();value.choices=[choice()];
  const entry=Starter.createEntry(value),option=entry.model.requirements[0].starterChoices[0];
  assert.equal(option.provider,'Sophia');assert.equal(option.evidence,'conditional');
  assert.equal(entry.model.requirements[1].options.length,0);
  for(const mutate of [
    c=>c.requirementId='not-a-requirement',c=>c.credits=4,c=>c.creditSystem='quarter',
    c=>c.status='accepted',c=>c.evidence='published',c=>c.sourceUrl='javascript:alert(1)'
  ]){const candidate=snapshot();const c=choice();mutate(c);candidate.choices=[c];assert.throws(()=>Starter.normalize(candidate));}
});

test('one source course cannot be counted twice or assigned twice within a snapshot',()=>{
  const sameRequirement=snapshot();sameRequirement.choices=[choice(),{...choice(),code:'SOPH-0002'}];
  assert.throws(()=>Starter.normalize(sameRequirement));
  const sameSource=snapshot();sameSource.choices=[choice(),{...choice('bus300'),code:'soph0001'}];
  assert.throws(()=>Starter.normalize(sameSource));
  const universityOnly=snapshot();universityOnly.requirements[0].requiredAtUniversity=true;universityOnly.choices=[choice()];
  assert.throws(()=>Starter.normalize(universityOnly));
});

test('a multi-course requirement supports explicit partial choices without inventing a course for the remainder',()=>{
  const value=snapshot();value.requirements=[{id:'humanities',title:'Humanities requirement',credits:6,section:'General education'}];
  value.choices=[choice('humanities')];
  let result=Starter.summary(value),entry=Starter.createEntry(value);
  assert.equal(result.selectedCredits,3);assert.equal(result.unselectedCredits,3);assert.equal(result.openChoiceCount,1);
  assert.equal(entry.model.requirements.length,1);assert.equal(entry.model.requirements[0].options.length,0);
  assert.equal(entry.model.requirements[0].starterChoices.length,1);
  value.choices.push({...choice('humanities'),code:'SOPH-0002',title:'Second proposed humanities course'});
  result=Starter.summary(value);entry=Starter.createEntry(value);
  assert.equal(result.selectedCredits,6);assert.equal(result.unselectedCredits,0);assert.equal(result.openChoiceCount,0);
  assert.equal(entry.model.requirements[0].starterChoices.length,2);assert.equal(entry.model.requirements[0].options.length,0);
  value.choices.push({...choice('humanities'),code:'SOPH-0003'});
  assert.throws(()=>Starter.normalize(value),/fit within/);
});

test('requirement instructions and public outline details survive private copying and export',()=>{
  const value=snapshot();value.details='A public starting point with transfer choices still to select.';
  value.requirements[0].details='Use the exact written-communication requirement for this catalog year.';
  const entry=Starter.createEntry(value),exported=Starter.exportSnapshot(entry);
  assert.equal(exported.details,value.details);
  assert.equal(exported.requirements[0].details,value.requirements[0].details);
  const tooLong=snapshot();tooLong.requirements[0].details='x'.repeat(1501);
  assert.throws(()=>Starter.normalize(tooLong));
});

test('a proposed course without a source URL remains an unsourced proposal',()=>{
  const value=snapshot(),proposal=choice();delete proposal.sourceUrl;value.choices=[proposal];
  const normalized=Starter.normalize(value),entry=Starter.createEntry(value),exported=Starter.exportSnapshot(entry);
  assert.equal(normalized.choices[0].sourceUrl,undefined);
  assert.equal(entry.model.requirements[0].starterChoices[0].evidence,'conditional');
  assert.deepEqual(entry.model.requirements[0].starterChoices[0].sourceIds,[]);
  assert.equal(exported.choices[0].sourceUrl,undefined,'an outline source must not be invented as proof of the proposed course');
});

test('public source links reject local addresses and private student or access query details',()=>{
  const unsafe=[
    'https://localhost/catalog','https://127.0.0.1/catalog','https://192.168.1.2/catalog','https://[::1]/catalog',
    'https://example.edu/catalog?student_id=private','https://example.edu/catalog?access_token=private',
    'https://example.edu/catalog?email=student@example.org','https://example.edu/catalog#refresh_token=private'
  ];
  for(const address of unsafe){const value=snapshot();value.sourceUrl=address;assert.throws(()=>Starter.normalize(value,{publicSubmission:true}),address);}
});

test('forks get independent private identities while requirement IDs and source snapshots remain stable',()=>{
  const value=snapshot(),before=structuredClone(value),a=Starter.createEntry(value),b=Starter.createEntry(value);
  assert.notEqual(a.model.id,b.model.id);assert.equal(a.route.id,a.model.id);assert.equal(b.route.id,b.model.id);
  assert.deepEqual(a.model.requirements.map(r=>r.id),b.model.requirements.map(r=>r.id));
  assert.deepEqual(value,before);
  assert.equal(Starter.createEntry(value,{id:'student-audit-explicit'}).model.id,'student-audit-explicit');
});

test('export projects only public template facts and never includes private learning or notes',()=>{
  const value=snapshot();value.choices=[choice()];const entry=Starter.createEntry(value);
  entry.learning=[{studentId:'private-id',grade:'A'}];entry.transcript={private:'document'};
  entry.model.privateNotes='Private advisor discussion';entry.model.profile={email:'private@example.org'};
  const exported=Starter.exportSnapshot(entry),serialized=JSON.stringify(exported);
  assert.equal(exported.kind,'degree-plan-starter');assert.equal(exported.requirements.length,2);
  assert.equal(exported.choices.length,1);assert.equal(exported.choices[0].status,'proposed');
  assert.ok(!/private-id|Private advisor|private@example|studentId|"learning"|"transcript"|"profile"/.test(serialized));
  assert.doesNotThrow(()=>Starter.normalize(exported,{publicSubmission:true}));
});

test('tampering cannot make a private starter reviewed, complete or over-accounted',()=>{
  for(const mutate of [
    m=>m.completeExecutablePathway=true,
    m=>m.auditProvenance.independentlyVerified=true,
    m=>m.unallocatedRequirementCredits=99,
    m=>m.totalCredits=3
  ]){const entry=Starter.createEntry(snapshot());mutate(entry.model);assert.throws(()=>Audit.validateEntry(entry));}
  const value=snapshot();value.choices=[choice()];const entry=Starter.createEntry(value);
  entry.model.requirements[0].starterChoices[0].evidence='published';assert.throws(()=>Audit.validateEntry(entry));
});

test('ordinary recommendation options cannot be injected into a requirements-only starter',()=>{
  for(const evidence of ['conditional','published']){
    const entry=Starter.createEntry(snapshot()),row=entry.model.requirements[0];
    row.options.push({id:'injected-university-course',provider:'University',code:'ENG101',title:'Injected course',credits:3,
      creditSystem:'semester',creditOrigin:'institutional',evidence,sourceIds:[...row.sourceIds]});
    assert.throws(()=>Audit.validateEntry(entry));
  }
});

test('starter copies attach and save through existing private storage without changing learning or other plans',()=>{
  const initial=state(),before=structuredClone(initial),entry=Starter.createEntry(snapshot());
  const catalog={pathways:[{id:'old-route',modelId:'old-model'}]};
  const next=Audit.commit(initial,entry,{catalog});
  assert.deepEqual(initial,before);assert.deepEqual(next.learning,before.learning);
  assert.deepEqual(next.sheet.notes,before.sheet.notes);assert.deepEqual(next.scenarios,before.scenarios);
  assert.equal(next.selectedPathwayId,entry.route.id);
  assert.equal(Audit.models(next)[0].starterMode,true);
  assert.equal(Audit.attach(catalog,next).pathways.length,2);
  assert.equal(catalog.pathways.length,1);
  assert.equal(next.whatIf.snapshots.length,1);
});

test('editing a private starter fills requirements and choices while preserving other plans and all learning',()=>{
  const outline=snapshot();outline.totalCredits=9;
  const original=Starter.createEntry(outline),other=Starter.createEntry(snapshot());
  const first=Audit.commit(state(),original,{catalog:{pathways:[{id:'old-route',modelId:'old-model'}]}});
  const current=Audit.commit(first,other,{catalog:Audit.attach({pathways:[]},first)}),before=structuredClone(current);
  const edited=Starter.exportSnapshot(original);
  edited.requirements.push({id:'math101',code:'MATH 101',title:'College Mathematics',credits:3,section:'General education'});
  edited.choices=[choice()];
  const replacement=Starter.createEntry(edited,{id:original.model.id}),next=Starter.updateEntry(current,replacement);
  assert.deepEqual(current,before,'an edit must not mutate the saved input');
  assert.deepEqual(next.learning,before.learning);assert.deepEqual(next.scenarios,before.scenarios);
  assert.deepEqual(next.sheet.notes,before.sheet.notes);assert.equal(next.selectedPathwayId,before.selectedPathwayId);
  assert.deepEqual(next.customCurricula.find(e=>e.model.id===other.model.id),before.customCurricula.find(e=>e.model.id===other.model.id));
  const changed=next.customCurricula.find(e=>e.model.id===original.model.id);
  assert.equal(changed.model.unallocatedRequirementCredits,0);assert.equal(changed.model.requirements.length,3);
  assert.equal(changed.model.requirements[0].starterChoices.length,1);
  assert.equal(before.customCurricula.find(e=>e.model.id===original.model.id).model.unallocatedRequirementCredits,3);
  assert.equal(Audit.validatePrivateWork(next),true);
});

test('starter edits reject absent copies, ordinary imports and changed degree identity without replacing saved work',()=>{
  const entry=Starter.createEntry(snapshot()),current=Audit.commit(state(),entry,{catalog:{pathways:[{id:'old-route',modelId:'old-model'}]}}),before=structuredClone(current);
  assert.throws(()=>Starter.updateEntry(current,Starter.createEntry(snapshot(),{id:'student-audit-not-saved'})));
  for(const mutate of [
    v=>v.schoolName='Another University',v=>v.programName='A different degree',v=>v.catalogYear='2030-2031',
    v=>v.totalCredits=9,v=>v.level='master',v=>v.modality='online',v=>v.creditSystem='quarter'
  ]){const changed=snapshot();mutate(changed);const replacement=Starter.createEntry(changed,{id:entry.model.id});assert.throws(()=>Starter.updateEntry(current,replacement));}
  assert.deepEqual(current,before);
  const ordinary=Audit.create([{section:'Major',code:'BUS300',title:'Business Management',credits:3}],{
    school:'Example University',title:'Business BS',level:'bachelor',modality:'campus',totalCredits:3,
    sourceUrl:'https://example.edu/catalog/business/',reviewedByStudent:true,id:'student-audit-ordinary'
  });
  const ordinaryState=Audit.commit(state(),ordinary,{catalog:{pathways:[{id:'old-route',modelId:'old-model'}]}}),ordinaryBefore=structuredClone(ordinaryState);
  assert.throws(()=>Starter.updateEntry(ordinaryState,Starter.createEntry(snapshot(),{id:ordinary.model.id})));
  assert.deepEqual(ordinaryState,ordinaryBefore);
});

test('oversized edits fail without mutating or truncating the previous private plan',()=>{
  const entry=Starter.createEntry(snapshot()),current=Audit.commit(state(),entry,{catalog:{pathways:[{id:'old-route',modelId:'old-model'}]}});
  current.sheet.notes.oversized='p'.repeat(490000);const before=structuredClone(current);
  const edited=snapshot();edited.choices=[choice()];
  assert.throws(()=>Starter.updateEntry(current,Starter.createEntry(edited,{id:entry.model.id})),/too large/);
  assert.deepEqual(current,before);assert.equal(current.customCurricula[0].model.requirements[0].starterChoices.length,0);
});

test('ordinary student imports retain their existing reviewed-by-student behavior',()=>{
  const old=Audit.create([{section:'Major',code:'BUS300',title:'Business Management',credits:3}],{
    school:'Example University',title:'Business BS',level:'bachelor',modality:'campus',totalCredits:3,
    sourceUrl:'https://example.edu/catalog/business/',reviewedByStudent:true
  });
  assert.equal(old.model.starterMode,undefined);
  assert.equal(old.model.requirements[0].options[0].provider,'University');
  assert.equal(old.model.auditProvenance.reviewedByStudent,true);
  assert.doesNotThrow(()=>Audit.validateEntry(old));
});

test('the same dependency-free contract is available to the browser',()=>{
  const context={URL,TextEncoder,structuredClone,crypto:globalThis.crypto};
  vm.runInNewContext(fs.readFileSync(require.resolve('./dist/plan-starter.js'),'utf8'),context);
  assert.equal(typeof context.DegreePlanStarter?.normalize,'function');
  assert.equal(context.DegreePlanStarter.summary(snapshot()).outlinedCredits,6);
});
