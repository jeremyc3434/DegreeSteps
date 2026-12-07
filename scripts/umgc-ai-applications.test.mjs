import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';
import {compileProgram} from './pathway-factory/compile.mjs';
import {loadKit} from './pathway-factory/lib.mjs';

const routeId='umgc-bachelor-of-science-in-artificial-intelligence-ai-applications';
const modelId='curriculum-'+routeId;
const kit=await loadKit('content/pathway-kits/umgc');
const program=kit.programs.find(item=>'umgc-'+item.slug===routeId);
const model=compileProgram(kit,program);
const json=path=>readFile(new URL('../'+path,import.meta.url),'utf8').then(JSON.parse);
const credits=rows=>rows.reduce((total,row)=>total+row.credits,0);

test('the published AI Applications worksheet includes a full named ledger and 86 proposed outside credits',async()=>{
  const [publication,baselines,library]=await Promise.all([
    json('dist/data/publication-index.json'),json('dist/data/baseline-index.json'),json('dist/data/plan-library-index.json')
  ]);
  const index=publication.plans.filter(plan=>plan.modelId===modelId);
  assert.deepEqual(index.map(plan=>plan.routeIds),[[routeId]]);
  assert.equal(index[0].publicationReady,true);
  const baseline=baselines.baselines[[modelId,routeId,'online'].join('|')];
  assert.equal(baseline.researchStatus,'research-ready');
  assert.deepEqual(baseline.validation,{academicCountsValid:true,policyChecksComplete:true});
  assert.deepEqual([baseline.summary.transferCredits,baseline.summary.universityCredits,baseline.summary.totalCredits],[86,34,120]);
  assert.deepEqual(library.plans[routeId].start,{outside:86,university:34,total:120});
  assert.deepEqual(Object.fromEntries(['Study.com','Sophia','University'].map(provider=>[provider,credits(baseline.rows.filter(row=>row.provider===provider))])),{'Study.com':64,Sophia:22,University:34});
  assert.equal(new Set(baseline.rows.map(row=>row.requirementId)).size,40);
  assert(baseline.rows.every(row=>row.status==='planned'&&row.code));
  for(const [category,count] of [['major',39],['general-education',41],['elective',40]]){
    assert.equal(credits(model.requirements.filter(row=>row.category===category)),count);
  }
});

test('the reviewed and university-only choices retain exact source scope and distinct residency courses',()=>{
  const sources=new Map(model.sources.map(source=>[source.id,source]));
  for(const providers of [['Sophia','Study.com'],['Sophia'],['Study.com'],[]]){
    const plan=Planner.generate(model,{providers,allowConditional:false,priority:'transfer',completed:[]});
    assert.equal(plan.validation.academicCountsValid,true);
    assert.equal(plan.totals.accounted,120);
    const outside=plan.rows.filter(row=>row.option.provider!=='University');
    const native=plan.rows.filter(row=>row.option.provider==='University');
    assert.equal(new Set(native.map(row=>row.option.code)).size,native.length);
    assert.equal(new Set(outside.map(row=>row.option.code)).size,outside.length);
    assert(outside.every(({option})=>option.recommendationStart<='2026-12-07'&&option.recommendationEnd>='2026-12-07'&&sources.get(option.identitySourceIds[0])?.kind==='ace'));
    assert(outside.every(({option,requirementId})=>option.degreePlacementEvidence.modelId===modelId&&option.degreePlacementEvidence.requirementId===requirementId));
    assert.equal(credits(native.filter(row=>row.category==='major'&&row.upper))>=27,true);
    assert.equal(plan.sequence.some(step=>step.executionBlocked),false);
    const codes=plan.sequence.map(step=>step.code);
    assert(codes.indexOf('ARIN 475')<codes.indexOf('ARIN 495'));
    assert(codes.indexOf('PACE 111T')<codes.indexOf('DATA 200'));
    if(!providers.length){
      assert.equal(plan.totals.institutional,120);
      assert(codes.includes('DATA 330')&&codes.includes('NSCI 103')&&codes.includes('CIFS 300'));
      assert(codes.indexOf('DATA 320')<codes.indexOf('DATA 335'));
      assert(codes.indexOf('WRTG 112')<codes.indexOf('WRTG 393'));
    }
  }
});
