import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Planner from '../dist/planner.js';
import Guide from '../dist/guide-engine.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
import {applyLibertyExpandedBaselineReview} from './liberty-expanded-baseline-review.mjs';
import {applyLibertyHumanServicesStudyReview,libertyHumanServicesStudyReview as review} from './liberty-human-services-study-review.mjs';

const document=JSON.parse(await readFile(new URL('../dist/data/curricula/liberty.json',import.meta.url),'utf8'));
const authored=JSON.parse(await readFile(new URL('../content/pathway-kits/liberty/programs/human-services-bs-online.json',import.meta.url),'utf8'));
const model=()=>{
  const value=structuredClone(document.models.find(model=>model.id==='curriculum-liberty-human-services-bs-online'));
  // Restore the authored choices on the executable ledger. Keep university
  // fallbacks and the legacy CLI option but undo the later LES and Study joins.
  const policy=value.degreeCreditBalancePolicy;
  assert.equal(policy.reviewId,'liberty-cli-placements-2026-12-13-human-services-bs-online');
  const [equivalence]=policy.equivalencies;
  const theology=value.requirements.find(row=>row.id===equivalence.requirementId);
  theology.options=theology.options.filter(option=>option.id!==equivalence.options[0].optionId);
  value.requirements=value.requirements.filter(row=>!policy.balanceRequirementIds.includes(row.id));
  value.unresolved=value.unresolved.filter(note=>note.id!==policy.reviewId+':personal-academic-route');
  delete value.degreeCreditBalancePolicy;
  value.reviewedBaselineChoices=structuredClone(authored.modelFields.reviewedBaselineChoices);
  for(const target of review.targets){
    const placement=review.placements.find(row=>row.id===target.placementId),row=value.requirements.find(row=>row.id===placement.requirementId);
    row.options=row.options.filter(option=>option.id!==target.newOptionId);
  }
  value.reviewedSourceProjectionIds=(value.reviewedSourceProjectionIds||[]).filter(id=>id!==review.id);
  return value;
};
const preferences=model=>({providers:[...new Set(model.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),priority:'transfer',allowConditional:false,completed:[],optionSelections:structuredClone(model.reviewedBaselineChoices.optionSelections)});

test('the retained, independently reviewed Study award replaces one university elective in a complete strict-published plan',()=>{
  const original=applyLibertyExpandedBaselineReview(model()),snapshot=JSON.stringify(original),before=Planner.generate(original,preferences(original));
  const changed=applyLibertyHumanServicesStudyReview(original),after=Planner.generate(changed,preferences(changed));
  assert.equal(JSON.stringify(original),snapshot);assert.deepEqual(applyLibertyHumanServicesStudyReview(changed),changed);
  assert.deepEqual([before.totals.external,before.totals.institutional,before.totals.accounted],[60,60,120]);
  assert.deepEqual([after.totals.external,after.totals.institutional,after.totals.accounted],[63,57,120]);
  assert.equal(after.validation.academicCountsValid,true);assert.equal(after.validation.policyChecksComplete,true);
  assert.equal(after.rows.filter(row=>row.option?.code==='SDCM-0134').length,1);
  const option=after.rows.find(row=>row.option?.code==='SDCM-0134').option;
  assert.equal(option.sourceCredits,3);assert.equal(option.sourceCreditSystem,'semester');assert.equal(option.sourceUpper,true);
  assert.equal(option.courseVersion,'3');assert.equal(option.recommendationStart,'2023-07-01');assert.equal(option.recommendationEnd,'2027-01-31');
  assert.equal(option.providerCoursePassingPercent,70);assert.equal(option.evidence,'published');
  assert.deepEqual(option.sourceCreditVerification,{credits:3,creditSystem:'semester',sourceIds:review.identities[0].sourceIds});
  assert(after.rows.every(row=>row.status==='planned'&&row.option?.evidence==='published'));
  const route={id:changed.catalogParentId,modelId:changed.id,school:changed.school,level:'bachelor',modalities:['online']};
  const quality=assessPathwayQuality({model:changed,plan:after,route,asOf:review.checkedOn});assert.equal(quality.publication.ready,true);
  for(const requirement of original.requirements){const next=changed.requirements.find(row=>row.id===requirement.id);for(const old of requirement.options)assert.deepEqual(next.options.find(option=>option.id===old.id),old,'Earlier versions and university fallbacks stay available.');}
});

test('the scoped review cannot certify another degree, a different placement or changed source facts',()=>{
  const original=model();for(const change of [input=>{input.id='another-degree';},input=>{input.catalogYear='2025-2026';},input=>{input.format='Residential';}]){const input=structuredClone(original);change(input);assert.deepEqual(applyLibertyHumanServicesStudyReview(input),input);}
  for(const change of [
    input=>{input.requirements.find(row=>row.id==='human-services-psychology-elective').allowedPrefixes=[];},
    input=>{input.requirements.find(row=>row.id==='human-services-psychology-elective').maximumCourseLevel=200;},
    input=>{input.requirements.find(row=>row.id==='human-services-psychology-elective').options.find(option=>option.id==='liberty-named-study-com-sdcm-0134-psyc-316').sourceCredits=4;}
  ]){const input=structuredClone(original);change(input);assert.throws(()=>applyLibertyHumanServicesStudyReview(input));}
  const tampered=structuredClone(review);tampered.identities[0].sourceCredits=4;assert.throws(()=>applyLibertyHumanServicesStudyReview(original,tampered));
});

test('known current Study records use the reviewed option and cannot bypass its grade through a legacy candidate',()=>{
  const original=applyLibertyExpandedBaselineReview(model());
  // Reconstruct the unreviewed input when a previously generated option is present.
  for(const target of review.targets)for(const row of original.requirements)row.options=row.options.filter(option=>option.id!==target.newOptionId);
  const changed=applyLibertyHumanServicesStudyReview(original),target=review.targets[0],placement=review.placements.find(row=>row.id===target.placementId);
  const record={id:'study-v3-earned',provider:'Study.com',code:'SDCM-0134',courseVersion:'3',title:'Psychology 301',credits:3,creditSystem:'semester',status:'earned',completedOn:'2026-11-28',grade:'C',score:70,evaluations:[]};
  const selected=Guide.matchInventory(changed,[record]).completed.find(row=>row.requirementId===placement.requirementId);
  assert(selected);assert.equal(selected.optionId,target.newOptionId);assert.equal(selected.status,'reported');
  for(const patch of [{score:69},{grade:'D'}]){
    const records=[{...record,...patch}],snapshot=JSON.stringify(records),matched=Guide.matchInventory(changed,records);
    assert.equal(JSON.stringify(records),snapshot);assert(!matched.completed.some(row=>row.requirementId===placement.requirementId));
  }
  const historical={...record,courseVersion:'2',completedOn:'2022-11-28',evaluations:[{programId:changed.id,requirementId:placement.requirementId,optionId:target.fromOptionId,status:'confirmed'}]},records=[historical],snapshot=JSON.stringify(records),matched=Guide.matchInventory(changed,records);
  assert.equal(JSON.stringify(records),snapshot);assert.equal(matched.completed.find(row=>row.requirementId===placement.requirementId)?.optionId,target.fromOptionId);
});
