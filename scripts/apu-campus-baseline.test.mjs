import test from 'node:test';
import assert from 'node:assert/strict';
import {loadKit,resolveKitDir} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {compileKit,runGuards} from './pathway-factory/compile.mjs';
import Planner from '../dist/planner.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
const kit=await loadKit(resolveKitDir('azusa-pacific'));
test('APU exact campus ledger verifies with only the explicit four-credit accounting candidate held',async()=>{
 const result=await verifyKit(kit,{asOf:'2026-11-29'});assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);assert.equal(result.candidates.length,1);
 const {doc,documents}=compileKit(kit);assert.equal(await runGuards(kit,doc),1);assert.deepEqual(documents,[],'A research-stage kit has no publication target');
});
test('APU current exam basket cannot bypass the unchanged outside-coverage publication gate',()=>{
 const {doc}=compileKit(kit),model={...doc.models[0],sources:doc.sources};
 const plan=Planner.generate(model,{providers:['CLEP'],priority:'transfer',allowConditional:true,completed:[],optimizationNodeBudget:12000});
 assert.equal(plan.totals.accounted,120);assert.equal(plan.totals.external,27);assert.equal(plan.totals.institutional,93);
 assert(plan.totals.majorInstitutional>=15);assert(plan.totals.upper>=27);
 const quality=assessPathwayQuality({model,plan,asOf:'2026-11-29'});assert.equal(quality.publication.ready,false);
 assert.equal(model.completeExecutablePathway,false);assert(model.heldReason.includes('50%'));
});
