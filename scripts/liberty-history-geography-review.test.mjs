/** Exact Geography integration and historical-plan preservation contract. */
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
import {compileKit,compileProgram} from './pathway-factory/compile.mjs';
import {applyLibertyHumanServicesStudyReview} from './liberty-human-services-study-review.mjs';
import {applyLibertyCLIShortfallReview} from './liberty-cli-shortfall-review.mjs';
import {
  readLibertyHistoryGeographyReview as readReview,
  validateLibertyHistoryGeographyReview as validateReview,
  applyLibertyHistoryGeographyReview as apply,
  libertyHistoryGeographyReview as review
} from './liberty-history-geography-review.mjs';

const root=resolve(import.meta.dirname,'..');
const reviewPath='content/research-batches/liberty-history-geography-reviewed-2026-12-06.json';
const document=JSON.parse(await readFile(resolve(root,'dist/data/curricula/liberty-history-online.json'),'utf8'));
const registry=JSON.parse(await readFile(resolve(root,'dist/data/curriculum-registry.json'),'utf8'));
const modelId='curriculum-liberty-history-bs-online',requirementId='geog-200',nativeId='university-geog-200';
const target=review.targets[0],identity=review.identities.find(row=>row.id===target.identityId);
const award=review.awards.find(row=>row.id===target.awardId),placement=review.placements.find(row=>row.id===target.placementId);
const clone=structuredClone,hash=value=>createHash('sha256').update(value).digest('hex');
const chosen=(plan,id=requirementId)=>plan.rows.find(row=>row.requirementId===id);
const sourceById=(model,id)=>model.sources.find(source=>source.id===id);

