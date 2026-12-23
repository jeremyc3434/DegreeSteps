import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import Planner from './dist/planner.js';
import {loadKit,kitsRoot} from './scripts/pathway-factory/lib.mjs';
import {migrate} from './scripts/pathway-factory/migrate-liberty.mjs';
import {compileProgram} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const committed=await loadKit(join(kitsRoot,'liberty')),fresh=await migrate();
const migratedSlugs=new Set(fresh.programs.map(program=>program.slug));
const kit={...committed,school:fresh.school,equivalencies:fresh.equivalencies,
 providers:new Map([...fresh.providers].map(([name,provider])=>[name,{...provider,file:committed.providers.get(name).file}])),
 programs:[...fresh.programs.map(program=>({...program,file:committed.programs.find(original=>original.slug===program.slug).file})),...committed.programs.filter(program=>!migratedSlugs.has(program.slug))]};
const target=value=>value.programs.find(program=>program.slug==='psychology-bs-online');
const balance=program=>program.requirements.find(row=>row.id===program.modelFields.degreeCreditBalancePolicy.balanceRequirementIds[0]);
const verify=value=>verifyKit(value,{asOf:'2026-12-18'}); // This roundtrip is built from current outputs, including the December 18 Batch 5 reviews and the December6 Geography review.
const creditErrors=result=>result.errors.filter(error=>error.code==='requirement-credits');

test('the real migrated Liberty balance verifies only after production compilation validates its exact policy',async()=>{
 const before=JSON.stringify([...kit.providers])+JSON.stringify(kit.programs),program=target(kit),model=compileProgram(kit,program),policy=Planner.creditBalancePolicy(model);
 assert(policy);assert.equal(balance(program).credits,0);
 assert.deepEqual(policy.balanceRequirementIds,['liberty-reviewed-the101-credit-balance']);
 assert.equal(model.requirements.find(row=>row.id===policy.balanceRequirementIds[0]).options[0].credits,1);
 assert.deepEqual((await verify(kit)).errors,[]);
 const historical=await verifyKit(kit,{asOf:'2026-12-01'});
 assert(historical.errors.some(error=>error.code==='school-date'),'The current migrated school revision cannot appear ready before its actual December6 review.');
 assert(historical.errors.some(error=>error.file==='school.json'&&error.code==='source-date-future'&&error.message.includes('liberty-study-geog200-current-guide-20261206')),'Referenced December6 receiving-guide evidence must remain future evidence on December1.');
 assert.equal(JSON.stringify([...kit.providers])+JSON.stringify(kit.programs),before,'Verification does not repair or mutate the migrated kit');
});

test('a valid balance policy does not allow an ordinary empty zero-credit requirement',async()=>{
 const changed=structuredClone(kit),program=target(changed);
 program.requirements.push({id:'ordinary-zero',code:'EMPTY 000',title:'Unsupported empty requirement',credits:0,category:'electives',institutionalOnly:true,sourceIds:[...balance(program).sourceIds],optionRows:[]});
 assert(Planner.creditBalancePolicy(compileProgram(changed,program)),'The ordinary row must not be hidden by an unrelated invalid policy');
 const errors=creditErrors(await verify(changed));
 assert(errors.some(error=>error.message.startsWith('ordinary-zero:')));
 assert(!errors.some(error=>error.message.startsWith('liberty-reviewed-the101-credit-balance:')));
});

test('edited balance policy proofs, named awards and row quantities keep the blocking requirement-credit error',async()=>{
 for(const edit of [
  program=>{program.modelFields.degreeCreditBalancePolicy.enabled=false;},
  program=>{program.modelFields.degreeCreditBalancePolicy.reviewedCatalog='2025-2026';},
  program=>{program.modelFields.degreeCreditBalancePolicy.sourceIds=[];},
  program=>{balance(program).sourceIds=[];},
  program=>{balance(program).optionRows=[];},
  program=>{balance(program).optionRows[0].inline.sourceCredits=2;},
  program=>{balance(program).credits=-1;},
 ]){
  const changed=structuredClone(kit),program=target(changed);edit(program);
  assert.equal(Planner.creditBalancePolicy(compileProgram(changed,program)),null,edit.toString());
  assert(creditErrors(await verify(changed)).some(error=>error.message.startsWith('liberty-reviewed-the101-credit-balance:')),edit.toString());
 }
});
