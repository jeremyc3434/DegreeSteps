import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {loadPublicPlans,renderPublicPlan} from './public-plan-pages.mjs';
import {buildPlanProgressModel} from './plan-progress-model.mjs';

const require=createRequire(import.meta.url);
const Progress=require('../dist/plan-progress.js');
const Estimate=require('../dist/plan-estimate-engine.js');
const rates=JSON.parse(await readFile(new URL('../dist/data/plan-estimate-rates.json',import.meta.url),'utf8'));
const plans=await loadPublicPlans();

function markPlan(plan,ids){
 const done=new Set(ids);
 return{...plan.plan,rows:plan.plan.rows.map(row=>done.has(row.requirementId)?{...row,status:'reported'}:row)};
}

test('progress models cover every published course once and keep WGU/UMPI cutoff cues',()=>{
 for(const plan of plans){
  const model=plan.progress||buildPlanProgressModel(plan,rates);
  const ids=model.courses.flatMap(course=>course.ids);
  assert.equal(ids.length,plan.model.requirements.length,plan.slug);
  assert.equal(new Set(ids).size,ids.length,plan.slug);
  assert.equal(model.courses.reduce((sum,course)=>sum+course.credits,0),plan.total,plan.slug);
 }
 const wgu=plans.find(plan=>plan.slug==='wgu-business-management');
 assert.match(wgu.progress.cutoff,/before WGU evaluates transfer credit for term 1/);
 const umpi=plans.find(plan=>plan.school==='University of Maine at Presque Isle'&&plan.progress.courses.some(course=>course.outside));
 assert(umpi,'published UMPI plan with outside courses');
 assert.match(umpi.progress.cutoff,/UMPI must receive alternative credit by the first session/);
});

test('checking a course lowers remaining credits, cost and time using the same estimate rules',()=>{
 const plan=plans.find(item=>item.slug==='wgu-business-management');
 const model=plan.progress;
 const start=Progress.remainingSummary(model,[]);
 assert.equal(start.completedCredits,0);
 assert.equal(start.remainingCredits,plan.total);
 assert.deepEqual(start.cost.knownRange,plan.estimate.costs.knownRange);
 assert.deepEqual(start.time.outsideMonths,plan.estimate.timing.outsideMonths);
 assert.deepEqual(start.time.universityTerms,plan.estimate.timing.universityTerms);
 const outside=model.courses.find(course=>course.outside);
 const next=Progress.remainingSummary(model,outside.ids);
 assert.equal(next.completedCredits,outside.credits);
 assert.equal(next.remainingCredits,plan.total-outside.credits);
 assert(next.cost.knownRange.max<=start.cost.knownRange.max);
 assert(next.time.outsideMonths.max<=start.time.outsideMonths.max);
 const engine=Estimate.calculate({program:plan.model,plan:markPlan(plan,outside.ids),rates});
 assert.equal(engine.available,true);
 assert.deepEqual(next.cost.knownRange,engine.costs.knownRange);
 assert.deepEqual(next.time.outsideMonths,engine.timing.outsideMonths);
 assert.deepEqual(next.time.universityTerms,engine.timing.universityTerms);
 assert.match(next.next.label,/^Start /);
});

test('UMPI shows the deadline before the first outside course and retains the workspace selection',async()=>{
 const {firstPlanCourse}=await import('./plan-progress-model.mjs');
 const plan=plans.find(item=>item.slug==='umpi-ba-business-leadership');
 const start=firstPlanCourse(plan);
 assert.equal(start.title,'English Composition I');
 const html=renderPublicPlan(plan,plans);
 assert.match(html,/data-plan-start-course="English Composition I"/);
 assert.match(html,/Step 1: Do this today/);
 assert.match(html,/Review English Composition I/);
 assert.doesNotMatch(html,/Start English Composition I/);
 assert.doesNotMatch(html,/Start Financial Accounting/);
 assert.match(html,/Catalog &amp; verification details/);
});