// The compiled artifact may already include the reviewed stage. Remove only its
// exact additive option and restore its prior University pin. Keep the intact
// CLI policy, derived INFT151 balance, historical sources and all other choices.
function originalModel(){
 const model=clone((document.models||[document]).find(row=>row.id===modelId));
 const row=model.requirements.find(row=>row.id===requirementId);
 row.options=row.options.filter(option=>option.id!==target.newOptionId);
 model.reviewedBaselineChoices={...model.reviewedBaselineChoices,optionSelections:{...model.reviewedBaselineChoices.optionSelections,[requirementId]:nativeId}};
 model.reviewedSourceProjectionIds=(model.reviewedSourceProjectionIds||[]).filter(id=>id!==review.id);
 if(model.reviewedBaselineChoices.reviewId===review.id)model.reviewedBaselineChoices.reviewId=model.reviewedBaselineChoices.previousReviewId;
 return model;
}
function preferences(model){
 const balance=Planner.creditBalancePolicy(model);
 return {providers:[...new Set(model.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),priority:'transfer',allowConditional:false,completed:[],optimizationNodeBudget:0,
  optionSelections:Object.fromEntries(Object.entries(model.reviewedBaselineChoices.optionSelections).filter(([id])=>!balance?.balanceRequirementIds.includes(id)))};
}
function quality(model,plan){return assessPathwayQuality({model,plan,asOf:review.checkedOn,route:{id:registry.models.find(row=>row.id===modelId).routeIds[0],modelId,school:model.school,level:'bachelor',modalities:['online']}});}
function assertOldOptionsPreserved(before,after){
 assert.deepEqual(after.requirements.map(row=>row.id),before.requirements.map(row=>row.id));
 for(const oldRow of before.requirements){
  const next=after.requirements.find(row=>row.id===oldRow.id);
  assert.deepEqual({...next,options:[]},{...oldRow,options:[]},'The requirement ledger and prerequisite/offering/overlap metadata remain exact.');
  assert.deepEqual(next.options.slice(0,oldRow.options.length),oldRow.options,'Existing options and their order are immutable.');
  if(oldRow.id!==requirementId)assert.deepEqual(next.options,oldRow.options);
 }
}

// Copy exactly the retained review, manifest and referenced receipt files into a
// separate fixture. Corruption here must fail the real reader, not a mock hash.
async function retainedFixture(){
 const base=await mkdtemp(join(tmpdir(),'degreesteps-history-geography-'));
 const paths=new Set([reviewPath,review.retention.manifestPath,...review.sources.map(source=>source.nativeReceiptPath)]);
 const manifest=JSON.parse(await readFile(resolve(root,review.retention.manifestPath),'utf8'));
 for(const file of manifest.files)paths.add(file.path);
 for(const path of paths){assert(!path.split('/').includes('..'));const file=resolve(base,path);await mkdir(dirname(file),{recursive:true});await writeFile(file,await readFile(resolve(root,path)));}
 return {base,cleanup:()=>rm(base,{recursive:true,force:true})};
}

test('only the exact reviewed History GEOG200 placement receives a new identity and default',()=>{
 assert.equal(review.targets.length,1);assert.equal(placement.modelId,modelId);assert.equal(placement.requirementId,requirementId);
 assert.equal(target.fromOptionId,nativeId);assert.equal(identity.provider,'Study.com');assert.equal(identity.aceId,'SDCM-0037');
 assert.equal(identity.aceVersion,5);assert.equal(identity.sourceCredits,3);assert.equal(identity.sourceCreditSystem,'semester');assert.equal(identity.sourceUpper,false);
 assert.equal(identity.providerCourseCode,'Geography 101');assert.equal(identity.recommendationStart,'2026-06-01');assert.equal(identity.recommendationEnd,'2029-05-31');assert.equal(identity.minimumPassingScore,70);
 assert.equal(award.providerCode,'SDCM-0037');assert.equal(award.receivingCode,'GEOG 200');assert.equal(award.credits,3);assert.equal(award.creditSystem,'semester');assert.equal(award.format,'Online');assert.equal(award.sourcePage,2);assert.equal(award.guideUpdated,'2026-05');
 assert.equal(placement.credits,3);assert.equal(placement.category,'major');assert.equal(placement.upper,false);
 assert.equal(review.automaticApprovals,0);assert.equal(review.studentCreditsAwarded,0);
 const original=originalModel(),snapshot=JSON.stringify(original),changed=apply(original);
 assert.equal(JSON.stringify(original),snapshot);assert.deepEqual(apply(changed),changed);
 assertOldOptionsPreserved(original,changed);
 assert.equal(changed.requirements.find(row=>row.id===requirementId).options.at(-1).id,target.newOptionId);
 assert.equal(changed.reviewedBaselineChoices.optionSelections[requirementId],target.newOptionId);
});

test('the strict plan adds exactly three outside credits and retains complete academic and publication checks',()=>{
 const original=originalModel(),before=Planner.generate(original,preferences(original));
 const model=apply(original),input=preferences(model),snapshot=JSON.stringify(input),after=Planner.generate(model,input);
 assert.equal(JSON.stringify(input),snapshot);
 assert.deepEqual([before.totals.external,before.totals.institutional,before.totals.accounted,before.totals.majorInstitutional,before.totals.upper],[72,48,120,36,42]);
 assert.deepEqual([after.totals.external,after.totals.institutional,after.totals.accounted,after.totals.majorInstitutional,after.totals.upper],[75,45,120,33,42]);
 assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);assert.equal(model.majorResidencyBasisCredits,42);assert.equal(model.majorInstitutionFraction,.25);assert.equal(model.upperMinCredits,30);assert.equal(model.alternativeMaxCredits,undefined);
 assert.equal(after.validation.academicCountsValid,true);assert.equal(after.validation.policyChecksComplete,true);assert.deepEqual(after.validation.errors,[]);
 assert.equal(after.totals.confirmed,0);assert.equal(after.totals.reported,0);assert(after.rows.every(row=>row.status==='planned'&&row.option?.evidence==='published'));
 assert.equal(quality(original,before).publication.ready,true);assert.equal(quality(model,after).publication.ready,true);
 assert.deepEqual(after.rows.filter(row=>chosen(before,row.requirementId).option?.id!==row.option?.id).map(row=>row.requirementId),[requirementId]);
 const option=chosen(after).option;
 assert.equal(option.sourceCredits,3);assert.equal(option.sourceCreditSystem,'semester');assert.equal(option.credits,3);assert.equal(option.sourceUpper,false);assert.equal(option.upper,false);
 assert.equal(String(option.courseVersion),'5');assert.equal(option.recommendationStart,'2026-06-01');assert.equal(option.recommendationEnd,'2029-05-31');assert.equal(option.providerCoursePassingPercent,70);
 assert.equal(option.receivingCode,'GEOG 200');assert.equal(option.evidence,'published');assert.equal(option.mappingReviewId,target.mappingReviewId);
 const oldPolicy=Planner.creditBalancePolicy(original),newPolicy=Planner.creditBalancePolicy(model);assert(oldPolicy&&newPolicy);assert.deepEqual(newPolicy,oldPolicy);
 const balance=oldPolicy.balanceRequirementIds[0];assert.deepEqual(chosen(after,balance),chosen(before,balance),'The existing CLI3/Liberty1 shortfall is unaffected.');
});

