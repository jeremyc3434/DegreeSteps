'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Catalog=require('./dist/program-catalog.js'),Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js'),View=require('./dist/course-plan-view.js'),Pace=require('./dist/pace-engine.js');
const catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
const model=require('./dist/data/curricula/wgu.json').models.find(item=>item.id==='curriculum-wgu-catalog-ecceaa488637ac83'),route=catalog.pathways.find(item=>item.modelId===model.id);
function draft(state){let next=state||Journey.selectRoute(Journey.initialize(null,null,catalog),route,catalog);next.profile.hasPrior='none';next.journey={...next.journey,answers:{...next.journey?.answers,prior:'none'}};return Journey.buildDraft(next,catalog,[model]);}

test('pace courses are the unfinished plan rows in the degree’s own units, matching the progress ledger',()=>{
 const d=draft(),courses=View.paceCourses(d),progress=View.progress(d);
 assert(courses.length>0);
 assert(courses.every(course=>course.unit==='competency-unit'&&course.credits>0&&course.status==='planned'));
 const total=courses.reduce((sum,course)=>sum+course.credits,0);
 assert.ok(Math.abs(total-(progress.remainingCredits+progress.inProgressCredits))<0.001,'remaining + in progress = '+total);
 assert.equal(new Set(courses.map(course=>course.id)).size,courses.length);
});

test('a Taking now course becomes in-progress and a finished course leaves the list',()=>{
 const first=draft(),row=first.plan.rows.find(item=>item.option.provider==='University'),req=model.requirements.find(item=>item.id===row.requirementId);
 let state=Sheet.recordProgress(first.state,model,req,row.option,'in-progress'),d=draft(state);
 const taking=View.paceCourses(d).filter(course=>course.status==='in-progress');
 assert.deepEqual(taking.map(course=>course.id),[row.requirementId]);
 const result=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:15,format:'self-paced',termStart:'2026-11-01',termWeeks:26},courses:View.paceCourses(d)});
 assert.equal(result.courses.find(course=>course.id===row.requirementId).weeklyHours,15);
 assert.equal(result.term.unit,'competency-unit');
 state=Sheet.recordProgress(d.state,model,req,row.option,'completed');d=draft(state);
 assert(!View.paceCourses(d).some(course=>course.id===row.requirementId));
});

test('saved pace settings survive plan initialization',()=>{
 const state=Journey.selectRoute(Journey.initialize(null,null,catalog),route,catalog);
 const saved={...state,pace:{hoursPerWeek:12,termStart:null,termWeeks:null,goalDate:'2028-05-01',format:'self-paced',updatedAt:1}};
 assert.deepEqual(Journey.initialize(JSON.parse(JSON.stringify(saved)),null,catalog).pace,saved.pace);
 assert.deepEqual(Sheet.initialize(JSON.parse(JSON.stringify(saved)),null,catalog).pace,saved.pace);
});
