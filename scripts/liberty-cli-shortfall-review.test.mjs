import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import Planner from '../dist/planner.js';
import Guide from '../dist/guide-engine.js';
import CoursePlanView from '../dist/course-plan-view.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
import {loadKit,resolveKitDir} from './pathway-factory/lib.mjs';
import {compileProgram,compileKit} from './pathway-factory/compile.mjs';
import {migrate} from './pathway-factory/migrate-liberty.mjs';
import {applyLibertyHistoryGeographyReview} from './liberty-history-geography-review.mjs';
import {
  applyLibertyCLIShortfallReview as apply,
  validateLibertyCLIShortfallReview as validate,
  validateLibertyCLIShortfallCaptures as validateCaptures,
  libertyCLIShortfallReview as review,
  libertyCLIHistoryShortfallReview as historyReview
} from './liberty-cli-shortfall-review.mjs';

const root=resolve(import.meta.dirname,'..'),target=review.targets[0],clone=structuredClone;
const document=JSON.parse(await readFile(resolve(root,'dist/data/curricula/liberty.json'),'utf8'));
const registry=JSON.parse(await readFile(resolve(root,'dist/data/curriculum-registry.json'),'utf8'));

// Restore only this additive stage's changed choice after regeneration. The
// unchanged native option and the other reviewed selections stay available.
function originalModel(){
  const model=clone(document.models.find(row=>row.id===target.modelId));
  if(model.degreeCreditBalancePolicy?.reviewId===review.id)delete model.degreeCreditBalancePolicy;
  model.requirements=model.requirements.filter(row=>row.id!==target.balance.requirementId);
  for(const row of model.requirements)row.options=row.options.filter(option=>option.id!==target.newOptionId);
  model.unresolved=(model.unresolved||[]).filter(note=>note.id!==review.id+':personal-academic-route');
  const native=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.provider==='University');
  model.reviewedBaselineChoices={...model.reviewedBaselineChoices,optionSelections:{...model.reviewedBaselineChoices.optionSelections,[target.requirementId]:native.id}};
  return model;
}
// Feasibility and persistence are checked here; optimum-search proofs belong
// to the separate maximization suite and are not inferred from this witness.
const preferences=model=>({providers:[...new Set(model.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),priority:'transfer',allowConditional:false,completed:[],optimizationNodeBudget:0,optionSelections:clone(model.reviewedBaselineChoices.optionSelections)});
const chosen=(plan,id)=>plan.rows.find(row=>row.requirementId===id);
const quality=(model,plan,asOf=review.checkedOn)=>assessPathwayQuality({model,plan,asOf,route:{id:registry.models.find(row=>row.id===model.id).routeIds[0],modelId:model.id,school:model.school,level:model.level,modalities:['online']}});
const resign=value=>{value.proofSha256=createHash('sha256').update(JSON.stringify(Object.fromEntries(['references','retention','sources','targets'].map(key=>[key,value[key]])))).digest('hex');return value;};

test('the real LES choice adds three outside credits and one named university credit, retaining exactly 120',()=>{
  const original=originalModel(),snapshot=JSON.stringify(original),before=Planner.generate(original,preferences(original));
  const model=apply(original),input=preferences(model),inputSnapshot=JSON.stringify(input),after=Planner.generate(model,input);
  assert(Planner.creditBalancePolicy(model),'The intact reviewed real policy must validate.');
  assert.equal(JSON.stringify(original),snapshot);assert.equal(JSON.stringify(input),inputSnapshot);assert.deepEqual(apply(model),model);
  assert.deepEqual([before.totals.external,before.totals.institutional,before.totals.accounted],[78,42,120]);
  assert.deepEqual([after.totals.external,after.totals.institutional,after.totals.accounted,after.totals.upper,after.totals.majorInstitutional],[81,39,120,51,27]);
  assert.equal(after.validation.academicCountsValid,true);assert.equal(after.validation.policyChecksComplete,true);assert.equal(quality(model,after).publication.ready,true);
  assert.equal(after.totals.confirmed,0);assert.equal(after.totals.reported,0);assert.equal(after.totals.planned,120);
  assert(after.rows.every(row=>row.status==='planned'&&row.option?.evidence==='published'));
  const source=chosen(after,target.requirementId),balance=chosen(after,target.balance.requirementId);
  assert.equal(source.option.id,target.newOptionId);assert.equal(source.credits,3);assert.equal(source.nativeRequirementCredits,4);
  assert.equal(source.option.sourceCredits,3);assert.equal(source.option.sourceCreditSystem,'semester');assert.equal(source.option.universityMapRecord.credits,4);
  assert.deepEqual(source.option.mappingEvidence,{schoolName:model.school,programName:model.title,modelId:model.id,level:'bachelor',modality:'online',catalogYear:target.catalogYear,provider:source.option.provider,providerCourseCode:source.option.code,receivingCode:source.option.receivingCode,credits:3,creditSystem:'semester',creditOrigin:source.option.creditOrigin,sourceIds:source.option.sourceIds});
  assert.equal(source.option.minimumTransferGrade,'C-');assert.equal(source.option.minScore,70);
  assert(target.gradeCriterion.sourceIds.every(id=>source.option.minimumTransferGradeSourceIds.includes(id)&&source.option.minScoreSourceIds.includes(id)));
  assert.equal(source.option.eligibilityReview.academicRoute.kind,'les-transfer-only');assert.equal(source.option.eligibilityReview.academicRoute.freeCdsStudyAwardsAcademicCredit,false);
  assert.equal(balance.credits,1);assert.equal(balance.option.code,'INFT 151');assert.equal(balance.option.provider,'University');assert.equal(balance.creditBalanceDerived,true);
  assert.equal(after.rows.filter(row=>row.option?.code.replace(/\s/g,'')==='INFT151').length,1);
  assert(after.validation.personalTasks.some(task=>/MIN 100 before THE 101/.test(task.message)&&/70%/.test(task.message)));
  for(const requirement of original.requirements)for(const old of requirement.options)assert.deepEqual(model.requirements.find(row=>row.id===requirement.id).options.find(option=>option.id===old.id),old);
});

test('the real school migration preserves the canonical three-credit evidence and raw four-credit map on reapplication',async()=>{
  const kit=await loadKit(resolveKitDir('liberty')),fresh=await migrate();
  const program=fresh.programs.find(row=>row.modelId===target.modelId);assert(program,'The actual school migration must include the reviewed target.');
  const migrated=compileProgram({...kit,...fresh},program),snapshot=JSON.stringify(migrated);
  const before=migrated.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.newOptionId);
  const historical=clone(migrated.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.fromOptionId));
  assert(before?.mappingEvidence,'The first scoped application must already declare its canonical mapping metadata.');
  assert.equal(before.mappingEvidence.modelId,target.modelId);assert.equal(before.mappingEvidence.catalogYear,target.catalogYear);assert.equal(before.mappingEvidence.modality,'online');
  assert.equal(before.mappingEvidence.credits,3);assert.equal(before.sourceCredits,3);assert.equal(before.universityMapRecord.credits,4);
  assert.deepEqual(before.mappingEvidence.sourceIds,before.sourceIds);
  const reapplied=apply(migrated);
  assert.equal(JSON.stringify(migrated),snapshot,'The migration input must remain unchanged.');
  assert.deepEqual(reapplied,migrated,'The complete model and exact option, including later factory metadata, must be idempotent.');
  assert.deepEqual(reapplied.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.fromOptionId),historical);
});

