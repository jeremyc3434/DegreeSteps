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
    const count=typeof credits==='string'&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(credits.trim())?Number(credits):credits;
    if(count!==null&&count!==''&&(!amount(count)||count>180))return [];
    const prior=count||0;
    const results=[];
    for(const plan of data.plans){
      if(!validPlan(plan)||(school&&plan.school!==school)||(subject&&!plan.subjects.includes(subject))||
          (level!=='either'&&plan.level!==level)||(modality!=='either'&&plan.modality!==modality))continue;
      // A ceiling for a what-if scenario, never a credit award. Prior courses
      // can replace slots in this route, not stack on top of those same slots.
      const matched=prior&&plan.creditSystem==='semester'?Math.min(prior,plan.outside):0;
      const overlap=matched?{matched,remainingOutside:remaining(plan.outside,matched),remainingTotal:remaining(plan.total,matched)}:null;
      results.push({...plan,overlap,unitLabel:units[plan.creditSystem]});
    }
    // Surface the program the student opened, then compare like degree levels.
    // Missing costs must never give an incomplete quote a price advantage.
    const incomplete=plan=>!plan.estimate||plan.estimate.partial;
    const capacity=plan=>prior>0&&plan.overlap?.matched===prior;
    return results.sort((a,b)=>
      Number(b.id===planId)-Number(a.id===planId) ||
      Number(b.level==='bachelor')-Number(a.level==='bachelor') ||
      Number(b.outside>0)-Number(a.outside>0) ||
      Number(incomplete(a))-Number(incomplete(b)) ||
      Number(capacity(b))-Number(capacity(a)) ||
      (!incomplete(a)&&a.estimate.max-b.estimate.max) ||
      a.school.localeCompare(b.school)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  }
  // Only on an empty search. Group real plans by which preferences would
  // have to change. Never suggest a broader change when a subset suffices.
  function alternatives(data,input={}){
    if(!input || !data?.subjects)return [];
    const {school='',subject='',modality='either',level='either',credits,planId}=input;
    const pool=assess(data,{credits,planId});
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
  return Object.freeze({assess,alternatives});
}));
