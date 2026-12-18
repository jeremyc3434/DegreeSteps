/* Build my plan: three steps (pick a degree, credits you have, your plan) and a 1-minute quiz.
 * Reads the same plan data and availability rules as the degree finder (programs.js). It writes nothing to
 * localStorage itself: the chosen plan opens through portal.html?usePlan=…, which saves it exactly as the finder does,
 * and the credits answer is carried as ?then= so the plan opens on the matching existing step. */
(function(){'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),norm=v=>String(v||'').toLowerCase();
const P=window.DegreeProgramOpportunities,params=new URLSearchParams(location.search);
const homeschoolSource=params.get('from')==='homeschool'||params.get('from')==='quiz'&&params.get('audience')==='homeschool';
const levels={associate:'Associate',bachelor:'Bachelor’s',master:'Master’s',doctorate:'Doctoral',specialist:'Specialist'};
const formats={online:'Online',campus:'On campus'};
// Short names students type for a school ("wgu", "snhu"). A query word matches a short name exactly, or the text as before.
const schoolAliases=[[/western governors/i,'wgu'],[/southern new hampshire/i,'snhu'],[/arizona state/i,'asu'],[/thomas edison state/i,'tesu'],[/maine at presque isle/i,'umpi'],[/arizona global campus/i,'uagc'],[/american public university/i,'apus apu amu'],[/columbia southern/i,'csu'],[/charter oak/i,'cosc'],[/grand canyon/i,'gcu'],[/old dominion/i,'odu'],[/massachusetts global/i,'umass'],[/california baptist/i,'cbu'],[/champlain college/i,'cco'],[/purdue (university )?global/i,'pg'],[/university of phoenix/i,'uopx'],[/liberty university/i,'lu']];
const aliasesFor=school=>schoolAliases.filter(([pattern])=>pattern.test(String(school||''))).map(([,short])=>short).join(' ');
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(v);
let catalog,rows=[],openIds=new Set(),index={plans:{},subjects:{}},limit=12;
const shortlist=new Map();
let reviewedIds=new Set(),searchRecorded=false;
let personalController=null,personalAvailable=false,personalEnabled=false,personalPending=false,personalComplete=false,personalScopeKey='',personalRevision=0,personalError='',personalChecked=0,personalTotal=0,personalResults=new Map();
const filterDefaults={q:'',school:'',subject:'',level:'',format:'',pace:'',billing:'',cbe:false,share:'',budget:'',sort:'outside',confirm:true};
const filters={...filterDefaults};
function syncFiltersDrawer(){const drawer=$('start-filters-drawer');if(!drawer||typeof window.matchMedia!=='function')return;const desktop=window.matchMedia('(min-width:1050px)');if(desktop.matches)drawer.open=true;if(!syncFiltersDrawer.bound){syncFiltersDrawer.bound=true;desktop.addEventListener?.('change',syncFiltersDrawer);}}
syncFiltersDrawer();
const paceLabels={'self-paced':'Self-paced',scheduled:'Term-based'},billingLabels={'per-credit':'Per credit',subscription:'Subscription','flat-term':'Flat price per term',annual:'Annual tuition'};
const purposes={any:'any-degree',grow:'career-growth',change:'change-career',licensed:'licensed-career'},priorities={cost:'cost',outside:'transfer',time:'speed'};
// The licensed careers DegreeSteps asks about, with the same names as the deeper questions (portal.js goalChoices).
const careers=[['teacher','Become a teacher'],['lawyer','Prepare for law'],['pilot','Become a pilot'],['health-professional','Enter a health profession']];
const careerGoals={teacher:'becoming a teacher',lawyer:'preparing for law',pilot:'becoming a pilot','health-professional':'entering a health profession'};
const quizIntent=params.get('from')==='quiz'?{
  purpose:Object.values(purposes).includes(params.get('purpose'))?params.get('purpose'):'',
  priority:['balanced','speed','cost','transfer'].includes(params.get('priority'))?params.get('priority'):'',
  career:params.get('purpose')==='licensed-career'&&careers.some(([id])=>id===params.get('career'))?params.get('career'):''
}:null;
// A licensed-career answer is kept: only plans researched for that career are shown, never general degrees as substitutes.
const licensedIntent=quizIntent?.purpose==='licensed-career';
const careerPlan=p=>Boolean(quizIntent?.career)&&Array.isArray(p.goals)&&p.goals.includes(quizIntent.career);
function intentParams(next){
  if(quizIntent&&(quizIntent.purpose||quizIntent.priority)){next.set('from','quiz');if(quizIntent.purpose)next.set('purpose',quizIntent.purpose);if(quizIntent.priority)next.set('priority',quizIntent.priority);if(quizIntent.career)next.set('career',quizIntent.career);}
  if(homeschoolSource)next.set(next.get('from')==='quiz'?'audience':'from','homeschool');
  return next;
}
function degreeParams(){const next=new URLSearchParams();for(const key of ['q','school','subject','level','format','pace','billing','share','budget'])if(filters[key])next.set(key,filters[key]);if(filters.cbe)next.set('cbe','1');if(personalAvailable)next.set('fit',personalEnabled?'1':'0');if(filters.sort!==filterDefaults.sort)next.set('sort',filters.sort);if(!filters.confirm)next.set('confirm','0');return intentParams(next);}
function creditsUrl(p){const next=degreeParams();next.set('step','credits');next.set('plan',p.id);return 'start.html?'+next;}

const info=p=>index.plans[p.id]||{tier:'reviewed',subjects:[]};
const needsConfirmation=p=>info(p).tier==='confirmation';
// Build only what the portal will open: openIds comes from DegreeProgramCatalog.openablePlanIds, the same rule the portal
// checks. Any other card gets the honest "Request this plan" action instead of a dead end.
const canBuild=p=>openIds.has(p.id);
const fit=p=>{const f=info(p).fit,edition=value=>String(value||'').replace(/[–—]/g,'-');return f&&f.modelId===p.modelId&&(!f.modality||(p.modalities||[]).includes(f.modality))&&(!p.catalog||edition(f.catalogYear)===edition(p.catalog))?f:P.fitFacts?.(p,P.schoolFor(catalog,p))||{};};
const money=v=>v>=10000?'$'+(Math.round(v/100)/10).toLocaleString('en-US')+'k':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
const costText=p=>{const e=info(p).estimate;return e&&Number.isFinite(e.min)&&Number.isFinite(e.max)?(e.min===e.max?money(e.min):money(e.min)+'–'+money(e.max)):'';};
const partialCost=p=>info(p).estimate?.partial===true;
const costLabel=p=>partialCost(p)?'Known charges so far':'Est. cost';
const costMissing=p=>partialCost(p)?((info(p).estimate.unpriced||[]).filter(name=>typeof name==='string'&&name.trim()).join(' and ')||'Some course')+' prices not included.':'';
const costRange=p=>{const e=info(p).estimate;return e&&Number.isFinite(e.min)&&Number.isFinite(e.max)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(e.min)+'–'+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(e.max):'';};
const months=p=>{const t=info(p).timing;if(!t||!t.outsideMonths||!t.universityTerms||!Number.isFinite(t.termMonths))return null;return t.outsideMonths.min+t.universityTerms.min*t.termMonths;};
const share=p=>{const s=info(p).start;return s&&s.total>0?s.outside/s.total:null;};
const unit=p=>fit(p).creditSystem==='competency-unit'||p.creditUnit==='competency-unit'?'units':fit(p).creditSystem==='quarter'||p.creditUnit==='quarter'?'quarter credits':'credits';

// Where "Build this plan" leads once step 2 is answered. A plan with a saved starting route opens directly;
// any other plan uses the finder's existing school/program link, which asks its own remaining questions.
function planUrl(p,then){
  if(info(p).start){const next=new URLSearchParams({usePlan:p.id});if(then)next.set('then',then);return 'portal.html?'+intentParams(next);}
  const format=p.modalities?.length===1?'&format='+encodeURIComponent(p.modalities[0]):'';
  const next=new URLSearchParams('school='+encodeURIComponent(p.school)+'&program='+encodeURIComponent(p.id)+'&level='+encodeURIComponent(p.level)+format);return 'portal.html?'+intentParams(next);
}

function matchesBasic(p,ignoreSchool=false){
  if(licensedIntent&&!careerPlan(p))return false;
  if(!ignoreSchool&&filters.school&&p.school!==filters.school)return false;
  if(filters.subject&&!(info(p).subjects||[]).includes(filters.subject))return false;
  if(filters.level&&p.level!==filters.level)return false;
  if(filters.format&&!(p.modalities||[]).includes(filters.format))return false;
  if(!filters.confirm&&needsConfirmation(p))return false;
  if(!P.fitsFilters(fit(p),{...(filters.cbe?{competencyBased:true}:{}),...(filters.pace?{selfPaced:filters.pace==='self-paced'}:{}),...(filters.billing?{billing:filters.billing}:{})}))return false;
  if(filters.share&&(share(p)===null||share(p)*100<Number(filters.share)))return false;
  if(filters.budget&&!personalEnabled){const e=info(p).estimate;if(!e||e.partial===true||!Number.isFinite(e.max)||e.max>Number(filters.budget))return false;}
  return matchesQuery(p);
}
function matchesQuery(p){
  const q=norm(filters.q).replace(/\bsports\b/g,'sport').trim();
  if(q){const hay=norm([p.school,p.title,levels[p.level],...(info(p).subjects||[]).map(id=>index.subjects[id]||id)].join(' ')).replace(/\bsports\b/g,'sport'),short=aliasesFor(p.school).split(' ').filter(Boolean);if(!q.split(/\s+/).every(word=>hay.includes(word)||short.includes(word)))return false;}
  return true;
}
const personalFor=p=>personalEnabled&&!personalPending?personalResults.get(p.id):null;
const personalReady=p=>{const result=personalFor(p);return result?.available===true&&result.eligible!==false&&result.summary?result:null;};
const personalRange=p=>{const value=personalReady(p)?.estimate,range=value?.costs?.knownRange;return value?.available===true&&range&&Number.isFinite(range.min)&&Number.isFinite(range.max)&&range.min>=0&&range.max>=range.min?{...range,partial:value.partial===true||value.status==='partial-range'}:null;};
function matches(p){if(!matchesBasic(p))return false;if(personalEnabled&&filters.budget&&personalComplete){const range=personalRange(p);return Boolean(range&&!range.partial&&range.max<=Number(filters.budget));}return true;}
function discoveryProfile(){return{field:filters.subject||'any',degreeLevel:filters.level||'unsure',modality:filters.format||'any',classroomImportance:filters.format==='campus'?'essential':'open'};}
// The three starting paths. "Use my courses" uploads first when the shared course list is empty, and ranks the
// degrees below by that list once it has courses, so nobody enters their courses twice.
function courseCount(){try{return window.DegreeMyCourses?.read().learning.length||0;}catch{return 0;}}
function pathStatus(){
  const card=$('start-path-courses'),note=$('start-path-courses-note'),count=courseCount(),label=count+' course'+(count===1?'':'s');if(!card||!note)return;
  card.href=personalAvailable?'#start-count':'import-courses.html?from=degrees';card.classList?.toggle('start-path-on',personalAvailable&&personalEnabled);
  note.textContent=personalAvailable?(personalEnabled?'Degrees below are ranked by your '+label+'.':'Rank the degrees below by your '+label+'.'):'Match your transcript or spreadsheet.';
}
function personalStatus(){
  $('start-personal-label').hidden=!personalAvailable;$('start-personal').checked=personalEnabled;$('start-sort-fit').hidden=!personalAvailable;
  $('start-personal-courses').hidden=!personalAvailable;$('start-personal-tools').hidden=!personalAvailable&&!personalError;
  pathStatus();
  const status=$('start-personal-status');status.setAttribute('aria-busy',String(personalPending));
  $('start-personal-retry').hidden=!personalError;
  status.textContent=personalError||(!personalEnabled?'':personalPending?'Matching your courses with '+personalTotal+' ready plans… '+personalChecked+' checked.':personalComplete?'Your courses checked against '+personalTotal+' ready plan'+(personalTotal===1?'':'s')+'. Finished and unfinished coursework stay separate.':'');
  const budget=$('start-budget').closest('label')?.querySelector('span');if(budget)budget.textContent=personalEnabled?'Remaining cost up to':'Estimated cost up to';
}
function queuePersonal(){
  if(!personalEnabled||!personalController){personalStatus();return;}
  const ready=new Set(DegreeProgramCatalog.publishedPlans(catalog).map(p=>p.id)),ids=rows.filter(matchesBasic).filter(p=>ready.has(p.id)).map(p=>p.id),profile=discoveryProfile(),key=JSON.stringify([ids,profile]);
  if(key===personalScopeKey){personalStatus();return;}
  personalController.cancel();const ticket=++personalRevision;personalScopeKey=key;personalResults=new Map();personalError='';personalChecked=0;personalTotal=ids.length;personalPending=ids.length>0;personalComplete=!ids.length;personalStatus();
  if(!ids.length)return;
  personalController.run(ids,{discoveryProfile:profile,onProgress:value=>{if(ticket!==personalRevision||!personalEnabled)return;personalChecked=value.checkedCount||0;personalStatus();}}).then(value=>{
    if(ticket!==personalRevision||!personalEnabled)return;personalResults=new Map(value.results.map(result=>[result.pathwayId,result]));personalChecked=value.checkedCount;personalPending=false;personalComplete=true;renderDegree();
  }).catch(error=>{if(ticket!==personalRevision||['superseded','disposed'].includes(error.code))return;if(error.code==='courses-changed'){refreshPersonal();return;}personalPending=false;personalComplete=false;personalError='Your course matches could not finish. Your saved courses and plan are unchanged.';personalStatus();renderDegree();});
}
function refreshPersonal(){
  if(!catalog||!personalController)return;personalController.cancel();++personalRevision;personalScopeKey='';personalResults=new Map();personalPending=false;personalComplete=false;personalError='';
  try{const wasAvailable=personalAvailable;personalAvailable=personalController.hasCourses();personalEnabled=personalAvailable&&(wasAvailable?personalEnabled:new URLSearchParams(location.search).get('fit')!=='0');if(!wasAvailable&&personalEnabled&&filters.sort===filterDefaults.sort&&!new URLSearchParams(location.search).has('sort'))filters.sort='fit';if(!personalAvailable&&filters.sort==='fit')filters.sort=filterDefaults.sort;}
  catch{personalAvailable=false;personalEnabled=false;personalError='Your course collection could not be reopened. Open My courses to continue.';}
  renderDegree();
}
function personalCard(p){
  const result=personalFor(p),value=personalReady(p),readyIds=new Set(DegreeProgramCatalog.publishedPlans(catalog).map(route=>route.id));
  if(!value)return '<div class="start-personal-card" data-personal-state="'+(personalPending&&readyIds.has(p.id)?'pending':'unavailable')+'"><p>'+(personalPending&&readyIds.has(p.id)?'Checking your courses…':result?.eligible===false?'This degree falls outside your saved goals or study preferences.':'Your courses have not been matched to this template.')+'</p></div>';
  const s=value.summary,f=s.fitBreakdown,u=s.creditSystem==='competency-unit'?'competency units':s.creditSystem==='quarter'?'quarter credits':'credits',range=personalRange(p),cost=range?(range.min===range.max?money(range.min):money(range.min)+'–'+money(range.max)):'Not available yet';
  return '<div class="start-personal-card" data-personal-state="ready"><p class="start-personal-earned"><strong data-personal-earned>'+esc(f.completedCredits)+'</strong> finished '+u+' fit</p>'
    +'<p class="start-personal-potential"><span data-personal-in-progress>'+esc(f.inProgressCredits)+'</span> in progress · <span data-personal-saved>'+esc(f.savedCredits)+'</span> saved'+(f.plannedCredits?' · <span data-personal-planned>'+esc(f.plannedCredits)+'</span> planned':'')+' <span>— potential matches</span></p>'
    +'<p class="start-college-work"><strong data-personal-university>'+esc(s.universityCreditsRemaining)+'</strong> '+u+' still at the university</p>'
    +'<div class="start-personal-cost" data-personal-cost'+(range?' data-estimate-min="'+range.min+'" data-estimate-max="'+range.max+'"':'')+'><span>'+(range?.partial?'Known remaining charges':'Est. remaining cost')+'</span><strong>'+esc(cost)+'</strong><small class="start-personal-scope">Before aid; living costs excluded.'+(range?.partial?' Some charges are not included.':'')+'</small></div>'
    +(f.needsReviewCount?'<p class="start-personal-review">'+esc(f.needsReviewCount)+' course'+(f.needsReviewCount===1?' has':'s have')+' no match in this plan yet.</p>':'')+'</div>';
}
function personalLink(p){const next=new URLSearchParams({from:'courses',degree:p.id});if(p.modalities?.length===1)next.set('format',p.modalities[0]);return'compare-plans.html?'+next;}
function sorted(list){
  const last=v=>v===null||v===undefined?Infinity:v;
  const personalOrder=personalEnabled&&personalComplete&&window.DegreeDiscoveryFit?new Map(window.DegreeDiscoveryFit.rank([...personalResults.values()],filters.sort==='time'?'time':filters.sort==='cost'?'cost':'collection').map((value,i)=>[value.pathwayId,i])):null;
  const by={
    fit:(a,b)=>(personalOrder?.get(a.id)??Infinity)-(personalOrder?.get(b.id)??Infinity),
    cost:(a,b)=>{
      if(personalEnabled&&personalComplete)return(personalOrder?.get(a.id)??Infinity)-(personalOrder?.get(b.id)??Infinity);
      const rank=p=>costText(p)?partialCost(p)?1:0:2;
      return rank(a)-rank(b)||last(info(a).estimate?.min)-last(info(b).estimate?.min);
    },
    // Give people something they can use immediately. Keep request-only
    // degrees reachable below buildable results, sorted by the same share.
    outside:(a,b)=>Number(canBuild(b))-Number(canBuild(a))||(share(b)??-1)-(share(a)??-1),
    time:(a,b)=>personalEnabled&&personalComplete?(personalOrder?.get(a.id)??Infinity)-(personalOrder?.get(b.id)??Infinity):last(months(a))-last(months(b)),
    az:(a,b)=>a.title.localeCompare(b.title)
  }[filters.sort]||(()=>0);
  return [...list].sort((a,b)=>by(a,b)||Number(needsConfirmation(a))-Number(needsConfirmation(b))||a.title.localeCompare(b.title)||a.school.localeCompare(b.school));
}
// A plan that opens while it needs school confirmation: say how many rows are unsettled and what to ask first.
function confirmNote(p){
  const entry=info(p),r=entry.rows,open=r?(r.choose||0)+(r.conditional||0)+(r.confirm||0):0;
  // A disclosed source conflict (the school's published sources give two transfer rules) is named plainly; nothing else is implied.
  if(entry.disclosedConflict===true)return '<p class="start-confirm-note" id="start-confirm-'+esc(p.id)+'"><strong>Two transfer rules to check with the school.</strong> Your plan quotes both; the estimate assumes no transfer.</p>';
  const detail=r&&open?esc(open+' of '+(open+(r.settled||0))+' courses to check with the school')+(r.settled?' · '+esc(r.settled+' settled'):''):'Some courses need checking with the school';
  return '<p class="start-confirm-note" id="start-confirm-'+esc(p.id)+'"><strong>'+detail+'.</strong> Each one is labelled in your plan.</p>';
}
// Head start: the share of this plan proposed through lower-cost outside courses (start.outside ÷ start.total), the same
// DegreeSteps measure the home page uses. One mark per credit: orange for outside courses, slate for the university.
function marksHTML(s,u){
  const total=Math.round(s.total),outside=Math.max(0,Math.min(total,Math.round(s.outside)));if(!(total>0)||total>400)return '';
  let cells='';for(let i=0;i<total;i++)cells+=i<outside?'<i class="o"></i>':'<i></i>';
  return '<div class="start-marks" role="img" style="--n:'+total+';--half:'+Math.ceil(total/2)+'" aria-label="'+esc(s.outside+' of '+s.total+' '+u+' can come from low-cost courses')+'">'+cells+'</div>';
}
function scoreHTML(p){
  const s=info(p).start;if(personalEnabled||!index.plans[p.id]||!s||!(s.total>0)||!(s.outside>=0)||s.outside>s.total)return '';
  return '<div class="start-score"><p class="start-score-label">Head start<sup><a href="#start-head-start-note">1<span class="start-sr"> (what head start means)</span></a></sup></p><p class="start-score-value"><strong>'+Math.round(s.outside/s.total*100)+'</strong><span>%</span></p>'+marksHTML(s,unit(p))+'</div>';
}
// Estimated time, only when the plan carries both ranges: months of outside courses, then university terms.
function timeText(p){
  const t=info(p).timing,o=t?.outsideMonths,u=t?.universityTerms,range=r=>r.min===r.max?String(r.min):r.min+'–'+r.max;
  if(!o||!u||!Number.isFinite(o.min)||!Number.isFinite(o.max)||!Number.isFinite(u.min)||!Number.isFinite(u.max))return '';
  const label=String(t.termLabel||'term').toLowerCase().trim(),plural=n=>n===1?'':'s';
  // Use the school's own term name when it is a plain word (semester, quarter); longer names become "term".
  const noun=/^(semester|quarter|trimester|term)$/.test(label)?label:'term';
  return range(o)+' month'+plural(o.max)+' of outside courses + '+range(u)+' university '+noun+plural(u.max);
}
function sourceLinks(f){
  const out=[],seen=new Set(),date=v=>{const d=v&&new Date(v+'T12:00:00Z');return d&&!isNaN(d)?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';};
  for(const [key,label] of [['billing','Tuition source'],['learning','Study format source']]){
    const src=f.sources?.[key],url=typeof src?.url==='string'?src.url:'';if(!/^https:\/\//i.test(url)||seen.has(url))continue;seen.add(url);
    out.push('<li><a href="'+esc(url)+'" rel="noopener" target="_blank">'+label+'</a>'+(date(src.checkedOn)?' · checked '+esc(date(src.checkedOn)):'')+'</li>');
  }
  return out.join('');
}
// Tuition, the time estimate and the sources fold into Details so the card leads with status, cost and the next step.
function moreHTML(p,f){
  const rows=[],time=timeText(p),sources=sourceLinks(f);
  if(f.billing&&f.tuitionLabel)rows.push('<div><dt>University tuition</dt><dd class="start-tuition">'+esc(f.tuitionLabel)+'</dd></div>');
  if(time)rows.push('<div><dt>Est. time</dt><dd>'+esc(time)+'</dd></div>');
  if(!rows.length&&!sources)return '';
  return '<details class="start-card-more"><summary>Details</summary>'+(rows.length?'<dl>'+rows.join('')+'</dl>':'')+(sources?'<ul class="start-sources">'+sources+'</ul>':'')+'<p class="start-card-fine">Estimates are before aid and exclude living costs.</p></details>';
}
const phoneMQ=typeof matchMedia==='function'?matchMedia('(max-width:640px)'):null;
const foldedOnce=new WeakSet();
function foldPhoneNotes(){if(!phoneMQ)return;for(const d of document.querySelectorAll('details[data-fold-phone]')){if(foldedOnce.has(d))continue;foldedOnce.add(d);d.open=!phoneMQ.matches;}}
if(phoneMQ?.addEventListener)phoneMQ.addEventListener('change',foldPhoneNotes);
// Use the existing comparison engine. Only public, reviewed degree IDs travel to it.
// Keep choices in this history entry so Back restores them without saving a plan.
function comparable(p){
  return p&&idOK(p.id)&&reviewedIds.has(p.id)&&canBuild(p)&&!needsConfirmation(p)&&(!licensedIntent||careerPlan(p));
}
function compareToggle(p){
  if(!comparable(p))return '';
  const selected=shortlist.has(p.id);
  return '<button class="start-compare-toggle" type="button" aria-controls="start-compare" data-compare-plan="'+esc(p.id)+'" aria-pressed="'+selected+'" aria-label="Compare '+esc(p.title)+' at '+esc(p.school)+'"'+(!selected&&shortlist.size===2?' disabled':'')+'>Compare</button>';
}
function renderShortlist(){
  const tray=$('start-compare'),link=$('start-compare-link'),ready=shortlist.size===2;
  tray.hidden=!shortlist.size;
  $('start-choices').innerHTML=[...shortlist.values()].map(p=>{
    const name=esc(p.title)+' at '+esc(p.school);
    return '<button type="button" data-compare-remove="'+esc(p.id)+'" aria-label="Remove '+name+' from comparison" title="'+name+'"><span><strong>'+esc(p.title)+'</strong><small>'+esc(p.school)+'</small></span><span aria-hidden="true">×</span></button>';
  }).join('');
  $('start-compare-hint').hidden=ready;
  $('start-compare-courses').hidden=!ready||!courseCount();
  const target=new URLSearchParams({from:'courses'});
  if(ready)for(const id of shortlist.keys())target.append('degree',id);
  link.hidden=!ready;
  link.href=$('start-help-compare').href='compare-plans.html?'+target;
  $('start-compare-status').textContent=ready?'Two degrees selected. Compare both or remove one to change your selection.':shortlist.size?'One degree selected. Choose one more to compare.':'Comparison cleared.';
}
function toggleComparison(control,keyboard){
  const remove=control.dataset.compareRemove,id=remove||control.dataset.comparePlan;
  if(shortlist.has(id))shortlist.delete(id);
  else{
    const p=rows.find(row=>row.id===id);
    if(remove||shortlist.size===2||!comparable(p))return;
    shortlist.set(id,p);
  }
  // Do not replace the result cards. Preserve keyboard focus and open details.
  for(const toggle of $('start-results').querySelectorAll('[data-compare-plan]')){
    const selected=shortlist.has(toggle.dataset.comparePlan);
    toggle.setAttribute('aria-pressed',String(selected));
    toggle.disabled=!selected&&shortlist.size===2;
  }
  renderShortlist();syncUrl();
  if(keyboard&&shortlist.size===2)$('start-compare-link').focus({preventScroll:true});
  else if(remove)($('start-choices').querySelector('[data-compare-remove]')||document.querySelector('[data-compare-plan="'+id+'"]')||$('start-count')).focus({preventScroll:true});
}
function card(p){
  const s=info(p).start,cost=costText(p),fmt=(p.modalities||[]).map(m=>formats[m]||m).join(' · ');
  const f=fit(p),badges=[...new Set([f.competencyBased===true?'Competency-based (CBE)':'',f.selfPaced===true?'Self-paced':f.selfPaced===false?'Term-based':'',f.billing?f.billingLabel||billingLabels[f.billing]:'',...(f.requirements||[]).map(item=>item.label),...(P.requirementBadges?.(f)||[])].filter(Boolean))];
  const score=scoreHTML(p);
  return '<article class="start-card'+(score?' has-score':'')+'" data-plan="'+esc(p.id)+'">'+score+'<div class="start-card-main"><div class="start-card-head"><p class="start-school">'+esc(p.school)+(fmt?' · '+esc(fmt):'')+'</p><h2>'+esc(p.title)+'</h2>'
    +(needsConfirmation(p)?'<span class="start-badge">Needs school confirmation</span>':'')+'</div>'
    +(badges.length?'<ul class="start-fit-badges" aria-label="Program features">'+badges.map(label=>'<li>'+esc(label)+'</li>').join('')+'</ul>':'')
    +(personalEnabled?personalCard(p):'<div class="start-stats"><div class="start-stat"><span>'+costLabel(p)+'</span><strong'+(cost?' title="'+esc(costRange(p))+' before aid" aria-label="'+esc(costRange(p))+' before aid"':'')+'>'+(cost?esc(cost):'Ask the school')+'</strong>'+(partialCost(p)?'<small>'+esc(costMissing(p))+'</small>':cost?'<small>before aid</small>':'')+'</div>'
    +'<div class="start-stat start-stat-accent"><span>Low-cost '+unit(p)+'</span><strong>'+(s?s.outside+' of '+s.total:'—')+'</strong>'+(s?'<small class="start-college-work"><b>'+esc(s.university)+'</b> '+unit(p)+' at the university</small>':'')+'</div></div>')
    +(P.requirementsHTML?.(f,{compact:true})||'')
    +(canBuild(p)&&needsConfirmation(p)?confirmNote(p):'')
    +(canBuild(p)?'<div class="start-card-actions"><a class="start-card-cta" data-build-plan="'+esc(p.id)+'" href="'+esc(personalReady(p)?personalLink(p):creditsUrl(p))+'">'+(personalReady(p)?'Review my plan':'Build this plan')+'</a>'
    +(info(p).page?'<a class="start-text-link" href="'+esc(info(p).page)+'">See every course</a>':'')+'</div>'
    :'<details class="start-request-note" id="start-request-'+esc(p.id)+'" open data-fold-phone><summary><strong>Not ready to build yet.</strong></summary><p>'+esc(info(p).questions?.[0]||'Some of the school’s published rules for this plan are still being confirmed.')+'</p></details>'
    +'<div class="start-card-actions"><a class="start-secondary start-request" data-request-plan="'+esc(p.id)+'" aria-describedby="start-request-'+esc(p.id)+'" href="'+esc(DegreeProgramCatalog.planRequestHref(p))+'">Request this plan</a></div>')
    +'<div class="start-card-foot">'+moreHTML(p,f)+compareToggle(p)+'</div></div></article>';
}
// Help me choose with a licensed-career answer: plans researched for that career only, with the licensure caveat. When
// none exists yet the honest answer is a research request, not general degrees presented as a substitute.
function licensedHTML(list){
  const goal=careerGoals[quizIntent.career]||'',caveat='Licensed careers have requirements a general degree doesn’t meet on its own, such as a state-approved program, a licensing exam or a certificate.';
  if(list.length)return '<div class="start-licensed" data-licensed-career="'+esc(quizIntent.career)+'" role="note"><p><strong>Plans researched for '+esc(goal)+'.</strong> '+esc(caveat)+' Confirm the requirements with the school and your state’s licensing board.</p></div>'+list.slice(0,limit).map(card).join('');
  const quiz=degreeParams();quiz.delete('purpose');quiz.delete('career');quiz.set('step','quiz');
  return '<section class="start-licensed start-licensed-empty" data-licensed-career="'+esc(quizIntent.career||'unknown')+'" aria-labelledby="start-licensed-title"><h2 id="start-licensed-title">'+(goal?'We haven’t researched a plan for '+esc(goal)+' yet.':'Which licensed career are you working toward?')+'</h2>'
    +'<p>'+esc(caveat)+' So we don’t show general degrees as a substitute.</p>'
    +(goal?'<p>Send us the official page of a program you’re considering. We’ll check its requirements and transfer rules, then build a plan you can edit.</p><div class="start-card-actions"><a class="start-primary" data-licensed-request href="request-plan.html">Request research for a program</a><a class="start-text-link" href="start.html?'+esc(quiz)+'">Retake the quiz</a></div>':'<div class="start-card-actions"><a class="start-primary" href="start.html?'+esc(quiz)+'">Retake the quiz</a></div>')
    +'</section>';
}
function renderSchools(){
  const select=$('start-school');if(!select)return;
  const counts=new Map();
  for(const p of rows){if(!matchesBasic(p,true))continue;counts.set(p.school,(counts.get(p.school)||0)+1);}
  if(filters.school&&!counts.has(filters.school))counts.set(filters.school,0);
  const names=[...counts.keys()].sort((a,b)=>a.localeCompare(b));
  const chosen=filters.school;
  select.innerHTML='<option value="">All schools</option>'+names.map(name=>'<option value="'+esc(name)+'">'+esc(name)+' ('+counts.get(name)+')</option>').join('');
  select.value=names.includes(chosen)?chosen:'';
}
function chipGroup(id,name,options,current){
  const el=$(id);const legend=el.querySelector('legend').outerHTML;
  // The chips sit in their own row so only the row scrolls sideways on a phone; the legend stays put above it.
  el.innerHTML=legend+'<div class="start-chip-row">'+[['','All'],...options].map(([value,label])=>'<button type="button" class="start-chip" data-filter="'+name+'" data-value="'+esc(value)+'" aria-pressed="'+String(value===current)+'">'+esc(label)+'</button>').join('')+'</div>';
}
function renderDegree(){
  queuePersonal();
  const list=sorted(rows.filter(matches)),built=list.filter(canBuild).length,pending=list.filter(p=>canBuild(p)&&needsConfirmation(p)).length,blocked=list.length-built;
  // Plans that need school confirmation are buildable when only course rows are unsettled; the rest wait on a school rule.
  $('start-count').textContent=list.length?list.length+' degree'+(list.length===1?'':'s')+(pending||blocked?' · '+built+' ready to build'+(pending?' ('+pending+' need'+(pending===1?'s':'')+' school confirmation)':'')+(blocked?' · '+blocked+' not ready yet':''):''):filters.q.trim()?'No matches for “'+filters.q.trim()+'”. Try a school name or subject, or request this degree.':'No degrees match. Try fewer filters.';
  // If the search is good, give the student a way to keep it. Never
  // broaden a licensed career to general degree matches.
  const excluded=!licensedIntent&&!list.length&&filters.q.trim()?rows.filter(matchesQuery).length:0;
  if(excluded)$('start-count').textContent='Your filters hide '+excluded+' match'+(excluded===1?'':'es')+' for “'+filters.q.trim()+'”.';
  const retry=excluded?'<button type="button" class="start-primary" id="start-keep-search">Show matches without filters</button>':'<a class="start-primary" href="/request-plan.html">Request this degree</a>';
  $('start-results').innerHTML=licensedIntent?licensedHTML(list):list.slice(0,limit).map(card).join('')||
    (filters.q.trim()?'<div class="start-empty start-empty-search">'+retry+' <button type="button" class="start-text-link" id="start-clear-search">Clear search</button></div>':
      '<div class="start-empty start-empty-search"><button type="button" class="start-secondary" id="start-clear">Clear filters</button> <a href="request-plan.html">Build from a degree link</a></div>');
  if(!searchRecorded&&!homeschoolSource&&!quizIntent&&!$('start-step-degree').hidden&&list.length&&
    (filters.q.trim()||filters.school||filters.subject||filters.level||filters.format||filters.pace||filters.billing||filters.cbe||filters.share||filters.budget)){
    try{window.DegreeGrowth?.milestone?.('search');searchRecorded=true;}catch{/* Measurement never blocks planning. */}
  }
  // With no plan researched for the chosen career there is nothing to filter, so the filters and count step aside.
  // While a phone search has text, the three starting paths step aside so the matches sit near the search box (start.css).
  document.body?.classList?.toggle('start-searching',Boolean(filters.q.trim()));
  const licensedEmpty=licensedIntent&&!list.length;$('start-filters-drawer').hidden=licensedEmpty;$('start-filters').hidden=licensedEmpty;$('start-search-block').hidden=licensedEmpty;$('start-school-field').hidden=licensedEmpty;$('start-sort-row').hidden=licensedEmpty;$('start-active-filters').hidden=licensedEmpty;$('start-count').hidden=licensedEmpty;
  $('start-more').hidden=list.length<=limit;
  foldPhoneNotes();
  chipGroup('start-subjects','subject',Object.entries(index.subjects).filter(([id])=>rows.some(p=>(info(p).subjects||[]).includes(id))),filters.subject);
  chipGroup('start-levels','level',Object.entries(levels).filter(([id])=>rows.some(p=>p.level===id)),filters.level);
  chipGroup('start-formats','format',Object.entries(formats).filter(([id])=>rows.some(p=>(p.modalities||[]).includes(id))),filters.format);
  $('start-sort').value=filters.sort;$('start-confirm').checked=filters.confirm;
  for(const key of ['pace','billing','share','budget'])$('start-'+key).value=filters[key];$('start-cbe').checked=filters.cbe;
  renderSchools();
  const active=[['q',filters.q?'Search: '+filters.q:''],['school',filters.school],['subject',index.subjects[filters.subject]],['level',levels[filters.level]],['format',formats[filters.format]],['pace',paceLabels[filters.pace]],['billing',billingLabels[filters.billing]],['cbe',filters.cbe?'Competency-based (CBE)':''],['share',filters.share?'At least '+filters.share+'% transfer coursework':''],['budget',filters.budget?(personalEnabled?'Remaining cost up to ':'Estimated cost up to ')+money(Number(filters.budget)):''],['confirm',!filters.confirm?'Hide plans needing confirmation':'']].filter(([,label])=>label);
  $('start-active-filters').innerHTML=active.map(([key,label])=>'<button type="button" data-clear-filter="'+key+'" aria-label="Remove filter: '+esc(label)+'"><span>'+esc(label)+'</span><span aria-hidden="true">×</span></button>').join('')+(active.length>1?'<button type="button" data-clear-all>Clear filters</button>':'');
  // After Help me choose, phones lead with the results: the three starting paths and the long note step aside (start.css).
  $('start-step-degree')?.classList?.toggle?.('start-after-quiz',Boolean(quizIntent));
  const quizLink=degreeParams();quizLink.set('step','quiz');$('start-quiz-link').href='start.html?'+quizLink;
  // Help me choose, part 2: after the quiz, the deeper portal questions are one optional step away, carrying these answers.
  if(quizIntent){
    const more=new URLSearchParams({view:'preferences',from:'quiz'});for(const key of ['subject','level','format'])if(filters[key])more.set(key,filters[key]);if(quizIntent.purpose)more.set('purpose',quizIntent.purpose);if(quizIntent.priority)more.set('priority',quizIntent.priority);if(quizIntent.career)more.set('career',quizIntent.career);
    if(homeschoolSource)more.set('audience','homeschool');
    if($('start-quiz-more')){$('start-quiz-more-link').href='portal.html?'+more;$('start-quiz-more').hidden=licensedIntent&&!list.length;}
    // The always-visible "Answer more questions" link carries the same answers, so a licensed-career result with no researched plan
    // continues at the student's goal instead of starting over at "Earn a degree".
    if($('start-help-more'))$('start-help-more').href='portal.html?'+more;
  }else if(homeschoolSource&&$('start-help-more')){
    $('start-help-more').href='portal.html?view=preferences&from=homeschool';
  }
}
function syncUrl(){
  const next=degreeParams();
  history.replaceState({compare:[...shortlist.keys()]},'','start.html'+(next.toString()?'?'+next:''));
}
function show(step){
  for(const id of ['degree','credits','quiz'])$('start-step-'+id).hidden=id!==step;
  $('start-loading').hidden=true;
  const heading=$('start-'+step+'-title');if(heading&&document.activeElement!==document.body)heading.focus({preventScroll:true});
  window.scrollTo?.(0,0);
}

// Step 2: the plan is chosen; the credits answer decides which existing plan step opens first.
function openCredits(p){
  const s=info(p).start,cost=costText(p);
  $('start-picked').innerHTML='<strong>'+esc(p.title)+'</strong> · '+esc(p.school)+(cost?' · '+costLabel(p)+' '+esc(cost)+'<span class="screen-reader-only"> ('+esc(costRange(p))+')</span>':'')+(s?' · '+esc(s.outside+' of '+s.total)+' '+unit(p)+' for less':'')+(partialCost(p)?'<br><span>'+esc(costMissing(p))+'</span>':'');
  $('start-credits-back').href='start.html'+(degreeParams().toString()?'?'+degreeParams():'');
  $('start-credits-skip').href=planUrl(p,'later');
  $('start-military').href=planUrl(p,'military');
  // Courses already in My courses are used as they are: the student is not asked to enter them again.
  const count=courseCount(),have=$('start-prior-have');have.hidden=!count;$('start-credits-courses').hidden=!count;
  let records=[];try{records=window.DegreeMyCourses?.read().learning||[];}catch{}
  // "Starting fresh" would contradict finished or current courses the student has already recorded.
  $('start-prior-none').hidden=records.some(record=>['earned','in-progress'].includes(record.status));
  if(count){have.querySelector('input').checked=true;$('start-prior-have-note').textContent='We’ll check your '+count+' saved course'+(count===1?'':'s')+' against this degree.';$('start-credits-title').textContent='Your courses come with you';const label=(value,title,note)=>{const node=document.querySelector('input[name=prior][value="'+value+'"]')?.closest('label');if(node){node.querySelector('strong').textContent=title;node.querySelector('small').textContent=note;}};label('some','Add more by hand','Type them in on the next screen.');label('upload','Upload more courses','Add a transcript or spreadsheet and review it first.');$('start-credits-lede').textContent='Add more if you have them. You can change them any time.';}
  const form=$('start-credits-form');
  if(!info(p).start)$('start-credits-next').textContent='Continue';
  form.onchange=event=>{
    const choice=event.target.value;
    $('start-credits-next').textContent=!info(p).start?'Continue':choice==='some'?'Enter my courses':choice==='upload'?'Upload my courses':'See my plan';
  };
  // An unanswered question means add later. Only an explicit "No" means zero credits.
  form.onsubmit=event=>{event.preventDefault();const choice=new FormData(event.target).get('prior');location.assign(planUrl(p,choice==='have'?'':['none','some','upload'].includes(choice)?choice:'later'));};
  document.title='Credits you have — DegreeSteps';
  show('credits');
}

// The 1-minute quiz: one question per card. It ends on step 1 with matching filters.
const quiz=[
  {id:'purpose',q:'Why do you want a degree?',options:[['any','A degree that opens doors'],['grow','Grow in my current career'],['change','Change careers'],['licensed','A licensed career (teacher, law, pilot, health)']]},
  {id:'level',q:'Which degree?',options:[['associate','Associate (about 2 years)'],['bachelor','Bachelor’s (about 4 years)'],['master','Master’s'],['','Not sure yet']]},
  {id:'subject',q:'What do you want to study?',options:[]},
  {id:'format',q:'How do you want to learn?',options:[['online','Online'],['campus','On campus'],['','Either']]},
  {id:'sort',q:'What matters most?',options:[['cost','Lowest cost'],['outside','Most credits for less'],['time','Finish sooner']]}
];
let quizAt=0;const answers={};
// A licensed-career answer replaces "What do you want to study?" with which career, so the quiz stays five questions.
const careerQuestion={id:'career',q:'Which licensed career?',options:careers};
const quizItem=()=>quiz[quizAt].id==='subject'&&answers.purpose==='licensed'?careerQuestion:quiz[quizAt];
function renderQuiz(){
  const item=quizItem();if(item.id==='subject')item.options=[...Object.entries(index.subjects).filter(([id])=>rows.some(p=>(info(p).subjects||[]).includes(id))),['','Not sure yet']];
  $('start-quiz-count').textContent='Question '+(quizAt+1)+' of '+quiz.length;
  $('start-quiz-back').hidden=quizAt===0;
  const note=item.id==='career'?'<p class="start-note" role="note">Licensed careers need more than a general degree, such as a state-approved program, an exam or a certificate. We show only plans researched for the career you choose.</p>':'';
  $('start-quiz-card').innerHTML='<h2 id="start-quiz-question">'+esc(item.q)+'</h2>'+note+'<div class="start-quiz-options" role="group" aria-labelledby="start-quiz-question">'+item.options.map(([value,label])=>'<button type="button" class="start-answer-button" data-quiz-answer="'+esc(value)+'">'+esc(label)+'</button>').join('')+'</div>';
}
function finishQuiz(){
  const licensed=answers.purpose==='licensed';
  const next=degreeParams();for(const key of ['level','subject','format'])if(answers[key]&&!(key==='subject'&&licensed))next.set(key,answers[key]);else next.delete(key);next.delete('career');if(licensed&&answers.career)next.set('career',answers.career);if(answers.sort&&answers.sort!==filterDefaults.sort)next.set('sort',answers.sort);else next.delete('sort');next.set('from','quiz');if(purposes[answers.purpose])next.set('purpose',purposes[answers.purpose]);if(priorities[answers.sort])next.set('priority',priorities[answers.sort]);
  if(homeschoolSource)next.set('audience','homeschool');
  location.assign('start.html?'+next);
}

document.addEventListener('click',event=>{
  const compare=event.target.closest?.('[data-compare-plan],[data-compare-remove]');
  if(compare){toggleComparison(compare,event.detail===0);return;}
  const clear=event.target.closest?.('[data-clear-filter],[data-clear-all]');
  if(clear){if(clear.hasAttribute('data-clear-all'))Object.assign(filters,filterDefaults);else filters[clear.dataset.clearFilter]=filterDefaults[clear.dataset.clearFilter];$('start-q').value=filters.q;limit=12;renderDegree();syncUrl();$('start-q').focus();return;}
  const chip=event.target.closest?.('[data-filter]');
  if(chip){filters[chip.dataset.filter]=chip.dataset.value;limit=12;renderDegree();syncUrl();const again=document.querySelector('[data-filter="'+chip.dataset.filter+'"][data-value="'+CSS.escape(chip.dataset.value)+'"]');again?.focus();return;}
  if(event.target.id==='start-more'){limit+=12;renderDegree();return;}
  if(event.target.id==='start-clear-search'){filters.q='';$('start-q').value='';limit=12;renderDegree();syncUrl();$('start-q').focus();return;}
  if(event.target.id==='start-clear'||event.target.id==='start-keep-search'){
    const q=event.target.id==='start-keep-search'?filters.q:'';
    Object.assign(filters,filterDefaults,{q,sort:filters.sort});$('start-q').value=q;limit=12;
    renderDegree();syncUrl();$('start-count').focus();return;
  }
  const answer=event.target.closest?.('[data-quiz-answer]');
  if(answer){const id=quizItem().id;answers[id]=answer.dataset.quizAnswer;if(id==='purpose'){if(answers.purpose==='licensed')delete answers.subject;else delete answers.career;}if(quizAt<quiz.length-1){quizAt++;renderQuiz();$('start-quiz-question')?.setAttribute('tabindex','-1');$('start-quiz-question')?.focus();}else finishQuiz();return;}
  if(event.target.id==='start-quiz-back'){event.preventDefault();if(quizAt>0){quizAt--;renderQuiz();}return;}
});
$('start-q').addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('start-count').focus();}
});
$('start-q').addEventListener('input',()=>{filters.q=$('start-q').value;limit=12;renderDegree();syncUrl();});
$('start-sort').addEventListener('change',()=>{filters.sort=$('start-sort').value;renderDegree();syncUrl();});
$('start-school').addEventListener('change',()=>{filters.school=$('start-school').value;limit=12;renderDegree();syncUrl();});
$('start-confirm').addEventListener('change',()=>{filters.confirm=$('start-confirm').checked;renderDegree();syncUrl();});
for(const key of ['pace','billing','share','budget'])$('start-'+key).addEventListener('change',()=>{filters[key]=$('start-'+key).value;limit=12;renderDegree();syncUrl();});
$('start-cbe').addEventListener('change',()=>{filters.cbe=$('start-cbe').checked;limit=12;renderDegree();syncUrl();});
$('start-personal').addEventListener('change',()=>{personalEnabled=$('start-personal').checked;personalController?.cancel();++personalRevision;personalPending=false;personalComplete=false;personalScopeKey='';personalResults=new Map();personalError='';if(!personalEnabled&&filters.sort==='fit')filters.sort=filterDefaults.sort;limit=12;renderDegree();syncUrl();});
$('start-personal-retry').addEventListener('click',refreshPersonal);
if(quizIntent){$('start-path-find').removeAttribute?.('aria-current');$('start-quiz-link').setAttribute?.('aria-current','true');}
$('start-path-find').addEventListener('click',event=>{event.preventDefault();$('start-q').focus();$('start-q').scrollIntoView?.({block:'center'});});
$('start-path-courses').addEventListener('click',event=>{
  if(!personalAvailable)return;
  event.preventDefault();
  if(!personalEnabled){$('start-personal').checked=true;$('start-personal').dispatchEvent(new Event('change'));if($('start-sort-fit')&&!$('start-sort-fit').hidden){filters.sort='fit';renderDegree();syncUrl();}}
  $('start-count').scrollIntoView?.({block:'start'});
});
window.addEventListener('storage',event=>{if(event.key==='degreepath-guide-v3'||event.key===null)refreshPersonal();});
window.addEventListener('degreepath:plan-saved',refreshPersonal);
window.addEventListener('degreepath:save',refreshPersonal);
window.addEventListener('pagehide',()=>{++personalRevision;personalController?.cancel();personalScopeKey='';});
window.addEventListener('pageshow',event=>{if(event.persisted)refreshPersonal();});

(async()=>{try{
  $('start-loading').hidden=false;
  const loaded=await Promise.all(['data/pathways.json','data/program-catalog.json'].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('The degree plans could not load. Please reload.');return r.json();}));
  try{const r=await fetch('data/plan-library-index.json');const value=r.ok?await r.json():null;index={plans:value?.plans&&typeof value.plans==='object'?value.plans:{},subjects:value?.subjects&&typeof value.subjects==='object'?value.subjects:{}};}catch{index={plans:{},subjects:{}};}
  catalog=await DegreeProgramCatalog.loadIndex(DegreeProgramCatalog.merge(loaded[0],loaded[1]));
  if(typeof DegreeProgramCatalog.publishedPlans!=='function'||catalog.publicationIndex?.available===false)throw Error('We couldn’t load the degree plans. Reload to try again. Your saved plan is safe.');
  // Reviewed plans a student can build (one card per curriculum, as in the degree finder: two catalog links to one
  // program show once), plus complete plans that still need school confirmation, which can only be requested.
  openIds=DegreeProgramCatalog.openablePlanIds(catalog);
  const published=DegreeProgramCatalog.publishedPlans(catalog).filter(p=>P.availability(p).canChoose&&openIds.has(p.id)),ids=new Set(published.map(p=>p.id));
  reviewedIds=ids;
  const representative=new Map(DegreeProgramCatalog.planLibraryRoutes(catalog).map(p=>[p.modelId,p.id])),perModel=new Map();
  for(const p of published){const previous=perModel.get(p.modelId);if(!previous||p.id===representative.get(p.modelId)&&previous.id!==p.id)perModel.set(p.modelId,p);}
  const superseded=new Set();
  for(const current of perModel.values()){
    if(!current.supersedesRouteId)continue;
    const earlier=catalog.pathways.find(p=>p.id===current.supersedesRouteId);
    if(earlier?.school===current.school&&earlier.title===current.title&&earlier.level===current.level
        &&Array.isArray(earlier.modalities)&&Array.isArray(current.modalities)
        &&earlier.modalities.length===current.modalities.length&&earlier.modalities.every(mode=>current.modalities.includes(mode))){
      superseded.add(earlier.id);
    }
  }
  rows=[...perModel.values(),...(typeof DegreeProgramCatalog.isPlanAvailable==='function'?(catalog.pathways||[]).filter(p=>!ids.has(p.id)&&!superseded.has(p.id)&&p.modelId&&index.plans[p.id]?.tier==='confirmation'&&DegreeProgramCatalog.isPlanAvailable(p,catalog)&&P.availability(p).canChoose):[])];
  const step=params.get('step');
  // Deep links that name a plan skip straight to step 2.
  const named=idOK(params.get('plan'))?params.get('plan'):idOK(params.get('usePlan'))?params.get('usePlan'):idOK(params.get('program'))?params.get('program'):'';
  // A deep link opens step 2 only for a plan the portal will open (any catalog link to it). A plan still blocked by a
  // school-level rule is shown on step 1 with its request action instead.
  const sameSchool=p=>!params.get('school')||p.school===params.get('school');
  const chosen=named&&(catalog.pathways||[]).find(p=>p.id===named&&openIds.has(p.id)&&P.availability(p).canChoose&&sameSchool(p)),requested=named&&!chosen&&rows.find(p=>p.id===named&&sameSchool(p));
  if(params.get('q'))filters.q=params.get('q').slice(0,80);
  if(index.subjects[params.get('subject')])filters.subject=params.get('subject');
  if(levels[params.get('level')])filters.level=params.get('level');
  if(formats[params.get('format')])filters.format=params.get('format');
  if(paceLabels[params.get('pace')])filters.pace=params.get('pace');
  if(billingLabels[params.get('billing')])filters.billing=params.get('billing');
  filters.cbe=params.get('cbe')==='1';
  if(['50','60','70'].includes(params.get('share')))filters.share=params.get('share');
  if(['15000','25000','40000'].includes(params.get('budget')))filters.budget=params.get('budget');
  if(['fit','cost','outside','time','az'].includes(params.get('sort')))filters.sort=params.get('sort');
  if(params.get('confirm')==='0')filters.confirm=false;
  const requestedSchool=(params.get('school')||'').slice(0,80);
  if(requested&&!params.get('q'))filters.q=requested.title.slice(0,80);
  // An exact school name filters the catalog. A shorter name, such as "Purdue Global", stays a search.
  if(requestedSchool&&rows.some(p=>p.school===requestedSchool))filters.school=requestedSchool;
  else if(requestedSchool&&!filters.q)filters.q=requestedSchool;
  if(window.DegreeDiscoveryClient){try{personalController=window.DegreeDiscoveryClient.create({catalog});personalAvailable=personalController.hasCourses();personalEnabled=personalAvailable&&params.get('fit')!=='0';if(personalEnabled&&!params.has('sort'))filters.sort='fit';if(!personalAvailable&&filters.sort==='fit')filters.sort=filterDefaults.sort;}catch{personalError='Your course collection could not be opened. Open My courses to continue.';}}
  if(chosen){openCredits(chosen);return;}
  // guided_quiz_started: Help me choose opened (the quiz), from the builder, programs or the portal. The deeper
  // portal questions keep guided_started, which has always counted the start of those questions.
  if(step==='quiz'){try{window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event:'guided_quiz_started',context:'workspace'}}));}catch{/* Measurement never blocks planning. */}renderQuiz();document.title='1-minute quiz — DegreeSteps';show('quiz');return;}
  $('start-q').value=filters.q;
  if(requested)$('start-error').textContent='That plan isn’t ready to build yet: one of the school’s rules for it still has to be confirmed. You can request it below.',$('start-error').hidden=false;
  else if(named&&!chosen)$('start-error').textContent='That degree plan isn’t available right now. Pick another below.',$('start-error').hidden=false;
  if(Array.isArray(history.state?.compare))for(const id of history.state.compare.slice(0,2)){
    const p=rows.find(row=>row.id===id);
    if(comparable(p))shortlist.set(id,p);
  }
  if(shortlist.size)renderShortlist();
  show('degree');renderDegree();
  if(params.get('from')==='homeschool'){
    try{window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event:'finder_used',context:'homeschool'}}));}catch{/* Measurement never blocks planning. */}
  }
}catch(error){$('start-loading').hidden=true;$('start-error').hidden=false;$('start-error').textContent=error.message;}})();
}());