test('canonical mapping metadata conflicts still fail full option equality',()=>{
  for(const change of [
    evidence=>{evidence.modelId='another-program';},
    evidence=>{evidence.catalogYear='2025-2026';},
    evidence=>{evidence.modality='campus';},
    evidence=>{evidence.credits=4;},
    evidence=>{evidence.sourceIds=[];}
  ]){
    const model=apply(originalModel()),source=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.newOptionId);
    change(source.mappingEvidence);const snapshot=JSON.stringify(model);
    assert.throws(()=>apply(model),/Reviewed CLI option changed/);assert.equal(JSON.stringify(model),snapshot);
  }
});

test('the actual university selection has no top-up and historical four-credit CLI choices cannot be newly selected',()=>{
  const model=apply(originalModel()),input=preferences(model),theology=model.requirements.find(row=>row.id===target.requirementId);
  const native=theology.options.find(option=>option.provider==='University');
  const plan=Planner.generate(model,{...input,optionSelections:{...input.optionSelections,[theology.id]:native.id}});
  assert.equal(plan.validation.academicCountsValid,true);assert.deepEqual([plan.totals.external,plan.totals.institutional,plan.totals.accounted],[78,42,120]);
  const inactive=chosen(plan,target.balance.requirementId);assert.equal(inactive.credits,0);assert.equal(inactive.option,null);
  assert(!CoursePlanView.visibleRows({program:model,plan}).some(row=>row.requirementId===target.balance.requirementId));
  assert(!Planner.availableOptions(model,theology.id,{...input,allowConditional:true}).some(option=>option.id===target.fromOptionId));
  const requested=Planner.generate(model,{...input,allowConditional:true,optionSelections:{...input.optionSelections,[theology.id]:target.fromOptionId}});
  assert(requested.setupIssues.some(issue=>issue.code==='invalid_selection'&&issue.requirementId===theology.id));
});

