/** Compile a small public comparison without shipping the planner or course files to landing pages. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import Planner from '../dist/planner.js';
import Estimate from '../dist/plan-estimate-engine.js';
import Assessment from '../dist/savings-assessment-engine.js';
import {loadPublicPlans} from './public-plan-pages.mjs';
import {browserSourceUrl} from './browser-source-url.mjs';

const directory=resolve(import.meta.dirname,'../dist/data');
const read=async file=>JSON.parse(await readFile(resolve(directory,file),'utf8'));
const cents=n=>Math.round((n+Number.EPSILON)*100)/100;

// Price two valid plans for this same program. Compare at each shared university
// load, never a slow full-price plan against an accelerated transfer plan.
// This matters for subscriptions, part-time rates and changes in whole terms.
export function compareCosts(route,rates){
  const {model:program,plan,estimate}=route;
  const none={fullCost:null,savings:null};
  if(estimate?.status!=='planning-range'||!route.outside||route.freshness||program.appliedTransferWaiver||
      plan.setupIssues?.length||plan.validation?.errors?.some(error=>error.code!=='program_research'))return none;
  const universityOnly=Planner.generate(program,{providers:[],completed:[],allowConditional:false,priority:'transfer',optimizationNodeBudget:12000});
  if(!universityOnly.validation?.academicCountsValid||universityOnly.totals.external!==0||
      universityOnly.totals.institutional!==program.totalCredits)return none;
  const {universityUnitsPerTermMin:min,universityUnitsPerTermMax:max}=estimate.assumptions;
  const full=[],differences=[];
  for(let units=min;units<=max;units++){
    const assumptions={universityUnitsPerTermMin:units,universityUnitsPerTermMax:units};
    const original=Estimate.calculate({program,plan:universityOnly,rates,assumptions});
    const proposed=Estimate.calculate({program,plan,rates,assumptions});
    if([original,proposed].some(x=>x.status!=='planning-range'||x.rateEntryId!==estimate.rateEntryId))return none;
    const before=original.costs.knownRange,after=proposed.costs.knownRange;
    full.push(before.min,before.max);
    differences.push(cents(before.min-after.max),cents(before.max-after.min));
  }
  if(!differences.length||Math.min(...differences)<=0)return none;
  return {fullCost:{min:Math.min(...full),max:Math.max(...full)},
    savings:{min:Math.min(...differences),max:Math.max(...differences)}};
}

function pace(timing){
  if(!timing)return '';
  const plural=(range,unit)=>range.min===range.max?range.min+' '+unit+(range.max===1?'':'s'):range.min+'–'+range.max+' '+unit+'s';
  const outside=timing.outsideMonths.max?plural(timing.outsideMonths,'month')+' of outside courses + ':'';
  const split=/^(\d+)-(month|week) (.+)$/.exec(timing.termLabel);
  const duration=split?' ('+split[1]+' '+split[2]+'s each)':'';
  return outside+plural(timing.universityTerms,split?split[3]:timing.termLabel)+' at the university'+duration;
}
function describe(route,entry,rates){
  const {id,school,degree:title,path:page,useHref:builder,fit,checkedOn,estimate:base}=route;
  const {outside,university,total}=entry.start;
  assert.equal(entry.modelId,route.model.id);
  assert.equal(entry.page,page);
  assert.deepEqual(entry.start,{outside:route.outside,university:route.university,total:route.total});
  assert.equal(fit.creditSystem,route.model.creditSystem);
  assert.equal(fit.modality,route.baseline.modality);
  const estimate=base?.available?{min:Math.round(base.costs.knownRange.min),max:Math.round(base.costs.knownRange.max),partial:base.status==='partial-range'}:null;
  // Use the very same outside courses and study loads as the price range.
  // Without a reviewed term length the planner reports terms only. Never
  // assume a semester, trimester or quarter has a fixed calendar duration.
  const months=base?.timing?.totalMonths;
  const duration=months?{min:Math.ceil(months.min),max:Math.ceil(months.max)}:null;
  if(duration)assert(duration.min>0 && duration.max>=duration.min && Number.isFinite(duration.max),id);
  if(estimate){
    assert.equal(entry.estimate.min,Math.round(estimate.min));
    assert.equal(entry.estimate.max,Math.round(estimate.max));
    assert.equal(!!entry.estimate.partial,estimate.partial);
  }
  const requirements=(fit.programRequirements||[]).filter(item=>item.prominent);
  const caveats=requirements.map(item=>item.detail);
  // Reviewed WGU ledgers carry their standing transfer notes as nonblocking
  // informational notices, so the plan has no program_research error. Keep the
  // school-evaluation caveat on those plans unless the program has its own
  // retained business-options review, which never showed this caveat.
  const informationalTransferNotice=(route.model.unresolved||[]).some(note=>note&&typeof note==='object'&&note.kind==='degree-research-notice'&&note.status==='informational'&&['selected-transfer-awards','additional-transfer-options'].includes(note.topic));
  const retainedBusinessReview=(route.model.requirements||[]).some(row=>(row.options||[]).some(option=>option.mappingReviewId==='wgu-business-retained-options-2026-12-13'));
  if(route.plan.validation.errors?.some(error=>error.code==='program_research')||(informationalTransferNotice&&!retainedBusinessReview)){
    caveats.push('Some transfer details need a school evaluation. The comparison assumes the university accepts the proposed courses.');
  }
  if(route.freshness)caveats.unshift('A cited source is due for review. Check the degree page for updates.');
  if(!outside)caveats.unshift('This route has no outside courses mapped. See the degree page for its transfer rules.');
  if(estimate?.partial){
    const missing=base.costs.providerBreakdown.filter(item=>!item.cost).map(item=>item.provider);
    caveats.unshift('Partial estimate. Excludes '+missing.join(', ')+' course charges.');
  }
  // Surface rate scope when it affects who qualifies (e.g. a nonresident
  // price or an active grant), as well as upcoming tuition changes.
  const rate=rates.entries.find(entry=>entry.id===base?.rateEntryId);
  const scope=base?.rateScope||rate?.missing?.find(line=>/out-of-state|applied automatically|^Rates listed|^Campus tuition/i.test(line));
  if(scope)caveats.push(scope);
  const sources=[];
  for(const source of [...(base?.sources||[]),...requirements.flatMap(item=>item.sources)]){
    const url=browserSourceUrl(source.url);
    assert(/^https:\/\//.test(url)&&source.title&&source.checkedOn,'Expected cited review for '+id);
    if(!sources.some(item=>item.url===url))sources.push({label:source.title,url,checkedOn:source.checkedOn});
  }
  return {id,school,title,level:entry.level,modality:fit.modality,subjects:entry.subjects,page,builder,
    creditSystem:fit.creditSystem,total,outside,university,estimate,...compareCosts(route,rates),
    pace:pace(base?.timing),duration,...(route.freshness?{reviewPending:true}:{}),caveats,sources,checkedOn};
}

export async function buildAssessment(){
  const [library,rates,publicPlans]=await Promise.all([read('plan-library-index.json'),read('plan-estimate-rates.json'),loadPublicPlans()]);
  const plans=[];
  for(const route of publicPlans){
    const entry=library.plans[route.id];
    if(entry?.published!==true||entry.tier!=='reviewed'||!['bachelor','associate'].includes(entry.level))continue;
    plans.push(describe(route,entry,rates));
  }
  const data={version:1,asOf:[library.asOf,rates.checkedOn].sort().at(-1),subjects:library.subjects,plans};
  assert(plans.length>0);
  assert.equal(Assessment.assess(data).length,plans.length,'Invalid published assessment route');
  return data;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const data=await buildAssessment(),text=JSON.stringify(data)+'\n';
  const output=resolve(directory,'savings-assessment.json');
  if(process.argv.includes('--check')){
    assert.equal(await readFile(output,'utf8')===text,true,'Run node scripts/build-savings-assessment.mjs to refresh assessment comparisons.');
  }else await writeFile(output,text);
  console.log(JSON.stringify({plans:data.plans.length,comparisons:data.plans.filter(p=>p.savings).length,bytes:Buffer.byteLength(text)}));
}
