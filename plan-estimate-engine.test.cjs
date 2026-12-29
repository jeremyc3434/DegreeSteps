const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Estimate=require('./dist/plan-estimate-engine.js'),Planner=require('./dist/planner.js'),Cost=require('./dist/cost-engine.js');
const registry=require('./dist/data/curriculum-registry.json'),baselines=require('./dist/data/baseline-index.json'),rates=require('./dist/data/plan-estimate-rates.json');
const ids=['liberty-business-residential','liberty-criminal-justice-online','liberty-criminal-justice-residential','curriculum-wgu-catalog-ecceaa488637ac83'];
function fixture(id=ids[0],changes={}){
 const row=registry.models.find(item=>item.id===id),pack=JSON.parse(fs.readFileSync('dist/'+row.path,'utf8')),program=(pack.models||[pack]).find(item=>item.id===id),baseline=Object.values(baselines.baselines).find(item=>item.modelId===id);
 const derived=new Set(Planner.creditBalancePolicy(program)?.balanceRequirementIds||[]);
 const selections={...Object.fromEntries(baseline.rows.filter(item=>item.optionId&&!derived.has(item.requirementId)).map(item=>[item.requirementId,item.optionId])),...changes};
 const providers=[...new Set(program.requirements.flatMap(row=>row.options.map(option=>option.provider)).filter(provider=>provider!=='University'))];
 const plan=Planner.generate(program,{providers,priority:'transfer',allowConditional:true,completed:[],optionSelections:selections});
 return{program,plan,rates};
}

test('reviewed rate sources and named university fee components reconcile, without turning exclusions into zero',()=>{
 assert.equal(Estimate.assertRates(rates),rates);assert(rates.entries.length>=30);
 for(const entry of rates.entries){
  assert.equal(entry.feeBreakdown.filter(row=>row.frequency==='per-term').reduce((sum,row)=>sum+row.amount,0),entry.feesPerTerm);
  assert.equal(entry.feeBreakdown.filter(row=>row.frequency==='one-time').reduce((sum,row)=>sum+row.amount,0),entry.oneTimeFees);
 }
 assert(rates.exclusions.some(value=>/tax/i.test(value)));
});

test('all four exact researched routes produce source-backed known-charge ranges without modifying the academic ledger',()=>{
 for(const id of ids){
  const f=fixture(id),before=JSON.stringify(f),result=Estimate.calculate(f);
  assert.equal(result.available,true,id+': '+result.reason);assert.equal(result.status,'planning-range');
  assert.equal(result.costs.complete,false);assert(result.costs.knownRange.min>0&&result.costs.knownRange.max>=result.costs.knownRange.min);
  assert.equal(result.counts.totalUnits,f.program.totalCredits);
  assert.equal(result.counts.outsideUnits,result.counts.totalUnits-result.counts.universityUnits);
  assert.equal(result.counts.finishedUnits,0);assert(result.costs.missing.length>0);assert(result.sources.length>=3);
  assert(result.timing.assumptions.some(value=>/planning assumption/.test(value)));assert(result.notes.some(value=>/not a complete cost of attendance/.test(value)));
  assert.equal(JSON.stringify(f),before,'Estimates do not award credits or change saved academic facts');
 }
});

test('Liberty campus bills the actual 37 university credits and all known semester and completion fees',()=>{
 const f=fixture(),result=Estimate.calculate(f);
 assert.deepEqual([result.counts.outsideUnits,result.counts.remainingUniversityUnits],[83,37]);
 assert.deepEqual(result.timing.universityTerms,{min:3,max:4});assert.equal(result.timing.totalMonths,null,'No invented campus calendar finish date');
 assert.deepEqual(result.costs.universityFees,{min:1990,max:2620});
 assert.deepEqual(result.costs.knownRange,{min:29314,max:43176});
 const clep=result.costs.providerBreakdown.find(item=>item.provider==='CLEP');assert.equal(clep.courses,1);assert.equal(clep.cost.min,97);
 assert(result.costs.missing.some(value=>/CLEP.*administration/.test(value)));
});

