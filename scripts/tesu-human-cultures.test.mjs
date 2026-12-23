import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {assertHumanCultures,cultures} from './tesu-human-cultures.mjs';
import {hasReviewedCourseEligibility} from './pathway-quality.mjs';
import View from '../dist/course-plan-view.js';
import Planner from '../dist/planner.js';

const read=path=>JSON.parse(readFileSync(new URL('../dist/'+path,import.meta.url)));
const models=read('data/curriculum-registry.json').models.filter(m=>m.id.startsWith('curriculum-tesu-')).map(({path,id})=>read(path).models.find(m=>m.id===id));
const reviewed=models.filter(model=>cultures.models.some(scope=>scope.modelId===model.id));
const options={providers:['Sophia'],priority:'transfer',allowConditional:false,completed:[]};

test('TESU independently classifies each exact Sophia award with no duplicate receiving award or provider approval',()=>{
 assert.equal(reviewed.length,9);
 assert.equal(cultures.placements.length,25);
 for(const model of models){
  assertHumanCultures(model);
  for(const row of model.requirements)for(const course of row.options.filter(o=>o.coursePlacementReviewId===cultures.id)){
   assert.equal(hasReviewedCourseEligibility(model,row,course,{asOf:cultures.checkedOn}),true);
   assert.equal(course.courseEligibilityResolution.individualApproval,false);
   assert.notEqual(course.receivingCode,row.code);
   assert.equal(course.mappingEvidence.receivingCode,course.receivingCode);
   assert.equal(course.eligibilityReview.fullyApproved,false);
   assert.equal(course.creditOrigin,'alternative');
   assert.equal(course.sourceCreditStatus,'verified');
   assert.equal(row.id,course.code==='SOPH-0057'?'fil1100':'soc2100');
   assert.equal(({ 'SOPH-0057':'SPA-1010','SOPH-0090':'CRJ-1020','SOPH-0084':'SOC-2910' })[course.code],course.receivingCode);
  }
 }
 const english=reviewed.find(m=>m.id.endsWith('ba-english'));
 assert(!english.requirements.find(r=>r.id==='soc2100').options.some(o=>o.receivingCode==='SOC-2910'));
});

test('TESU plans gain three or six semester credits while previous course selections still reproduce the earlier allocation',()=>{
 for(const model of reviewed){
  const previous=structuredClone(model);
  for(const row of previous.requirements)row.options=row.options.filter(o=>o.coursePlacementReviewId!==cultures.id);
  const old=Planner.generate(previous,options),plan=Planner.generate(model,options);
  const slots=model.id.endsWith('ba-liberal-studies')?1:2;
  assert.equal(plan.totals.external,old.totals.external+slots*3,model.id);
  assert.equal(plan.totals.accounted,120);
  assert.equal(plan.totals.confirmed,0);
  assert.equal(plan.validation.academicCountsValid,true);
  const used=plan.rows.filter(r=>r.option?.coursePlacementReviewId===cultures.id);
  assert.equal(used.length,slots);
  for(const row of used)assert.equal(plan.rows.filter(r=>r.option?.receivingCode===row.option.receivingCode).length,1);
  const saved=Object.fromEntries(old.rows.filter(r=>r.option).map(r=>[r.requirementId,r.option.id]));
  const exact=Planner.generate(model,{...options,optionSelections:saved});
  assert.deepEqual(exact.rows.map(r=>r.option?.id),old.rows.map(r=>r.option?.id));
  assert.equal(exact.totals.external,old.totals.external);
 }
});

test('TESU category placements reject missing rows and changes to discipline, credit, identity, source or version',()=>{
 const model=reviewed[0];
 for(const mutate of [
  (r,o)=>r.options.splice(r.options.indexOf(o),1),
  (r,o)=>{r.group='scientific';},
  (r,o)=>{o.credits=6;},
  (r,o)=>{o.sourceCreditSystem='quarter';},
  (r,o)=>{o.receivingCode=r.code;},
  (r,o)=>{o.courseVersion++;},
  (r,o)=>{o.degreePlacementEvidence.credits=6;},
  (r,o)=>{o.degreePlacementEvidence.creditSystem='quarter';},
  (r,o)=>{o.degreePlacementEvidence.modality='campus';},
  (r,o)=>{o.degreePlacementEvidence.catalogYear='2027';},
  (r,o)=>{o.degreePlacementEvidence.sourceIds=[];},
  (r,o)=>{o.mappingEvidence.individualApproval=true;},
  (r,o)=>{o.eligibilityReview.providerReviewPending=false;}
 ]){
  const changed=structuredClone(model),r=changed.requirements.find(r=>r.id==='fil1100');
  mutate(r,r.options.find(o=>o.coursePlacementReviewId===cultures.id));
  assert.throws(()=>assertHumanCultures(changed));
 }
});

test('TESU discipline evidence must retain its university identity and captured content hash',()=>{
 for(const [key,value] of [['kind','provider'],['sourceContentHash','0'.repeat(64)]]){
  const changed=structuredClone(reviewed[0]);
  const id=cultures.placements.find(p=>p.modelId===changed.id).primarySourceIds[0];
  changed.sources.find(s=>s.id===id)[key]=value;
  assert.throws(()=>assertHumanCultures(changed));
 }
});

test('the public plan and worksheet show the actual receiving course for each reviewed category choice',()=>{
 for(const program of reviewed){
  const plan=Planner.generate(program,options);
  const snapshot=JSON.stringify(plan);
  const view=View.build({program,plan,state:{learning:[]},match:{completed:[]}});
  for(const row of plan.rows.filter(r=>r.option?.coursePlacementReviewId===cultures.id)){
   const requirement=program.requirements.find(q=>q.id===row.requirementId);
   const entry=view.groups.transfer.find(e=>e.requirementId===row.requirementId);
   assert.equal(entry.requirements[0].code,row.option.receivingCode);
   assert.equal(entry.requirements[0].title,requirement.categoryLabel);
   assert.notEqual(entry.requirements[0].code,requirement.featuredCourseCode);
   assert(entry.sourceIds.includes(row.option.mappingEvidence.sourceIds[0]));
   const invalid=structuredClone(row);
   invalid.option.degreePlacementEvidence.requirementId='unrelated';
   assert.equal(View.displayRequirementCode(program,requirement,invalid),'');
  }
  assert.equal(JSON.stringify(plan),snapshot);
 }
});
