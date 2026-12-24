/** Build the public credit-matcher index and page from published plans only. */
import {isExcludedSchool} from './build-school-transfer-maps.mjs';
import {subjectsFor,subjectAreas,subjectLabel} from './subject-areas.mjs';
import {WGU_TRANSFER_CAVEAT} from './transfer-credit-benchmark.mjs';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const Matcher=require('../dist/credit-matcher-engine.js');

export const MATCHER_PATH='/credit-matcher/';
export const MATCHER_DATA_PATH='/data/credit-matcher.json';
export {WGU_TRANSFER_CAVEAT};

const list=value=>Array.isArray(value)?value:[];
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const finite=value=>typeof value==='number'&&Number.isFinite(value);

function compactProgress(plan){
 const model=plan.progress;
 if(!model)return null;
 return{
  v:1,slug:model.slug,planId:model.planId,school:model.school,unit:model.unit,total:model.total,
  cutoff:model.cutoff||null,
  courses:list(model.courses).map(course=>({
   ids:course.ids,credits:course.credits,sourceCredits:course.sourceCredits,creditSystem:course.creditSystem,
   provider:course.provider,code:course.code,title:course.title,outside:course.outside
  })),
  estimate:model.estimate||{available:false}
 };
}

function collectCourse(catalog,option){
 const keys=Matcher.optionKeys(option);
 const id=Matcher.courseId(option.provider,option.code,option.title)||keys[0];
 if(!id)return null;
 const current=catalog.get(id)||{
  id,provider:option.provider,code:String(option.code||''),title:String(option.title||option.code||'Course'),
  aliases:[],keys:[]
 };
 for(const alias of list(option.codeAliases))if(alias&&!current.aliases.includes(alias)&&alias!==current.code)current.aliases.push(alias);
 for(const key of keys)if(!current.keys.includes(key))current.keys.push(key);
 if(!current.title&&option.title)current.title=option.title;
 catalog.set(id,current);
 return id;
}

export function buildCreditMatcherIndex(publicPlans,{librarySubjects=null}={}){
 const catalog=new Map();
 const plans=[];
 for(const plan of list(publicPlans)){
  if(isExcludedSchool(plan.school))continue;
  const requirements=[];
  for(const requirement of list(plan.model?.requirements)){
   const options=[];
   for(const option of list(requirement.options)){
    if(!option?.provider||option.provider==='University')continue;
    if(option.evidence!=='published'&&option.evidence!=='conditional')continue;
    const courseId=collectCourse(catalog,option);
    if(!courseId)continue;
    options.push({
     courseId,provider:option.provider,code:String(option.code||''),title:String(option.title||''),
     evidence:option.evidence==='published'?'published':'conditional'
    });
   }
   if(!options.length)continue;
   requirements.push({
    id:requirement.id,ids:[requirement.id],
    code:String(requirement.code||''),title:String(requirement.title||requirement.code||'Requirement'),
    credits:finite(requirement.credits)?requirement.credits:0,
    options
   });
  }
  const title=plan.degree||plan.shortTitle||plan.title;
  const subjects=librarySubjects?.[plan.id]||subjectsFor(title);
  plans.push({
   slug:plan.slug,path:plan.path,id:plan.id,school:plan.school,
   title:plan.title,shortTitle:plan.shortTitle||title,degree:title,
   format:plan.format,unit:plan.unit,total:plan.total,outside:plan.outside,university:plan.university,
   subjects,cutoff:plan.progress?.cutoff||null,
   transferLimit:finite(plan.model?.externalMaxCredits)?plan.model.externalMaxCredits:null,
   schoolCaveat:plan.school==='Western Governors University'?WGU_TRANSFER_CAVEAT:null,
   checkedOn:plan.checkedOn||null,
   requirements,progress:compactProgress(plan)
  });
 }
  plans.sort((a,b)=>a.school.localeCompare(b.school)||a.shortTitle.localeCompare(b.shortTitle));
 const courses=[...catalog.values()].map(course=>({
  ...course,
  aliases:[...course.aliases].sort((a,b)=>a.localeCompare(b)),
  keys:[...course.keys].sort()
 })).sort((a,b)=>a.provider.localeCompare(b.provider)||a.title.localeCompare(b.title)||a.code.localeCompare(b.code));
 const courseIndex=new Map(courses.map((course,i)=>[course.id,i]));
 const providers=[...new Set(courses.map(course=>course.provider))].sort((a,b)=>a.localeCompare(b));
 const usedSubjects=new Set(plans.flatMap(plan=>plan.subjects));
 const dates=plans.map(plan=>plan.checkedOn).filter(Boolean).sort();
 return{
  kind:'degreesteps-credit-matcher',
  version:1,
  path:MATCHER_PATH,
  dataPath:MATCHER_DATA_PATH,
  publishedPlanCount:plans.length,
  schoolCount:new Set(plans.map(plan=>plan.school)).size,
  courseCount:courses.length,
  providers,
  subjects:subjectAreas.filter(subject=>usedSubjects.has(subject.id)).map(subject=>({id:subject.id,label:subject.label})),
  checkedOn:dates.at(-1)||null,
  excludedSchools:['Lone Star College','University of New Hampshire College of Professional Studies'],
  wguCaveat:WGU_TRANSFER_CAVEAT,
  wguPlanCount:plans.filter(plan=>plan.school==='Western Governors University').length,
  courses:courses.map(course=>[course.id,course.provider,course.code,course.title]),
  plans:plans.map(plan=>({
   s:plan.slug,p:plan.path,id:plan.id,school:plan.school,shortTitle:plan.shortTitle,
   format:plan.format,unit:plan.unit,total:plan.total,subjects:plan.subjects,
   cutoff:plan.cutoff,transferLimit:plan.transferLimit,schoolCaveat:plan.schoolCaveat,
   r:plan.requirements.map(requirement=>[
    requirement.id,requirement.credits,requirement.title,requirement.code,
    requirement.options.map(option=>[courseIndex.get(option.courseId),option.evidence==='published'?1:0])
   ]),
   g:plan.progress?{
    c:plan.progress.cutoff,
    e:plan.progress.estimate,
    k:plan.progress.courses.map(course=>[course.ids,course.credits,course.outside?1:0,course.provider,course.code,course.title,course.sourceCredits,course.creditSystem])
   }:null
  }))
 };
}