test('GEOG200 still fills information literacy once and does not alter any prerequisite, elective or capstone requirement',()=>{
 const original=originalModel(),model=apply(original),plan=Planner.generate(model,preferences(model));
 assert.deepEqual(model.overlaps,original.overlaps);
 assert.deepEqual(model.overlaps.find(row=>row.requirementId===requirementId),{requirementId,alsoSatisfies:'Information Literacy Elective',creditsCountedOnce:3});
 assert.equal(plan.rows.filter(row=>row.requirementId===requirementId).length,1);assert.equal(chosen(plan).credits,3);
 assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),120);
 assert.deepEqual(model.curriculumSections,original.curriculumSections);assert.deepEqual(model.graduationRequirements,original.graduationRequirements);
 const view=CoursePlanView.build({program:model,plan,state:{learning:[]},match:{completed:[]}},{});
 assert.deepEqual(view.curriculumIssues,[]);assert.equal(view.sections.reduce((sum,section)=>sum+section.credits,0),120);
 const beforePlan=Planner.generate(original,preferences(original));
 const beforeView=CoursePlanView.build({program:original,plan:beforePlan,state:{learning:[]},match:{completed:[]}},{});
 // The generalized worksheet currently renders sharedCredits as0 for this
 // program. Preserve its observed section accounting; the source-bound
 // model.overlaps assertion above proves GEOG200's counted-once allocation.
 const accounting=sections=>sections.map(section=>({id:section.id,credits:section.credits,sharedCredits:section.sharedCredits,requirementCredits:section.requirementCredits,children:accounting(section.children||[])}));
 assert.deepEqual(accounting(view.sections),accounting(beforeView.sections),'Existing worksheet section totals and shared fields stay unchanged.');
 for(const id of ['hist-300','hist-491','hius-221'])assert.deepEqual(model.requirements.find(row=>row.id===id),original.requirements.find(row=>row.id===id));
});

test('source authority, observation dates and historical one-credit FAQ cannot be merged into current source quantity',()=>{
 const model=apply(originalModel()),option=chosen(Planner.generate(model,preferences(model))).option;
 const receiving=award.sourceIds.map(id=>sourceById(model,id)),currentIdentity=identity.sourceIds.map(id=>sourceById(model,id));
 assert(receiving.length&&currentIdentity.length);
 assert(receiving.every(source=>source&&source.kind==='university'));assert(currentIdentity.every(source=>source&&source.kind==='ace'));
 assert(award.sourceIds.every(id=>!option.identitySourceIds.includes(id)),'Receiving quantity is not proof of original provider credits.');
 for(const source of review.sources){
  const actual=sourceById(model,source.id);assert(actual);assert.equal(actual.url,source.url);assert.equal(actual.checkedOn,source.checkedOn);assert.equal(actual.nativeReceiptSha256,source.nativeReceiptSha256);
  assert.equal(source.originHttpCapture,false);assert(source.checkedOn<=review.checkedOn);
 }
 const currentIds=new Set([...identity.sourceIds,...identity.periodSourceIds,...identity.providerSourceIds]);
 const historical=review.sources.filter(source=>!/acenet\.edu/.test(source.url)&&/faq|support/i.test(source.url)&&/\b1\b|one credit|histor|superseded|predates/i.test(source.shortQuote+' '+source.retrievalMethod));
 assert(historical.length>0,'Retain the observed older one-credit provider FAQ as historical context.');
 assert(historical.every(source=>!currentIds.has(source.id)),'Historical one-credit text cannot certify version5 source quantity.');
 assert.equal(option.sourceCredits,3);assert(identity.recommendationStart>='2026-06-01');
});

test('another program, modality, catalog or private student model is left unchanged',()=>{
 const original=originalModel();
 for(const patch of [{id:'curriculum-liberty-another-degree'},{school:'Another university'},{format:'Residential'},{catalogYear:'2025-2026'},{creditSystem:'quarter'},{auditProvenance:{status:'student-provided'}}]){
  const input={...clone(original),...patch},snapshot=JSON.stringify(input);assert.deepEqual(apply(input),input);assert.equal(JSON.stringify(input),snapshot);
 }
});

test('changed degree policy or placement must fail closed rather than silently broaden approval',()=>{
 for(const edit of [
  model=>{model.requirements.find(row=>row.id===requirementId).credits=4;},
  model=>{model.requirements.find(row=>row.id===requirementId).code='GEOG 201';},
  model=>{model.requirements.find(row=>row.id===requirementId).category='electives';},
  model=>{model.requirements.find(row=>row.id===requirementId).upper=true;},
  model=>{model.requirements.find(row=>row.id===requirementId).institutionalOnly=true;},
  model=>{model.overlaps=model.overlaps.filter(row=>row.requirementId!==requirementId);},
  model=>{model.totalCredits=121;},model=>{model.institutionMinCredits=31;},model=>{model.externalMaxCredits=91;},
  model=>{model.majorResidencyBasisCredits=39;},model=>{model.upperMinCredits=27;}
 ]){const input=originalModel();edit(input);const snapshot=JSON.stringify(input);assert.throws(()=>apply(input));assert.equal(JSON.stringify(input),snapshot);}
});

