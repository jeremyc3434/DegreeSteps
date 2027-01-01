const test=require('node:test'),assert=require('node:assert/strict');
const Home=require('./dist/plan-home.js'),Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js');
const catalog=require('./dist/data/pathways.json'),models=['tesu','liberty'].map(n=>require('./dist/data/'+n+'.json'));
function setup(){let s=Sheet.selectPathway(Sheet.initialize(null,null,catalog),catalog.pathways.find(p=>p.modelId==='tesu-general-management'));s=Journey.initialize(s,null,catalog);s.profile.hasPrior='none';return s;}
const win=s=>Home.nextWin(s,Journey.buildDraft(s,catalog,models));
test('new zero-credit plan points at a named transfer course instead of generic review',()=>{const w=win(setup());assert.equal(w.id,'first-course');assert.match(w.href,/plan\.html\?course=/);assert.match(w.detail,/Sophia|CLEP|Study/);});
test('service education changes the immediate action',()=>{const s=setup();s.profile.militaryStatus='veteran';s.profile.militaryRecords='ccaf';const w=win(s);assert.equal(w.id,'service-records');assert.match(w.title,/CCAF/);assert.match(w.href,/#service-records/);});
test('finished course with missing facts gets a correction action and no assumed credit award',()=>{let s=setup();s=Sheet.updateLearning(s,{id:'old-course',provider:'Past college',title:'English',code:'ENG101',credits:null,creditSystem:null,status:'earned'});const d=Journey.buildDraft(s,catalog,models);const w=Home.nextWin(s,d);assert.equal(w.id,'credit-details');assert.match(w.href,/record=old-course/);assert.equal(d.plan.totals.reported,0);});
test('unmatched finished college coursework gets a targeted evaluation task',()=>{let s=setup();s=Sheet.updateLearning(s,{id:'old-course',provider:'Past college',title:'English',code:'ENG101',credits:3,creditSystem:'semester',status:'earned'});const w=win(s);assert.equal(w.id,'evaluation');assert.match(w.detail,/Unreviewed does not mean rejected/);});
test('unsupported exact degree keeps the goal and asks DegreeSteps to research its link',()=>{const s=setup();s.profile.school='Example University';s.profile.degree='Psychology BS';s.profile.pathwayId='custom-target';s.selectedPathwayId='custom-target';const w=win(s);assert.equal(w.id,'requirements');assert.equal(w.href,'request-plan.html');assert.doesNotMatch(w.title,/Get the requirements/);});
test('an incompatible mapped target asks for a goal review rather than missing requirements',()=>{const s=setup();s.profile.goal='teacher';s.journey.answers={purpose:'licensed-career',career:'teacher',prior:'none'};const w=win(s);assert.equal(w.id,'goal-fit');assert.match(w.href,/view=edit/);});
test('a course in progress for another goal does not displace the next applicable course',()=>{const s=setup();s.learning=[{id:'unrelated',provider:'Another college',code:'ART999',title:'Unrelated studio course',credits:3,creditSystem:'semester',status:'in-progress',evaluations:[]}];const before=JSON.stringify(s),w=win(s);assert.equal(w.id,'first-course');assert.doesNotMatch(w.detail,/Unrelated/);assert.equal(JSON.stringify(s),before);});
test('an applicable in-progress course links directly to its original record',()=>{const s=setup();s.learning=[{id:'taking-writing',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,creditSystem:'semester',status:'in-progress',evaluations:[]}];const w=win(s);assert.equal(w.id,'taking');assert.match(w.href,/record=taking-writing/);assert.match(w.title,/English Composition/);});
test('known competency units need destination evaluation rather than a request for missing units',()=>{const s=setup();s.learning=[{id:'completed-cu',provider:'University',institution:'WGU',sourceProgramId:'prior-wgu-degree',code:'D123',title:'Completed competency',credits:3,creditSystem:'competency-unit',status:'earned',evaluations:[]}];const d=Journey.buildDraft(s,catalog,models),w=Home.nextWin(s,d);assert.equal(w.id,'evaluation');assert.equal(d.plan.totals.reported,0);assert.equal(s.learning[0].creditSystem,'competency-unit');});
test('next steps prefer a documented course and keep missing map research with DegreeSteps',()=>{const s=setup(),draft=Journey.buildDraft(s,catalog,models);draft.plan.rows=[{requirementId:'candidate',status:'planned',option:{provider:'Study.com',title:'Candidate',evidence:'conditional'}},{requirementId:'documented',status:'planned',option:{provider:'Sophia',title:'Documented course',evidence:'published'}}];const next=Home.nextWin(s,draft);assert.equal(next.href,'plan.html?course=documented');assert.equal(next.label,'View this course');assert.doesNotMatch(next.detail,/Confirm|approval/);draft.plan.rows.shift();draft.plan.rows[0].option.evidence='conditional';const pending=Home.nextWin(s,draft);assert.match(pending.detail,/DegreeSteps still needs to resolve/);assert.doesNotMatch(pending.detail,/ask your school|research this/i);});


test('an applicable taking course stays actionable while unmatched records retain their evaluation checklist',()=>{
 const Checklist=require('./dist/student-checklist.js');
 let state=setup();state.learning=[
  {id:'old-english',provider:'Past college',title:'Original college English',code:'ENG101',credits:3,creditSystem:'semester',status:'earned',evaluations:[]},
  {id:'taking-writing',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,creditSystem:'semester',status:'in-progress',evaluations:[]}
 ];
 const before=JSON.stringify(state),draft=Journey.buildDraft(state,catalog,models),next=Home.nextWin(state,draft);
 assert.equal(next.id,'taking');assert.match(next.href,/record=taking-writing/);assert.equal(draft.match.unmatched.some(record=>record.id==='old-english'),true);
 const checklist=Checklist.build(state,draft);assert(checklist.tasks.some(task=>task.id==='request-school-feedback'&&task.status==='todo'));assert(checklist.tasks.some(task=>task.id==='review-school-feedback'&&task.status==='todo'));
 assert.equal(JSON.stringify(state),before,'A next-step recommendation cannot award, remove or rewrite course records');
 for(const issue of [
  {...draft,targetReviewNeeded:true},
  {...draft,plan:{...draft.plan,validation:{...draft.plan.validation,academicCountsValid:false}}},
  {...draft,plan:{...draft.plan,setupIssues:[{code:'invalid_selection'}]}}
 ])assert.notEqual(Home.nextWin(state,issue).id,'taking','An actual goal or course conflict must remain ahead of routine progress');
 const unknown={...state,learning:[{...state.learning[0],credits:null,creditSystem:null},state.learning[1]]};
 assert.equal(Home.nextWin(unknown,Journey.buildDraft(unknown,catalog,models)).id,'credit-details');
});

test('past coursework opens the batch uploader directly while starting from zero skips the upload task',()=>{
 const state=setup();state.profile.hasPrior='some';state.journey={...state.journey,completed:true,creditsDeferred:false,answers:{...state.journey.answers,prior:'some'}};
 const before=JSON.stringify(state),next=win(state);
 assert.equal(next.id,'past-courses');assert.equal(next.href,'import-courses.html?from=plan');assert.equal(next.label,'Upload my courses');assert.match(next.detail,/transcript or spreadsheet/);assert.equal(next.defer,true);assert.equal(JSON.stringify(state),before);
 state.profile.hasPrior='none';state.journey.answers.prior='none';assert.notEqual(win(state).id,'past-courses');
});

test('military next steps open the focused record task and respect Waiting or Done for this degree',()=>{
 const Checklist=require('./dist/student-checklist.js');
 for(const status of ['waiting','done']){
  const state=setup();state.profile.militaryStatus='veteran';state.profile.militaryRecords='ccaf';
  const draft=Journey.buildDraft(state,catalog,models),checklist=Checklist.build(state,draft),next=Home.nextWin(state,draft),url=new URL(next.href,'https://degreesteps.com/');
  assert.equal(url.searchParams.get('action'),'military-records');assert.equal(url.hash,'#service-records');
  const updated=Checklist.apply(state,draft,{type:'set-task',taskId:'military-records',status,planContext:checklist.planContext}),before=JSON.stringify(updated),updatedDraft=Journey.buildDraft(updated,catalog,models);
  assert.equal(Home.nextWin(updated,updatedDraft).id,'first-course','A requested or completed record task must not trap a veteran on the same next action');
  assert.equal(JSON.stringify(updated),before);assert.deepEqual(updated.learning,state.learning);assert.equal(updatedDraft.plan.totals.reported,0);
  const other=Sheet.selectPathway(updated,catalog.pathways.find(route=>route.modelId==='liberty-business-residential'));
  assert.equal(Home.nextWin(other,Journey.buildDraft(other,catalog,models)).id,'service-records','A task saved for another degree must not dismiss this degree’s record step');
 }
});

test('the browser can load the checklist after plan-home and still use its current validated task status',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),Checklist=require('./dist/student-checklist.js'),context={DegreeJourney:Journey};
 vm.runInNewContext(fs.readFileSync('./dist/plan-home.js','utf8'),context);
 const state=setup();state.profile.militaryStatus='active';
 assert.equal(context.DegreePlanHome.nextWin(state,Journey.buildDraft(state,catalog,models)).id,'service-records');
 const draft=Journey.buildDraft(state,catalog,models),checklist=Checklist.build(state,draft),updated=Checklist.apply(state,draft,{type:'set-task',taskId:'military-records',status:'waiting',planContext:checklist.planContext});
 context.DegreeChecklist=Checklist;
 assert.equal(context.DegreePlanHome.nextWin(updated,Journey.buildDraft(updated,catalog,models)).id,'first-course');
 const invalid=JSON.parse(JSON.stringify(updated));invalid.checklist={version:1,plans:'unreadable'};
 assert.equal(context.DegreePlanHome.nextWin(invalid,Journey.buildDraft(invalid,catalog,models)).id,'service-records');
});

test('an enrolled student sees a sourced pre-approval task before an outside course',()=>{
 const s=setup();
 s.profile.learnerStage='enrolled';
 s.profile.currentSchool='Thomas Edison State University';
 s.profile.planningIntent='finish-current';
 const draft=Journey.buildDraft(s,catalog,models);
 draft.plan.rows=[{requirementId:'outside-1',status:'planned',option:{provider:'Sophia',title:'English Composition I',evidence:'published',preapprovalRequired:true,conditions:['If already enrolled, submit the required Future Course Request before registering at another institution.']}}];
 const before=JSON.stringify(s),next=Home.nextWin(s,draft);
 assert.equal(next.id,'preapproval');
 assert.match(next.title,/Future Course Request/);
 assert.match(next.detail,/already enrolled at Thomas Edison State University/);
 assert.match(next.href,/action=outside-course-approval/);
 assert.equal(JSON.stringify(s),before,'A next-step recommendation cannot rewrite the student record');
});

test('pre-approval is not shown when the student is enrolled at a different school',()=>{
 const s=setup();
 s.profile.learnerStage='enrolled';
 s.profile.currentSchool='Liberty University';
 s.profile.planningIntent='compare';
 const draft=Journey.buildDraft(s,catalog,models);
 draft.plan.rows=[{requirementId:'outside-1',status:'planned',option:{provider:'Sophia',title:'English Composition I',evidence:'published',preapprovalRequired:true,conditions:['If already enrolled, submit the required Future Course Request before registering at another institution.']}}];
 const next=Home.nextWin(s,draft);
 assert.notEqual(next.id,'preapproval');
});

test('pre-approval is not invented when the school has no sourced requirement',()=>{
 const s=setup();
 s.profile.learnerStage='enrolled';
 s.profile.currentSchool='Thomas Edison State University';
 s.profile.planningIntent='finish-current';
 const next=win(s);
 assert.notEqual(next.id,'preapproval');
 assert.equal(next.id,'first-course');
});

test('a master’s plan with no graduate transfer leads with sourced admission, not undergraduate evaluation',()=>{
 const s=setup();
 s.profile.hasPrior='degree';
 s.learning=[{id:'old-english',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,creditSystem:'semester',status:'earned',evaluations:[]}];
 const draft=Journey.buildDraft(s,catalog,models);
 draft.pathway={...draft.pathway,level:'master'};
 draft.program={...draft.program,level:"Master's"};
 draft.plan.rows=(draft.plan.rows||[]).map(row=>({...row,option:row.option?{...row.option,provider:'University'}:row.option}));
 draft.match={unmatched:s.learning};
 const admission={kind:'admission',type:'prior-degree',label:'Bachelor’s degree required',detail:'Submit transcripts verifying a bachelor’s degree from a recognized, accredited institution.',prominent:true};
 const next=Home.nextWin(s,draft,{programRequirements:[admission]});
 assert.equal(next.id,'admission');
 assert.equal(next.title,'Bachelor’s degree required');
 assert.match(next.detail,/doesn’t apply the undergraduate courses/);
 assert.doesNotMatch(next.title,/past courses count/);
 assert.equal(next.href,'portal.html?view=school&action=enroll-at-school');
});

test('a sourced pre-approval rule asks whether the student is enrolled at the plan’s school before outside courses',()=>{
 const s=setup();
 const draft=Journey.buildDraft(s,catalog,models);
 draft.plan.rows=[{requirementId:'outside-1',status:'planned',option:{provider:'Sophia',title:'English Composition I',evidence:'published',preapprovalRequired:true,conditions:['If already enrolled, submit the required Future Course Request before registering at another institution.']}}];
 const before=JSON.stringify(s),ask=Home.nextWin(s,draft);
 assert.equal(ask.id,'enrollment');
 assert.match(ask.title,/^Are you currently enrolled at Thomas Edison State University\?$/);
 assert.deepEqual(ask.choices.map(c=>c[0]),['yes','no']);
 assert.equal(JSON.stringify(s),before);
 const yes=Home.answerEnrollment(s,draft,'yes');
 assert.equal(yes.profile.learnerStage,'enrolled');assert.equal(yes.profile.currentSchool,'Thomas Edison State University');
 assert.equal(Home.nextWin(yes,{...draft,state:yes}).id,'preapproval');
 const no=Home.answerEnrollment(s,draft,'no');
 assert.equal(no.profile.learnerStage,s.profile.learnerStage);assert.deepEqual(no.journey.notEnrolledAt,['thomas edison state']);
 assert.equal(Home.nextWin(no,{...draft,state:no}).id,'first-course');
 const back=Home.answerEnrollment(no,draft,'yes');assert.equal(back.journey.notEnrolledAt,undefined);assert.equal(Home.nextWin(back,{...draft,state:back}).id,'preapproval');
});

test('enrollment can be corrected yes to no to yes without changing courses or another school’s enrollment profile',()=>{
 const original=setup(),draft=Journey.buildDraft(original,catalog,models);
 draft.plan.rows=[{requirementId:'outside-1',status:'planned',option:{provider:'Sophia',title:'English Composition I',evidence:'published',preapprovalRequired:true,conditions:['Get approval before registering for an outside course while enrolled.']}}];
 original.learning=[{id:'old-1999',provider:'Former RA College',code:'ENG101',title:'English Composition',credits:4.5,creditSystem:'quarter',status:'earned',completedOn:'1999-05-14',evaluations:[]}];
 original.sheet.notes={private:'Keep this note'};
 const untouched=JSON.stringify(original),yes=Home.answerEnrollment(original,draft,'yes'),no=Home.answerEnrollment(yes,draft,'no'),again=Home.answerEnrollment(no,draft,'yes');
 assert.equal(Home.enrollmentAt(yes,draft),true);assert.equal(Home.enrollmentAt(no,draft),false);assert.equal(Home.enrollmentAt(again,draft),true);
 assert.equal(Home.nextWin(yes,{...draft,state:yes}).id,'preapproval');assert.equal(Home.nextWin(no,{...draft,state:no}).id,'first-course');assert.equal(Home.nextWin(again,{...draft,state:again}).id,'preapproval');
 for(const value of[yes,no,again]){assert.deepEqual(value.learning,original.learning);assert.deepEqual(value.sheet.notes,original.sheet.notes);assert.equal(value.selectedPathwayId,original.selectedPathwayId);}
 assert.equal(JSON.stringify(original),untouched);assert.equal(again.journey.notEnrolledAt,undefined);
 const other={...original,profile:{...original.profile,learnerStage:'enrolled',currentSchool:'University of Massachusetts Global',currentProgram:'Business MyPath — enrolled 2024',planningIntent:'finish-current'}},profile=structuredClone(other.profile);
 const notHere=Home.answerEnrollment(other,draft,'no');assert.deepEqual(notHere.profile,profile);assert.equal(Home.enrollmentAt(notHere,draft),false);
 assert.equal(Home.enrollmentAt(notHere,{program:{school:'University of Massachusetts Global'}}),true);
});

test('a school-wide pre-approval task from the plan asks the enrollment question too; a known new student is not asked',()=>{
 const s=setup();
 const draft=Journey.buildDraft(s,catalog,models);
 draft.plan.personalTasks=[{id:'liberty-future-course-request',kind:'school-preapproval',message:'Once you are a Liberty student, submit a Future Course Request before you register for any outside course in this plan.'}];
 assert.equal(Home.nextWin(s,draft).id,'enrollment');
 s.profile.learnerStage='new';
 assert.equal(Home.nextWin(s,draft).id,'first-course');
});

test('a master’s plan leads with admission even with no past courses, and never asks to evaluate undergraduate work',()=>{
 const s=setup();
 const draft=Journey.buildDraft(s,catalog,models);
 draft.pathway={...draft.pathway,level:'master'};
 draft.plan.rows=(draft.plan.rows||[]).map(row=>({...row,option:row.option?{...row.option,provider:'University'}:row.option}));
 const next=Home.nextWin(s,draft,{programRequirements:[{kind:'admission',type:'prior-degree',label:'Bachelor’s degree required',detail:'Submit transcripts verifying a bachelor’s degree.',prominent:true}]});
 assert.equal(next.id,'admission');
 assert.doesNotMatch(next.detail,/undergraduate courses/);
 assert.equal(next.href,'portal.html?view=school&action=enroll-at-school');
});

test('the live worksheet resumes the applicable course and suggests two different checklist steps',()=>{
 const Checklist=require('./dist/student-checklist.js'),state=setup();
 state.learning=[{id:'taking-writing',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,creditSystem:'semester',status:'in-progress',evaluations:[]}];
 const draft=Journey.buildDraft(state,catalog,models);
 delete draft.collectionMatch; // Worksheet supplies the planned placements through input.
 const next=Home.nextWin(state,draft),checklist=Checklist.build(state,draft),before=JSON.stringify({state,checklist});
 assert.equal(next.id,'taking');assert.equal(next.requirementId,'enc1010');
 assert.match(next.href,/record=taking-writing/);
 const html=Home.returnActionsHTML(state,checklist,next);
 assert.equal((html.match(/class="plan-return-task"/g)||[]).length,2);
 assert.match(html,/data-plan-task="review-plan"/);
 assert.match(html,/data-plan-task="request-school-feedback"/);
 assert.doesNotMatch(html,/English Composition|apply-to-graduate/);
 assert.ok(html.includes(checklist.progress.done+' of '+checklist.progress.total+' done'));
 assert.match(html,/data-open-plan-save/);
 assert.equal(JSON.stringify({state,checklist}),before);
});

test('returning shortcuts favor real due dates, exclude waiting and done tasks, and withhold notes',()=>{
 const Checklist=require('./dist/student-checklist.js');
 let state=setup();
 const add=(title,dueOn,status='todo')=>{
   const draft=Journey.buildDraft(state,catalog,models),checklist=Checklist.build(state,draft);
   state=Checklist.apply(state,draft,{type:'add-task',title,dueOn,status,notes:'Private details',planContext:checklist.planContext});
 };
 const first=Journey.buildDraft(state,catalog,models);
 assert.equal(Home.returnActionsHTML(state,Checklist.build(state,first),Home.nextWin(state,first)),'');
 add('Submit request','2027-01-12');add('Wait for my aid','2026-11-16','waiting');add('Done already','2026-11-17','done');
 add('Recheck <tuition> & fees','2026-12-17');
 const draft=Journey.buildDraft(state,catalog,models),checklist=Checklist.build(state,draft),next=Home.nextWin(state,draft);
 const html=Home.returnActionsHTML(state,checklist,next);
 assert.match(html,/Due Dec 17, 2026.*Recheck &lt;tuition&gt; &amp; fees.*Due Jan 12, 2027.*Submit request/);
 assert.doesNotMatch(html,/Wait for my aid|Done already|Private details|<tuition>/);
 assert.equal(Home.returnActionsHTML(state,{...checklist,valid:false},next),'');
 assert.equal(Home.returnActionsHTML(state,{...checklist,courseworkValid:false},next),'');
 assert.equal(Home.returnActionsHTML({...state,sheet:{isExample:true}},checklist,next),'');
 for(const id of ['enrollment','preapproval','conflicts','goal-fit','credit-details','past-courses']) assert.equal(Home.returnActionsHTML(state,checklist,{id}),'');
 const other=Sheet.selectPathway(state,catalog.pathways.find(route=>route.modelId==='liberty-business-residential'));
 const changed=Journey.buildDraft(other,catalog,models);
 assert.equal(Home.returnActionsHTML(other,Checklist.build(other,changed),Home.nextWin(other,changed)),'');
});

test('next tasks respect pending evaluations and student tasks that are still in progress',()=>{
 const Checklist=require('./dist/student-checklist.js'),state=setup();
 const draft=Journey.buildDraft(state,catalog,models),checklist=Checklist.build(state,draft);
 const updated=Checklist.apply(state,draft,{type:'set-task',taskId:'check-transfer-deadline',status:'doing',planContext:checklist.planContext});
 const current=Checklist.build(updated,Journey.buildDraft(updated,catalog,models));
 const html=Home.returnActionsHTML(updated,current,{id:'evaluation'});
 assert.match(html,/data-plan-task="check-transfer-deadline".*data-plan-task="review-plan"/);
 assert.doesNotMatch(html,/request-school-feedback|review-school-feedback/);
});

test('correcting enrollment after a reload restores the original school without reverting unrelated edits',()=>{
 const state=setup(),draft=Journey.buildDraft(state,catalog,models);
 const prior={learnerStage:'enrolled',currentSchool:'University of Massachusetts Global',currentProgram:'Business MyPath',planningIntent:'finish-current'};
 for(const original of [state,{...state,profile:{...state.profile,...prior}}]){
   const yes=Home.answerEnrollment(original,draft,'yes');
   assert.equal(yes.profile.currentSchool,draft.program.school);
   assert.equal(yes.profile.currentProgram,undefined);
   assert.equal(yes.profile.planningIntent,undefined);
   const restored=Journey.initialize(yes,null,catalog);
   restored.profile.state='AZ';
   const corrected=Home.answerEnrollment(restored,draft,'no');
   assert.deepEqual(corrected.profile,{...original.profile,state:'AZ'});
   assert.equal(corrected.journey.enrollmentEdit,undefined);
   assert.equal(Home.enrollmentAt(corrected,draft),false);
 }
 const changed=Home.answerEnrollment(state,draft,'yes');
 Object.assign(changed.profile,prior);
 assert.deepEqual(Home.answerEnrollment(changed,draft,'no').profile,changed.profile);
 assert.equal(Home.enrollmentAt(changed,{program:{school:'University of Massachusetts'}}),false,'A shared name does not establish enrollment at a different school');
});

function universityOnly(){
 const state=setup();
 state.scenarios[state.selectedPathwayId]={providers:[]};
 return state;
}
function recordAll(state,status){
 const draft=Journey.buildDraft(state,catalog,models);
 for(const row of draft.plan.rows){
   const req=draft.program.requirements.find(r=>r.id===row.requirementId);
   state=Sheet.recordProgress(state,draft.program,req,row.option,status,{confirmation:status==='confirmed'});
 }
 return state;
}

test('university requirements open the exact course and never recommend an unselected or unresolved slot',()=>{
 const state=universityOnly(),draft=Journey.buildDraft(state,catalog,models);
 draft.plan.personalTasks=[{message:'Get approval before buying outside courses.'}];
 const first=Home.nextWin(state,draft);
 assert.equal(first.id,'school');assert.equal(first.requirementId,'enc1010');
 assert.equal(first.href,'plan.html?course=enc1010');assert.match(first.title,/Writing for Success/);
 const row=draft.plan.rows[0];
 for(const option of [null,{...row.option,selectionRequired:true,title:'Unsourced placeholder'}]){
   draft.plan.rows=[{...row,option}];
   const open=Home.nextWin(state,draft);
   assert.equal(open.id,'requirement-review');assert.equal(open.href,'plan.html?course=enc1010');
   assert.doesNotMatch(open.title,/Unsourced placeholder/);
 }
 for(const rows of [[],[{...row,status:'unresolved'}],draft.program.requirements.map(r=>({status:'confirmed',requirementId:r.id,credits:r.credits}))]){
   draft.plan.rows=rows;
   const pending=Home.nextWin(state,draft);
   assert.equal(pending.href,'plan.html?task=checks');
   assert.doesNotMatch(pending.title,/finished|graduat/i);
 }
});

test('the final action uses actual coursework, distinguishes school review, and changes after a correction',()=>{
 const Checklist=require('./dist/student-checklist.js');
 const reported=recordAll(universityOnly(),'completed');
 const first=win(reported);
 assert.equal(first.id,'final-review');assert.equal(first.taskId,'request-school-feedback');
 assert.equal(first.href,'plan.html#sheet-task-panel');
 let current=reported;
 for(const [taskId,status] of [['request-school-feedback','waiting'],['review-school-feedback','done']]){
   const draft=Journey.buildDraft(current,catalog,models);
   current=Checklist.apply(current,draft,{type:'set-task',taskId,status,planContext:Checklist.build(current,draft).planContext});
   const next=win(current);
   assert.equal(next.id,'final-review');
   if(status==='waiting')assert.equal(next.taskId,'review-school-feedback');
   else assert.equal(next.href,'plan.html?course=enc1010','The checklist alone cannot award school confirmation');
 }
 const confirmed=recordAll(reported,'confirmed'),before=JSON.stringify(confirmed),graduation=win(confirmed);
 assert.equal(graduation.id,'graduation');assert.equal(graduation.taskId,'apply-to-graduate');
 assert.equal(graduation.href,'plan.html#sheet-task-panel');assert.match(graduation.title,/degree audit/);
 assert.equal(JSON.stringify(confirmed),before);
 const remaining=Journey.buildDraft(confirmed,catalog,models);
 remaining.program={...remaining.program,obligations:[{id:'portfolio',title:'Submit final portfolio'}]};
 const obligation=Home.nextWin(confirmed,remaining);
 assert.equal(obligation.id,'final-review');assert.match(obligation.taskId,/^obligation-/);assert.equal(obligation.title,'Submit final portfolio');
 remaining.match.completed[0].status='reported';
 assert.equal(Home.nextWin(confirmed,remaining).id,'requirement-review');
 const corrected=Sheet.correctProgress(confirmed,confirmed.learning[0].id,'in-progress',{confirmation:true});
 const taking=win(corrected);
 assert.equal(taking.id,'taking');assert.equal(taking.requirementId,'enc1010');
 assert.equal(taking.href,'courses.html?tab=mine&record='+confirmed.learning[0].id);
});

test('Liberty enrollment answers switch the active school tasks and preserve the current program',()=>{
 const Checklist=require('./dist/student-checklist.js');
 const start=Sheet.selectPathway(setup(),catalog.pathways.find(p=>p.modelId==='liberty-business-residential'));
 const draft=Journey.buildDraft(start,catalog,models);
 const tasks=state=>Checklist.build(state,Journey.buildDraft(state,catalog,models)).tasks.map(t=>t.id);
 assert.equal(Home.nextWin(start,draft).id,'enrollment');
 const yes=Home.answerEnrollment(start,draft,'yes');
 assert.equal(win(yes).id,'preapproval');
 const active=tasks(yes);
 assert(active.includes('outside-course-approval'));assert(active.includes('current-degree-audit'));
 assert(!active.includes('enroll-at-school'));assert(!active.includes('check-application-deadline'));
 const enrolled=structuredClone(start);
 Object.assign(enrolled.profile,{learnerStage:'enrolled',currentSchool:'Liberty University',currentProgram:'Accounting',planningIntent:'finish-current'});
 const no=Home.answerEnrollment(enrolled,draft,'no');
 assert.deepEqual(no.profile,enrolled.profile);
 const applying=tasks(no);
 assert(applying.includes('enroll-at-school'));assert(applying.includes('check-application-deadline'));
 assert(!applying.includes('outside-course-approval'));assert(!applying.includes('current-degree-audit'));
 assert.equal(win(no).id,'first-course');
 for (const alias of ['Liberty U','LU']){
   enrolled.profile.currentSchool=alias;
   assert.equal(win(enrolled).id,'enrollment');
   const clarified=Home.answerEnrollment(enrolled,draft,'yes');
   assert.equal(clarified.profile.currentProgram,'Accounting');
   assert.equal(win(clarified).id,'preapproval');
 }
});

test('school-wide approval stays visible while waiting and follows the exact school and program',()=>{
 const Checklist=require('./dist/student-checklist.js');
 const state=setup(),draft=Journey.buildDraft(state,catalog,models);
 draft.plan.personalTasks=[{message:'Submit a Future Course Request before registering for any outside course.'}];
 const yes=Home.answerEnrollment(state,draft,'yes');
 const change=(s,status)=>Checklist.apply(s,draft,{type:'set-task',taskId:'outside-course-approval',status,notes:'My prior note',planContext:Checklist.build(s,draft).planContext});
 const waiting=change(yes,'waiting'),pending=Home.nextWin(waiting,draft);
 assert.equal(pending.id,'approval-waiting');assert.equal(pending.taskId,'outside-course-approval');
 assert.equal(pending.href,'plan.html#sheet-task-panel');
 assert.doesNotMatch(JSON.stringify(pending),/start|buy|My prior note/i);
 const done=change(waiting,'done');
 assert.equal(Home.nextWin(done,draft).id,'first-course');
 for(const previous of [waiting,done]){
   const changed=structuredClone(previous);
   changed.profile.currentProgram='New concentration';
   const task=Checklist.build(changed,draft).tasks.find(t=>t.id==='outside-course-approval');
   assert.equal(task.status,'todo');assert.equal(task.notes,'My prior note');
   assert.equal(Home.nextWin(changed,draft).id,'preapproval');
   const liberty=Sheet.selectPathway(previous,catalog.pathways.find(p=>p.modelId==='liberty-business-residential'));
   const switched=Home.answerEnrollment(liberty,Journey.buildDraft(liberty,catalog,models),'yes');
   assert.equal(win(switched).id,'preapproval');
 }
});

test('WGU transfer cutoff precedes new outside coursework and leaves existing progress editable',()=>{
 const Catalog=require('./dist/program-catalog.js'),Checklist=require('./dist/student-checklist.js');
 const registry=Catalog.attachRegistry(Catalog.merge(catalog,require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
 const model=require('./dist/data/curricula/wgu.json').models.find(m=>m.id==='curriculum-wgu-catalog-ecceaa488637ac83');
 const route=registry.pathways.find(p=>p.modelId===model.id);
 const state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,registry),route),null,registry);
 state.profile.hasPrior='none';
 state.journey.answers={...state.journey.answers,prior:'none'};
 const draft=s=>Journey.buildDraft(s,registry,[model]);
 const initial=draft(state),ask=Home.nextWin(state,initial);
 assert.equal(ask.id,'enrollment');assert.match(ask.detail,/5th of the month before your first term/);
 assert.doesNotMatch(ask.detail,/approval/);
 const unbound=structuredClone(initial);
 unbound.program.pacePolicy.transcriptDeadline.sourceIds=['no-source'];
 assert.doesNotMatch(Home.nextWin(state,unbound).detail,/5th/);
 const enrolled=Home.answerEnrollment(state,initial,'yes'),d=draft(enrolled);
 const before=JSON.stringify(enrolled);
 const next=Home.nextWin(enrolled,d),tasks=Checklist.build(enrolled,d).tasks;
 assert.equal(next.id,'transfer-cutoff');assert.equal(next.taskId,'current-degree-audit');
 assert.equal(next.href,'plan.html#sheet-task-panel');assert.match(next.detail,/first term/);
 assert.doesNotMatch(JSON.stringify(next),/start|buy|approval|Study\.com|Sophia/i);
 assert(!tasks.some(task=>['outside-course-approval','enroll-at-school'].includes(task.id)));
 const source=model.sources.find(s=>s.id===model.pacePolicy.transcriptDeadline.sourceIds[0]);
 assert.equal(tasks.find(task=>task.id===next.taskId).sources[0].url,source.url);
 const row=d.plan.rows.find(r=>r.option.provider==='Study.com');
 const entry=tasks.find(task=>task.requirementIds?.includes(row.requirementId));
 assert.match(entry.title,/^Review/);assert.match(entry.detail,/first term/);
 assert.equal(JSON.stringify(enrolled),before);
 const req=model.requirements.find(r=>r.id===row.requirementId);
 const taking=Sheet.recordProgress(enrolled,model,req,row.option,'in-progress'),progress=Home.nextWin(taking,draft(taking));
 assert.equal(progress.id,'taking');assert.match(progress.href,/courses\.html\?tab=mine&record=/);
 assert.match(progress.detail,/first term/);assert.doesNotMatch(progress.title,/Continue/);
 const prospective=Home.answerEnrollment(enrolled,d,'no');
 const course=Home.nextWin(prospective,draft(prospective));
 assert.equal(course.id,'first-course');assert.match(course.detail,/5th of the month/);
 const other=structuredClone(state);
 Object.assign(other.profile,{learnerStage:'enrolled',planningIntent:'finish-current',currentSchool:'UMass Global'});
 assert(Checklist.build(other,draft(other)).tasks.some(task=>task.id==='check-transfer-deadline'));
 const university=structuredClone(state);
 university.scenarios[model.id]={providers:[]};
 assert.equal(Home.nextWin(university,draft(university)).id,'school');
});

