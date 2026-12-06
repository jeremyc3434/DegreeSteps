import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import Starter from '../dist/plan-starter.js';
import {projectOutline,loadOutlineProjection,loadOutlineStarters} from './pathway-factory/outline-starters.mjs';

const clone=structuredClone,digest=body=>createHash('sha256').update(body).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const projectionPath='content/plan-starter-manifests/example-business.json';

function fixture(unit='semester'){
 const sources=[
  {id:'example-degree',url:'https://catalog.example.edu/business/',capture:'content/source-captures/example-degree.txt',checkedOn:'2026-12-04',kind:'university'},
  {id:'example-policy',url:'https://catalog.example.edu/transfer/',capture:'content/source-captures/example-policy.txt',checkedOn:'2026-12-03',kind:'university'}
 ];
 const school={id:'example',name:'Example University',creditSystem:unit,sources};
 const program={modelId:'curriculum-example-business',title:'Business, B.S.',catalog:'2026–2027',level:'bachelor',modalities:['online'],creditSystem:unit,totalCredits:15,modelSourceIds:sources.map(source=>source.id),modelFields:{catalogIdentity:{sourceId:'example-degree',sourceUrl:sources[0].url},policyEvidence:{externalMaxCredits:{value:12,creditSystem:unit,sourceIds:['example-policy']},institutionMinCredits:{value:3,creditSystem:unit,sourceIds:['example-policy']}}},requirements:[
  {id:'english',code:'ENG-101',title:'English Composition',credits:3,sourceIds:['example-degree']},
  {id:'science-one',code:'BIO-101',title:'Featured Biology choice',credits:3,sourceIds:['example-degree']},
  {id:'science-two',code:'CHEM-101',title:'Featured Chemistry choice',credits:3,sourceIds:['example-degree']},
  {id:'capstone',code:'BUS-401',title:'Business Capstone',credits:3,upper:true,institutionalOnly:true,sourceIds:['example-degree']},
  {id:'outside-area',title:'Outside business elective',credits:3,upper:true,transferRequired:true,sourceIds:['example-degree']}
 ]};
 const document={kind:'reviewed-plan-starter-projection',version:1,id:'seed-example-business',review:{status:'reviewed',checkedOn:'2026-12-05',by:'Synthetic test review'},modality:'online',sourceId:'example-degree',policyFields:['externalMaxCredits','institutionMinCredits'],details:'Synthetic complete requirements, without course selections.',requirements:[
  {id:'english',kind:'mandatory-course',sourceRequirementIds:['english'],title:'English Composition',section:'General education',sourceId:'example-degree'},
  {id:'science',kind:'choice-block',sourceRequirementIds:['science-one','science-two'],title:'Science choices',section:'General education',sourceId:'example-degree',details:'Choose eligible courses; featured examples are not mandatory.'},
  {id:'capstone',kind:'mandatory-course',sourceRequirementIds:['capstone'],title:'Business Capstone',section:'Business major',sourceId:'example-degree'},
  {id:'outside-area',kind:'choice-block',sourceRequirementIds:['outside-area'],title:'Outside business elective',section:'Business major',sourceId:'example-degree'}
 ]};
 return{document,program,school,sources};
}

async function withRetainedFixture(run){
 const root=await mkdtemp(join(tmpdir(),'degreesteps-outline-test-'));
 const input=fixture();
 const put=async(path,body)=>{await mkdir(dirname(join(root,path)),{recursive:true});await writeFile(join(root,path),body);};
 const persist=async()=>{
  input.document.sources=clone(input.sources);
  const programPath='content/pathway-kits/example/programs/business.json',schoolPath='content/pathway-kits/example/school.json';
  for(const [key,path,value]of [['program',programPath,input.program],['school',schoolPath,input.school]]){const body=json(value);await put(path,body);input.document[key]={path,sha256:digest(body)};}
  await put(projectionPath,json(input.document));
 };
 try{
  for(const source of input.sources){const body='Synthetic official fixture for '+source.id+'.\n';source.sha256=digest(body);await put(source.capture,body);await put(source.capture.replace(/\.txt$/,'.json'),json({url:source.url,sha256:source.sha256,status:200,fetchedAt:source.checkedOn+'T12:00:00.000Z'}));}
  await persist();await run({...input,root,put,persist});
 }finally{await rm(root,{recursive:true,force:true});}
}