test('WGU prices the actual 110-CU Business Management degree and term fees, without a 120-credit comparison substitution',()=>{
 const f=fixture(ids[3]),result=Estimate.calculate(f);
 assert.equal(result.counts.creditSystem,'competency-unit');assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.remainingUniversityUnits],[110,69,41]);
 assert.deepEqual(result.timing.universityTerms,{min:2,max:4});assert.equal(result.timing.universityTermMonths,6);
 assert.deepEqual(result.costs.universityTuition,{min:7700,max:15400});assert.deepEqual(result.costs.universityFees,{min:465,max:865});
 assert.deepEqual(result.costs.knownRange,{min:9169,max:18036});
 assert.deepEqual(result.timing.totalMonths,{min:19,max:36});assert.equal(result.counts.remainingOutsideCourses,23);
 const wrong=structuredClone(f);wrong.program.totalCredits=120;assert.equal(Estimate.calculate(wrong).reasonCode,'degree-rate-mismatch');
});

test('the separate HR rate binding preserves its 117-CU edition and uses the HR-specific current tuition source',()=>{
 const id='curriculum-wgu-catalog-2e49db64c32dfc79',entry=registry.models.find(item=>item.id===id),pack=JSON.parse(fs.readFileSync('dist/'+entry.path,'utf8')),program=pack.models.find(item=>item.id===id);
 const plan=Planner.generate(program,{providers:['Sophia','Study.com'],priority:'transfer',allowConditional:true,completed:[]}),result=Estimate.calculate({program,plan,rates});
 assert.equal(result.available,true,result.reason);assert.equal(result.counts.totalUnits,117);assert.equal(result.counts.creditSystem,'competency-unit');assert.equal(result.rateEntryId,'wgu-human-resource-management-reviewed');
 assert.equal(result.costs.universityTuition.min,result.timing.universityTerms.min*3850);assert.equal(result.costs.universityTuition.max,result.timing.universityTerms.max*3850);
 assert.equal(result.costs.universityFees.min,result.timing.universityTerms.min*200+65);assert.equal(result.costs.universityFees.max,result.timing.universityTerms.max*200+65);
 assert(result.sources.some(source=>source.id==='wgu-hr-tuition'));assert(!result.sources.some(source=>source.id==='wgu-business-tuition'));
 const wrong=structuredClone(program);wrong.catalog='202605';assert.equal(Estimate.calculate({program:wrong,plan,rates}).reasonCode,'degree-rate-mismatch');
 assert.equal(result.costs.complete,false,'A price model does not promote the route or establish a complete cost of attendance');
});

test('Liberty Healthcare uses the exact online bachelor ledger and standard undergraduate price, with applicable course charges still explicit',()=>{
 const id='curriculum-liberty-healthcare-administration-bs-online',entry=registry.models.find(item=>item.id===id),pack=JSON.parse(fs.readFileSync('dist/'+entry.path,'utf8')),program=(pack.models||[pack]).find(item=>item.id===id);
 const plan=Planner.generate(program,{providers:['Sophia','Study.com','CLEP'],priority:'transfer',allowConditional:true,completed:[]}),result=Estimate.calculate({program,plan,rates});
 assert.equal(result.available,true,result.reason);assert.equal(result.rateEntryId,'liberty-online-2026-27');
 assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.remainingUniversityUnits],[120,72,48]);
 const fixed=Estimate.calculate({program,plan,rates,assumptions:{universityUnitsPerTermMin:18,universityUnitsPerTermMax:18}});
 assert.deepEqual(fixed.timing.universityTerms,{min:3,max:3});assert.deepEqual(fixed.costs.universityTuition,{min:48*410,max:48*410},'The final twelve-credit semester qualifies for the published full-time rate');assert.deepEqual(fixed.costs.universityFees,{min:3*349+100,max:3*349+100});
 assert(result.sources.some(source=>source.id==='liberty-online-tuition-fees'));assert(!result.sources.some(source=>source.id==='liberty-campus-fees'));
 assert(result.costs.missing.some(value=>/course-specific charges/.test(value)));assert.equal(result.costs.complete,false);
 const wrong=structuredClone(program);wrong.format='Residential';assert.equal(Estimate.calculate({program:wrong,plan,rates}).reasonCode,'degree-rate-mismatch');
});