test('altered identity, source units, scope, dates and historical FAQ promotion cannot be applied',()=>{
 for(const edit of [
  value=>{value.identities[0].sourceCredits=1;},value=>{value.identities[0].sourceCreditSystem='quarter';},
  value=>{value.identities[0].aceVersion=4;},value=>{value.identities[0].recommendationStart='2029-06-01';},value=>{value.identities[0].recommendationEnd='2026-05-31';},
  value=>{value.awards[0].format='Residential';},value=>{value.awards[0].credits=1;},value=>{value.awards[0].receivingCode='GEOG 1XX';},
  value=>{value.placements[0].modelId='another-degree';},value=>{value.placements[0].requirementId='free-electives-1';},
  value=>{value.placements[0].upper=true;},value=>{value.targets[0].newOptionId=value.targets[0].fromOptionId;},
  value=>{value.sources[0].checkedOn='2027-01-01';},value=>{value.sources[0].url='https://example.com/forged-evidence';},
  value=>{value.sources[0].nativeReceiptSha256='0'.repeat(64);}
 ]){const changed=clone(review);edit(changed);assert.throws(()=>validateReview(changed));assert.throws(()=>apply(originalModel(),changed));}
});

test('the actual retained manifest and native receipt bytes must verify on every independent read',async()=>{
 const fixture=await retainedFixture();
 try{
  assert.deepEqual(await readReview({base:fixture.base}),review);
  const source=review.sources.find(source=>identity.sourceIds.includes(source.id));assert(source);
  const path=resolve(fixture.base,source.nativeReceiptPath),bytes=await readFile(path);
  await writeFile(path,Buffer.concat([bytes,Buffer.from('\n ')]));
  await assert.rejects(()=>readReview({base:fixture.base}),/hash|size|bytes|retai|receipt|manifest/i);
  await writeFile(path,bytes);
  const manifestPath=resolve(fixture.base,review.retention.manifestPath),manifest=await readFile(manifestPath);
  await writeFile(manifestPath,Buffer.concat([manifest,Buffer.from('\n')]));
  await assert.rejects(()=>readReview({base:fixture.base}),/hash|manifest|retai/i);
 }finally{await fixture.cleanup();}
});

test('known earned version5 records enforce date and score without mutating private learning',()=>{
 const model=apply(originalModel());
 const record={id:'private-geography-record',provider:'Study.com',code:'SDCM-0037',courseVersion:'5',title:'Geography 101',credits:3,creditSystem:'semester',status:'earned',completedOn:'2026-12-01',score:70,grade:'C',privateNote:'Private student note must remain private',evaluations:[]};
 const records=[record],snapshot=JSON.stringify(records),match=Guide.matchInventory(model,records);
 assert.equal(JSON.stringify(records),snapshot);assert.equal(match.completed.find(row=>row.requirementId===requirementId)?.optionId,target.newOptionId);
 for(const patch of [{score:69},{courseVersion:'4',completedOn:'2026-05-31'},{completedOn:'2026-05-31'},{completedOn:'2029-06-01'}]){
  const inputs=[{...record,...patch}],saved=JSON.stringify(inputs),matched=Guide.matchInventory(model,inputs);
  assert.equal(JSON.stringify(inputs),saved);assert(!matched.completed.some(row=>row.requirementId===requirementId&&row.optionId===target.newOptionId),'A known incompatible date/version/score cannot use current version5.');
 }
});

test('saved University selections and historical confirmed progress outrank the new suggested choice',()=>{
 const model=apply(originalModel()),settings=preferences(model);
 const pinned=Planner.generate(model,{...settings,optionSelections:{...settings.optionSelections,[requirementId]:nativeId}});
 assert.equal(chosen(pinned).option.id,nativeId);assert.equal(pinned.totals.external,72);assert.equal(pinned.totals.accounted,120);
 for(const status of ['reported','confirmed']){
  const record={requirementId,optionId:nativeId,provider:'University',code:'GEOG 200',credits:3,creditSystem:'semester',status,learningId:'legacy-university-geography',completedOn:'2025-04-09',grade:'B',privateNote:'Preserve this original award'};
  const input={...settings,completed:[record]},snapshot=JSON.stringify(input),plan=Planner.generate(model,input);
  assert.equal(JSON.stringify(input),snapshot);assert.equal(chosen(plan).option.id,nativeId);assert.equal(chosen(plan).status,status);assert.equal(chosen(plan).credits,3);
  assert.equal(plan.totals.accounted,120);assert(!plan.sequence.some(step=>step.requirementIds.includes(requirementId)));
 }
});

