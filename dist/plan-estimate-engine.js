/* Selected-course planning ranges. No credit awards, saved-state writes or network access. */
(function(root,factory){
 'use strict';
 const common=typeof module==='object'&&module.exports;
 const api=factory(common?require('./planner.js'):root.DegreePlanner,common?require('./cost-engine.js'):root.DegreeCostComparison);
 if(common)module.exports=api;else root.DegreePlanEstimate=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(Planner,Cost){
 'use strict';
 const list=value=>Array.isArray(value)?value:[],finite=value=>typeof value==='number'&&Number.isFinite(value),near=(a,b)=>Math.abs(a-b)<.000001;
 const text=value=>typeof value==='string'?value.trim():'',money=value=>Math.round((value+Number.EPSILON)*100)/100;
 const mode=value=>/^(residential|on campus|campus)$/i.test(text(value))?'campus':/^online$/i.test(text(value))?'online':null;
 const catalog=value=>text(value).replace(/[–—]/g,'-');
 const range=values=>({min:Math.min(...values),max:Math.max(...values)});
 const add=(left,right)=>({min:money(left.min+right.min),max:money(left.max+right.max)});
 const unique=values=>[...new Set(values)];
 const https=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
 function validDate(value){if(!/^20\d{2}-\d{2}-\d{2}$/.test(value||''))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;}
 function assertRates(rates){
  if(rates?.schemaRevision!=='plan-estimate-rates-v1'||!validDate(rates.checkedOn)||!Array.isArray(rates.entries)||!Array.isArray(rates.providers)||!Array.isArray(rates.sources))throw Error('A reviewed estimate-rate file is required.');
  const sources=new Map();for(const source of rates.sources){if(!text(source.id)||sources.has(source.id)||!text(source.title)||!https(source.url)||!validDate(source.checkedOn))throw Error('Every rate source needs a unique identity, HTTPS address and review date.');sources.set(source.id,source);}
  const bound=value=>Array.isArray(value.sourceIds)&&value.sourceIds.length>0&&value.sourceIds.every(id=>sources.has(id));
  const models=new Set(),providers=new Set();
  for(const entry of rates.entries){
   if(!text(entry.id)||!text(entry.school)||!['semester','quarter','competency-unit'].includes(entry.creditSystem)||!['online','campus'].includes(entry.modality)||!finite(entry.degreeUnits)||entry.degreeUnits<=0||!Array.isArray(entry.modelIds)||!entry.modelIds.length||!list(entry.catalogs).length||!bound(entry)||!entry.tuition||!finite(entry.feesPerTerm)||entry.feesPerTerm<0||!finite(entry.oneTimeFees)||entry.oneTimeFees<0)throw Error('An estimate entry needs exact degree identities and nonnegative sourced fees.');
   for(const id of entry.modelIds){if(!text(id)||models.has(id))throw Error('A degree can have only one reviewed estimate entry.');models.add(id);}
   if(!Number.isInteger(entry.pace?.min)||!Number.isInteger(entry.pace?.max)||entry.pace.min<1||entry.pace.max<entry.pace.min||entry.pace.max>60||!Number.isInteger(entry.pace.defaultMin)||!Number.isInteger(entry.pace.defaultMax)||entry.pace.defaultMin<entry.pace.min||entry.pace.defaultMax>entry.pace.max||entry.pace.defaultMin>entry.pace.defaultMax||!text(entry.termLabel))throw Error('University pace needs bounded whole-unit assumptions.');
   if(entry.termMonths!==null&&(!finite(entry.termMonths)||entry.termMonths<=0||entry.termMonths>12))throw Error('A term duration needs its own bounded billing unit.');
   // Optional per-unit fees cover schools that bill fees on each university credit rather than each term.
   if(entry.feesPerUnit!==undefined&&(!finite(entry.feesPerUnit)||entry.feesPerUnit<0))throw Error('An estimate entry needs exact degree identities and nonnegative sourced fees.');
   const fees=list(entry.feeBreakdown);if(!fees.length||fees.some(fee=>!text(fee.label)||!finite(fee.amount)||fee.amount<0||!['per-term','one-time','per-unit'].includes(fee.frequency))||!near(fees.filter(fee=>fee.frequency==='per-term').reduce((sum,fee)=>sum+fee.amount,0),entry.feesPerTerm)||!near(fees.filter(fee=>fee.frequency==='one-time').reduce((sum,fee)=>sum+fee.amount,0),entry.oneTimeFees)||!near(fees.filter(fee=>fee.frequency==='per-unit').reduce((sum,fee)=>sum+fee.amount,0),entry.feesPerUnit??0))throw Error('Reviewed university fees must reconcile with their named components.');
   if(entry.populationLabel!==undefined&&(!text(entry.populationLabel)||entry.populationLabel.length>250)||entry.notes!==undefined&&(!Array.isArray(entry.notes)||entry.notes.some(note=>!text(note)||note.length>2000))||entry.institutionMinimumUnits!==undefined&&(!finite(entry.institutionMinimumUnits)||entry.institutionMinimumUnits<0||entry.institutionMinimumUnits>entry.degreeUnits))throw Error('A tuition population and residency scenario need valid, bounded labels and quantities.');
   if(entry.publishedTime!==undefined){
    const time=entry.publishedTime,keys=['level','statistic','months','qualifier','population','quote','sourceId','accessedOn','recheckBy','sha256'];
    if(!time||typeof time!=='object'||Object.keys(time).some(key=>!keys.includes(key))||!['bachelor','master'].includes(time.level)||!['median','average'].includes(time.statistic)||!Number.isInteger(time.months)||time.months<1||time.months>120||time.qualifier!==undefined&&time.qualifier!=='or-less'||!text(time.population)||time.population.length>300||!text(time.quote)||time.quote.length>600||!sources.has(time.sourceId)||!validDate(time.accessedOn)||!validDate(time.recheckBy)||time.recheckBy<=time.accessedOn||!/^[a-f0-9]{64}$/.test(time.sha256||''))throw Error('A published time to degree needs its level, statistic, months, population, exact quote, source, access date, recheck date and capture hash.');
   }
   const price=entry.tuition,keys=price.type==='banded-term'?['termRate','partTimeRate']:price.type==='threshold-credit'?['fullTimeRate','partTimeRate']:price.type==='paid-term'?['termRate']:price.type==='per-credit'?['rate']:null;
   if(!keys||keys.some(key=>!finite(price[key])||price[key]<=0)||price.type==='banded-term'&&(!Number.isInteger(price.bandMin)||!Number.isInteger(price.bandMax)||price.bandMin<1||price.bandMax<price.bandMin||entry.pace.max>price.bandMax)||price.type==='threshold-credit'&&(!Number.isInteger(price.fullTimeMin)||price.fullTimeMin<1))throw Error('A reviewed university rate must have a supported, positive billing basis.');
   if(entry.scheduledRate!==undefined){
    const next=entry.scheduledRate,nextPrice=next?.tuition,nextKeys=nextPrice?.type==='paid-term'?['termRate']:nextPrice?.type==='per-credit'?['rate']:null;
    if(!next||typeof next!=='object'||!validDate(next.effectiveOn)||!text(next.callout)||next.callout.length>400||!nextKeys||nextPrice.type!==price.type||nextKeys.some(key=>!finite(nextPrice[key])||nextPrice[key]<=0)||!finite(next.feesPerTerm)||next.feesPerTerm<0||!Array.isArray(next.feeBreakdown)||!next.sourceIds||!bound(next))throw Error('A scheduled rate needs an effective date, matching tuition, reconciled fees and a source.');
    const nextFees=next.feeBreakdown;if(!nextFees.length||nextFees.some(fee=>!text(fee.label)||!finite(fee.amount)||fee.amount<0||!['per-term','one-time','per-unit'].includes(fee.frequency))||!near(nextFees.filter(fee=>fee.frequency==='per-term').reduce((sum,fee)=>sum+fee.amount,0),next.feesPerTerm))throw Error('A scheduled rate needs an effective date, matching tuition, reconciled fees and a source.');
   }
   if(entry.alternateRates!==undefined){
    if(!Array.isArray(entry.alternateRates)||!entry.alternateRates.length||entry.alternateRates.length>4)throw Error('An alternate rate needs a label, eligible degrees, tuition, fees and a source.');
    for(const alt of entry.alternateRates){
     const altPrice=alt?.tuition,altKeys=altPrice?.type==='paid-term'?['termRate']:null;
     if(!alt||typeof alt!=='object'||!text(alt.id)||!text(alt.label)||alt.label.length>200||!text(alt.summary)||alt.summary.length>500||!text(alt.caveat)||alt.caveat.length>500||!Array.isArray(alt.modelIds)||!alt.modelIds.length||alt.modelIds.some(id=>!entry.modelIds.includes(id))||!altKeys||altKeys.some(key=>!finite(altPrice[key])||altPrice[key]<=0)||!finite(alt.feesPerTerm)||alt.feesPerTerm<0||!finite(alt.oneTimeFees)||alt.oneTimeFees<0||!Array.isArray(alt.feeBreakdown)||!bound(alt))throw Error('An alternate rate needs a label, eligible degrees, tuition, fees and a source.');
     const altFees=alt.feeBreakdown;if(!altFees.length||altFees.some(fee=>!text(fee.label)||!finite(fee.amount)||fee.amount<0||!['per-term','one-time','per-unit'].includes(fee.frequency))||!near(altFees.filter(fee=>fee.frequency==='per-term').reduce((sum,fee)=>sum+fee.amount,0),alt.feesPerTerm)||!near(altFees.filter(fee=>fee.frequency==='one-time').reduce((sum,fee)=>sum+fee.amount,0),alt.oneTimeFees))throw Error('An alternate rate needs a label, eligible degrees, tuition, fees and a source.');
    }
   }
  }
  for(const provider of rates.providers){
   if(!text(provider.provider)||providers.has(provider.provider)||!['subscription','exam','per-course'].includes(provider.type)||!bound(provider)||provider.type!=='per-course'&&(!finite(provider.amount)||provider.amount<0))throw Error('Every provider price needs one nonnegative sourced price.');
   if(provider.type==='per-course'){
    const identities=new Set();
    if(provider.amount!==undefined||provider.currency!=='USD'||!text(provider.label)||!Array.isArray(provider.courseQuotes)||!provider.courseQuotes.length||provider.courseQuotes.length>1000)throw Error('Per-course prices need explicit original-course quotes, without a generic fallback price.');
    for(const quote of provider.courseQuotes){
     const version=typeof quote?.courseVersion==='number'&&Number.isSafeInteger(quote.courseVersion)?String(quote.courseVersion):text(quote?.courseVersion),key=quote?.code+'|'+version;
     if(!text(quote?.code)||!version||identities.has(key)||!finite(quote.amount)||quote.amount<0||quote.currency!=='USD'||!finite(quote.sourceCredits)||quote.sourceCredits<=0||!['semester','quarter','competency-unit'].includes(quote.sourceCreditSystem)||!validDate(quote.recommendationStart)||!validDate(quote.recommendationEnd)||quote.recommendationStart>quote.recommendationEnd||!validDate(quote.checkedOn)||quote.checkedOn>rates.checkedOn||quote.checkedOn<quote.recommendationStart||quote.checkedOn>quote.recommendationEnd||!bound(quote))throw Error('A course quote needs a unique exact original-course/version, credits, active recommendation and price source.');
     identities.add(key);
    }
   }
   if(provider.packages!==undefined&&(!Array.isArray(provider.packages)||!provider.packages.length||provider.type!=='subscription'||provider.packages.some(item=>!Number.isInteger(item.months)||item.months<1||item.months>24||!finite(item.amount)||item.amount<=0)))throw Error('Prepaid memberships need positive sourced month and price quantities.');
   providers.add(provider.provider);
  }
  if(rates.unpricedProviders!==undefined){
   if(!Array.isArray(rates.unpricedProviders)||rates.unpricedProviders.length>100)throw Error('Unpriced providers need a bounded source review list.');
   for(const provider of rates.unpricedProviders){
    if(!provider||typeof provider!=='object'||Array.isArray(provider)||Object.keys(provider).some(key=>!['provider','sourceIds','missing'].includes(key))||!text(provider.provider)||providers.has(provider.provider)||!bound(provider)||!Array.isArray(provider.missing)||!provider.missing.length||provider.missing.length>10||provider.missing.some(note=>!text(note)||note.length>1000))throw Error('An unpriced provider needs unique source-bound omissions, without a numeric price claim.');
    providers.add(provider.provider);
   }
  }
  return rates;
 }
 function unavailable(reason,code){return{available:false,status:'unavailable',reason,reasonCode:code,costs:null,timing:null,counts:null,sources:[],notes:[]};}
 function pace(value,defaultValue,label,{integer=false,min=1,max=60}={}){
  const result=value===undefined?defaultValue:value;
  if(!finite(result)||result<min||result>max||integer&&!Number.isInteger(result))throw Error('Choose a valid '+label+'.');
  return result;
 }
 function subscriptionCost(price,months){
  if(!price.packages)return money(months*price.amount);
  const packages=price.packages,limit=months+Math.max(...packages.map(item=>item.months))-1,prices=Array(limit+1).fill(Infinity);prices[0]=0;
  for(let paid=1;paid<=limit;paid++)for(const item of packages)if(paid>=item.months)prices[paid]=Math.min(prices[paid],prices[paid-item.months]+item.amount);
  // Buying a prepaid package can cost less even when some included months are unused.
  return money(Math.min(...prices.slice(months)));
 }
 // "How fast will you go?" Each target is the time enrolled at the university, where flat-rate tuition is
 // billed. For each target the lightest university load within the school's own limits that finishes in time
 // is used. Outside courses come first at a pace that matches the choice (fastest for 6 months, slowest for
 // 18) and are shown separately, with the total. A target that would need more than the school's maximum
 // load is reported as not realistic instead of a number. Planning estimate, not a promise.
 const PACE_TARGETS=[6,12,18];
 function termLength(entry){
  if(finite(entry.termMonths)&&entry.termMonths>0)return{months:entry.termMonths,basis:'months'};
  // Weekly billing sessions are fitted as whole back-to-back sessions (weeks x 12/52, the convention used for week-based terms).
  if(finite(entry.termWeeks)&&entry.termWeeks>0&&entry.termWeeks<=52)return{months:entry.termWeeks*12/52,basis:'weeks',weeks:entry.termWeeks};
  return null;
 }
 function finishPaceChoices({entry,program,providers,outsideMin,outsideMax,remainingUniversity,universityScenario,currentMonths,sources}){
  const length=termLength(entry);if(!length)return null;
  const tolerance=.000001,termMonths=length.months;
  const paces=unique([outsideMin,...Array.from({length:Math.max(0,Math.floor(outsideMax)-Math.ceil(outsideMin)+1)},(_,index)=>Math.ceil(outsideMin)+index),outsideMax]).filter(value=>value>=outsideMin&&value<=outsideMax).sort((a,b)=>a-b);
  const outsideAt=pace=>{
   let months=0,cost=0,priced=true;const breakdown=[];
   for(const item of providers){
    const providerMonths=item.courses?Math.ceil(item.courses/pace):0;months+=providerMonths;
    let providerCost=null;
    if(item.price&&item.price.type==='subscription')providerCost=subscriptionCost(item.price,providerMonths);
    else if(item.cost)providerCost=item.cost.min; // exam and per-course prices do not depend on pace
    if(providerCost===null)priced=false;else cost+=providerCost;
    breakdown.push({provider:item.provider,courses:item.courses,months:providerMonths,cost:providerCost===null?null:money(providerCost)});
   }
   return{months,cost:money(cost),priced,breakdown,coursesPerMonth:pace};
  };
  const fastestUniversity=remainingUniversity===0?0:money(Math.ceil(remainingUniversity/entry.pace.max)*termMonths),loads=[];
  for(let load=entry.pace.min;load<=entry.pace.max;load++)loads.push(load);
  const outsidePace=index=>index===0?outsideMax:index===PACE_TARGETS.length-1?outsideMin:paces.reduce((best,value)=>Math.abs(value-(outsideMin+outsideMax)/2)<Math.abs(best-(outsideMin+outsideMax)/2)?value:best,paces[0]);
  const choices=PACE_TARGETS.map((months,index)=>{
   const outside=outsideAt(outsidePace(index));
   for(const load of remainingUniversity===0?[null]:loads){
    const university=load===null?{unitsPerTerm:0,terms:0,tuition:0,fees:money(entry.oneTimeFees)}:universityScenario(load);
    const universityMonths=university.terms*termMonths;
    if(universityMonths>months+tolerance)continue;
    const universityTotal=money(university.tuition+university.fees);
    return{months,realistic:true,universityMonths:money(universityMonths),elapsedMonths:money(outside.months+universityMonths),university:{terms:university.terms,unitsPerTerm:load===null?0:Math.min(load,remainingUniversity),tuition:money(university.tuition),fees:university.fees,total:universityTotal},outside:{months:outside.months,coursesPerMonth:outside.coursesPerMonth,cost:outside.priced?outside.cost:null,knownCost:outside.cost,breakdown:outside.breakdown},total:money(universityTotal+outside.cost),complete:outside.priced};
   }
   return{months,realistic:false,reason:'school-limits',fastestUniversityMonths:fastestUniversity};
  });
  // Start on the realistic target nearest the school's own published typical time when one is reviewed;
  // otherwise nearest the middle of the university range shown above. Ties go to the slower pace.
  const published=entry.publishedTime?{...entry.publishedTime,school:entry.school,url:sources?.get(entry.publishedTime.sourceId)?.url||null,sourceTitle:sources?.get(entry.publishedTime.sourceId)?.title||null}:null;
  const middle=published?published.months:(currentMonths.terms.min+currentMonths.terms.max)/2*termMonths;
  const realistic=choices.filter(item=>item.realistic);
  const selected=realistic.length?realistic.reduce((best,item)=>Math.abs(item.months-middle)<Math.abs(best.months-middle)-tolerance||near(Math.abs(item.months-middle),Math.abs(best.months-middle))&&item.months>best.months?item:best).months:null;
  return{choices,defaultMonths:selected,defaultBasis:published?'published-time':'estimate-middle',...(published?{publishedTime:published}:{}),termLabel:entry.termLabel,termMonths:length.basis==='months'?termMonths:null,termWeeks:length.basis==='weeks'?length.weeks:null,billing:entry.tuition.type,creditSystem:program.creditSystem,unitMin:entry.pace.min,unitMax:entry.pace.max,outsideCoursesPerMonth:{min:outsideMin,max:outsideMax},subscriptionProviders:providers.filter(item=>item.price?.type==='subscription'&&item.courses>0).map(item=>item.provider)};
 }
 function planningDate(value){if(validDate(value))return value;return new Date().toISOString().slice(0,10);}
 function applyScheduledRate(entry,asOf){
  const next=entry.scheduledRate;if(!next||asOf<next.effectiveOn)return entry;
  return{...entry,tuition:{...entry.tuition,...next.tuition},feesPerTerm:next.feesPerTerm,feeBreakdown:next.feeBreakdown.map(fee=>({...fee})),sourceIds:unique([...entry.sourceIds,...next.sourceIds])};
 }
 function calculate(input){
  try{
   const {program,plan,rates}=input||{},assumptions=input?.assumptions||{},asOf=planningDate(input?.asOf);
   assertRates(rates);
   const boundEntry=rates.entries.find(item=>item.modelIds.includes(program?.id));
   if(!boundEntry)return unavailable('A researched cost range is not available for this exact degree yet.','degree-not-priced');
   const entry=applyScheduledRate(boundEntry,asOf);
   if(!program||!plan||plan.programId!==program.id||entry.school!==program.school||entry.creditSystem!==program.creditSystem||entry.modality!==mode(program.format)||entry.degreeUnits!==program.totalCredits||!entry.catalogs.includes(catalog(program.catalogYear||program.catalog)))return unavailable('The degree edition or format does not match this rate review.','degree-rate-mismatch');
   if(entry.institutionMinimumUnits!==undefined&&Planner.institutionResidencyMinimum(program)!==entry.institutionMinimumUnits)return unavailable('The selected academic-residency scenario does not match this tuition review.','residency-rate-mismatch');
   if(!Planner?.validate||!Cost?.calculate||!Array.isArray(program.requirements)||!Array.isArray(plan.rows)||plan.rows.length!==program.requirements.length)throw Error('The complete course plan needs a fresh degree check.');
   if(Planner.validate(program,plan).academicCountsValid!==true||plan.validation?.academicCountsValid!==true)throw Error('The course plan must meet its degree-credit rules before estimating.');
   const allowedAssumptions=new Set(['outsideCoursesPerMonthMin','outsideCoursesPerMonthMax','universityUnitsPerTermMin','universityUnitsPerTermMax']);
   if(!assumptions||typeof assumptions!=='object'||Array.isArray(assumptions)||Object.keys(assumptions).some(key=>!allowedAssumptions.has(key)))throw Error('Use only the supported course-pace assumptions.');
   const outsideMin=pace(assumptions.outsideCoursesPerMonthMin,2,'outside-course pace',{min:.25,max:20}),outsideMax=pace(assumptions.outsideCoursesPerMonthMax,4,'outside-course pace',{min:.25,max:20});
   const universityMin=pace(assumptions.universityUnitsPerTermMin,entry.pace.defaultMin,'university course load',{integer:true,min:entry.pace.min,max:entry.pace.max}),universityMax=pace(assumptions.universityUnitsPerTermMax,entry.pace.defaultMax,'university course load',{integer:true,min:entry.pace.min,max:entry.pace.max});
   if(outsideMax<outsideMin||universityMax<universityMin)throw Error('The slower pace must not exceed the faster pace.');
   const requirements=new Map(program.requirements.map(item=>[item.id,item])),balance=Planner.creditBalancePolicy?.(program),seen=new Set(),courses=new Map(),missing=[],sourceIds=new Set(entry.sourceIds);
   let total=0,outside=0,university=0,remainingUniversity=0,finished=0,conditionalUnits=0;
   for(const row of plan.rows){
    const requirement=requirements.get(row?.requirementId),option=list(requirement?.options).find(item=>item.id===row.option?.id&&item.provider===row.option?.provider&&item.code===row.option?.code&&near(item.credits,row.credits));
    const derived=balance?.balanceRequirementIds.includes(row?.requirementId);
    const inactive=derived&&requirement?.credits===0&&row.credits===0&&row.option===null&&row.creditBalanceDerived===true&&row.nativeRequirementCredits===0&&row.status==='planned'&&row.institutional===false&&row.upper===false&&Array.isArray(row.sourceIds)&&row.sourceIds.length===0;
    // The fresh academic check above validates policy sources, row identities and
    // the exact shortfall. Only its reviewed awards may differ from native content.
    const reviewedCredits=option&&row.nativeRequirementCredits===requirement.credits&&(
     derived&&row.creditBalanceDerived===true&&option.provider==='University'||
     list(balance?.equivalencies).some(binding=>binding.requirementId===requirement.id&&binding.awardedCredits===row.credits&&list(binding.options).some(identity=>identity.optionId===option.id&&identity.provider===option.provider&&identity.code===option.code)));
    if(!requirement||seen.has(row.requirementId)||!finite(row.credits)||row.credits<0||!near(row.credits,requirement.credits)&&!reviewedCredits||!['planned','reported','confirmed','unresolved'].includes(row.status)||!option&&!inactive||row.unknownProvenance)throw Error('A selected course or its credit source is incomplete or inconsistent.');
    seen.add(row.requirementId);total+=row.credits;
    if(inactive)continue;
    const done=row.status==='reported'||row.status==='confirmed';if(done)finished+=row.credits;
    if(option.provider==='University'||row.institutional===true){university+=row.credits;if(!done)remainingUniversity+=row.credits;continue;}
    outside+=row.credits;if(done)continue;
    if(row.status==='unresolved')throw Error('Choose a course for every requirement before estimating the route.');
    if(option.evidence==='conditional')conditionalUnits+=row.credits;
    if(!text(option.code))throw Error('An outside course needs its exact source-course identity.');
    // A source course may cover several receiving requirements (including CUs).
    // Charge its membership/exam once, without converting receiving CUs to source credits.
    const key=option.provider+'|'+option.code;
    if(!courses.has(key))courses.set(key,{provider:option.provider,code:option.code,options:[]});
    courses.get(key).options.push(option);
   }
   if(!near(total,program.totalCredits))throw Error('Every degree unit must be accounted for once.');
   const providerBreakdown=[];let outsideMonths={min:0,max:0},outsideCosts={min:0,max:0};
   for(const provider of unique([...courses.values()].map(course=>course.provider)).sort()){
    const selectedCourses=[...courses.values()].filter(course=>course.provider===provider),count=selectedCourses.length,price=rates.providers.find(item=>item.provider===provider),months={min:Math.ceil(count/outsideMax),max:Math.ceil(count/outsideMin)};
    outsideMonths=add(outsideMonths,months);
    if(!price){const unpriced=list(rates.unpricedProviders).find(item=>item.provider===provider);if(unpriced){unpriced.sourceIds.forEach(id=>sourceIds.add(id));missing.push(...unpriced.missing);}else missing.push(provider+' course prices are not included.');providerBreakdown.push({provider,courses:count,months,cost:null});continue;}
    price.sourceIds.forEach(id=>sourceIds.add(id));
    let cost;
    if(price.type==='per-course'){
     let total=0;const unknown=[];
     for(const course of selectedCourses){
      const quotes=price.courseQuotes.filter(quote=>quote.code===course.code&&course.options.every(option=>String(option.courseVersion??'')===String(quote.courseVersion)&&finite(option.sourceCredits)&&near(option.sourceCredits,quote.sourceCredits)&&option.sourceCreditSystem===quote.sourceCreditSystem&&option.recommendationStart===quote.recommendationStart&&option.recommendationEnd===quote.recommendationEnd));
      if(quotes.length!==1){unknown.push(course.code);continue;}
      total+=quotes[0].amount;quotes[0].sourceIds.forEach(id=>sourceIds.add(id));
     }
     if(unknown.length){missing.push(provider+' individual-course prices are not included for this basket because the exact source-course version, original credits or purchase quote is missing for '+unknown.join(', ')+'.');cost=null;}
     else cost={min:money(total),max:money(total)};
    }else cost=price.type==='subscription'?{min:subscriptionCost(price,months.min),max:subscriptionCost(price,months.max)}:{min:money(count*price.amount),max:money(count*price.amount)};
    if(!cost){providerBreakdown.push({provider,courses:count,months,cost:null,priceLabel:price.label});missing.push(...list(price.missing));continue;}
    outsideCosts=add(outsideCosts,cost);providerBreakdown.push({provider,courses:count,months,cost,priceLabel:price.label});
    missing.push(...list(price.missing));
   }
   // One university load, billed exactly as the shared cost engine bills it (whole terms for flat-rate schools).
   const universityScenario=load=>{
    const terms=remainingUniversity===0?0:Math.ceil(remainingUniversity/load);
    const comparison={id:entry.id,...(program.creditSystem==='quarter'?{unitStep:0.25}:{}),totalUnits:program.totalCredits,scenarioTransferLimit:program.totalCredits,defaultTransferUnits:program.totalCredits-remainingUniversity,model:entry.tuition,pace:{min:entry.pace.min,max:entry.pace.max,defaultUnits:load}};
    const billed=entry.tuition.type==='paid-term'?Cost.calculate(comparison,{transferUnits:program.totalCredits-remainingUniversity,outsideBudget:0,beforeTerms:Math.max(1,Math.ceil(program.totalCredits/load)),afterTerms:Math.max(1,terms)}):Cost.calculate(comparison,{transferUnits:program.totalCredits-remainingUniversity,outsideBudget:0,unitsPerTerm:load});
    return{unitsPerTerm:load,terms,tuition:terms===0?0:billed.afterTuition,fees:money(terms*entry.feesPerTerm+remainingUniversity*(entry.feesPerUnit??0)+entry.oneTimeFees)};
   };
   const universityScenarios=[];
   for(let load=universityMin;load<=universityMax;load++)universityScenarios.push(universityScenario(load));
   const universityTuition=range(universityScenarios.map(item=>item.tuition)),universityFees=range(universityScenarios.map(item=>item.fees)),universityCombined=range(universityScenarios.map(item=>money(item.tuition+item.fees))),universityTerms=range(universityScenarios.map(item=>item.terms));
   const paceChoices=finishPaceChoices({entry,program,providers:providerBreakdown.map(item=>({provider:item.provider,courses:item.courses,price:rates.providers.find(price=>price.provider===item.provider)||null,cost:item.cost})),outsideMin,outsideMax,remainingUniversity,universityScenario,currentMonths:{outside:outsideMonths,terms:universityTerms},sources:new Map(rates.sources.map(source=>[source.id,source]))});
   missing.push(...list(boundEntry.missing),...list(rates.exclusions));
   const schedule=boundEntry.scheduledRate?{effectiveOn:boundEntry.scheduledRate.effectiveOn,callout:boundEntry.scheduledRate.callout,applied:asOf>=boundEntry.scheduledRate.effectiveOn,currentTermRate:boundEntry.tuition.termRate??boundEntry.tuition.rate??null,laterTermRate:boundEntry.scheduledRate.tuition.termRate??boundEntry.scheduledRate.tuition.rate??null,currentFeesPerTerm:boundEntry.feesPerTerm,laterFeesPerTerm:boundEntry.scheduledRate.feesPerTerm}:null;
   const alternates=list(boundEntry.alternateRates).filter(alt=>alt.modelIds.includes(program.id)).map(alt=>{
    alt.sourceIds.forEach(id=>sourceIds.add(id));
    const costs=universityScenarios.map(item=>{const terms=item.terms;return money(terms*alt.tuition.termRate+terms*alt.feesPerTerm+alt.oneTimeFees);});
    const university=range(costs);
    return{id:alt.id,label:alt.label,summary:alt.summary,caveat:alt.caveat,universityRange:university,knownRange:add(university,outsideCosts),sourceIds:[...alt.sourceIds]};
   });
   const assumptionsText=[outsideMin+'–'+outsideMax+' completed outside courses per month is a planning assumption, not a provider promise.',universityMin+'–'+universityMax+' '+(program.creditSystem==='competency-unit'?'competency units':program.creditSystem==='quarter'?'quarter credits':'credits')+' per university '+entry.termLabel+' is a planning assumption.','Outside providers are studied one after another in this scenario; overlapping study can change the elapsed time.','University loads use unit totals. Prerequisites, whole-course scheduling, start dates, breaks and registration availability can add time.','One-time university fees are included once; subtract charges you have already paid.'];
   const notes=['Rates are before financial aid, military benefits, scholarships, discounts and future price changes.','Completed or reported courses are excluded from new course charges; school acceptance of reported credit remains separate.','This is a range of known tuition, required university fees and selected outside-course charges, not a complete cost of attendance or a graduation-date promise.'];
   notes.push(...list(entry.notes));
   if(providerBreakdown.some(item=>item.provider==='Study.com'))notes.push('Study.com uses the full College Saver Pro library price; an eligible lower-priced membership may reduce your cost.');
   if(providerBreakdown.some(item=>item.provider==='Sophia'))notes.push('Sophia uses the lowest published mix of monthly, four-month and annual memberships for the assumed study time. Prepaid plans require the upfront payment; promotions and tax are excluded.');
   for(const provider of rates.providers.filter(price=>price.type==='per-course'&&providerBreakdown.some(item=>item.provider===price.provider)))notes.push(provider.provider+': '+provider.label,...list(provider.notes));
   if(conditionalUnits)notes.push(conditionalUnits+' proposed outside units retain the eligibility conditions shown on their course rows.');
   return{available:true,status:providerBreakdown.some(item=>!item.cost)?'partial-range':'planning-range',programId:program.id,rateEntryId:entry.id,checkedOn:rates.checkedOn,...(entry.populationLabel?{rateScope:entry.populationLabel}:{}),
    costs:{knownRange:add(universityCombined,outsideCosts),universityTuition,universityFees,outsideCourses:providerBreakdown.some(item=>!item.cost)?null:outsideCosts,providerBreakdown,missing:unique(missing),currency:'USD',complete:false,scope:'known-remaining-course-charges-before-aid'},
    timing:{outsideMonths,universityTerms,termLabel:entry.termLabel,universityTermMonths:entry.termMonths,totalMonths:entry.termMonths===null?null:{min:money(outsideMonths.min+universityTerms.min*entry.termMonths),max:money(outsideMonths.max+universityTerms.max*entry.termMonths)},assumptions:assumptionsText},
    counts:{totalUnits:total,outsideUnits:outside,universityUnits:university,remainingUniversityUnits:remainingUniversity,finishedUnits:finished,remainingOutsideCourses:courses.size,creditSystem:program.creditSystem},
    ...(paceChoices?{paceChoices}:{}),...(schedule?{rateSchedule:schedule}:{}),...(alternates.length?{alternateRates:alternates}:{}),sources:rates.sources.filter(source=>sourceIds.has(source.id)).map(source=>({...source})),notes,assumptions:{outsideCoursesPerMonthMin:outsideMin,outsideCoursesPerMonthMax:outsideMax,universityUnitsPerTermMin:universityMin,universityUnitsPerTermMax:universityMax}};
  }catch(error){return unavailable(error?.message||'The plan estimate could not be calculated.','estimate-needs-review');}
 }
 return Object.freeze({calculate,assertRates});
}));