export function matcherFaqs(index){
 return[
  ['What does this matcher compare?','It compares the alternative credits you already have with verified course options on DegreeSteps’ '+index.publishedPlanCount+' published degree plans at '+index.schoolCount+' schools.'],
  ['Does a match mean the school will accept my credit?','No. A match means the published plan lists that course as an option for a requirement. The receiving school evaluates your official records and decides each award.'],
  ['Which courses can I check?','The list includes outside courses and exams that appear as published or conditional options on those plans, including Sophia, Study.com, CLEP, StraighterLine, and other supported providers.'],
  ['How are remaining cost and time estimated?','After your matched requirements are counted, remaining cost and time use the same published plan estimate rules as the degree-plan progress tracker.']
 ];
}

export function renderCreditMatcher(index){
 const faqs=matcherFaqs(index);
 const featured=['Sophia','Study.com','CLEP','StraighterLine'];
 const extra=index.providers.filter(name=>!featured.includes(name));
 const providerTabs=['All',...featured.filter(name=>index.providers.includes(name)),...extra];
 const body='<article class="matcher-page" data-credit-matcher>'
  +'<section class="site-container page-intro">'
  +'<p class="page-context">Match my credits</p>'
  +'<h1>See which college classes, exams, or online courses you already have count toward a degree</h1>'
  +'<p class="page-lede">Search everyday names such as English 101 or Psych 101, check the classes you already finished, and see which published degree plans list those credits. You do not need to know provider names to start.</p>'
  +'<p class="intro-note">'+index.publishedPlanCount+' published plans at '+index.schoolCount+' schools. Your university makes the final transfer call.</p>'
  +'<aside class="matcher-escape" aria-labelledby="matcher-escape-title"><h2 id="matcher-escape-title">No credits yet?</h2><p>Find your degree plan in 60 seconds and start from the classes still ahead of you.</p><p><a class="site-button" href="/degree-plans/">Find your degree plan in 60 seconds</a></p></aside>'
  +'</section>'
  +'<div class="matcher-jump" data-matcher-jump hidden><div class="site-container matcher-jump-inner"><p data-matcher-jump-label>0 courses selected</p><a class="site-button" href="#matcher-results" data-matcher-jump-link>See matching plans</a></div></div>'
  +'<section class="site-container matcher-picker" aria-labelledby="matcher-courses-title">'
  +'<h2 id="matcher-courses-title">Pick the credits you already have</h2>'
  +'<div class="matcher-toolbar">'
  +'<label class="matcher-search"><span>Search courses</span><input type="search" data-matcher-search placeholder="Try English 101, Psych 101, or College Algebra" autocomplete="off"></label>'
  +'<label class="matcher-subject"><span>Degree area</span><select data-matcher-subject><option value="">All degree areas</option>'
  +index.subjects.map(subject=>'<option value="'+esc(subject.id)+'">'+esc(subject.label)+'</option>').join('')
  +'</select></label>'
  +'</div>'
  +'<div class="matcher-providers" role="group" aria-label="Credit providers">'
  +providerTabs.map((name,i)=>'<button type="button" class="matcher-provider" data-matcher-provider="'+(name==='All'?'':esc(name))+'" aria-pressed="'+(i===0?'true':'false')+'">'+esc(name)+'</button>').join('')
  +'</div>'
  +'<div class="matcher-meter" data-matcher-meter><p class="matcher-selected" data-matcher-selected role="status" aria-live="polite">No courses selected yet.</p><div class="matcher-meter-track" aria-hidden="true"><span data-matcher-meter-fill style="width:0%"></span></div><p class="matcher-meter-label" data-matcher-meter-label>0 courses selected</p></div>'
  +'<div class="matcher-course-list" data-matcher-courses tabindex="0" aria-label="Alternative credits"></div>'
  +'<p class="matcher-course-empty" data-matcher-course-empty hidden>No listed courses match that search.</p>'
  +'</section>'
  +'<section class="site-container matcher-results" id="matcher-results" aria-labelledby="matcher-results-title">'
  +'<h2 id="matcher-results-title">Matching schools and degree plans</h2>'
  +'<p class="matcher-result-count" data-matcher-count role="status" aria-live="polite">Select a course to rank published plans.</p>'
  +'<div data-matcher-schools></div>'
  +'<div data-matcher-plans></div>'
  +'<p class="matcher-more-wrap"><button type="button" class="site-button secondary" data-matcher-more hidden>Show more plans</button></p>'
  +'</section>'
  +'<section class="site-container matcher-notes">'
  +'<details><summary>How matching works</summary>'
  +'<p>Each published plan lists the outside courses that can fill its requirements. A verified match uses an equivalency marked published on that plan. Conditional listings stay labeled and do not count as verified credits.</p>'
  +'<p>One selected course fills at most one requirement on a plan, and one requirement counts once. Remaining credits, cost, and time come from that plan’s published totals and estimate rules.</p>'
  +'<p>'+esc(WGU_TRANSFER_CAVEAT)+' WGU currently has '+index.wguPlanCount+' published plans in this matcher.</p>'
  +'<p>Lone Star College and the University of New Hampshire College of Professional Studies are excluded from this published-plan set.</p>'
  +'<p>Checked '+esc(index.checkedOn||'with the current published plans')+'. <a href="'+MATCHER_DATA_PATH+'">Download the matcher index</a>.</p>'
  +'</details>'
  +'<details><summary>Common questions</summary><div class="faq-list">'
  +faqs.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')
  +'</div></details>'
  +'</section>'
  +'<section class="site-container final-cta"><div><h2>Open a plan and track what is left</h2><p>Each match can open the degree plan with those requirements ready to check off in the progress tracker.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a></div></section>'
  +'<script type="application/json" id="credit-matcher-meta">'+JSON.stringify({path:MATCHER_PATH,dataPath:MATCHER_DATA_PATH,publishedPlanCount:index.publishedPlanCount}).replace(/</g,'\\u003c')+'</script>'
  +'</article>';
 return{path:MATCHER_PATH,body,faqs};
}

export function matcherDatasetSchema(index,origin){
 return{
  '@context':'https://schema.org',
  '@type':'Dataset',
  name:'DegreeSteps Credits You Already Have matcher',
  description:'Published degree-plan equivalencies used to match alternative credits a student already has.',
  url:origin+MATCHER_PATH,
  creator:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'},
  dateModified:index.checkedOn||undefined,
  license:origin+'/terms/',
  distribution:{'@type':'DataDownload',encodingFormat:'application/json',contentUrl:origin+MATCHER_DATA_PATH}
 };
}

export function subjectName(id){return subjectLabel(id);}
