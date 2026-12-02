/* "How fast will you go?" finish-time choices: whole-term billing, school load limits and honest "not realistic" states. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Estimate=require('./dist/plan-estimate-engine.js'),View=require('./dist/plan-estimate-view.js'),Planner=require('./dist/planner.js');
const registry=require('./dist/data/curriculum-registry.json'),baselines=require('./dist/data/baseline-index.json'),rates=require('./dist/data/plan-estimate-rates.json');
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
 assert.equal(six.realistic,false);assert.equal(six.reason,'school-limits');assert.equal(six.total,undefined);assert.equal(six.fastestMonths,12);
 assert.equal(choice(result,12).university.terms,2);
 const html=View.render(result);
 assert.match(html,/Not realistic at this school’s limits/);assert.match(html,/24 competency units per six-month term/);
});

test('the paid-term range shown elsewhere is unchanged; the finish choices are additive',()=>{
 const result=Estimate.calculate(fixture(WGU));
 assert.deepEqual(result.costs.knownRange,{min:9169,max:18036});assert.deepEqual(result.timing.totalMonths,{min:19,max:36});
 // 23 outside courses at 4 a month take 7 months on their own, so 6 months cannot fit; 7 + one term is 13 months, so 12 cannot either.
 assert.equal(choice(result,6).realistic,false);assert.equal(choice(result,6).reason,'outside-pace');assert.equal(choice(result,6).fastestOutsideMonths,7);
 assert.equal(choice(result,12).realistic,false);assert.equal(choice(result,12).reason,'school-limits');assert.equal(choice(result,12).fastestMonths,13);
 const eighteen=choice(result,18);assert.equal(eighteen.realistic,true);assert(eighteen.elapsedMonths<=18);
 assert.equal(eighteen.university.unitsPerTerm<=60,true);
 assert.equal(eighteen.total,eighteen.university.total+eighteen.outside.cost);
 assert.equal(result.paceChoices.defaultMonths,18,'Default is the realistic choice nearest the middle of the existing range');
});

test('per-credit tuition does not change with pace; per-term fees and time do',()=>{
 const id=registry.models.map(item=>item.id).find(id=>rates.entries.find(entry=>entry.modelIds.includes(id))?.id==='walden-bsba-course-based-2026');
 assert(id,'Walden BSBA rate binding exists');
 const result=Estimate.calculate(fixture(id));assert.equal(result.available,true,result.reason);
 const realistic=result.paceChoices.choices.filter(item=>item.realistic);
 assert.equal(result.paceChoices.creditSystem,'quarter');assert.equal(result.paceChoices.billing,'per-credit');
 for(const item of realistic)assert.equal(item.university.tuition,realistic[0].university.tuition,'per-credit tuition is pace-independent');
 for(const item of realistic)assert(item.elapsedMonths<=item.months);
 const html=View.render(result);
 assert.match(html,/Tuition is charged per credit, so pace mostly changes how long you study and any per-term fees, not tuition\./);
 assert.match(html,/quarter credits/);assert.doesNotMatch(html,/competency units/);
});

test('UMPI YourPace bills whole eight-week sessions without inventing calendar months for the headline range',()=>{
 const result=Estimate.calculate(fixture('curriculum-umpi-maol-yourpace'));
 assert.equal(result.timing.totalMonths,null,'The existing range still makes no calendar-month claim');
 assert.equal(result.paceChoices.termWeeks,8);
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
