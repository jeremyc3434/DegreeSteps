(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const track=(event,context='membership')=>{try{window.DegreeGrowth?.track(event,context);}catch{}};
  async function api(path,options={}){
    const headers={'Accept':'application/json',...(options.body?{'Content-Type':'application/json','X-Membership-Request':'1'}:{})};
    const response=await fetch(path,{credentials:'same-origin',headers,...options,body:options.body?JSON.stringify(options.body):undefined});
    const data=await response.json().catch(()=>({}));
    return{ok:response.ok,status:response.status,data};
  }
  async function status(){return api('/api/membership/status');}
  function setText(id,text){const node=$(id);if(node)node.textContent=text;}

  async function bootMembership(){
    const button=$('membership-checkout');if(!button)return;
    button.disabled=true;
    button.textContent='Checking membership…';
    const current=await status().catch(()=>({ok:false,data:{}}));
    const checkoutOpen=current.ok===true&&(current.data.checkoutAvailable===true||current.data.testMode===true);
    const note=document.getElementById('membership-checkout-note');
    if(current.data.entitled){
      setText('membership-status','Membership is active on this account.');
      button.hidden=true;
      if(note)note.textContent='Exam study tools are open on this account.';
    }else if(!checkoutOpen){
      setText('membership-status','Membership is coming soon. Degree-fit lookup and the diagnostic preview stay free.');
      button.textContent='Coming soon';
      button.disabled=true;
      if(note)note.textContent='Paid membership is not open yet. You can still check which exams fit your degree at no cost.';
    }else if(!current.data.signedIn){
      setText('membership-status','Sign in to start membership. Degree-fit lookup and the diagnostic preview stay free.');
      button.disabled=false;
      button.textContent='Start membership';
      if(note)note.textContent='Looking up exam fit stays free. Membership unlocks lessons and timed practice.';
    }else if(current.data.testMode){
      setText('membership-status','Preview checkout is available for signed-in test accounts. No live payment is taken.');
      button.disabled=false;
      button.textContent='Start membership';
      if(note)note.textContent='This preview lets you open member tools without a live charge.';
    }else{
      setText('membership-status','Membership is $9.99/month. Cancel anytime. The official exam fee is separate.');
      button.disabled=false;
      button.textContent='Start membership';
      if(note)note.textContent='Cancel anytime. DegreeSteps does not award college credit.';
    }
    button.addEventListener('click',async()=>{
      if(button.disabled)return;
      if(!current.data.signedIn){location.href='/account.html?returnTo='+encodeURIComponent('/membership/');return;}
      track('membership_checkout_started');
      const result=await api('/api/membership/checkout',{method:'POST',body:{productId:'degreesteps-membership',requestId:crypto.randomUUID()}});
      if(result.data.url){location.href=result.data.url;return;}
      setText('membership-status',result.data.error||'Checkout is not available. No payment was taken.');
    });
    const params=new URLSearchParams(location.search);
    if(params.get('membership')==='success'&&params.get('session_id')){
      const confirmed=await api('/api/membership/confirm',{method:'POST',body:{sessionId:params.get('session_id')}});
      setText('membership-status',confirmed.data.confirmed?'Membership is active.':'Checkout returned, but membership is not active yet. Refresh in a moment.');
    }
  }

  function renderQuestions(root,questions,name){
    root.innerHTML=questions.map((question,index)=>'<article class="clep-question"><fieldset><legend>'+(index+1)+'. '+question.prompt+'</legend>'+question.choices.map((choice,choiceIndex)=>'<label class="clep-choice"><input type="radio" name="'+name+'-'+question.id+'" value="'+choiceIndex+'"> <span>'+choice+'</span></label>').join('')+'</fieldset></article>').join('');
  }
  function readAnswers(questions,name){
    const answers={};
    for(const question of questions){const picked=document.querySelector('input[name="'+name+'-'+question.id+'"]:checked');if(picked)answers[question.id]=Number(picked.value);}
    return answers;
  }
  function scoreLocal(questions,answers){
    const topics={};
    let correct=0;
    for(const question of questions){
      topics[question.topic]??={correct:0,total:0};
      topics[question.topic].total++;
      if(answers[question.id]===question.answer){topics[question.topic].correct++;correct++;}
    }
    return{correct,total:questions.length,percent:questions.length?Math.round(correct/questions.length*100):0,topics};
  }

  async function loadCourse(){
    const response=await fetch('/data/clep-prep.json',{credentials:'omit'});
    return response.ok?response.json():null;
  }

  async function bootClepLanding(){
    const select=$('clep-plan-select');if(!select)return;
    const data=await loadCourse();if(!data)return;
    for(const plan of data.plans){const option=document.createElement('option');option.value=plan.id;option.textContent=plan.school+' · '+plan.title;select.append(option);}
    select.addEventListener('change',()=>{
      const plan=data.plans.find(item=>item.id===select.value);
      const box=$('clep-fit-result');
      if(!plan){box.textContent='';return;}
      box.innerHTML='<p><a href="'+plan.path+'">Open this degree plan</a></p><ul>'+plan.exams.map(exam=>'<li><strong>'+exam.title+'</strong>'+(exam.receivingCode||exam.receivingTitle?' · '+(exam.receivingCode||'')+' '+(exam.receivingTitle||''):'')+(exam.minScore!=null?' · published score '+exam.minScore:exam.typicalMinScore!=null?' · published typical score '+exam.typicalMinScore:'')+'</li>').join('')+'</ul>';
    });
    renderQuestions($('clep-diagnostic'),data.course.diagnostic,'diag');
    $('clep-score-diagnostic')?.addEventListener('click',()=>{
      const answers=readAnswers(data.course.diagnostic,'diag'),scored=scoreLocal(data.course.diagnostic,answers);
      const weak=Object.entries(scored.topics).filter(([,row])=>row.total&&row.correct/row.total<0.7).map(([id])=>id);
      $('clep-diagnostic-result').innerHTML='<p>Preview score: '+scored.correct+' of '+scored.total+' ('+scored.percent+'%).</p><ul>'+Object.entries(scored.topics).map(([id,row])=>'<li>'+id+': '+row.correct+'/'+row.total+'</li>').join('')+'</ul><p>'+(weak.length?'Focus next on: '+weak.join(', ')+'.':'No topic fell below 70% on this preview.')+'</p><p><a href="/clep-prep/college-composition-modular/">Open the full workspace</a></p>';
      track('clep_diagnostic_completed');
      localStorage.setItem('degreesteps-clep-progress-v1',JSON.stringify({diagnostic:scored,updatedAt:Date.now()}));
    });
  }

  async function bootClepWorkspace(){
    const lessons=$('clep-lessons');if(!lessons)return;
    const data=await loadCourse();if(!data)return;
    const current=await status().catch(()=>({ok:false,data:{}}));
    const entitled=current.data.entitled===true;
    const checkoutOpen=current.ok===true&&(current.data.checkoutAvailable===true||current.data.testMode===true);
    setText('clep-access',entitled?'Membership is active. Lessons and the timed practice exam are open.':checkoutOpen?'Lessons and the timed practice exam need the $9.99 membership. The diagnostic preview stays free.':'Membership is coming soon. Lessons stay closed until checkout opens. The diagnostic preview stays free.');
    const lockedCopy=checkoutOpen?'Join membership to open this lesson. <a href="/membership/">See membership</a>.':'Membership is coming soon. <a href="/membership/">See membership</a>.';
    lessons.innerHTML='<h2>Lessons</h2>'+data.course.lessons.map(lesson=>'<details class="membership-card"'+(entitled?'':'')+'><summary>'+lesson.title+'</summary>'+(entitled?'<ul>'+lesson.points.map(point=>'<li>'+point+'</li>').join('')+'</ul>':'<p>'+lockedCopy+'</p>')+'</details>').join('');
    let started=0,timer=null;
    $('clep-start-practice')?.addEventListener('click',()=>{
      if(!entitled){setText('clep-access','Timed practice exams need membership.');return;}
      started=Date.now();
      renderQuestions($('clep-practice-exam'),data.course.practiceExam.questions,'prac');
      const tick=()=>{const left=Math.max(0,data.course.practiceExam.minutes*60-Math.floor((Date.now()-started)/1000));const node=$('clep-practice-exam');if(node&&!node.querySelector('.clep-timer'))node.insertAdjacentHTML('afterbegin','<p class="clep-timer" id="clep-timer"></p>');setText('clep-timer','Time left: '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));if(left<=0)submit();};
      clearInterval(timer);timer=setInterval(tick,1000);tick();
      if(!$('clep-submit-practice'))$('clep-practice').insertAdjacentHTML('beforeend','<p><button type="button" class="site-button" id="clep-submit-practice">Submit practice exam</button></p>');
      $('clep-submit-practice').onclick=submit;
      track('clep_practice_attempted');
    });
    async function submit(){
      clearInterval(timer);
      const answers=readAnswers(data.course.practiceExam.questions,'prac'),scored=scoreLocal(data.course.practiceExam.questions,answers);
      const ready=scored.percent>=70&&Object.values(scored.topics).every(row=>!row.total||row.correct/row.total>=0.6);
      const explanations=data.course.practiceExam.questions.map(question=>'<details><summary>'+question.prompt+'</summary><p>'+(answers[question.id]===question.answer?'Correct. ':'Not yet. ')+question.explanation+'</p></details>').join('');
      $('clep-practice-result').innerHTML='<p>Practice score: '+scored.correct+' of '+scored.total+' ('+scored.percent+'%).</p><ul>'+Object.entries(scored.topics).map(([id,row])=>'<li>'+id+': '+row.correct+'/'+row.total+'</li>').join('')+'</ul><p>'+(ready?'Practice readiness line reached. This is not an official CLEP score.':'Keep reviewing weak topics before test day. This is not an official CLEP score.')+'</p>'+explanations;
      if(ready)track('clep_qualifying_ready');
      const progress={practice:scored,ready,updatedAt:Date.now()};
      localStorage.setItem('degreesteps-clep-progress-v1',JSON.stringify(progress));
      if(current.data.signedIn)await api('/api/membership/progress',{method:'POST',body:{exam:'CLEP-0041',progress}});
    }
  }

  function portfolioFromForm(){
    return{
      studentName:$('pla-name')?.value||'',
      program:$('pla-program')?.value||'',
      matriculated:$('pla-matriculated')?.checked===true,
      enrolled:$('pla-enrolled')?.checked===true,
      examOptionChecked:$('pla-exam')?.checked===true,
      evidence:[...document.querySelectorAll('.pla-evidence')].map(card=>({
        title:card.querySelector('[data-pla-title]')?.value||'',
        kind:card.querySelector('[data-pla-kind]')?.value||'',
        outcome:card.querySelector('[data-pla-outcome]')?.value||'',
        description:card.querySelector('[data-pla-description]')?.value||'',
        dates:card.querySelector('[data-pla-dates]')?.value||''
      }))
    };
  }
  function addEvidence(item={}){
    const card=document.createElement('article');card.className='pla-evidence';
    card.innerHTML='<label class="membership-field"><span>Evidence title</span><input data-pla-title maxlength="120" value="'+(item.title||'').replace(/"/g,'&quot;')+'"></label><label class="membership-field"><span>Type</span><select data-pla-kind><option>Work</option><option>Military</option><option>Training</option><option>MOOC</option><option>Other</option></select></label><label class="membership-field"><span>Course outcome this should show</span><input data-pla-outcome maxlength="200"></label><label class="membership-field"><span>What you did</span><textarea data-pla-description maxlength="800" rows="4"></textarea></label><label class="membership-field"><span>Dates</span><input data-pla-dates maxlength="80"></label>';
    if(item.kind)card.querySelector('[data-pla-kind]').value=item.kind;
    if(item.outcome)card.querySelector('[data-pla-outcome]').value=item.outcome;
    if(item.description)card.querySelector('[data-pla-description]').value=item.description;
    if(item.dates)card.querySelector('[data-pla-dates]').value=item.dates;
    $('pla-evidence').append(card);
  }
  async function bootPla(){
    if(!$('pla-export'))return;
    const current=await status();
    setText('pla-access',current.data.entitled?'Membership is active. You can export a packet.':'You can draft a packet here. Export needs the $9.99 membership.');
    const saved=JSON.parse(localStorage.getItem('degreesteps-pla-v1')||'null');
    if(saved){$('pla-name').value=saved.studentName||'';$('pla-program').value=saved.program||'';$('pla-matriculated').checked=!!saved.matriculated;$('pla-enrolled').checked=!!saved.enrolled;$('pla-exam').checked=!!saved.examOptionChecked;(saved.evidence||[]).forEach(addEvidence);}
    if(!$('pla-evidence').children.length)addEvidence();
    $('pla-add-evidence').addEventListener('click',()=>addEvidence());
    const persist=()=>localStorage.setItem('degreesteps-pla-v1',JSON.stringify(portfolioFromForm()));
    document.addEventListener('input',persist);
    $('pla-export').addEventListener('click',async()=>{
      persist();
      if(!current.data.entitled){setText('pla-access','Export needs membership. Drafting stays available.');return;}
      const exported=await api('/api/membership/pla/export',{method:'POST',body:{}});
      if(!exported.ok&&!current.data.testMode){setText('pla-access',exported.data.error||'Export needs membership.');return;}
      const portfolio=portfolioFromForm();
      const gaps=[];
      if(!portfolio.studentName)gaps.push('Add the name that should appear on the packet.');
      if(!portfolio.program)gaps.push('Name the UMPI program this packet is for.');
      if(!portfolio.matriculated)gaps.push('UMPI requires matriculation before Credit for Prior Learning.');
      if(!portfolio.enrolled)gaps.push('The catalog requires enrollment in at least one UMPI course.');
      if(!portfolio.examOptionChecked)gaps.push('Check CLEP, DSST or a challenge exam first when a test option is available.');
      portfolio.evidence.forEach((item,index)=>{if(!item.title||!item.outcome||!item.description)gaps.push('Evidence '+(index+1)+' is incomplete.');});
      $('pla-gaps').innerHTML=gaps.length?'<ul>'+gaps.map(gap=>'<li>'+gap+'</li>').join('')+'</ul>':'<p>No draft gaps were flagged. UMPI still decides eligibility and credit.</p>';
      const packet=$('pla-packet');packet.hidden=false;
      packet.innerHTML='<h2>Printable portfolio packet</h2><p><strong>'+portfolio.studentName+'</strong> · '+portfolio.program+'</p><ul>'+portfolio.evidence.map(item=>'<li><strong>'+item.title+'</strong> · '+item.kind+' · '+item.outcome+'<br>'+item.description+'</li>').join('')+'</ul><p>UMPI charges $50 per credit hour for portfolio assessment and processing. The school determines eligibility for formal assessment and awards credit.</p>';
      track('pla_packet_exported');
      if(current.data.signedIn)await api('/api/membership/pla',{method:'POST',body:{portfolio}});
      window.print();
    });
  }

  bootMembership();bootClepLanding();bootClepWorkspace();bootPla();
})();
