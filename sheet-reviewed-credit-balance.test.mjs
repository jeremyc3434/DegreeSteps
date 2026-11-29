import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash,webcrypto} from 'node:crypto';
import {applyLibertyCLIShortfallReview} from './scripts/liberty-cli-shortfall-review.mjs';
import {compilePathwayArtifacts} from './scripts/build-pathway-quality-report.mjs';
const root=import.meta.dirname,require=createRequire(import.meta.url),copy=structuredClone;
const {reviewedBaselineState}=require('./dist/sheet.js'),Planner=require('./dist/planner.js'),Catalog=require('./dist/program-catalog.js'),Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js');
const read=async p=>JSON.parse(await fs.readFile(root+'/'+p,'utf8'));
const model=applyLibertyCLIShortfallReview((await read('dist/data/curricula/liberty.json')).models.find(m=>m.id==='curriculum-liberty-psychology-bs-online'));
const registry=await read('dist/data/curriculum-registry.json'),entry=registry.models.find(e=>e.id===model.id),base=Catalog.attachRegistry(Catalog.merge(await read('dist/data/pathways.json'),await read('dist/data/program-catalog.json')),registry);
const assets={};for(const p of ['planner.js','course-assessment.js','data/curriculum-registry.json'])assets['/'+p]=await fs.readFile(root+'/dist/'+p,'utf8');assets['/'+entry.path]=JSON.stringify({models:[model]});
const artifacts=compilePathwayArtifacts({models:[model],entries:[entry],catalog:base,registry:{revision:'academic-v1:'+'a'.repeat(64)},references:await read('dist/data/research-references.json'),asOf:'2026-11-29',inputHashes:Object.fromEntries(Object.entries(assets).map(([path,body])=>[path,createHash('sha256').update(body).digest('hex')]))});artifacts.publicationIndex.curriculumFingerprint=Catalog.publicationFingerprint(registry);
const catalog=Catalog.attachPublicationIndex(base,artifacts.publicationIndex,registry),pathway=catalog.pathways.find(r=>r.modelId===model.id);
const state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),pathway),null,catalog);state.profile.modality='online';
const input={state,catalog,model,pathway,index:artifacts.baselineIndex,readAsset:async p=>assets[p],Planner,Catalog,Sheet,Journey,asOf:'2026-11-29',subtle:webcrypto.subtle};

test('a new reviewed Liberty plan opens with its real81transfer credits and derived1credit university course',async()=>{
 const before=copy(state),result=await reviewedBaselineState(input);assert(result);assert.deepEqual(state,before);
 const draft=Journey.buildDraft(result,catalog,[model]);assert.equal(draft.plan.validation.valid,true);
 assert.deepEqual([draft.plan.totals.external,draft.plan.totals.institutional,draft.plan.totals.accounted],[81,39,120]);
 const settings=result.scenarios[model.id],balanceId=model.degreeCreditBalancePolicy.balanceRequirementIds[0];
 assert(settings.providers.includes('Christian Leaders Institute'));assert.deepEqual(settings.optionSelections||{},{});
 assert.equal(settings.suggestedChoices.optionSelections[balanceId],undefined,'Derived university work is recalculated, never manually pinned.');
 assert.equal(draft.plan.rows.find(row=>row.requirementId===balanceId).credits,1);
 assert.deepEqual(result.learning,[]);assert.equal(draft.plan.totals.confirmed,0);assert.equal(draft.plan.totals.reported,0);
});
test('reviewed startup never broadens an explicit provider list or replaces saved learning',async()=>{
 for(const change of [value=>{value.scenarios[model.id]={providers:[]};},value=>{value.scenarios[model.id]={providers:['Sophia']};},value=>{value.learning=[{id:'private-record',status:'earned',provider:'University',title:'Prior learning'}];}]){
  const selected=copy(state);change(selected);const original=copy(selected);assert.equal(await reviewedBaselineState({...input,state:selected}),null);assert.deepEqual(selected,original);
 }
});
test('a self-consistent receipt cannot turn an ordinary row into an empty derived requirement',async()=>{
 const index=copy(input.index),baseline=Object.values(index.baselines)[0],row=baseline.rows.find(row=>row.credits===3&&row.provider==='University');
 Object.assign(row,{optionId:null,provider:null,code:null,credits:0});
 const {revision,...body}=index;index.revision='baselines-v1:'+createHash('sha256').update(JSON.stringify(body)).digest('hex');
 assert.equal(await reviewedBaselineState({...input,index}),null);
});
