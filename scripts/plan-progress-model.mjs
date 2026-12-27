/** Compact public-plan progress payload and the matching course checkbox. */
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const FirstCourse=require('../dist/plan-first-course.js');
const {yourPaceCalendar}=require('../dist/course-plan-view.js');
const list=value=>Array.isArray(value)?value:[];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=value=>typeof value==='number'&&Number.isFinite(value);

function collectCourses(plan){
 const courses=[],seen=new Set();
 const rows=new Map(list(plan.plan?.rows).map((row,index)=>[row.requirementId,{row,index}]));
 const walk=section=>{
  for(const entry of list(section.entries)){
   const ids=list(entry.requirementIds).filter(Boolean);
   if(!ids.length||ids.some(id=>seen.has(id)))continue;
   ids.forEach(id=>seen.add(id));
   const outside=entry.provider&&entry.provider!=='University';
   const saved=rows.get(ids[0]);
   courses.push({
    ids,credits:finite(entry.credits)?entry.credits:0,
    sourceCredits:finite(entry.sourceCredits)?entry.sourceCredits:null,
    creditSystem:plan.model?.creditSystem||null,
    provider:outside?entry.provider:'University',
    code:String(entry.code||''),
    title:String(entry.title||entry.requirements?.[0]?.title||'this course'),
    outside:Boolean(outside),
    evidence:saved?.row?.option?.evidence||entry.evidence||'',
    preapprovalRequired:saved?.row?.option?.preapprovalRequired===true,
    selectionRequired:saved?.row?.selectionRequired===true||saved?.row?.option?.selectionRequired===true,
    order:Number.isInteger(saved?.index)?saved.index:courses.length
   });
  }
  for(const child of list(section.children))walk(child);
 };
 for(const section of list(plan.view?.sections))walk(section);
 courses.sort((a,b)=>a.order-b.order);
 return courses;
}

export function firstPlanCourse(plan){
 const fromRows=FirstCourse.firstFromRows(plan.plan?.rows);
 if(fromRows)return{requirementId:fromRows.requirementId,title:fromRows.option?.title||fromRows.title||'this course',provider:fromRows.option?.provider||'University',code:fromRows.option?.code||'',outside:fromRows.option?.provider!=='University'};
 const course=FirstCourse.firstFromCourses(collectCourses(plan));
 return course?{requirementId:course.ids[0],title:course.title,provider:course.provider,code:course.code,outside:course.outside}:null;
}

function cutoffFor(plan){
 const school=plan.school||plan.model?.school||'';
 if(plan.model?.pacePolicy?.transferBeforeInitialTerm===true){
  const deadline=plan.model.pacePolicy.transcriptDeadline;
  const when=Number.isInteger(deadline?.dayOfMonth)&&deadline.monthsBeforeStart===1?' Official transcripts are due by day '+deadline.dayOfMonth+' of the month before start.':'';
  return 'Finish remaining outside courses and send transcripts before '+(({'Western Governors University':'WGU'})[school]||school)+' evaluates transfer credit for term 1.'+when;
 }
 return null;
}

function compactEstimate(plan,rates){
 const estimate=plan.estimate;
 if(!estimate?.available||!rates)return{available:false};
 const entry=list(rates.entries).find(item=>list(item.modelIds).includes(plan.model?.id));
 if(!entry)return{available:false};
 const providers={};
 const outside=collectCourses(plan).filter(item=>item.outside);
 for(const course of outside){
  if(Object.hasOwn(providers,course.provider))continue;
  const price=list(rates.providers).find(item=>item.provider===course.provider);
  if(!price){providers[course.provider]=null;continue;}
  if(price.type==='per-course'){
   const quotes={};
   for(const item of outside.filter(row=>row.provider===course.provider)){
    const match=list(price.courseQuotes).find(quote=>quote.code===item.code);
    if(match&&finite(match.amount))quotes[item.code]=match.amount;
   }
   providers[course.provider]={type:'per-course',quotes};
  }else providers[course.provider]={type:price.type,amount:price.amount,...(price.packages?{packages:price.packages}:{})};
 }
 return{
  available:true,status:estimate.status,
  outsideMin:estimate.assumptions?.outsideCoursesPerMonthMin??2,
  outsideMax:estimate.assumptions?.outsideCoursesPerMonthMax??4,
  uniMin:estimate.assumptions?.universityUnitsPerTermMin??entry.pace.defaultMin,
  uniMax:estimate.assumptions?.universityUnitsPerTermMax??entry.pace.defaultMax,
  termLabel:entry.termLabel,termMonths:entry.termMonths,
  university:{
   id:entry.id,creditSystem:entry.creditSystem,degreeUnits:entry.degreeUnits,
   tuition:entry.tuition,feesPerTerm:entry.feesPerTerm,oneTimeFees:entry.oneTimeFees,
   feesPerUnit:entry.feesPerUnit??0,pace:{min:entry.pace.min,max:entry.pace.max}
  },
  providers
 };
}