test('a conflicting previously authored new option or canonical mapping projection cannot be overwritten',()=>{
 for(const edit of [
  option=>{option.sourceCredits=1;},option=>{option.courseVersion='4';},option=>{option.recommendationEnd='2026-05-31';},
  option=>{option.sourceIds=[];},option=>{option.credits=4;},option=>{option.receivingCode='GEOG 1XX';},
  option=>{option.mappingEvidence={...(option.mappingEvidence||{}),modelId:'another-degree'};}
 ]){const model=apply(originalModel()),option=model.requirements.find(row=>row.id===requirementId).options.find(option=>option.id===target.newOptionId);edit(option);const snapshot=JSON.stringify(model);assert.throws(()=>apply(model));assert.equal(JSON.stringify(model),snapshot);}
});


test('the real pure factory boundary publishes the scoped option in the History document without changing other programs',async()=>{
 const kit=await loadKit(resolveKitDir('liberty')),snapshot=JSON.stringify(kit),result=compileKit(kit);
 assert.equal(JSON.stringify(kit),snapshot,'Pure compilation must not rewrite authored kit records.');
 const model=result.doc.models.find(row=>row.id===modelId);assert(model);
 const program=kit.programs.find(row=>row.modelId===modelId);assert(program);
 const earlierHooks=value=>applyLibertyCLIShortfallReview(applyLibertyHumanServicesStudyReview(value));
 const before=earlierHooks(compileProgram(kit,program));
 assertOldOptionsPreserved(before,model);
 const geography=model.requirements.find(row=>row.id===requirementId);
 const expectedNative=originalModel().requirements.find(row=>row.id===requirementId).options.find(option=>option.id===nativeId);
 assert.deepEqual(geography.options.map(option=>option.id),[nativeId,target.newOptionId],'The exact raw University fallback precedes the additive Study option.');
 assert.deepEqual(geography.options[0],expectedNative,'The factory fallback is the same source-bound generic University option already used in the published runtime.');
 const unexpected=clone(before);unexpected.requirements.find(row=>row.id===requirementId).options=[{...clone(expectedNative),id:'unreviewed-geography-option'}];
 const unexpectedSnapshot=JSON.stringify(unexpected);assert.throws(()=>apply(unexpected),/unexpected raw option/i);assert.equal(JSON.stringify(unexpected),unexpectedSnapshot,'An unrecognized nonempty raw stage cannot acquire an automatic fallback or overwrite the input.');
 const options=model.requirements.flatMap(row=>row.options.filter(option=>option.id===target.newOptionId).map(option=>({requirementId:row.id,option})));
 assert.equal(options.length,1);assert.equal(options[0].requirementId,requirementId);
 const option=options[0].option;assert.equal(option.sourceCredits,3);assert.equal(option.sourceCreditSystem,'semester');assert.equal(option.credits,3);assert.equal(option.creditSystem,'semester');
 assert.equal(option.mappingReviewId,review.id);assert.equal(option.reviewedSharedProofSha256,review.sharedProofSha256);
 assert.equal(option.degreePlacementEvidence.modelId,modelId);assert.equal(option.degreePlacementEvidence.requirementId,requirementId);assert.equal(option.mappingEvidence.receivingCode,'GEOG 200');
 for(const id of option.sourceIds)assert(sourceById(model,id),'Every factory-projected source must resolve on the exact compiled model: '+id);
 assert.deepEqual(apply(model),model,'Reapplying the review after actual factory composition is idempotent.');
 const containing=result.documents.filter(document=>document.doc.models.some(row=>row.id===modelId));
 assert.equal(containing.length,1);assert.equal(containing[0].path,'content/curricula/liberty-history-online.json');
 assert.deepEqual(containing[0].doc.models.find(row=>row.id===modelId),model);
 for(const other of result.doc.models.filter(row=>row.id!==modelId)){
  const authored=kit.programs.find(program=>program.modelId===other.id);assert(authored);
  const expected=earlierHooks(compileProgram(kit,authored));assert.deepEqual(other,expected,'Geography must not alter another program after its existing HS/CLI stages: '+other.id);
 }
});
