/** School overlays must compose without moving or changing other reviewed prices. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mergePhoenixRates} from './phoenix-graduate-metadata.mjs';
import {refreshFactory} from './refresh-plan-factory.mjs';

const read=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
const rates=await read('content/estimates/plan-estimate-rates.json');
const packet=await read('content/estimates/phoenix-graduate-rates-2026-11-27.json');
const ids=new Set(packet.entries.map(entry=>entry.id));
const tesu=rates.entries.find(entry=>entry.id==='tesu-standard-business-expansion-20261205');
assert(tesu,'Use the actual later TESU cohort that exposed the writer-order failure');
const base=()=>({...structuredClone(rates),entries:structuredClone(rates.entries.filter(entry=>!ids.has(entry.id)&&entry.id!==tesu.id))});

test('a later TESU profile does not invalidate an already applied Phoenix packet',()=>{
 const phoenixFirst=mergePhoenixRates(base(),packet);
 phoenixFirst.entries.push(structuredClone(tesu));
 const before=JSON.stringify(phoenixFirst),replayed=mergePhoenixRates(phoenixFirst,packet);
 assert.equal(JSON.stringify(replayed),before,'Replaying an exact overlay must not shuffle other schools or require another write');
 assert.equal(JSON.stringify(phoenixFirst),before,'The merge must not mutate its input');
 assert.deepEqual(replayed.entries.filter(entry=>ids.has(entry.id)),packet.entries);
 assert.deepEqual(replayed.entries.at(-1),tesu);
 assert.deepEqual(replayed.sources,rates.sources,'Review dates, hashes, captures and unrelated evidence remain exact');
});

test('either writer order retains exact source-bound prices and repeating it is idempotent',()=>{
 const tesuFirst=base();tesuFirst.entries.push(structuredClone(tesu));
 const before=structuredClone(tesuFirst),merged=mergePhoenixRates(tesuFirst,packet);
 assert.deepEqual(merged.entries.filter(entry=>!ids.has(entry.id)),before.entries);
 assert.deepEqual(merged.entries.filter(entry=>ids.has(entry.id)),packet.entries);
 assert.deepEqual(merged.sources,before.sources);
 assert.deepEqual(mergePhoenixRates(merged,packet),merged);
 assert.deepEqual(tesuFirst,before);
 const drifted=structuredClone(merged),target=drifted.entries.find(entry=>ids.has(entry.id));
 target.tuition.rate=1;
 assert.deepEqual(mergePhoenixRates(drifted,packet),merged,'A replay restores the exact reviewed packet without changing its position or review date');
});

test('order independence preserves existing ownership and immutable-source conflict guards',()=>{
 const conflictingOwner=structuredClone(rates);
 conflictingOwner.entries.push({...structuredClone(packet.entries[0]),id:'another-reviewed-phoenix-owner'});
 assert.throws(()=>mergePhoenixRates(conflictingOwner,packet),/Another reviewed estimate already owns/);
 const changedEvidence=structuredClone(rates);
 changedEvidence.sources.find(source=>source.id===packet.sources[0].id).checkedOn='2026-12-05';
 assert.throws(()=>mergePhoenixRates(changedEvidence,packet),/prior Phoenix source may not silently change/);
});

test('factory applies the validated Phoenix packet before exporting prices and stops on a rejected overlay',async()=>{
 let memory=base(),exported;
 memory.entries.push(structuredClone(tesu));
 await refreshFactory({execute:async step=>{
  if(step.script==='scripts/phoenix-graduate-metadata.mjs'){
   assert.deepEqual(step.args,['--apply-rates']);memory=mergePhoenixRates(memory,packet);
  }
  if(step.script==='scripts/build-plan-estimate-rates.mjs'){
   assert.deepEqual(memory.entries.filter(entry=>ids.has(entry.id)),packet.entries);exported=structuredClone(memory);
  }
  return {status:0};
 },emit:()=>{}});
 assert.deepEqual(exported.entries.find(entry=>entry.id===tesu.id),tesu);
 const calls=[];
 await assert.rejects(refreshFactory({check:true,execute:async step=>{
  calls.push(step.script);
  if(step.script==='scripts/phoenix-graduate-metadata.mjs'){
   assert.deepEqual(step.args,['--apply-rates','--check']);return {status:1};
  }
  return {status:0};
 },emit:()=>{}}),/stopped at scripts\/phoenix-graduate-metadata/);
 assert(!calls.includes('scripts/build-plan-estimate-rates.mjs'),'Failed source-bound metadata cannot feed public cost estimates');
 assert(!calls.includes('scripts/build-academic-registry.mjs'));
});
