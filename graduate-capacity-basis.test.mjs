import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {loadKit} from './scripts/pathway-factory/lib.mjs';
import {compileProgram} from './scripts/pathway-factory/compile.mjs';
import {MSML_PROGRAM,PROGRAM_URL} from './scripts/wgu-msml.mjs';

const require=createRequire(import.meta.url),Capacity=require('./dist/transfer-capacity.js'),Planner=require('./dist/planner.js');
const Catalog=require('./dist/program-catalog.js'),Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js');
const Workspace=require('./dist/plan-starter-workspace.js'),{worksheet}=require('./test-support/student-flow-harness.cjs');
const clone=value=>structuredClone(value),read=async path=>JSON.parse(await readFile(path,'utf8'));
const kit=await loadKit('content/pathway-kits/wgu');
function msml(){
 const model=compileProgram(kit,kit.programs.find(item=>item.slug===MSML_PROGRAM.slug));
 for(const row of model.requirements)row.options.push({id:'university-'+row.id,provider:'University',code:row.code,title:row.title,credits:row.credits,creditSystem:model.creditSystem,creditOrigin:'institutional',sourceIds:row.sourceIds,evidence:'published'});
 return model;
}
function planned(model){return Planner.generate(model,{providers:[],completed:[],allowConditional:false,priority:'transfer',optimizationNodeBudget:0});}
function assertUnestablished(result){
 assert.equal(result.programTransferPermission,'not-established');assert.equal(result.verifiedPolicy,false);
 assert.equal(result.transferLimit,null);assert.equal(result.remainingCapacity,null);assert.equal(result.policyHeadroom,null);
 assert.equal(result.overCapacityCredits,null);assert.equal(result.additionalTransferCurrentlyAllowed,null);
 assert.equal(result.university.minimum,null);assert.equal(result.university.remainingMinimum,null);
 assert.equal(result.fitAssessmentComplete,false);assert.deepEqual(result.eligibleOpenRequirementIds,[]);
}

test('the actual 31-CU MSML baseline keeps conservative solver bounds separate from available transfers',()=>{
 const program=msml(),plan=planned(program),before=JSON.stringify({program,plan});
 assert.equal(program.externalCreditPolicyBasis,'residency-ceiling-only');assert.equal(program.residencyMinimumBasis,'conservative-planning-bound');
 assert.equal(plan.totals.institutional,31);assert.equal(plan.totals.external,0);
 const result=Capacity.evaluate({program,plan});assertUnestablished(result);
 assert.equal(result.policyBasis,'residency-ceiling-only');assert.equal(result.university.planned,31);
 assert.deepEqual(result.modeledBounds,{transferLimit:11.5,remainingCapacity:11.5,policyHeadroom:11.5,universityMinimum:19.5});
 assert.deepEqual(result.documentedOptionRequirementIds,[]);assert.equal(result.acceptedCredits,0);assert.equal(result.reportedCredits,0);
 assert.equal(JSON.stringify({program,plan}),before,'presentation cannot rewrite academic constraints or student choices');
});

test('personal numeric scenarios remain estimates and do not establish graduate transfer permission',()=>{
 const program=msml(),plan=planned(program),input={policyScenario:{externalMaxCredits:10,institutionMinCredits:21}};
 const result=Capacity.evaluate({program,plan,input});assertUnestablished(result);
 assert.equal(result.policyBasis,'student-provided');assert.deepEqual(result.assumedPolicyFields,['externalMaxCredits','institutionMinCredits']);
 assert.deepEqual(result.modeledBounds,{transferLimit:10,remainingCapacity:10,policyHeadroom:10,universityMinimum:21});
 assert.equal(program.externalMaxCredits,15.5);assert.equal(program.institutionMinCredits,19.5);
});

test('the three explicitly qualified MBA baselines retain their course totals without advertising residency ceilings as transfers',()=>{
 for(const [slug,total]of [['master-of-business-administration',34],['mba-information-technology-management',35],['mba-healthcare-administration',36]]){
  const model=compileProgram(kit,kit.programs.find(item=>item.slug===slug));
  assert.equal(model.externalCreditPolicyBasis,'residency-ceiling-only');assert.equal(model.residencyMinimumBasis,'conservative-planning-bound');
  for(const row of model.requirements)row.options.push({id:'university-'+row.id,provider:'University',code:row.code,title:row.title,credits:row.credits,creditSystem:model.creditSystem,creditOrigin:'institutional',sourceIds:row.sourceIds,evidence:'published'});
  const plan=planned(model),before=JSON.stringify({model,plan}),result=Capacity.evaluate({program:model,plan});
  assertUnestablished(result);assert.equal(result.university.planned,total);assert.equal(plan.totals.institutional,total);assert.equal(plan.totals.external,0);
  assert.equal(result.modeledBounds.universityMinimum,model.institutionMinCredits);
  assert.equal(JSON.stringify({model,plan}),before);
 }
});

