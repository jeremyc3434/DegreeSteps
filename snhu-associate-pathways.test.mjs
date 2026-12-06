import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import Planner from './dist/planner.js';
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';
import {compileKit} from './scripts/pathway-factory/compile.mjs';
import {kitsRoot,loadKit} from './scripts/pathway-factory/lib.mjs';

const kit=await loadKit(join(kitsRoot,'snhu'));
const {doc}=compileKit(kit);
const expected={
 'as-business-administration':[36,24,9],
 'as-accounting':[33,27,15],
 'as-marketing':[33,27,12],
 'as-finance':[30,30,9],
 'as-cybersecurity':[33,27,15]
};

test('reviewed SNHU associate baselines keep distinct named courses and satisfy degree and major residency',()=>{
 for(const [slug,[transferCredits,universityCredits,majorCredits]] of Object.entries(expected)){
  const model=doc.models.find(entry=>entry.id==='curriculum-snhu-'+slug);
  assert.equal(model.totalCredits,60,slug);
  const withSources={...model,sources:doc.sources};
  const route={...kit.school.routes.find(route=>route.id==='snhu-'+slug),modelId:model.id};
  const plan=Planner.generate(withSources,{providers:model.defaultProviders,allowConditional:false,priority:'transfer',completed:[],optimizationNodeBudget:12000});
  const institutionalMajor=plan.rows.filter(row=>row.category==='major'&&row.institutional).reduce((total,row)=>total+row.credits,0);
  assert.deepEqual([plan.totals.external,plan.totals.institutional,institutionalMajor],[transferCredits,universityCredits,majorCredits],slug);
  assert.equal(new Set(plan.rows.map(row=>row.option.receivingCode||row.option.code)).size,20,slug);
  assert.deepEqual(plan.validation.errors,[],slug);
  assert.deepEqual(plan.sequence.filter(step=>step.executionBlocked),[],slug);
  assert(assessPathwayQuality({model:withSources,plan,route,asOf:'2026-12-06'}).publication.ready,slug);
 }
});

test('new associate catalog links bind to their specific reviewed plans',async()=>{
 const publication=JSON.parse(await readFile(new URL('./dist/data/publication-index.json',import.meta.url),'utf8'));
 const aliases=JSON.parse(await readFile(new URL('./dist/data/degree-link-aliases.json',import.meta.url),'utf8'));
 for(const slug of Object.keys(expected)){
  const modelId='curriculum-snhu-'+slug,routeId='snhu-'+slug;
  assert(publication.plans.some(plan=>plan.modelId===modelId&&plan.publicationReady&&plan.routeIds.includes(routeId)),slug);
  const entry=aliases.aliases.find(alias=>alias.modelId===modelId&&alias.pathwayId===routeId&&alias.modality==='online');
  assert.equal(entry.url,kit.school.routes.find(route=>route.id===routeId).url,slug);
 }
 const finance=doc.models.find(model=>model.id==='curriculum-snhu-as-finance');
 const otherModels=doc.models.filter(model=>model.id!==finance.id);
 assert(!otherModels.some(model=>model.requirements.some(row=>row.options.some(option=>option.code==='NCC-CS 00396'))));
 const award=finance.requirements.find(row=>row.id==='fin330').options.find(option=>option.code==='NCC-CS 00396');
 assert.deepEqual([award.provider,award.receivingCode,award.credits,award.sourceCredits,award.evidence],['UPI Study','FIN330',3,3,'published']);
});