test('six UMPI bachelor plans reuse the session calendar without applying it to other cohorts',()=>{
  const Checklist=require('./dist/student-checklist.js'),Catalog=require('./dist/program-catalog.js');
  const registry=Catalog.attachRegistry(Catalog.merge(catalog,require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
  const models=require('./dist/data/curricula/umpi-pathway-kit.json').models;
  const calendar='/schools/university-of-maine-at-presque-isle/#sl-deadlines';
  const view=require('./dist/course-plan-view.js');
  const bachelors=models.filter(model=>model.level==='bachelor');
  assert.equal(bachelors.length,6);
  assert.equal(view.yourPaceCalendar(models.find(model=>model.level==='master')),null);
  const badSource=structuredClone(bachelors[0]);
  badSource.sources.find(source=>source.id==='umpi-catalog-spring-2027-transfer-credit').url='https://example.org/';
  for(const other of [badSource,{...bachelors[0],policySourceIds:[]},{...bachelors[0],school:'Another college'},{...bachelors[0],learningFormat:'Campus'}]){
    assert.equal(view.yourPaceCalendar(other),null);
  }
  for (const model of bachelors) {
    const route=registry.pathways.find(row=>row.modelId===model.id);
    const s=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,registry),route),null,registry);
    s.profile.hasPrior='none';
    s.journey.answers={...s.journey.answers,prior:'none'};
    const draft=state=>Journey.buildDraft(state,registry,[model]);
    const initial=draft(s);
    assert.equal(Home.nextWin(s,initial).id,'enrollment');
    const future=Home.answerEnrollment(s,initial,'no'), plan=draft(future);
    const before=JSON.stringify(future), checklist=Checklist.build(future,plan);
    const transfer=checklist.tasks.find(t=>t.id==='check-transfer-deadline');
    assert.equal(transfer.href,calendar);
    assert.match(transfer.detail,/receive alternative credit by the first session/);
    assert.match(transfer.detail,/unless the program publishes an exception/);
    assert.match(transfer.detail,/CLEP/);
    assert.match(transfer.detail,/missed the deadline.*ask UMPI.*later session/);
    assert.equal(transfer.dueOn,'');
    assert.match(transfer.detail,/spring 2027 bachelor’s degrees, UMPI caps combined credit for prior learning at 30 credits/);
    assert.match(transfer.detail,/ask which Sophia or Study.com courses count/);
    assert.equal(transfer.sources[1].url,'https://www.umpi.edu/academics/credit-for-prior-learning/ace/');
    assert.equal(model.alternativeMaxCredits,90);
    const check=rows=>view.yourPaceCalendar(model,{programId:model.id,rows}).priorLearning;
    assert.equal(view.yourPaceCalendar(model).priorLearning,null);
    assert.equal(view.yourPaceCalendar(model,{...plan.plan,programId:'other'}).priorLearning,null);
    for(const provider of ['Sophia Learning','Study.com']){
      const row={status:'planned',option:{provider}};
      assert.ok(check([row]));
      for(const status of ['confirmed','reported']) assert.equal(check([{...row,status}]),null);
    }
    assert.equal(check([{status:'planned',option:{provider:'University'}}]),null);
    assert.equal(transfer.sources[0].url,'https://catalog.umpi.edu/content.php?catoid=13&navoid=677');
    const application=checklist.tasks.find(t=>t.id==='check-application-deadline');
    assert.equal(application.href,calendar);
    assert.match(application.detail,/apply.*admission documents.*register.*pay tuition/);
    const next=Home.nextWin(future,plan);
    assert.equal(next.taskId,transfer.id);
    assert.equal(next.href,'plan.html#sheet-task-panel');
    assert.equal(JSON.stringify(future),before);
    const current=Home.answerEnrollment(s,initial,'yes'), enrolled=draft(current);
    const tasks=Checklist.build(current,enrolled).tasks;
    assert(!tasks.some(t=>t.id==='check-transfer-deadline'));
    const priorTask=tasks.find(t=>t.id==='outside-course-approval');
    assert.match(priorTask.detail,/existing evaluation/);
    assert.match(priorTask.detail,/spring 2027 bachelor’s degrees, UMPI caps combined credit for prior learning at 30 credits/);
    assert.deepEqual(priorTask.sources,transfer.sources);
    const approval=Home.nextWin(current,enrolled);
    assert.equal(approval.taskId,'outside-course-approval');
    assert.match(approval.detail,/existing evaluation/);
    assert.doesNotMatch(approval.title,/^Start/);
    if (model!==bachelors[0]) continue;
    const elsewhere=structuredClone(s);
    Object.assign(elsewhere.profile,{learnerStage:'enrolled',planningIntent:'finish-current',currentSchool:'Liberty University'});
    assert.equal(Home.nextWin(elsewhere,draft(elsewhere)).taskId,transfer.id);
    const abbreviated=structuredClone(elsewhere);
    abbreviated.profile.currentSchool='UMPI';
    assert.equal(Home.nextWin(abbreviated,draft(abbreviated)).id,'enrollment');
    for(const [answer,taskId] of [['no',transfer.id],['yes','outside-course-approval']]){
      const resolved=Home.answerEnrollment(abbreviated,draft(abbreviated),answer);
      assert.equal(Home.nextWin(resolved,draft(resolved)).taskId,taskId);
    }
    const change=(state,status)=>{
      const d=draft(state);
      return Checklist.apply(state,d,{type:'set-task',taskId:transfer.id,status,planContext:Checklist.build(state,d).planContext});
    };
    // A student's saved first-session reminder must not roll forward to a later session.
    const reminder=Checklist.apply(future,plan,{type:'set-task',taskId:transfer.id,dueOn:'2026-12-28',planContext:checklist.planContext});
    const saved=Checklist.build(reminder,draft(reminder)).tasks.find(t=>t.id===transfer.id);
    assert.equal(saved.dueOn,'2026-12-28');
    assert.equal(saved.status,'todo');
    assert.deepEqual(reminder.learning,future.learning);
    const done=change(future,'done');
    assert.deepEqual(done.learning,future.learning);
    assert.deepEqual(draft(done).plan.totals,plan.plan.totals);
    assert.equal(Home.nextWin(done,draft(done)).id,'first-course');
    assert.match(Home.nextWin(done,draft(done)).title,/^Review /);
    const undone=change(done,'todo');
    assert.equal(Home.nextWin(undone,draft(undone)).taskId,transfer.id);
    const row=plan.plan.rows.find(r=>r.option?.provider==='Sophia');
    const taking=Sheet.recordProgress(future,model,model.requirements.find(r=>r.id===row.requirementId),row.option,'in-progress');
    const progress=Home.nextWin(taking,draft(taking));
    assert.equal(progress.id,'taking');
    assert.match(progress.detail,/first session/);
    assert.match(progress.href,/courses\.html\?tab=mine&record=/);
  }
});