test('the verified content substitution has a school-listed label without claiming a personal award',()=>{
  const model=apply(originalModel()),plan=Planner.generate(model,preferences(model)),before=JSON.stringify({model,plan});
  const entry=draft=>Object.values(CoursePlanView.build(draft).groups).flat().find(row=>row.requirementId===target.requirementId);
  assert.equal(entry({program:model,plan}).evidenceLabel,'School-listed match');
  assert.equal(entry({program:model,plan}).credits,3);assert.equal(entry({program:model,plan}).status,'planned');
  assert.equal(JSON.stringify({model,plan}),before);
  for(const change of [
    draft=>{draft.program.degreeCreditBalancePolicy.reviewedModelId='another-degree';},
    draft=>{draft.plan.rows.find(row=>row.requirementId===target.requirementId).option.sourceCredits=4;},
    draft=>{draft.plan.rows.find(row=>row.requirementId===target.requirementId).nativeRequirementCredits=3;}
  ]){
    const draft=clone({program:model,plan});change(draft);
    assert.equal(entry(draft).evidenceLabel,'Mapping needs review','An invalid credit exception must not acquire a school-listed label.');
  }
});

test('legacy reported and confirmed allocations keep the historical option and leave original records untouched',()=>{
  const model=apply(originalModel());
  for(const status of ['reported','confirmed']){
    const record={requirementId:target.requirementId,optionId:target.fromOptionId,provider:target.provider,sourceProvider:target.provider,code:'THE 101',credits:4,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',status,learningId:'legacy-the101',completedOn:'2025-04-09',grade:'B',privateNote:'Retain the original evaluation'};
    const input={...preferences(model),completed:[record]},snapshot=JSON.stringify(input),plan=Planner.generate(model,input),row=chosen(plan,target.requirementId);
    assert.equal(JSON.stringify(input),snapshot);assert.equal(row.option.id,target.fromOptionId);assert.equal(row.status,status);assert.equal(row.credits,4);
    assert.equal(row.priorLearning,true);assert.equal(chosen(plan,target.balance.requirementId).credits,0);
    assert(!plan.sequence.some(step=>step.requirementIds.includes(target.requirementId)),'Completed learning is not repurchased through the new choice.');
    assert.equal(plan.totals.accounted,120);
  }
});

test('actual earned LES records use the reviewed three-credit placement and enforce the transfer grade and score',()=>{
  const model=apply(originalModel());
  const record=extra=>({id:'earned-les-the101',provider:target.provider,code:'THE 101',title:'Christian Basics: Introduction to Christian Doctrine',credits:3,creditSystem:'semester',status:'earned',grade:'C-',score:70,completedOn:'2026-11-28',evaluations:[],...extra});
  for(const extra of [{grade:'D'},{grade:'D+'},{grade:'D−'},{score:69}]){
    const records=[record(extra)],snapshot=JSON.stringify(records),matched=Guide.matchInventory(model,records);
    assert.equal(JSON.stringify(records),snapshot);assert(!matched.completed.some(row=>row.requirementId===target.requirementId),'Known insufficient performance cannot fill THEO104.');
  }
  for(const grade of ['C-','C−']){
    const records=[record({grade})],snapshot=JSON.stringify(records),matched=Guide.matchInventory(model,records),placement=matched.completed.find(row=>row.requirementId===target.requirementId);
    assert.equal(JSON.stringify(records),snapshot);assert(placement,'A passing actual LES3record must not be hidden by the older four-credit candidate.');
    assert.equal(placement.optionId,target.newOptionId);assert.equal(placement.credits,3);assert.equal(placement.status,'reported');
    const plan=Planner.generate(model,{...preferences(model),completed:matched.completed});
    assert.equal(chosen(plan,target.requirementId).status,'reported');assert.equal(chosen(plan,target.requirementId).credits,3);
    assert.equal(chosen(plan,target.balance.requirementId).credits,1);assert.equal(plan.totals.accounted,120);
  }
});

test('saved provider selections and an explicit university pin outrank the new default',()=>{
  const model=apply(originalModel()),input=preferences(model),native=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.provider==='University');
  const withoutCLI={...input,providers:input.providers.filter(provider=>provider!==target.provider),optionSelections:{}};
  const none={...input,providers:[],optionSelections:{}};
  for(const settings of [withoutCLI,none]){
    const snapshot=JSON.stringify(settings),plan=Planner.generate(model,settings);
    assert.equal(JSON.stringify(settings),snapshot);assert.equal(chosen(plan,target.requirementId).option.provider,'University');assert.equal(chosen(plan,target.balance.requirementId).credits,0);
  }
  const pin={...input,optionSelections:{...input.optionSelections,[target.requirementId]:native.id}},snapshot=JSON.stringify(pin),plan=Planner.generate(model,pin);
  assert.equal(JSON.stringify(pin),snapshot);assert.equal(chosen(plan,target.requirementId).option.id,native.id);assert.equal(plan.totals.external,78);
});

