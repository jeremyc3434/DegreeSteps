/* Starting templates share the finder, without becoming reviewed course plans. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./plan-starter.js'):root.DegreePlanStarter);if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreePlanStarterDiscovery=api;}(typeof globalThis!=='undefined'?globalThis:this,function(Starter){
 'use strict';
 const list=value=>Array.isArray(value)?value:[],text=(value,max=200)=>typeof value==='string'?value.trim().slice(0,max):'',id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(value),number=value=>typeof value==='number'&&Number.isFinite(value),whole=value=>Number.isSafeInteger(value)&&value>=0;
 const levels=['associate','bachelor','master','doctorate','specialist'],modalities=['online','campus','hybrid'],units=['semester','quarter','competency-unit'];
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),norm=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const creditWord=(unit,amount)=>unit==='competency-unit'?(amount===1?'competency unit':'competency units'):unit==='quarter'?(amount===1?'quarter credit':'quarter credits'):(amount===1?'credit':'credits');
 const displayNumber=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(value);
 function subjectsFor(item){
  const value=norm(item.programName),subjects=[];
  for(const[key,pattern]of [['business',/business|management|administration|marketing|leadership|entrepreneur|supply chain/],['accounting-finance',/accounting|finance|financial/],['technology',/artificial intelligence|computer|software|technology|cyber|data |network|engineering/],['health',/health|nursing|medical/],['psychology',/psychology|human services|counsel/],['criminal-justice',/criminal|justice|legal|\blaw\b/],['education',/education|teaching/],['humanities',/communication|english|history|liberal|humanities/],['faith',/religion|theolog|ministr|biblical/]])if(pattern.test(value))subjects.push(key);
  return subjects;
 }
 function variantSummaries(value,base){
  if(value.variants===undefined)return [];
  if(!Array.isArray(value.variants)||value.variants.length>4)throw Error('Invalid starting-plan variants.');
  const seen=new Set(),identity=['schoolId','schoolName','programName','programId','catalogYear','modality','level','creditSystem'];
  return value.variants.map(variant=>{
   if(!variant||typeof variant!=='object'||Array.isArray(variant)||Object.keys(variant).some(key=>!['id','label','snapshot'].includes(key))||!id(variant.id)||!id('seed-'+value.id+'--'+variant.id)||seen.has(variant.id)||typeof variant.label!=='string'||!variant.label.trim()||variant.label.length>160||/[\u0000-\u001f]/.test(variant.label))throw Error('Invalid starting-plan variant.');
   seen.add(variant.id);const snapshot=Starter.normalize(variant.snapshot);
   if(identity.some(field=>(snapshot[field]??'')!==(base[field]??'')))throw Error('The starting-plan variant belongs to a different degree.');
   return {id:variant.id,label:variant.label.trim(),totalCredits:snapshot.totalCredits};
  });
 }
 function normalizeItem(value,{seed=false}={}){
  if(!value||typeof value!=='object'||Array.isArray(value)||!id(value.id)||!Number.isSafeInteger(value.revision)||value.revision<1)return null;
  let summary,variants=[];
  if(seed){try{const snapshot=Starter.normalize(value.snapshot);summary=Starter.summary(snapshot);variants=variantSummaries(value,snapshot);}catch{return null;}}
  else summary=value;
  const schoolName=text(summary.schoolName,120),schoolId=text(summary.schoolId,100),programName=text(summary.programName,200),total=summary.totalCredits,outlined=summary.outlinedCredits,requirements=summary.requirementCount,choices=summary.choiceCount;
  if(!schoolName||!schoolId||!programName||!levels.includes(summary.level)||!modalities.includes(summary.modality)||!units.includes(summary.creditSystem)||!number(total)||total<=0||total>500||!number(outlined)||outlined<=0||outlined>total+0.001||!whole(requirements)||requirements<1||requirements>(Starter?.limits?.maxRows||180)||!whole(choices)||choices>(Starter?.limits?.maxRows||180)*3)return null;
  const unallocated=Math.max(0,Math.round((total-outlined)*1000)/1000);
  if(summary.unallocatedCredits!==undefined&&(!number(summary.unallocatedCredits)||Math.abs(summary.unallocatedCredits-unallocated)>0.001))return null;
  const open=summary.openChoiceCount===undefined&&choices===0?requirements:summary.openChoiceCount;
  if(!whole(open)||open>requirements)return null;
  const item={id:value.id,revision:value.revision,schoolId,schoolName,programName,catalogYear:text(summary.catalogYear,80),modality:summary.modality,level:summary.level,creditSystem:summary.creditSystem,totalCredits:total,outlinedCredits:outlined,unallocatedCredits:unallocated,requirementCount:requirements,choiceCount:choices,openChoiceCount:open,seed,authorAlias:seed?'DegreeSteps':text(value.author?.alias,60)||'Community member'};
  if(variants.length)item.variants=variants;item.subjects=subjectsFor(item);return item;
 }
 function matches(item,filters={}){
  if(filters.planType==='ready')return false;
  const q=norm(filters.q);
  if(q&&!norm([item.schoolName,item.programName,item.catalogYear].join(' ')).includes(q))return false;
  if(filters.school&&norm(item.schoolName)!==norm(filters.school))return false;
  if(filters.level&&item.level!==filters.level)return false;
  if(filters.format&&item.modality!==filters.format)return false;
  if(filters.subject&&!item.subjects.includes(filters.subject))return false;
  // A starter's missing price, transfer map or delivery facts never pass a
  // filter that asks for those facts. These are not zero-price/100%-transfer plans.
  if(filters.cbe||filters.pace||filters.billing||filters.share||filters.credit||filters.budget)return false;
  return true;
 }
 function cardHTML(item){
  const url='plan.html?'+(item.seed?'starterSeed=':'starter=')+encodeURIComponent(item.id)+'&revision='+item.revision,unit=creditWord(item.creditSystem,item.totalCredits),unallocated=item.unallocatedCredits,variants=item.seed?list(item.variants):[];
  const variantLinks=variants.map(variant=>'<p class="psd-outline"><a data-starter-variant="'+esc(variant.id)+'" href="plan.html?starterSeed='+encodeURIComponent(item.id)+'&starterVariant='+encodeURIComponent(variant.id)+'&revision='+item.revision+'">'+esc(variant.label)+': '+displayNumber(variant.totalCredits)+'-'+esc(creditWord(item.creditSystem,1))+' outline</a></p>').join('');
  return '<article class="psd-card" data-plan-starter="'+esc(item.id)+'" data-starter-origin="'+(item.seed?'degreesteps':'community')+'"><div class="psd-card-main"><div class="psd-card-top"><p class="psd-school">'+esc(item.schoolName)+'</p><span class="psd-badge">'+(item.seed?'DegreeSteps starter':'Community starter')+'</span></div><h3>'+esc(item.programName)+'</h3><p class="psd-meta">'+esc(item.modality==='campus'?'On campus':item.modality==='hybrid'?'Hybrid':'Online')+(item.catalogYear?' · '+esc(item.catalogYear):' · Catalog not set')+'</p><p class="psd-outline"><strong>'+displayNumber(item.outlinedCredits)+'</strong> of '+displayNumber(item.totalCredits)+' '+esc(unit)+' outlined</p><p class="psd-open">'+(unallocated>0?displayNumber(unallocated)+' '+esc(creditWord(item.creditSystem,unallocated))+' of requirements to add':'All degree credits outlined')+(item.openChoiceCount?' · '+item.openChoiceCount+' requirement'+(item.openChoiceCount===1?' needs':'s need')+' course choices':'')+'</p><p class="psd-author">'+(item.seed?'From DegreeSteps research':'Shared by '+esc(item.authorAlias))+'</p>'+variantLinks+'</div><a class="pf-button pf-button-primary psd-open-plan" href="'+url+'">Customize this plan</a></article>';
 }
 function mount({document:doc=globalThis.document,window:win=globalThis.window,fetch:fetcher=globalThis.fetch,onChange=()=>{}}={}){
  const results=doc?.getElementById('program-results'),form=doc?.getElementById('program-filters'),more=doc?.getElementById('program-more');if(!results||!form||!more||typeof fetcher!=='function')return null;
  const label=doc.createElement('label');label.className='psd-type-filter';label.innerHTML='<span>Plan type</span><select id="program-plan-type"><option value="">All plans</option><option value="ready">Ready-to-use plans</option><option value="starters">Starting templates</option></select>';form.insertBefore(label,form.querySelector('.pf-presets'));
  const readyHeading=doc.createElement('h2');readyHeading.id='program-ready-heading';readyHeading.className='psd-ready-heading';readyHeading.textContent='Ready-to-use plans';results.parentNode.insertBefore(readyHeading,results);
  const section=doc.createElement('section');section.id='program-starters';section.className='psd-section';section.setAttribute('aria-labelledby','program-starters-title');section.hidden=true;section.innerHTML='<header class="psd-heading"><div><h2 id="program-starters-title">Starting templates</h2><p>Use an outline and choose your courses.</p></div><span id="program-starter-count" class="psd-count"></span></header><div id="program-starter-status" class="psd-status" role="status"></div><div id="program-starter-results" class="psd-cards"></div><button type="button" id="program-starter-more" class="psd-more" hidden>Show more starting templates</button>';more.insertAdjacentElement('afterend',section);
  const $=name=>doc.getElementById(name),schoolCatalog=new Map();let seeds=[],community=[],cursor=null,loading=false,failed=false,seedsLoaded=false,scope='',ticket=0,timer=null,disposed=false,context={filters:{},readyCount:0,readySchools:[]},moreHidden=true;
  const all=()=>[...seeds,...community];
  function rememberSchools(items){for(const item of items){const name=text(item.schoolName||item.name,120),schoolId=text(item.schoolId,100);if(!name)continue;const key=norm(name),previous=schoolCatalog.get(key);if(!previous)schoolCatalog.set(key,{schoolName:name,schoolId:schoolId||null,ambiguous:false});else if(!previous.ambiguous&&schoolId){if(!previous.schoolId)previous.schoolId=schoolId;else if(previous.schoolId!==schoolId){previous.schoolId=null;previous.ambiguous=true;}}}}
  function schoolNames(){return [...schoolCatalog.values()].map(item=>item.schoolName).sort((a,b)=>a.localeCompare(b));}
  function render(){
   if(disposed)return;const filters=context.filters||{},type=filters.planType||'',items=all().filter(item=>matches(item,filters)).sort((a,b)=>Number(b.unallocatedCredits===0)-Number(a.unallocatedCredits===0)||a.schoolName.localeCompare(b.schoolName)||a.programName.localeCompare(b.programName)||a.id.localeCompare(b.id));
   results.hidden=type==='starters';readyHeading.hidden=type==='starters'||context.readyCount===0;more.hidden=type==='starters'||moreHidden;
   const empty=results.querySelector('.pf-empty');if(empty)empty.hidden=type!=='ready'&&items.length>0;
   section.hidden=type==='ready'||(!items.length&&!loading&&!failed&&type!=='starters');
   $('program-starter-results').innerHTML=items.map(cardHTML).join('');$('program-starter-count').textContent=items.length+' template'+(items.length===1?'':'s')+(cursor?' shown':'');
   const status=$('program-starter-status');status.hidden=!loading&&!failed&&(items.length>0||type!=='starters');status.innerHTML=failed?'Community plans could not load. '+(seeds.length?'DegreeSteps starters are still available. ':'')+'<button type="button" data-starter-retry>Try again</button>':loading?'Loading community plans…':!items.length&&type==='starters'?'No starting templates match these filters.':'';
   $('program-starter-more').hidden=!cursor||loading||type==='ready'||Boolean(filters.cbe||filters.pace||filters.billing||filters.share||filters.credit||filters.budget);
   const count=$('program-count');if(count){const ready=type==='starters'?0:context.readyCount,starters=type==='ready'?0:items.length;count.textContent=ready+' ready-to-use plan'+(ready===1?'':'s')+(type==='ready'?'':' · '+starters+' starting template'+(starters===1?'':'s')+(cursor?' shown':''));}
  }
  function query(){
   const filters=context.filters||{},params=new URLSearchParams({limit:'24'});if(filters.q)params.set('q',filters.q);if(filters.format)params.set('modality',filters.format);if(filters.level)params.set('level',filters.level);
   if(filters.school){const known=schoolCatalog.get(norm(filters.school));params.set('school',known?.schoolId||filters.school);}
   return params;
  }
  async function load(append=false){
   if(disposed)return;const params=query(),nextScope=params.toString();if(nextScope!==scope){scope=nextScope;append=false;community=[];cursor=null;}if(append&&cursor)params.set('cursor',cursor);const current=++ticket;loading=true;failed=false;render();
   try{const response=await fetcher('/api/plan-starters?'+params,{credentials:'same-origin'});if(!response.ok)throw Error('unavailable');const payload=await response.json();if(!payload||!Array.isArray(payload.items)||payload.items.length>50)throw Error('invalid');const records=payload.items.map(item=>normalizeItem(item)).filter(Boolean);if(disposed||current!==ticket||nextScope!==scope)return;rememberSchools(records);community=append?[...new Map([...community,...records].map(item=>[item.id,item])).values()]:records;cursor=typeof payload.cursor==='string'&&payload.cursor.length<=500?payload.cursor:null;loading=false;failed=false;onChange();render();}
   catch{if(disposed||current!==ticket)return;loading=false;failed=true;cursor=null;render();}
  }
  async function loadSeeds(){
   try{const response=await fetcher('/data/plan-starters.json');if(!response.ok)throw Error('unavailable');const payload=await response.json(),items=list(payload?.starters||payload?.items||payload?.templates),archived=new Set(list(payload?.archivedSeedIds));seeds=items.slice(0,100).filter(item=>!archived.has(item?.id)).map(item=>normalizeItem(item,{seed:true})).filter(Boolean);rememberSchools(seeds);}
   catch{seeds=[];}
   finally{seedsLoaded=true;if(!disposed){onChange();render();}}
  }
  function update(next={}){
   if(disposed)return;context={...context,...next,filters:{...(next.filters||{})}};rememberSchools(list(context.readySchools));moreHidden=more.hidden;
   const params=query(),key=params.toString();if(key!==scope||!scope){scope=key;ticket++;if(timer!==null)clearTimeout(timer);community=[];cursor=null;failed=false;loading=true;timer=setTimeout(()=>{timer=null;load(false);},180);}render();
  }
  section.addEventListener('click',event=>{if(event.target.closest('[data-starter-retry]'))load(false);else if(event.target.closest('#program-starter-more'))load(true);});
  const resume=event=>{if(event.persisted&&!disposed)load(false);};win?.addEventListener?.('pageshow',resume);
  const initial=new URLSearchParams(win?.location?.search||'');
  loadSeeds();update({filters:{q:text(initial.get('q'),80),school:text(initial.get('school'),120),level:text(initial.get('level'),30),subject:text(initial.get('subject'),50),pace:text(initial.get('pace'),30),billing:text(initial.get('billing'),30),cbe:initial.get('cbe')==='1',share:text(initial.get('share'),20),credit:text(initial.get('credit'),30),budget:text(initial.get('budget'),20),format:modalities.includes(initial.get('format'))?initial.get('format'):'',planType:['ready','starters'].includes(initial.get('planType'))?initial.get('planType'):''}});
  return Object.freeze({update,schoolNames,get loaded(){return seedsLoaded;},dispose(){disposed=true;ticket++;if(timer!==null)clearTimeout(timer);win?.removeEventListener?.('pageshow',resume);}});
 }
 return Object.freeze({normalizeItem,matches,cardHTML,subjectsFor,mount});
}));
