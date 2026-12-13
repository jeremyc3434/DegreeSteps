import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import Planner from '../dist/planner.js';
import Catalog from '../dist/program-catalog.js';
import {loadKit,resolveKitDir,root} from './pathway-factory/lib.mjs';
import {compileKit,compileProgram,serializePublished} from './pathway-factory/compile.mjs';
import {assessPathwayQuality} from './pathway-quality.mjs';
import {libertyHumanServicesStudyReview as studyReview} from './liberty-human-services-study-review.mjs';
import {libertyCLIShortfallReview as cliReview,libertyCLIHistoryShortfallReview as historyCLIReview,libertyCLIPlacementReviews} from './liberty-cli-shortfall-review.mjs';
import {libertyHistoryGeographyReview as geographyReview} from './liberty-history-geography-review.mjs';

const read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const kit=await loadKit(resolveKitDir('liberty'));
const snapshot=()=>JSON.stringify({...kit,providers:[...kit.providers]});
const before=snapshot(),compiled=compileKit(kit);
const studyTarget=studyReview.targets.find(target=>studyReview.placements.find(placement=>placement.id===target.placementId)?.modelId==='curriculum-liberty-human-services-bs-online');
const cliTarget=cliReview.targets.find(target=>target.modelId==='curriculum-liberty-psychology-bs-online');
const historyCLITarget=historyCLIReview.targets.find(target=>target.modelId==='curriculum-liberty-history-bs-online');
const geographyTarget=geographyReview.targets[0];
// Document, outside, Liberty, total, upper and institutional-major credits.
const placements={
  'healthcare-administration-bs-online':['liberty-online-expansion',81,39,120,48,27],
  'human-services-bs-online':['liberty',66,54,120,54,42],
  'psychology-addictions-online':['liberty',72,48,120,60,36],
  'psychology-christian-counseling-online':['liberty-psychology-christian-counseling-online',72,48,120,54,36],
  'psychology-criminal-psychology-online':['liberty-psychology-criminal-psychology-online',63,57,120,63,42],
  'psychology-crisis-counseling-online':['liberty-psychology-crisis-counseling-online',72,48,120,60,36],
  'psychology-developmental-psychology-online':['liberty-psychology-developmental-psychology-online',66,54,120,57,42],
  'psychology-military-resilience-online':['liberty-psychology-military-resilience-online',72,48,120,57,36]
};
const cliPlacements=libertyCLIPlacementReviews.map(review=>{
  const [target]=review.targets;
  const [document,...totals]=placements[target.modelId.slice('curriculum-liberty-'.length)];
  return {modelId:target.modelId,requirementId:target.requirementId,optionId:target.newOptionId,oldOptionId:target.fromOptionId,review,document,totals};
});
const specifications=[
  ...cliPlacements,
  {modelId:'curriculum-liberty-human-services-bs-online',requirementId:'human-services-psychology-elective',optionId:studyTarget.newOptionId,oldOptionId:studyTarget.fromOptionId,document:'liberty',totals:[66,54,120,54,42]},
  {modelId:'curriculum-liberty-psychology-bs-online',requirementId:cliTarget.requirementId,optionId:cliTarget.newOptionId,oldOptionId:cliTarget.fromOptionId,document:'liberty',review:cliReview,totals:[81,39,120,51,27]},
  {modelId:historyCLITarget.modelId,requirementId:historyCLITarget.requirementId,optionId:historyCLITarget.newOptionId,oldOptionId:historyCLITarget.fromOptionId,document:'liberty-history-online',review:historyCLIReview,totals:[75,45,120,42,33]},
  {modelId:geographyTarget.modelId,requirementId:geographyTarget.requirementId,optionId:geographyTarget.newOptionId,oldOptionId:geographyTarget.fromOptionId,document:'liberty-history-online',review:geographyReview,totals:[75,45,120,42,33],materializedUniversity:true}
];
const authored=modelId=>kit.programs.find(program=>(program.modelId||'curriculum-liberty-'+program.slug)===modelId);
const option=(model,requirementId,optionId)=>model.requirements.find(row=>row.id===requirementId)?.options.find(row=>row.id===optionId);
// Some legacy cognate placements have a missing credit system represented as
// an own undefined field in memory. JSON omits it. Never supply an inferred unit.
const asPublished=value=>JSON.parse(JSON.stringify(value,(key,item)=>{
  if(item===undefined)assert.equal(key,'creditSystem');
  return item;
}));
const preferences=model=>({providers:[...new Set(model.requirements.flatMap(row=>row.options.map(item=>item.provider)))].filter(provider=>provider!=='University'),allowConditional:false,priority:'transfer',completed:[],optimizationNodeBudget:0,optionSelections:structuredClone(model.reviewedBaselineChoices.optionSelections)});

