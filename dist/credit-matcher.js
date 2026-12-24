/* Public credit matcher UI. Rankings use the published index only. */
(function(root){
 'use strict';
 const Matcher=root.DegreeCreditMatcher,Progress=root.DegreePlanProgress;
 const SELECT_KEY='degreesteps-credit-matcher-v1';
 const HANDOFF_KEY='degreesteps-credit-matcher-handoff-v1';
 const PAGE=24;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
 const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
 const range=(value,format)=>!value?'Unavailable':value.min===value.max?format(value.min):format(value.min)+'–'+format(value.max);

 function store(){try{return root.localStorage;}catch{return null;}}
 function readSelected(){
  try{
   const raw=store()?.getItem(SELECT_KEY);if(!raw)return[];
   const value=JSON.parse(raw);
   return Array.isArray(value?.selected)?value.selected.filter(id=>typeof id==='string'&&id):[];
  }catch{return[];}
 }
 function writeSelected(selected){
  try{store()?.setItem(SELECT_KEY,JSON.stringify({v:1,selected:[...selected],updatedAt:Date.now()}));}catch{}
 }
 function writeHandoff(slug,ids){
  try{store()?.setItem(HANDOFF_KEY,JSON.stringify({v:1,slug,ids:[...ids],savedAt:Date.now()}));}catch{}
 }

 function formatTime(time){
  if(!time)return'Remaining time estimate unavailable';
  if(time.totalMonths)return'About '+range(time.totalMonths,number)+' months left';
  return'About '+range(time.outsideMonths,number)+' months outside + '+range(time.universityTerms,number)+' '+(time.termLabel||'terms')+' left';
 }
 function formatCost(cost){
  if(!cost?.knownRange)return'Remaining cost estimate unavailable';
  return(cost.partial?'Known remaining ':'Remaining ')+range(cost.knownRange,money);
 }

 function mount(){
  const doc=root.document,page=doc.querySelector('[data-credit-matcher]');
  if(!page||!Matcher)return;
  const courseBox=page.querySelector('[data-matcher-courses]');
  const empty=page.querySelector('[data-matcher-course-empty]');
  const selectedNote=page.querySelector('[data-matcher-selected]');
  const countNote=page.querySelector('[data-matcher-count]');
  const schoolBox=page.querySelector('[data-matcher-schools]');
  const planBox=page.querySelector('[data-matcher-plans]');
  const more=page.querySelector('[data-matcher-more]');
  const search=page.querySelector('[data-matcher-search]');
  const subject=page.querySelector('[data-matcher-subject]');
  const jump=page.querySelector('[data-matcher-jump]');
  const jumpLabel=page.querySelector('[data-matcher-jump-label]');
  let index=null,selected=new Set(readSelected()),provider='',shown=PAGE;

  function visibleCourses(){
   return Matcher.filterCourses(index.courses,search.value,provider);
  }
  function renderCourses(){
   const rows=visibleCourses();
   empty.hidden=rows.length>0;
   courseBox.innerHTML=rows.map(course=>{
    const checked=selected.has(course.id)?' checked':'';
    const code=course.code?' · '+esc(course.code):'';
    return'<label class="matcher-course"><input type="checkbox" data-matcher-course="'+esc(course.id)+'"'+checked+'><span><strong>'+esc(course.title)+'</strong><small>'+esc(course.provider)+code+'</small></span></label>';
   }).join('');
  }
  function courseLabel(id){
   const course=index.courses.find(item=>item.id===id);
   return course?course.provider+' '+(course.code||course.title):id;
  }
  function renderResults(){
   const chosen=[...selected];
   selectedNote.textContent=chosen.length?chosen.length+' course'+(chosen.length===1?'':'s')+' selected.':'No courses selected yet.';
   const meterFill=page.querySelector('[data-matcher-meter-fill]'),meterLabel=page.querySelector('[data-matcher-meter-label]');
   const meterMax=Math.max(12,chosen.length);
   if(meterFill)meterFill.style.width=Math.min(100,Math.round(chosen.length/meterMax*100))+'%';
   if(meterLabel)meterLabel.textContent=chosen.length+' course'+(chosen.length===1?'':'s')+' selected';
   if(jump)jump.hidden=chosen.length<1;
   if(jumpLabel)jumpLabel.textContent=chosen.length+' course'+(chosen.length===1?'':'s')+' selected';
   if(!chosen.length){
    countNote.textContent='Select a course to rank published plans.';
    schoolBox.innerHTML='';planBox.innerHTML='';more.hidden=true;return;
   }
   const rows=Matcher.rankPlans(index,chosen,{subject:subject.value,matchedOnly:true,Progress});
   const schools=Matcher.schoolLeaders(rows);
   countNote.textContent=rows.length?rows.length+' published plan'+(rows.length===1?'':'s')+' list at least one of your courses.':'No published plan lists a verified or conditional match for the selected courses.';
   schoolBox.innerHTML=schools.length?'<h3 class="matcher-subhead">Schools with the most verified credit</h3><ol class="matcher-school-list">'+schools.map(row=>'<li><strong>'+esc(row.plan.school)+'</strong> · '+number(row.verifiedCredits)+' verified '+esc(row.plan.unit)+' on <a href="'+esc(row.plan.path)+'">'+esc(row.plan.shortTitle)+'</a></li>').join('')+'</ol>':'';
   const visible=rows.slice(0,shown);
   planBox.innerHTML=visible.map(row=>planCard(row)).join('');
   more.hidden=rows.length<=shown;
  }
  function planCard(row){
   const plan=row.plan,matched=row.matched;
   const verified=matched.verified.map(item=>'<li>'+esc(item.provider+' '+(item.code||item.title))+' → '+esc(item.requirementTitle)+(item.requirementCode?' ('+esc(item.requirementCode)+')':'')+' · '+number(item.credits)+' '+esc(plan.unit)+'</li>').join('');
   const conditional=matched.conditional.map(item=>'<li>'+esc(item.provider+' '+(item.code||item.title))+' → '+esc(item.requirementTitle)+' · conditional listing</li>').join('');
   const href=plan.path+'?from=credit-matcher';
   return'<article class="matcher-card">'
    +'<p class="matcher-card-school">'+esc(plan.school)+' · '+esc(plan.format)+'</p>'
    +'<h3><a href="'+esc(plan.path)+'">'+esc(plan.shortTitle)+'</a></h3>'
    +'<dl class="matcher-stats">'
    +'<div><dt>Verified credits matched</dt><dd>'+number(matched.verifiedCredits)+' of '+number(plan.total)+' '+esc(plan.unit)+'</dd></div>'
    +'<div><dt>Requirements matched</dt><dd>'+matched.verifiedCount+' verified'+(matched.conditionalCount?' · '+matched.conditionalCount+' conditional':'')+'</dd></div>'
    +'<div><dt>Credits remaining</dt><dd>'+number(row.remainingCredits)+' '+esc(plan.unit)+'</dd></div>'
    +'<div><dt>Estimated remaining cost</dt><dd>'+esc(formatCost(row.remaining.cost))+'</dd></div>'
    +'<div><dt>Estimated remaining time</dt><dd>'+esc(formatTime(row.remaining.time))+'</dd></div>'
    +'</dl>'
    +(verified?'<details class="matcher-accepted"><summary>Courses accepted on this plan</summary><ul>'+verified+'</ul></details>':'')
    +(conditional?'<details class="matcher-accepted"><summary>Conditional listings</summary><ul>'+conditional+'</ul></details>':'')
    +(plan.cutoff?'<p class="matcher-caveat">'+esc(plan.cutoff)+'</p>':'')
    +(plan.schoolCaveat?'<p class="matcher-caveat">'+esc(plan.schoolCaveat)+'</p>':'')
    +(plan.transferLimit?'<p class="matcher-caveat">Published transfer limit: '+esc(plan.transferLimit)+' '+esc(plan.unit)+'.</p>':'')
    +'<p class="matcher-card-actions"><a class="site-button" href="'+esc(href)+'" data-matcher-open="'+esc(plan.slug)+'" data-matcher-ids="'+esc(matched.completedIds.join(' '))+'">Open plan with my credits</a> <a class="text-link" href="'+esc(plan.path)+'">View degree plan</a></p>'
    +'</article>';
  }
  function refresh(){writeSelected(selected);renderCourses();renderResults();}

  page.addEventListener('change',event=>{
   const input=event.target.closest('[data-matcher-course]');
   if(!input)return;
   if(input.checked)selected.add(input.getAttribute('data-matcher-course'));
   else selected.delete(input.getAttribute('data-matcher-course'));
   shown=PAGE;refresh();
  });
  page.addEventListener('click',event=>{
   const tab=event.target.closest('[data-matcher-provider]');
   if(tab){
    provider=tab.getAttribute('data-matcher-provider')||'';
    for(const button of page.querySelectorAll('[data-matcher-provider]'))button.setAttribute('aria-pressed',button===tab?'true':'false');
    renderCourses();return;
   }
   const open=event.target.closest('[data-matcher-open]');
   if(open){
    writeHandoff(open.getAttribute('data-matcher-open'),String(open.getAttribute('data-matcher-ids')||'').split(' ').filter(Boolean));
   }
  });
  search.addEventListener('input',()=>renderCourses());
  subject.addEventListener('change',()=>{shown=PAGE;renderResults();});
  more.addEventListener('click',()=>{shown+=PAGE;renderResults();});

  fetch('/data/credit-matcher.json',{credentials:'same-origin'}).then(response=>{
   if(!response.ok)throw Error('The matcher index could not load.');
   return response.json();
  }).then(data=>{
   if(!Matcher.validIndex(data))throw Error('The matcher index is unavailable.');
   index=Matcher.expandIndex(data);
   selected=new Set([...selected].filter(id=>index.courses.some(course=>course.id===id)));
   refresh();
  }).catch(error=>{
   countNote.textContent=error.message||'The matcher could not load.';
  });
 }

 if(root.document){
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',mount);
  else mount();
 }
}(typeof globalThis!=='undefined'?globalThis:this));
