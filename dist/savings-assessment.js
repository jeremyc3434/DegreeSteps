/* The questionnaire and results live only in this dialog. No transcript, account,
 * persisted profile or answers in URLs. All calculations use the reviewed index. */
import './savings-assessment-engine.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const prices=range=>range.min===range.max?dollars.format(range.min):dollars.format(range.min)+'–'+dollars.format(range.max);
const options=(items,selected)=>items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
const measure=event=>window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event}}));
const displayMode=plan=>plan.modality==='campus'?'On campus':'Online';
const shortDate=stamp=>new Date(stamp+'T00:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
const css=document.createElement('link');
css.rel='stylesheet';
css.href='/savings-assessment.css';
document.head.append(css);
let loaded;

function questionForm(data,anchor){
  const schools=[...new Set(data.plans.map(plan=>plan.school))].sort();
  const school=schools.find(name=>document.querySelector('.sl-hero h1,main .page-intro h1')?.textContent.trim()===name);
  return `<h2 id="savings-title" tabindex="-1">What could you save?</h2>
    <p class="sa-intro">Compare the cost of taking every course at your university with a plan that uses transfer courses.</p>
    ${anchor?'<p class="sa-context">Starting with <strong>'+esc(anchor.school)+' · '+esc(anchor.title)+'</strong></p>':''}
    <form id="savings-form" autocomplete="off">
      <label for="sa-subject">What do you want to study?</label>
      <select id="sa-subject" name="subject">${options([['','Explore all subjects'],...Object.entries(data.subjects)],anchor?.subjects[0])}</select>
      <label for="sa-credits">How many semester credits have you earned?</label>
      <input id="sa-credits" name="credits" type="number" inputmode="decimal" min="0" max="180" step="any" placeholder="e.g. 45" aria-describedby="sa-credits-help">
      <small id="sa-credits-help">A rough count works. Leave blank if you’re unsure or use other units.</small>
      <fieldset><legend>Where would you like to study?</legend>
        <div class="sa-choices">${[['either','Either'],['online','Online'],['campus','On campus']].map(([id,name])=>
          '<label><input type="radio" name="modality" value="'+id+'"'+(id===(anchor?.modality||'either')?' checked':'')+'><span>'+name+'</span></label>').join('')}</div>
      </fieldset>
      <details${school?' open':''}><summary>School and degree level</summary>
        <label for="sa-school">School</label>
        <select id="sa-school" name="school">${options([['','All schools'],...schools.map(name=>[name,name])],school)}</select>
        <label for="sa-level">Degree level</label>
        <select id="sa-level" name="level">${options([['either','All undergraduate degrees'],['bachelor','Bachelor’s'],['associate','Associate']],anchor?.level)}</select>
      </details>
      <button class="sa-main" type="submit">Show my options <span aria-hidden="true">→</span></button>
      <small>Free, no sign-in. Your answers stay in this window.</small>
    </form>`;
}

function overlapNote(plan,credits){
  if(!credits)return '';
  if(plan.creditSystem!=='semester')return '<p class="sa-note">This degree uses '+esc(plan.unitLabel)+'. Match your courses individually to see how your semester credits could apply.</p>';
  if(!plan.overlap)return '<p class="sa-note">No outside courses are mapped for this route. A course review can help you check your existing credits.</p>';
  const {matched,remainingOutside,remainingTotal}=plan.overlap;
  const phrase=matched===credits?'all '+credits:matched+' of your '+credits;
  return '<p class="sa-note"><strong>If '+phrase+' credits fit the outside courses</strong>, you could have '+remainingTotal+' credits left, including '+remainingOutside+' outside the university. Match your actual courses before counting them.</p>';
}

function resultCard(plan,credits){
  const sources=plan.sources.filter(s=>/^https:\/\//.test(s.url));
  const priced=plan.estimate&&!plan.estimate.partial;
  const baseline=plan.estimate?prices(plan.estimate):'Full cost unavailable';
  const missing=plan.caveats.find(note=>note.startsWith('Partial estimate.'));
  const requiredReview=plan.caveats.find(note=>note.includes('assumes the university accepts'));
  const otherNotes=plan.caveats.filter(note=>note!==missing&&note!==requiredReview);
  const heading=plan.savings?'Estimated savings before aid':plan.estimate?.partial?'Known costs only, before aid':'Estimated cost before aid';
  return `<div class="sa-result">
    <p class="sa-school">${esc(plan.school)} · ${displayMode(plan)}</p>
    <h3 tabindex="-1">${esc(plan.title)}</h3>
    <div class="sa-cost${priced?'':' sa-partial'}">
      <div>${heading}</div>
      <strong>${plan.savings?prices(plan.savings):baseline}</strong>
      ${plan.savings?`<p>At the same study pace</p><dl>
      <div><dt>All courses at the university</dt><dd>${prices(plan.fullCost)}</dd></div>
      <div><dt>With outside courses</dt><dd>${baseline}</dd></div></dl>`:
      !priced?'<p>'+esc(missing||'Some costs are missing.')+' We’ve left the savings estimate out.</p>':'<p>This plan has no comparable university-only price.</p>'}
      ${requiredReview?'<p><b>'+esc(requiredReview)+'</b></p>':''}
      <small>${plan.outside&&!requiredReview?'Assumes your school accepts the proposed transfers. ':''}Prior credits, aid and living expenses are excluded.</small>
    </div>
    <a class="sa-main" data-build-estimate href="${esc(plan.builder)}">Build this plan <span aria-hidden="true">→</span></a>
    <div class="sa-split"><div><b>${plan.outside}</b> outside</div><div><b>${plan.university}</b> at the university</div></div>
    <progress aria-label="Proposed outside ${esc(plan.unitLabel)}" value="${plan.outside}" max="${plan.total}"></progress>
    <div class="sa-unit">${plan.total} ${esc(plan.unitLabel)} in this degree</div>
    ${overlapNote(plan,credits)}
    ${plan.pace?'<p class="sa-pace"><b>Estimated pace</b> · '+esc(plan.pace)+'</p>':''}
    ${otherNotes.map(note=>'<p class="sa-caution">'+esc(note)+'</p>').join('')}
    <div class="sa-links"><a href="${esc(plan.page)}">Review courses</a><a href="/credits-worth.html">Match my completed courses</a></div>
    <details><summary>Sources and assumptions</summary>
      <p>Checked ${esc(shortDate(plan.checkedOn))}. Estimates use this route’s published tuition, pace and priced course options. Books, taxes, housing and unpriced charges can change your total. Your school decides what transfers.</p>
      <ul>${sources.map(s=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+'</a> · '+esc(shortDate(s.checkedOn))+'</li>').join('')}</ul>
    </details>
  </div>`;
}
function labelChoices(answers,choices){
  const changes={
    school:'Other schools',
    subject:'Other subjects',
    modality:answers.modality==='online'?'On campus':'Online',
    level:answers.level==='associate'?'Bachelor’s degrees':'Associate degrees'
  };
  return choices.map(choice=>({...choice,label:choice.changes.map(field=>changes[field]).join(' + ')}));
}
function alternativesView(data,answers,choices){
  const format={online:'Online',campus:'On campus'};
  const level={bachelor:'Bachelor’s',associate:'Associate'};
  const initial=[data.subjects[answers.subject],answers.school,level[answers.level],format[answers.modality]].filter(Boolean);
  return '<p class="sa-filters">'+initial.map(esc).join(' · ')+'</p>'+
    (choices.length?'<p>Which preferences would you change? We’ll keep the rest of your search the same.</p>'+
    '<div class="sa-alternatives">'+choices.map((choice,index)=>{
      const n=choice.plans.length;
      return '<button type="button" data-alternative="'+index+'"><span>'+esc(choice.label)+'</span>'+
        '<span>'+n+' plan'+(n===1?'':'s')+' <span aria-hidden="true">→</span></span></button>';
    }).join('')+'</div>':'<p>We don’t have a reviewed estimate for this combination. You can still explore the degree finder.</p>')+
    '<a class="sa-browse" href="/start.html">Explore more degrees</a>';
}
function mount(dialog,data,stage){
  const anchor=data.plans.find(plan=>plan.page===location.pathname);
  const body=dialog.querySelector('.sa-body');
  body.innerHTML='<div class="sa-questions">'+questionForm(data,anchor)+'</div><div class="sa-results" hidden></div>';
  const questions=body.querySelector('.sa-questions'),form=body.querySelector('form'),results=body.querySelector('.sa-results');
  const focus=node=>{dialog.scrollTop=0;node.focus({preventScroll:true});};
  const engine=window.DegreeSavingsAssessment;
  let matches=[],choices=[],credits=0;
  function selectPlan(index){
    const plan=matches[index];
    if(!plan)return;
    results.querySelector('.sa-current').innerHTML=resultCard(plan,credits);
    focus(results.querySelector('h3'));
  }
  function display(plans,alternative){
    matches=plans;
    const title=matches.length?matches.length+' matching plan'+(matches.length===1?'':'s'):'No reviewed match yet';
    results.innerHTML='<button type="button" class="sa-edit" data-edit-estimate>← Change answers</button>'+
      '<h2 id="sa-result-title" tabindex="-1">'+title+'</h2>';
    if(matches.length){
      stage('results');
      if(alternative){
        results.insertAdjacentHTML('beforeend','<div class="sa-revised"><span>'+esc(alternative.label)+'</span><button type="button" data-show-options>Other options</button></div>');
        measure('assessment_recovered');
      }
      if(matches.length>1)results.insertAdjacentHTML('beforeend','<label for="sa-compare">Compare another plan</label><select id="sa-compare">'+
        options(matches.map((p,i)=>[i,p.school+' · '+p.title+' · '+displayMode(p)]),0)+'</select>');
      results.insertAdjacentHTML('beforeend','<div class="sa-current">'+resultCard(matches[0],credits)+'</div>');
      measure('assessment_results');
    }else{
      stage('no-match');
      results.insertAdjacentHTML('beforeend',alternativesView(data,Object.fromEntries(new FormData(form)),choices));
    }
    questions.hidden=true;
    results.hidden=false;
    dialog.setAttribute('aria-labelledby','sa-result-title');
    focus(results.querySelector('h2'));
  }
  stage('form');
  focus(questions.querySelector('h2'));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const input={...Object.fromEntries(new FormData(form)),planId:anchor?.id};
    credits=Number(input.credits)||0;
    const plans=engine.assess(data,{...input,credits});
    choices=plans.length?[]:labelChoices(input,engine.alternatives(data,{...input,credits}));
    display(plans);
    if(!plans.length)measure('assessment_no_match');
  });
  results.addEventListener('change',event=>{
    if(event.target.id==='sa-compare')selectPlan(Number(event.target.value));
  });
  results.addEventListener('click',event=>{
    if(event.target.closest('[data-edit-estimate]')){
      stage('form');
      results.hidden=true;
      questions.hidden=false;
      dialog.setAttribute('aria-labelledby','savings-title');
      focus(form.elements.subject);
      return;
    }
    const button=event.target.closest('[data-alternative]');
    if(button){
      const choice=choices[Number(button.dataset.alternative)];
      if(choice)display(choice.plans,choice);
      return;
    }
    if(event.target.closest('[data-show-options]')){display([]);return;}
    const build=event.target.closest('[data-build-estimate]');
    if(!event.defaultPrevented && (build||event.target.closest('.sa-links a'))){
      stage('continued');
      measure(build?'assessment_plan_selected':'assessment_courses_opened');
    }
  });
}
export function openAssessment(action){
  if(document.getElementById('ds-savings'))return;
  const dialog=document.createElement('dialog');
  dialog.id='ds-savings';
  dialog.setAttribute('aria-labelledby','savings-title');
  dialog.innerHTML='<button type="button" class="sa-close" aria-label="Close estimate">×</button><div class="sa-body"></div>';
  document.body.append(dialog);
  // The phase is local to this dialog. A tab switch is not an exit. A no-match
  // or load error already has a dedicated counter and must not look like a close.
  let phase='loading';
  function exit(){
    if(phase==='form')measure('assessment_exit_form');
    if(phase==='results')measure('assessment_exit_results');
  }
  window.addEventListener('pagehide',exit);
  dialog.querySelector('.sa-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    window.removeEventListener('pagehide',exit);
    exit();
    dialog.remove();
    action.focus({preventScroll:true});
  };
  const body=dialog.querySelector('.sa-body');
  async function load(){
    phase='loading';
    body.innerHTML='<h2 id="savings-title" tabindex="-1" role="status">Loading reviewed plans…</h2>';
    try{
      loaded??=fetch('/data/savings-assessment.json',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
        .then(response=>{if(!response.ok)throw Error();return response.json();});
      const data=await loaded;
      if(!dialog.open)return;
      if(!window.DegreeSavingsAssessment.assess(data).length)throw Error();
      mount(dialog,data,value=>{phase=value;});
    }catch{
      loaded=null;
      if(!dialog.open)return;
      phase='unavailable';
      measure('assessment_unavailable');
      body.innerHTML='<h2 id="savings-title" role="alert">We couldn’t load estimates.</h2><button type="button" class="sa-main">Try again</button><a class="sa-browse" href="/degree-plans/">Browse degree plans</a>';
      const retry=body.querySelector('button');
      retry.onclick=load;
      retry.focus();
    }
  }
  dialog.showModal();
  measure('assessment_started');
  void load();
}