test('CDS routes, invented source amounts, changed scope and missing elective room cannot activate this policy',()=>{
  const mutations=[
    model=>{chosenOption(model).eligibilityReview.academicRoute.kind='cds-institute-verification';},
    model=>{chosenOption(model).eligibilityReview.academicRoute.academicSchool='Christian Development School';},
    model=>{chosenOption(model).eligibilityReview.academicRoute.freeCdsStudyAwardsAcademicCredit=true;},
    model=>{chosenOption(model).sourceCredits=4;},
    model=>{chosenOption(model).sourceCreditSystem='quarter';},
    model=>{chosenOption(model).minimumTransferGrade='D';},
    model=>{chosenOption(model).minScore=60;},
    model=>{chosenOption(model).minimumTransferGradeSourceIds=[];},
    model=>{chosenOption(model).minScoreSourceIds=['missing-grade-source'];},
    model=>{chosenOption(model).minScoreSourceIds=[target.mapSourceId];},
    model=>{chosenOption(model).universityMapRecord.credits=3;},
    model=>{model.degreeCreditBalancePolicy.reviewedCatalog='2025-2026';},
    model=>{model.degreeCreditBalancePolicy.freeElectiveRange.maximum=33;},
    model=>{model.sources.find(source=>source.id===target.policySourceIds[0]).roles=[];},
    model=>{model.sources.find(source=>source.id===target.academicRoute.sourceIds[0]).url='https://example.com/route';}
  ];
  for(const change of mutations){const model=apply(originalModel());assert(Planner.creditBalancePolicy(model),'The intact policy must validate before its tamper check.');change(model);assert.equal(Planner.creditBalancePolicy(model),null,'Mutated source or criterion must invalidate the policy: '+change.toString());}
  function chosenOption(model){return model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.newOptionId);}
});

