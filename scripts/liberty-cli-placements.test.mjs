import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import Planner from '../dist/planner.js';
import {applyLibertyCLIShortfallReview as apply,libertyCLIPlacementReviews as reviews,validateLibertyCLIShortfallCaptures} from './liberty-cli-shortfall-review.mjs';

const read=async path=>JSON.parse(await readFile(new URL('../dist/data/'+path,import.meta.url),'utf8'));
const registry=await read('curriculum-registry.json'),baselines=await read('baseline-index.json');
const previous={
 'healthcare-administration-bs-online':78,'human-services-bs-online':63,
 'psychology-addictions-online':69,'psychology-christian-counseling-online':69,
 'psychology-criminal-psychology-online':60,'psychology-crisis-counseling-online':69,
 'psychology-developmental-psychology-online':63,'psychology-military-resilience-online':69
};
const byId=(plan,id)=>plan.rows.find(row=>row.requirementId===id);
const targets=reviews.map(r=>r.targets[0]);
assert.deepEqual(targets.map(t=>t.modelId).sort(),Object.keys(previous).map(slug=>'curriculum-liberty-'+slug).sort());
for(const target of targets){
 const id=target.modelId;
 const doc=await read(registry.models.find(m=>m.id===id).path.slice(5));
 const model=doc.models.find(m=>m.id===id),baseline=Object.values(baselines.baselines).find(p=>p.modelId===id);
 const before=previous[id.slice('curriculum-liberty-'.length)];
 const providers=model.defaultProviders??[...new Set(model.requirements.flatMap(row=>row.options.map(o=>o.provider)))].filter(p=>p!=='University');
 const plan=extra=>Planner.generate(model,{priority:'transfer',allowConditional:false,optimizationNodeBudget:0,providers,...extra});
 test(id+' counts three LES credits and balances the named elective only when needed',()=>{
  const result=plan(),theology=byId(result,target.requirementId),balance=byId(result,target.balance.requirementId);
  assert.equal(target.baseline.outsideCredits,before);
  assert.equal(baseline.summary.transferCredits,before+3);
  assert.equal(result.validation.academicCountsValid,true);
  assert.equal(result.validation.policyChecksComplete,true);
  assert.deepEqual([result.totals.accounted,result.totals.external,result.totals.institutional,result.totals.confirmed,result.totals.reported],[120,before+3,117-before,0,0]);
  assert.equal(theology.option.id,target.newOptionId);
  assert.deepEqual([theology.option.sourceCredits,theology.option.sourceCreditSystem,theology.credits,theology.option.universityMapRecord.credits],[3,'semester',3,4]);
  assert.equal(theology.option.minScore,70);
  const task=model.unresolved.find(n=>n.id===model.degreeCreditBalancePolicy.reviewId+':personal-academic-route');
  assert(target.freeElectiveSourceIds.every(id=>theology.option.sourceIds.includes(id)&&task.sourceIds.includes(id)));
  assert.equal(theology.option.eligibilityReview.academicRoute.freeCdsStudyAwardsAcademicCredit,false);
  assert.match(theology.option.conditions[0],/60 or more.*waives THEO 104.*waiver adds no credits/);
  assert.deepEqual([balance.option.code,balance.credits,balance.option.provider],['INFT 151',1,'University']);
  assert.deepEqual(apply(model),model);
 });
 test(id+' preserves earlier selections, provider exclusions and school-confirmed records',()=>{
  const native=model.requirements.find(r=>r.id===target.requirementId).options.find(o=>o.provider==='University');
  for(const result of [plan({providers:providers.filter(p=>p!==target.provider)}),plan({optionSelections:{[target.requirementId]:native.id}})]){
   assert.equal(byId(result,target.requirementId).option.id,native.id);
   assert.equal(byId(result,target.balance.requirementId).credits,0);
   assert.equal(result.totals.accounted,120);
   assert.equal(result.totals.external,before);
  }
  const record={requirementId:target.requirementId,optionId:target.fromOptionId,provider:target.provider,sourceProvider:target.provider,code:'THE 101',credits:4,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',status:'confirmed',learningId:'historical-the-101',grade:'B'};
  const copy=structuredClone(record),historic=plan({completed:[record]});
  assert.deepEqual(record,copy);
  assert.equal(byId(historic,target.requirementId).option.id,target.fromOptionId);
  assert.equal(byId(historic,target.requirementId).credits,4);
  assert.equal(byId(historic,target.balance.requirementId).credits,0);
  assert.equal(historic.totals.accounted,120);
  for(const extra of [{format:'Residential'},{appliedTransferWaiver:true},{catalogYear:'2025-2026'},{derivedVariant:true}]){
   const other={...model,...extra};
   assert.equal(apply(other),other);
  }
 });
}
test('a shared THE 101 award cannot supply another degree’s credit range',async()=>{
 const modified=structuredClone(reviews[1]);
 const degree=modified.sources.at(-1);
 Object.assign(degree,reviews[2].sources.at(-1),{id:degree.id});
 const {references,retention,sources,targets}=modified;
 modified.proofSha256=createHash('sha256').update(JSON.stringify({references,retention,sources,targets})).digest('hex');
 await assert.rejects(validateLibertyCLIShortfallCaptures(modified),assert.AssertionError);
});

test('a calculator row cannot replace the cited degree even with a new checksum',async()=>{
 const modified=structuredClone(reviews[0]);
 const index=modified.sources.length-1;
 modified.sources[index]={...modified.sources.find(s=>s.snapshotPath),id:modified.sources[index].id,roles:['program-free-elective-range']};
 const {references,retention,sources,targets}=modified;
 modified.proofSha256=createHash('sha256').update(JSON.stringify({references,retention,sources,targets})).digest('hex');
 await assert.rejects(validateLibertyCLIShortfallCaptures(modified),/degree-specific catalog capture/);
});