test('explicit non-CLI Psychology preferences price retained UNIV 104 and the actual 42 Liberty credits',()=>{
 const id='curriculum-liberty-psychology-bs-online',entry=registry.models.find(item=>item.id===id),pack=JSON.parse(fs.readFileSync('dist/'+entry.path,'utf8')),program=pack.models.find(item=>item.id===id);
 const plan=Planner.generate(program,{providers:['Sophia','Study.com','CLEP'],priority:'transfer',allowConditional:true,completed:[]}),result=Estimate.calculate({program,plan,rates});
 assert.equal(result.available,true,result.reason);assert.equal(result.rateEntryId,'liberty-online-2026-27');assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.remainingUniversityUnits],[120,78,42]);
 assert.equal(plan.rows.find(row=>row.requirementId==='theo-104').option.provider,'University');
 const balance=Planner.creditBalancePolicy(program);assert(balance);const inactive=plan.rows.find(row=>balance.balanceRequirementIds.includes(row.requirementId));assert.equal(inactive.credits,0);assert.equal(inactive.option,null,'Excluding CLI must not purchase an unneeded balance credit.');
 assert.equal(program.requirements.find(row=>row.id==='univ-104').credits,3,'Pricing cannot invent a personal waiver');
 const fixed=Estimate.calculate({program,plan,rates,assumptions:{universityUnitsPerTermMin:18,universityUnitsPerTermMax:18}});
 assert.deepEqual(fixed.timing.universityTerms,{min:3,max:3});
 assert.deepEqual(fixed.costs.universityTuition,{min:36*410+6*475,max:36*410+6*475},'The final six-credit semester uses the published part-time rate');
 assert.deepEqual(fixed.costs.universityFees,{min:3*349+100,max:3*349+100});assert.equal(result.costs.complete,false);
});

test('tuition changes follow actual selected sources rather than the maximum transfer allowance',()=>{
 const base=fixture(),row=base.program.requirements.find(item=>item.id==='engl-101'),university=row.options.find(item=>item.provider==='University');
 const changed=fixture(ids[0],{[row.id]:university.id}),a=Estimate.calculate(base),b=Estimate.calculate(changed);
 assert.deepEqual([b.counts.outsideUnits,b.counts.remainingUniversityUnits],[80,40]);
 assert.equal(b.counts.remainingOutsideCourses,a.counts.remainingOutsideCourses-1);
 assert(b.costs.knownRange.min>a.costs.knownRange.min);
 assert.equal(a.counts.totalUnits,b.counts.totalUnits);
});

test('finished outside courses are not bought or scheduled a second time, while school acceptance stays separate',()=>{
 const f=fixture(ids[1]),before=Estimate.calculate(f),first=f.plan.rows.find(row=>row.option.provider==='Sophia');
 first.status='reported';
 const after=Estimate.calculate(f);assert.equal(after.available,true,after.reason);
 assert.equal(after.counts.finishedUnits,first.credits);assert.equal(after.counts.remainingOutsideCourses,before.counts.remainingOutsideCourses-1);
 assert(after.costs.outsideCourses.min<=before.costs.outsideCourses.min);
 assert(after.notes.some(value=>/school acceptance of reported credit remains separate/.test(value)));
});

test('Sophia prices the cheapest published membership combination, including prepaid coverage, without coupons',()=>{
 const exactFourMonths=Estimate.calculate({...fixture(),assumptions:{outsideCoursesPerMonthMin:5.5,outsideCoursesPerMonthMax:5.5}});
 const four=exactFourMonths.costs.providerBreakdown.find(item=>item.provider==='Sophia');
 assert.deepEqual(four.months,{min:4,max:4});assert.deepEqual(four.cost,{min:299,max:299});
 const slower=Estimate.calculate({...fixture(),assumptions:{outsideCoursesPerMonthMin:2,outsideCoursesPerMonthMax:2}}),eleven=slower.costs.providerBreakdown.find(item=>item.provider==='Sophia');
 assert.deepEqual(eleven.months,{min:11,max:11});assert.deepEqual(eleven.cost,{min:799,max:799});
 assert(slower.notes.some(value=>/Prepaid plans require the upfront payment/.test(value)));
 assert.equal(exactFourMonths.costs.complete,false);
});

test('an unpriced selected provider leaves a partial range and an explicit price omission',()=>{
 const f=fixture(),req=f.program.requirements.find(row=>row.options.some(option=>option.provider==='StraighterLine'));
 const selected=req.options.find(option=>option.provider==='StraighterLine');
 const changed=fixture(ids[0],{[req.id]:selected.id}),result=Estimate.calculate(changed);
 assert.equal(result.available,true,result.reason);assert.equal(result.status,'partial-range');
 assert(result.costs.missing.some(note=>/StraighterLine membership and individual course charges are not included/.test(note)));
 assert.equal(result.costs.outsideCourses,null,'An unpriced basket must not be displayed as zero outside-course cost');
 assert(result.sources.some(source=>source.id==='straighterline-membership-course-pricing'));
 assert.equal(result.costs.providerBreakdown.find(item=>item.provider==='StraighterLine').cost,null);
 assert.equal(result.costs.complete,false);
});