test('ceiling-only presentation preserves existing university progress and reported outside records',()=>{
 const program=msml(),plan=planned(program);
 plan.rows[0]={...plan.rows[0],status:'confirmed'};
 plan.rows[1]={...plan.rows[1],status:'reported',option:{...plan.rows[1].option,provider:'Institutional transfer',code:'ORIGINAL-501',creditOrigin:'institutional',sourceCredits:3,sourceCreditSystem:'competency-unit'}};
 const before=JSON.stringify({program,plan}),result=Capacity.evaluate({program,plan});assertUnestablished(result);
 assert.equal(result.university.accepted,3);assert.equal(result.university.planned,25);
 assert.equal(result.reportedCredits,3);assert.equal(result.acceptedCredits,0);assert.equal(result.modeledBounds.remainingCapacity,8.5);
 assert.equal(JSON.stringify({program,plan}),before);
});

test('the published undergraduate TESU and Liberty budgets retain their numeric policy capacity',async()=>{
 const registry=await read('dist/data/curriculum-registry.json'),reference=registry.models.find(model=>model.id==='curriculum-tesu-bsba-finance');assert(reference);
 const pack=await read('dist/'+reference.path),tesu=(pack.models||[pack]).find(model=>model.id===reference.id);assert(tesu);
 const t=Capacity.evaluate({program:tesu});assert.equal(t.verifiedPolicy,true);assert.equal(t.policyBasis,'program-policy');
 assert.equal(t.transferLimit,105);assert.equal(t.remainingCapacity,105);assert.equal(t.university.minimum,15);assert.equal(t.programTransferPermission,undefined);
 const liberty=(await read('dist/data/curricula/liberty.json')).models.find(model=>model.id==='curriculum-liberty-psychology-bs-online');assert(liberty);
 const input={providers:[...new Set(liberty.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(name=>name!=='University'),completed:[],allowConditional:false,priority:'transfer',optimizationNodeBudget:0,optionSelections:clone(liberty.reviewedBaselineChoices.optionSelections)};
 const l=Capacity.evaluate({program:liberty,plan:Planner.generate(liberty,input),input});
 assert.equal(l.verifiedPolicy,true);assert.equal(l.transferLimit,90);assert.equal(l.university.minimum,30);assert.equal(l.programTransferPermission,undefined);
 assert.equal(l.remainingCapacity,9);assert.equal(l.modeledBounds,undefined);
});

test('graduate course counts render without an available-transfer headline or a published 19.5-CU minimum',()=>{
 const program=msml(),plan=planned(program),html=Workspace.capacityHTML({program,plan,state:{}});
 assert.match(html,/31\s+CUs/);assert.match(html,/No outside course matches are verified/i);
 assert.doesNotMatch(html,/11\.5|19\.5|Room under limit|Overall transfer limit|still required|Check credit limits|not entered/);
 const assumed=Workspace.capacityHTML({program,plan,state:{scenarios:{[program.id]:{policyScenario:{externalMaxCredits:10,institutionMinCredits:21}}}}});
 assert.match(assumed,/personal|your.*estimates|planning estimates/i);assert.doesNotMatch(assumed,/verified.*10|Room under limit/);
});

test('the production plan-check dialog describes the actual all-WGU baseline rather than a published residency minimum',async()=>{
 const program=msml(),route={id:MSML_PROGRAM.routeIds[0],modelId:program.id,title:program.title,school:program.school,level:'master',modalities:['online'],paceModel:'competency-subscription',url:PROGRAM_URL,degreeCredits:31,creditUnit:'competency-unit',subjects:['business'],goals:['any-degree','career-growth']};
 const catalog=Catalog.merge({pathways:[route]},{programs:[]}),state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);
 const ui=worksheet(state,{catalog,models:[program]});await ui.click({action:'checks'});
 const html=ui.dialog().html;assert.match(html,/Your plan uses 31 competency units at Western Governors University/);
 assert.match(html,/No outside course matches are verified for this DegreeSteps baseline/);
 assert.match(html,/conservative residency calculation does not establish outside-credit eligibility/);
 assert.doesNotMatch(html,/published residency rule requires|19\.5|11\.5|published policy checks fit/);
 assert.equal(ui.draft().plan.totals.institutional,31);assert.equal(ui.draft().plan.totals.external,0);
});
