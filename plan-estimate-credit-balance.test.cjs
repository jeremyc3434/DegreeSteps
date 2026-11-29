const test=require('node:test'),assert=require('node:assert/strict');
const Estimate=require('./dist/plan-estimate-engine.js'),Planner=require('./dist/planner.js');
const rates=require('./dist/data/plan-estimate-rates.json');
const liberty=require('./dist/data/curricula/liberty.json').models.find(model=>model.id==='curriculum-liberty-psychology-bs-online');
const gcu=require('./dist/data/curricula/gcu-bsba-campus.json').models[0];
const clone=structuredClone,row=(plan,id)=>plan.rows.find(item=>item.requirementId===id);
const fixedLoad={universityUnitsPerTermMin:18,universityUnitsPerTermMax:18};
function libertyFixture({native=false,completed=[]}={}){
 const program=clone(liberty),policy=Planner.creditBalancePolicy(program),binding=policy.equivalencies[0];
 const optionSelections=clone(program.reviewedBaselineChoices.optionSelections);
 if(native)optionSelections[binding.requirementId]=program.requirements.find(req=>req.id===binding.requirementId).options.find(option=>option.provider==='University').id;
 const providers=[...new Set(program.requirements.flatMap(req=>req.options.map(option=>option.provider)))].filter(provider=>provider!=='University');
 const plan=Planner.generate(program,{providers,priority:'transfer',allowConditional:false,optimizationNodeBudget:0,optionSelections,completed});
 assert.equal(plan.validation.academicCountsValid,true,JSON.stringify(plan.blockers));
 return{program,plan,rates,assumptions:fixedLoad};
}

test('the reviewed Liberty shortfall prices 39 actual university credits and retains unknown CLI prices',()=>{
 const input=libertyFixture(),before=JSON.stringify(input),result=Estimate.calculate(input),policy=Planner.creditBalancePolicy(input.program);
 assert.equal(result.available,true,result.reason);assert.equal(result.status,'partial-range');
 assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.universityUnits,result.counts.remainingUniversityUnits,result.counts.finishedUnits],[120,81,39,39,0]);
 assert.equal(row(input.plan,policy.equivalencies[0].requirementId).credits,3);
 assert.equal(row(input.plan,policy.balanceRequirementIds[0]).option.code,'INFT 151');
 assert.deepEqual(result.timing.universityTerms,{min:3,max:3});
 assert.deepEqual(result.costs.universityTuition,{min:36*410+3*475,max:36*410+3*475});
 assert.deepEqual(result.costs.universityFees,{min:3*349+100,max:3*349+100});
 assert.equal(result.costs.providerBreakdown.find(item=>item.provider==='Christian Leaders Institute').cost,null);
 assert.equal(result.costs.outsideCourses,null,'The missing CLI purchase quote is not a free course claim');
 assert(result.costs.missing.some(note=>/Christian Leaders Institute/.test(note)));
 assert.equal(JSON.stringify(input),before,'An estimate must not repair or mutate the academic ledger');
});

test('the native Liberty choice ignores its inactive zero-credit balance and prices the original 42 university credits',()=>{
 const input=libertyFixture({native:true}),before=JSON.stringify(input),result=Estimate.calculate(input),balance=row(input.plan,input.program.degreeCreditBalancePolicy.balanceRequirementIds[0]);
 assert.equal(balance.credits,0);assert.equal(balance.option,null);
 assert.equal(result.available,true,result.reason);assert.equal(result.status,'planning-range');
 assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.universityUnits,result.counts.remainingUniversityUnits,result.counts.finishedUnits],[120,78,42,42,0]);
 assert.deepEqual(result.costs.universityTuition,{min:36*410+6*475,max:36*410+6*475});
 assert(!result.costs.providerBreakdown.some(item=>item.provider==='Christian Leaders Institute'));
 assert.equal(JSON.stringify(input),before);
});

test('reported original transfer and named balance work are excluded from remaining purchases and university tuition',()=>{
 const active=libertyFixture(),policy=active.program.degreeCreditBalancePolicy,ids=[policy.equivalencies[0].requirementId,policy.balanceRequirementIds[0]];
 const completed=ids.map(id=>{const selected=row(active.plan,id);return{requirementId:id,optionId:selected.option.id,status:'reported'};});
 const input=libertyFixture({completed}),result=Estimate.calculate(input);
 assert.equal(result.available,true,result.reason);
 assert.deepEqual([result.counts.outsideUnits,result.counts.universityUnits,result.counts.remainingUniversityUnits,result.counts.finishedUnits],[81,39,38,4]);
 assert.deepEqual(result.costs.universityTuition,{min:36*410+2*475,max:36*410+2*475});
 assert(!result.costs.providerBreakdown.some(item=>item.provider==='Christian Leaders Institute'),'Reported THE 101 is not bought again');
});