test('the writer does not apply to waiver variants and rejects conflicting original source facts without mutation',()=>{
  for(const patch of [{id:'another-model'},{format:'Residential'},{catalogYear:'2025-2026'},{appliedTransferWaiver:{minimumQualifyingTransferCredits:60}},{transferWaiverVariant:true},{auditProvenance:{status:'student-provided'}}]){
    const model=Object.assign(originalModel(),patch);assert.equal(apply(model),model);
  }
  for(const field of ['sourceCredits','sourceCreditSystem']){
    const model=originalModel(),old=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.fromOptionId);
    old[field]=field==='sourceCredits'?4:'quarter';const snapshot=JSON.stringify(model);assert.throws(()=>apply(model));assert.equal(JSON.stringify(model),snapshot);
  }
});

test('semantic review guards reject changed source and route claims even after their container digest is recomputed',()=>{
  for(const change of [
    value=>{value.targets[0].academicRoute.kind='cds-institute-verification';},
    value=>{value.targets[0].sourceCredits=4;},
    value=>{value.targets[0].rawReceivingMapCredits=3;},
    value=>{value.targets[0].gradeCriterion.minimumProviderPercent=60;},
    value=>{value.targets[0].prerequisite.additionalDegreeCredit=3;},
    value=>{value.targets[0].balance.freeElectiveRange.maximum=99;},
    value=>{value.targets[0].format='Residential';},
    value=>{value.sources[0].url='https://example.com/policy';}
  ]){const altered=clone(review);change(altered);assert.throws(()=>validate(resign(altered)));}
  const unknown=clone(review);unknown.automaticAward=true;assert.throws(()=>validate(unknown));
});

// Copy the closed local evidence graph, never a network response or repository
// checkout, so corruption checks cannot alter the retained primary evidence.
async function evidenceCopy(destination,sourceReview=review){
  const seen=new Set(),paths=[];
  const collect=value=>{if(Array.isArray(value)){value.forEach(collect);return;}if(!value||typeof value!=='object')return;for(const [key,item]of Object.entries(value)){if(['path','manifestPath','snapshotPath','nativeReceiptPath','reviewSnapshotPath','capturePath'].includes(key)&&typeof item==='string'&&/^content\/.+\.(json|txt)$/.test(item))paths.push(item);else collect(item);}};
  collect(sourceReview);
  while(paths.length){const path=paths.pop();if(seen.has(path))continue;seen.add(path);const bytes=await readFile(resolve(root,path));await mkdir(dirname(join(destination,path)),{recursive:true});await writeFile(join(destination,path),bytes);if(path.endsWith('.json'))collect(JSON.parse(bytes.toString('utf8')));}
}

test('real retained provider, route, policy and university-map bytes are required, not a published label',async()=>{
  const base=await mkdtemp(join(tmpdir(),'liberty-cli-source-proof-'));
  try{
    await evidenceCopy(base);await validateCaptures(review,{base});
    const original=JSON.parse(await readFile(join(base,review.references.find(ref=>ref.kind==='original-provider-review').path),'utf8'));
    for(const path of [review.sources[0].nativeReceiptPath,review.references.find(ref=>ref.kind==='route-amendment').path,original.sources[0].nativeReceiptPath,review.references.find(ref=>ref.kind==='receiving-map-snapshot').path]){
      const file=join(base,path),bytes=await readFile(file);await writeFile(file,Buffer.concat([bytes,Buffer.from('\n')]));
      await assert.rejects(validateCaptures(review,{base}),/bytes changed|hash|byte count/i);await writeFile(file,bytes);
    }
  }finally{await rm(base,{recursive:true,force:true});}
});