test('the actual Liberty factory and its registry-bound documents carry only the exact reviewed scoped additions before downstream enrichment',()=>{
  assert.equal(snapshot(),before,'Compiling must not edit authored kit or provider facts.');
  assert.deepEqual(cliPlacements.map(spec=>spec.modelId).sort(),Object.keys(placements).map(slug=>'curriculum-liberty-'+slug).sort());
  for(const spec of specifications){
    const raw=compileProgram(kit,authored(spec.modelId)),model=compiled.doc.models.find(row=>row.id===spec.modelId);
    assert(model,'The real publishable authored program must compile.');
    assert.equal(option(raw,spec.requirementId,spec.optionId),undefined,'The later reviewed option must originate at the factory integration stage.');
    assert.equal(option(model,spec.requirementId,spec.optionId)?.evidence,'published');
    assert.equal(model.reviewedBaselineChoices.optionSelections[spec.requirementId],spec.optionId);
    if(!spec.materializedUniversity)assert.deepEqual(option(model,spec.requirementId,spec.oldOptionId),option(raw,spec.requirementId,spec.oldOptionId),'The historical receiving option remains intact.');
    for(const requirement of raw.requirements){
      for(const old of requirement.options)assert.deepEqual(option(model,requirement.id,old.id),old);
      const additions=specifications.filter(item=>item.modelId===spec.modelId&&item.requirementId===requirement.id);
      const retained=model.requirements.find(row=>row.id===requirement.id).options.filter(item=>!additions.some(addition=>addition.optionId===item.id));
      if(additions.some(addition=>addition.materializedUniversity)){
        assert.deepEqual(requirement.options,[],'Only the exact empty raw Geography row may materialize its existing registry fallback.');
        assert.deepEqual(retained,[{id:geographyTarget.fromOptionId,provider:'University',title:requirement.title,code:'GEOG 200',credits:3,upper:false,creditSystem:'semester',creditOrigin:'institutional',sourceIds:requirement.sourceIds,evidence:'published'}]);
      }else assert.deepEqual(retained,requirement.options,'Every historical option retains its exact content and order.');
    }
    if(spec.review){
      const source=option(model,spec.requirementId,spec.optionId),target=spec.review.targets.find(target=>target.modelId===spec.modelId&&target.newOptionId===spec.optionId);
      assert(target);assert.equal(source.mappingReviewId,spec.review.id);assert.equal(source.reviewedTargetId,target.id);
      if(spec.materializedUniversity)assert.equal(source.reviewedSharedProofSha256,spec.review.sharedProofSha256);
      else assert.equal(source.reviewedProofSha256,spec.review.proofSha256);
    }
    const outputs=compiled.documents.filter(output=>output.doc.models.some(row=>row.id===spec.modelId));
    assert.equal(outputs.length,1,'The model must have one real publication destination.');
    assert.equal(outputs[0].path,'content/curricula/'+spec.document+'.json');
    assert.equal(outputs[0].doc.compiledBy,'pathway-factory','This marker prevents registry re-enrichment; the addition must already be present.');
    const serialized=JSON.parse(serializePublished(outputs[0].doc,{compact:true}));
    assert.deepEqual(serialized.models.find(row=>row.id===spec.modelId),asPublished(model),'The exact enriched model must survive the document handed to the registry.');
  }
  for(const target of [cliTarget,historyCLITarget,...libertyCLIPlacementReviews.flatMap(review=>review.targets)]){
    const model=compiled.doc.models.find(row=>row.id===target.modelId),source=option(model,target.requirementId,target.newOptionId);
    assert.equal(source.credits,3);assert.equal(source.sourceCredits,3);assert.equal(source.sourceCreditSystem,'semester');assert.equal(source.universityMapRecord.credits,4);
    assert.equal(source.eligibilityReview.academicRoute.kind,'les-transfer-only');
    assert.equal(model.requirements.find(row=>row.id===target.balance.requirementId).options[0].code,'INFT 151');
  }
});

