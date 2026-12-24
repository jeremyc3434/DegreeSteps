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
 assert.match(umpi.progress.cutoff,/UMPI session cutoff/);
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

test('UMPI leadership Step 1 matches the workspace documented first course',async()=>{
 const {firstPlanCourse}=await import('./plan-progress-model.mjs');
 const plan=plans.find(item=>item.slug==='umpi-ba-business-leadership');
 const start=firstPlanCourse(plan);
 assert.equal(start.title,'English Composition I');
 const html=renderPublicPlan(plan,plans);
 assert.match(html,/data-plan-start-course="English Composition I"/);
 assert.match(html,/Step 1: Do this today/);
 assert.match(html,/Start English Composition I/);
 assert.doesNotMatch(html,/Start Financial Accounting/);
 assert.match(html,/Catalog &amp; verification details/);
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