async function originalHistoryModel(){
  const target=historyReview.targets[0],entry=registry.models.find(row=>row.id===target.modelId);
  const doc=JSON.parse(await readFile(resolve(root,'dist',entry.path),'utf8'));
  const model=clone((doc.models||[doc]).find(row=>row.id===target.modelId));
  if(model.degreeCreditBalancePolicy?.reviewId===historyReview.id)delete model.degreeCreditBalancePolicy;
  model.requirements=model.requirements.filter(row=>row.id!==target.balance.requirementId);
  for(const row of model.requirements)row.options=row.options.filter(option=>option.id!==target.newOptionId);
  model.unresolved=(model.unresolved||[]).filter(note=>note.id!==historyReview.id+':personal-academic-route');
  const native=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.provider==='University');
  const geography=model.requirements.find(row=>row.id==='geog-200').options.find(option=>option.provider==='University');
  // Isolate the CLI review's original69→72 witness from the later Geography stage.
  model.reviewedBaselineChoices={...model.reviewedBaselineChoices,optionSelections:{...model.reviewedBaselineChoices.optionSelections,[target.requirementId]:native.id,'geog-200':geography.id}};
  return model;
}

test('the exact History placement improves69/51 to72/48 with its own retained36–45 elective range',async()=>{
  const target=historyReview.targets[0],original=await originalHistoryModel(),snapshot=JSON.stringify(original);
  const before=Planner.generate(original,preferences(original)),model=apply(original),after=Planner.generate(model,preferences(model));
  assert.equal(JSON.stringify(original),snapshot);assert.deepEqual(apply(model),model);
  assert.deepEqual([before.totals.external,before.totals.institutional,before.totals.accounted],[69,51,120]);
  assert.deepEqual([after.totals.external,after.totals.institutional,after.totals.accounted,after.totals.upper,after.totals.majorInstitutional],[72,48,120,42,36]);
  assert.equal(after.validation.academicCountsValid,true);assert.equal(after.validation.policyChecksComplete,true);
  assert.equal(quality(model,after,historyReview.checkedOn).publication.ready,true);
  assert.equal(after.totals.confirmed,0);assert.equal(after.totals.reported,0);
  const source=chosen(after,target.requirementId),balance=chosen(after,target.balance.requirementId);
  assert.equal(source.option.id,target.newOptionId);assert.equal(source.credits,3);assert.equal(source.nativeRequirementCredits,4);
  assert.equal(source.option.sourceCredits,3);assert.equal(source.option.universityMapRecord.credits,4);
  assert.equal(source.option.eligibilityReview.academicRoute.kind,'les-transfer-only');assert.equal(source.option.minScore,70);
  assert.equal(balance.option.code,'INFT 151');assert.equal(balance.credits,1);assert.equal(balance.creditBalanceDerived,true);
  assert.deepEqual(model.degreeCreditBalancePolicy.freeElectiveRange,{minimum:36,maximum:45,allocatedBeforeBalance:42});
  const pinned=Planner.generate(model,{...preferences(model),optionSelections:{...preferences(model).optionSelections,[target.requirementId]:original.reviewedBaselineChoices.optionSelections[target.requirementId]}});
  assert.deepEqual([pinned.totals.external,pinned.totals.institutional,pinned.totals.accounted],[69,51,120]);
  assert.equal(chosen(pinned,target.balance.requirementId).option,null);
  assert(!Planner.availableOptions(model,target.requirementId,{...preferences(model),allowConditional:true}).some(option=>option.id===target.fromOptionId));
  assert(after.validation.personalTasks.some(task=>/MIN 100 before THE 101/.test(task.message)&&/70%/.test(task.message)));
  for(const requirement of original.requirements)for(const old of requirement.options)assert.deepEqual(model.requirements.find(row=>row.id===requirement.id).options.find(option=>option.id===old.id),old);
});

