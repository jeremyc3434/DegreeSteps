/* Assignment stepper (plan §5.3): Understand → Outline → Write → Check, or Understand → Work it → Check answers
   for problem sets. Steps are never locked; the stepper shows where the student is and suggests the next step.
   One primary action per step ([data-primary]). Private course work is never written to browser storage. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const Learning=window.DegreeLearning,esc=Learning.escape;
 const client=Learning.create();
 const params=new URLSearchParams(location.search);
 const projectId=params.get('id')||'';
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const STEPS={
  paper:[{id:'understand',label:'Understand'},{id:'outline',label:'Outline'},{id:'write',label:'Write'},{id:'check',label:'Check'}],
  problems:[{id:'understand',label:'Understand'},{id:'work',label:'Work it'},{id:'answers',label:'Check answers'}]
 };
 let project=null,course=null,results={},current='understand',busy=false,notesOpen=false,draftNotes=null;
 const NOTES_MIN=20,NOTES_MAX=12000;
 const flow=()=>project?.kind==='study'?'problems':'paper';
 const steps=()=>STEPS[flow()];

 function show(id){$('assignment-status').hidden=true;$('assignment-gate').hidden=id!=='gate';$('assignment-view').hidden=id!=='view';}
 function fail(message){$('assignment-status').hidden=true;$('assignment-error').textContent=message;$('assignment-error').hidden=false;$('assignment-error').scrollIntoView({block:'nearest'});}
 function clearError(){$('assignment-error').hidden=true;$('assignment-error').textContent='';}
 function gate(title,detail,label,href){$('assignment-gate-title').textContent=title;$('assignment-gate-detail').textContent=detail;const a=$('assignment-gate-action');a.textContent=label;a.href=href;show('gate');}
 const workspaceURL=()=>'learn.html?course='+encodeURIComponent(project.courseId)+'&project='+encodeURIComponent(project.id);
 async function sha256(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}

 // The latest completed result for each coach step, from the project's own history.
 async function loadResults(){
  results={};
  if(project.artifact?.coach?.step)results[project.artifact.action]=project.artifact;
  const history=(await client.api('/projects/'+encodeURIComponent(project.id)+'/history')).items||[];
  for(const action of ['understand','outline']){
   if(results[action])continue;
   const latest=history.find(item=>item.action===action&&item.status==='completed');
   if(latest){const saved=await client.api('/projects/'+encodeURIComponent(project.id)+'/history/'+encodeURIComponent(latest.id));if(saved.item?.artifact?.coach)results[action]=saved.item.artifact;}
  }
  const brief=results.understand;
  if(brief?.coach?.basisDigest)brief.changed=brief.coach.basisDigest!==await sha256(JSON.stringify([project.prompt,project.rubric]));
  await markOutline();
 }
 async function markOutline(){const outline=results.outline;if(outline?.coach?.notesDigest)outline.changed=outline.coach.notesDigest!==await sha256(project.studentNotes||'');}
 const done=id=>['understand','outline'].includes(id)?Boolean(results[id]):false;
 // The first step not yet done, stopping at the first step the stepper can't mark done yet.
 function suggested(){for(const step of steps()){if(!done(step.id))return step.id;}return steps()[steps().length-1].id;}

 function renderSteps(){
  const list=steps();$('assignment-steps').style.setProperty('--steps',list.length);
  $('assignment-steps').innerHTML=list.map((step,index)=>'<li class="'+(done(step.id)?'is-done':'')+'"><button type="button" data-step="'+step.id+'"'+(step.id===current?' aria-current="step"':'')+'><span class="assignment-step-number"><span class="assignment-step-word">Step </span>'+(index+1)+'</span><span class="assignment-step-label">'+esc(step.label)+'</span></button></li>').join('');
 }

 function promptDetails(){
  return '<details class="assignment-more"><summary>Your assignment prompt</summary><pre>'+esc(project.prompt)+'</pre>'+(project.rubric.trim()?'<h3>Rubric</h3><pre>'+esc(project.rubric)+'</pre>':'')+'</details>';
 }
 function understandPanel(){
  const brief=results.understand?.coach,problemSet=flow()==='problems';
  if(busy)return '<h2>Understand the assignment</h2><p class="assignment-working">Reading your assignment…</p><p class="assignment-small">This takes about 20 seconds.</p>';
  if(!brief)return '<h2>Understand the assignment</h2><p>Get a short brief: what to produce, what your instructor wants and how it’s graded.</p>'+promptDetails()+'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-action="understand">Explain my assignment</button></div>';
  const next=steps()[1];
  const list=(title,items,render)=>items.length?'<details class="assignment-more"><summary>'+esc(title)+' ('+items.length+')</summary><ul>'+items.map(render).join('')+'</ul></details>':'';
  return '<h2>What to produce</h2><p class="assignment-task">'+esc(brief.task)+'</p>'
   +(brief.requirements.length?'<ul class="assignment-reqs" aria-label="Requirements">'+brief.requirements.map(item=>'<li><strong>'+esc(item.label)+':</strong> '+esc(item.value)+'</li>').join('')+'</ul>':'')
   +'<h3>What your instructor wants</h3><ul>'+brief.wants.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>'
   +list('Rubric checklist',brief.rubric,item=>'<li><strong>'+esc(item.criterion)+'</strong>: '+esc(item.lookFor)+'</li>')
   +list(problemSet?'Concepts to think about':'Questions to think about',brief.questions,item=>'<li>'+esc(item)+'</li>')
   +list('Ask your instructor',brief.unclear,item=>'<li>'+esc(item)+'</li>')
   +promptDetails()
   +(results.understand.changed?'<p class="assignment-small" role="note">Your assignment details changed since this brief. <button type="button" class="assignment-link" data-action="understand">Refresh the brief</button></p>':'')
   +'<p class="assignment-small">Coaching from your assignment text. Your instructor’s instructions come first.</p>'
   +'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-step-go="'+next.id+'">'+(problemSet?'Start the first problem':'Start my outline')+'</button></div>';
 }
 // Step 2: the coach organizes the student's own notes and asks where they're thin. It never writes the paper.
 function notesField(){
  const value=draftNotes??project.studentNotes??'';
  return '<label class="assignment-label" for="assignment-notes">Your notes</label><textarea id="assignment-notes" class="assignment-notes" rows="8" maxlength="'+NOTES_MAX+'" aria-describedby="assignment-notes-hint" placeholder="Your main point, examples, concepts from class, sources you plan to use">'+esc(value)+'</textarea><p id="assignment-notes-hint" class="assignment-small">Your own words. Bullet points are fine.</p>';
 }
 function outlinePanel(){
  const outline=results.outline?.coach;
  if(busy)return '<h2>Outline from your notes</h2><p class="assignment-working">Organizing your notes…</p><p class="assignment-small">This takes about 30 seconds.</p>';
  if(!outline)return '<h2>Outline from your notes</h2><p>Add your ideas. The coach puts them in order and asks where they’re thin.</p>'+notesField()+promptDetails()+'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-action="outline">Build my outline</button></div>';
  const questionsOnly=outline.mode==='questions-only';
  const sections='<ol class="assignment-outline">'+outline.sections.map(section=>'<li><h3>'+esc(section.heading)+'</h3>'+(section.points.length?'<ul>'+section.points.map(point=>'<li>'+esc(point)+'</li>').join('')+'</ul>':'')+(section.gap?'<p class="assignment-gap"><span aria-hidden="true">⚑ </span><span class="ds-visually-hidden">Question: </span>'+esc(section.gap)+'</p>':'')+'</li>').join('')+'</ol>';
  const missing=outline.rubricMissing.length?'<details class="assignment-more"><summary>Rubric items not in your notes yet ('+outline.rubricMissing.length+')</summary><ul>'+outline.rubricMissing.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul></details>':'';
  return '<h2>Your outline</h2>'
   +(questionsOnly?'<p>Answer these questions in your notes, then update your outline.</p>':'')
   +(results.outline.changed?'<p class="assignment-small" role="note">Your notes changed since this outline. <button type="button" class="assignment-link" data-action="outline">Update my outline</button></p>':'')
   +sections+missing
   +'<details class="assignment-more" data-notes'+(notesOpen?' open':'')+'><summary>Edit my notes</summary>'+notesField()+'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-secondary" data-action="outline">Update my outline</button></div></details>'
   +'<p class="assignment-small">Built from your notes. The writing is yours.</p>'
   +'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-step-go="write">Start writing</button></div>';
 }
 // Steps not yet in the stepper open the current course workspace for this assignment.
 function workspacePanel(step){
  const copy={outline:['Outline your ideas','Turn your notes into an outline in your course workspace.'],write:['Write your draft','Write in your own words in your course workspace. Every save is kept.'],check:['Check before you submit','Review your draft against the rubric in your course workspace.'],work:['Work the problems','Work each problem with step-by-step help in your course workspace.'],answers:['Check your answers','Check your work in your course workspace.']}[step];
  return '<h2>'+esc(copy[0])+'</h2><p>'+esc(copy[1])+'</p><div class="assignment-actions"><a class="ds-btn ds-btn-primary" data-primary href="'+esc(workspaceURL())+'">Open course workspace</a></div>';
 }
 function render(){
  renderSteps();
  $('assignment-panel').innerHTML=current==='understand'?understandPanel():current==='outline'?outlinePanel():workspacePanel(current);
  show('view');
 }
 function go(step,focus=true){if(!steps().some(item=>item.id===step))return;current=step;const url=new URL(location.href);url.searchParams.set('step',step);history.replaceState(null,'',url.pathname+url.search);render();if(focus)$('assignment-panel').focus({preventScroll:false});}

 async function runCoach(action){
  if(busy)return;clearError();
  if(action==='outline'){const field=$('assignment-notes');const notes=field?field.value:project.studentNotes||'';
   if(notes.trim().length<NOTES_MIN){fail('Add a few more of your own ideas first (at least '+NOTES_MIN+' characters).');field?.focus();return;}
   busy=true;render();
   try{if(notes!==(project.studentNotes||'')){project=(await client.api('/projects/'+encodeURIComponent(project.id),{method:'PATCH',body:{revision:project.revision,studentNotes:notes}})).item;await markOutline();}draftNotes=null;}
   catch(error){busy=false;if(error.code==='revision_conflict'){try{project=(await client.api('/projects/'+encodeURIComponent(project.id))).item;}catch{}}draftNotes=notes;render();fail(error.message||'Your notes couldn’t be saved. Try again.');return;}
  }else{busy=true;render();}
  try{
   const response=await client.api('/projects/'+encodeURIComponent(project.id)+'/run',{method:'POST',body:{revision:project.revision,action,requestId:crypto.randomUUID()}});
   project=response.item;results[action]=response.item.artifact;results[action].changed=false;if(action==='outline')notesOpen=false;
  }catch(error){
   if(error.code==='revision_conflict'){try{project=(await client.api('/projects/'+encodeURIComponent(project.id))).item;}catch{}}
   fail(error.message||'The coach couldn’t finish. Your assignment is saved. Try again.');
  }finally{busy=false;render();}
 }

 // Unsaved notes survive switching steps on this page (memory only, never browser storage).
 $('assignment-panel').addEventListener('input',event=>{if(event.target.id==='assignment-notes')draftNotes=event.target.value;});
 $('assignment-panel').addEventListener('toggle',event=>{if(event.target.matches?.('[data-notes]'))notesOpen=event.target.open;},true);
 $('assignment-steps').addEventListener('click',event=>{const button=event.target.closest('[data-step]');if(button&&!busy)go(button.dataset.step);});
 $('assignment-panel').addEventListener('click',event=>{
  const action=event.target.closest('[data-action]');if(action){if(action.closest('[data-notes]'))notesOpen=true;runCoach(action.dataset.action);return;}
  const step=event.target.closest('[data-step-go]');if(step)go(step.dataset.stepGo);
 });

 (async()=>{
  try{
   if(!UUID.test(projectId)){gate('Choose an assignment','Open an assignment from This week or your course workspace.','Open This week','week.html');return;}
   const status=await client.api('/status');
   if(!status.enabled){gate('Course help is being prepared','Your plan and courses are still available.','Open This week','week.html');return;}
   if(!(status.authenticated||status.signedIn||status.user)){gate('Sign in to open this assignment','Your course work is private to your account.','Sign in','account.html?returnTo='+encodeURIComponent(location.pathname+location.search));return;}
   project=(await client.api('/projects/'+encodeURIComponent(projectId))).item;
   if(!['writing','discussion','study'].includes(project.kind)){location.replace(workspaceURL());return;}
   try{course=(await client.api('/courses/'+encodeURIComponent(project.courseId))).item;}catch{course=null;}
   document.title=project.title+' | DegreeSteps';$('assignment-title').textContent=project.title;$('assignment-course').textContent=course?.title||'';
   await loadResults();
   const requested=params.get('step');current=steps().some(step=>step.id===requested)?requested:suggested();
   render();
  }catch(error){fail(error.status===404?'This assignment isn’t in your account. Open it from This week.':error.message||'This assignment couldn’t open. Your work is saved.');}
 })();
}());
