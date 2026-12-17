/* This week: weekly study targets from the student's own plan and hours. Deterministic and device-local: no AI and no
   network request beyond the public degree data. Saved pace settings live in the plan draft (state.pace). */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const KEY=window.DegreeAccount?.DRAFT_KEY||'degreepath-guide-v3';
 const Pace=window.DegreePace,View=window.DegreeCoursePlanView,Journey=window.DegreeJourney,Catalog=window.DegreeProgramCatalog;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const UNIT={semester:['credit','credits'],quarter:['quarter credit','quarter credits'],'competency-unit':['competency unit','competency units']};
 const unitWord=(unit,count)=>(UNIT[unit]||UNIT.semester)[count===1?0:1];
 const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
 const pad=value=>String(value).padStart(2,'0');
 function localToday(){const now=new Date();return now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate());}
 const asDate=value=>new Date(value+'T12:00:00Z');
 const day=value=>asDate(value).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 const month=value=>asDate(value).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
 let state=null,raw=null,context=null,editing=false,lastResult=null;
 // Assignments with due dates come from the student's private course workspace when signed in. Nothing is stored here.
 const due={items:[],courses:new Map(),loaded:false};
 const localDate=time=>{const d=new Date(time);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
 const addDays=(value,days)=>new Date(asDate(value).getTime()+days*86400000).toISOString().slice(0,10);
 const weekday=value=>asDate(value).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});

 function show(id){for(const section of ['week-noplan','week-setup','week-view'])$(section).hidden=section!==id;$('week-status').hidden=true;}
 function fail(message){$('week-status').hidden=true;$('week-error').textContent=message;$('week-error').hidden=false;}
 function read(){
  try{raw=localStorage.getItem(KEY);}catch{throw Error('This browser’s storage is unavailable, so your plan can’t open here.');}
  let parsed=null;try{parsed=raw?JSON.parse(raw):null;}catch{parsed=null;}
  return parsed&&parsed.version===3&&parsed.profile&&Array.isArray(parsed.learning)?parsed:null;
 }
 const hasPlan=value=>Boolean(value&&value.sheet?.isExample!==true&&(value.selectedPathwayId||value.profile?.pathwayId));

 // Builds the same plan the My plan page shows, then lists the courses still to do.
 async function planCourses(value){
  const response=await fetch('data/pathways.json');if(!response.ok)throw Error('Your degree data couldn’t load. Try again in a moment.');
  let catalog=await Catalog.load(await response.json());
  catalog=Catalog.attachSourceCurricula?Catalog.attachSourceCurricula(catalog,value):catalog;
  if(window.AuditCurriculum)catalog=AuditCurriculum.attach(catalog,value);
  const initial=Journey.initialize(value,null,catalog),route=catalog.pathways.find(item=>item.id===(initial.selectedPathwayId||initial.profile?.pathwayId));
  let models=[...(Catalog.sourceModels?Catalog.sourceModels(value):[]),...(window.AuditCurriculum?AuditCurriculum.models(value):[])];
  if(route?.modelId&&!models.some(model=>model.id===route.modelId))models=[...models,...await Catalog.modelsForRoutes([route],{includeLegacy:false})];
  const draft=Journey.buildDraft(initial,catalog,models);
  // Without a reviewed course map, the student's own Taking now records still get weekly targets.
  const courses=draft.program?View.paceCourses(draft):initial.learning.filter(item=>item.status==='in-progress'&&Number.isFinite(item.credits)&&item.credits>0&&item.credits<=20&&UNIT[item.creditSystem]).slice(0,50).map((item,index)=>({id:String(item.id||'record-'+index),title:[item.code,item.title].filter(Boolean).join(' · ')||'Current course',credits:item.credits,unit:item.creditSystem,status:'in-progress'}));
  return {courses,unit:draft.program?.creditSystem||null,school:draft.pathway?.school||initial.profile?.school||'',degree:draft.pathway?.title||initial.profile?.degree||'',selfPaced:draft.program?.creditSystem==='competency-unit'};
 }

 function weekRange(){const today=asDate(localToday()),end=new Date(today.getTime()+6*86400000);const f=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});return 'Week of '+f(today)+' – '+f(end);}

 function setupForm(){
  const pace=state.pace||{},scenario=state.scenarios?.[state.selectedPathwayId]||{};
  $('week-setup-plan').textContent=context?.degree?(context.degree+(context.school?' · '+context.school:'')):'';
  $('week-hours').value=pace.hoursPerWeek||'';
  const format=pace.format||(context?.selfPaced?'self-paced':'term');
  for(const input of document.querySelectorAll('input[name="format"]'))input.checked=input.value===format;
  $('week-term-start').value=pace.termStart||'';
  const weeks=pace.termWeeks||Number(scenario.termWeeks)||'';$('week-term-weeks').value=Number.isInteger(weeks)&&weeks>0&&weeks<=52?weeks:'';
  $('week-goal').value=pace.goalDate||'';$('week-setup-error').hidden=true;
  $('week-setup-cancel').hidden=!state.pace;
  show('week-setup');
 }

 function savePace(pace){
  const latest=read();
  if(!latest||localStorage.getItem(KEY)!==raw)throw Error('Your plan changed in another tab. Reload this page, then try again.');
  const next={...latest,pace:Pace.validatePace({...pace,updatedAt:Date.now()})};
  try{const serialized=JSON.stringify(next);localStorage.setItem(KEY,serialized);raw=serialized;state=next;}catch{window.dispatchEvent(new CustomEvent('degreepath:save',{detail:{deviceSaved:false}}));throw Error('This browser couldn’t save your pace. Nothing changed.');}
  window.dispatchEvent(new CustomEvent('degreepath:save',{detail:{deviceSaved:true}}));
  window.DegreeGrowth?.milestone?.('action');
 }

 function stateCard(result){
  const takingNow=result.courses.some(course=>course.status==='in-progress');
  const label=result.state==='on-track'&&!takingNow?'Ready to start':{'on-track':'On track','tight':'Tight week','behind':'Behind pace','no-courses':'No current course'}[result.state];
  const finish=result.finishDate?'<p class="week-finish">Estimated finish: <strong>'+esc(month(result.finishDate))+'</strong></p>':'';
  const term=result.term?(result.format==='self-paced'&&result.term.unitsWithinHours!==undefined?'<p class="week-small">Term ends '+esc(day(result.term.endDate))+'. At '+result.hoursPerWeek+' hours a week, about '+number(result.term.unitsWithinHours)+' '+esc(unitWord(result.term.unit,result.term.unitsWithinHours))+' fit before then (an estimate, not a requirement).</p>':'<p class="week-small">Term ends '+esc(day(result.term.endDate))+' · '+result.term.weeksLeft+' '+(result.term.weeksLeft===1?'week':'weeks')+' left</p>'):'';
  const reasons=result.reasons.length?'<ul class="week-reasons">'+result.reasons.map(reason=>'<li>'+esc(reason.replace(/(20\d{2}-\d{2}-\d{2})/g,match=>asDate(match).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})))+'</li>').join('')+'</ul>':'';
  const replan=result.options.length&&result.state!=='no-courses'?'<button type="button" class="week-link" id="week-replan-open">'+(result.state==='on-track'?'Try a different pace':'Re-plan my weeks')+'</button>':'';
  $('week-state').className='week-card week-state week-state-'+result.state;
  $('week-state').innerHTML='<p class="week-badge">'+esc(label)+'</p><p class="week-hours"><strong>'+result.hoursPerWeek+'</strong> study hours a week</p>'+finish+term+reasons+replan;
 }

 function coursesCard(result){
  const taking=result.courses.filter(course=>course.status==='in-progress');
  $('week-courses').innerHTML='<h2 id="week-courses-title">Taking now</h2>'+(taking.length?'<ul class="week-course-list">'+taking.map(course=>'<li><span class="week-course-title">'+esc(course.title)+'</span><span class="week-course-meta">'+number(course.credits)+' '+esc(unitWord(course.unit,course.credits))+'</span><span class="week-course-hours"><strong>'+number(course.weeklyHours)+'</strong> h/week</span></li>').join('')+'</ul>':'<p>Mark the course you’re taking in My plan to get its weekly target.</p>');
  const planned=result.courses.filter(course=>course.status==='planned');
  $('week-next').hidden=!planned.length;
  $('week-next-list').innerHTML='<ol class="week-next-list">'+planned.slice(0,5).map(course=>'<li>'+esc(course.title)+' <span class="week-course-meta">'+number(course.credits)+' '+esc(unitWord(course.unit,course.credits))+'</span></li>').join('')+'</ol>'+(planned.length>5?'<p class="week-small">'+(planned.length-5)+' more in <a href="plan.html">My plan</a>.</p>':'');
  const first=taking[0],next=dueSoon()[0];
  $('week-primary').innerHTML=next?'<a class="ds-btn ds-btn-primary" href="assignment.html?id='+encodeURIComponent(next.id)+'">Continue: '+esc(next.title.length>40?next.title.slice(0,39)+'…':next.title)+'</a>':first?'<a class="ds-btn ds-btn-primary" href="learn.html">Continue: '+esc(first.title.length>40?first.title.slice(0,39)+'…':first.title)+'</a>':'<a class="ds-btn ds-btn-primary" href="plan.html">Choose my current course</a>';
 }

 // Due in the next 7 days (today included), soonest first, by the student's local date.
 function dueSoon(){const today=localToday(),end=addDays(today,6);return due.items.filter(item=>item.date>=today&&item.date<=end).sort((a,b)=>a.dueAt-b.dueAt);}
 function dueCard(){
  const section=$('week-due');if(!due.loaded){section.hidden=true;return;}
  const items=dueSoon(),today=localToday(),label=item=>item.date===today?'Today':item.date===addDays(today,1)?'Tomorrow':weekday(item.date);
  section.innerHTML='<h2 id="week-due-title">Due this week</h2>'+(items.length?'<ul class="week-due-list">'+items.map(item=>'<li><a href="assignment.html?id='+encodeURIComponent(item.id)+'"><span class="week-course-title">'+esc(item.title)+'</span><span class="week-course-meta">'+esc(item.course)+'</span></a><span class="week-due-day">'+esc(label(item))+'</span></li>').join('')+'</ul>':'<p class="week-small">Nothing due in the next 7 days. Add a due date on an assignment to see it here.</p>');
  section.hidden=false;
 }
 async function loadDue(){
  const Learning=window.DegreeLearning;if(!Learning)return;
  try{
   const client=Learning.create(),status=await client.api('/status');
   if(!status.enabled||!(status.authenticated||status.signedIn||status.user)||status.storageReady===false)return;
   const [courses,projects]=await Promise.all([client.api('/courses'),client.api('/projects')]);
   due.courses=new Map((courses.items||[]).map(course=>[course.id,course.title||'']));
   due.items=(projects.items||[]).filter(item=>Number.isSafeInteger(item.dueAt)&&['writing','discussion','study'].includes(item.kind)).map(item=>({id:item.id,title:item.title||'Assignment',course:due.courses.get(item.courseId)||'',dueAt:item.dueAt,date:localDate(item.dueAt)}));
   due.loaded=true;
  }catch{due.loaded=false;}
 }
 function downloadCalendar(){
  if(!lastResult)return;
  const today=localToday(),monday=addDays(today,(8-asDate(today).getUTCDay())%7||0);
  const items=due.items.filter(item=>item.date>=today).map(item=>({id:item.id,title:item.title,course:item.course,date:item.date}));
  const file=Pace.calendarFile({items,study:{hoursPerWeek:lastResult.hoursPerWeek,start:monday,until:state.pace?.goalDate||lastResult.finishDate||null},stamp:Date.now(),origin:location.origin});
  const url=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download='degreesteps-calendar.ics';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }

 function replanCard(result){
  const options=result.options.map((option,index)=>{
   const title=option.type==='move-goal'?'Keep '+option.hoursPerWeek+' hours a week':option.type==='more-hours'?(option.goalDate?'Keep '+month(option.goalDate):'Study '+option.hoursPerWeek+' hours a week'):'Study '+option.hoursPerWeek+' hours a week';
   const detail=option.type==='move-goal'?'New goal: '+month(option.goalDate):option.type==='more-hours'&&option.goalDate?option.hoursPerWeek+' hours a week':'Estimated finish: '+month(option.finishDate);
   return '<label class="week-option"><input type="radio" name="replan" value="'+index+'"'+(index===0?' checked':'')+'><span><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></span></label>';
  }).join('');
  $('week-replan').innerHTML='<h2 id="week-replan-title">Pick a new plan</h2><form id="week-replan-form">'+options+'<div class="week-actions"><button type="submit" class="ds-btn ds-btn-primary">Use this plan</button><button type="button" class="week-link" id="week-replan-cancel">Keep my current pace</button></div></form>';
  $('week-replan-form').addEventListener('submit',event=>{
   event.preventDefault();const option=result.options[Number(new FormData(event.target).get('replan'))];if(!option)return;
   try{savePace({...state.pace,hoursPerWeek:option.hoursPerWeek,...(option.type==='move-goal'?{goalDate:option.goalDate}:{})});render();$('week-state').focus?.();}catch(error){fail(error.message);}
  });
  $('week-replan-cancel').addEventListener('click',()=>toggleReplan(false));
 }
 function toggleReplan(open){$('week-replan').hidden=!open;$('week-primary').hidden=open;if(open)$('week-replan').querySelector('input')?.focus();}

 function render(){
  $('week-error').hidden=true;$('week-range').textContent=weekRange();
  if(!hasPlan(state)){show('week-noplan');return;}
  if(!state.pace||editing){setupForm();return;}
  let pace;try{pace=Pace.validatePace(state.pace);}catch{setupForm();return;}
  const result=Pace.plan({today:localToday(),pace,courses:context.courses});
  lastResult=result;stateCard(result);coursesCard(result);dueCard();replanCard(result);toggleReplan(false);
  $('week-calendar-detail').textContent=(due.loaded?'Download a calendar file with your due dates and a weekly study reminder.':'Download a calendar file with a weekly study reminder.')+' It’s made on this device and works with Google, Apple and Outlook calendars.';
  $('week-replan-open')?.addEventListener('click',()=>toggleReplan(true));
  show('week-view');
 }

 $('week-setup-form').addEventListener('submit',event=>{
  event.preventDefault();const data=new FormData(event.target),error=$('week-setup-error');
  const hours=Number(data.get('hours')),format=data.get('format')==='self-paced'?'self-paced':'term',termStart=String(data.get('termStart')||''),termWeeks=String(data.get('termWeeks')||''),goalDate=String(data.get('goalDate')||'');
  try{
   if(!Number.isInteger(hours)||hours<1||hours>80)throw Error('Enter between 1 and 80 study hours a week.');
   if(termStart&&!termWeeks)throw Error('Add the term length in weeks, or clear the term start date.');
   savePace({hoursPerWeek:hours,format,termStart:termStart&&termWeeks?termStart:null,termWeeks:termStart&&termWeeks?Number(termWeeks):null,goalDate:goalDate||null});
   editing=false;render();window.scrollTo({top:0});$('week-state').setAttribute('tabindex','-1');$('week-state').focus({preventScroll:true});
  }catch(caught){error.textContent=caught.message;error.hidden=false;}
 });
 $('week-setup-cancel').addEventListener('click',()=>{editing=false;render();});
 $('week-edit').addEventListener('click',()=>{editing=true;render();$('week-hours').focus();});
$('week-ics').addEventListener('click',downloadCalendar);
 window.addEventListener('storage',event=>{if(event.key===KEY){try{const next=read();if(JSON.stringify(next?.pace)!==JSON.stringify(state?.pace)||next?.selectedPathwayId!==state?.selectedPathwayId){location.reload();}}catch{}}});

 (async()=>{
  try{
   state=read();
   if(!hasPlan(state)){render();return;}
   context=await planCourses(state);
   render();
   await loadDue();if(due.loaded&&state.pace&&!editing)render();
  }catch(error){fail(error?.message||'This week couldn’t open. Your plan is unchanged.');}
 })();
}());