export function buildPlanProgressModel(plan,rates=null){
 const courses=collectCourses(plan);
 const calendar=courses.some(course=>course.outside)?yourPaceCalendar(plan.model):null;
 return{
  v:1,slug:plan.slug,planId:plan.id,school:plan.school,unit:plan.unit,total:plan.total,
  cutoff:calendar?.notice??cutoffFor(plan),
  ...(calendar?{calendarHref:calendar.href}:{}),
  courses,estimate:compactEstimate(plan,rates)
 };
}

export function planProgressCourseControl(entry){
 const ids=list(entry.requirementIds).join(' '),title=entry.title||entry.requirements?.[0]?.title||'this course';
 return '<td data-label="Done"><label class="plan-progress-check"><input type="checkbox" data-progress-course="'+esc(ids)+'" disabled><span class="ds-visually-hidden">Mark '+esc(title)+' completed</span></label></td>';
}

const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const range=(value,format)=>!value?'':value.min===value.max?format(value.min):format(value.min)+'–'+format(value.max);
const pluralTerm=(label,terms)=>{const unit=String(label||'term');const n=terms&&Number.isFinite(terms.max)?terms.max:1;return n===1||/s$/i.test(unit)?unit:unit+'s';};

export function planProgressMarkup(model,estimate=null){
 if(!model?.slug)return '';
 const payload=JSON.stringify(model).replace(/</g,'\\u003c');
 const unit=esc(model.unit||'credits');
 const first=FirstCourse.firstFromCourses(model.courses);
 const verb=model.calendarHref?'Review ':'Start ';
 const dates=model.calendarHref?' <a href="'+esc(model.calendarHref)+'">Check YourPace session dates</a>':'';
 const cost=estimate?.available?((estimate.status==='partial-range'?'Known remaining ':'Remaining ')+range(estimate.costs.knownRange,money)):'Remaining cost estimate unavailable';
 const time=estimate?.available?(estimate.timing.totalMonths?'About '+range(estimate.timing.totalMonths,number)+' months left':'About '+range(estimate.timing.outsideMonths,number)+' months outside + '+range(estimate.timing.universityTerms,number)+' '+pluralTerm(estimate.timing.termLabel,estimate.timing.universityTerms)+' left'):'Remaining time estimate unavailable';
 return '<section class="site-container plan-progress" data-plan-progress aria-labelledby="plan-progress-title">'+
  '<div class="plan-progress-inner">'+
  '<div class="plan-progress-head"><div><h2 id="plan-progress-title">Track this degree</h2><p class="plan-progress-lead">Check off classes you already have to see what\'s left.</p></div>'+
  '<div class="plan-progress-head-actions"><a class="plan-progress-email" href="#email-this-plan">Email me this plan</a><button type="button" class="plan-progress-reset" data-progress-reset hidden>Reset progress</button></div></div>'+
  '<div class="plan-progress-track" data-progress-bar role="progressbar" aria-label="Degree completion" aria-valuemin="0" aria-valuemax="'+esc(model.total)+'" aria-valuenow="0"><span></span></div>'+
  '<dl class="plan-progress-stats">'+
  '<div><dt>Credits completed</dt><dd data-progress-credits>0 of '+esc(model.total)+' '+unit+' completed</dd></div>'+
  '<div><dt>Still to finish</dt><dd data-progress-remaining-credits>'+esc(model.total)+' remaining</dd></div>'+
  '<div><dt>Estimated remaining cost</dt><dd data-progress-cost>'+esc(cost)+'</dd></div>'+
  '<div><dt>Estimated remaining time</dt><dd data-progress-time>'+esc(time)+'</dd></div>'+
  '</dl>'+
  '<p class="plan-progress-next"><a data-progress-next href="'+(first?'#course-'+esc(first.ids[0]):'#course-plan')+'">'+(first?verb+esc(first.title):'Review the course list')+'</a><small data-progress-next-detail>'+(first?esc(first.outside?first.provider:model.school):'Check off courses in the list below.')+'</small></p>'+
  '<p class="plan-progress-cutoff" data-progress-cutoff'+(model.cutoff&&model.courses.some(course=>course.outside)?'':' hidden')+'>'+esc(model.cutoff||'')+dates+'</p>'+
  '<p class="plan-progress-status" data-progress-status>Saved on this device</p>'+
  '<div class="plan-progress-handoff" data-progress-handoff hidden>'+
  '<p data-progress-handoff-text></p>'+
  '<div class="plan-progress-handoff-actions">'+
  '<button type="button" data-progress-handoff-apply>Apply matched courses</button>'+
  '<button type="button" data-progress-handoff-undo hidden>Undo</button>'+
  '<button type="button" data-progress-handoff-dismiss>Not now</button>'+
  '</div></div>'+
  '<details class="public-plan-about"><summary>How progress is saved</summary><p>Checks stay in this browser. If you already saved this same plan to an account, finishing a course updates that saved copy. Emailing the plan does not send these checks.</p></details>'+
  '</div><script type="application/json" id="plan-progress-data">'+payload+'</script></section>';
}