test('a full outline preserves quantities, mandatory identities and restrictions without selecting or approving courses',()=>{
 const input=fixture(),before=json(input),{snapshot}=projectOutline(input.document,input);
 assert.equal(snapshot.totalCredits,15);assert.equal(snapshot.requirements.reduce((sum,row)=>sum+row.credits,0),15);
 assert.equal(snapshot.requirements[0].code,'ENG-101');assert.equal(snapshot.requirements[1].credits,6);assert.equal(snapshot.requirements[1].code,undefined);
 assert.equal(snapshot.requirements[2].code,'BUS-401');assert.equal(snapshot.requirements[2].requiredAtUniversity,true);assert.equal(snapshot.requirements[2].upperLevel,true);
 assert.equal(snapshot.requirements[3].transferRequired,true);assert.equal(snapshot.requirements[3].requiredAtUniversity,false);
 assert.deepEqual(snapshot.choices,[]);assert.equal(snapshot.policies.externalMaxCredits.value,12);assert.equal(snapshot.policies.externalMaxCredits.sourceUrl,input.sources[1].url);
 const entry=Starter.createEntry(snapshot,{id:'student-audit-synthetic-check'});
 assert.equal(entry.model.completeExecutablePathway,false);assert.equal(entry.model.auditProvenance.independentlyVerified,false);assert(entry.model.requirements.every(row=>row.options.length===0&&row.starterChoices.length===0));
 assert.equal(json(input),before,'A projection cannot rewrite canonical evidence or requirement quantities');
});

test('incomplete ledgers and dropped, duplicated or unknown source allocations are rejected',()=>{
 for(const mutate of [
  input=>{input.program.totalCredits=18;},
  input=>{input.document.requirements.pop();},
  input=>{input.document.requirements[1].sourceRequirementIds.push('science-one');},
  input=>{input.document.requirements[1].sourceRequirementIds.push('missing-course');},
  input=>{input.program.requirements[1].credits=0;},
  input=>{input.program.requirements[1].id='english';}
 ]){const input=fixture();mutate(input);assert.throws(()=>projectOutline(input.document,input));}
});

test('mandatory rows retain a single canonical code; choice blocks cannot expose selected baseline codes',()=>{
 const input=fixture();input.document.requirements[1].code='FAKE-999';
 const choice=projectOutline(input.document,input).snapshot.requirements[1];assert.equal(choice.code,undefined);
 input.document.requirements[1].kind='mandatory-course';assert.throws(()=>projectOutline(input.document,input),/one original course identity/);
 const noCode=fixture();noCode.document.requirements[3].kind='mandatory-course';assert.throws(()=>projectOutline(noCode.document,noCode),/one original course identity/);
});

test('a category cannot erase institutional-only or transfer-required restrictions by merging unlike rows',()=>{
 for(const [selected,removed]of [[['science-one','science-two','capstone'],'capstone'],[['science-one','science-two','outside-area'],'outside-area']]){
  const input=fixture();input.document.requirements[1].sourceRequirementIds=selected;input.document.requirements=input.document.requirements.filter(row=>row.id!==removed);
  assert.throws(()=>projectOutline(input.document,input),/Split requirements/);
 }
 const conflicting=fixture();conflicting.program.requirements[4].institutionalOnly=true;assert.throws(()=>projectOutline(conflicting.document,conflicting),/both institutional and transfer/);
});

test('selected upper-level examples cannot create an upper-level choice restriction without explicit source review',()=>{
 const input=fixture();input.program.requirements[1].upper=true;
 assert.equal(projectOutline(input.document,input).snapshot.requirements[1].upperLevel,false);
 input.document.requirements[1].upperLevel=true;assert.throws(()=>projectOutline(input.document,input),/cannot borrow lower-level/);
 input.program.requirements[2].upper=true;delete input.document.requirements[1].upperLevel;
 assert.equal(projectOutline(input.document,input).snapshot.requirements[1].upperLevel,false,'All-upper example selections still do not establish an all-upper requirement');
 input.document.requirements[1].upperLevel=true;assert.equal(projectOutline(input.document,input).snapshot.requirements[1].upperLevel,true);
 input.document.requirements[1].upperLevel='true';assert.throws(()=>projectOutline(input.document,input),/reviewed level must be boolean/);
});

