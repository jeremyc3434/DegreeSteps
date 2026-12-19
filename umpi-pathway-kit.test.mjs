import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadKit,clone} from './scripts/pathway-factory/lib.mjs';
import {compileKit,runGuards} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';

const require=createRequire(import.meta.url),Planner=require('./dist/planner.js');
const asOf='2026-11-26';
const kit=await loadKit('content/pathway-kits/umpi');
const compiled=()=>compileKit(kit).doc;
const id='curriculum-umpi-maol-yourpace';

test('MAOL uses the existing factory with a complete distinct twelve-course graduate ledger',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf:'2026-12-19'})).errors,[]);
  const doc=compiled();assert.equal(doc.models.length,7);assert.equal(await runGuards(kit,doc),4);
  const maol=doc.models.find(model=>model.id===id);assert(maol);
  assert.equal(maol.requirements.reduce((sum,row)=>sum+row.credits,0),36);
  assert.deepEqual(maol.routeIds,['umpi-maol','umpi-catalog-22746d64f0509cd3']);
  assert(kit.equivalencies.equivalencies.length>0,'Undergraduate receiving awards are published for the bachelor plans');
  assert(kit.equivalencies.equivalencies.every(row=>row.scope?.all!==true&&Array.isArray(row.scope?.programs)&&row.scope.programs.every(slug=>slug.startsWith('ba-'))),'Undergraduate awards stay scoped to bachelor programs');
  assert(maol.requirements.every(row=>row.options.every(option=>option.provider==='University')),'An undergraduate partner table cannot create a graduate award');
});

test('the all-UMPI MAOL baseline is research-ready through its sourced self-paced mechanism',()=>{
  const doc=compiled(),model=doc.models.find(row=>row.id===id);
  const plan=Planner.generate(model,{providers:[],allowConditional:false,priority:'transfer',completed:[]});
  const quality=assessPathwayQuality({model,plan,asOf});
  assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.validation.policyChecksComplete,true);
  assert.equal(plan.rows.length,12);assert.equal(plan.totals.institutional,36);assert.equal(plan.totals.external,0);assert.equal(plan.totals.alternative,0);
  assert.equal(quality.status,'research-ready');assert.equal(quality.publication.ready,true);
  assert.equal(quality.acceleration.mechanism,'self-paced');assert.equal(quality.metrics.feasibleOutsideCredits,0);
  assert.equal(quality.estimates.cost.total,null);assert.equal(quality.estimates.timing.weeks,null,'No completion duration is supplied');
  assert.equal(quality.execution.awardedCreditsInBaseline,0);
});

test('MAOL guards reject incorrect credit quantities, undergraduate policies and invented alternative awards',async()=>{
  const fail=async(mutate,pattern)=>{const doc=clone(compiled());mutate(doc.models.find(row=>row.id===id));await assert.rejects(runGuards(kit,doc),pattern);};
  await fail(model=>model.requirements[0].credits=4,/36|three credits/);
  await fail(model=>model.alternativeMaxCredits=90,/No ACE maximum/);
  await fail(model=>model.majorMinInstitutionCredits=12,/undergraduate major residency/);
  await fail(model=>model.externalMaxCredits=90,/graduate transfer ceiling/);
  await fail(model=>model.requirements[0].options[0].provider='Sophia',/graduate receiving awards/);
  await fail(model=>model.sources.find(source=>source.id.includes('board-proposal')).documentPeriod='2026–2027',/historical period/);
});

test('an unsupported current identity or stale active source cannot keep MAOL publication readiness',()=>{
  const quality=mutate=>{const model=clone(compiled().models.find(row=>row.id===id));mutate(model);return assessPathwayQuality({model,plan:Planner.generate(model,{providers:[],completed:[]}),asOf});};
  assert.equal(quality(model=>{delete model.catalogIdentity;}).publication.ready,false);
  const stale=quality(model=>{model.sources.find(source=>source.id.includes('current-academic-map')).checkedOn='2026-08-01';});
  assert.equal(stale.publication.ready,false);assert(stale.findings.some(finding=>finding.code==='source-review-due'));
});

test('six Spring 2027 YourPace bachelor plans keep 120-credit catalog ledgers and undergraduate residency',()=>{
  const doc=compiled();
  const ids=['curriculum-umpi-ba-business-leadership','curriculum-umpi-ba-business-project-management','curriculum-umpi-ba-business-accounting','curriculum-umpi-ba-business-marketing','curriculum-umpi-ba-psychology','curriculum-umpi-ba-criminal-justice'];
  for(const modelId of ids){
    const model=doc.models.find(row=>row.id===modelId);assert(model,modelId);
    assert.equal(model.level,'bachelor');assert.equal(model.totalCredits,120);
    assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),120);
    assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);assert.equal(model.alternativeMaxCredits,90);assert.equal(model.upperMinCredits,0);
    assert.equal(model.majorMinInstitutionCredits,12);assert.equal(model.majorUpperMinInstitutionCredits,9);
    assert.equal(model.pricing.amount,1800);assert.equal(model.pricing.period,'8 weeks');
    assert(model.requirements.some(row=>row.options.some(option=>option.provider!=='University')),modelId+' lists verified outside-course options');
    assert(model.requirements.every(row=>row.options.some(option=>option.provider==='University')),modelId+' keeps a named UMPI course on every requirement');
  }
});
