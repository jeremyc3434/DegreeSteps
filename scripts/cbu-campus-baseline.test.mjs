import test from 'node:test';
import assert from 'node:assert/strict';
import {loadKit,resolveKitDir} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {compileKit,runGuards} from './pathway-factory/compile.mjs';
import Planner from '../dist/planner.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
const kit=await loadKit(resolveKitDir('california-baptist'));
test('CBU campus Management BS has a balanced named ledger and independent residence/upper/exam limits',async()=>{
 const result=await verifyKit(kit,{asOf:'2026-11-29'});assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);
 const {doc,documents}=compileKit(kit);assert.equal(await runGuards(kit,doc),1);assert.deepEqual(documents,[]);
});
test('CBU publishes no external award and cannot bypass the outside-credit publication standard',()=>{
 const {doc}=compileKit(kit),model={...doc.models[0],sources:doc.sources};
 const plan=Planner.generate(model,{providers:[],priority:'transfer',allowConditional:true,completed:[],optimizationNodeBudget:12000});
 assert.equal(plan.totals.accounted,124);assert.equal(plan.totals.external,0);assert.equal(plan.totals.institutional,124);assert(plan.totals.upper>=39);
 const quality=assessPathwayQuality({model,plan,asOf:'2026-11-29'});assert.equal(quality.publication.ready,false);assert.equal(model.completeExecutablePathway,false);
});