test('balance quantities, identities, policies and inactive completion claims fail closed',()=>{
 const edits=[
  input=>{row(input.plan,'theo-104').credits=4;},
  input=>{row(input.plan,'theo-104').nativeRequirementCredits=3;},
  input=>{row(input.plan,'theo-104').option.sourceCredits=4;},
  input=>{row(input.plan,'theo-104').option.code='FORGED 101';},
  input=>{row(input.plan,input.program.degreeCreditBalancePolicy.balanceRequirementIds[0]).credits=2;},
  input=>{row(input.plan,input.program.degreeCreditBalancePolicy.balanceRequirementIds[0]).creditBalanceDerived=false;},
  input=>{input.program.degreeCreditBalancePolicy.enabled=false;},
 ];
 for(const edit of edits){const input=libertyFixture();edit(input);assert.equal(Estimate.calculate(input).available,false,edit.toString());}
 for(const edit of [
  balance=>{balance.status='reported';},balance=>{balance.institutional=true;},balance=>{balance.upper=true;},balance=>{balance.sourceIds=['invented-proof'];},balance=>{balance.nativeRequirementCredits=1;},balance=>{balance.creditBalanceDerived=false;},
 ]){
  const input=libertyFixture({native:true});edit(row(input.plan,input.program.degreeCreditBalancePolicy.balanceRequirementIds[0]));
  assert.equal(Estimate.calculate(input).available,false,edit.toString());
 }
 const ordinary=libertyFixture({native:true});row(ordinary.plan,'univ-104').option=null;
 assert.equal(Estimate.calculate(ordinary).available,false,'An ordinary empty requirement is not an inactive reviewed balance');
});

// GCU has no published estimate binding. This explicit synthetic per-credit
// rate tests the existing earned-credit mechanism without claiming a GCU quote.
function gcuFixture(active){
 const program=clone(gcu),policy=Planner.creditBalancePolicy(program),binding=policy.equivalencies.find(item=>item.requirementId==='bus352');
 const optionSelections=Object.fromEntries(program.requirements.filter(req=>!policy.balanceRequirementIds.includes(req.id)).map(req=>[req.id,req.options.find(option=>option.provider==='University').id]));
 if(active)optionSelections[binding.requirementId]=binding.options[0].optionId;
 const providers=active?[binding.options[0].provider]:[];
 const plan=Planner.generate(program,{providers,priority:'transfer',allowConditional:true,optimizationNodeBudget:0,optionSelections});
 assert.equal(plan.validation.academicCountsValid,true,JSON.stringify(plan.blockers));
 const entry={id:'synthetic-gcu-credit-balance-rate',school:program.school,modelIds:[program.id],catalogs:[program.catalogYear],creditSystem:'semester',modality:'campus',degreeUnits:120,tuition:{type:'per-credit',rate:450},pace:{min:1,max:18,defaultMin:12,defaultMax:18},feesPerTerm:0,oneTimeFees:0,feeBreakdown:[{label:'Synthetic fixture zero fee',frequency:'one-time',amount:0}],termLabel:'semester',termMonths:null,sourceIds:['synthetic-gcu-rate']};
 return{program,plan,rates:{...rates,entries:[entry],sources:[...rates.sources,{id:'synthetic-gcu-rate',title:'Synthetic estimator fixture, not a GCU quote',url:'https://example.invalid/gcu-rate-fixture',checkedOn:rates.checkedOn}]},assumptions:fixedLoad};
}

test('GCU retains parity for active named balance and inactive balances using its actual awarded credits',()=>{
 for(const active of [false,true]){
  const input=gcuFixture(active),before=JSON.stringify(input),result=Estimate.calculate(input);
  assert.equal(result.available,true,result.reason);
  assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.universityUnits,result.counts.remainingUniversityUnits],[120,active?3:0,active?117:120,active?117:120]);
  assert.deepEqual(result.costs.universityTuition,{min:(active?117:120)*450,max:(active?117:120)*450});
  const balances=input.plan.rows.filter(item=>item.creditBalanceDerived);
  assert.equal(balances.filter(item=>item.option!==null).length,active?1:0);
  assert.equal(balances.reduce((sum,item)=>sum+item.credits,0),active?1:0);
  assert.equal(JSON.stringify(input),before);
 }
 const tampered=gcuFixture(true);row(tampered.plan,'bus352').nativeRequirementCredits=3;
 assert.equal(Estimate.calculate(tampered).available,false);
});
