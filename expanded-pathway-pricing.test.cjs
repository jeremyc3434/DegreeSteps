/* Published tuition is bound to an exact reviewed curriculum, not borrowed by school name. */
const test=require('node:test'),assert=require('node:assert/strict');
const Catalog=require('./dist/program-catalog.js'),Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js'),Savings=require('./dist/savings-engine.js'),Comparison=require('./dist/plan-comparison-engine.js'),Cost=require('./dist/cost-engine.js');
const costs=require('./dist/data/cost-comparisons.json'),catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
const copy=value=>JSON.parse(JSON.stringify(value));
const cases=[['liberty-online-expansion','liberty-online'],['liberty-residential-expansion','liberty-residential']];
function fixture(name,entryId){const program=copy(require('./dist/data/curricula/'+name+'.json').models[0]),route=catalog.pathways.find(item=>item.modelId===program.id);assert(route,'Compiled route must be attached');let state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);state.profile.modality=program.format==='Online'?'online':'campus';state.profile.hasPrior='none';return{program,route,state,entry:costs.entries.find(item=>item.id===entryId),draft(){return Journey.buildDraft(this.state,catalog,[this.program]);}};}

test('both new compiled curricula carry exact reviewed tuition sources and return provisional published estimates',()=>{
 for(const [name,entryId]of cases){const f=fixture(name,entryId),binding=f.program.tuitionComparison;assert.equal(binding?.entryId,entryId);assert.equal(binding.catalogYear,'2026-2027');assert.equal(binding.checkedOn,'2026-11-16');assert(f.program.sources.some(source=>source.url===binding.sourceUrl));assert(f.entry.sources.some(source=>source.url===binding.sourceUrl));const d=f.draft(),before=JSON.stringify([f.state,d,costs]),estimate=Savings.calculate(f.state,d,costs);assert.equal(estimate.available,true,estimate.reason);assert.equal(estimate.entryId,entryId);assert.equal(estimate.rateBasis,'published');assert.equal(estimate.provisional,true);assert.equal(estimate.earned.transferCredits,0);assert.equal(estimate.confirmed.tuitionAvoided,0);assert.equal(JSON.stringify([f.state,d,costs]),before);assert(estimate.projected.afterTuition>0);assert.equal(estimate.assumptions.publishedRateCase,entryId==='liberty-online'?'online-undergraduate':'residential-undergraduate');}
});
test('remaining university tuition follows the exact online threshold or residential band after actual allocation',()=>{
 for(const [name,entryId]of cases){const f=fixture(name,entryId),d=f.draft(),remaining=d.plan.rows.filter(row=>row.status==='planned'&&row.institutional).reduce((sum,row)=>sum+row.credits,0),estimate=Comparison.remainingCosts(d,f.state,costs),expected=Cost.calculate({...f.entry,totalUnits:remaining,scenarioTransferLimit:0},{transferUnits:0,outsideBudget:0,unitsPerTerm:f.entry.pace.defaultUnits});assert.equal(estimate.universityTuition,expected.afterTuition);assert.equal(estimate.universityTerms,expected.afterTerms);assert.equal(estimate.items[0].source,f.entry.sources[0].url);assert.equal(estimate.total,null,'Unverified fees do not become a complete degree price');}
});
test('a student part-time pace retains published per-credit and semester-band arithmetic',()=>{
 for(const [name,entryId]of cases){const f=fixture(name,entryId);f.state.savings={[f.program.id]:{unitsPerTerm:6}};const d=f.draft(),estimate=Savings.calculate(f.state,d,costs),expected=Cost.calculate(f.entry,{transferUnits:estimate.projected.transferCredits,outsideBudget:2000,unitsPerTerm:6});assert.equal(estimate.available,true);assert.equal(estimate.projected.afterTuition,expected.afterTuition);assert.equal(estimate.projected.afterTerms,expected.afterTerms);assert.equal(estimate.assumptions.unitsPerTerm,6);}
});
test('completed receiving-university work is removed from future tuition without creating outside transfer credit',()=>{
 for(const [name,entryId]of cases){const f=fixture(name,entryId),original=f.draft(),row=original.plan.rows.find(item=>item.status==='planned'&&item.institutional&&item.option?.code&&item.credits===3);assert(row,'Need an actual remaining university course');const requirement=f.program.requirements.find(item=>item.id===row.requirementId),before=Comparison.remainingCosts(original,f.state,costs),sourceBefore=JSON.stringify(f.state.learning);f.state=Sheet.recordProgress(f.state,f.program,requirement,row.option,'completed');const updated=f.draft(),after=Comparison.remainingCosts(updated,f.state,costs);const remaining=updated.plan.rows.filter(item=>item.status==='planned'&&item.institutional).reduce((sum,item)=>sum+item.credits,0),expected=Cost.calculate({...f.entry,totalUnits:remaining,scenarioTransferLimit:0},{transferUnits:0,outsideBudget:0,unitsPerTerm:f.entry.pace.defaultUnits});assert.equal(updated.plan.totals.institutional,original.plan.totals.institutional);assert.equal(after.universityTuition,expected.afterTuition);assert(after.universityTuition<=before.universityTuition);assert.equal(Savings.calculate(f.state,updated,costs).earned.transferCredits,0);assert.equal(sourceBefore,'[]');assert.equal(f.state.learning.length,1);assert.equal(f.state.learning[0].provider,'University');}
});
test('cross-school, format, unit, level, year, total and source mismatches do not acquire a published tuition model',()=>{
 const f=fixture(...cases[0]),d=f.draft();
 const changes=[p=>p.school='Another University',p=>p.format='Residential',p=>p.format='',p=>p.creditSystem='quarter',p=>p.level='master',p=>p.totalCredits=121,p=>p.catalogYear='2025-2026',p=>p.tuitionComparison.checkedOn='2026-02-30',p=>p.tuitionComparison.sourceUrl='https://example.edu/tuition',p=>p.sources=p.sources.filter(source=>source.url!==p.tuitionComparison.sourceUrl),p=>p.tuitionComparison.entryId='missing-price-entry',p=>p.auditProvenance={status:'student-provided',independentlyVerified:false}];
 for(const mutate of changes){const altered=copy(d);mutate(altered.program);const estimate=Savings.calculate(f.state,altered,costs);assert.equal(estimate.available,false,JSON.stringify(altered.program.tuitionComparison));assert.equal(estimate.reasonCode,'cost-model-needed');assert.equal(estimate.projected.afterTuition,null);assert.equal(estimate.projected.netDifference,null);}
});
test('a renamed unrelated curriculum does not inherit a binding just from its institution',()=>{const f=fixture(...cases[0]),d=f.draft();delete d.program.tuitionComparison;const estimate=Savings.calculate(f.state,d,costs);assert.equal(estimate.available,false);assert.equal(estimate.reasonCode,'course-map-needed');assert.equal(estimate.projected.afterTuition,null);});
test('every unresolved academic-policy question stays visible ahead of the provisional money explanation',()=>{
 const f=fixture(...cases[0]);f.program.policyReview=[...(f.program.policyReview||[]),{field:'testPolicy',status:'unverified',message:'Confirm the exact additional source limit.'},{field:'testOtherPolicy',status:'unverified',message:'Confirm the separate course-age rule.'}];const d=f.draft(),questions=d.plan.validation.errors.filter(error=>error.code==='policy_review'),estimate=Savings.calculate(f.state,d,costs);assert(questions.length>=2);assert(questions.some(question=>question.message==='Confirm the exact additional source limit.'));assert(questions.some(question=>question.message==='Confirm the separate course-age rule.'));assert.equal(estimate.available,true);assert.equal(estimate.provisional,true);for(const [index,question]of questions.entries())assert.equal(estimate.notes[index],'DegreeSteps is researching this school rule: '+question.message);assert.equal(f.program.alternativeMaxCredits,undefined,'No unverified cap is invented to allow the financial scenario');
});
test('provisional policy questions never bypass numerical residency or conflicting-course validation',()=>{
 const f=fixture(...cases[0]),d=f.draft(),impossible=copy(d);impossible.program.institutionMinCredits=121;let estimate=Savings.calculate(f.state,impossible,costs);assert.equal(estimate.available,false);assert.equal(estimate.reasonCode,'plan-needs-review');assert.equal(estimate.projected.afterTuition,null);
 const conflict=copy(d);conflict.plan.setupIssues=[...(conflict.plan.setupIssues||[]),{code:'invalid_selection',message:'Selected course is unavailable.'}];estimate=Savings.calculate(f.state,conflict,costs);assert.equal(estimate.available,false);assert.equal(estimate.reasonCode,'plan-needs-review');
});

