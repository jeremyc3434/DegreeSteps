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
 // Step 3 draft: text lives in memory only; saved text lives in the student's versions.
 const draft={versions:[],text:'',savedText:'',loaded:false,origin:'typed',saving:null,message:'',timer:null};
 const AUTOSAVE_MS=3*60*1000;
 // Get unstuck (problem sets): one problem at a time, in memory; results live in the project's history.
 const unstuck={problem:'',graded:true,photo:null,items:[],answer:'',checks:null,history:[]};
 const PHOTO_MAX=150000;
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
  for(const action of ['understand','outline','check']){
   if(results[action])continue;
   const latest=history.find(item=>item.action===action&&item.status==='completed');
   if(latest){const saved=await client.api('/projects/'+encodeURIComponent(project.id)+'/history/'+encodeURIComponent(latest.id));if(saved.item?.artifact?.coach)results[action]=saved.item.artifact;}
  }
  const brief=results.understand;
  if(brief?.coach?.basisDigest)brief.changed=brief.coach.basisDigest!==await sha256(JSON.stringify([project.prompt,project.rubric]));
  await markOutline();
  if(flow()==='problems')await loadUnstuck(history);
  if(flow()==='paper')draft.versions=(await client.api('/projects/'+encodeURIComponent(project.id)+'/versions')).items||[];
 }
 async function markOutline(){const outline=results.outline;if(outline?.coach?.notesDigest)outline.changed=outline.coach.notesDigest!==await sha256(project.studentNotes||'');}
 const done=id=>id==='work'?unstuck.history.some(item=>item.action==='hint'||item.action==='answer_check'):id==='answers'?unstuck.history.some(item=>item.action==='answer_check'):['understand','outline'].includes(id)?Boolean(results[id]):id==='write'?draft.versions.length>0:id==='check'?checkCurrent()&&!results.check.coach.fix.length:false;
 // A check counts only for the latest saved version.
 const checkCurrent=()=>Boolean(results.check?.coach&&draft.versions[0]&&results.check.coach.contentHash===draft.versions[0].contentHash);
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
 // Step 3: the student writes (or pastes, or imports a .docx). Every save is a version. No AI on this step.
 const countWords=value=>{const trimmed=value.trim();return trimmed?trimmed.split(/\s+/).length:0;};
 const dirty=()=>draft.loaded&&draft.text!==draft.savedText&&Boolean(draft.text.trim());
 const when=value=>new Date(value).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 const ORIGIN_LABEL={typed:'typed',pasted:'pasted',uploaded:'imported'};
 function lengthGoal(){const item=(results.understand?.coach?.requirements||[]).find(req=>/length|word/i.test(req.label));return item?item.value:'';}
 function saveState(){
  if(draft.saving)return 'Saving…';
  if(draft.message)return draft.message;
  if(dirty())return 'Not saved yet';
  const latest=draft.versions[0];return latest?'Saved '+when(latest.createdAt):'';
 }
 function updateMeta(list=true){
  renderSteps();
  const words=$('assignment-word-count');if(!words)return;
  const goal=lengthGoal();words.textContent=countWords(draft.text).toLocaleString()+' words'+(goal?' · goal '+goal:'');
  $('assignment-save-state').textContent=saveState();
  if(list){const node=$('assignment-versions');if(node)node.outerHTML=versionsList();}
 }
 function versionsList(){
  if(!draft.versions.length)return '<div id="assignment-versions"></div>';
  const total=draft.versions.length;
  return '<details class="assignment-more" id="assignment-versions"'+(draft.versionsOpen?' open':'')+'><summary>Saved versions ('+total+')</summary><ul class="assignment-version-list">'+draft.versions.map((version,index)=>'<li><span>Version '+(total-index)+' · '+esc(when(version.createdAt))+' · '+version.wordCount.toLocaleString()+' words · '+esc(ORIGIN_LABEL[version.origin]||version.origin)+'</span>'+(index===0&&!dirty()?'':' <button type="button" class="assignment-link" data-open-version="'+esc(version.id)+'">Open</button>')+'</li>').join('')+'</ul><p class="assignment-small">Your saved versions show how your paper developed.</p></details>';
 }
 function outlineReference(){
  const outline=results.outline?.coach;if(!outline)return '';
  return '<details class="assignment-more"><summary>Your outline</summary><ol class="assignment-outline">'+outline.sections.map(section=>'<li><h3>'+esc(section.heading)+'</h3>'+(section.points.length?'<ul>'+section.points.map(point=>'<li>'+esc(point)+'</li>').join('')+'</ul>':'')+(section.gap?'<p class="assignment-gap"><span aria-hidden="true">⚑ </span>'+esc(section.gap)+'</p>':'')+'</li>').join('')+'</ol></details>';
 }
 function writePanel(){
  if(!draft.loaded)return '<h2>Write your draft</h2><p class="assignment-working">Opening your draft…</p>';
  return '<h2>Write your draft</h2><p class="assignment-small">Your own words. Every save is kept as a version.</p>'
   +'<label class="ds-visually-hidden" for="assignment-draft">Your draft</label><textarea id="assignment-draft" class="assignment-draft" rows="18" spellcheck="true" maxlength="120000" placeholder="Start with the section you know best.">'+esc(draft.text)+'</textarea>'
   +'<p class="assignment-draft-meta"><span id="assignment-word-count"></span><span id="assignment-save-state" role="status" aria-live="polite"></span></p>'
   +'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-write-check>Check my draft</button><button type="button" class="assignment-link" data-save-version>Save version</button></div>'
   +outlineReference()
   +'<details class="assignment-more"><summary>Import from Word</summary><label class="assignment-label" for="assignment-import">Choose a .docx file</label><input id="assignment-import" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><p class="assignment-small">The file is read on your device. Your current text is saved as a version first.</p></details>'
   +versionsList();
 }
 async function openDraft(){
  if(draft.loaded)return;
  try{
   const latest=draft.versions[0];
   if(latest){const item=(await client.api('/projects/'+encodeURIComponent(project.id)+'/versions/'+encodeURIComponent(latest.id))).item;draft.text=draft.savedText=item.content;}
   draft.loaded=true;
  }catch(error){fail(error.message||'Your draft couldn’t open. Your saved versions are safe. Reload to try again.');return;}
  if(current==='write'){render();updateMeta();}
 }
 // Saves the editor text as a new version. Typing during a save is kept and saved next time.
 async function saveVersion({quiet=false}={}){
  if(draft.saving)return draft.saving;
  if(!dirty()){if(!quiet&&draft.text.trim()){draft.message='No changes since your last save';updateMeta();}return true;}
  const text=draft.text,origin=draft.origin;draft.message='';
  draft.saving=(async()=>{
   try{
    const response=await client.api('/projects/'+encodeURIComponent(project.id)+'/versions',{method:'POST',body:{content:text,origin}});
    draft.savedText=text;if(draft.text===text)draft.origin='typed';
    if(!response.unchanged)draft.versions=[response.item,...draft.versions].slice(0,50);
    return true;
   }catch(error){draft.message='Not saved. '+(error.message||'Try again.');return false;}
   finally{draft.saving=null;if(current==='check'&&!busy)render();else updateMeta();}
  })();
  updateMeta();return draft.saving;
 }
 function scheduleAutosave(){if(draft.timer)return;draft.timer=setTimeout(()=>{draft.timer=null;if(dirty())void saveVersion({quiet:true});},AUTOSAVE_MS);}
 async function importDocx(file){
  clearError();
  if(!/\.docx$/i.test(file.name)){fail('Choose a Word .docx file, or paste your text.');return;}
  let text;try{text=await window.DegreeDocx.extractText(await file.arrayBuffer());}catch(error){fail(error.code==='docx_unreadable'?error.message:'This Word file couldn’t be read. Paste the text instead.');return;}
  if(text.length>120000){fail('This document is longer than 120,000 characters. Import a shorter file.');return;}
  if(dirty()&&!(await saveVersion({quiet:true}))){fail('Your current text couldn’t be saved, so nothing was replaced. Try again.');return;}
  draft.text=text;draft.origin='uploaded';draft.message='Imported '+file.name+'. Save to keep it.';
  render();updateMeta();$('assignment-draft')?.focus();
 }
 async function openVersion(versionId){
  clearError();
  if(dirty()&&!(await saveVersion({quiet:true}))){fail('Your current text couldn’t be saved, so the version wasn’t opened. Try again.');return;}
  try{const item=(await client.api('/projects/'+encodeURIComponent(project.id)+'/versions/'+encodeURIComponent(versionId))).item;draft.text=item.content;draft.origin='typed';const index=draft.versions.findIndex(v=>v.id===versionId);draft.message='Opened version '+(draft.versions.length-index)+'. Save to make it your latest.';render();updateMeta();}
  catch(error){fail(error.message||'That version couldn’t open. Try again.');}
 }
 // Step 4: deterministic checks plus rubric and structure feedback on the latest saved version. No AI-writing estimate.
 function checkItem(item,index,button=true){
  return '<li class="assignment-check assignment-check-'+item.severity+'"><strong>'+esc(item.title)+'</strong>'+(item.detail?'<span>'+esc(item.detail)+'</span>':'')+(item.quote?'<q>'+esc(item.quote.length>160?item.quote.slice(0,157)+'…':item.quote)+'</q>':'')+(button&&item.quote&&item.severity!=='ok'?'<button type="button" class="assignment-link" data-fix="'+index+'">Show in my draft</button>':'')+'</li>';
 }
 function checkPanel(){
  const result=results.check?.coach;
  if(busy)return '<h2>Ready to submit?</h2><p class="assignment-working">Checking your draft…</p><p class="assignment-small">This takes about 30 seconds.</p>';
  if(!draft.versions.length)return '<h2>Ready to submit?</h2><p>Save your draft first. The check reads your latest saved version.</p><div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-step-go="write">Go to my draft</button></div>';
  if(!result)return '<h2>Ready to submit?</h2><p>Check your latest saved draft against the assignment, rubric and citations.</p><div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-action="check">Check my draft</button></div>';
  const current=checkCurrent(),items=[...result.fix,...result.consider];
  const stale=current?'':'<p class="assignment-small" role="note">Your draft changed since this check. <button type="button" class="assignment-link" data-action="check">Check again</button></p>';
  const list=(title,group,offset,open)=>group.length?'<details class="assignment-more"'+(open?' open':'')+'><summary>'+esc(title)+' ('+group.length+')</summary><ul class="assignment-checks">'+group.map((item,i)=>checkItem(item,offset+i)).join('')+'</ul></details>':'';
  const stats=result.stats||{};
  const info='<details class="assignment-more"><summary>Readability</summary><p class="assignment-small">'+[stats.words!=null?stats.words.toLocaleString()+' words':'',stats.sentences?stats.sentences+' sentences, about '+stats.averageWords+' words each':'',stats.paragraphs?stats.paragraphs+' paragraphs':''].filter(Boolean).map(esc).join(' · ')+'</p><p class="assignment-small">Shown for information, not as a grade.</p></details>';
  const head=result.fix.length?'<h2>'+result.fix.length+' to fix before you submit</h2>':'<h2>Looks ready to submit</h2>';
  const first=result.fix[0];
  const top=first?'<ul class="assignment-checks">'+checkItem(first,0,false)+'</ul>':'<p>Follow your school’s steps to submit. Your saved versions show how you wrote it.</p>';
  const action=first?(first.quote?'<button type="button" class="ds-btn ds-btn-primary" data-primary data-fix="0">Fix the first issue</button>':'<button type="button" class="ds-btn ds-btn-primary" data-primary data-step-go="write">Fix the first issue</button>'):'<a class="ds-btn ds-btn-primary" data-primary href="week.html">Back to This week</a>';
  return head+stale+top
   +list('Also to fix',result.fix.slice(1),1,false)
   +list('Worth a look',result.consider,result.fix.length,false)
   +list('Passed',result.passed,items.length,false)
   +info
   +'<p class="assignment-small">Feedback points to your own text. It never rewrites it.</p>'
   +'<div class="assignment-actions">'+action+(current?'<button type="button" class="assignment-link" data-action="check">Check again</button>':'')+'</div>';
 }
 // "Fix" opens the draft with the passage selected.
 async function showInDraft(index){
  const result=results.check?.coach;const all=[...result.fix,...result.consider,...result.passed];const item=all[index];
  go('write');
  const quote=item?.quote;if(!quote)return;
  const started=Date.now();while(!$('assignment-draft')&&Date.now()-started<5000)await new Promise(resolve=>setTimeout(resolve,50));
  const area=$('assignment-draft');if(!area)return;const at=area.value.indexOf(quote);
  if(at<0){draft.message='That passage changed since the check.';updateMeta(false);return;}
  area.focus();area.setSelectionRange(at,at+quote.length);
  const lines=area.value.slice(0,at).split('\n').length;area.scrollTop=Math.max(0,(lines-3)*parseFloat(getComputedStyle(area).lineHeight||'24'));
 }
 // Step 2 for problem sets: hints, a similar example, a full solution (practice only, after 2 hints) and answer checks.
 const VERDICT={correct:'Correct',partly:'Partly right',incorrect:'Not yet',unclear:'Can’t tell yet'};
 async function loadUnstuck(history){
  unstuck.history=history.filter(item=>item.action==='hint'||item.action==='answer_check');
  const latest=project.artifact?.coach?.step==='unstuck'?project.artifact.coach:null;if(!latest)return;
  unstuck.problem=latest.problemText;unstuck.graded=latest.graded;unstuck.items=[];
  for(const item of unstuck.history.slice(0,8)){
   try{const saved=(await client.api('/projects/'+encodeURIComponent(project.id)+'/history/'+encodeURIComponent(item.id))).item?.artifact?.coach;if(saved?.problemHash===latest.problemHash)unstuck.items.unshift(saved);}catch{}
  }
 }
 const hintsUsed=()=>unstuck.items.filter(item=>item.mode==='hint').length;
 function unstuckItem(item){
  if(item.mode==='hint')return '<li class="assignment-help"><strong>Hint '+item.level+' of 3</strong><span>'+esc(item.hint)+'</span></li>';
  if(item.mode==='check')return '<li class="assignment-help assignment-help-'+esc(item.verdict)+'"><strong>'+esc(VERDICT[item.verdict]||'Checked')+'</strong>'+(item.where?'<span>'+esc(item.where)+'</span>':'')+(item.nextStep?'<span>Next: '+esc(item.nextStep)+'</span>':'')+'</li>';
  const steps='<ol>'+item.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol><p><strong>Answer:</strong> '+esc(item.answer)+'</p>';
  if(item.mode==='example')return '<li class="assignment-help"><strong>Similar example</strong><span>'+esc(item.exampleProblem)+'</span>'+steps+'</li>';
  return '<li class="assignment-help"><strong>Full solution</strong>'+steps+'</li>';
 }
 function workPanel(){
  if(busy)return '<h2>Get unstuck</h2><p class="assignment-working">Working on it…</p>';
  const graded=unstuck.graded;
  if(!unstuck.problem&&!unstuck.photo){
   return '<h2>Get unstuck</h2><p>Paste one problem. Graded work gets hints, not answers.</p>'
    +'<label class="assignment-label" for="unstuck-problem">Your problem</label><textarea id="unstuck-problem" class="assignment-notes" rows="5" maxlength="4000" placeholder="Type or paste the problem"></textarea>'
    +'<p class="assignment-small"><label class="assignment-link" for="unstuck-photo">Or snap a photo</label><input id="unstuck-photo" class="ds-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"></p>'
    +'<fieldset class="assignment-choice"><legend>This problem is</legend><label><input type="radio" name="unstuck-graded" value="graded"'+(graded?' checked':'')+'> Graded <span class="assignment-small">hints only</span></label><label><input type="radio" name="unstuck-graded" value="practice"'+(graded?'':' checked')+'> Practice <span class="assignment-small">full solution after 2 hints</span></label></fieldset>'
    +'<div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-unstuck="hint">Get a hint</button></div>';
  }
  const used=hintsUsed(),solutionShown=unstuck.items.some(item=>item.mode==='solution'),exampleShown=unstuck.items.some(item=>item.mode==='example');
  const problem=unstuck.photo&&!unstuck.problem?'<p class="assignment-small">Photo added. Your first hint will read it.</p><img class="assignment-photo" alt="Your problem photo" src="'+unstuck.photo.url+'">':'<p class="assignment-problem">'+esc(unstuck.problem)+'</p>';
  const links=[used<3&&!solutionShown?'<button type="button" class="assignment-link" data-unstuck="hint">'+(used?'Another hint':'Get a hint')+'</button>':'',!exampleShown&&!solutionShown&&unstuck.problem?'<button type="button" class="assignment-link" data-unstuck="example">Similar example</button>':''].filter(Boolean).join('');
  const solution=!graded&&used>=2&&!solutionShown?'<details class="assignment-more"><summary>Show full solution</summary><p class="assignment-small">Practice only. Try the problem once more first.</p><button type="button" class="assignment-link" data-unstuck="solution">Show the solution</button></details>':'';
  return '<h2>Get unstuck</h2>'
   +'<div class="assignment-problem-head"><span class="assignment-tag">'+(graded?'Graded · hints only':'Practice')+'</span><button type="button" class="assignment-link" data-unstuck-new>New problem</button></div>'+problem
   +(unstuck.items.length?'<ul class="assignment-help-list">'+unstuck.items.map(unstuckItem).join('')+'</ul>':'')
   +(unstuck.problem?'<label class="assignment-label" for="unstuck-answer">Your answer and work</label><textarea id="unstuck-answer" class="assignment-notes" rows="4" maxlength="4000" placeholder="Show your steps so the check can find where they go off track">'+esc(unstuck.answer)+'</textarea>':'')
   +solution
   +'<div class="assignment-actions">'+(unstuck.problem?'<button type="button" class="ds-btn ds-btn-primary" data-primary data-unstuck="check">Check my answer</button>':'<button type="button" class="ds-btn ds-btn-primary" data-primary data-unstuck="hint">Get a hint</button>')+(unstuck.problem?links:'')+'</div>';
 }
 async function answersPanel(){
  const checks=unstuck.history.filter(item=>item.action==='answer_check');
  if(!checks.length)return '<h2>Check your answers</h2><p>Check each answer as you work. Your results show here.</p><div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-step-go="work">Work a problem</button></div>';
  if(!unstuck.checks){unstuck.checks=[];for(const item of checks.slice(0,10)){try{const saved=(await client.api('/projects/'+encodeURIComponent(project.id)+'/history/'+encodeURIComponent(item.id))).item?.artifact?.coach;if(saved)unstuck.checks.push(saved);}catch{}}}
  const right=unstuck.checks.filter(item=>item.verdict==='correct').length;
  return '<h2>'+right+' of '+unstuck.checks.length+' correct</h2><ul class="assignment-help-list">'+unstuck.checks.map(item=>'<li class="assignment-help assignment-help-'+esc(item.verdict)+'"><strong>'+esc(VERDICT[item.verdict]||'Checked')+'</strong><span>'+esc(item.problemText.length>140?item.problemText.slice(0,137)+'…':item.problemText)+'</span></li>').join('')+'</ul><p class="assignment-small">Results from the answer checker. Your instructor’s grading may differ.</p><div class="assignment-actions"><button type="button" class="ds-btn ds-btn-primary" data-primary data-unstuck-new>Work the next problem</button></div>';
 }
 async function photoData(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('Use a JPEG or PNG photo.');
  const bitmap=await createImageBitmap(file);let scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
  for(let quality=.8;;){
   const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   const url=canvas.toDataURL('image/jpeg',quality),data=url.slice(url.indexOf(',')+1);
   if(data.length<=PHOTO_MAX)return{url,data,mediaType:'image/jpeg'};
   if(quality>.5)quality-=.15;else scale*=.75;if(scale<.15)throw Error('This photo is too large. Crop it to one problem.');
  }
 }
 async function runUnstuck(mode){
  if(busy)return;clearError();
  const field=$('unstuck-problem');if(field)unstuck.problem=field.value.trim();
  const choice=document.querySelector('input[name="unstuck-graded"]:checked');if(choice)unstuck.graded=choice.value==='graded';
  const answerField=$('unstuck-answer');if(answerField)unstuck.answer=answerField.value;
  if(!unstuck.problem&&!unstuck.photo){fail('Paste the problem or add a photo of it.');field?.focus();return;}
  if(mode==='check'&&!unstuck.answer.trim()){fail('Add your answer and work first.');answerField?.focus();return;}
  const action=mode==='check'?'answer_check':'hint';
  const body=action==='hint'?{problem:unstuck.problem,graded:unstuck.graded,mode,...(unstuck.photo&&!unstuck.problem?{image:{mediaType:unstuck.photo.mediaType,data:unstuck.photo.data}}:{})}:{problem:unstuck.problem,graded:unstuck.graded,answer:unstuck.answer.trim()};
  busy=true;render();
  try{
   const response=await client.api('/projects/'+encodeURIComponent(project.id)+'/run',{method:'POST',body:{revision:project.revision,action,requestId:crypto.randomUUID(),unstuck:body}});
   project=response.item;const result=project.artifact.coach;
   if(!unstuck.problem){unstuck.problem=result.problemText;unstuck.photo=null;}
   unstuck.items.push(result);unstuck.history.unshift({id:project.lastRunId,action,status:'completed'});unstuck.checks=null;
  }catch(error){
   if(error.code==='revision_conflict'){try{project=(await client.api('/projects/'+encodeURIComponent(project.id))).item;}catch{}}
   fail(error.message||'Help couldn’t finish. Your work is saved. Try again.');
  }finally{busy=false;render();}
 }
 function render(){
  renderSteps();
  $('assignment-panel').innerHTML=current==='understand'?understandPanel():current==='outline'?outlinePanel():current==='write'?writePanel():current==='check'?checkPanel():current==='work'?workPanel():'<p class="assignment-working">Loading your results…</p>';
  if(current==='answers')void answersPanel().then(html=>{if(current==='answers'&&!busy)$('assignment-panel').innerHTML=html;});
  show('view');
  if(current==='write'){if(draft.loaded)updateMeta(false);else void openDraft();}
 }
 function go(step,focus=true){if(!steps().some(item=>item.id===step))return;if(current==='write'&&step!=='write'&&dirty())void saveVersion({quiet:true});current=step;const url=new URL(location.href);url.searchParams.set('step',step);history.replaceState(null,'',url.pathname+url.search);render();if(focus)$('assignment-panel').focus({preventScroll:false});}

 async function runCoach(action){
  if(busy)return;clearError();
  if(action==='outline'){const field=$('assignment-notes');const notes=field?field.value:project.studentNotes||'';
   if(notes.trim().length<NOTES_MIN){fail('Add a few more of your own ideas first (at least '+NOTES_MIN+' characters).');field?.focus();return;}
   busy=true;render();
   try{if(notes!==(project.studentNotes||'')){project=(await client.api('/projects/'+encodeURIComponent(project.id),{method:'PATCH',body:{revision:project.revision,studentNotes:notes}})).item;await markOutline();}draftNotes=null;}
   catch(error){busy=false;if(error.code==='revision_conflict'){try{project=(await client.api('/projects/'+encodeURIComponent(project.id))).item;}catch{}}draftNotes=notes;render();fail(error.message||'Your notes couldn’t be saved. Try again.');return;}
  }else{if(action==='check'&&draft.saving)await draft.saving;busy=true;render();}
  try{
   const response=await client.api('/projects/'+encodeURIComponent(project.id)+'/run',{method:'POST',body:{revision:project.revision,action,requestId:crypto.randomUUID()}});
   project=response.item;results[action]=response.item.artifact;results[action].changed=false;if(action==='outline')notesOpen=false;
  }catch(error){
   if(error.code==='revision_conflict'){try{project=(await client.api('/projects/'+encodeURIComponent(project.id))).item;}catch{}}
   fail(error.message||'The coach couldn’t finish. Your assignment is saved. Try again.');
  }finally{busy=false;render();}
 }

 // Unsaved notes survive switching steps on this page (memory only, never browser storage).
 $('assignment-panel').addEventListener('input',event=>{
  if(event.target.id==='unstuck-answer')unstuck.answer=event.target.value;
  if(event.target.id==='assignment-notes')draftNotes=event.target.value;
  if(event.target.id==='assignment-draft'){const was=dirty();draft.text=event.target.value;draft.message='';updateMeta(was!==dirty());scheduleAutosave();}
 });
 $('assignment-panel').addEventListener('paste',event=>{if(event.target.id==='assignment-draft'&&draft.origin!=='uploaded'&&(event.clipboardData?.getData('text')||'').trim().length>=40)draft.origin='pasted';});
 $('assignment-panel').addEventListener('change',event=>{
  if(event.target.id==='unstuck-photo'&&event.target.files[0]){const file=event.target.files[0];const text=$('unstuck-problem');if(text)unstuck.problem=text.value.trim();const choice=document.querySelector('input[name="unstuck-graded"]:checked');if(choice)unstuck.graded=choice.value==='graded';clearError();void photoData(file).then(photo=>{unstuck.photo=photo;render();}).catch(error=>fail(error.message||'This photo couldn’t be read.'));return;}if(event.target.id==='assignment-import'&&event.target.files[0])void importDocx(event.target.files[0]);});
 addEventListener('beforeunload',event=>{if(dirty()||draft.saving){event.preventDefault();event.returnValue='';}});
 $('assignment-panel').addEventListener('toggle',event=>{if(event.target.matches?.('[data-notes]'))notesOpen=event.target.open;if(event.target.id==='assignment-versions')draft.versionsOpen=event.target.open;},true);
 // Due date: the student's own date, saved to the assignment. Stored as local end of day (epoch ms).
 let dueEditing=false,dueSaving=false;
 const pad2=value=>String(value).padStart(2,'0');
 const dateValue=time=>{const d=new Date(time);return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());};
 function dueLabel(time){
  const today=new Date();today.setHours(0,0,0,0);const day=new Date(time);day.setHours(0,0,0,0);const diff=Math.round((day-today)/86400000);
  const date=new Date(time).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  return diff===0?'Due today':diff===1?'Due tomorrow':diff<0?'Was due '+date:'Due '+date;
 }
 function renderDue(){
  const box=$('assignment-due');if(!project){box.hidden=true;return;}
  box.hidden=false;
  if(dueEditing){
   box.innerHTML='<form id="assignment-due-form" class="assignment-due-form"><label class="assignment-label" for="assignment-due-date">Due date</label><div class="assignment-due-row"><input id="assignment-due-date" type="date" required value="'+(project.dueAt?dateValue(project.dueAt):'')+'"><button type="submit" class="ds-btn ds-btn-secondary"'+(dueSaving?' disabled':'')+'>Save date</button></div><div class="assignment-due-links">'+(project.dueAt?'<button type="button" class="assignment-link" data-due-clear>Remove date</button>':'')+'<button type="button" class="assignment-link" data-due-cancel>Cancel</button></div></form>';
   return;
  }
  box.innerHTML=project.dueAt?'<span class="assignment-due-date'+(new Date(project.dueAt)<new Date(new Date().setHours(0,0,0,0))?' is-late':'')+'">'+esc(dueLabel(project.dueAt))+'</span> <button type="button" class="assignment-link" data-due-edit>Change</button>':'<button type="button" class="assignment-link" data-due-edit>Add a due date</button>';
 }
 async function saveDue(dueAt){
  if(dueSaving)return;dueSaving=true;clearError();renderDue();
  try{project=(await client.api('/projects/'+encodeURIComponent(project.id)+'/schedule',{method:'PATCH',body:{revision:project.revision,dueAt}})).item;dueEditing=false;}
  catch(error){fail(error.code==='revision_conflict'?'This assignment changed in another tab. Reload the page, then set the date again.':error.code==='run_in_progress'?'Wait for the current step to finish, then set the date.':error.message||'The due date couldn’t be saved.');}
  finally{dueSaving=false;renderDue();if(!dueEditing)$('assignment-due').querySelector('[data-due-edit]')?.focus();}
 }
 $('assignment-due').addEventListener('click',event=>{
  if(event.target.closest('[data-due-edit]')){dueEditing=true;renderDue();$('assignment-due-date')?.focus();}
  else if(event.target.closest('[data-due-cancel]')){dueEditing=false;renderDue();$('assignment-due').querySelector('[data-due-edit]')?.focus();}
  else if(event.target.closest('[data-due-clear]'))void saveDue(null);
 });
 $('assignment-due').addEventListener('submit',event=>{
  event.preventDefault();const value=$('assignment-due-date').value,match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!match){fail('Choose a due date.');$('assignment-due-date').focus();return;}
  const time=new Date(Number(match[1]),Number(match[2])-1,Number(match[3]),23,59,59).getTime();
  if(!(time>=946684800000&&time<=4102444800000)){fail('Choose a due date between 2000 and 2099.');return;}
  void saveDue(time);
 });

 $('assignment-steps').addEventListener('click',event=>{const button=event.target.closest('[data-step]');if(button&&!busy)go(button.dataset.step);});
 $('assignment-panel').addEventListener('click',event=>{
  const action=event.target.closest('[data-action]');if(action){if(action.closest('[data-notes]'))notesOpen=true;runCoach(action.dataset.action);return;}
  const step=event.target.closest('[data-step-go]');if(step){go(step.dataset.stepGo);return;}
  const help=event.target.closest('[data-unstuck]');if(help){void runUnstuck(help.dataset.unstuck);return;}
  if(event.target.closest('[data-unstuck-new]')){clearError();Object.assign(unstuck,{problem:'',photo:null,items:[],answer:''});go('work');$('unstuck-problem')?.focus();return;}
  const fix=event.target.closest('[data-fix]');if(fix){void showInDraft(Number(fix.dataset.fix));return;}
  if(event.target.closest('[data-save-version]')){clearError();void saveVersion();return;}
  const version=event.target.closest('[data-open-version]');if(version){void openVersion(version.dataset.openVersion);return;}
  if(event.target.closest('[data-write-check]')){clearError();if(!draft.text.trim()&&!draft.versions.length){fail('Write or import your draft first.');$('assignment-draft')?.focus();return;}void saveVersion({quiet:true}).then(ok=>{if(ok!==false)go('check');});}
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
   renderDue();
   await loadResults();
   const requested=params.get('step');current=steps().some(step=>step.id===requested)?requested:suggested();
   render();
  }catch(error){fail(error.status===404?'This assignment isn’t in your account. Open it from This week.':error.message||'This assignment couldn’t open. Your work is saved.');}
 })();
}());