test('quarter and competency units are preserved, including school-level unit inheritance',()=>{
 for(const unit of ['semester','quarter','competency-unit']){
  const input=fixture(unit);assert.equal(projectOutline(input.document,input).snapshot.creditSystem,unit);
  delete input.program.creditSystem;const snapshot=projectOutline(input.document,input).snapshot;assert.equal(snapshot.creditSystem,unit);assert.equal(snapshot.totalCredits,15);
 }
 const input=fixture();input.program.creditSystem='hours';assert.throws(()=>projectOutline(input.document,input),/original academic units/);
});

test('policies require exact retained evidence, compatible units and existing numeric facts',()=>{
 for(const mutate of [
  input=>{input.program.modelFields.policyEvidence.externalMaxCredits.sourceIds=['unretained'];},
  input=>{input.program.modelFields.policyEvidence.externalMaxCredits.sourceIds=[];},
  input=>{input.program.modelFields.policyEvidence.externalMaxCredits.creditSystem='quarter';},
  input=>{input.program.modelFields.policyEvidence.externalMaxCredits.value=null;},
  input=>{input.document.policyFields.push('missingPolicy');},
  input=>{input.document.policyFields.push('externalMaxCredits');},
  input=>{input.sources[1].checkedOn='2026-12-06';}
 ]){const input=fixture();mutate(input);assert.throws(()=>projectOutline(input.document,input));}
});

test('the four-year institution inclusion policy preserves booleans and rejects coerced values or missing evidence',()=>{
 const field='fourYearInstitutionMinimumIncludesReceivingInstitution';
 for(const value of [true,false]){
  const input=fixture();input.document.policyFields.push(field);input.program.modelFields.policyEvidence[field]={value,sourceIds:['example-policy']};
  const snapshot=projectOutline(input.document,input).snapshot;assert.equal(snapshot.policies[field].value,value);
  assert.equal(Starter.createEntry(snapshot,{id:'student-audit-typed-policy'}).model[field],value);
 }
 for(const value of [1,0,'true','false',null,undefined]){
  const input=fixture();input.document.policyFields.push(field);input.program.modelFields.policyEvidence[field]={value,sourceIds:['example-policy']};
  assert.throws(()=>projectOutline(input.document,input),/source-bound typed policies/);
 }
 const missing=fixture();missing.document.policyFields.push(field);missing.program.modelFields.policyEvidence[field]={value:true,sourceIds:[]};assert.throws(()=>projectOutline(missing.document,missing),/requires its reviewed source/);
 const numeric=fixture();numeric.program.modelFields.policyEvidence.externalMaxCredits.value=true;assert.throws(()=>projectOutline(numeric.document,numeric),/source-bound typed policies/);
});

test('editorial review, source identity and canonical delivery cannot be fabricated by a projection',()=>{
 for(const mutate of [
  input=>{input.document.review.status='draft';},
  input=>{input.document.review.checkedOn='2026-02-30';},
  input=>{input.document.modality='campus';},
  input=>{input.document.sourceId='unretained';},
  input=>{input.document.requirements[0].sourceId='unretained';},
  input=>{input.sources.push(clone(input.sources[0]));},
  input=>{input.document.id='ready-example';}
 ]){const input=fixture();mutate(input);assert.throws(()=>projectOutline(input.document,input));}
});

test('school-wide sources cannot replace the exact degree or support an unrelated requirement',()=>{
 const input=fixture(),unrelated={id:'example-another-degree',url:'https://catalog.example.edu/unrelated/',checkedOn:'2026-12-01',kind:'university'};
 input.sources.push(unrelated);input.school.sources=input.sources;
 const primary=clone(input);primary.document.sourceId='example-policy';assert.throws(()=>projectOutline(primary.document,primary),/exact receiving degree\/catalog identity/);
 input.document.requirements[0].sourceId=unrelated.id;assert.throws(()=>projectOutline(input.document,input),/Unbound official source in this degree/);
 const policy=fixture();policy.sources=policy.sources.filter(source=>source.id!=='example-policy');assert.throws(()=>projectOutline(policy.document,policy),/Unbound official source in this degree/);
});

