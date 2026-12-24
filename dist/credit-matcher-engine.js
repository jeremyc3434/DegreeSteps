/* Cross-school matcher for credits a student already has.
 * Pure: no storage, no network, no credit awards. A match is a published plan
 * equivalency; the receiving school evaluates official records. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DegreeCreditMatcher=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const list=value=>Array.isArray(value)?value:[];
 const text=value=>typeof value==='string'?value.trim():'';
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 const normalized=value=>String(value??'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
 const providerKey=value=>({sophialearning:'sophia',sophiaorg:'sophia',studycom:'studycom',collegelevelexaminationprogram:'clep'}[normalized(value)]||normalized(value));

 function courseId(provider,code,title){
  const key=providerKey(provider),token=normalized(code)||normalized(title);
  return key&&token?key+':'+token:'';
 }

 function optionKeys(option){
  const provider=providerKey(option?.provider);if(!provider)return[];
  const keys=new Set();
  for(const code of [option.code,...list(option.codeAliases)])if(normalized(code))keys.add(provider+':'+normalized(code));
  for(const id of list(option.listingIdentityIds))if(text(id))keys.add(provider+'#'+text(id));
  if(!keys.size&&normalized(option.title))keys.add(provider+':'+normalized(option.title));
  return[...keys];
 }

 function expandIndex(index){
  if(!index||index.kind!=='degreesteps-credit-matcher'||index.version!==1)return null;
  if(Array.isArray(index.courses)&&index.courses[0]&&typeof index.courses[0]==='object'&&index.courses[0].id)return index;
  if(!Array.isArray(index.courses)||!Array.isArray(index.plans))return null;
  const courses=index.courses.map(row=>{
   if(row&&typeof row==='object'&&!Array.isArray(row))return row;
   const [id,provider,code,title]=row;
   return{id,provider,code,title,aliases:[],keys:[id]};
  });
  const plans=index.plans.map(plan=>{
   if(plan.requirements)return plan;
   const requirements=list(plan.r).map(row=>{
    const [id,credits,title,code,options]=row;
    return{id,ids:[id],credits,title,code,options:list(options).map(option=>{
     const course=courses[option[0]];
     return{courseId:course?.id,provider:course?.provider,code:course?.code,title:course?.title,evidence:option[1]?'published':'conditional'};
    }).filter(option=>option.courseId)};
   });
   const progress=plan.g?{
    v:1,slug:plan.s,planId:plan.id||plan.s,school:plan.school,unit:plan.unit,total:plan.total,
    cutoff:plan.g.c||plan.cutoff||null,
    courses:list(plan.g.k).map(course=>({ids:course[0],credits:course[1],outside:Boolean(course[2]),provider:course[3],code:course[4],title:course[5],sourceCredits:course[6],creditSystem:course[7]})),
    estimate:plan.g.e||{available:false}
   }:null;
   return{
    slug:plan.s,path:plan.p,id:plan.id||plan.s,school:plan.school,title:plan.shortTitle,shortTitle:plan.shortTitle,
    format:plan.format,unit:plan.unit,total:plan.total,subjects:plan.subjects||[],
    cutoff:plan.cutoff||progress?.cutoff||null,transferLimit:plan.transferLimit??null,
    schoolCaveat:plan.schoolCaveat||null,requirements,progress
   };
  });
  return{...index,courses,plans};
 }
 function validIndex(index){
  const expanded=expandIndex(index);
  return Boolean(expanded&&Array.isArray(expanded.courses)&&Array.isArray(expanded.plans)&&expanded.publishedPlanCount===expanded.plans.length);
 }

 function selectedSet(selected){
  return selected instanceof Set?selected:new Set(list(selected).filter(id=>typeof id==='string'&&id));
 }

 function matchPlan(plan,selected){
  const chosen=selectedSet(selected);
  const usedCourses=new Set(),usedReqs=new Set(),matches=[];
  const candidates=[];
  for(const requirement of list(plan?.requirements)){
   for(const option of list(requirement.options)){
    if(!chosen.has(option.courseId))continue;
    candidates.push({requirement,option,published:option.evidence==='published'});
   }
  }
  candidates.sort((a,b)=>Number(b.published)-Number(a.published)||(b.requirement.credits-a.requirement.credits)||String(a.requirement.id).localeCompare(b.requirement.id)||String(a.option.courseId).localeCompare(b.option.courseId));
  for(const candidate of candidates){
   if(usedCourses.has(candidate.option.courseId)||usedReqs.has(candidate.requirement.id))continue;
   usedCourses.add(candidate.option.courseId);
   usedReqs.add(candidate.requirement.id);
   matches.push({
    requirementId:candidate.requirement.id,
    requirementIds:list(candidate.requirement.ids).length?candidate.requirement.ids:[candidate.requirement.id],
    requirementTitle:candidate.requirement.title,
    requirementCode:candidate.requirement.code,
    credits:finite(candidate.requirement.credits)?candidate.requirement.credits:0,
    courseId:candidate.option.courseId,
    evidence:candidate.option.evidence==='published'?'published':'conditional',
    provider:candidate.option.provider,
    code:candidate.option.code,
    title:candidate.option.title
   });
  }
  const verified=matches.filter(item=>item.evidence==='published');
  const conditional=matches.filter(item=>item.evidence!=='published');
  const verifiedCredits=verified.reduce((sum,item)=>sum+item.credits,0);
  const conditionalCredits=conditional.reduce((sum,item)=>sum+item.credits,0);
  const matchedCredits=verifiedCredits+conditionalCredits;
  const total=finite(plan?.total)?plan.total:0;
  const requirementIds=[...new Set(matches.flatMap(item=>item.requirementIds))];
  return{
   matches,verified,conditional,
   verifiedCount:verified.length,conditionalCount:conditional.length,
   verifiedCredits,conditionalCredits,matchedCredits,
   remainingCredits:Math.max(0,total-matchedCredits),
   completedIds:progressIds(plan,requirementIds)
  };
 }
 function progressIds(plan,requirementIds){
  const wanted=new Set(list(requirementIds));
  const courses=list(plan?.progress?.courses);
  if(!courses.length)return[...wanted];
  const ids=[];
  for(const course of courses){
   if(list(course.ids).length&&course.ids.every(id=>wanted.has(id)))ids.push(...course.ids);
  }
  return ids.length?[...new Set(ids)]:[...wanted];
 }

 function remainingFromProgress(plan,completedIds,Progress){
  const model=plan?.progress;
  if(!model||!Progress?.remainingSummary)return{remainingCredits:null,cost:null,time:null,estimateAvailable:false};
  const summary=Progress.remainingSummary(model,completedIds);
  return{
   remainingCredits:summary.remainingCredits,
   completedCredits:summary.completedCredits,
   cost:summary.estimateAvailable?summary.cost:null,
   time:summary.estimateAvailable?summary.time:null,
   estimateAvailable:Boolean(summary.estimateAvailable),
   cutoff:summary.cutoff||model.cutoff||null
  };
 }

 function compareMatches(a,b){
  return (b.verifiedCredits-a.verifiedCredits)
   ||(b.matchedCredits-a.matchedCredits)
   ||(a.remainingCredits-b.remainingCredits)
   ||costValue(a)-costValue(b)
   ||String(a.plan.school).localeCompare(b.plan.school)
   ||String(a.plan.shortTitle||a.plan.title).localeCompare(b.plan.shortTitle||b.plan.title);
 }
 function costValue(row){
  const max=row.remaining?.cost?.knownRange?.max;
  return finite(max)?max:Number.POSITIVE_INFINITY;
 }

 function rankPlans(index,selected,options={}){
  const expanded=expandIndex(index);
  if(!expanded)return[];
  const subject=text(options.subject);
  const Progress=options.Progress||null;
  const rows=[];
  for(const plan of expanded.plans){
   if(subject&&!list(plan.subjects).includes(subject))continue;
   const matched=matchPlan(plan,selected);
   if(options.matchedOnly&&matched.matchedCredits<=0)continue;
   const remaining=remainingFromProgress(plan,matched.completedIds,Progress);
   rows.push({
    plan,matched,
    remainingCredits:finite(remaining.remainingCredits)?remaining.remainingCredits:matched.remainingCredits,
    remaining,
    verifiedCredits:matched.verifiedCredits,
    matchedCredits:matched.matchedCredits
   });
  }
  return rows.sort(compareMatches);
 }

 function schoolLeaders(rows){
  const best=new Map();
  for(const row of list(rows)){
   const school=row.plan.school;
   const current=best.get(school);
   if(!current||compareMatches(row,current)<0)best.set(school,row);
  }
  return[...best.values()].sort(compareMatches);
 }

 const SEARCH_STOP=new Set(['to','of','the','a','an','and','for','in','on']);
 const SEARCH_SYNONYMS={
  intro:['intro','introduction','introductory'],
  introduction:['intro','introduction','introductory'],
  introductory:['intro','introduction','introductory'],
  psych:['psych','psychology'],
  psychology:['psych','psychology'],
  soc:['soc','sociology'],
  sociology:['soc','sociology'],
  eng:['eng','engl','english'],
  engl:['eng','engl','english'],
  english:['eng','engl','english'],
  math:['math','mathematics'],
  us:['us','usa','united','states'],
  usa:['us','usa','united','states'],
  united:['us','usa','united'],
  states:['states','us','usa']
 };

 function searchTokens(value){
  return String(value??'').normalize('NFKD').toLowerCase()
   .replace(/u\.s\.a?\.?/g,' us ')
   .replace(/&/g,' and ')
   .replace(/[^a-z0-9]+/g,' ')
   .trim().split(/\s+/).filter(token=>token&&!SEARCH_STOP.has(token));
 }

 function everydayAliases(course){
  const title=String(course?.title||'').toLowerCase();
  const extra=[];
  const compositionTwo=/composition ii\b|composition 2\b|college composition ii/.test(title);
  if(!compositionTwo&&(/english composition i\b|college composition i\b|college composition modular|english 104/.test(title)))
   extra.push('English 101','ENG 101','English Composition','College Composition');
  if(compositionTwo)extra.push('English 102','ENG 102','English Composition');
  if(/intro(?:duction|ductory)?(?: to)? psychology|introductory psychology/.test(title)&&!/social|abnormal|developmental|physiological|industrial|life span|adulthood/.test(title))
   extra.push('Psych 101','Psychology 101','Intro Psychology','Introductory Psychology');
  if(/college algebra|math 101/.test(title))extra.push('College Algebra','Math 101','Algebra');
  if(/intro(?:duction|ductory)?(?: to)? sociology|introductory sociology/.test(title))
   extra.push('Sociology 101','Intro to Sociology','Introduction to Sociology','Introductory Sociology');
  if(/\bu\.?s\.? history|united states history|history of the united states/.test(title))
   extra.push('US History','U.S. History','United States History','American History');
  return extra;
 }

 function courseSearchText(course){
  return [course.provider,course.code,course.title,...list(course.aliases),...everydayAliases(course)].join(' ');
 }

 function tokenMatches(hayTokens,queryToken){
  const options=SEARCH_SYNONYMS[queryToken]||[queryToken];
  return options.some(opt=>hayTokens.includes(opt));
 }

 function filterCourses(courses,query,provider){
  const needle=normalized(query),providerId=provider?providerKey(provider):'';
  const qTokens=searchTokens(query);
  return list(courses).filter(course=>{
   if(providerId&&providerKey(course.provider)!==providerId)return false;
   if(!needle)return true;
   const text=courseSearchText(course);
   if(normalized(text).includes(needle))return true;
   const hay=searchTokens(text);
   return qTokens.length>0&&qTokens.every(token=>tokenMatches(hay,token));
  });
 }

 return Object.freeze({courseId,optionKeys,providerKey,normalized,expandIndex,validIndex,matchPlan,rankPlans,schoolLeaders,filterCourses,remainingFromProgress,progressIds,everydayAliases,searchTokens});
}));
