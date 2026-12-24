import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {loadPublicPlans} from './public-plan-pages.mjs';
import {buildCreditMatcherIndex,renderCreditMatcher,MATCHER_PATH,MATCHER_DATA_PATH,WGU_TRANSFER_CAVEAT} from './credit-matcher.mjs';

const require=createRequire(import.meta.url);
const Matcher=require('../dist/credit-matcher-engine.js');
const Progress=require('../dist/plan-progress.js');
const plans=await loadPublicPlans();
const packed=buildCreditMatcherIndex(plans);
const index=Matcher.expandIndex(packed);

test('the matcher index covers every published plan and excludes Lone Star and UNH CPS',()=>{
 assert.equal(MATCHER_PATH,'/credit-matcher/');
 assert.equal(MATCHER_DATA_PATH,'/data/credit-matcher.json');
  assert.equal(packed.publishedPlanCount,plans.length);
 assert.equal(index.publishedPlanCount,174);
 assert.equal(index.plans.length,174);
 assert.ok(JSON.stringify(packed).length<1500000,'compact matcher index stays lightweight');
 assert.ok(index.plans.every(plan=>!/lone star|unh cps|college of professional studies/i.test(plan.school)));
 assert.equal(index.wguPlanCount,plans.filter(plan=>plan.school==='Western Governors University').length);
 assert.match(index.wguCaveat,new RegExp(WGU_TRANSFER_CAVEAT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 assert.ok(index.courses.length>0);
 assert.ok(index.providers.includes('Sophia'));
 assert.ok(index.providers.includes('Study.com'));
 assert.ok(index.providers.includes('CLEP'));
 assert.ok(index.providers.includes('StraighterLine'));
});

test('matcher options come only from published plan equivalencies',()=>{
 const bySlug=new Map(plans.map(plan=>[plan.slug,plan]));
 for(const plan of index.plans){
  const source=bySlug.get(plan.slug);
  assert.ok(source,plan.slug);
  const listed=new Set();
  for(const requirement of source.model.requirements){
   for(const option of requirement.options||[]){
    if(!option.provider||option.provider==='University')continue;
    if(option.evidence!=='published'&&option.evidence!=='conditional')continue;
    listed.add(requirement.id+'|'+Matcher.courseId(option.provider,option.code,option.title)+'|'+option.evidence);
   }
  }
  for(const requirement of plan.requirements){
   for(const option of requirement.options){
    assert.ok(listed.has(requirement.id+'|'+option.courseId+'|'+option.evidence),plan.slug+' '+requirement.id+' '+option.courseId);
   }
  }
 }
});

test('selecting a listed Sophia course ranks plans by verified matched credits',()=>{
 const wgu=index.plans.find(plan=>plan.slug==='wgu-business-management');
 const published=wgu.requirements.flatMap(requirement=>requirement.options.filter(option=>option.evidence==='published'&&option.provider==='Sophia'));
 assert.ok(published.length,'WGU Business Management lists published Sophia options');
 const courseId=published[0].courseId;
 const match=Matcher.matchPlan(wgu,[courseId]);
 assert.equal(match.verifiedCount,1);
 assert.ok(match.verifiedCredits>0);
 assert.equal(match.remainingCredits,wgu.total-match.matchedCredits);
 const ranked=Matcher.rankPlans(index,[courseId],{matchedOnly:true,Progress});
 assert.ok(ranked.length>=1);
 assert.ok(ranked[0].verifiedCredits>=ranked.at(-1).verifiedCredits);
 assert.ok(ranked.every(row=>row.matched.matches.every(item=>item.courseId===courseId)));
 const remaining=Progress.remainingSummary(wgu.progress,match.completedIds);
 assert.equal(remaining.completedCredits,match.matchedCredits);
 assert.ok(remaining.remainingCredits<wgu.total);
});

test('one selected course fills at most one requirement and does not invent a match',()=>{
 const plan=index.plans.find(item=>item.slug==='wgu-business-management');
 const fake=Matcher.matchPlan(plan,['sophia:not-a-real-course']);
 assert.equal(fake.matchedCredits,0);
 assert.equal(fake.matches.length,0);
 const course=plan.requirements.flatMap(requirement=>requirement.options).find(option=>option.evidence==='published');
 const match=Matcher.matchPlan(plan,[course.courseId,course.courseId]);
 assert.equal(match.matches.length,1);
 assert.equal(new Set(match.matches.map(item=>item.requirementId)).size,1);
});

test('the matcher page keeps methodology in details and links plans to the progress tracker',()=>{
 const html=renderCreditMatcher(index).body;
 assert.match(html,/See which college classes, exams, or online courses you already have count toward a degree/);
 assert.match(html,/No credits yet\?/);
 assert.match(html,/Find your degree plan in 60 seconds/);
 assert.match(html,/Your university makes the final transfer call/);
 assert.match(html,/data-matcher-jump/);
 assert.match(html,/id="matcher-results"/);
 assert.doesNotMatch(html,/Plans rank by verified matches from published equivalencies/);
 assert.doesNotMatch(html,/Your school decides each award/);
 assert.match(html,/data-matcher-search/);
 assert.match(html,/data-matcher-provider="Sophia"/);
 assert.match(html,/data-matcher-subject/);
 assert.match(html,/<details><summary>How matching works<\/summary>/);
 assert.match(html,/Lone Star College and the University of New Hampshire College of Professional Studies/);
 assert.match(html,new RegExp(WGU_TRANSFER_CAVEAT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

test('progress-tracker handoff merges matched courses without dropping existing checks',()=>{
 const store=new Map();
 const memory={getItem:key=>store.has(key)?store.get(key):null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
 const existing={v:1,slug:'wgu-business-management',completed:['already-checked'],cleared:['matched-course'],updatedAt:1};
 Progress.writeState(memory,existing);
 memory.setItem(Progress.HANDOFF_KEY,JSON.stringify({v:1,slug:'wgu-business-management',ids:['matched-course','already-checked'],savedAt:2}));
 const handoff=Progress.readHandoff(memory,'wgu-business-management');
 assert.deepEqual(handoff.ids,['matched-course','already-checked']);
 const merged=Progress.mergeHandoff(Progress.readState(memory,'wgu-business-management'),handoff.ids);
 assert.deepEqual(merged.completed.sort(),['already-checked','matched-course']);
 assert.equal(merged.cleared.includes('matched-course'),false);
 assert.equal(Progress.readHandoff(memory,'wgu-psychology'),null);
});

test('everyday course searches such as English 101 return matching listed courses',()=>{
 const queries=['English 101','Psych 101','College Algebra','Intro to Sociology','US History'];
 for(const query of queries){
  const hits=Matcher.filterCourses(index.courses,query,'');
  assert.ok(hits.length>0,query+' should return matching courses');
 }
 const english=Matcher.filterCourses(index.courses,'English 101','');
 assert.ok(english.some(course=>/english composition i\b|college composition/i.test(course.title)),'English 101 finds composition courses');
 assert.equal(Matcher.filterCourses(index.courses,'English 101','').some(course=>/composition ii/i.test(course.title)),false,'English 101 does not treat Composition II as the first writing course');
 assert.ok(Matcher.filterCourses(index.courses,'English','').length>0,'plain English search still works');
});

test('the built matcher page and index are published together',async()=>{
 try{
  const [html,data,sitemap,llms]=await Promise.all([
   readFile(new URL('../dist/credit-matcher/index.html',import.meta.url),'utf8'),
   readFile(new URL('../dist/data/credit-matcher.json',import.meta.url),'utf8').then(JSON.parse),
   readFile(new URL('../dist/sitemap.xml',import.meta.url),'utf8'),
   readFile(new URL('../dist/llms.txt',import.meta.url),'utf8')
  ]);
  assert.equal(data.publishedPlanCount,174);
  assert.ok(JSON.stringify(data).length<1500000);
  assert.match(html,/Match credits you already have/);
  assert.match(html,/rel="canonical" href="https:\/\/degreesteps.com\/credit-matcher\/"/);
  assert.match(sitemap,/https:\/\/degreesteps.com\/credit-matcher\//);
  assert.match(llms,/https:\/\/degreesteps.com\/credit-matcher\//);
 }catch(error){
  if(error.code==='ENOENT')return;
  throw error;
 }
});
