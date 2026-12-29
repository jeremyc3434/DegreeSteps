/** Batch 2 estimate fixes: scheduled Walden rates, alternate tuition options, term length and whole-dollar library totals. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Estimate from '../dist/plan-estimate-engine.js';
import Planner from '../dist/planner.js';

const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const rates=read('content/estimates/plan-estimate-rates.json');
const registry=read('dist/data/curriculum-registry.json');
const baselines=read('dist/data/baseline-index.json');

function fixture(modelId){
  const row=registry.models.find(item=>item.id===modelId);
  const pack=JSON.parse(readFileSync(new URL('../dist/'+row.path,import.meta.url),'utf8'));
  const program=(pack.models||[pack]).find(item=>item.id===modelId);
  const baseline=Object.values(baselines.baselines).find(item=>item.modelId===modelId);
  const providers=[...new Set(program.requirements.flatMap(req=>req.options.map(option=>option.provider)).filter(provider=>provider!=='University'))];
  const plan=Planner.generate(program,{providers,priority:'transfer',allowConditional:true,completed:[],optionSelections:Object.fromEntries(baseline.rows.map(item=>[item.requirementId,item.optionId]))});
  return{program,plan,rates};
}

test('Walden Tempo keeps the current subscription rate before March 1, 2027 and switches on that date',()=>{
  const f=fixture('curriculum-walden-university-bs-criminal-justice-tempo');
  const before=Estimate.calculate({...f,asOf:'2027-02-28'});
  const after=Estimate.calculate({...f,asOf:'2027-03-01'});
  assert.equal(before.available,true,before.reason);
  assert.equal(after.available,true,after.reason);
  assert.match(before.rateSchedule.callout,/Rates increase March 1, 2027/);
  assert.equal(before.rateSchedule.applied,false);
  assert.equal(after.rateSchedule.applied,true);
  assert.equal(before.rateSchedule.currentTermRate,2900);
  assert.equal(before.rateSchedule.laterTermRate,3000);
  assert.ok(after.costs.universityTuition.min>before.costs.universityTuition.min);
  const mba=rates.entries.find(entry=>entry.id==='walden-mba-tempo-2026');
  assert.equal(mba.tuition.termRate,3100);
  assert.equal(mba.scheduledRate.tuition.termRate,3100);
  assert.equal(mba.scheduledRate.feesPerTerm,190);
});

test('Excelsior BS Business and eligible Purdue Global plans show the published alternate rate without replacing the standard estimate',()=>{
  const business=Estimate.calculate({...fixture('curriculum-excelsior-bs-business-finance'),asOf:'2026-12-29'});
  assert.equal(business.available,true,business.reason);
  assert.equal(business.rateEntryId,'excelsior-bs-business-2026-12');
  assert.equal(business.alternateRates[0].label,'BS in Business fixed-rate option');
  assert.match(business.alternateRates[0].summary,/\$3,200 per trimester/);
  assert.match(business.alternateRates[0].caveat,/eligible students/);
  const other=Estimate.calculate({...fixture('curriculum-excelsior-bs-psychology'),asOf:'2026-12-29'});
  assert.equal(other.available,true,other.reason);
  assert.equal(other.alternateRates,undefined);
  const excel=Estimate.calculate({...fixture('curriculum-purdue-global-bs-business-administration'),asOf:'2026-12-29'});
  assert.equal(excel.alternateRates[0].label,'ExcelTrack option');
  assert.match(excel.alternateRates[0].caveat,/VA/);
  const accounting=Estimate.calculate({...fixture('curriculum-purdue-global-bs-accounting-and-analytics'),asOf:'2026-12-29'});
  assert.equal(accounting.alternateRates,undefined);
});

test('verified term lengths are stored and Liberty price fields stay unchanged',()=>{
  const byId=id=>rates.entries.find(entry=>entry.id===id);
  assert.equal(byId('excelsior-online-2026-11').termMonths,3.69230769);
  assert.equal(byId('tesu-standard-out-of-state-2026').termMonths,2.76923077);
  assert.equal(byId('umpi-yourpace-undergrad-current-2026-12-19').termMonths,1.84615385);
  assert.equal(byId('liberty-online-2026-27').termMonths,3.92307692);
  assert.equal(byId('liberty-campus-2026-27').termMonths,null);
  assert.deepEqual(byId('liberty-online-2026-27').tuition,{type:'threshold-credit',fullTimeRate:410,partTimeRate:475,fullTimeMin:12});
  assert.equal(byId('liberty-online-2026-27').feesPerTerm,349);
});

test('published Columbia Southern and UAGC library estimates are whole dollars',()=>{
  const plans=read('dist/data/plan-library-index.json').plans;
  for(const [id,plan] of Object.entries(plans)){
    if(!plan.published||!plan.estimate)continue;
    if(!/columbia-southern|uagc/.test(id))continue;
    assert.equal(plan.estimate.min,Math.round(plan.estimate.min),id);
    assert.equal(plan.estimate.max,Math.round(plan.estimate.max),id);
  }
});
