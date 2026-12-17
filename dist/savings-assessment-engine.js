/* A quick comparison of public starting routes. No student records or storage.
 * Only the course matcher can apply an actual record to a requirement. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.DegreeSavingsAssessment=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const units={semester:'semester credits',quarter:'quarter credits','competency-unit':'competency units'};
  const levels=['associate','bachelor'],formats=['campus','online'];
  const amount=value=>Number.isFinite(value)&&value>=0;
  const remaining=(total,matched)=>Number((total-matched).toPrecision(12));
  const range=value=>amount(value?.min)&&amount(value.max)&&value.max>=value.min;
  function optionalNumber(value,max,whole=false){
    if(value==null||value==='')return null;
    const n=typeof value==='string'&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim())?Number(value):value;
    return amount(n)&&n<=max&&(!whole||Number.isInteger(n)&&n>0)?n:NaN;
  }
  function compareLimit(value,target){
    if(target===null)return null;
    if(!value)return 'unknown';
    return value.max<=target?'within':value.min<=target?'possible':'over';
  }
  function goalCount(plan,status){
    return Number(plan.fit.budget===status)+Number(plan.fit.months===status);
  }
  function compareGoals(a,b){
    // Compare both targets before breaking ties on a single preference.
    // A possible fit on both beats a clear miss on either. Missing evidence
    // cannot count as a match, or give a partial price a cost advantage.
    const matches=plan=>goalCount(plan,'within')+goalCount(plan,'possible');
    return matches(b)-matches(a) ||
      goalCount(b,'within')-goalCount(a,'within') ||
      goalCount(a,'unknown')-goalCount(b,'unknown');
  }
  function validPlan(plan){
    return plan && levels.includes(plan.level) && formats.includes(plan.modality) &&
      Object.hasOwn(units,plan.creditSystem) && Array.isArray(plan.subjects) &&
      amount(plan.outside) && amount(plan.university) && amount(plan.total) && plan.total>0 && plan.outside+plan.university===plan.total &&
      typeof plan.id==='string' && /^[a-z0-9-]{1,128}$/.test(plan.id) && plan.builder==='/portal.html?usePlan='+plan.id &&
      /^\/degree-plans\/[a-z0-9-]+\/$/.test(plan.page) &&
      (plan.estimate===null||range(plan.estimate)) &&
      (!plan.savings||(plan.outside>0 && plan.estimate?.partial===false && range(plan.fullCost) && range(plan.savings)));
  }
  function assess(data,input={}){
    if(data?.version!==1||!Array.isArray(data.plans)||!data.subjects||!input)return [];
    const {subject='',credits=null,modality='either',level='either',school='',planId=''}=input;
    if((subject&&!Object.hasOwn(data.subjects,subject))||
        (level!=='either'&&!levels.includes(level))||(modality!=='either'&&!formats.includes(modality)))return [];
    const count=optionalNumber(credits,180),budget=optionalNumber(input.budget,1000000),months=optionalNumber(input.months,120,true);
    if([count,budget,months].some(Number.isNaN))return [];
    const targets=budget!==null||months!==null;
    const prior=count||0;
    const results=[];
    for(const plan of data.plans){
      if(!validPlan(plan)||(school&&plan.school!==school)||(subject&&!plan.subjects.includes(subject))||
          (level!=='either'&&plan.level!==level)||(modality!=='either'&&plan.modality!==modality))continue;
      // A ceiling for a what-if scenario, never a credit award. Prior courses
      // can replace slots in this route, not stack on top of those same slots.
      const matched=prior&&plan.creditSystem==='semester'?Math.min(prior,plan.outside):0;
      const overlap=matched?{matched,remainingOutside:remaining(plan.outside,matched),remainingTotal:remaining(plan.total,matched)}:null;
      const duration=range(plan.duration)&&plan.duration.min>0?plan.duration:null;
      const fit={
        budget:compareLimit(!plan.reviewPending&&plan.estimate?.partial===false?plan.estimate:null,budget),
        months:compareLimit(plan.reviewPending?null:duration,months)
      };
      results.push({...plan,overlap,unitLabel:units[plan.creditSystem],duration,fit});
    }
    // Surface the program the student opened, then compare like degree levels.
    // Missing costs must never give an incomplete quote a price advantage.
    const incomplete=plan=>plan.estimate?.partial!==false;
    return results.sort((a,b)=>
      (targets?compareGoals(a,b):Number(b.id===planId)-Number(a.id===planId)) ||
      // When every complete price or duration exceeds the one requested
      // limit, give the smallest overrun priority over the default level.
      (months===null&&a.fit.budget==='over'&&b.fit.budget==='over'&&a.estimate.min-b.estimate.min) ||
      (budget===null&&a.fit.months==='over'&&b.fit.months==='over'&&a.duration.min-b.duration.min) ||
      Number(b.level==='bachelor')-Number(a.level==='bachelor') ||
      Number(b.outside>0)-Number(a.outside>0) ||
      Number(incomplete(a))-Number(incomplete(b)) ||
      (b.overlap?.matched||0)-(a.overlap?.matched||0) ||
      (months!==null&&a.fit.months!=='unknown'&&b.fit.months!=='unknown'&&a.duration.max-b.duration.max) ||
      (!incomplete(a)&&a.estimate.max-b.estimate.max) ||
      a.school.localeCompare(b.school)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  }
  // Compare the reviewed starting routes, never a student's projected award.
  // Dates are checked against this catalog's snapshot. The publishing pipeline
  // marks stale sources with reviewPending, so there is no second expiry policy.
  function dated(value){
    return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  }
  function shortlist(data,input={}){
    const empty={plans:[],total:0,rankable:0};
    if(!input || !dated(data?.asOf) || !Array.isArray(data.plans))return empty;
    const {subject='',level,modality='either',priority}=input;
    if(typeof subject!=='string'||!levels.includes(level)||!['cost','time','outside'].includes(priority))return empty;
    // Use only these three filters. A pinned page, prior credits or budget
    // from another screen must not influence which programs make this list.
    const named=data.plans.filter(p=>typeof p?.school==='string'&&p.school.trim()&&typeof p.title==='string'&&p.title.trim());
    const matches=assess({...data,plans:named},{subject,level,modality});
    const checked=value=>dated(value)&&value<=data.asOf;
    const eligible=matches.filter(p=>{
      if(p.reviewPending || !checked(p.checkedOn) || !Array.isArray(p.sources) || !p.sources.length ||
          !p.sources.every(s=>checked(s?.checkedOn)&&typeof s.label==='string'&&s.label.trim()&&/^https:\/\/\S+$/.test(s.url)))return false;
      if(priority==='cost')return p.estimate?.partial===false;
      if(priority==='time')return p.duration!==null&&!p.duration.partial;
      // Zero here means no mapped outside courses, not a zero transfer limit.
      return p.outside>0;
    });
    // Minimize the high end of comparable ranges. For transfer, compare
    // fractions of each degree, never counts across different receiving units.
    const score=p=>priority==='cost'?p.estimate.max:priority==='time'?p.duration.max:-p.outside/p.total;
    eligible.sort((a,b)=>score(a)-score(b)||(a.id<b.id?-1:a.id>b.id?1:0));
    return {plans:eligible.slice(0,3),total:matches.length,rankable:eligible.length};
  }
  // Only on an empty search. Group real plans by which preferences would
  // have to change. Never suggest a broader change when a subset suffices.
  function alternatives(data,input={}){
    if(!input || !data?.subjects)return [];
    const {school='',subject='',modality='either',level='either',credits,planId,budget,months}=input;
    const pool=assess(data,{credits,planId,budget,months});
    if(!pool.length || (subject&&!Object.hasOwn(data.subjects,subject)) ||
       (school&&!pool.some(plan=>plan.school===school)) ||
       (level!=='either'&&!levels.includes(level)) || (modality!=='either'&&!formats.includes(modality)))return [];
    const groups=new Map();
    for(const plan of pool){
      const changes=[];
      if(school&&school!==plan.school)changes.push('school');
      if(modality!=='either'&&modality!==plan.modality)changes.push('modality');
      if(level!=='either'&&level!==plan.level)changes.push('level');
      if(subject&&!plan.subjects.includes(subject))changes.push('subject');
      if(!changes.length)return [];
      const key=changes.join(',');
      if(!groups.has(key))groups.set(key,{changes,plans:[]});
      groups.get(key).plans.push(plan);
    }
    const choices=[...groups.values()];
    return choices.filter(({changes})=>!choices.some(other=>
        other.changes.length<changes.length&&other.changes.every(field=>changes.includes(field))))
      .sort((a,b)=>a.changes.length-b.changes.length ||
        Number(a.changes.includes('subject'))-Number(b.changes.includes('subject')) ||
        Number(a.changes.includes('level'))-Number(b.changes.includes('level')) ||
        b.plans.length-a.plans.length).slice(0,3);
  }
  return Object.freeze({assess,alternatives,shortlist});
}));
