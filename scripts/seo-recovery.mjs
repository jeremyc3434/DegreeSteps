/** SEO recovery helpers: bylines, credit-source coverage, and plan uniqueness. */
import {FOUNDER_NAME,FOUNDER_PATH} from './citation-assets.mjs';

export const TOP_CREDIT_SOURCE_IDS=Object.freeze([
  'sophia','study-com','modern-states','straighterline','clep','dsst',
  'wgu-single-courses','portage','westcott','asu-ulc'
]);

export const SOURCE_PLAN_PROVIDERS=Object.freeze({
  sophia:['Sophia'],
  'study-com':['Study.com'],
  straighterline:['StraighterLine'],
  saylor:['Saylor'],
  clep:['CLEP'],
  dsst:['DSST'],
  'christian-leaders':['Christian Leaders Institute'],
  'upi-study':['UPI Study'],
  'asu-ulc':['ASU Universal Learner','ASU Universal Learner Courses'],
  'modern-states':[],
  'wgu-single-courses':[],
  portage:[],
  westcott:[]
});

const list=value=>Array.isArray(value)?value:[];
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

export function needsVerificationByline(path){
  return path==='/blog/'||path==='/guides/'||path==='/schools/'||path==='/credit-sources/'||path==='/degree-plans/'
    ||path.startsWith('/blog/')||path.startsWith('/guides/')||path.startsWith('/schools/')
    ||path.startsWith('/credit-sources/')||path.startsWith('/degree-plans/');
}

export function verificationByline(date){
  const checked=/^\d{4}-\d{2}-\d{2}$/.test(date||'')?date:null;
  return '<p class="intro-note verification-byline">Reviewed by <a href="'+FOUNDER_PATH+'">'+esc(FOUNDER_NAME)+'</a>'
    +(checked?' · Verified against official catalog <time datetime="'+esc(checked)+'">'+esc(checked)+'</time>':' · Verified against official catalogs')
    +' · <a href="/how-it-works/">How we verify</a></p>';
}

export function reviewerSchema(origin){
  return {'@type':'Person','@id':origin+FOUNDER_PATH+'#person',name:FOUNDER_NAME,url:origin+FOUNDER_PATH};
}

export function collectPlanEntries(plan){
  const entries=[];
  const walk=section=>{
    for(const entry of list(section?.entries))entries.push(entry);
    for(const child of list(section?.children))walk(child);
  };
  for(const section of list(plan?.view?.sections))walk(section);
  return entries;
}

export function publishedSourceCoverage(publicPlans){
  const coverage=new Map();
  for(const plan of list(publicPlans)){
    for(const entry of collectPlanEntries(plan)){
      const provider=String(entry.provider||'').trim();
      if(!provider||provider==='University')continue;
      if(!coverage.has(provider))coverage.set(provider,{plans:new Set(),schools:new Map(),courses:new Map()});
      const bucket=coverage.get(provider);
      bucket.plans.add(plan.path);
      if(!bucket.schools.has(plan.school))bucket.schools.set(plan.school,{name:plan.school,path:plan.schoolPath||null,plans:[]});
      const school=bucket.schools.get(plan.school);
      if(!school.plans.some(item=>item.path===plan.path))school.plans.push({title:plan.shortTitle||plan.degree||plan.title,path:plan.path});
      const key=[entry.code,entry.title].filter(Boolean).join(' · ')||entry.title||entry.code;
      if(!key)continue;
      const course=bucket.courses.get(key)||{code:entry.code||'',title:entry.title||key,count:0,plans:[]};
      course.count++;
      if(course.plans.length<8&&!course.plans.includes(plan.path))course.plans.push(plan.path);
      bucket.courses.set(key,course);
    }
  }
  return coverage;
}

export function sourceCoverageFor(source,coverage){
  const names=SOURCE_PLAN_PROVIDERS[source.id]||[source.name];
  const merged={plans:new Set(),schools:new Map(),courses:new Map()};
  for(const name of names){
    const bucket=coverage.get(name);
    if(!bucket)continue;
    for(const path of bucket.plans)merged.plans.add(path);
    for(const [school,info] of bucket.schools){
      if(!merged.schools.has(school))merged.schools.set(school,{...info,plans:[...info.plans]});
      else{
        const current=merged.schools.get(school);
        for(const plan of info.plans)if(!current.plans.some(item=>item.path===plan.path))current.plans.push(plan);
      }
    }
    for(const [key,course] of bucket.courses){
      const current=merged.courses.get(key)||{...course,count:0,plans:[]};
      current.count+=course.count;
      for(const path of course.plans)if(!current.plans.includes(path))current.plans.push(path);
      merged.courses.set(key,current);
    }
  }
  return {
    mappedCourses:merged.courses.size,
    planCount:merged.plans.size,
    schools:[...merged.schools.values()].sort((a,b)=>a.name.localeCompare(b.name)),
    topCourses:[...merged.courses.values()].sort((a,b)=>b.count-a.count||a.title.localeCompare(b.title)).slice(0,10)
  };
}

export function sourceHasPublishedMappings(source,coverage){
  return sourceCoverageFor(source,coverage).mappedCourses>0;
}

export function shouldIndexCreditSource(source,coverage){
  return TOP_CREDIT_SOURCE_IDS.includes(source.id)||sourceHasPublishedMappings(source,coverage);
}

export function schoolPathFor(plan,schoolLandings,existingPaths=null){
  if(plan?.schoolPath&&(!existingPaths||existingPaths.has(plan.schoolPath)))return plan.schoolPath;
  const landing=[...(schoolLandings?.values?.()||[])].find(item=>item.school===plan.school||item.planSchool===plan.school);
  const slug=landing?.slug||String(plan.school||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const path=slug?'/schools/'+slug+'/':'/schools/';
  if(existingPaths&&!existingPaths.has(path))return '/degree-plans/?school='+encodeURIComponent(plan.school||'');
  return path;
}

export function uniquePlanSummary(plan,startTitle=''){
  const entries=collectPlanEntries(plan);
  const university=entries.filter(entry=>!entry.provider||entry.provider==='University');
  const leftover=university
    .map(entry=>entry.title||entry.requirements?.[0]?.title)
    .filter(Boolean);
  const uniqueLeft=leftover.filter(title=>/capstone|practicum|internship|clinical|student teaching|dissertation|simulation|task/i.test(title));
  const named=(uniqueLeft.length?uniqueLeft:leftover).slice(0,2);
  const certMatch=String(plan.title||plan.degree||plan.shortTitle||'').match(/\(([^)]*(?:Microsoft|AWS|Cisco|CompTIA|Google|Azure|certif)[^)]*)\)/i);
  const unit=plan.unit||'credits';
  const school=plan.school||'the university';
  const degree=plan.degree||plan.shortTitle||plan.title;
  const start=startTitle||named[0]||'the first remaining course';
  const first='Start '+degree+' with '+start+'.';
  const second=plan.outside+' of '+plan.total+' '+unit+' in this '+degree+' plan are outside courses, and '+plan.university+' '+unit+' stay at '+school+'.';
  const third=certMatch
    ? degree+' keeps the '+certMatch[1]+' track in the university work.'
    : named.length
      ? degree+' still requires '+named.join(' and ')+' at '+school+'.'
      : school+' still decides which of these '+degree+' credits apply.';
  return first+' '+second+' '+third;
}
