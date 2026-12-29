/* Public degree-plan progress. Anonymous checks stay on this device. Signed-in
   students sync only when a saved plan for this same route already exists. */
(function(root,factory){
 'use strict';
 const api=factory(typeof module==='object'&&module.exports?require('./cost-engine.js'):root.DegreeCostComparison);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DegreePlanProgress=api;
 if(root&&root.document){
  const start=()=>api.mount(root);
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start);
  else start();
 }
}(typeof globalThis!=='undefined'?globalThis:this,function(Cost){
 'use strict';
 const KEY_PREFIX='degreesteps-plan-progress-v1:';
 const DRAFT_KEY='degreepath-guide-v3';
 const RECORD_PREFIX='plan-progress:';
 const HANDOFF_KEY='degreesteps-credit-matcher-handoff-v1';
 const list=value=>Array.isArray(value)?value:[];
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 const money=value=>Math.round((value+Number.EPSILON)*100)/100;
 const range=values=>({min:Math.min(...values),max:Math.max(...values)});
 const add=(left,right)=>({min:money(left.min+right.min),max:money(left.max+right.max)});
 const unique=values=>[...new Set(values)];
 const text=value=>typeof value==='string'?value.trim():'';
 const normalized=value=>String(value??'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
 const providerKey=value=>({sophialearning:'sophia',sophiaorg:'sophia',collegelevelexaminationprogram:'clep'}[normalized(value)]||normalized(value));
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const formatMoney=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
 const formatNumber=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
 const formatRange=(value,format)=>!value?'—':value.min===value.max?format(value.min):format(value.min)+'–'+format(value.max);

 function storageKey(slug){return KEY_PREFIX+String(slug||'');}
 function emptyState(slug){return{v:1,slug:String(slug||''),completed:[],cleared:[],updatedAt:0};}
 function readState(store,slug){
  try{
   const raw=store?.getItem(storageKey(slug));
   if(!raw)return emptyState(slug);
   const value=JSON.parse(raw);
   if(value?.v!==1||value.slug!==slug||!Array.isArray(value.completed))return emptyState(slug);
   return{v:1,slug,completed:unique(value.completed.filter(id=>typeof id==='string'&&id)),cleared:unique(list(value.cleared).filter(id=>typeof id==='string'&&id)),updatedAt:Number(value.updatedAt)||0};
  }catch{return emptyState(slug);}
 }
 function writeState(store,state){
  try{store.setItem(storageKey(state.slug),JSON.stringify({v:1,slug:state.slug,completed:unique(state.completed),cleared:unique(state.cleared),updatedAt:Date.now()}));return true;}
  catch{return false;}
 }
 function readHandoff(store,slug){
  try{
   const raw=store?.getItem(HANDOFF_KEY);if(!raw)return null;
   const value=JSON.parse(raw);
   if(value?.v!==1||value.slug!==slug||!Array.isArray(value.ids))return null;
   return{v:1,slug,ids:unique(value.ids.filter(id=>typeof id==='string'&&id)),savedAt:Number(value.savedAt)||0};
  }catch{return null;}
 }
 function mergeHandoff(state,ids){
  const known=unique(list(ids).filter(id=>typeof id==='string'&&id));
  const completed=unique([...list(state.completed),...known]);
  const cleared=list(state.cleared).filter(id=>!known.includes(id));
  return{v:1,slug:state.slug,completed,cleared,updatedAt:Date.now()};
 }
 function courseDone(course,completed){return list(course.ids).length>0&&course.ids.every(id=>completed.has(id));}
 function completedSet(model,state,seeded){
  const completed=new Set(state.completed);
  for(const id of list(seeded))if(!state.cleared.includes(id))completed.add(id);
  const known=new Set(list(model.courses).flatMap(course=>course.ids));
  return new Set([...completed].filter(id=>known.has(id)));
 }

 function subscriptionCost(price,months){
  if(!price.packages)return money(months*price.amount);
  const packages=price.packages,limit=months+Math.max(...packages.map(item=>item.months))-1,prices=Array(limit+1).fill(Infinity);prices[0]=0;
  for(let paid=1;paid<=limit;paid++)for(const item of packages)if(paid>=item.months)prices[paid]=Math.min(prices[paid],prices[paid-item.months]+item.amount);
  return money(Math.min(...prices.slice(months)));
 }
 function termLoads(units,pace){const result=[];while(units>0){const load=Math.min(units,pace);result.push(load);units-=load;}return result;}
 function tuitionFor(model,loads){
  if(model.type==='per-credit')return money(loads.reduce((sum,units)=>sum+units*model.rate,0));
  if(model.type==='banded-term')return money(loads.reduce((sum,units)=>sum+(units>=model.bandMin?model.termRate:units*model.partTimeRate),0));
  if(model.type==='threshold-credit')return money(loads.reduce((sum,units)=>sum+units*(units>=model.fullTimeMin?model.fullTimeRate:model.partTimeRate),0));
  throw Error('Use the paid-term calculation for this tuition model.');
 }
 function universityTuition(entry,remainingUniversity,load){
  if(remainingUniversity===0)return{terms:0,tuition:0};
  const terms=Math.ceil(remainingUniversity/load);
  if(entry.tuition.type==='paid-term'){
   if(Cost?.calculate){
    const comparison={id:entry.id,...(entry.creditSystem==='quarter'?{unitStep:0.25}:{}),totalUnits:entry.degreeUnits,scenarioTransferLimit:entry.degreeUnits,defaultTransferUnits:entry.degreeUnits-remainingUniversity,model:entry.tuition,pace:{min:entry.pace.min,max:entry.pace.max,defaultUnits:load}};
    const billed=Cost.calculate(comparison,{transferUnits:entry.degreeUnits-remainingUniversity,outsideBudget:0,beforeTerms:Math.max(1,Math.ceil(entry.degreeUnits/load)),afterTerms:Math.max(1,terms)});
    return{terms,tuition:billed.afterTuition};
   }
   const transferUnits=entry.degreeUnits-remainingUniversity,beforeTerms=Math.max(1,Math.ceil(entry.degreeUnits/load)),afterTerms=transferUnits===0?beforeTerms:Math.max(1,terms);
   return{terms,tuition:money(afterTerms*entry.tuition.termRate)};
  }
  if(Cost?.calculate){
   const comparison={id:entry.id,...(entry.creditSystem==='quarter'?{unitStep:0.25}:{}),totalUnits:entry.degreeUnits,scenarioTransferLimit:entry.degreeUnits,defaultTransferUnits:entry.degreeUnits-remainingUniversity,model:entry.tuition,pace:{min:entry.pace.min,max:entry.pace.max,defaultUnits:load}};
   const billed=Cost.calculate(comparison,{transferUnits:entry.degreeUnits-remainingUniversity,outsideBudget:0,unitsPerTerm:load});
   return{terms:billed.afterTerms,tuition:billed.afterTuition};
  }
  const loads=termLoads(remainingUniversity,load);
  return{terms:loads.length,tuition:tuitionFor(entry.tuition,loads)};
 }

 function remainingSummary(model,completedIds){
  const completed=completedIds instanceof Set?completedIds:new Set(list(completedIds));
  const courses=list(model.courses);
  let completedCredits=0,remainingCredits=0,remainingUniversity=0;
  const remainingOutside=[],nextOutside=[],nextUniversity=[];
  for(const course of courses){
   if(courseDone(course,completed)){completedCredits+=course.credits;continue;}
   remainingCredits+=course.credits;
   if(course.outside){remainingOutside.push(course);nextOutside.push(course);}
   else{remainingUniversity+=course.credits;nextUniversity.push(course);}
  }
  const unit=model.unit||'credits';
  const summary={
   total:model.total,completedCredits,remainingCredits,remainingUniversity,
   remainingOutsideCourses:unique(remainingOutside.map(course=>course.provider+'|'+course.code)).length,
   unit,percent:model.total?completedCredits/model.total*100:0,
   next:nextAction(model,nextOutside,nextUniversity,remainingOutside.length),
   cutoff:(remainingOutside.length||(model.calendarHref&&nextUniversity.length))?model.cutoff||null:null,
   cost:null,time:null,estimateAvailable:false
  };
  const estimate=model.estimate;
  if(!estimate?.available)return summary;
  const outsideCourses=new Map();
  for(const course of remainingOutside){
   const key=course.provider+'|'+course.code;
   if(!outsideCourses.has(key))outsideCourses.set(key,{provider:course.provider,code:course.code});
  }
  const outsideMin=estimate.outsideMin,outsideMax=estimate.outsideMax;
  let outsideMonths={min:0,max:0},outsideCosts={min:0,max:0},outsidePriced=true;
  for(const provider of unique([...outsideCourses.values()].map(course=>course.provider)).sort()){
   const selected=[...outsideCourses.values()].filter(course=>course.provider===provider),count=selected.length;
   const months={min:Math.ceil(count/outsideMax),max:Math.ceil(count/outsideMin)};
   outsideMonths=add(outsideMonths,months);
   const price=estimate.providers?.[provider];
   if(!price){outsidePriced=false;continue;}
   let cost=null;
   if(price.type==='per-course'){
    let total=0,known=true;
    for(const course of selected){const amount=price.quotes?.[course.code];if(!finite(amount)){known=false;break;}total+=amount;}
    cost=known?{min:money(total),max:money(total)}:null;
   }else if(price.type==='subscription')cost={min:subscriptionCost(price,months.min),max:subscriptionCost(price,months.max)};
   else if(finite(price.amount))cost={min:money(count*price.amount),max:money(count*price.amount)};
   if(!cost)outsidePriced=false;else outsideCosts=add(outsideCosts,cost);
  }
  const universityScenarios=[];
  for(let load=estimate.uniMin;load<=estimate.uniMax;load++){
   const billed=universityTuition(estimate.university,remainingUniversity,load);
   universityScenarios.push({load,terms:billed.terms,tuition:billed.tuition,fees:money(billed.terms*estimate.university.feesPerTerm+remainingUniversity*(estimate.university.feesPerUnit||0)+estimate.university.oneTimeFees)});
  }
  const universityCombined=range(universityScenarios.map(item=>money(item.tuition+item.fees)));
  const universityTerms=range(universityScenarios.map(item=>item.terms));
  summary.estimateAvailable=true;
  summary.cost={knownRange:add(universityCombined,outsidePriced?outsideCosts:{min:0,max:0}),outsideCourses:outsidePriced?outsideCosts:null,partial:!outsidePriced||estimate.status==='partial-range'};
  summary.time={outsideMonths,universityTerms,termLabel:estimate.termLabel,termMonths:estimate.termMonths,totalMonths:estimate.termMonths==null?null:{min:money(outsideMonths.min+universityTerms.min*estimate.termMonths),max:money(outsideMonths.max+universityTerms.max*estimate.termMonths)}};
  return summary;
 }

 function nextAction(model,nextOutside,nextUniversity,remainingOutsideCount){
  if(nextOutside.length){
   const documented=nextOutside.find(course=>course.evidence==='published'&&!course.preapprovalRequired&&!course.selectionRequired);
   const course=documented||nextOutside[0];
   return{id:'outside',label:(model.calendarHref?'Review ':'Start ')+course.title,detail:course.provider+(course.code?' · '+course.code:''),href:'#course-'+encodeURIComponent(course.ids[0])};
  }
  if(remainingOutsideCount===0&&nextUniversity.length){
   if(model.calendarHref){
    const clep=model.courses.some(course=>course.provider==='CLEP');
    const detail='Checking off a course does not send a transcript. Confirm receipt with UMPI.'+
     (clep?' Allow about 4–6 weeks from a CLEP transcript request for receipt and processing.':'');
    return{id:'transcripts',label:'Review UMPI’s transcript deadline',detail,href:model.calendarHref};
   }
   if(model.cutoff&&model.courses.some(course=>course.outside))return{id:'transcripts',label:'Send transcripts and start '+shortSchool(model.school),detail:'Outside courses in this plan are checked off. The school still decides transfer credit.',href:'#course-'+encodeURIComponent(nextUniversity[0].ids[0])};
   const course=nextUniversity[0];
   return{id:'university',label:'Start '+course.title,detail:model.school,href:'#course-'+encodeURIComponent(course.ids[0])};
  }
  if(nextUniversity.length){
   const course=nextUniversity[0];
   return{id:'university',label:'Start '+course.title,detail:model.school,href:'#course-'+encodeURIComponent(course.ids[0])};
  }
  return{id:'done',label:'Review graduation steps with '+shortSchool(model.school),detail:'Every listed course is checked off. The school confirms the degree.',href:'#course-plan'};
 }
 function shortSchool(school){
  return({'Western Governors University':'WGU','University of Maine at Presque Isle':'UMPI','Thomas Edison State University':'TESU','Southern New Hampshire University':'SNHU','University of Maryland Global Campus':'UMGC'})[school]||school;
 }

 function seedFromDraft(draft,model){
  if(!draft||draft.version!==3||!Array.isArray(draft.learning))return[];
  if(draft.selectedPathwayId&&draft.selectedPathwayId!==model.planId)return[];
  const earned=list(draft.learning).filter(record=>record&&record.status==='earned');
  const ids=[];
  for(const course of list(model.courses)){
   const match=earned.find(record=>providerKey(record.provider)===providerKey(course.provider)&&normalized(record.code)&&normalized(record.code)===normalized(course.code));
   if(match)ids.push(...course.ids);
  }
  return unique(ids);
 }
 function applyDraftProgress(draft,model,completed,cleared){
  if(!draft||draft.version!==3||!Array.isArray(draft.learning))return draft;
  if(draft.selectedPathwayId&&draft.selectedPathwayId!==model.planId)return draft;
  const next=JSON.parse(JSON.stringify(draft));
  const done=completed instanceof Set?completed:new Set(list(completed));
  const undone=new Set(list(cleared));
  for(const course of list(model.courses)){
   const recordId=RECORD_PREFIX+model.planId+':'+providerKey(course.provider)+':'+normalized(course.code||course.ids[0]);
   const existing=next.learning.find(record=>providerKey(record.provider)===providerKey(course.provider)&&normalized(record.code)===normalized(course.code));
   if(courseDone(course,done)){
    if(existing){if(existing.status!=='earned')existing.status='earned';}
    else next.learning.push({id:recordId,provider:course.provider==='University'?model.school:course.provider,code:course.code||course.ids[0],title:course.title,credits:finite(course.sourceCredits)?course.sourceCredits:course.credits,creditSystem:course.creditSystem||null,status:'earned',completedOn:new Date().toISOString().slice(0,10),source:'plan-progress'});
   }else if(course.ids.some(id=>undone.has(id))&&existing&&(existing.source==='plan-progress'||String(existing.id||'').startsWith(RECORD_PREFIX))){
    next.learning=next.learning.filter(record=>record!==existing);
   }
  }
  return next;
 }

 function renderSummary(root,model,summary){
  const set=(selector,value)=>{const node=root.querySelector(selector);if(node)node.textContent=value;};
  const bar=root.querySelector('[data-progress-bar]');
  if(bar){bar.setAttribute('aria-valuenow',String(Math.round(summary.completedCredits*10)/10));bar.setAttribute('aria-valuemax',String(summary.total));bar.style.setProperty('--plan-progress',(summary.total?summary.completedCredits/summary.total*100:0)+'%');}
  set('[data-progress-credits]',formatNumber(summary.completedCredits)+' of '+formatNumber(summary.total)+' '+summary.unit+' completed');
  set('[data-progress-remaining-credits]',formatNumber(summary.remainingCredits)+' remaining');
  if(summary.estimateAvailable){
   set('[data-progress-cost]',(summary.cost.partial?'Known remaining ':'Remaining ')+formatRange(summary.cost.knownRange,formatMoney));
   const termLabel=summary.time.termLabel||'term';
   const termWord=(summary.time.universityTerms&&summary.time.universityTerms.max===1)||/s$/i.test(termLabel)?termLabel:termLabel+'s';
   const time=summary.time.totalMonths?'About '+formatRange(summary.time.totalMonths,formatNumber)+' months left':'About '+formatRange(summary.time.outsideMonths,formatNumber)+' months outside + '+formatRange(summary.time.universityTerms,formatNumber)+' '+termWord+' left';
   set('[data-progress-time]',time);
  }else{
   set('[data-progress-cost]','Remaining cost estimate unavailable');
   set('[data-progress-time]','Remaining time estimate unavailable');
  }
  const next=root.querySelector('[data-progress-next]');
  if(next){next.textContent=summary.next.label;next.setAttribute('href',summary.next.href);}
  set('[data-progress-next-detail]',summary.next.detail);
  const cutoff=root.querySelector('[data-progress-cutoff]');
  if(cutoff){
   // Only plans with a source-bound calendar keep the first-session reminder through transcript handoff.
   cutoff.hidden=!summary.cutoff;
   cutoff.textContent=summary.cutoff||'';
   if(summary.cutoff&&model.calendarHref){
    const link=cutoff.ownerDocument.createElement('a');
    link.href=model.calendarHref;
    link.textContent='Check YourPace session dates';
    cutoff.append(' ',link);
   }
  }
 }

 function mount(root){
  const doc=root.document,panel=doc.querySelector('[data-plan-progress]'),payload=doc.getElementById('plan-progress-data');
  if(!panel||!payload)return;
  const openCourseHash=()=>{const id=decodeURIComponent((root.location.hash||'').slice(1));if(!id)return;const target=doc.getElementById(id);if(!target)return;for(let node=target;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;};
  openCourseHash();
  root.addEventListener('hashchange',openCourseHash);
  let model;try{model=JSON.parse(payload.textContent);}catch{return;}
  if(!model?.slug||!Array.isArray(model.courses))return;
  const store=(()=>{try{return root.localStorage;}catch{return null;}})();
  let state=readState(store,model.slug),seeded=[],accountPlan=null,syncTimer=null,status='Saved on this device';
  const checks=[...doc.querySelectorAll('[data-progress-course]')];
  function currentCompleted(){return completedSet(model,state,seeded);}
  function paint(){
   const completed=currentCompleted(),summary=remainingSummary(model,completed);
   for(const input of checks){
    const ids=String(input.getAttribute('data-progress-course')||'').split(' ').filter(Boolean);
    input.checked=ids.length>0&&ids.every(id=>completed.has(id));
    input.disabled=false;
    const row=input.closest('tr');if(row)row.classList.toggle('is-complete',input.checked);
   }
   renderSummary(panel,model,summary);
   const note=panel.querySelector('[data-progress-status]');if(note)note.textContent=status;
   const reset=panel.querySelector('[data-progress-reset]');if(reset)reset.hidden=completed.size===0&&state.cleared.length===0;
   doc.documentElement.style.setProperty('--plan-progress-offset',Math.ceil(panel.getBoundingClientRect().height)+'px');
  }
  function persist(){
   if(store)writeState(store,state);
   try{
    const raw=store?.getItem(DRAFT_KEY);if(!raw)return;
    const draft=JSON.parse(raw);
    if(draft?.selectedPathwayId===model.planId){
     const next=applyDraftProgress(draft,model,currentCompleted(),state.cleared);
     store.setItem(DRAFT_KEY,JSON.stringify(next));
    }
   }catch{}
  }
  function mark(ids,done){
   const completed=new Set(state.completed),cleared=new Set(state.cleared);
   for(const id of ids){if(done){completed.add(id);cleared.delete(id);}else{completed.delete(id);cleared.add(id);seeded=seeded.filter(item=>item!==id);}}
   state={...state,completed:[...completed],cleared:[...cleared]};
   persist();paint();scheduleAccountSync();
  }
  async function accountFetch(path,options={}){
   const method=options.method||'GET',headers={Accept:'application/json'};
   if(method!=='GET'){headers['Content-Type']='application/json';headers['X-Portal-Request']='1';}
   const response=await root.fetch('/api/portal'+path,{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers,...(method!=='GET'?{body:JSON.stringify(options.body||{})}:{})});
   let body={};try{body=await response.json();}catch{}
   if(!response.ok){const error=Error(body.error||'Account progress could not be synced.');error.status=response.status;throw error;}
   return body;
  }
  async function loadAccount(){
   try{
    const session=await accountFetch('/session');
    if(!session?.user)return;
    const listed=await accountFetch('/plans');
    for(const item of list(listed.items)){
     const detail=await accountFetch('/plans/'+encodeURIComponent(item.id));
     if(detail?.item?.state?.selectedPathwayId===model.planId){
      accountPlan=detail.item;
      seeded=unique([...seeded,...seedFromDraft(detail.item.state,model)]);
      status='Synced with your saved plan';
      paint();
      return;
     }
    }
   }catch{/* Anonymous visitors and offline previews keep device progress. */}
  }
  async function syncAccount(){
   if(!accountPlan?.id||!Number.isInteger(accountPlan.revision))return;
   try{
    const next=applyDraftProgress(accountPlan.state,model,currentCompleted(),state.cleared);
    const result=await accountFetch('/plans/'+encodeURIComponent(accountPlan.id),{method:'PUT',body:{title:accountPlan.title||model.school+' plan',state:next,revision:accountPlan.revision}});
    if(result?.item)accountPlan=result.item;
    status='Synced with your saved plan';
   }catch{status='Saved on this device';}
   paint();
  }
  function scheduleAccountSync(){if(!accountPlan)return;clearTimeout(syncTimer);syncTimer=setTimeout(syncAccount,350);}
  try{
   const draft=JSON.parse(store?.getItem(DRAFT_KEY)||'null');
   seeded=seedFromDraft(draft,model);
  }catch{}
  for(const input of checks){
   input.disabled=false;
   input.addEventListener('change',()=>mark(String(input.getAttribute('data-progress-course')||'').split(' ').filter(Boolean),input.checked));
  }
  panel.querySelector('[data-progress-reset]')?.addEventListener('click',()=>{
   const allIds=unique(model.courses.flatMap(course=>course.ids));
   state={...emptyState(model.slug),cleared:allIds};seeded=[];persist();
   status=accountPlan?'Synced with your saved plan':'Saved on this device';
   paint();scheduleAccountSync();
  });
  const handoffBox=panel.querySelector('[data-progress-handoff]');
  const knownIds=new Set(model.courses.flatMap(course=>course.ids));
  let handoffSnapshot=null;
  function hideHandoff(){if(handoffBox)handoffBox.hidden=true;}
  function showHandoff(){
   if(!handoffBox)return;
   const params=new URLSearchParams(root.location?.search||'');
   if(params.get('from')!=='credit-matcher')return;
   const handoff=readHandoff(store,model.slug);if(!handoff)return;
   const ids=handoff.ids.filter(id=>knownIds.has(id));
   if(!ids.length)return;
   const pending=ids.filter(id=>!state.completed.includes(id));
   const text=handoffBox.querySelector('[data-progress-handoff-text]');
   const apply=handoffBox.querySelector('[data-progress-handoff-apply]');
   const undo=handoffBox.querySelector('[data-progress-handoff-undo]');
   if(!pending.length){
    if(text)text.textContent='The matched courses from Credits You Already Have are already checked off on this plan.';
    if(apply)apply.hidden=true;
   }else{
    if(text)text.textContent=pending.length+' matched course'+(pending.length===1?'':'s')+' from Credits You Already Have can be checked off. Existing checks on this plan stay in place.';
    if(apply)apply.hidden=false;
   }
   if(undo)undo.hidden=true;
   handoffBox.hidden=false;
   apply?.addEventListener('click',()=>{
    handoffSnapshot={...state,completed:[...state.completed],cleared:[...state.cleared]};
    state=mergeHandoff(state,ids);persist();paint();scheduleAccountSync();
    if(text)text.textContent='Matched courses are checked off. You can undo this change.';
    if(apply)apply.hidden=true;
    if(undo)undo.hidden=false;
   },{once:true});
   undo?.addEventListener('click',()=>{
    if(!handoffSnapshot)return;
    state=handoffSnapshot;handoffSnapshot=null;persist();paint();scheduleAccountSync();
    hideHandoff();
   });
   handoffBox.querySelector('[data-progress-handoff-dismiss]')?.addEventListener('click',hideHandoff);
  }
  paint();
  showHandoff();
  loadAccount();
  root.addEventListener('resize',()=>doc.documentElement.style.setProperty('--plan-progress-offset',Math.ceil(panel.getBoundingClientRect().height)+'px'));
 }

 return Object.freeze({KEY_PREFIX,DRAFT_KEY,HANDOFF_KEY,storageKey,readState,writeState,readHandoff,mergeHandoff,remainingSummary,seedFromDraft,applyDraftProgress,completedSet,mount});
}));