test('personal pace can model part-time semesters and faster competency study while preserving billing units',()=>{
 const campus=Estimate.calculate({...fixture(),assumptions:{outsideCoursesPerMonthMin:4,outsideCoursesPerMonthMax:8,universityUnitsPerTermMin:6,universityUnitsPerTermMax:6}});
 assert.equal(campus.available,true);assert.deepEqual(campus.timing.universityTerms,{min:7,max:7});
 assert.equal(campus.costs.universityTuition.min,37*870);assert.equal(campus.costs.universityFees.min,7*630+100);
 const wgu=Estimate.calculate({...fixture(ids[3]),assumptions:{universityUnitsPerTermMin:41,universityUnitsPerTermMax:41}});
 assert.equal(wgu.available,true);assert.deepEqual(wgu.timing.universityTerms,{min:1,max:1});assert.deepEqual(wgu.costs.universityTuition,{min:3850,max:3850});
 assert.deepEqual(wgu.costs.universityFees,{min:265,max:265});
 for(const assumptions of [{outsideCoursesPerMonthMin:0},{outsideCoursesPerMonthMax:'4'},{outsideCoursesPerMonthMin:8,outsideCoursesPerMonthMax:4},{universityUnitsPerTermMax:19},{universityUnitsPerTermMin:1.5},{overrideTuition:1}])assert.equal(Estimate.calculate({...fixture(),assumptions}).available,false);
});

test('wrong editions, formats, sources or broken ledgers cannot acquire a credible-looking cost range',()=>{
 for(const edit of [f=>f.program.catalog='2027-2028',f=>f.program.format='Online',f=>f.program.school='Another school',f=>f.program.creditSystem='competency-unit',f=>f.plan.programId='another-plan']){
  const f=fixture();edit(f);assert.equal(Estimate.calculate(f).available,false);
 }
 for(const edit of [f=>f.plan.rows.push(f.plan.rows[0]),f=>f.plan.rows[0].option.code='FORGED',f=>f.plan.rows[0].credits++,f=>f.plan.rows[0].unknownProvenance=true,f=>f.plan.validation.academicCountsValid=false]){
  const f=fixture();edit(f);assert.equal(Estimate.calculate(f).available,false);
 }
 for(const edit of [r=>r.sources[0].url='javascript:alert(1)',r=>r.sources[0].checkedOn='2026-02-30',r=>r.entries[0].feesPerTerm=0,r=>r.entries[0].oneTimeFees=-1,r=>r.entries[0].tuition.termRate=0,r=>r.providers[0].amount=-1,r=>r.providers[0].packages[0].months=0,r=>r.entries[1].modelIds.push(ids[0])]){
  const r=structuredClone(rates);edit(r);assert.throws(()=>Estimate.assertRates(r));assert.equal(Estimate.calculate({...fixture(),rates:r}).available,false);
 }
});