test('tuition counts only the reviewed CLI award and charges the separate Liberty balance course',()=>{
 const f=fixture(...cases[0]),draft=f.draft();
 const balanceId=f.program.degreeCreditBalancePolicy.balanceRequirementIds[0];
 const row=(d,id)=>d.plan.rows.find(r=>r.requirementId===id);
 const theology=d=>row(d,'theo-104'),balance=d=>row(d,balanceId);
 assert.equal(theology(draft).option.provider,'Christian Leaders Institute');
 assert.equal(theology(draft).credits,3);
 assert.equal(balance(draft).credits,1);
 const tuition=Comparison.remainingCosts(draft,f.state,costs);
 assert.equal(tuition.universityTuition,16575);
 assert(tuition.missing.includes('Christian Leaders Institute pricing'));
 assert.equal(tuition.total,null);
 assert.equal(Savings.calculate(f.state,draft,costs).projected.transferCredits,81);

 // Preserve the 120-hour total and cached validation while corrupting one piece of proof.
 for(const mutate of [
  d=>delete d.program.degreeCreditBalancePolicy,
  d=>d.program.degreeCreditBalancePolicy.sourceIds=[],
  d=>theology(d).nativeRequirementCredits=3,
  d=>theology(d).option.sourceIds=[],
  d=>balance(d).creditBalanceDerived=false,
  d=>balance(d).institutional=false,
  d=>{theology(d).credits=4;balance(d).credits=0;},
  d=>{theology(d).credits=2;balance(d).credits=2;}
 ]){
  const altered=copy(draft);
  mutate(altered);
  assert.equal(altered.plan.validation.academicCountsValid,true);
  const estimate=Savings.calculate(f.state,altered,costs);
  assert.equal(estimate.reasonCode,'plan-needs-review',String(mutate));
  assert.equal(estimate.projected.afterTuition,null);
 }

 const university=f.program.requirements.find(req=>req.id==='theo-104').options.find(o=>o.provider==='University');
 f.state=Sheet.setCourse(f.state,f.program.id,'theo-104',university.id);
 const restored=f.draft();
 assert.equal(theology(restored).credits,4);
 assert.equal(balance(restored).credits,0);
 assert.equal(Savings.calculate(f.state,restored,costs).projected.transferCredits,78);
 assert.equal(Comparison.remainingCosts(restored,f.state,costs).universityTuition,17220);
});
