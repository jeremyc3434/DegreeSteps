/* "How fast will you go?" finish-time choices: whole-term billing, school load limits and honest "not realistic" states. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Estimate=require('./dist/plan-estimate-engine.js'),View=require('./dist/plan-estimate-view.js'),Planner=require('./dist/planner.js');
const registry=require('./dist/data/curriculum-registry.json'),baselines=require('./dist/data/baseline-index.json'),rates=require('./dist/data/plan-estimate-rates.json');
const {programs:reviewedGrowth}=require('./test-support/fixtures/degree-expansion/dec06-reviewed-growth.json');
const WGU='curriculum-wgu-catalog-ecceaa488637ac83';
function fixture(id){
 const row=registry.models.find(item=>item.id===id),pack=JSON.parse(fs.readFileSync('dist/'+row.path,'utf8')),program=(pack.models||[pack]).find(item=>item.id===id),baseline=Object.values(baselines.baselines).find(item=>item.modelId===id);
 const derived=new Set(Planner.creditBalancePolicy(program)?.balanceRequirementIds||[]);
 const selections=Object.fromEntries(baseline.rows.filter(item=>item.optionId&&!derived.has(item.requirementId)).map(item=>[item.requirementId,item.optionId]));
 const providers=[...new Set(program.requirements.flatMap(item=>item.options.map(option=>option.provider)).filter(provider=>provider!=='University'))];
 return{program,plan:Planner.generate(program,{providers,priority:'transfer',allowConditional:true,completed:[]  ,optionSelections:selections}),rates};
}
// Report every outside course and enough university courses that exactly `left` units remain at the university.
function universityLeft(f,left){
 const university=f.plan.rows.filter(row=>row.option&&(row.option.provider==='University'||row.institutional===true));
 for(const row of f.plan.rows)if(row.option&&!university.includes(row))row.status='reported';
 const total=university.reduce((sum,row)=>sum+row.credits,0),target=total-left,reach=new Map([[0,[]]]);
 for(const row of university)for(const [sum,rows] of [...reach])if(!reach.has(sum+row.credits))reach.set(sum+row.credits,[...rows,row]);
 assert(reach.has(target),'fixture must leave exactly '+left+' university units');
 for(const row of reach.get(target))row.status='reported';
 return f;
}
const choice=(result,months)=>result.paceChoices.choices.find(item=>item.months===months);

test('30 competency units left at WGU: 12 months is 2 paid terms, 18 months is 3, 6 months is one term within the 60-CU limit',()=>{
 const f=universityLeft(fixture(WGU),30),result=Estimate.calculate(f);
 assert.equal(result.available,true,result.reason);assert.equal(result.counts.remainingUniversityUnits,30);assert.equal(result.counts.remainingOutsideCourses,0);
 const twelve=choice(result,12),eighteen=choice(result,18),six=choice(result,6);
 assert.equal(twelve.realistic,true);assert.equal(twelve.university.terms,2);assert.equal(twelve.university.tuition,7700);assert.equal(twelve.university.fees,2*200+65);assert.equal(twelve.total,8165);assert.equal(twelve.university.unitsPerTerm,15);
 assert.equal(eighteen.realistic,true);assert.equal(eighteen.university.terms,3);assert.equal(eighteen.university.tuition,11550);assert.equal(eighteen.total,11550+3*200+65);assert.equal(eighteen.university.unitsPerTerm,12);
 assert.equal(six.realistic,true);assert.equal(six.university.terms,1);assert.equal(six.university.unitsPerTerm,30);assert.equal(six.total,3850+200+65);
 assert(six.total<twelve.total&&twelve.total<eighteen.total,'At a flat-rate school a faster finish costs less');
 assert.equal(result.paceChoices.billing,'paid-term');assert.equal(result.paceChoices.termMonths,6);
});

test('a finish time that would need more than the school load maximum is reported as not realistic, never as a number',()=>{
 const f=universityLeft(fixture(WGU),30),capped=structuredClone(rates),entry=capped.entries.find(item=>item.modelIds.includes(WGU));
 entry.pace.max=24;entry.pace.defaultMax=24;
 const result=Estimate.calculate({...f,rates:capped}),six=choice(result,6);
 assert.equal(six.realistic,false);assert.equal(six.reason,'school-limits');assert.equal(six.total,undefined);assert.equal(six.fastestUniversityMonths,12);
 assert.equal(choice(result,12).university.terms,2);
 const html=View.render(result);
 assert.match(html,/Not realistic at this school’s limits/);assert.match(html,/more than 24 competency units per six-month term/);assert.match(html,/The fastest is about 12 months/);
});

test('the paid-term range shown elsewhere is unchanged; 6 months is real whenever the remaining CUs fit one term within pace.max',()=>{
 const result=Estimate.calculate(fixture(WGU));
 assert.deepEqual(result.costs.knownRange,{min:9169,max:18036});assert.deepEqual(result.timing.totalMonths,{min:19,max:36});
 assert.equal(result.counts.remainingUniversityUnits,41);
 const six=choice(result,6),twelve=choice(result,12),eighteen=choice(result,18);
 assert.equal(six.realistic,true);assert.equal(six.university.terms,1);assert.equal(six.university.unitsPerTerm,41);assert.equal(six.university.total,3850+200+65);
 assert.equal(six.outside.coursesPerMonth,4,'the fastest choice uses the fastest modelled outside pace');assert.equal(eighteen.outside.coursesPerMonth,2);assert.equal(twelve.outside.coursesPerMonth,3);
 assert.equal(twelve.university.terms,2);assert.equal(eighteen.university.terms,3);
 for(const item of [six,twelve,eighteen]){assert(item.universityMonths<=item.months);assert.equal(item.total,item.university.total+item.outside.cost);assert.equal(item.elapsedMonths,item.outside.months+item.universityMonths);}
 // Above pace.max a single term is not offered.
 const capped=structuredClone(rates);capped.entries.find(item=>item.modelIds.includes(WGU)).pace.max=40;
 assert.equal(choice(Estimate.calculate({...fixture(WGU),rates:capped}),6).realistic,false);
});

test('WGU defaults come from WGU’s own published time to degree, with a sourced line',()=>{
 const result=Estimate.calculate(fixture(WGU)),time=result.paceChoices.publishedTime;
 assert.equal(result.paceChoices.defaultBasis,'published-time');
 assert.deepEqual([time.level,time.statistic,time.months],['bachelor','median',24]);assert.equal(time.url,'https://www.wgu.edu/');
 assert.match(time.quote,/median time to complete a bachelor's degree at WGU was 24 months/);assert.match(time.population,/not specific to transfer students/);
 assert.equal(result.paceChoices.defaultMonths,18,'24 months is nearest the 18-month choice');
 const html=View.render(result);
 assert.match(html,/Western Governors University reports a median of 24 months to finish a bachelor’s degree \(whole degree, all graduates, not only transfer students\)\. <a href="https:\/\/www\.wgu\.edu\/"/);
 const msmlRateId='wgu-msml-202007-reviewed-20261205',wguEntries=rates.entries.filter(item=>item.school==='Western Governors University');
 const currentGraduateModels=reviewedGrowth.filter(program=>program.school==='Western Governors University').map(program=>program.modelId);
 const currentGraduateRates=currentGraduateModels.map(id=>{
  const entries=wguEntries.filter(entry=>entry.modelIds.includes(id));
  assert.equal(entries.length,1,id);
  return entries[0].id;
 });
 const aiEngineeringRateId='wgu-ai-engineering-bs-current-2026-12-07';
 const expectedWithoutDuration=new Set([msmlRateId,aiEngineeringRateId,...currentGraduateRates]);
 assert.deepEqual(new Set(wguEntries.filter(entry=>!entry.publishedTime).map(entry=>entry.id)),expectedWithoutDuration);
 for(const id of currentGraduateModels){
  const graduate=Estimate.calculate(fixture(id));
  assert.equal(graduate.available,true,id);
  assert.equal(graduate.paceChoices.defaultBasis,'estimate-middle',id);
  assert.equal(graduate.paceChoices.publishedTime,undefined,id);
 }
 const msml=Estimate.calculate(fixture('curriculum-wgu-catalog-361f89603efa8208'));
 assert.equal(msml.available,true);assert.equal(msml.rateEntryId,msmlRateId);
 assert.equal(msml.paceChoices.defaultBasis,'estimate-middle');assert.equal(msml.paceChoices.publishedTime,undefined);
 assert.deepEqual(msml.timing.universityTerms,{min:2,max:4});
 assert.doesNotMatch(View.render(msml),/Western Governors University reports/);
 const aiEngineering=Estimate.calculate(fixture('curriculum-wgu-bs-ai-engineering-reviewed'));
 assert.equal(aiEngineering.available,true);assert.equal(aiEngineering.rateEntryId,aiEngineeringRateId);
 assert.equal(aiEngineering.paceChoices.defaultBasis,'estimate-middle');
 assert.equal(aiEngineering.paceChoices.publishedTime,undefined);
 // Every earlier WGU entry keeps its reviewed evidence; MBA entries use the master's statement.
 for(const entry of wguEntries.filter(entry=>!expectedWithoutDuration.has(entry.id))){
  assert(entry.publishedTime,entry.id);assert.equal(entry.publishedTime.level,entry.id.startsWith('wgu-mba')?'master':'bachelor');
  assert(entry.publishedTime.recheckBy>entry.publishedTime.accessedOn);assert.match(entry.publishedTime.sha256,/^[a-f0-9]{64}$/);
 }
 const mba=rates.entries.find(item=>item.id==='wgu-mba-business-administration-current-2026-11-26').publishedTime;
 assert.deepEqual([mba.statistic,mba.months,mba.qualifier],['average',18,'or-less']);
 // Without evidence the default stays at the middle of the existing range.
 const bare=structuredClone(rates);delete bare.entries.find(item=>item.modelIds.includes(WGU)).publishedTime;
 const fallback=Estimate.calculate({...fixture(WGU),rates:bare});assert.equal(fallback.paceChoices.defaultBasis,'estimate-middle');assert.equal(fallback.paceChoices.publishedTime,undefined);
 // Malformed evidence is rejected.
 const broken=structuredClone(rates);broken.entries.find(item=>item.modelIds.includes(WGU)).publishedTime.quote='';assert.throws(()=>Estimate.assertRates(broken),/published time to degree/);
});

test('per-credit tuition does not change with pace; per-term fees and time do',()=>{
 const id=registry.models.map(item=>item.id).find(id=>rates.entries.find(entry=>entry.modelIds.includes(id))?.id==='walden-bsba-course-based-2026');
 assert(id,'Walden BSBA rate binding exists');
 const result=Estimate.calculate(fixture(id));assert.equal(result.available,true,result.reason);
 const realistic=result.paceChoices.choices.filter(item=>item.realistic);
 assert.equal(result.paceChoices.creditSystem,'quarter');assert.equal(result.paceChoices.billing,'per-credit');
 for(const item of realistic)assert.equal(item.university.tuition,realistic[0].university.tuition,'per-credit tuition is pace-independent');
 for(const item of realistic)assert(item.universityMonths<=item.months+1e-6);
 const html=View.render(result);
 assert.match(html,/Tuition is charged per credit, so pace mostly changes how long you study and any per-term fees, not tuition\./);
 assert.match(html,/quarter credits/);assert.doesNotMatch(html,/competency units/);
});

test('UMPI YourPace bills whole eight-week sessions and converts that published session length to calendar months',()=>{
 const result=Estimate.calculate(fixture('curriculum-umpi-maol-yourpace'));
 assert.equal(result.timing.universityTermMonths,1.84615385);assert(result.timing.totalMonths&&result.timing.totalMonths.min>0);
 assert.equal(result.paceChoices.termMonths,1.84615385);
 for(const item of result.paceChoices.choices.filter(item=>item.realistic)){
  assert.equal(item.university.tuition,item.university.terms*2450);assert(item.university.terms*8<=item.months*52/12+1e-6);
  assert(item.university.unitsPerTerm>=3&&item.university.unitsPerTerm<=36);
 }
 const html=View.render(result);assert.match(html,/A started eight-week YourPace session is billed in full/);assert.match(html,/3 eight-week YourPace sessions · about 12 credits each/);assert.doesNotMatch(html,/Outside courses<small>/,'no empty outside-course row');
});

test('the chooser renders three labelled options with one selected default, no badges and a planning-estimate note',()=>{
 const f=universityLeft(fixture(WGU),30),result=Estimate.calculate(f),html=View.render(result);
 assert.equal((html.match(/type="radio"/g)||[]).length,3);assert.equal((html.match(/ checked/g)||[]).length,1);
 assert.match(html,/<legend class="plan-pace-title">How fast will you go\?<\/legend>/);
 assert.match(html,/A started term is billed in full: finishing 4 months into a 6-month term costs the same as finishing in 6\./);
 assert.match(html,/Planning estimate, not a promise/);assert.match(html,/\$8,165/);assert.match(html,/\$12,215/);assert.match(html,/\$4,115/);
 assert.doesNotMatch(html,/Best|Recommended|Guaranteed/i);
 assert(!View.render(result,{compact:true}).includes('plan-pace'),'compact views stay compact');
 const tampered=structuredClone(result);tampered.paceChoices.choices.pop();assert(!View.render(tampered).includes('plan-pace'));
});

test('schools without a reviewed term length show no finish choices rather than guessed months',()=>{
 const result=Estimate.calculate(fixture('liberty-business-residential'));
 assert.equal(result.available,true);assert.equal(result.paceChoices,undefined);assert(!View.render(result).includes('plan-pace'));
});