test('the local loader binds canonical files, official bodies and sidecar receipts to the original dated source',async()=>{
 await withRetainedFixture(async input=>{
  const result=await loadOutlineProjection(projectionPath,{root:input.root});assert.equal(result.id,input.document.id);assert.equal(result.snapshot.sourceUrl,input.sources[0].url);assert.deepEqual(result.snapshot.choices,[]);
  const all=await loadOutlineStarters({root:input.root});assert.equal(all.length,1);assert.deepEqual(all[0],result);
 });
});

test('changed program, school and official capture bodies cannot use stale hash bindings',async()=>{
 for(const target of ['program','school','capture'])await withRetainedFixture(async input=>{
  const path=target==='capture'?input.sources[0].capture:input.document[target].path;
  await input.put(path,(await readFile(join(input.root,path),'utf8'))+'\n');
  await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}),/changed/);
 });
});

test('sidecar receipts cannot substitute another URL or hash',async()=>{
 for(const patch of [{url:'https://catalog.example.edu/another-degree/'},{sha256:'0'.repeat(64)}])await withRetainedFixture(async input=>{
  const path=input.sources[0].capture.replace(/\.txt$/,'.json'),receipt=JSON.parse(await readFile(join(input.root,path),'utf8'));
  await input.put(path,json({...receipt,...patch}));await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}));
 });
});

test('older canonical sources may omit a duplicate hash while the projection, captured body and receipt stay strictly bound',async()=>{
 await withRetainedFixture(async input=>{
  const sourceHash=input.sources[0].sha256;delete input.school.sources[0].sha256;await input.persist();
  input.document.sources[0].sha256=sourceHash;await input.put(projectionPath,json(input.document));
  const result=await loadOutlineProjection(projectionPath,{root:input.root});assert.equal(result.snapshot.sourceUrl,input.sources[0].url);
  const path=input.sources[0].capture;await input.put(path,'A changed body cannot reuse an older receipt.\n');
  await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}),/Immutable official body changed/);
 });
});

test('error pages and receipts without a successful HTTP retrieval cannot establish official degree evidence',async()=>{
 for(const status of [403,404,500,undefined])await withRetainedFixture(async input=>{
  const path=input.sources[0].capture.replace(/\.txt$/,'.json'),receipt=JSON.parse(await readFile(join(input.root,path),'utf8'));
  await input.put(path,json({...receipt,status}));await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}),/unsuccessful source retrieval/);
 });
});

test('retained source URLs, hashes, dates, authority and school scope must match canonical facts',async()=>{
 for(const mutate of [
  input=>{input.document.sources[0].url='https://catalog.example.edu/another-degree/';},
  input=>{input.document.sources[0].sha256='0'.repeat(64);},
  input=>{input.document.sources[0].checkedOn='2026-12-05';},
  input=>{input.document.sources[0].id='unretained';},
  input=>{input.document.program.path='content/pathway-kits/another/programs/business.json';}
 ])await withRetainedFixture(async input=>{
  mutate(input);await input.put(projectionPath,json(input.document));await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}));
 });
 for(const mutate of [
  input=>{input.school.sources[0].kind='provider';},
  input=>{input.program.modelId='curriculum-another-business';},
  input=>{input.school.id='another';}
 ])await withRetainedFixture(async input=>{
  mutate(input);await input.persist();await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}));
 });
});

test('local paths cannot escape the content evidence roots',async()=>{
 for(const path of ['/tmp/outline.json','content/plan-starter-manifests/../outside.json','content/plan-starter-manifests\\outside.json'])await assert.rejects(loadOutlineProjection(path),/Local outline projection path/);
 await withRetainedFixture(async input=>{input.document.program.path='content/pathway-kits/example/../../../outside.json';await input.put(projectionPath,json(input.document));await assert.rejects(loadOutlineProjection(projectionPath,{root:input.root}),/Pinned canonical source/);});
});

test('duplicate public identities or degree/catalog/delivery scopes cannot enter the outline roster',async()=>{
 for(const duplicateIdentity of [true,false])await withRetainedFixture(async input=>{
  const duplicate=clone(input.document);if(!duplicateIdentity)duplicate.id='seed-example-alternative-title';
  await input.put('content/plan-starter-manifests/duplicate.json',json(duplicate));
  await assert.rejects(loadOutlineStarters({root:input.root}),duplicateIdentity?/Duplicate editorial starter identities/:/Duplicate degree\/catalog\/delivery outline/);
 });
});