test('scoped factory joins do not change unlisted programs or rewrite historical course options',()=>{
  const permitted=new Set([
    ...studyReview.targets.map(target=>studyReview.placements.find(placement=>placement.id===target.placementId).modelId),
    ...cliReview.targets.map(target=>target.modelId),
    ...historyCLIReview.targets.map(target=>target.modelId),
    ...cliPlacements.map(spec=>spec.modelId),
    ...geographyReview.targets.map(target=>target.modelId)
  ]);
  for(const model of compiled.doc.models){
    if(permitted.has(model.id))continue;
    assert.deepEqual(model,compileProgram(kit,authored(model.id)),'An unrelated program cannot gain a published award from this scoped stage: '+model.id);
  }
  assert.equal(snapshot(),before);
});

test('the registered factory outputs expose the exact strict published plans through their actual public routes',async()=>{
  const [registry,index,base,directory]=await Promise.all(['dist/data/curriculum-registry.json','dist/data/publication-index.json','dist/data/pathways.json','dist/data/program-catalog.json'].map(read));
  const catalog=Catalog.attachPublicationIndex(Catalog.attachRegistry(Catalog.merge(base,directory),registry),index,registry);
  for(const spec of specifications){
    const entry=registry.models.find(row=>row.id===spec.modelId);assert(entry,'The actual factory output must be registered.');
    assert.equal(entry.path,'data/curricula/'+spec.document+'.json');
    const pack=await read('dist/'+entry.path),model=pack.models.find(row=>row.id===spec.modelId),factoryModel=compiled.doc.models.find(row=>row.id===spec.modelId);
    assert.deepEqual(option(model,spec.requirementId,spec.optionId),asPublished(option(factoryModel,spec.requirementId,spec.optionId)),'The registry must retain the factory addition rather than relying on the nonfactory enrichment branch.');
    assert.deepEqual(option(model,spec.requirementId,spec.oldOptionId),asPublished(option(factoryModel,spec.requirementId,spec.oldOptionId)));
    const routes=Catalog.publishedPlans(catalog,[model]).filter(route=>entry.routeIds.includes(route.id));
    assert(routes.length,'The model must open through an actual fingerprint-bound published route: '+spec.modelId);
    const input=preferences(model),inputSnapshot=JSON.stringify(input),plan=Planner.generate(model,input);
    assert.equal(JSON.stringify(input),inputSnapshot);assert.deepEqual([plan.totals.external,plan.totals.institutional,plan.totals.accounted,plan.totals.upper,plan.totals.majorInstitutional],spec.totals);
    assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.validation.policyChecksComplete,true);assert.equal(plan.setupIssues.length,0);
    assert.equal(plan.totals.confirmed,0);assert.equal(plan.totals.reported,0);assert.equal(plan.totals.planned,120);
    assert(plan.rows.every(row=>row.status==='planned'&&row.option?.evidence==='published'));
    assert.equal(plan.rows.find(row=>row.requirementId===spec.requirementId).option.id,spec.optionId);
    assert.equal(assessPathwayQuality({model,plan,route:routes[0],asOf:spec.review?.checkedOn||model.degreeCreditBalancePolicy.checkedOn}).publication.ready,true);
    if(spec.review&&!spec.materializedUniversity){
      const target=spec.review.targets.find(target=>target.modelId===spec.modelId&&target.newOptionId===spec.optionId);
      assert(target);assert.equal(Planner.creditBalancePolicy(model)?.reviewId,spec.review.id);
      assert.equal(Planner.creditBalancePolicy(model)?.kind,'liberty-reviewed-credit-shortfall-v1');
      const topup=plan.rows.find(row=>row.requirementId===target.balance.requirementId);assert.equal(topup.credits,1);assert.equal(topup.option.code,'INFT 151');
    }
  }
});