test('UMPI receipt guidance survives course completion without requiring transcripts on MAOL',()=>{
 const calendar='/schools/university-of-maine-at-presque-isle/#sl-deadlines';
 const undergrad=plans.filter(p=>p.slug.startsWith('umpi-ba-'));
 assert.equal(undergrad.length,6);
 for(const plan of undergrad){
  const model=plan.progress,html=renderPublicPlan(plan,plans);
  const outside=model.courses.filter(c=>c.outside);
  const ids=outside.flatMap(c=>c.ids);
  const before=JSON.stringify(model);
  assert.equal(model.calendarHref,calendar);
  assert.match(html,/plan-step-one-title">Check your deadline before paying/);
  assert(html.includes('href="'+calendar+'">Find your first session'));
  assert(html.includes('href="'+calendar+'">Check YourPace session dates'));
  const first=Progress.remainingSummary(model,[]);
  assert.match(first.next.label,/^Review /);
  assert.match(first.cutoff,/unless the program publishes an exception/);
  const next=Progress.remainingSummary(model,ids);
  assert.equal(next.next.id,'transcripts');
  assert.equal(next.next.href,calendar);
  assert.equal(next.cutoff,model.cutoff);
  assert.match(next.next.detail,/Confirm receipt/);
  assert.equal(next.next.detail.includes('4–6 weeks'),outside.some(c=>c.provider==='CLEP'));
  assert.equal(next.completedCredits,plan.outside);
  const done=Progress.remainingSummary(model,model.courses.flatMap(c=>c.ids));
  assert.equal(done.cutoff,null);
  assert.equal(done.next.id,'done');
  assert.deepEqual(Progress.remainingSummary(model,[]),first);
  assert.equal(JSON.stringify(model),before);
  const unbound=buildPlanProgressModel({...plan,model:{...plan.model,policySourceIds:[]}});
  assert.equal(unbound.calendarHref,undefined);
  assert.equal(unbound.cutoff,null);
 }
 const graduate=plans.find(p=>p.slug==='umpi-maol-yourpace').progress;
 assert.equal(graduate.cutoff,null);
 assert.equal(Progress.remainingSummary(graduate,[]).next.id,'university');
 assert.equal(Progress.remainingSummary({...graduate,cutoff:'Old reminder'},[]).next.id,'university');
 const wgu=plans.find(p=>p.slug==='wgu-business-management').progress;
 assert.equal(wgu.calendarHref,undefined);
 assert.match(Progress.remainingSummary(wgu,wgu.courses.filter(c=>c.outside).flatMap(c=>c.ids)).next.label,/Send transcripts and start WGU/);
});

test('public plan pages render the tracker, checkboxes and compact saved-progress details',()=>{
 const plan=plans.find(item=>item.slug==='wgu-business-management');
 const html=renderPublicPlan(plan,plans);
 assert.match(html,/data-plan-progress/);
 assert.match(html,/Track this degree/);
 assert.match(html,/Check off classes you already have to see what's left/);
 assert.match(html,/href="#email-this-plan"/);
 assert.match(html,/data-progress-course="/);
 assert.match(html,/id="plan-progress-data"/);
 assert.match(html,/before WGU evaluates transfer credit for term 1/);
 assert.match(html,/<details class="public-plan-about"><summary>How progress is saved<\/summary>/);
 assert.match(html,/data-progress-handoff/);
 assert.match(html,/Apply matched courses/);
 assert.equal((html.match(/data-progress-course="/g)||[]).length,plan.model.requirements.length);
});

test('device progress storage is keyed by plan slug and ignores another plan',()=>{
 const store=new Map();
 const memory={getItem:key=>store.has(key)?store.get(key):null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
 const state={v:1,slug:'wgu-business-management',completed:['bsmgt-health-fitness-and-wellness'],cleared:[],updatedAt:1};
 assert.equal(Progress.writeState(memory,state),true);
 assert.deepEqual(Progress.readState(memory,'wgu-business-management').completed,['bsmgt-health-fitness-and-wellness']);
 assert.deepEqual(Progress.readState(memory,'wgu-psychology').completed,[]);
 assert.equal(Progress.storageKey('wgu-business-management'),'degreesteps-plan-progress-v1:wgu-business-management');
});