test('the reviewed data generator reproduces the browser rate file without network or private records',async()=>{
 const {buildPlanEstimateRates}=await import('./scripts/build-plan-estimate-rates.mjs');
 const result=await buildPlanEstimateRates({check:true});assert(result.exactModels>=122);assert.equal(result.check,true);
 const source=fs.readFileSync('dist/plan-estimate-engine.js','utf8');
 assert(!/\b(?:fetch|localStorage|sessionStorage|indexedDB)\s*[.(]/.test(source));
});


const libertyBaselineRateReview=JSON.parse(fs.readFileSync('content/estimates/liberty-online-baseline-rate-bindings-reviewed-2026-11-24.json','utf8'));
const originalHistoryReview=require('./content/curricula/snapshots/liberty/history-online-baseline-review-2026-11-24.json');
const originalHistorySelections=Object.fromEntries(originalHistoryReview.choices.map(choice=>[choice.requirementId,choice.optionId]));
const historyShortfallReview=require('./content/research-batches/liberty-cli-history-shortfall-reviewed-2026-12-06.json');
for(const [id,outside,university,terms,tuition,fees,tuitionAt12] of [
 ['curriculum-liberty-history-bs-online',69,51,3,20910,1147,21105],
 ['curriculum-liberty-human-services-bs-online',63,57,4,23565,1496,23955],
 ['curriculum-liberty-psychology-addictions-online',69,51,3,20910,1147,21105]
])test('retained Liberty online baselines use their exact November24 standard-rate binding: '+id,()=>{
 const f=fixture(id,id===originalHistoryReview.modelId?originalHistorySelections:{'theo-104':'university-theo-104'}),before=JSON.stringify(f),result=Estimate.calculate(f);
 const binding=libertyBaselineRateReview.programs.find(item=>item.modelId===id),evidence=libertyBaselineRateReview.primaryEvidence;
 assert(binding&&f.program.sources.some(source=>source.url===binding.degreeUrl),'The exact degree has its own reviewed online catalog source');
 assert(f.program.sources.some(source=>source.url===evidence.url&&source.sha256===evidence.sha256),'The retained primary catalog supports the standard-rate scope');
 assert.equal(libertyBaselineRateReview.rateEntryId,'liberty-online-2026-27');assert.equal(libertyBaselineRateReview.catalogYear,'2026-2027');
 assert.deepEqual(evidence.physicalPages,[82,83,85]);assert.equal(evidence.policyUrl,f.program.pricing.sourceUrl);
 assert.equal(f.program.level,'bachelor');assert.equal(f.program.format,'Online');assert.equal(f.program.creditSystem,'semester');
 assert.equal(result.available,true,result.reason);assert.equal(result.status,'planning-range');assert.equal(result.rateEntryId,'liberty-online-2026-27');
 assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.remainingUniversityUnits],[120,outside,university]);
 const fixed=Estimate.calculate({...f,assumptions:{universityUnitsPerTermMin:18,universityUnitsPerTermMax:18}});
 assert.deepEqual(fixed.timing.universityTerms,{min:terms,max:terms});
 assert.deepEqual(fixed.costs.universityTuition,{min:tuition,max:tuition},'Price the actual remaining university credits, including the part-time final semester when applicable');
 assert.deepEqual(fixed.costs.universityFees,{min:fees,max:fees},'Charge the technology fee per billing semester and completion application once');
 const threshold=Estimate.calculate({...f,assumptions:{universityUnitsPerTermMin:12,universityUnitsPerTermMax:12}});
 assert.deepEqual(threshold.timing.universityTerms,{min:5,max:5});
 assert.deepEqual(threshold.costs.universityTuition,{min:tuitionAt12,max:tuitionAt12},'Twelve credits qualifies for full-time semester pricing; a residual partial term uses the part-time rate');
 assert.deepEqual(threshold.costs.universityFees,{min:1845,max:1845});
 assert.equal(f.program.requirements.find(row=>row.id==='univ-104').credits,3,'A price binding must not invent a personal course waiver');
 assert(result.sources.some(source=>source.id==='liberty-online-tuition-fees'&&source.url===f.program.pricing.sourceUrl));
 assert(!result.sources.some(source=>source.id==='liberty-campus-fees'));
 assert(result.costs.knownRange.min>0&&result.costs.knownRange.max>=result.costs.knownRange.min);
 assert.equal(result.costs.complete,false);assert(result.costs.missing.some(value=>/tax/i.test(value)));assert(result.costs.missing.some(value=>/course-specific charges/.test(value)));
 assert(result.timing.assumptions.some(value=>/2–4 completed outside courses per month.*planning assumption/.test(value)));
 assert(result.timing.assumptions.some(value=>/12–18 credits per university semester.*planning assumption/.test(value)));
 assert.equal(result.timing.universityTermMonths,3.92307692);assert(result.timing.totalMonths&&result.timing.totalMonths.min>0);
 assert(result.notes.some(value=>/not a complete cost of attendance or a graduation-date promise/.test(value)));
 const campus=structuredClone(f.program);campus.format='Residential';assert.equal(Estimate.calculate({...f,program:campus}).reasonCode,'degree-rate-mismatch');
 const future=structuredClone(f.program);future.catalogYear='2027-2028';assert.equal(Estimate.calculate({...f,program:future}).reasonCode,'degree-rate-mismatch');
 assert.equal(JSON.stringify(f),before,'Pricing leaves the academic model, selected courses and original facts unchanged');
});