test('the actual History factory compilation preserves its separate proof, raw receiving map and120-credit plan',async()=>{
  const target=historyReview.targets[0],kit=await loadKit(resolveKitDir('liberty'));
  const model=compileKit(kit).doc.models.find(row=>row.id===target.modelId);
  const source=model.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.id===target.newOptionId);
  assert(source?.mappingEvidence);assert.equal(source.mappingEvidence.modelId,target.modelId);
  assert.equal(source.mappingEvidence.credits,3);assert.equal(source.sourceCredits,3);assert.equal(source.universityMapRecord.credits,4);
  // The factory composes CLI before Geography; replay that same ordered chain
  // so its final provenance remains at the newer independently reviewed stage.
  const cliReapplied=apply(model);
  assert.deepEqual(cliReapplied.requirements,model.requirements);
  const reapplied=applyLibertyHistoryGeographyReview(cliReapplied);assert.deepEqual(reapplied,model);
  // Raw factory output precedes generic registry compilation, which adds
  // institutional options. The registry-based witness above verifies the plan.
  assert.equal(model.requirements.reduce((total,row)=>total+row.credits,0),120);
  assert.equal(model.degreeCreditBalancePolicy.freeElectiveRange.allocatedBeforeBalance,42);
});

test('History retained evidence cannot extend this route to a different degree, catalog or elective allocation',async()=>{
  const original=await originalHistoryModel();
  for(const patch of [{id:'curriculum-liberty-human-services-bs-online'},{format:'Residential'},{catalogYear:'2025-2026'},{appliedTransferWaiver:{minimumQualifyingTransferCredits:60}}]){
    const changed=Object.assign(clone(original),patch);assert.equal(apply(changed,historyReview),changed);
  }
  const noRoom=clone(original);noRoom.requirements.find(row=>row.freeElective).credits+=3;
  assert.throws(()=>apply(noRoom),/free elective allocation changed/);
  for(const change of [
    value=>{value.targets[0].modelId='curriculum-liberty-human-services-bs-online';},
    value=>{value.targets[0].balance.freeElectiveRange.maximum=99;},
    value=>{value.targets[0].baseline.outsideCredits=73;},
    value=>{value.sources.find(source=>source.reviewSnapshotPath).url='https://catalog.liberty.edu/undergraduate/colleges-schools/behavioral-sciences/psychology-major-bs/psychology-online/';}
  ]){
    const altered=clone(historyReview);change(altered);resign(altered);
    await assert.rejects(async()=>{validate(altered);await validateCaptures(altered);});
  }
});

test('History source dates remain November24 and exact original capture bytes are mandatory',async()=>{
  const source=historyReview.sources.find(source=>source.reviewSnapshotPath);
  assert.equal(source.checkedOn,'2026-11-24');assert.equal(source.freshRetrievalClaimed,false);
  assert.equal(historyReview.checkedOn,'2026-12-06');assert.equal(review.checkedOn,'2026-11-29');
  const base=await mkdtemp(join(tmpdir(),'liberty-cli-history-proof-'));
  try{
    await evidenceCopy(base,historyReview);await validateCaptures(historyReview,{base});
    for(const path of [source.reviewSnapshotPath,source.capturePath]){
      const file=join(base,path),bytes=await readFile(file);await writeFile(file,Buffer.concat([bytes,Buffer.from('\n')]));
      await assert.rejects(validateCaptures(historyReview,{base}),/bytes changed|hash/i);await writeFile(file,bytes);
    }
  }finally{await rm(base,{recursive:true,force:true});}
});