test('the current History CLI and Geography pathway prices45 university credits and keeps unknown academic-route fees out of the known subtotal',()=>{
 const target=historyShortfallReview.targets[0],f=fixture(target.modelId),before=JSON.stringify(f),result=Estimate.calculate(f);
 assert.equal(result.available,true,result.reason);assert.equal(result.status,'partial-range');assert.equal(result.rateEntryId,'liberty-online-2026-27');
 assert.deepEqual([result.counts.totalUnits,result.counts.outsideUnits,result.counts.remainingUniversityUnits],[120,75,45]);
 const source=f.plan.rows.find(row=>row.requirementId===target.requirementId),balance=f.plan.rows.find(row=>row.requirementId===target.balance.requirementId);
 assert.equal(source.option.id,target.newOptionId);assert.equal(source.credits,3);assert.equal(source.option.sourceCredits,3);assert.equal(source.option.sourceCreditSystem,'semester');assert.equal(source.option.universityMapRecord.credits,4);
 assert.equal(source.option.mappingReviewId,historyShortfallReview.id);assert.equal(source.option.reviewedProofSha256,historyShortfallReview.proofSha256);
 assert.equal(balance.option.provider,'University');assert.equal(balance.option.code,'INFT 151');assert.equal(balance.credits,1);
 assert(source.option.conditions.some(note=>/CLI admission and transcript fees require confirmation/.test(note)),'Unknown academic admission and transcript fees remain explicit in the selected route');
 const geography=f.plan.rows.find(row=>row.requirementId==='geog-200');assert.equal(geography.option.code,'SDCM-0037');assert.equal(geography.option.sourceCredits,3);assert.equal(geography.credits,3);assert.equal(geography.option.mappingReviewId,'liberty-history-geography-reviewed-2026-12-06');
 const cli=result.costs.providerBreakdown.find(item=>item.provider===target.provider);
 assert(cli);assert.equal(cli.courses,1);assert.equal(cli.cost,null,'Unverified provider fees cannot become a zero-dollar route');
 assert.equal(result.costs.outsideCourses,null,'The full outside-course basket stays unknown when one provider is unpriced');
 assert(result.costs.missing.includes('Christian Leaders Institute course prices are not included.'));assert.equal(result.costs.complete,false);
 assert.deepEqual(result.costs.universityTuition,{min:18450,max:19165});assert.deepEqual(result.costs.universityFees,{min:1147,max:1496});
 const priced=result.costs.providerBreakdown.filter(item=>item.cost!==null);
 assert.deepEqual(priced.map(item=>item.provider),['Sophia','Study.com']);
 // Pair each tuition scenario with its own semester fees. The maximum tuition
 // occurs at a different load from the maximum fees; their independent maxima
 // cannot be added as if they were one possible bill. At45 credits the lowest
 // combined bill uses three full-time terms; the highest uses four terms with
 // nine final credits billed at the published part-time rate.
 const known={min:45*410+3*349+100+priced.reduce((sum,item)=>sum+item.cost.min,0),max:36*410+9*475+4*349+100+priced.reduce((sum,item)=>sum+item.cost.max,0)};
 assert.deepEqual(result.costs.knownRange,known);assert.deepEqual(result.costs.knownRange,{min:20465,max:21933},'The subtotal includes only verified known charges, with no invented CLI price');
 const fixed=Estimate.calculate({...f,assumptions:{universityUnitsPerTermMin:18,universityUnitsPerTermMax:18}});
 assert.equal(fixed.status,'partial-range');assert.deepEqual(fixed.timing.universityTerms,{min:3,max:3});assert.deepEqual(fixed.costs.universityTuition,{min:36*410+9*475,max:36*410+9*475},'The final nine-credit semester uses the published part-time rate');assert.deepEqual(fixed.costs.universityFees,{min:3*349+100,max:3*349+100});
 assert.equal(fixed.costs.outsideCourses,null);assert.equal(fixed.costs.providerBreakdown.find(item=>item.provider===target.provider).cost,null);
 assert(result.sources.some(source=>source.id==='liberty-online-tuition-fees'&&source.url===f.program.pricing.sourceUrl));assert(!result.sources.some(source=>source.id==='liberty-campus-fees'));
 assert.equal(result.timing.universityTermMonths,3.92307692);assert(result.timing.totalMonths&&result.timing.totalMonths.min>0);assert.equal(JSON.stringify(f),before,'Estimating the new route cannot alter source quantities, personal credits or saved selections');
});
