/* DegreeSteps's local worksheet. Catalog facts remain separate from a student's choices. */
// Pure, bounded recovery for an untouched legacy draft whose reviewed route
// now has a complete, published-course starting baseline. Storage and account writes stay
// with the worksheet; a failed or stale check simply preserves the old draft.
async function degreeStepsReviewedBaselineState({state,catalog,model,pathway,index,readIndex,readAsset,Planner,Catalog,Sheet,Journey,asOf=new Date().toISOString().slice(0,10),subtle=globalThis.crypto?.subtle}) {
  const list=value=>Array.isArray(value)?value:[],object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{},own=(value,key)=>Object.hasOwn(object(value),key);
  const nonempty=value=>Array.isArray(value)?value.length>0:value&&typeof value==='object'?Object.keys(value).length>0:Boolean(value);
  const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value?Date.parse(value+'T00:00:00Z'):null;
  try {
    if(!state||state.version!==3||!Array.isArray(state.learning)||state.learning.length||!model||!pathway||pathway.modelId!==model.id||state.selectedPathwayId!==pathway.id||!subtle||typeof readAsset!=='function')return null;
    const snapshot=JSON.stringify(state),scenario=object(state.scenarios?.[model.id]);
    // An empty choice object alone is harmless. Any saved scenario settings,
    // versions, imported models, course picks or progress belong to the student.
    if(Object.keys(object(state.scenarios)).some(key=>key!==model.id)||Object.keys(scenario).some(key=>key!=='optionSelections')||own(scenario,'optionSelections')&&nonempty(scenario.optionSelections)||Object.keys(object(state.sheet?.slotChoices)).length)return null;
    if(['baseline','whatIf','templateOrigin','legacyImported','sourceCurricula','customCurricula','auditDrafts','auditCurricula','discoveredCurricula','importedCurricula','courseProgress','savings'].some(key=>nonempty(state[key]))||nonempty(state.sheet?.courseProgress))return null;
    if(!['',undefined,'open'].includes(state.profile?.proctoringPreference)||!['',undefined,'mixed'].includes(state.profile?.assessmentPreference)||['speed','cost'].includes(state.profile?.priority))return null;
    if(state.profile?.modality&&state.profile.modality!=='any'&&!list(pathway.modalities).includes(state.profile.modality)||state.profile?.classroomImportance==='essential'&&!list(pathway.modalities).includes('campus'))return null;
    const publication=catalog?.publicationIndex,level=Catalog.publicationLevel(model.level||pathway.level),published=list(publication?.plans).find(entry=>entry.modelId===model.id&&entry.publicationReady===true&&entry.level===level&&list(entry.routeIds).includes(pathway.id));
    const fingerprint=Catalog.publicationModelFingerprint(model,level);
    if(publication?.available!==true||!published||published.modelFingerprint!==fingerprint||!Catalog.publishedPlans(catalog,[model]).some(route=>route.id===pathway.id))return null;
    if(!index&&typeof readIndex==='function')index=await readIndex();
    if(index?.schemaVersion!==1||index.privateRecordsIncluded!==false||!/^academic-v1:[a-f0-9]{64}$/.test(index.registryRevision||'')||index.registryRevision!==publication.registryRevision||index.asOf!==publication.asOf||date(index.asOf)===null||date(asOf)===null||date(index.asOf)>date(asOf)||date(asOf)-date(index.asOf)>=30*86400000)return null;
    const baseline=Object.values(object(index.baselines)).find(entry=>entry.modelId===model.id&&entry.pathwayId===pathway.id);
    const balance=Planner.creditBalancePolicy?.(model);
    if(!baseline||baseline.qualityReady!==true||baseline.researchStatus!=='research-ready'||baseline.validation?.academicCountsValid!==true||baseline.validation?.policyChecksComplete!==true||!list(pathway.modalities).includes(baseline.modality)||model.degreeCreditBalancePolicy?.enabled===true&&!balance)return null;
    if(baseline.baselineSelection&&(baseline.baselineSelection.selected!=='published-only-baseline'||baseline.baselineSelection.publishedOnlyCandidate?.publicationReady!==true||JSON.stringify(baseline.rows)!==JSON.stringify(baseline.baselineSelection.publishedOnlyCandidate.rows)))return null;
    const hash=async text=>Array.from(new Uint8Array(await subtle.digest('SHA-256',new TextEncoder().encode(text))),byte=>byte.toString(16).padStart(2,'0')).join('');
    const {revision,...body}=index;
    if(revision!=='baselines-v1:'+await hash(JSON.stringify(body)))return null;
    // Same academic fingerprint as the build review. Review-date changes alone
    // do not create a new curriculum, but catalog/credit/course changes do.
    const ignored=new Set(['checked','checkedOn','checkedAt','reviewedOn','reviewedAt','evidenceChecked','evidenceCheckedOn','evidenceCheckedAt','mappingChecked','mappingCheckedOn','mappingCheckedAt','retrievedAt','updatedAt']);
    const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).filter(key=>!ignored.has(key)).sort().map(key=>[key,stable(value[key])])):value;
    const normalized={...model,...(level?{level}:{})},facts={};
    for(const key of ['id','school','title','level','format','modalities','catalog','catalogYear','catalogIdentity','creditSystem','totalCredits','institutionMinCredits','alternativeMaxCredits','externalMaxCredits','externalCreditPolicyBasis','residencyMinimumBasis','upperMinCredits','majorMinInstitutionCredits','majorInstitutionFraction','majorResidencyBasisCredits','majorResidencyMinCredits','majorResidencyFraction','majorResidencyBasis','upperGroupMinimums','residencyPolicy','appliedTransferWaiver','liberalArtsAllocation','courseCreditExclusions','gradePolicy','transferGradePolicy','transferRules','transferPolicyReview','existingCreditReview','policyEvidence','requirements','overlaps','graduationRequirements','pricing','publishedFees'])if(normalized[key]!==undefined)facts[key]=normalized[key];
    const identity=normalized.catalogIdentity,checked=date(identity?.checkedOn),https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}},sourceUrl=https(identity?.sourceUrl);
    if(identity?.kind==='reviewed-current-catalog'&&typeof identity.label==='string'&&identity.label.trim()&&identity.label===normalized.catalog&&checked!==null&&sourceUrl&&list(model.sources).some(source=>https(source.url)===sourceUrl&&[source.checked,source.checkedOn,source.checkedAt].some(value=>date(value)===checked))){facts.catalog={kind:'reviewed-current-catalog',sourceUrl};facts.catalogIdentity={kind:'reviewed-current-catalog',sourceUrl};}
    if(baseline.academicFingerprint!==await hash(JSON.stringify(stable(facts))))return null;
    // Validate only this route's relevant compiled inputs. Fetching the entire
    // six-megabyte research registry would add no course-level safety here.
    const inputs=object(index.inputs),paths=['/planner.js','/course-assessment.js','/data/curriculum-registry.json'];
    if(index.plannerHash!==inputs['/planner.js'])return null;
    const assets=await Promise.all(paths.map(async path=>{if(!/^[a-f0-9]{64}$/.test(inputs[path]||''))throw Error('Missing baseline input');const text=await readAsset(path);if(typeof text!=='string'||await hash(text)!==inputs[path])throw Error('Stale baseline input');return text;}));
    const registry=JSON.parse(assets[2]),entry=list(registry.models).find(item=>item.id===model.id&&list(item.routeIds).includes(pathway.id));
    if(!entry||typeof entry.path!=='string'||!/^data\/[A-Za-z0-9_./-]+\.json$/.test(entry.path)||entry.path.split('/').includes('..')||publication.curriculumFingerprint!==Catalog.publicationFingerprint(registry))return null;
    const modelPath='/'+entry.path;
    if(!/^[a-f0-9]{64}$/.test(inputs[modelPath]||''))return null;
    const modelText=await readAsset(modelPath);
    if(typeof modelText!=='string'||await hash(modelText)!==inputs[modelPath])return null;
    const pack=JSON.parse(modelText),current=list(pack.models||[pack]).find(item=>item.id===model.id);
    if(!current||Catalog.publicationModelFingerprint(current,level)!==fingerprint)return null;
    const rows=list(baseline.rows),requirements=list(model.requirements),selections={},providers=new Set(),sources=new Set(list(model.sources).map(source=>source.id));
    if(baseline.summary?.totalCredits!==model.totalCredits||rows.length!==requirements.length||new Set(rows.map(row=>row.requirementId)).size!==rows.length)return null;
    const inactiveBalance=row=>Boolean(balance?.balanceRequirementIds.includes(row.requirementId)&&row.credits===0&&row.optionId===null&&row.provider===null&&row.code===null);
    for(const row of rows){
      const requirement=requirements.find(item=>item.id===row.requirementId),option=list(requirement?.options).find(item=>item.id===row.optionId&&item.provider===row.provider&&item.code===row.code&&item.credits===row.credits);
      if(row.status!=='planned'||!requirement||row.selectionRequired)return null;
      if(inactiveBalance(row)){if(requirement.credits!==0)return null;continue;}
      const derived=balance?.balanceRequirementIds.includes(row.requirementId),binding=balance?.equivalencies.find(item=>item.requirementId===row.requirementId);
      const quantityMatches=row.credits===requirement.credits||derived&&requirement.credits===0&&row.credits===requirement.options[0]?.credits||binding&&row.credits===binding.awardedCredits&&binding.options.some(item=>item.optionId===row.optionId&&item.provider===row.provider&&item.code===row.code);
      if(!option||!quantityMatches||option.selectionRequired||option.evidence!=='published'||typeof option.code!=='string'||!option.code.trim()||!list(option.sourceIds).length||!option.sourceIds.every(id=>sources.has(id))||!Planner.assessmentAllowsOption(model,option,{proctoringPreference:state.profile?.proctoringPreference},requirement.id))return null;
      if(!derived)selections[requirement.id]=option.id;if(option.provider!=='University')providers.add(option.provider);
    }
    const selectedProviders=[...new Set([...Sheet.scenario(state,model.id).providers,...list(model.defaultProviders),...providers])];
    // First replay the exact receipt-verified route. Its rows are a proposed
    // starting point, not course choices the student has explicitly locked.
    const control={...state,scenarios:{...object(state.scenarios),[model.id]:{...scenario,providers:selectedProviders,allowConditional:false,optionSelections:selections}}},draft=Journey.buildDraft(control,catalog,[model]),plan=draft.plan;
    if(draft.targetReviewNeeded||draft.program?.id!==model.id||draft.pathway?.id!==pathway.id||!plan||plan.validation?.valid!==true||plan.validation?.academicCountsValid!==true||plan.validation?.policyChecksComplete!==true||plan.totals?.reported!==0||plan.totals?.confirmed!==0||plan.totals?.external!==baseline.summary.transferCredits||plan.totals?.institutional!==baseline.summary.universityCredits||plan.totals?.accounted!==model.totalCredits||list(plan.rows).length!==rows.length)return null;
    if(!rows.every(row=>{const actual=plan.rows.find(item=>item.requirementId===row.requirementId);return actual?.status==='planned'&&actual.credits===row.credits&&(actual.option?.id??null)===row.optionId&&(actual.option?.provider??null)===row.provider&&(actual.option?.code??null)===row.code;}))return null;
    const suggestedChoices={version:1,modelId:model.id,catalogYear:model.catalogYear||model.catalog,format:model.format,creditSystem:model.creditSystem,totalCredits:model.totalCredits,checkedOn:index.asOf,reviewId:index.revision,sourceIds:[...new Set(rows.filter(row=>!inactiveBalance(row)).flatMap(row=>requirements.find(requirement=>requirement.id===row.requirementId).options.find(option=>option.id===row.optionId).sourceIds))],optionSelections:selections};
    const next={...state,scenarios:{...object(state.scenarios),[model.id]:{...scenario,providers:selectedProviders,allowConditional:false,suggestedChoices}}},optimized=Journey.buildDraft(next,catalog,[model]),improved=optimized.plan;
    if(optimized.targetReviewNeeded||optimized.program?.id!==model.id||optimized.pathway?.id!==pathway.id||!improved?.validation?.valid||improved.totals?.reported!==0||improved.totals?.confirmed!==0||improved.totals?.accounted!==model.totalCredits||list(improved.rows).length!==rows.length||!list(improved.rows).every(row=>row.status==='planned'&&!row.selectionRequired&&(balance?.balanceRequirementIds.includes(row.requirementId)&&row.creditBalanceDerived===true&&row.credits===0&&row.option===null||row.option?.evidence==='published'&&typeof row.option.code==='string'&&row.option.code.trim())))return null;
    return JSON.stringify(state)===snapshot?next:null;
  } catch {return null;}
}
if(typeof module==='object'&&module['exports'])module['exports']={reviewedBaselineState:degreeStepsReviewedBaselineState};
(function () {
  'use strict';
  if(typeof window==='undefined'||typeof document==='undefined')return;
  const $ = id => document.getElementById(id), Sheet = window.DegreeSheet, Guide = window.DegreeGuide, Planner = window.DegreePlanner, Journey = window.DegreeJourney;
  const KEY = 'degreepath-guide-v3';
  const query = new URLSearchParams(location.search), task = ['credits','cost-time','checks','next','download','preferences','ask-school'].includes(query.get('task')) ? query.get('task') : '';
  // Course entry is shared: My courses, the credits-worth view and the degree finder open this same task and get their own way back.
  const RETURN_PAGES = Object.freeze({courses:['courses.html','Back to My courses'],'credits-worth':['credits-worth.html','Back to degree matches'],degrees:['start.html','Back to Find a degree'],programs:['programs.html','Back to Find a degree']});
  const returnPage = task==='credits' || query.get('from')==='courses' ? RETURN_PAGES[query.get('from')] || null : null;
  const importFrom = () => ['courses','compare','credits-worth','degrees','programs'].includes(query.get('from')) ? query.get('from') : 'plan';
  if(task)document.body.classList.add('portal-task-page');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone = value => JSON.parse(JSON.stringify(value));
  const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
  const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const schoolKey = name => ({'Thomas Edison State University':'tesu','Liberty University':'liberty','University of Maine at Presque Isle':'umpi','Western Governors University':'wgu','Charter Oak State College':'cosc','Southern New Hampshire University':'snhu','Purdue Global':'purdue-global'}[name] || slug(name));
  const safeURL = value => { try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const link = (href,title) => safeURL(href) ? '<a href="'+esc(safeURL(href))+'" target="_blank" rel="noopener">'+esc(title)+'</a>' : esc(title);
  // Links out to course providers go through the shared outbound helper (outbound.js), which only renders the link.
  const providerLink = (href,title,provider,className='') => { if(!window.DegreeOutbound) return className ? '<a class="'+className+'" href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(title)+'</a>' : link(href,title); const url = className ? href : safeURL(href); return url ? window.DegreeOutbound.link({href:url,html:esc(title),provider,className}) : esc(title); };
  // Anonymous aggregate counters (growth-metrics.js). Only the event name and a fixed detail are sent.
  const growth = (event,extra={}) => { try { window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event,context:'workspace',...extra}})); } catch { /* Measurement never blocks the worksheet. */ } };
  const opts = (items,value) => items.map(item => {const a=Array.isArray(item)?item:[item,item];return '<option value="'+esc(a[0])+'"'+(String(a[0])===String(value)?' selected':'')+'>'+esc(a[1])+'</option>';}).join('');
  const button = (action,title,kind='secondary') => '<button type="button" class="button '+kind+' small" data-action="'+action+'">'+title+'</button>';
  const field = (name,title,value,type='text',attrs='') => '<label class="sheet-field"><span>'+esc(title)+'</span><input name="'+name+'" type="'+type+'" value="'+esc(value??'')+'" '+attrs+'></label>';
  const select = (name,title,values,value) => '<label class="sheet-field"><span>'+esc(title)+'</span><select name="'+name+'">'+opts(values,value)+'</select></label>';
  const labels = {balanced:'Balanced',transfer:'More outside courses',speed:'Fastest',cost:'Lowest cost',general:'General education',core:'Business core',major:'Major requirements',electives:'Electives','area-of-study':'Area of study',institutional:'University requirements'};
  let state,catalog,models=[],sources=[],sourceChecked='',pathway,program,plan,match,input,guidance,targetReviewNeeded=false,targetIssues=[],targetUnknowns=[],mapAvailable=false,saveOK=true,imported=[],dialogRow=null,printView=false,restoreFocus=null,restoreFocusContext=null;
  let evidenceProgramKey='',courseCatalog={courses:[]},courseView,progressFilter='all',groupMode=new URLSearchParams(location.search).get('group')==='section'?'section':'how',sectionOpen=new Map(),progressCorrection=null,planNext=null,planNextCourseId='';
  let storageBaseline,externalRefresh=null,externalPending=false;
  let estimateRatesPromise,estimateRatesData=null,costSummaryEpoch=0,savingsTicket=0,dialogSavingsTicket=0,baselineIndexPromise,baselineIndex=null;
  // The degree's own unit (competency units for WGU), so headers, progress and lists never mix units and credits.
  const unitWord=count=>program?.auditProvenance?.requirementsBaseline?.scope==='requirements-only'&&program.auditProvenance.requirementsBaseline.creditUnitLabel==='catalog-equivalent credits'?(count===1?'catalog-equivalent credit':'catalog-equivalent credits'):Sheet.creditUnit(program?.creditSystem,count);
  const pendingDiscoveries=new Map();
  let courseUpdateReview=null;
  function attachPrivateCurricula(value) {
    catalog=DegreeProgramCatalog.attachSourceCurricula(catalog,value);
    if(window.AuditCurriculum)catalog=AuditCurriculum.attach(catalog,value);
    const all=new Map(models.map(model=>[model.id,model]));
    [...DegreeProgramCatalog.sourceModels(value),...(window.AuditCurriculum?AuditCurriculum.models(value):[])].forEach(model=>all.set(model.id,model));models=[...all.values()];
  }
  function auditURL(route=pathway) {const current=route?.id===pathway?.id?program:null;return AuditCurriculum.launchURL({school:route?.school||state.profile.school,degree:route?.title||state.profile.degree,programId:route?.id||state.selectedPathwayId,level:route?.level,modality:route?.modalities?.length===1?route.modalities[0]:'',creditSystem:route?.creditSystem||current?.creditSystem,sourceUrl:route?.url||route?.sources?.find(source=>safeURL(source.url))?.url,catalog:route?.catalog||current?.catalog});}
  function discoveryReason(result) {return result?.reason||result?.reasons?.[0]?.message||'The official requirements need a degree audit before a plan can be built.';}
  async function ensureRouteModels(routes) {
    const targets=(Array.isArray(routes)?routes:[routes]).filter(Boolean).flatMap(route=>[route,...DegreeProgramCatalog.variants(route,catalog)]).filter(route=>route.modelId&&!models.some(model=>model.id===route.modelId));
    if(!targets.length||!DegreeProgramCatalog.modelsForRoutes)return;
    const loaded=await DegreeProgramCatalog.modelsForRoutes(targets,{includeLegacy:false}),all=new Map(models.map(model=>[model.id,model]));
    loaded.forEach(model=>all.set(model.id,model));models=[...all.values()];
  }
  function rememberPending(previous,route) {const pending=pendingDiscoveries.get(route.id);return pending?DegreeProgramCatalog.rememberDiscovery(previous,pending):previous;}
  function reportYear() {const saved=Sheet.catalogYear(settings().reportCatalogYear),known=Sheet.programCatalog(program),year=new Date().getFullYear()-(new Date().getMonth()<7?1:0);return /^\d{6}$/.test(known)&&!/^\d{6}$/.test(saved)?known:saved||known||year+'-'+(year+1);}
  function evidenceTarget(row) {return {kind:'course',programId:program.id,requirementId:row.requirementId,courseId:row.option.id,catalogYear:reportYear()};}
  function creditPostTarget(row) {
    const option=row?.option;if(!window.DegreeCreditPost||!program||!option||option.provider==='University'||!option.code)return null;
    const schoolId=pathway?.schoolId||creditPostSchoolId;if(!schoolId)return null;
    const courseKey=DegreeCreditPost.courseKey(option.provider,option.code);if(!courseKey)return null;
    return {schoolId,courseKey};
  }
  let creditPostSchoolId='';
  async function loadCreditPostSchool(){
    if(creditPostSchoolId||!pathway?.id)return creditPostSchoolId;
    if(pathway.schoolId){creditPostSchoolId=pathway.schoolId;return creditPostSchoolId;}
    try{
      const [registry,rankings]=await Promise.all([
        fetch('data/curriculum-registry.json').then(response=>response.ok?response.json():null),
        fetch('data/college-rankings.json').then(response=>response.ok?response.json():null)
      ]);
      const route=(registry?.routes||[]).find(item=>item.id===pathway.id);
      const named=(registry?.routes||[]).find(item=>item.school===pathway.school&&item.schoolId);
      const ranked=(rankings?.schools||[]).find(item=>item.name===pathway.school||item.name===program?.school);
      creditPostSchoolId=route?.schoolId||named?.schoolId||ranked?.id||String(pathway.school||program?.school||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
    }catch{creditPostSchoolId='';}
    return creditPostSchoolId;
  }
  function creditPostPlaceholder(row) {
    const target=creditPostTarget(row);if(!target)return '';
    return DegreeCreditPost.placeholder(target).replace('data-credit-post ', 'data-credit-post data-requirement="'+esc(row.requirementId)+'" ');
  }
  async function mountCreditPosts() {
    if(!window.DegreeCreditPost||!program)return;
    await loadCreditPostSchool();
    if(!creditPostSchoolId)return;
    const rows=(plan?.rows||[]).filter(row=>creditPostTarget(row));
    const targets=rows.map(row=>{const target=creditPostTarget(row);return target?{...target,requirementId:row.requirementId}:null;}).filter(Boolean);
    if(!targets.length)return;
    await DegreeCreditPost.mountPlanner(document,targets);
  }
  function courseOutcomeButton(row,label) {
    if(!window.DegreeEvidence||!program||row.option?.provider==='University'||!reqFor(row).options.some(o=>o.id===row.option?.id))return '';
    const target=evidenceTarget(row),summary=DegreeEvidence.getSummary(target);
    if(!label&&!summary?.reportCount)return '';
    return '<button type="button" class="sheet-outcome-button" data-outcome-row="'+esc(row.requirementId)+'" aria-label="View school outcomes for '+esc(row.option.title)+'">'+(summary?.reportCount?DegreeEvidence.badgeHTML(summary):esc(label||'Student outcomes'))+'</button>';
  }
  function loadOutcomes(refresh=false) {
    if(!program||!window.DegreeEvidence)return;const key=program.id+'|'+reportYear();if(!refresh&&key===evidenceProgramKey)return;evidenceProgramKey=key;
    DegreeEvidence.loadProgram(program.id,reportYear(),refresh).then(()=>{if(program&&program.id+'|'+reportYear()===key)renderGrid();}).catch(()=>{if(evidenceProgramKey===key)evidenceProgramKey='';});
  }
  function read(key) {try{return localStorage.getItem(key);}catch{return null;}}
  function savedRaw(){try{return localStorage.getItem(KEY);}catch{throw Error('Device storage is unavailable. Your saved courses have not been replaced.');}}
  function storedPlan(){
    const raw=savedRaw();
    if(raw===null){if(storageBaseline!==null&&storageBaseline!==undefined)throw Error('Your saved draft was removed in another window. This page has not restored or replaced it.');return{raw,state};}
    let saved;try{saved=JSON.parse(raw);}catch{throw Error('Your saved plan could not be read. It has not been replaced. Keep a private backup before restoring your data.');}
    if(saved?.version!==3||!saved.profile||typeof saved.profile!=='object'||Array.isArray(saved.profile)||!Array.isArray(saved.learning))throw Error('Your saved plan needs recovery. It has not been replaced.');
    attachPrivateCurricula(saved);return{raw,state:Journey.initialize(saved,null,catalog)};
  }
  function externalNotice(message){
    externalPending=true;const node=$('sheet-error');node.hidden=false;node.innerHTML='<p>'+esc(message)+'</p><button type="button" class="button secondary" data-action="refresh-saved">Refresh saved plan</button>';
    if($('sheet-dialog').open){let warning=$('sheet-dialog-update');if(!warning){warning=document.createElement('p');warning.id='sheet-dialog-update';warning.setAttribute('role','alert');$('sheet-dialog-content').prepend(warning);}warning.textContent=message+' Your unsaved text remains in this dialog. Close it to refresh the saved plan.';}
  }
  function changedDraft(){const error=Error('Your saved plan changed in another window. The latest work is safe. Refresh the plan, then repeat your change.');error.code='draft_changed';return error;}
  function assertCurrentDraft(expected=storageBaseline){
    try{if(savedRaw()===expected)return;}catch(error){externalNotice(error.message);throw error;}
    const error=changedDraft();externalNotice(error.message);void refreshSavedPlan();throw error;
  }
  async function refreshSavedPlan(){
    if(externalRefresh)return externalRefresh;
    externalRefresh=(async()=>{
      try{
        if($('sheet-dialog').open){externalNotice('Your plan changed in another window. Close this dialog when you are ready to refresh.');return false;}
        for(let attempt=0;attempt<2;attempt++){
          const current=storedPlan();if(current.raw===null)throw Error('Your saved draft is no longer available. This page has not restored or replaced it.');
          await ensureRouteModels(catalog.pathways.find(route=>route.id===(current.state.selectedPathwayId||current.state.profile?.pathwayId)));
          const latest=storedPlan();if(current.raw!==latest.raw)continue;
          if($('sheet-dialog').open){externalNotice('Your plan changed in another window. Close this dialog when you are ready to refresh.');return false;}
          state=latest.state;storageBaseline=latest.raw;externalPending=false;$('sheet-error').hidden=true;render();announce('Your latest saved courses and plan are now open.');return true;
        }
        throw changedDraft();
      }catch(error){externalNotice(error.message);return false;}
    })();
    try{return await externalRefresh;}finally{externalRefresh=null;}
  }
  function save() {assertCurrentDraft();try{const raw=JSON.stringify(state);localStorage.setItem(KEY,raw);storageBaseline=raw;saveOK=true;}catch{saveOK=false;}const node=$('sheet-save');if(node)node.textContent=saveOK?(program?.starterMode?'Changes saved':'Saved on this device'):'Changes could not be kept · download a copy';document.dispatchEvent(new CustomEvent('degreepath:save',{detail:{deviceSaved:saveOK}}));}
  let noticeTimer;
  function announce(message) {clearTimeout(noticeTimer);$('sheet-status').textContent=message;noticeTimer=setTimeout(()=>{$('sheet-status').textContent='';},6500);}
  function settings() {
    const key=pathway.modelId||pathway.id,s=Sheet.scenario(state,key),raw=models.find(m=>m.id===pathway.modelId);
    if(raw){
      const mapped=[...new Set(raw.requirements.flatMap(r=>r.options.map(o=>o.provider)))].filter(p=>p!=='University');
      const explicitProviders=Array.isArray(state.scenarios?.[key]?.providers);
      const defaults=Array.isArray(raw.defaultProviders)?[...new Set(raw.defaultProviders)].filter(p=>mapped.includes(p)):[...new Set([...s.providers,...mapped])];
      if(!explicitProviders||JSON.stringify(s.mappedProvidersReviewed)!==JSON.stringify(mapped)){
        // Newly researched sources become available in course preferences without
        // changing a student's saved selection, including an empty selection.
        s.providers=explicitProviders?[...s.providers]:defaults;s.mappedProvidersReviewed=mapped;
        state.scenarios={...state.scenarios,[key]:s};
      }
    }
    return s;
  }
  function updateSettings(changes) {const key=pathway.modelId||pathway.id;state.scenarios={...state.scenarios,[key]:{...settings(),...changes}};}
  function obsoleteCourseSelections(value=state,model=program) {
    const selections=value?.scenarios?.[model?.id]?.optionSelections;
    if(!model||!selections||typeof selections!=='object'||Array.isArray(selections))return [];
    const raw=models.find(candidate=>candidate.id===model.id),requirements=new Map();
    // Optional waivers can hide otherwise current requirements and options.
    for(const row of [...model.requirements,...(raw?.requirements||[]),...(raw?.transferWaiverVariant?.requirements||[])]){
      const current=requirements.get(row.id)||{row,optionIds:new Set()};
      row.options.forEach(option=>current.optionIds.add(option.id));requirements.set(row.id,current);
    }
    return Object.entries(selections).flatMap(([requirementId,optionId])=>{
      const requirement=requirements.get(requirementId);
      if(requirement?.optionIds.has(optionId))return [];
      const recorded=value.learning?.find(record=>record.evaluations?.some(evaluation=>evaluation.programId===model.id&&evaluation.requirementId===requirementId)),electives=/^free-electives-(\d+)$/.exec(requirementId);
      return [{requirementId,optionId,kind:requirement?'option':'requirement',label:requirement?.row.title||(recorded?[recorded.code,recorded.title].filter(Boolean).join(' · '):electives?electives[1]+'-credit free electives':'Earlier course choice')}];
    });
  }
  function courseChoiceUpdateNotice() {
    return obsoleteCourseSelections().length?'<div class="sheet-notice warning">Some saved course choices are no longer in this degree’s course list. '+button('update-course-choices','Update course choices','ghost')+'</div>':'';
  }
  function courseChoiceUpdateDialog() {
    const obsolete=obsoleteCourseSelections();
    if(!obsolete.length){courseUpdateReview=null;openDialog('<h2>Your course choices are current.</h2><p>No earlier choices need to be removed from this degree plan.</p>','Current course choices');return;}
    courseUpdateReview={programId:program.id,modelFingerprint:DegreeProgramCatalog.publicationModelFingerprint(program,pathway.level),selections:JSON.stringify(state.scenarios?.[program.id]?.optionSelections||{})};
    const rows=obsolete.map(item=>{
      const current=plan.rows.find(row=>row.requirementId===item.requirementId);
      const proposed=item.kind!=='option'?'':current&&['reported','confirmed'].includes(current.status)?'<p>Your original recorded course stays in this requirement.</p>':current?.option&&!current.selectionRequired&&!current.option.selectionRequired?'<p>Current proposed choice: '+esc(current.option.title)+' · '+esc(current.option.provider==='University'?program.school:current.option.provider)+'.</p>':'<p>Choose a course for this requirement after updating.</p>';
      return '<li><strong>'+esc(item.label)+'</strong><p>'+esc(item.kind==='requirement'?'This requirement is no longer in the current course list.':'Your earlier course option is no longer listed for this requirement.')+'</p>'+proposed+'</li>';
    }).join('');
    openDialog('<h2>Update your course choices.</h2><p>Your degree’s course list has changed. Refresh only the earlier choices listed below; supported choices stay selected.</p><ul>'+rows+'</ul><p>Your completed courses, grades, school evaluations and notes stay the same. Your earlier choices will be kept in Saved versions.</p><form id="sheet-course-update-form"><div class="sheet-actions"><button type="submit" class="button primary">Update course choices</button><button type="button" class="button secondary" data-action="keep-course-choices">Keep my earlier choices</button></div><p role="alert"></p></form><details class="sheet-detail"><summary>Keep a private backup or manage saved versions</summary><p>'+button('backup','Download private backup','ghost')+' <a href="compare-plans.html">Manage Saved versions</a></p></details>','Update course choices');
  }
  function archiveCourseChoices(modelFingerprint=DegreeProgramCatalog.publicationModelFingerprint(program,pathway.level)) {
    const snapshots=state.whatIf?.snapshots;
    if(snapshots!==undefined&&!Array.isArray(snapshots))throw Error('Your saved versions could not be read. Download a private backup before changing these choices.');
    const id='course-update:'+DegreeProgramCatalog.publicationFingerprint({pathwayId:pathway.id,modelFingerprint,targetIdentity:DegreeProgramCatalog.targetIdentity(state,{pathway,program}),priority:state.profile?.priority,settings:state.scenarios?.[program.id]||{},savings:state.savings?.[program.id]||{}});
    if((snapshots||[]).length>=20&&!(snapshots||[]).some(snapshot=>snapshot.id===id))throw Error('Your saved versions are full. Remove an older version in Compare plans, then try again. Your current choices are unchanged.');
    return DegreePlanComparison.saveScenario(state,{state,pathway,program,plan,match,input,guidance},'Before course update · '+pathway.title,id);
  }
  function saveCourseChoiceUpdate(next) {
    const previous=state,candidate=Journey.buildDraft(next,catalog,models);
    if(!candidate.plan||candidate.program?.id!==program.id||candidate.pathway?.id!==pathway.id)throw Error('The updated course list could not be opened for this exact degree. Your earlier choices are unchanged.');
    state=candidate.state;
    try {save();if(!saveOK)throw Error('This update could not be saved. Your earlier course choices and records are unchanged.');}
    catch(error){state=previous;generate();error.code=error.code||'course_update_failed';throw error;}
    render({persist:false});
  }
  function applyCourseChoiceUpdate() {
    const pending=courseUpdateReview;
    if(!pending||pending.programId!==program?.id||pending.modelFingerprint!==DegreeProgramCatalog.publicationModelFingerprint(program,pathway.level)||pending.selections!==JSON.stringify(state.scenarios?.[program.id]?.optionSelections||{}))throw Error('This plan changed. Reopen Update course choices to review it again.');
    assertCurrentDraft();
    const obsolete=obsoleteCourseSelections();if(!obsolete.length)throw Error('These choices are already current. Reopen the plan to review it.');
    const next=archiveCourseChoices(pending.modelFingerprint);
    const obsoleteIds=new Set(obsolete.map(item=>item.requirementId)),scenario=next.scenarios?.[program.id]||{};
    next.scenarios={...next.scenarios,[program.id]:{...scenario,optionSelections:Object.fromEntries(Object.entries(scenario.optionSelections||{}).filter(([key])=>!obsoleteIds.has(key)))}};
    next.journey={...next.journey,planReviewed:false,schoolContacted:false};
    saveCourseChoiceUpdate(next);courseUpdateReview=null;closeDialog(true);announce('Course choices updated. Your earlier choices are in Saved versions; your course records and notes are unchanged.');
  }
  function generate() {
    state=DegreeProgramCatalog.resolveTarget(state,catalog).state;
    const draft=Journey.buildDraft(state,catalog,models);
    ({state,pathway,program,plan,match,input,guidance}=draft);targetReviewNeeded=draft.targetReviewNeeded===true;targetIssues=draft.targetIssues||[];targetUnknowns=draft.targetUnknowns||[];mapAvailable=draft.mapAvailable===true;
  }
  function personalEstimateSettings(current) {
    return {...current.state?.scenarios?.[current.program?.id],...current.state?.savings?.[current.program?.id]};
  }
  function currentEstimate(current,node) {
    return program===current.program&&plan===current.plan&&node?.isConnected!==false;
  }
  function researchedEstimate(current) {
    if(!window.DegreePlanEstimate||!window.DegreePlanEstimateView||!current.program||!current.plan)return Promise.resolve(null);
    if(!estimateRatesPromise)estimateRatesPromise=fetch('data/plan-estimate-rates.json').then(response=>{if(!response.ok)throw Error('Estimate rates unavailable');return response.json().then(data=>{estimateRatesData=data;const slot=document.getElementById('sheet-route-difference');if(slot)slot.innerHTML=startingRouteNoteHTML();return data;});}).catch(error=>{estimateRatesPromise=null;throw error;});
    return estimateRatesPromise.then(rates=>window.DegreePlanEstimate.calculate({program:current.program,plan:current.plan,rates})).catch(()=>null);
  }
  // The published starting route for this exact degree, used only to explain why this
  // worksheet's outside credits differ from it. It never changes the student's choices.
  // Plans that still need school confirmation keep their open questions on the
  // worksheet, as in the plan finder. The index is optional: when it cannot load
  // the worksheet works as before and shows nothing new.
  // Requirements whose course changed on the last preferences update; shown until the next update or reload (never saved).
  let replacedRows=new Set();
  let planIndex=null,planIndexPromise=null,displayedProgramRequirements='',displayedCourseAssessments='';const schoolCheckHiddenKey='degreepath-school-check-hidden';let schoolCheckHiddenMemory=[];
  function loadPlanIndex() {
    if(typeof fetch!=='function')return Promise.resolve(null);
    if(!planIndexPromise)planIndexPromise=Promise.resolve().then(()=>fetch('data/plan-library-index.json')).then(response=>{if(!response.ok)throw Error('Plan index unavailable');return response.json();}).then(data=>{planIndex=data&&typeof data==='object'&&!Array.isArray(data)?data:null;renderSchoolCheck();return planIndex;}).catch(()=>{planIndexPromise=null;return null;});
    return planIndexPromise;
  }
  // Row-by-row review for plans that open while they need school confirmation (course-plan-view.js reads it).
  let optionReviewPromise=null;
  function loadOptionReview() {
    if(typeof fetch!=='function')return Promise.resolve(null);
    if(!optionReviewPromise)optionReviewPromise=Promise.resolve().then(()=>fetch('data/option-review.json')).then(response=>{if(!response.ok)throw Error('Option review unavailable');return response.json();}).then(data=>{const models=data&&data.schemaVersion===1&&data.models&&typeof data.models==='object'?data.models:null;window.DegreeOptionReview=models;if(models&&program&&models[program.id])render({persist:false});return models;}).catch(()=>{optionReviewPromise=null;return null;});
    return optionReviewPromise;
  }
  const rowReview=(req,option)=>window.DegreeCoursePlanView?.reviewLabel?.(req,option,window.DegreeCoursePlanView.reviewMap(program))||'';
  // Settled and unsettled rows in the current plan, so the student knows exactly what to confirm.
  function rowReviewSummaryHTML() {
    const View=window.DegreeCoursePlanView,review=View?.reviewMap?.(program);if(!review||!plan)return '';
    const counts={settled:0,choose:0,conditional:0,confirm:0};
    for(const row of visiblePlanRows()){if(['confirmed','reported'].includes(row.status))continue;const req=program.requirements.find(item=>item.id===row.requirementId),kind=View.reviewKind(req,row.option,review);if(kind)counts[kind]++;}
    const open=counts.choose+counts.conditional+counts.confirm;if(!open)return '';
    const parts=[counts.choose?counts.choose+' you choose':'',counts.conditional?counts.conditional+' count'+(counts.conditional===1?'s':'')+' only if a condition is met':'',counts.confirm?counts.confirm+' to confirm with the school':''].filter(Boolean);
    return '<p class="sheet-row-review" data-row-review><strong>'+counts.settled+' course'+(counts.settled===1?' is':'s are')+' settled</strong> (school requirements or published matches for this degree). <strong>'+open+' to check:</strong> '+esc(parts.join(' · '))+'. Each one is labelled in your plan.</p>';
  }
  function schoolCheckHidden() {
    try{const value=JSON.parse(sessionStorage.getItem(schoolCheckHiddenKey)||'[]');if(Array.isArray(value))return value.filter(id=>typeof id==='string').slice(-50);}catch{/* Session storage is optional. */}
    return schoolCheckHiddenMemory;
  }
  function setSchoolCheckHidden(routeId,hidden) {
    const next=[...schoolCheckHidden().filter(id=>id!==routeId),...(hidden?[routeId]:[])];schoolCheckHiddenMemory=next;
    try{sessionStorage.setItem(schoolCheckHiddenKey,JSON.stringify(next));}catch{/* The choice still holds for this page. */}
  }
  // The student's own email to the school, built from this plan's open questions (see DegreeSheet.schoolEmail).
  function studentSchoolEmail() {
    const courses=[...new Set((plan?.rows||[]).map(row=>row.option).filter(option=>option&&option.provider&&option.provider!=='University').map(option=>option.provider+' '+option.title))];
    const format=(pathway?.modalities||[]).length===1?(pathway.modalities[0]==='campus'?'on campus':'online'):'';
    const slotChoices=program?(plan?.rows||[]).map(row=>{const slot=openSlot(row),pick=slot&&Sheet.slotChoice(state,program.id,row.requirementId);return pick?slotChoiceText(pick)+' for '+slot.label:'';}).filter(Boolean):[];
    return Sheet.schoolEmail(planIndex,pathway?.id,{title:pathway?.title,school:pathway?.school,modalities:pathway?.modalities,format,courses,slotChoices});
  }
  // Where the email goes, named with the school page the address came from; a school with no published address gets its contact page.
  function schoolEmailHint(email) {
    const c=email.contact;
    if(c&&c.email)return 'Goes to '+esc(c.office)+' ('+esc(c.email)+', <a href="'+esc(c.source)+'" target="_blank" rel="noopener">published by the school</a>).';
    if(c&&c.contactPage)return 'Paste it into <a href="'+esc(c.contactPage)+'" target="_blank" rel="noopener">'+esc(c.office.replace(/ (Enrollment Specialists|enrollment)$/,''))+'’s contact form</a>.';
    return 'Send it to the school’s admissions or transfer office.';
  }
  // One primary action: email the school when it publishes an address, otherwise copy the ready-made question.
  function schoolEmailActionsHTML() {
    const email=studentSchoolEmail();if(!email)return '';
    const asks=email.questions.length,copy=asks===1?'Copy my question':'Copy my '+asks+' questions',hasAddress=!!email.contact?.email;
    const primary=hasAddress?'<a class="button" href="'+esc(email.mailto)+'" data-school-email="open">Email the school</a><button type="button" class="button ghost small" data-action="copy-school-email">Copy the email</button>':'<button type="button" class="button" data-action="copy-school-email" data-school-email="copy">'+copy+'</button>';
    return '<div class="sheet-school-email">'+primary+'<p class="sheet-school-email-hint">'+schoolEmailHint(email)+'</p></div>';
  }
  // The questions and any quoted handbook rows stay available, folded behind one line.
  function schoolDetailsHTML(notice) {
    const asks=notice.asks.length?'<ul class="sheet-school-asks">'+notice.asks.map(question=>'<li>'+esc(question)+'</li>').join('')+'</ul>':'';
    const rows=notice.rows.length?'<ul class="sheet-school-rules">'+notice.rows.map(row=>'<li><strong>'+esc(row.label)+': '+esc(String(row.credits))+' '+esc(row.unit)+' credits</strong><q>'+esc(row.quote)+'</q></li>').join('')+'</ul>':'';
    return '<details class="sheet-school-details"><summary>'+esc(notice.detailsLabel)+'</summary>'+asks+rows+rowReviewSummaryHTML()+'</details>';
  }
  function schoolCheckHTML() {
    const routeId=pathway?.id,notice=Sheet.schoolNotice(planIndex,routeId,{school:pathway?.school}),questions=Sheet.schoolQuestions(planIndex,routeId);if(!notice)return '';
    if(schoolCheckHidden().includes(routeId))return '<section class="sheet-school-check is-collapsed" aria-label="Needs school confirmation"><p><strong>'+questions.length+' question'+(questions.length===1?'':'s')+' to ask the school</strong> before you pay for courses.</p><button type="button" class="button ghost small" data-action="show-school-check" aria-expanded="false" aria-controls="sheet-school-check">Show questions</button></section>';
    return '<section class="sheet-school-check" aria-labelledby="sheet-school-check-title"><div class="sheet-school-check-head"><h2 id="sheet-school-check-title">Confirm with the school first</h2><button type="button" class="button ghost small" data-action="hide-school-check" aria-expanded="true" aria-controls="sheet-school-check">Hide</button></div><p class="sheet-school-lead">'+esc(notice.lead)+'</p>'+schoolEmailActionsHTML()+leadActionsHTML()+schoolDetailsHTML(notice)+'</section>';
  }
  // Optional extra actions from leads.js (school contact request, Plan review link). Empty unless a feature is on;
  // they never change the plan, its courses or their order.
  // They sit inside the school notice, below its one primary action, or on their own when the plan has none.
  function leadActionsHTML() {
    return task||!pathway?'':(window.DegreeLeads?.actionsHTML({planId:pathway.id,school:pathway.school,title:pathway.title})||'');
  }
  function renderLeadActions() {
    const node=$('sheet-lead-actions');if(!node)return;
    const html=Sheet.schoolQuestions(planIndex,pathway?.id).length?'':leadActionsHTML();
    if(node.innerHTML!==html)node.innerHTML=html;node.hidden=!html;
  }
  function renderSchoolCheck(focusAction) {
    renderLeadActions();
    renderProgramRequirements();
    renderCourseAssessments();
    const node=$('sheet-school-check');if(!node)return;
    const html=task||!pathway?'':schoolCheckHTML();if(node.innerHTML!==html)node.innerHTML=html;node.hidden=!html;
    if(planIndex)renderGlance();
    renderPlanStatus();
    if(focusAction)node.querySelector('[data-action="'+focusAction+'"]')?.focus();
  }
  function renderProgramRequirements() {
    const node=$('sheet-program-requirements');if(!node)return;
    const entry=planIndex?.plans?.[pathway?.id]?.fit,edition=value=>String(value||'').replace(/[–—]/g,'-'),format=/^online$/i.test(program?.format||'')?'online':/^(residential|campus|on campus)$/i.test(program?.format||'')?'campus':null;
    const scoped=entry&&program&&entry.modelId===program.id&&entry.modelId===pathway?.modelId&&edition(entry.catalogYear)===edition(program.catalogYear||program.catalog)&&entry.modality===format;
    const codes=new Set((program?.requirements||[]).map(row=>String(row.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'')));
    const fit=scoped?{...entry,programRequirements:(entry.programRequirements||[]).filter(fact=>fact.scope!=='course'||Array.isArray(fact.courseCodes)&&fact.courseCodes.length&&fact.courseCodes.every(code=>codes.has(String(code).toUpperCase().replace(/[^A-Z0-9]/g,''))))}:null;
    const html=task||!fit?'':window.DegreeProgramOpportunities?.requirementsHTML?.(fit,{compact:true})||'';
    // Disclosure state is presentation only; ordinary course updates do not close it.
    if(displayedProgramRequirements!==html){node.innerHTML=html;displayedProgramRequirements=html;}node.hidden=!html;
  }
  function renderCourseAssessments() {
    const node=$('sheet-course-assessments');if(!node)return;
    const Assessment=window.DegreeCourseAssessment,View=window.DegreeCourseAssessmentView;
    const summary=!task&&program&&plan&&Assessment?.summarize?Assessment.summarize(program,plan):null;
    const html=summary&&View?.render?View.render(summary,{compact:true}):'';
    // An open disclosure stays open while ordinary course updates leave its contents unchanged.
    if(displayedCourseAssessments!==html){node.innerHTML=html;displayedCourseAssessments=html;}node.hidden=!html;
  }
  // Phone glance (≤700px only; wider screens never show it): what the plan is, its headline
  // numbers and cost line, a jump to the courses, and one-line disclosures for the secondary
  // panels (credit breakdown and starting-route notes, school questions, estimate details),
  // which stay folded on phones until opened. Folding is presentation only; nothing is saved.
  const phoneFolds=new Set();let glanceCost=null;
  function glanceHTML() {
    if(task||!pathway||!plan||!program)return '';
    const route=window.DegreePlanRoute?.build({state,pathway,program,plan,match,input,guidance},projection());
    if(!route?.available)return '';
    const phase=id=>route.phases.find(item=>item.id===id),number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
    const questions=Sheet.schoolQuestions(planIndex,pathway.id).length,savings=$('sheet-savings'),costShown=Boolean(savings&&!savings.hidden);
    const fold=(group,controls,title,detail)=>'<li data-glance-fold="'+group+'"><button type="button" class="sheet-glance-fold" data-phone-fold="'+group+'" aria-expanded="'+phoneFolds.has(group)+'" aria-controls="'+controls+'"><span><strong>'+title+'</strong><small>'+esc(detail)+'</small></span><i aria-hidden="true"></i></button></li>';
    const draft={state,pathway,program,plan,match,input,guidance},next=simplePlan()&&window.DegreePlanHome?.nextWin(state,draft);
    const unmatched=(match?.unmatched||[]).filter(record=>record.status==='earned').length;
    const notes=[route.needsCourseCredits?'<span>'+esc(number(route.needsCourseCredits)+' '+route.unit+' still need a course')+'</span>':'',unmatched?'<a href="courses.html?tab=mine">'+unmatched+' past course'+(unmatched===1?'':'s')+' not matched</a>':''].filter(Boolean).join('');
    const nextHTML=next?'<a class="sheet-glance-next" href="'+esc(next.href)+'"><span><small>Next step:</small> <strong>'+esc(next.title)+'</strong></span><span class="sheet-glance-next-label">'+esc(next.label)+'</span></a>':'';
    // The fold summaries carry the headline numbers and cost line, so they stay visible while the panels are folded.
    const folds=[fold('progress','sheet-route sheet-summary','Your degree: <span data-glance-total>'+esc(number(phase('degree').value)+' '+route.unit)+'</span>',number(phase('outside').value)+' outside · '+number(phase('university').value)+' university · '+number(phase('completed').value)+' finished'),
      costShown?fold('cost','sheet-savings',glanceCost?esc(glanceCost.label)+' <span data-glance-cost>'+esc(glanceCost.amount)+'</span>':'Cost',glanceCost?.detail||'Estimate details'):'',
      questions?fold('school','sheet-school-check',esc(questions+' question'+(questions===1?'':'s')+' to ask the school'),'Before you pay for outside courses'):''].join('');
    return '<section class="sheet-glance" aria-label="Plan at a glance">'+(notes||!simplePlan()?'<div class="sheet-glance-row">'+(notes?'<p class="sheet-glance-notes">'+notes+'</p>':'')+(simplePlan()?'':jumpLink('sheet-glance-jump'))+'</div>':'')+'<ul class="sheet-glance-folds">'+folds+'</ul>'+nextHTML+'</section>';
  }
  // On the course list the jump sits in the title block (phones only); the worksheet keeps it in the glance.
  function jumpLink(className){return '<a class="'+className+'" href="#sheet-grid" data-jump-courses>Jump to courses <span aria-hidden="true">↓</span></a>';}
  function renderGlance() {
    const node=$('sheet-glance'),workspace=$('sheet-workspace');if(!node||!workspace)return;
    // The detailed worksheet has its own phone controls. Keep the same
    // cost panel open on desktop, where these controls are hidden.
    if(!simplePlan()&&!task){
      const costs=$('sheet-savings')?.closest?.('.plan-detail-section');
      if(costs)costs.open=true;
    }
    const html=glanceHTML();if(node.innerHTML!==html)node.innerHTML=html;node.hidden=!html;
    workspace.classList.toggle('has-glance',Boolean(html));
    workspace.classList.toggle('glance-has-next',Boolean(html&&node.querySelector('.sheet-glance-next')));
    for(const group of ['progress','school','cost'])workspace.classList.toggle('phone-open-'+group,phoneFolds.has(group));
  }
  function setGlanceCost(value) {
    const next=value&&value.amount?{label:String(value.label||'').trim(),amount:String(value.amount).replace(/\s+/g,' ').trim(),detail:value.detail||'Estimate details'}:null;
    if(JSON.stringify(next)===JSON.stringify(glanceCost))return;glanceCost=next;renderGlance();refreshSummaryCost();
  }
  function loadBaselineIndex() {
    if(typeof fetch!=='function')return Promise.resolve(null);
    if(!baselineIndexPromise)baselineIndexPromise=Promise.resolve().then(()=>fetch('data/baseline-index.json')).then(response=>{if(!response.ok)throw Error('Starting routes unavailable');return response.json();}).then(data=>{baselineIndex=data;const slot=document.getElementById('sheet-route-difference');if(slot&&program&&plan)slot.innerHTML=startingRouteNoteHTML();return data;}).catch(()=>{baselineIndexPromise=null;return null;});
    return baselineIndexPromise;
  }
  // Filled in place when the index arrives, so a late load never re-renders the grid or moves focus.
  function startingRouteNote() {
    if(!program||!plan||!pathway)return '';
    if(!baselineIndex)void loadBaselineIndex();
    return '<div id="sheet-route-difference" class="course-plan-route-slot">'+startingRouteNoteHTML()+'</div>';
  }
  const listNames=names=>names.length<2?names.join(''):names.slice(0,-1).join(', ')+' and '+names[names.length-1];
  function startingRouteNoteHTML() {
    if(!baselineIndex||!program||!plan||!pathway)return '';
    const baseline=Object.values(baselineIndex.baselines||{}).find(item=>item.modelId===program.id&&item.pathwayId===pathway.id);
    const result=baseline&&Sheet.routeCreditDifference({baseline,plannedCredits:plan.coverage?.mappedExternalCredits,providers:settings().providers,creditSystem:program.creditSystem});
    // A provider without a reviewed price was left out of the planning estimate, so turning it off can raise the estimate.
    const priced=new Set((estimateRatesData?.providers||[]).map(item=>item?.provider).filter(Boolean)),unpricedOff=result&&estimateRatesData?result.providersOff.filter(provider=>!priced.has(provider)):[];
    const costNote=unpricedOff.length?' The planning estimate may go up: '+listNames(unpricedOff)+' prices were not included in it, so replacing those courses with priced ones adds known cost.':'';
    return result?'<p class="course-plan-route-difference" data-route-difference="'+result.difference+'">'+esc(result.text+costNote)+(result.providersOff.length?' <button type="button" class="course-plan-inline-action" data-action="options">Course preferences</button>':'')+'</p>':'';
  }
  function savingsSlots(node) {
    if(!$('sheet-planning-range')||!$('sheet-savings-tracker'))node.innerHTML='<div id="sheet-planning-range" hidden></div><div id="sheet-savings-tracker"></div>';
    return {range:$('sheet-planning-range'),savings:$('sheet-savings-tracker')};
  }
  function updateSavings() {
    if (!window.DegreeSavingsTracker) return;
    const draft = {state,pathway,program,plan,match,input,guidance};
    const onChange = changes => {
      try {
      if (!program?.id) return;
      state.savings = {...state.savings,[program.id]:{...state.savings?.[program.id],...changes}};
      if (state.journey) {state.journey.planReviewed=false; state.journey.schoolContacted=false;}
      save(); render();
      } catch(error) {announce(error.message);}
    };
    const main = $('sheet-savings'), dialog = $('sheet-dialog-savings');
    const hasTarget = Boolean(!state.sheet?.isExample && (state.selectedPathwayId || state.profile.pathwayId || state.profile.school && state.profile.degree));
    main.hidden=Boolean(task) || !hasTarget || simplePlan()&&!plan;
    // The preferences tray leads with its own choices (and its Apply footer); costs update on the plan after Apply.
    dialog.hidden=!$('sheet-dialog').open || !hasTarget || /id="sheet-options-form"|data-dialog="ask-school"/.test(String($('sheet-dialog-content').innerHTML||''));
    if (!main.hidden) {
      // One planning range everywhere: when the shared estimate engine can price this plan at
      // published rates, it is the headline (as on plan pages, the finder and the planner). The
      // older tuition-savings comparison stays below it, labelled as tuition-only.
      const slots=savingsSlots(main),ticket=++savingsTicket,view=window.DegreePlanEstimateView,simple=simplePlan();
      // pending: no shared estimate exists at published rates, so the finder and cards say the cost needs confirmation;
      // the worksheet says the same and keeps the tuition comparison below it, labelled as tuition-only.
      const show=(estimate,pending=false)=>{
        if(ticket!==savingsTicket||!currentEstimate(draft,main))return;
        const shared=Boolean(view?.available(estimate)),confirm=!shared&&pending;
        slots.range.innerHTML=shared?view.render(estimate,{compact:true}):confirm?'<div class="sheet-cost-confirm"><p class="savings-label">Total cost</p><p><strong>Cost needs confirmation</strong></p><p class="savings-simple-basis">No reviewed planning estimate exists for this plan yet. Ask the school for its current tuition and fees.</p></div>':'';
        slots.range.hidden=!shared&&!confirm;main.classList.toggle('has-planning-range',shared||confirm);
        const tracked=window.DegreeSavingsTracker.update(slots.savings,state,draft,{onChange,simple,secondary:shared||confirm});
        // The phone glance repeats the headline cost line exactly as the panel states it.
        if(shared)setGlanceCost({label:estimate.status==='partial-range'?'Known charges':'Planning estimate',amount:slots.range.querySelector('.plan-estimate-heading strong')?.textContent,detail:estimate.status==='partial-range'?'Before aid · some prices excluded':'Before aid · estimate details'});
        else if(confirm)setGlanceCost({label:'Total cost:',amount:'needs confirmation',detail:'Ask the school · estimate details'});
        else void Promise.resolve(tracked).then(()=>{if(ticket!==savingsTicket)return;const amount=slots.savings.querySelector('[data-savings="money"]'),label=amount?.closest('.savings-metric')?.querySelector('.savings-label');setGlanceCost(amount&&label?{label:label.textContent,amount:amount.textContent}:null);},()=>{});
      };
      if(!view||view.hasPersonalAssumptions(personalEstimateSettings(draft)))show(null);else void Promise.all([researchedEstimate(draft),loadPlanIndex()]).then(([estimate,index])=>{const entry=index?.plans?.[pathway?.id];show(estimate,Boolean(entry&&!entry.estimate));},()=>show(null));
    }
    if (!dialog.hidden) {
      // The tray header follows the same rule: the shared range when it exists, never a contradicting 'pending' message.
      const ticket=++dialogSavingsTicket,view=window.DegreePlanEstimateView;
      const show=estimate=>{
        if(ticket!==dialogSavingsTicket||!currentEstimate(draft,dialog)||dialog.hidden)return;
        // Cost & timing already shows the full range in its own summary; do not repeat it above.
        if(view?.available(estimate)){if(String($('sheet-dialog-content').innerHTML||'').includes('id="sheet-cost-summary"')){dialog.hidden=true;dialog.innerHTML='';}else dialog.innerHTML=view.render(estimate,{compact:true});}else window.DegreeSavingsTracker.update(dialog,state,draft,{onChange,compact:true});
      };
      if(!view||view.hasPersonalAssumptions(personalEstimateSettings(draft)))show(null);else void researchedEstimate(draft).then(show,()=>show(null));
    }
  }
  function latestPlanState(){return storedPlan().state;}
  function degreeCandidate(previous,route,formatChoice=false){let candidate=Sheet.selectPathway(previous,route);if(route.customGoal)candidate.profile.degreeLevel='unsure';if(formatChoice&&route.modalities?.length===1){candidate.profile.modality=route.modalities[0];if(candidate.profile.modality==='online'&&candidate.profile.classroomImportance==='essential')candidate.profile.classroomImportance='open';}return Journey.buildDraft(DegreeProgramCatalog.resolveTarget(candidate,catalog).state,catalog,models);}
  let customGoal=null;
  async function choose(id,formatChoice=false,confirmOutline=false){
    const route=typeof id==='object'?id:catalog.pathways.find(p=>p.id===id);if(!route)return false;
    if(DegreeProgramCatalog.variants(route,catalog).length){targetDialog(route.id);return false;}
    const savedBeforeLoad=latestPlanState();await ensureRouteModels([route,catalog.pathways.find(item=>item.id===(savedBeforeLoad.selectedPathwayId||savedBeforeLoad.profile?.pathwayId))]);
    const latest=storedPlan(),previous=latest.state,before=Journey.buildDraft(previous,catalog,models);let candidate=degreeCandidate(rememberPending(previous,route),route,formatChoice);
    const pending=pendingDiscoveries.get(candidate.pathway.id);if(pending)candidate=degreeCandidate(DegreeProgramCatalog.rememberDiscovery(previous,pending),candidate.pathway,formatChoice);
    const changed=before.pathway.id!==candidate.pathway.id||before.pathway.school!==candidate.pathway.school||before.pathway.title!==candidate.pathway.title;
    if(changed&&!previous.sheet?.isExample&&(previous.whatIf?.snapshots||[]).length>=20&&!(previous.whatIf.snapshots||[]).some(row=>row.id===DegreeProgramCatalog.planHistoryId(previous,before)))throw Error('Your saved versions are full. Download a private backup or remove an old version in Compare plans before changing degrees.');
    if(candidate.mapAvailable&&!candidate.plan){openDialog('<h2>Review this degree before switching</h2><p>'+esc(candidate.targetIssues.map(targetIssueText).join(' ')||'Some program details still need confirmation.')+'</p><p>Your current plan and courses are unchanged.</p><div class="sheet-actions"><button type="button" class="button primary" id="close-sheet-dialog-review">Keep my current plan</button><a class="button ghost" href="portal.html?view=edit">Review my preferences</a></div>','Review degree preferences');return false;}
    if(!candidate.plan&&before.plan&&changed&&!confirmOutline){outlineDialog(route);return false;}
    const remembered=changed&&!previous.sheet?.isExample?DegreeProgramCatalog.rememberPlan(previous,before):previous;
    state=candidate.state;storageBaseline=latest.raw;state.whatIf=remembered.whatIf||state.whatIf;state.sheet.search='';state.sheet.filter='all';progressFilter='all';render();announce(candidate.plan?'Course plan opened. Your courses and notes are preserved.':'Goal saved. Add the degree requirements to build your plan.');return true;
  }
  function outlineDialog(route){const source=route.sources?.find(source=>safeURL(source.url)&&!/^https:\/\/(?:degreeforum|www.degreeforum|reddit)/.test(source.url));customGoal=catalog.pathways.some(item=>item.id===route.id)?null:route;openDialog('<h2>'+esc(route.title)+'</h2><p>'+esc(route.school)+'</p><p><strong>A course-by-course plan is not available for this degree yet.</strong></p><p>Save this as your active goal and keep your working plan as a previous version. Your courses, choices and private notes stay saved.</p>'+(source?'<p>'+link(source.url,'View official requirements')+'</p>':'')+'<div class="sheet-actions"><button type="button" class="button primary" id="close-sheet-dialog-review">Keep my current plan</button><button type="button" class="button ghost" data-confirm-outline="'+esc(route.id)+'">Save this goal instead</button></div>','Review an unmapped degree');}
  function review(row) {return row.status!=='confirmed'&&(row.status==='reported'||row.option?.evidence==='conditional'||row.selectionRequired||!row.option||row.placementReason==='excluded-source');}
  function gap(row) {return !row.option||needsCourseChoice(row)||row.placementReason==='excluded-source'||(row.option.provider!=='University'&&row.placementReason==='conditional-gap');}
  function reqFor(row) {return program.requirements.find(r=>r.id===row.requirementId);}
  function worksheetCode(row,req=reqFor(row)) {
    if(req?.featuredCourseCode)return window.DegreeCoursePlanView.displayRequirementCode(program,req,row)||'Requirement category';
    return req?.categoryLabel?'Requirement category':row.code;
  }
  function progressRecord(row) {
    const option=row?.option;if(!option)return null;
    const matched=match?.completed?.find(item=>item.requirementId===row.requirementId&&item.learningId),placed=matched&&state.learning.find(record=>record.id===matched.learningId);
    if(placed)return placed;
    const normalize=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,''),provider=value=>({sophialearning:'sophia',collegelevelexaminationprogram:'clep',jointservicestranscript:'jst',communitycollegeoftheairforce:'ccaf'}[normalize(value)]||normalize(value));
    const codes=[option.id,option.code,...(option.codeAliases||[])].map(normalize).filter(Boolean);
    const placedRecords=state.learning.filter(x=>x.evaluations?.some(e=>e.programId===program.id&&e.requirementId===row.requirementId));
    if(placedRecords.length)return placedRecords.length===1?placedRecords[0]:null;
    const records=state.learning.filter(x=>{const identity=Guide.resolveRecordIdentity?.(program,x)||x;return provider(x.provider)===provider(option.provider)&&(identity.code?codes.includes(normalize(identity.code)):normalize(identity.title)===normalize(option.title))&&(provider(x.provider)!=='university'||normalize(x.institution)===normalize(program.school)&&x.sourceProgramId===program.id);});
    return records.length===1?records[0]:null;
  }
  function courseProgressControl(row,title) {
    const done=['reported','confirmed'].includes(row.status),record=progressRecord(row);
    if(done&&!record)return '<a href="courses.html?tab=mine">Edit my course record</a>';
    return '<select data-progress="'+esc(row.requirementId)+'" aria-label="Progress for '+esc(title)+'">'+opts([['planned','Planned'],['in-progress','Taking now'],['completed',row.status==='confirmed'?'Finished · school confirmed':'Finished']],done?'completed':record?.status==='in-progress'?'in-progress':'planned')+'</select>';
  }
  function applyProgressCorrection(row,record,progress,options={}) {
    const affected=plan.rows.filter(candidate=>progressRecord(candidate)?.id===record.id),selections=Sheet.scenario(state,program.id).optionSelections||{};
    let next=Sheet.correctProgress(state,record.id,progress,options);
    // Retain the same reviewed future course when completion no longer fixes
    // its placement. Explicit choices and automatic credit-balancing rows win.
    for(const candidate of affected){
      if(Object.prototype.hasOwnProperty.call(selections,candidate.requirementId)||balanceEntry(candidate)?.creditBalanceDerived)continue;
      const canonical=reqFor(candidate)?.options.find(option=>option.id===candidate.option?.id&&option.provider===candidate.option?.provider&&option.code===candidate.option?.code);
      if(canonical&&Planner.availableOptions(program,candidate.requirementId,input).some(option=>option.id===canonical.id))next=Sheet.setCourse(next,program.id,candidate.requirementId,canonical.id);
    }
    state=next;state.sheet.isExample=false;state.sheet.filter='all';progressFilter='all';
  }
  function progressCorrectionDialog(row,record,progress) {
    progressCorrection={requirementId:row.requirementId,recordId:record.id,progress,snapshot:JSON.stringify(record),returnToCourse:$('sheet-dialog').open};
    const label=progress==='planned'?'Planned':'Taking now';
    openDialog('<h2>Change this course to '+label+'?</h2><p>'+esc(record.title)+' has school-confirmed credit in your plans.</p><p>The course stays in My courses. Correcting its completion clears its completion date and all saved degree-credit placements for this course, including any shared exam requirements. Your university’s records are not changed.</p><form id="sheet-progress-correction-form"><label class="sheet-checklist"><span><input name="confirm" type="checkbox" required> I am correcting this course’s completion and its school-confirmed placements.</span></label><div class="sheet-actions"><button type="submit" class="button primary">Update progress</button><button type="button" class="button secondary" data-cancel-progress-correction>Keep current progress</button></div><p role="alert"></p></form>','Correct course progress');
  }
  function progressLabel(row) {return row.status==='confirmed'?'School confirmed':row.status==='reported'?'Completed · pending review':progressRecord(row)?.status==='in-progress'?'Taking now':progressRecord(row)?.status==='saved'?'Considering':progressRecord(row)?.status==='earned'?'Finished':'Planned';}
  function restoreWorksheetFocus(focusId,focusKind,focusRow) {
    if($('sheet-dialog').open)return;
    if(focusKind)document.querySelector('[data-'+focusKind+'="'+CSS.escape(focusRow)+'"]')?.focus({preventScroll:true});
    else if(focusId)$(focusId)?.focus({preventScroll:true});
  }
  // Email plan alerts (plan-alerts.js): an unticked opt-in for a plan saved to the student's account, shown only when
  // the site enables alerts and the plan is in the public plan library. It never changes the plan or the device draft.
  function renderAlerts() {
    if(task||!window.DegreePlanAlerts)return;
    let node=$('sheet-alerts');if(!node&&$('sheet-footer')){node=document.createElement('div');node.id='sheet-alerts';node.hidden=true;$('sheet-footer').after(node);}
    const id=pathway?.id;if(!node||!id||state?.sheet?.isExample){if(node){node.hidden=true;node.innerHTML='';}return;}
    void loadPlanIndex().then(()=>{if(pathway?.id===id)void window.DegreePlanAlerts.mountOptIn(node,{planId:id,inLibrary:Boolean(planIndex?.plans?.[id])});},()=>{});
  }
  // Weekly source freshness (data/plan-freshness.json, scripts/pathway-factory/freshness.mjs): a neutral note while a
  // page this plan's research cites has changed and is being rechecked. Optional: a missing or empty file shows nothing.
  let planFreshness=null,planFreshnessPromise=null;
  function loadPlanFreshness() {
    if(typeof fetch!=='function')return Promise.resolve(null);
    if(!planFreshnessPromise)planFreshnessPromise=Promise.resolve().then(()=>fetch('data/plan-freshness.json')).then(response=>response.ok?response.json():null).then(data=>{planFreshness=data?.plans&&typeof data.plans==='object'&&!Array.isArray(data.plans)?data.plans:{};renderFreshness();return planFreshness;}).catch(()=>{planFreshness={};return planFreshness;});
    return planFreshnessPromise;
  }
  function freshnessNoteText(entry){
    const date=value=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
    if(entry?.status==='rechecking'&&/^\d{4}-\d{2}-\d{2}$/.test(entry.since||''))return 'Rechecking: the school updated a source page on '+date(entry.since)+'.';
    if(entry?.status==='due'&&/^\d{4}-\d{2}-\d{2}$/.test(entry.lastChecked||''))return 'A cited source was last checked '+date(entry.lastChecked)+' and is due for a scheduled recheck.';
    return '';
  }
  function renderFreshness() {
    const entry=task?null:planFreshness?.[pathway?.id],text=freshnessNoteText(entry),show=Boolean(text);
    let node=$('sheet-freshness');
    if(!node){if(!show||!$('sheet-school-check'))return;node=document.createElement('p');node.id='sheet-freshness';node.className='sheet-freshness';node.setAttribute('role','note');$('sheet-school-check').before(node);}
    if(node.textContent!==text)node.textContent=text;node.hidden=!show;
  }
  // A plan choice can lead to a review screen or fail to load. Count only
  // usable worksheets for catalog routes, once per page, without an ID.
  let worksheetCounted=false;
  function worksheetRendered(){
    if(worksheetCounted||task||printView||location.pathname!=='/plan.html'||state.sheet?.isExample||
       !mapAvailable||targetReviewNeeded||!plan?.validation?.academicCountsValid||!plan.rows?.length||
       !program?.id||!pathway?.id||state.selectedPathwayId!==pathway.id)return;
    const visiblePlan=plan;
    // Reuse the existing index request. A missing index suppresses measurement.
    Promise.resolve().then(()=>planIndexPromise).then(index=>{
      if(worksheetCounted||visiblePlan!==plan||index?.plans?.[pathway.id]?.modelId!==program.id||
         !$('sheet-error').hidden||$('sheet-workspace').hidden)return;
      worksheetCounted=true;
      growth('worksheet_ready');
    });
  }
  function render({persist=true}={}) {
    assertCurrentDraft();
    const starter=window.DegreeStarterWorkspace?.entryFor(state);
    if(starter){
      pathway=starter.route;program=starter.model;plan=null;targetReviewNeeded=false;mapAvailable=false;
      if(persist)save();
      $('sheet-error').hidden=true;document.body.classList.remove('course-plan-page');
      DegreeStarterWorkspace.render(starterContext(starter));focusHeadingOnce();return;
    }
    window.DegreeStarterWorkspace?.leave?.();
    const active=document.activeElement,focusId=active?.id,focusRow=active?.dataset?.provider||active?.dataset?.course||active?.dataset?.progress,focusKind=active?.dataset?.provider?'provider':active?.dataset?.course?'course':active?.dataset?.progress?'progress':'';
    generate();if(persist)save();$('sheet-workspace').hidden=Boolean(task);$('sheet-loading').hidden=true;document.body.classList.toggle('course-plan-page',simplePlan());
    renderSchoolCheck();
    renderFreshness();void loadPlanFreshness();
    updateSavings();
    renderGlance();
    renderAlerts();
    if(simplePlan()){renderCoursePlan();mountTransferCapacity();renderChecklist();restoreWorksheetFocus(focusId,focusKind,focusRow);focusHeadingOnce();if(!task){loadOutcomes();void mountCreditPosts();}worksheetRendered();return;}
    if($('sheet-route'))$('sheet-route').innerHTML='';
    if($('sheet-next'))$('sheet-next').innerHTML='';
    renderChecklist();
    if(window.DegreeMomentum&&$('sheet-momentum'))DegreeMomentum.update($('sheet-momentum'),state,{state,pathway,program,plan,match,input,guidance},{compact:true,onChange:momentum=>{try{state.momentum=momentum;save();}catch(error){announce(error.message);}}});
    $('sheet-titlebar').innerHTML='<div><h1 class="sheet-title">My plan</h1><p class="sheet-subtitle">'+esc(pathway.title)+' · '+esc(pathway.school)+'</p><span class="sheet-meta" id="sheet-save">'+(saveOK?'Saved on this device':'Changes could not be kept · download a copy')+'</span></div><div class="sheet-actions">'+'<a class="button ghost small" href="courses.html">My courses'+(state.learning.length?' ('+state.learning.length+')':'')+'</a>'+button('compare-plans','Compare plans','secondary')+button('more','Plan tools','secondary')+'</div>';
    $('sheet-controls').innerHTML='<div class="sheet-mobile-target">'+button('target','Change degree','ghost')+'</div><details class="sheet-priority-settings"><summary>Priority: '+esc(labels[state.profile.priority]||'Balanced')+'</summary><div class="sheet-priority" role="group" aria-label="Optimize my plan">'+['balanced','transfer','speed','cost'].map(p=>'<button type="button" class="sheet-pill'+(state.profile.priority===p?' active':'')+'" data-priority="'+p+'" aria-pressed="'+(state.profile.priority===p)+'">'+labels[p]+'</button>').join('')+'</div></details>';
    $('sheet-summary').innerHTML=plan?degreeProgressHTML()+'<div class="sheet-stats"><span class="sheet-stat"><strong>'+plan.totals.required+'</strong><span>degree '+esc(unitWord(plan.totals.required))+'</span></span><span class="sheet-stat"><strong>'+(plan.totals.reported+plan.totals.confirmed)+'</strong><span>completed <small>('+plan.totals.confirmed+' school confirmed)</small></span></span><span class="sheet-stat"><strong>'+plan.coverage.mappedExternalCredits+'</strong><span>planned transfer '+esc(unitWord(plan.coverage.mappedExternalCredits))+'</span></span><span class="sheet-stat"><strong>'+projection().totals.unmapped+'</strong><span>credits need a course</span></span></div>':'<div class="sheet-stats sheet-outline-stats"><span class="sheet-stat"><strong>'+(targetReviewNeeded?'Goal review needed':'Planning outline')+'</strong><span>'+(targetReviewNeeded?'Check career and study preferences':'Course-level audit still needed')+'</span></span><span class="sheet-stat"><strong>'+state.learning.length+'</strong><span>saved learning records</span></span></div>';
    const conflicts=plan&&(!plan.validation.academicCountsValid||plan.setupIssues?.some(i=>['invalid_selection','selection_conflict'].includes(i.code)));
    $('sheet-review-note').innerHTML=courseChoiceUpdateNotice()||(state.sheet.isExample?'<div class="sheet-notice"><p><strong>Example plan.</strong> Choose a degree, or '+button('use-example','Use this degree','ghost')+'. Edit the blue cells.</p></div>':conflicts?'<div class="sheet-notice warning"><p><strong>Some choices conflict.</strong> '+button('checks','Review the affected requirements','ghost')+'</p></div>':plan?'<div class="sheet-notice sheet-review-status"><span><strong>Draft plan</strong><span class="sheet-review-explainer"> · '+(projection().totals.unmapped?projection().totals.unmapped+' credits still need a course':'Course list selected')+'</span></span><a href="portal.html?view=school">Transfer questions</a></div>':'<div class="sheet-notice warning"><p>'+(targetReviewNeeded?'This target needs review against your preferences.':'Exact course placements are still being mapped.')+' Your courses stay saved.</p></div>');
    $('sheet-review-note').insertAdjacentHTML('beforeend',formatReviewNote()+overlapNotice());
    $('sheet-toolbar').innerHTML='<div class="sheet-filter"><label><span class="screen-reader-only">Search requirements or courses</span><input id="sheet-search" type="search" placeholder="Find a course" value="'+esc(state.sheet.search)+'"></label><label><span class="screen-reader-only">Show rows</span><select id="sheet-filter">'+opts([['all','All rows'],['remaining','Not yet completed'],['outside','Outside courses'],['review','Needs review'],['completed','Finished']],state.sheet.filter)+'</select></label></div><div class="sheet-actions">'+button('options','Plan settings','ghost')+'</div>';
    renderGrid();
    $('sheet-footer').innerHTML='<p>'+(plan?'<strong>'+plan.totals.accounted+' / '+plan.totals.required+' unique '+(program.creditSystem==='competency-unit'?'competency units':'credits')+'</strong> · '+(plan.validation.academicCountsValid?'Requirement counts fit':'Requirement counts need review')+(plan.coverage.conditionalExternalCredits?'<span class="sheet-footer-caveat"> · '+plan.coverage.conditionalExternalCredits+' outside credits include transfer conditions.</span>':''):'No course totals calculated for this outline.')+'</p><p>'+button('cost-time',plan?.costs.total!=null?money(plan.costs.total)+(plan?.timing.scenarioWeeks!=null?' · '+plan.timing.scenarioWeeks+' estimated weeks':' · Cost & timing'):'See cost & timing','ghost')+'</p>';
    $('sheet-context').innerHTML='<details><summary>School policies, sources & community</summary><div class="sheet-detail"><p>'+esc(pathway.summary||'Keep the exact school, program and catalog together.')+'</p><p>'+((pathway.sources||program?.sources||[]).slice(0,4).map(s=>link(s.url,s.title)).join(' · '))+'</p>'+button('discussion','Open degree discussion','ghost')+' <a href="library.html">Browse policies</a></div></details>';
    restoreWorksheetFocus(focusId,focusKind,focusRow);focusHeadingOnce();
    mountTransferCapacity();
    if(!task){loadOutcomes();void mountCreditPosts();}
    worksheetRendered();
  }
  function starterContext(entry){return {state,entry,catalog,saved:saveOK,openDialog,closeDialog:()=>closeDialog(true),onNotice:announce,beforeNavigate:()=>{assertCurrentDraft();if(!saveOK)throw Error('Your plan could not be saved. Keep this page open and try again before adding courses.');},onChange:next=>{
    assertCurrentDraft();const previous=state;AuditCurriculum.validatePrivateWork(next);state=next;attachPrivateCurricula(next);
    try{save();if(!saveOK)throw Error('These changes could not be saved. Your previous plan is intact.');}
    catch(error){state=previous;attachPrivateCurricula(previous);throw error;}
    render({persist:false});
  }};}
  function mountTransferCapacity(){
    if(!plan||!program||!window.DegreeStarterWorkspace)return;
    let host=$('sheet-transfer-capacity');if(!host){host=document.createElement('div');host.id='sheet-transfer-capacity';host.className='sheet-transfer-capacity';
      if(simplePlan())$('sheet-titlebar').insertAdjacentElement('afterend',host);
      else $('sheet-summary').appendChild(host);
    }
    DegreeStarterWorkspace.mountCapacity({...starterContext({model:program}),program,plan,input,container:host});
  }
  // When the worksheet first renders, keyboard and screen-reader users start at its main heading rather than the page
  // top. Only when nothing else has focus, and only once, so later re-renders never move focus.
  let headingFocused=false;
  function focusHeadingOnce(){
    if(headingFocused||task)return;headingFocused=true;
    const active=document.activeElement;if(active&&active!==document.body&&active!==document.documentElement)return;
    const heading=document.querySelector('#sheet-titlebar h1');if(!heading)return;heading.setAttribute('tabindex','-1');heading.classList.add('focus-quiet');heading.addEventListener('blur',()=>heading.classList.remove('focus-quiet'),{once:true});heading.focus({preventScroll:true});
  }
  const simplePlan = () => !task && query.get('editor') !== '1';
  function renderChecklist() {
    const node=$('sheet-home');if(!node)return;
    const panel=$('sheet-task-panel');if(panel){panel.hidden=Boolean(task)||!window.DegreeChecklistView;if(!simplePlan())panel.open=true;}
    node.hidden=Boolean(task);if(task||!window.DegreeChecklistView)return;
    const checklist=DegreeChecklistView.update(node,state,{state,pathway,program,plan,match,input,guidance,targetReviewNeeded,targetIssues,targetUnknowns,mapAvailable},{onAction:async action=>{
      // Read again after loading a route so another tab's latest records and
      // tasks survive. The opaque context rejects changes to a stale plan.
      let currentRaw;const current=()=>{let raw;try{raw=localStorage.getItem(KEY);}catch{throw Error('Device storage is unavailable. Your checklist has not been changed.');}let value;try{value=JSON.parse(raw);}catch{throw Error('Your saved plan could not be read. Your checklist has not been changed.');}if(value?.version!==3||!value.profile||!Array.isArray(value.learning))throw Error('Your saved plan needs recovery. Your checklist has not been changed.');attachPrivateCurricula(value);currentRaw=raw;return Journey.initialize(value,null,catalog);};
      const before=current();await ensureRouteModels(catalog.pathways.find(route=>route.id===(before.selectedPathwayId||before.profile.pathwayId)));
      const fresh=current(),draft=Journey.buildDraft(DegreeProgramCatalog.resolveTarget(fresh,catalog).state,catalog,models);
      const next=DegreeChecklist.apply(draft.state,draft,action);
      const firstCompletion=action.type==='set-task'&&action.status==='done'&&draft.state.journey?.activationTaskCompleted!==true&&DegreeChecklist.build(draft.state,draft).tasks.some(item=>item.id===action.taskId&&item.canSetStatus===true&&item.status!=='done');
      if(firstCompletion)next.journey={...next.journey,activationTaskCompleted:true};
      const raw=JSON.stringify(next);assertCurrentDraft(currentRaw);try{localStorage.setItem(KEY,raw);storageBaseline=raw;}catch{throw Error('Your checklist could not be saved on this device. Your previous plan is unchanged.');}
      if(firstCompletion)window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event:'first_task_completed',context:'workspace'}}));
      state=next;render();return true;
    }});
    if(!simplePlan() || !panel || !plan?.validation?.academicCountsValid || state.selectedPathwayId!==pathway?.id || !DegreeChecklistView.openTask)return;
    const next=$('plan-next-action'), shortcuts=window.DegreePlanHome?.returnActionsHTML?.(state,checklist,planNext);
    if(!next)return;
    const links=next.querySelector('.plan-shortcuts');
    if(shortcuts && links){
      links.querySelector('[data-action="all-tasks"]')?.remove();
      links.insertAdjacentHTML('beforeend',shortcuts);
    }
    if(planNext?.id==='preapproval' && checklist?.tasks?.some(task=>task.id==='outside-course-approval')){
      next.querySelector('.plan-next-action-buttons')?.insertAdjacentHTML('beforeend',
        '<button type="button" class="button ghost" data-plan-task="outside-course-approval" aria-controls="sheet-task-panel">Track request</button>');
    }
    next.querySelectorAll('[data-plan-task]').forEach(button=>button.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      panel.open=true;
      DegreeChecklistView.openTask(node,button.dataset.planTask);
    }));
  }
  function projection() {return window.DegreeCoursePlanView.build({state,pathway,program,plan,match,input,guidance},courseCatalog);}
  function visiblePlanRows() {return window.DegreeCoursePlanView.visibleRows({program,plan});}
  function balanceEntry(row) {return Object.values(courseView?.groups||projection().groups).flat().find(entry=>entry.requirementIds.includes(row.requirementId));}
  function creditBalanceNote(row) {
    const entry=balanceEntry(row),minimum=program?.degreeCreditBalancePolicy?.minimumDegreeCredits||program?.totalCredits,units=amount=>amount===1?unitWord(amount).replace(/\bcredits\b/g,'credit').replace(/\bunits\b/g,'unit'):unitWord(amount);
    if(entry?.creditBalanceDerived)return '<p class="course-info-meta">This course adds '+entry.credits+' '+esc(units(entry.credits))+' needed to reach the degree minimum of '+minimum+' '+esc(units(minimum))+'.</p>';
    return entry?.nativeRequirementCredits>entry.credits?'<p class="course-info-meta">This course fills '+esc(row.code)+' and adds '+entry.credits+' degree '+esc(units(entry.credits))+'. The '+esc(program?.school||'university')+' course is '+entry.nativeRequirementCredits+' '+esc(units(entry.nativeRequirementCredits))+'; your plan includes the extra coursework needed to reach '+minimum+' '+esc(units(minimum))+'.</p>':'';
  }
  function matchesProgress(entry){return progressFilter==='all'||progressFilter==='todo'&&entry.progressState!=='completed'||entry.progressState===progressFilter||progressFilter==='not-started'&&entry.progressState==='needs-course';}
  function degreeProgressHTML(){
    if(!plan||!program||!plan.validation.academicCountsValid)return '';
    const progress=projection().progress;if(!progress?.valid||!progress.totalCredits)return '';
    const credits=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
    const choice=(value,label,amount,color)=>`<button type="button" class="progress-color-${color}" data-progress-filter="${value}" aria-pressed="${progressFilter===value}" aria-label="Show ${label.toLowerCase()} courses"><i aria-hidden="true"></i><strong ${value==='in-progress'?'data-degree-active':value==='not-started'?'data-degree-remaining':''}>${credits(amount)}</strong> ${label}</button>`;
    return `<section class="degree-progress" aria-label="Degree progress"><div class="degree-progress-heading"><div><h2>Degree progress ${progressFilter!=='all'?'<button type="button" class="degree-progress-reset" data-progress-filter="all" aria-label="Show all courses">All courses</button>':''}</h2><p><strong data-degree-finished>${credits(progress.completedCredits)}</strong> of ${credits(progress.totalCredits)} ${unitWord(progress.totalCredits)} finished</p></div><strong class="degree-progress-percent" data-degree-percent>${credits(progress.completedPercent)}<span>%</span></strong></div><div class="degree-progress-track" role="progressbar" aria-label="Finished degree coursework" aria-valuemin="0" aria-valuemax="${progress.totalCredits}" aria-valuenow="${progress.completedCredits}" aria-valuetext="${credits(progress.completedCredits)} of ${credits(progress.totalCredits)} ${unitWord(progress.totalCredits)} finished; ${credits(progress.inProgressCredits)} in progress; ${credits(progress.remainingCredits)} not started"><span class="degree-progress-finished" style="width:${progress.completedPercent}%"></span><span class="degree-progress-active" style="width:${progress.inProgressPercent}%"></span></div><div class="degree-progress-legend" role="group" aria-label="Show courses by progress">${choice('completed','Finished',progress.completedCredits,'completed')}${choice('in-progress','Taking now',progress.inProgressCredits,'in-progress')}${choice('not-started','Not started',progress.remainingCredits,'not-started')}</div>${progress.pendingReviewCredits?'<p class="degree-progress-review">'+credits(progress.pendingReviewCredits)+' finished '+unitWord(progress.pendingReviewCredits)+' still need school confirmation.</p>':''}</section>`;
  }
  function formatReviewNote() {
    if(program?.auditProvenance?.requirementsBaseline?.scope==='requirements-only')return '<div class="sheet-notice sheet-review-status"><span><strong>Catalog requirements draft</strong><span class="sheet-review-explainer"> · '+esc(program.catalog)+' MyPath credit equivalents. Check your assigned catalog and remaining work against your university degree audit. This is not an approved outside-course transfer plan.</span></span></div>';
    const research=program?.auditProvenance?.status==='ai-research';
    const items=researchItems();
    const researchNote=research?'<div class="sheet-notice sheet-review-status"><span><strong>AI-researched draft</strong><span class="sheet-review-explainer">'+(items.length?' · '+items.length+' items to confirm':' · Confirm course placements with your school')+'</span></span>'+button('checks','Review open items','ghost')+'</div>':'';
    if(!plan||!targetUnknowns.some(issue=>issue.field==='modality'))return researchNote;
    const source=[...(program?.sources||[]),...(pathway?.sources||[])].find(source=>safeURL(source.url));
    return researchNote+'<p class="sheet-meta" role="note">Confirm this degree’s study format with the university before enrolling.'+(source?' '+link(source.url,'Check program information'):'')+'</p>';
  }
  function researchItems() {
    if(program?.auditProvenance?.status!=='ai-research')return [];
    return [...new Set((plan?.researchTasks||[]).filter(item=>item.blocking!==false).map(item=>item.message||item.title||'').filter(Boolean))];
  }

  // Redesign (My plan): every course entry belongs to one bucket: done, for less (outside), your pick (open slot or a
  // requirement that still needs a course) or at the school. Display only; the plan and saved state are unchanged.
  function entryBucket(entry,kind){
    const k=entry.kind||kind;
    return k==='completed'?'done':k==='transfer'?'less':k==='unmapped'?'pick':'school';
  }
  function bucketedEntries(){
    const view=courseView||projection(),seen=new Set(),out=[];
    for(const [kind,entries] of Object.entries(view.groups||{}))for(const entry of entries){const key=entry.requirementId+'|'+kind;if(seen.has(key))continue;seen.add(key);out.push({entry,kind,bucket:entryBucket(entry,kind)});}
    return out;
  }
  // Every count on the page comes from here: the course view's group totals (degree credits, each counted once).
  function bucketTotals(){
    const view=courseView||projection(),g=view.totals||{};
    let toChoose=0;for(const item of bucketedEntries())if(item.bucket==='pick'&&!Sheet.slotChoice(state,program.id,item.entry.requirementId))toChoose++;
    return {done:g.completed||0,less:g.transfer||0,pick:g.unmapped||0,school:(g.universityRequired||0)+(g.universityReserved||0),toChoose};
  }
  function summaryHeaderHTML(){
    const format=(pathway.modalities||[]).map(x=>x==='campus'?'On campus':x==='hybrid'?'Hybrid':'Online').join(' / ');
    const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
    let bar='',stats='',head='';
    if(plan){
      const t=bucketTotals(),required=plan.totals.required||1,unit=unitWord(required),pct=value=>Math.max(0,Math.min(100,value/required*100)).toFixed(2)+'%';
      const progress=plan.validation.academicCountsValid?projection().progress:null,valid=Boolean(progress?.valid&&progress.totalCredits);
      const filter=(value,label,amount,color,attr)=>'<button type="button" class="progress-color-'+color+'" data-progress-filter="'+value+'" aria-pressed="'+(progressFilter===value)+'"><i aria-hidden="true"></i><strong'+(attr?' '+attr:'')+'>'+number(amount)+'</strong> <span class="progress-label">'+label+'</span></button>';
      head=headStartHTML(t,required,unit,number);
      const composition='<details class="plan-summary-mix"><summary>Where the credits come from</summary><ul class="ds-progress-legend plan-summary-composition"><li><span class="ds-dot ds-dot--done" aria-hidden="true"></span><strong data-summary-bucket="done">'+number(t.done)+'</strong> done</li><li><span class="ds-dot ds-dot--less" aria-hidden="true"></span><strong data-summary-bucket="less">'+number(t.less)+'</strong> for less</li><li><span class="ds-dot ds-dot--pick" aria-hidden="true"></span><strong data-summary-bucket="pick">'+number(t.pick)+'</strong> your pick</li><li><span class="ds-dot ds-dot--school" aria-hidden="true"></span><strong data-summary-bucket="school">'+number(t.school)+'</strong> at school</li><li class="plan-summary-of">of <span data-summary-required>'+number(plan.totals.required)+'</span> '+esc(unit)+'</li></ul>'+head+'</details>';
      if(valid){
        bar='<section class="degree-progress plan-summary-progress" aria-label="Degree progress"><p class="plan-summary-finished"><span><strong data-degree-finished>'+number(progress.completedCredits)+'</strong> of '+number(progress.totalCredits)+' '+esc(unitWord(progress.totalCredits))+' finished</span>'+(progressFilter!=='all'?'<button type="button" class="degree-progress-reset" data-progress-filter="all" aria-label="Show all courses">All courses</button>':'')+'<strong class="degree-progress-percent" data-degree-percent>'+number(progress.completedPercent)+'<span>%</span></strong></p>'
          +'<div class="degree-progress-track ds-progress-bar" role="progressbar" aria-label="Finished degree coursework" aria-valuemin="0" aria-valuemax="'+progress.totalCredits+'" aria-valuenow="'+progress.completedCredits+'" aria-valuetext="'+esc(number(progress.completedCredits)+' of '+number(progress.totalCredits)+' '+unitWord(progress.totalCredits)+' finished; '+number(progress.inProgressCredits)+' in progress; '+number(progress.remainingCredits)+' not started. Plan: '+number(t.done)+' done, '+number(t.less)+' for less, '+number(t.pick)+' your pick, '+number(t.school)+' at '+program.school+'.')+'"><span class="degree-progress-finished" style="width:'+pct(progress.completedCredits)+'" aria-hidden="true"></span><span class="degree-progress-active" style="width:'+pct(progress.inProgressCredits)+'" aria-hidden="true"></span></div>'
          +'<div class="degree-progress-legend" role="group" aria-label="Filter courses by progress in '+esc(unit)+'">'+filter('completed','Finished',progress.completedCredits,'completed','data-degree-filter-finished')+filter('in-progress','Taking now',progress.inProgressCredits,'in-progress','data-degree-active')+filter('not-started','Not started',progress.remainingCredits,'not-started','data-degree-remaining')+'</div>'
          +(progress.pendingReviewCredits?'<p class="degree-progress-review">'+esc(number(progress.pendingReviewCredits)+' finished '+unitWord(progress.pendingReviewCredits)+' still need school confirmation.')+'</p>':'')+composition+'</section>';
      }else bar='<div class="plan-summary-progress">'+composition+'</div>';
      stats='<div class="plan-summary-stats"><button type="button" class="plan-summary-stat" data-action="cost-time"><span data-summary-cost-label>'+esc(glanceCost?.label||'Cost & time')+'</span><strong data-summary-cost>'+esc(glanceCost?.amount||'See estimate')+'</strong><small data-summary-cost-basis>'+esc(summaryCostBasis())+'</small></button><button type="button" class="plan-summary-stat" data-action="show-course-choices" data-summary-pick'+(t.toChoose?'':' disabled hidden')+'><span>Still to choose</span><strong>'+t.toChoose+' course'+(t.toChoose===1?'':'s')+'</strong></button></div>';
    }
    const identity='<div class="plan-summary-id"><p class="plan-summary-school">'+esc(pathway.school)+(format?' · '+esc(format):'')+'</p><h1 class="sheet-title">'+esc(pathway.title)+'</h1>'+planStatusSlotHTML()+'</div>';
    const tools='<div class="sheet-actions plan-summary-actions">'+button('target','Change degree','ghost')+
      button('compare-plans','Compare degrees','secondary')+button('more','More','ghost')+'</div>';
    return '<div class="plan-summary"><div class="plan-summary-top">'+identity+tools+'</div>'+nextActionHTML()+
      (plan?'<div class="plan-summary-overview">'+bar+stats+'</div>':'')+'</div>';
  }
  // Rise stage 4: the plan's head start, measured like the result cards (share of the degree this plan proposes through
  // lower-cost outside courses, before credits already done), drawn as one mark per credit. Real counts only.
  function headStartHTML(t,required,unit,number){
    const total=Math.round(required),less=Math.round(t.less||0),done=Math.round(t.done||0),pick=Math.round(t.pick||0);
    if(!(total>0)||total>400||less<0||less>total)return '';
    const kinds=[['d',done],['o',less],['p',pick]];let cells='',i=0;
    for(const [k,n] of kinds)for(let j=0;j<n&&i<total;j++,i++)cells+='<i class="'+k+'"></i>';
    for(;i<total;i++)cells+='<i></i>';
    const school=program?.school||pathway?.school||'the school';
    return '<section class="plan-head-start" aria-labelledby="plan-head-start-label"><div class="plan-head-start-score"><p class="plan-head-start-label" id="plan-head-start-label">Head start</p><p class="plan-head-start-value"><strong>'+Math.round(less/total*100)+'</strong><span>%</span></p></div>'
      +'<div class="plan-head-start-body"><div class="plan-marks" role="img" style="--n:'+total+';--half:'+Math.ceil(total/2)+'" aria-label="'+esc('Plan: '+number(t.done||0)+' done, '+number(t.less||0)+' for less, '+number(t.pick||0)+' your pick, '+number(t.school||0)+' at '+school+', of '+number(required)+' '+unit)+'">'+cells+'</div>'
      +'<p class="plan-head-start-text"><strong>'+number(t.less||0)+' of '+number(required)+'</strong> '+esc(unit)+' planned through lower-cost courses</p>'
      +'<details class="plan-head-start-note"><summary>What head start means</summary><p>A DegreeSteps measure, not a school rating: the share of this degree the plan proposes through lower-cost outside courses, before credits you already have. '+esc(school)+' decides which credits it accepts.</p></details></div></section>';
  }
  // School-confirmation status stays next to the title, matching the result card. Filled once the plan index loads.
  function planStatusHTML(){
    const entry=planIndex?.plans?.[pathway?.id];if(!entry||entry.tier!=='confirmation')return '';
    return '<a class="plan-status-chip" href="#sheet-school-check">Needs school confirmation</a>';
  }
  function planStatusSlotHTML(){const html=planStatusHTML();return '<p class="plan-summary-status" data-plan-status'+(html?'':' hidden')+'>'+html+'</p>';}
  function renderPlanStatus(){const node=document.querySelector('[data-plan-status]');if(!node)return;const html=planStatusHTML();if(node.innerHTML!==html)node.innerHTML=html;node.hidden=!html;}
  function nextActionHTML(){
    const next=planNext;if(!next)return '';
    const checklist=next.href==='plan.html#sheet-task-panel';
    let destination='href="'+esc(next.href)+'"';
    if(checklist)destination+=' data-plan-task="'+esc(next.taskId||'')+'" aria-controls="sheet-task-panel"';
    else if(next.id==='school'&&next.href==='plan.html')destination='href="#sheet-grid" data-jump-courses';
    else if(planNextCourseId&&next.href==='plan.html?course='+encodeURIComponent(next.requirementId)){
      destination+=' data-next-detail="'+esc(next.requirementId)+'" aria-haspopup="dialog"';
    }
    const actions=next.choices?next.choices.map(([value,label],index)=>button('enrollment-'+value,esc(label),index?'ghost':'primary')).join(''):
      '<a class="button primary" '+destination+'>'+esc(next.label)+'</a>'+
      (next.defer?'<button type="button" class="button ghost" data-prior-choice="later">Add later</button>':
       planNextCourseId?button('show-next-course','Show in my plan','ghost'):'');
    const canEdit=!next.choices&&window.DegreePlanHome?.canEditEnrollment?.(state,{program,pathway});
    const links='<div class="plan-shortcuts"><a class="sheet-title-jump" href="#sheet-grid" data-jump-courses>Courses <span aria-hidden="true">↓</span></a>'+
      (canEdit?button('edit-enrollment','Edit enrollment','ghost'):'')+
      (checklist?'':button('all-tasks','All tasks','ghost'))+'</div>';
    return '<section class="plan-next-action" id="plan-next-action" data-next-action="'+esc(next.id)+'" aria-label="Your next action">'+
      '<div class="plan-action-copy"><h2>'+esc(next.title)+'</h2><p>'+esc(next.detail)+'</p></div>'+
      '<div class="plan-next-action-buttons"'+(next.choices?' role="group" aria-label="'+esc(next.title)+'"':'')+'>'+actions+'</div>'+links+'</section>';
  }
  function revealCourse(requirementId){
    if(!requirementId||!plan)return;
    if(state.sheet.search||progressFilter!=='all'){state.sheet.search='';progressFilter='all';state.sheet.filter='all';render();}
    const entries=Object.values(courseView?.groups||projection().groups).flat(),entry=entries.find(item=>(item.requirementIds||[item.requirementId]).includes(requirementId)),id=entry?.requirementId||requirementId;
    const grid=$('sheet-grid'),row=grid?.querySelector('[data-requirement="'+CSS.escape(id)+'"]');if(!row)return;
    for(let parent=row.parentElement;parent&&parent!==grid;parent=parent.parentElement){if(parent.tagName==='DETAILS'){parent.open=true;const section=parent.dataset.planSection||parent.dataset.planSubsection;if(section)sectionOpen.set(section,true);}}
    row.querySelector('.course-plan-name')?.focus({preventScroll:true});
    row.scrollIntoView?.({block:'center',behavior:typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    announce('Showing '+(entry?.title||'this course')+' in your plan.');
  }
  function summaryCostBasis(){return glanceCost?.detail||'See cost, time and estimate assumptions';}
  function refreshSummaryCost(){const label=document.querySelector('[data-summary-cost-label]');if(label)label.textContent=glanceCost?.label||'Cost & time';const node=document.querySelector('[data-summary-cost]');if(node)node.textContent=glanceCost?.amount||'See estimate';const basis=document.querySelector('[data-summary-cost-basis]');if(basis)basis.textContent=summaryCostBasis();}
  function showProgress(button){
    const value=button.dataset.progressFilter;
    progressFilter=['completed','in-progress','not-started','todo'].includes(value)&&value!==progressFilter?value:'all';
    state.sheet.filter='all';
    if(button.dataset.clearSearch)state.sheet.search='';
    render();
    if(simplePlan()){
      const grid=$('sheet-grid');
      grid.scrollIntoView?.({block:'start'});
      (grid.querySelector('.plan-filter-clear')||grid).focus?.({preventScroll:true});
    }else document.querySelector('.degree-progress [data-progress-filter="'+progressFilter+'"]')?.focus();
    announce(progressFilter==='all'?'Showing all courses.':'Showing '+({'completed':'finished','in-progress':'in-progress','not-started':'not-started','todo':'to-do'}[progressFilter])+' courses.');
  }
  function viewControlsHTML(){
    const mode=(value,label)=>'<button type="button" class="plan-group-mode'+(groupMode===value?' is-active':'')+'" data-group-mode="'+value+'" aria-pressed="'+(groupMode===value)+'">'+label+'</button>';
    const status={'completed':'Finished','in-progress':'Taking now','not-started':'Not started','todo':'To do'}[progressFilter];
    const active=status?'<button type="button" class="plan-filter-clear" data-progress-filter="all">'+status+' · Clear filter</button>':'';
    return '<div class="plan-view-controls">'+active+'<div class="plan-group-modes" role="group" aria-label="Group courses">'+mode('how','By type')+mode('section','By section')+'</div></div>';
  }
  function bucketGroupsHTML(q){
    const titles={less:'Take for less',pick:'Your pick',school:'At '+program.school,done:'Done'},notes={less:'Lower-cost courses the school’s published guide lists for these requirements. Tap one to change it.',pick:'Tap one to enter your course or ask the community.',school:'Taken at '+program.school+'.',done:'Courses you finished.'};
    const items=bucketedEntries().filter(item=>matchesProgress(item.entry)&&(!q||[item.entry.title,item.entry.provider,item.entry.code,...(item.entry.requirements||[]).map(req=>req.title+' '+req.code)].join(' ').toLowerCase().includes(q)));
    return ['less','pick','school','done'].map(bucket=>{const list=items.filter(item=>item.bucket===bucket);if(!list.length)return '';const credits=list.reduce((sum,item)=>sum+(item.entry.credits||0),0);
      return '<section class="course-plan-group plan-bucket plan-bucket-'+bucket+'" id="plan-group-'+bucket+'" data-plan-group="'+bucket+'" aria-labelledby="plan-group-'+bucket+'-heading"><div class="plan-bucket-head"><h2 id="plan-group-'+bucket+'-heading"><span class="ds-dot ds-dot--'+bucket+'" aria-hidden="true"></span>'+esc(titles[bucket])+'</h2><span class="plan-bucket-meta">'+list.length+' course'+(list.length===1?'':'s')+' · '+new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(credits)+' '+unitWord(credits)+'</span></div><p class="plan-bucket-note">'+esc(notes[bucket])+'</p>'+coursePlanTable(list.map(item=>({...item.entry,kind:item.entry.kind||item.kind})),titles[bucket])+'</section>';}).join('');
  }
  function renderCoursePlan() {
    courseView=projection();
    const draft={state,pathway,program,plan,match,input,guidance,targetReviewNeeded,targetIssues,targetUnknowns,mapAvailable};
    const format=(pathway.modalities||[]).map(x=>x==='campus'?'On campus':x==='hybrid'?'Hybrid':'Online').join(' / ');
    planNext=plan&&window.DegreePlanHome?.nextWin(state,draft,{programRequirements:planIndex?.plans?.[pathway?.id]?.fit?.programRequirements});const nextEntry=planNext?.requirementId&&Object.values(courseView.groups).flat().find(entry=>(entry.requirementIds||[entry.requirementId]).includes(planNext.requirementId));planNextCourseId=nextEntry?.requirementId||'';
    $('sheet-titlebar').innerHTML=summaryHeaderHTML();$('sheet-titlebar').classList.add('has-plan-summary');
    if($('sheet-route')){const route=window.DegreePlanRoute?.render(draft,courseView)||'';$('sheet-route').innerHTML=route?'<details class="plan-route-disclosure"><summary>Credit route breakdown</summary>'+route+'</details>':'';}
    if($('sheet-next'))$('sheet-next').innerHTML='';
    $('sheet-home').hidden=true;$('sheet-momentum').hidden=true;
    $('sheet-controls').innerHTML='';$('sheet-summary').innerHTML='';
    const conflicts=plan&&(!plan.validation.academicCountsValid||plan.setupIssues?.some(i=>['invalid_selection','selection_conflict'].includes(i.code)));
    $('sheet-review-note').innerHTML=(courseChoiceUpdateNotice()||(conflicts?'<div class="sheet-notice warning">Some course choices conflict. '+button('checks','See affected courses','ghost')+'</div>':''))+formatReviewNote()+overlapNotice();
    $('sheet-toolbar').innerHTML=plan?'<label class="course-plan-search"><span class="screen-reader-only">Find a course in this plan</span><input type="search" id="sheet-search" placeholder="Find a course" value="'+esc(state.sheet.search||'')+'"></label><div class="course-plan-small-actions"><a href="import-courses.html?from=plan">Add my courses</a>'+button('options','Course preferences','ghost')+button('cost-time','Cost & timing','ghost')+button('download','Download','ghost')+'</div>':'';
    renderCourseGrid();
    $('sheet-footer').innerHTML=plan?'<span>Degree total: '+plan.totals.required+' '+(program.creditSystem==='competency-unit'?'competency units':'credits')+' · '+(courseView.totals.unmapped?courseView.totals.unmapped+' '+unitWord(courseView.totals.unmapped)+' need a course':'University and transfer courses selected')+'</span><button type="button" class="button ghost small" data-action="download">Download plan</button>':'';
    $('sheet-context').innerHTML='';
  }
  // Open slots (owner-approved 2026-11-23): a sourced block the student fills with a course of their choice.
  function openSlot(row){const req=row&&reqFor(row);return req&&Planner.isOpenSlot?.(req)?req.slot:null;}
  function slotPrompt(slot){return 'Choose any approved '+slot.label+' course';}
  function slotChoiceText(choice){return [choice.code,choice.title].filter(Boolean).join(' · ');}
  function slotChoiceHTML(row){
    const slot=openSlot(row);if(!slot)return '';
    const id=row.requirementId,choice=Sheet.slotChoice(state,program.id,id),field=(name,label,value,extra)=>'<label class="sheet-field"><span>'+label+'</span><input name="'+name+'" '+extra+' value="'+esc(value??'')+'"></label>';
    return '<section class="sheet-detail slot-choice" aria-labelledby="slot-choice-heading"><h3 id="slot-choice-heading">'+esc(slotPrompt(slot))+' — '+row.credits+' '+unitWord(row.credits)+'</h3>'
      +(slot.of>1?'<p class="slot-choice-part">Choice '+slot.choice+' of '+slot.of+' in this '+slot.blockCredits+'-'+unitWord(slot.blockCredits).replace(/s$/,'')+' block.</p>':'')
      +(choice?'<p class="slot-choice-saved"><strong>Your choice:</strong> '+esc(slotChoiceText(choice))+(choice.credits?' · '+choice.credits+' '+unitWord(choice.credits):'')+'</p>':'')
      +'<p class="slot-choice-note">Pick the course you plan to take or already took. Confirm with '+esc(program.school)+' that it counts for this requirement before you enroll.</p>'
      +'<form id="sheet-slot-choice-form" class="slot-choice-form" data-requirement="'+esc(id)+'">'+field('code','Course code (optional)',choice?.code,'maxlength="40" autocomplete="off"')+field('title','Course title',choice?.title,'maxlength="160" autocomplete="off"')+field('credits','Credits (optional)',choice?.credits,'type="number" min="0.5" max="30" step="0.5" inputmode="decimal"')
      +'<div class="slot-choice-actions"><button type="submit" class="button primary">Save my choice</button>'+(choice?'<button type="button" class="button ghost" data-action="slot-clear">Clear my choice</button>':'')+'</div></form>'
      +'<div class="slot-community"><button type="button" class="button secondary" data-action="slot-ask">Ask the community</button><span class="slot-community-others" data-slot-others="'+esc(id)+'"></span></div></section>';
  }
  // A short question title: the label without its trailing "(select 1 course)", and without the school if too long.
  function slotQuestion(label,school,title){const short=String(label).replace(/\s*\([^)]*\)\s*$/,'')||String(label),full='Which course should I take for '+short+' in '+school+' '+title+'?',brief='Which course should I take for '+short+' in '+title+'?';return full.length<=160?full:brief.length<=160?brief:brief.slice(0,158)+'…?';}
  function slotContext(){return 'program:'+program.id;}
  // "See what others chose" appears only when the degree already has community posts.
  async function slotCommunityLink(){
    const client=window.DegreeCommunity,node=document.querySelector('[data-slot-others]');if(!client||!node||!client.contextOK(slotContext()))return;
    try{const data=await client.api('/feed?'+new URLSearchParams({context:slotContext(),limit:'1'}).toString());if(node.isConnected&&Array.isArray(data.items)&&data.items.length)node.innerHTML='<a href="community.html?tab=feed&amp;context='+encodeURIComponent(slotContext())+'">See what others chose →</a>';}catch{}
  }
  function askSlotCommunity(id){
    const row=plan?.rows.find(candidate=>candidate.requirementId===id),slot=openSlot(row);if(!slot)return;
    const proposed=plan.validation.academicCountsValid?Sheet.publicPlan(program,{...plan,rows:plan.rows.filter(candidate=>progressRecord(candidate)?.status!=='in-progress')},pathway,state.profile.priority):null;
    closeDialog();
    window.DegreeCommunity?.sharePlan({kind:'question',context:slotContext(),...(proposed?{plan:proposed}:{}),title:slotQuestion(slot.label,program.school,program.title),body:'I need a course for "'+slot.label+'" ('+row.credits+' '+unitWord(row.credits)+') in the '+program.school+' '+program.title+'. Which course did you take, and did the school accept it?'});
  }
  function needsCourseChoice(row){return Boolean(row&&!['reported','confirmed'].includes(row.status)&&(row.selectionRequired||row.option?.selectionRequired||reqFor(row)?.selectionRequired));}
  function courseChoiceActions(row){
    if(!needsCourseChoice(row))return '';
    const req=reqFor(row),ids=new Set([...(req.sourceIds||[]),...(row.option?.sourceIds||[])]),references=(program.sources||[]).filter(source=>ids.has(source.id)&&safeURL(source.url)&&/\.edu$/i.test(new URL(source.url).hostname));
    const approved=references.find(source=>/approved|general.education|elective.choice/i.test(source.title||'')),source=approved||references[0],choices=Planner.availableOptions(program,req.id,input).filter(option=>!option.selectionRequired);
    return '<section class="sheet-detail course-choice-next"><h3>Choose a course for this requirement</h3><p>'+esc(req.title)+' requires '+row.credits+' credits. Choose an eligible course that is not already counted elsewhere in your plan.</p>'+(choices.length?'<button class="button primary" type="button" data-compare-row="'+esc(req.id)+'">Choose from '+choices.length+' reviewed option'+(choices.length===1?'':'s')+' →</button>':source?'<a class="button primary" href="'+esc(source.url)+'" target="_blank" rel="noopener">'+(approved?'Review official course choices':'Open the official requirement')+' ↗</a>':'<a class="button primary" href="portal.html?view=school&amp;requirement='+encodeURIComponent(req.id)+'">Ask my school which course fits →</a>')+(source&&choices.length?'<p>'+link(source.url,'Review the official requirement ↗')+'</p>':'')+'<p>Choose from the courses allowed by this requirement. You can save the course in <a href="courses.html?tab=mine">My courses</a>; a saved course is not completed credit.</p><details><summary>Create a custom version of this degree (advanced)</summary><p>Use the degree-plan builder to enter your own exact requirements and course choices. Your current plan stays saved until you review and choose the new version.</p><a class="button secondary" href="'+esc(auditURL())+'">Open degree-plan builder →</a></details></section>';
  }
  function coursePlanRow(entry,kind) {
    const first=plan.rows.find(row=>row.requirementId===entry.requirementId),done=kind==='completed',missing=kind==='unmapped',needsChoice=needsCourseChoice(first);
    const shared=entry.requirements.flatMap(req=>(program.overlaps||[]).filter(overlap=>overlap.requirementId===req.id).map(overlap=>overlap.alsoSatisfies));
    const assignments=entry.requirements.map(req=>'<span><strong>'+esc(req.code||req.title)+'</strong>'+esc(req.code?' · '+req.title:'')+'</span>').join('')+(shared.length?'<small class="course-plan-overlap">Also meets '+esc([...new Set(shared)].join(', '))+' · counted once</small>':'');
    const slot=needsChoice&&openSlot(first),slotPick=slot&&Sheet.slotChoice(state,program.id,entry.requirementId);
    const courseLink='<button type="button" class="course-plan-name" data-row="'+esc(entry.requirementId)+'">'+esc(slot?slotPrompt(slot):entry.title)+'</button>'+(slot?'<small class="course-plan-slot">'+(slotPick?'Your choice: '+esc(slotChoiceText(slotPick)):'Open choice'+(slot.of>1?' '+slot.choice+' of '+slot.of:'')+' · you pick the course')+'</small>':'');
    const providerHref=entry.courseUrl||entry.providerUrl;
    const providerAnchor=providerHref&&!missing?providerLink(providerHref,entry.courseUrl?'Open course at '+(entry.provider==='University'?program.school:entry.provider):entry.providerLinkLabel,entry.provider,'course-plan-provider-link'):'';
    const progressState=needsChoice?'needs-course':entry.progressState||(done?'completed':missing?'needs-course':entry.status==='in-progress'?'in-progress':'not-started');
    const progress=missing||needsChoice?'<span class="course-plan-needs-course">'+(slotPick?'Choice saved · confirm with school':'Choose a course')+'</span>':courseProgressControl(first,entry.title);
    const updated=replacedRows.has(entry.requirementId)||(entry.requirements||[]).some(req=>replacedRows.has(req?.id||req));
    return '<tr class="course-plan-row'+(updated?' is-replaced':'')+'" data-requirement="'+esc(entry.requirementId)+'" data-kind="'+kind+'" data-course-progress="'+progressState+'" data-next-course="'+String(entry.requirementId===planNextCourseId)+'"><td class="course-plan-course">'+courseLink+(updated?'<small class="course-plan-replaced">Updated after your course preferences changed</small>':'')+(entry.code?'<small>'+esc(entry.code)+'</small>':'')+(entry.bundle?'<small class="course-plan-bundle">'+(entry.crossSectionBundle?'Shared '+(entry.provider==='CLEP'?'exam':'course')+' · '+entry.credits+' credits in this section':entry.requirements.length>1?'One '+(entry.provider==='CLEP'?'exam':'course')+' fills '+entry.requirements.length+' requirements':entry.sourceCredits?entry.sourceCredits+' source credits · '+entry.credits+' applied in this plan':'Bundled source')+'</small>':'')+providerAnchor+creditPostPlaceholder(first)+'</td><td class="course-plan-provider">'+esc(entry.provider||'Not matched')+'</td><td class="course-plan-credits" data-degree-unit="'+esc(unitWord(entry.credits))+'">'+entry.credits+'</td><td class="course-plan-placement">'+assignments+'<button class="course-plan-evidence'+(/^(Confirm with school|Counts if|You choose this course)/.test(entry.evidenceLabel||'')?' is-unsettled':'')+'" type="button" data-row="'+esc(entry.requirementId)+'">'+esc(entry.evidenceLabel)+'</button></td><td class="course-plan-progress"><div class="course-progress-control"><span class="course-progress-dot" aria-hidden="true"></span>'+progress+'</div></td><td class="course-plan-action">'+(needsChoice?'<button type="button" data-row="'+esc(entry.requirementId)+'">Choose course</button>':done||missing||entry.creditBalanceDerived?'<button type="button" data-row="'+esc(entry.requirementId)+'">View details</button>':'<button type="button" data-compare-row="'+esc(entry.requirementId)+'">Change course</button>')+'</td></tr>';
  }
  function coursePlanTable(entries,kind) {return '<table class="course-plan-table"><caption class="screen-reader-only">'+esc(kind==='transfer'?'Transfer courses':kind==='unmapped'?'Requirements without matched courses':'Degree coursework')+'</caption><thead><tr><th>Course</th><th>Provider</th><th>'+(program?.creditSystem==='competency-unit'?'<abbr title="Competency units">CUs</abbr>':program?.creditSystem==='quarter'?'Quarter credits':'Credits')+'</th><th>Counts toward</th><th>Progress</th><th><span class="screen-reader-only">Actions</span></th></tr></thead><tbody>'+entries.map(entry=>coursePlanRow(entry,entry.kind||kind)).join('')+'</tbody></table>';}
  function curriculumSectionHTML(section,q,depth=0){
    const matchEntry=entry=>matchesProgress(entry)&&(!q||[entry.title,entry.provider,entry.code,...(entry.requirements||[]).map(req=>req.title+' '+req.code)].join(' ').toLowerCase().includes(q));
    const shown=section.entries.filter(matchEntry),references=(section.sharedEntries||[]).filter(matchEntry),children=(section.children||[]).map(child=>curriculumSectionHTML(child,q,depth+1)).join('');
    if(!shown.length&&!references.length&&!children)return '';
    const p=section.fulfillmentProgress||section.progress,active=q||progressFilter!=='all',isOpen=active||sectionOpen.get(section.id)!==false,number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
    const shared=section.sharedCredits||0,budget=p.totalCredits||section.credits;
    const creditLabel=shared?number(section.credits)+' '+unitWord(section.credits)+' here · '+number(shared)+' shared':number(section.credits)+' '+unitWord(section.credits);
    const sectionBar=p.valid?'<span class="course-section-creditline"><strong data-section-finished>'+number(p.completedCredits)+' / '+number(budget)+'</strong> '+unitWord(budget)+' finished'+(p.inProgressCredits?' <small>'+number(p.inProgressCredits)+' in progress</small>':'')+'</span><span class="course-section-track" role="progressbar" aria-label="'+esc(section.title)+' coursework" aria-valuemin="0" aria-valuemax="'+budget+'" aria-valuenow="'+p.completedCredits+'" aria-valuetext="'+number(p.completedCredits)+' of '+number(budget)+' '+unitWord(budget)+' finished; '+number(p.inProgressCredits)+' in progress"><span class="degree-progress-finished" style="width:'+p.completedPercent+'%"></span><span class="degree-progress-active" style="width:'+p.inProgressPercent+'%"></span></span>':'<span>'+esc(creditLabel)+'</span>';
    const heading='h'+Math.min(4,depth+2),attribute=depth?'data-plan-subsection':'data-plan-section';
    const referenceHTML=references.map(entry=>{const id=entry.canonicalRequirementId||entry.requirementId,req=program.requirements.find(req=>req.id===id),owner=(program.curriculumSections||[]).find(node=>node.requirementIds?.includes(id)),label=entry.progressState==='completed'?'Finished':entry.progressState==='in-progress'?'Taking now':'Not started';return '<div class="course-shared-reference" data-shared-requirement="'+esc(id)+'" data-course-progress="'+esc(entry.progressState)+'"><span class="course-progress-dot" aria-hidden="true"></span><div><strong>'+esc(req?.code||entry.code)+' · '+esc(req?.title||entry.title)+'</strong><small>'+(entry.sharedCredits?number(entry.sharedCredits)+' shared '+unitWord(entry.sharedCredits):'Shared competency')+' · counted in '+esc(owner?.title||'another degree section')+'</small></div><span class="course-shared-status">'+label+'</span><button type="button" data-row="'+esc(id)+'">View course</button></div>';}).join('');
    const content=children?'<div class="course-section-children">'+children+'</div>':shown.length?coursePlanTable(shown,section.title):'';
    return '<details class="course-plan-group course-plan-section'+(depth?' course-plan-subsection course-plan-depth-'+depth:'')+'" '+attribute+'="'+esc(section.id)+'"'+(isOpen?' open':'')+'><summary><span class="course-section-heading"><'+heading+'>'+esc(section.title)+'</'+heading+'><small>'+esc(creditLabel)+(active&&shown.length?' · '+shown.length+' matching course'+(shown.length===1?'':'s'):'')+'</small></span><span class="course-section-progress">'+sectionBar+'</span><svg class="course-section-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>'+referenceHTML+content+'</details>';
  }
  function graduationRequirementsHTML(q){
    if(progressFilter!=='all')return '';
    const checks=(program.graduationRequirements||[]).filter(item=>!q||[item.title,item.description,item.detail].join(' ').toLowerCase().includes(q));if(!checks.length)return '';
    return '<details class="course-plan-group course-graduation-requirements"><summary><strong>Other graduation requirements</strong><span>Non-credit</span></summary>'+checks.map(item=>{const ids=new Set([item.sourceId,...(Array.isArray(item.sourceIds)?item.sourceIds:[])].filter(Boolean)),references=(program.sources||[]).filter(source=>ids.has(source.id)&&safeURL(source.url));return '<div><strong>'+esc(item.title)+'</strong><p>'+esc(item.description||item.detail)+'</p><span>School requirement</span>'+references.map(source=>' · '+link(source.url,'View requirement')).join('')+'</div>';}).join('')+'</details>';
  }
  // One short line per provider notice a course option carries (option.planNotice); the full conditions stay collapsed beneath it.
  function providerNoticeHTML() {
    const seen=new Map();
    for(const entry of Object.values(courseView?.groups||{}).flat())if(entry.planNotice&&!seen.has(entry.planNotice))seen.set(entry.planNotice,entry);
    return [...seen].map(([notice,entry])=>'<details class="course-plan-provider-notice sheet-detail"><summary>'+esc(notice)+'</summary>'+(entry.conditions.length?'<ul>'+entry.conditions.map(condition=>'<li>'+esc(condition)+'</li>').join('')+'</ul>':'')+'</details>').join('');
  }
  function renderCourseGrid() {
    document.querySelectorAll('[data-plan-section],[data-plan-subsection]').forEach(node=>sectionOpen.set(node.dataset.planSection||node.dataset.planSubsection,node.open));
    const grid=$('sheet-grid');
    if(!plan){
      const choices=DegreeProgramCatalog.variants(pathway,catalog);
      if(!choices.length&&!mapAvailable){grid.innerHTML=pendingGoalHTML();return;}
      let heading,detail,actions='';
      if(choices.length){heading='Where will you study?';detail='Choose the study format for this degree. Course requirements can differ by format.';actions=choices.map(route=>'<button class="button primary" type="button" data-planning-variant="'+esc(route.id)+'">'+(route.modalities.includes('online')?'Build online plan':'Build on-campus plan')+'</button>').join('');}
      else if(targetIssues.length){heading='Review your preferences for this degree.';detail=targetIssues.map(targetIssueText).join(' ');const formatOnly=targetIssues.every(issue=>['modality','classroomImportance'].includes(issue.field));const mode=pathway.modalities?.length===1?pathway.modalities[0]:null;actions=(formatOnly&&mode?'<button class="button primary" type="button" data-target-format="'+mode+'">Use '+(mode==='online'?'online':'on-campus')+' study for this degree</button>':'<button class="button primary" type="button" data-action="target-preferences">Update my preferences</button>');}
      else{heading='The program information needs checking.';detail=targetUnknowns.map(issue=>issue.title+'.').join(' ');actions='<button class="button primary" type="button" data-action="target">Review degree and study format</button>';}
      grid.innerHTML='<section class="course-plan-unavailable"><h2>'+esc(heading)+'</h2><p>'+esc(detail)+'</p><div>'+actions+'<a class="button ghost" href="courses.html">My courses</a></div></section>';return;
    }
    courseView=projection();const q=(state.sheet.search||'').trim().toLowerCase();
    const amounts=courseView.totals,unmatched=(match?.unmatched||[]).filter(record=>record.status==='earned');
    const residencyMinimum=plan.coverage.derivedInstitutionMinimum??plan.coverage.publishedInstitutionMinimum,residencyAlt=Sheet.residencyAlternative(program,residencyMinimum);
    let html='<div class="course-plan-coverage course-plan-notes">'+(residencyMinimum!=null?'<span>At least <strong>'+residencyMinimum+'</strong> '+unitWord(residencyMinimum)+' must be taken at '+esc(program.school)+(residencyAlt?' <small class="course-plan-residency-alt">(standard enrollment)</small>':'')+'</span>':'')+(program.overlaps?.length?'<span class="course-plan-shared-note">Shared requirements count once.</span>':'')+(unmatched.length?'<a class="course-plan-unmatched" href="courses.html?tab=mine">'+unmatched.length+' past course'+(unmatched.length===1?'':'s')+' not matched</a>':'')+'</div>'+(residencyAlt?'<p class="course-plan-residency-note" data-residency-alternative="'+residencyAlt.value+'">'+esc(residencyAlt.text)+' Ask the school which rule applies to your admission.</p>':'')+startingRouteNote()+providerNoticeHTML();
    const graduation=graduationRequirementsHTML(q);html=viewControlsHTML()+html+(groupMode==='section'?(courseView.sections||[]).map(section=>curriculumSectionHTML(section,q)).join(''):bucketGroupsHTML(q))+graduation;
    if(!graduation&&!Object.values(courseView.groups).flat().some(entry=>matchesProgress(entry)&&(!q||[entry.title,entry.provider,entry.code,...entry.requirements.map(req=>req.title+' '+req.code)].join(' ').toLowerCase().includes(q))))html+='<p class="course-plan-empty">'+(q?'No courses match this search and status.':progressFilter==='completed'?'No finished courses matched yet.':progressFilter==='in-progress'?'No courses in progress yet.':'No courses remain in this view.')+' <button type="button" data-progress-filter="all" data-clear-search="true">Show all courses</button></p>';
    grid.innerHTML=html;
  }
  function pendingGoalHTML(){const source=(pathway.sources||[]).find(item=>safeURL(item.url))||(safeURL(pathway.url)?{url:pathway.url}:null),count=state.learning.length;return '<section class="course-plan-unavailable course-plan-pending" aria-label="Saved degree goal"><h2>Your goal is saved.</h2><p>'+count+' saved course'+(count===1?'':'s')+' · Requirements needed</p><p>Add the actual degree requirements and catalog year to build your course plan. Your saved courses will be checked against those requirements.</p>'+(pathway.catalogReview?.reason?'<p>'+esc(pathway.catalogReview.reason)+'</p>':'')+(source?'<p>'+link(source.url,'Open official degree requirements')+'</p>':'')+'<div><a class="button primary" href="'+esc(auditURL())+'">Add requirements</a><a class="button ghost" href="courses.html">My courses'+(count?' ('+count+')':'')+'</a></div></section>';}
  function availablePlansHTML(){
    const snapshots=(state.whatIf?.snapshots||[]).slice().reverse(),order=new Map(snapshots.map((snapshot,index)=>[snapshot.pathwayId,index]));
    const preferredMode=state.profile.modality&&state.profile.modality!=='any'?state.profile.modality:pathway.modalities?.length===1?pathway.modalities[0]:null;
    const fit=route=>(route.field===state.profile.field?3:0)+(preferredMode&&route.modalities?.includes(preferredMode)?2:0);
    const routes=catalog.pathways.filter(route=>hasCoursePlan(route)||order.has(route.id)&&route.modelId).sort((a,b)=>(order.get(a.id)??999)-(order.get(b.id)??999)||fit(b)-fit(a)||a.school.localeCompare(b.school)||a.title.localeCompare(b.title));
    return '<section class="course-plan-recovery"><h2>Course plans you can open now</h2><p>Choose a degree to see its courses. Your saved learning stays with you.</p>'+routes.map(route=>'<div><span><strong>'+esc(route.title)+'</strong><small>'+esc(route.school)+' · '+esc(route.modalities?.includes('online')?'Online':'On campus')+(order.has(route.id)?' · Previously saved':'')+'</small></span><button type="button" class="button secondary small" data-recovery-open="'+esc(route.id)+'">Open course plan</button></div>').join('')+'</section>';
  }
  function hiddenTransferOptionsHTML(row) {
    if(!row||['reported','confirmed'].includes(row.status))return '';
    const req=reqFor(row),key=pathway.modelId||pathway.id,providers=[...new Set((req?.options||[]).map(option=>option.provider).filter(provider=>provider&&provider!=='University'))];
    if(!providers.length)return '';
    // Relax only source and conditional-match preferences. All academic checks
    // and the student's other preferences still apply, without changing the plan.
    const expanded={...state,scenarios:{...state.scenarios,[key]:{...Sheet.scenario(state,key),providers,allowConditional:true}}};
    const expandedInput=Journey.planningInput(expanded,pathway,match,program),visible=new Set(Planner.availableOptions(program,req.id,input).map(option=>option.id));
    const code=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const hidden=Planner.availableOptions(program,req.id,expandedInput).filter(option=>option.provider!=='University'&&!option.selectionRequired&&option.allocationType!=='category-substitution'&&code(req.code)&&code(option.receivingCode)===code(req.code)&&!visible.has(option.id));
    const sourcesOff=hidden.some(option=>!input.providers.includes(option.provider)),conditionsOff=hidden.some(option=>option.evidence==='conditional'&&!input.allowConditional);
    if(!sourcesOff&&!conditionsOff)return '';
    const reason=sourcesOff&&conditionsOff?'Some course sources and conditional transfer matches are off.':sourcesOff?'Some course sources are off.':'Conditional transfer matches are off.';
    return '<div class="sheet-detail" data-hidden-transfer-options><p>More transfer options are hidden. '+reason+'</p>'+button('options','Course preferences','secondary')+'</div>';
  }
  function simpleCourseDialog(id) {
    const entry=Object.values(courseView?.groups||projection().groups).flat().find(entry=>entry.requirementIds.includes(id)),row=plan?.rows.find(row=>row.requirementId===id);if(!entry||!row)return;dialogRow=id;
    const done=['reported','confirmed'].includes(row.status),missing=courseView.groups.unmapped.some(item=>item.requirementIds.includes(id)),record=progressRecord(row);
    const hiddenOptions=hiddenTransferOptionsHTML(row);
    let html='<h2>'+esc(entry.title)+'</h2><p class="course-info-meta">'+esc([entry.provider,entry.code,entry.credits+' degree '+unitWord(entry.credits)].filter(Boolean).join(' · '))+'</p>'+creditBalanceNote(row);
    if(missing&&!openSlot(row))html+=hiddenOptions?'':'<p>No transfer course has been matched to this requirement yet.</p>';
    else html+='<p>'+(entry.courseUrl?providerLink(entry.courseUrl,'Open course ↗',entry.provider):entry.providerUrl?providerLink(entry.providerUrl,entry.providerLinkLabel+' ↗',entry.provider):'')+'</p>';
    html+=hiddenOptions;
    if(!done)html+=window.DegreeProviderOfferView?.html(entry.provider)||'';
    if(!done&&row.option)html+=optionAssessmentHTML(row.option);
    if(needsCourseChoice(row))html+=courseChoiceActions(row);
    if(openSlot(row)&&!done)html+=slotChoiceHTML(row);
    if(!missing&&!needsCourseChoice(row))html+='<label class="sheet-field"><span>Course progress</span>'+courseProgressControl(row,entry.title)+'</label>';
    if(done)html+='<p><strong>Finished</strong> · '+(row.status==='confirmed'?'School confirmed':'School evaluation pending')+'</p>'+(record?'<button type="button" class="button secondary" data-edit-learning="'+esc(record.id)+'">Edit my course record</button>':'');
    html+='<div class="course-info-placements">'+entry.requirements.map(req=>'<div><strong>'+esc(req.code||req.title)+'</strong><span>'+esc(req.code?req.title:'')+'</span><span>'+req.credits+' credits</span></div>').join('')+'</div><p class="course-info-evidence">'+esc(entry.evidenceLabel)+(entry.evidenceUrl?' · '+link(entry.evidenceUrl,'View transfer evidence ↗'):'')+'</p>';
    if(entry.conditions.length)html+='<details class="sheet-detail"><summary>Conditions for this match</summary><ul>'+entry.conditions.map(condition=>'<li>'+esc(condition)+'</li>').join('')+'</ul></details>';
    if(!done&&!missing&&!entry.creditBalanceDerived&&!needsCourseChoice(row))html+='<button type="button" class="button secondary" data-compare-row="'+esc(id)+'">Change course or provider</button>';
    const earned=state.learning.filter(item=>item.status==='earned'&&Number.isFinite(item.credits)&&item.credits>0&&['semester','quarter','competency-unit'].includes(item.creditSystem));
    if(!done&&earned.length)html+='<details class="sheet-detail"><summary>Use a course I finished</summary><form id="sheet-placement-form" data-requirement="'+esc(id)+'">'+select('recordId','My finished course',[['','Choose a course'],...earned.map(item=>[item.id,item.title+' · '+item.provider])],'')+'<label class="sheet-checklist"><span><input type="checkbox" name="confirmation"> My school’s evaluation confirms this placement.</span></label><button type="submit" class="button secondary">Apply course</button></form></details>';
    if(done&&record&&row.status!=='confirmed')html+='<form id="confirm-placement"><label class="sheet-checklist"><span><input type="checkbox" name="confirm" required> My school’s evaluation confirms this exact placement.</span></label><button type="submit" class="button secondary">Record school confirmation</button></form>';
    html+='<details class="sheet-detail"><summary>Private note</summary><label class="sheet-field"><span>Only in your private plan</span><textarea id="sheet-row-note" maxlength="6000">'+esc(state.sheet.notes?.[program.id]?.[id]||'')+'</textarea></label>'+button('save-note','Save note')+'</details>';
    const outcome=courseOutcomeButton(row,'Student transfer reports');if(outcome)html+='<p>'+outcome+'</p>';
    const posting=creditPostPlaceholder(row);if(posting)html+='<div class="sheet-detail"><strong>Did this credit post?</strong>'+posting+'</div>';
    openDialog(html,'Course details for '+entry.title);
    if(openSlot(row))void slotCommunityLink();
  }

  function renderGrid() {
    if(simplePlan()&&!printView){renderCourseGrid();return;}
    const grid=$('sheet-grid'),scroll=[grid.scrollLeft,grid.scrollTop];
    const heads='<thead><tr class="sheet-letters"><th class="sheet-number"></th>'+['A','B','C','D','E','F'].map((x,i)=>'<th'+(i===0?' class="sheet-requirement"':'')+'>'+x+'</th>').join('')+'</tr><tr><th class="sheet-number" scope="col">#</th><th class="sheet-requirement" scope="col">Degree requirement</th><th class="sheet-credits" scope="col">Cr.</th><th class="sheet-provider" scope="col">Where to earn it</th><th class="sheet-course" scope="col">Course / exam</th><th class="sheet-progress" scope="col">My progress</th><th class="sheet-more" scope="col"><span class="screen-reader-only">Course actions</span></th></tr></thead>';
    if(!plan){grid.innerHTML=!mapAvailable?pendingGoalHTML():'<section class="sheet-unmapped-task"><h2>Your goal is saved.</h2><p>This degree needs review against your career goal, degree level or study format before a course plan can be used.</p><a href="courses.html">Open My courses →</a></section>';return;}
    courseView=projection();const progressEntries=Object.values(courseView.groups).flat(),activeRows=visiblePlanRows();
    const filtered=activeRows.filter(row=>{
      if(!printView&&!matchesProgress(progressEntries.find(entry=>entry.requirementIds.includes(row.requirementId))||{}))return false;
      if(printView)return true;
      const term=(state.sheet.search||'').trim().toLowerCase();
      if(term){
        const req=reqFor(row);
        const fields=req?.featuredCourseCode?[req.categoryLabel||row.title,worksheetCode(row,req)]:[row.title,row.code,req?.categoryLabel];
        if(![...fields,row.option?.provider,row.option?.title].join(' ').toLowerCase().includes(term))return false;
      }
      return state.sheet.filter==='completed'?['reported','confirmed'].includes(row.status):state.sheet.filter==='remaining'?!['reported','confirmed'].includes(row.status):state.sheet.filter==='outside'?row.option&&row.option.provider!=='University':state.sheet.filter==='review'?review(row):true;
    });
    const groups=new Map();for(const row of filtered){const key=row.category||'Requirements';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
    let html='<table class="sheet-table"><caption class="screen-reader-only">'+esc(pathway.school+' · '+pathway.title)+' proposed degree worksheet</caption>'+heads+'<tbody>';
    for(const [group,rows] of groups){html+='<tr class="sheet-group"><td class="sheet-number"></td><th colspan="6" scope="rowgroup">'+esc(labels[group]||group.replace(/-/g,' '))+'<small>'+rows.reduce((sum,r)=>sum+r.credits,0)+' credits'+(filtered.length!==activeRows.length?' shown':'')+'</small></th></tr>';for(const row of rows)html+=renderRow(row,activeRows.indexOf(row)+1);}
    if(!filtered.length)html+='<tr><td colspan="7" class="sheet-blank">No matching rows. Clear the search or choose All rows.</td></tr>';
    html+='</tbody><tfoot><tr class="sheet-foot-total"><td class="sheet-number"></td><th class="sheet-requirement" scope="row">Degree total</th><td class="sheet-credits">'+plan.totals.accounted+'</td><td colspan="4">'+(filtered.length!==activeRows.length?filtered.length+' of '+activeRows.length+' rows shown · ':'')+'Each requirement counts once</td></tr></tfoot></table>';grid.innerHTML=html;grid.scrollLeft=scroll[0];grid.scrollTop=scroll[1];
  }
  function renderRow(row,index) {
    const req=reqFor(row),o=row.option,existing=['reported','confirmed'].includes(row.status),pending=progressRecord(row)?.status==='in-progress',openGap=gap(row),derived=balanceEntry(row)?.creditBalanceDerived===true;
    const progressState=existing?'completed':openGap||!o?'needs-course':pending?'in-progress':'not-started';
    const options=Planner.availableOptions(program,req.id,input),providers=[...new Set(options.map(o=>o.provider))];
    const name=req.categoryLabel||row.title,hasReview=review(row),courseOptions=options.filter(x=>x.provider===o?.provider);
    const providerText=openGap?'Source needs research':o?.provider==='University'?'University':o?.provider||'Choose source';
    const compareLink=!existing&&options.length>1?'<button type="button" class="sheet-compare-link" data-compare-row="'+esc(req.id)+'" aria-label="Compare courses for '+esc(name)+'">Compare '+options.length+' options <span aria-hidden="true">→</span></button>':'';
    const provider=existing||derived?esc(o?.provider||'Recorded learning'):'<select data-provider="'+esc(req.id)+'" aria-label="Credit source for '+esc(name)+'">'+(openGap||!o?'<option value="" selected>Find a source…</option>':'')+opts(providers.map(p=>[p,p==='University'?'University course':p]),openGap?'':o?.provider)+'</select>';
    const course=existing||derived?esc(o?.title||'Recorded learning'):openGap?'<button class="sheet-control" type="button" data-row="'+esc(req.id)+'">Find an outside option…</button>':'<select data-course="'+esc(req.id)+'" aria-label="Course for '+esc(name)+'"'+(!courseOptions.length?' disabled':'')+'>'+opts(courseOptions.map(x=>[x.id,x.title]),o?.id)+'</select>';
    const progress=!o||openGap?'<select aria-label="Progress for '+esc(name)+'" disabled><option>Choose a course first</option></select>':courseProgressControl(row,name);
    const note=existing?(row.status==='confirmed'?'School confirmed':'School review pending'):openGap?'Outside mapping not yet verified':row.placementReason==='required-university'?'Required at this university':row.placementReason==='reserved-university'?'Reserves university credit':o?.evidence==='conditional'?'Eligibility condition applies':'';
    return '<tr class="sheet-row'+(hasReview?' review':'')+(existing?' existing':'')+(pending?' in-progress':'')+'" data-requirement="'+esc(req.id)+'" data-course-progress="'+progressState+'"><td class="sheet-number">'+index+'</td><th class="sheet-requirement" scope="row"><strong>'+esc(name)+'</strong><small>'+esc(worksheetCode(row,req))+(req.upper?' · upper level':'')+'</small>'+compareLink+'</th><td class="sheet-credits">'+row.credits+'</td><td class="sheet-provider sheet-cell">'+provider+(existing?'':'<span class="print-only">'+esc(providerText)+'</span>')+'</td><td class="sheet-course sheet-cell">'+course+(existing?'':'<span class="print-only">'+esc(openGap?'Course selection needs research':o?.title||'Unresolved')+'</span>')+(note?'<small class="sheet-note">'+(hasReview?'<span class="sheet-review-dot" aria-hidden="true"></span>':'')+esc(note)+'</small>':'')+courseOutcomeButton(row)+creditPostPlaceholder(row)+'</td><td class="sheet-progress sheet-cell"><div class="course-progress-control"><span class="course-progress-dot" aria-hidden="true"></span>'+progress+'</div><span class="print-only">'+esc(progressLabel(row))+'</span></td><td class="sheet-more"><button type="button" data-row="'+esc(req.id)+'" aria-label="Details for '+esc(name)+'" title="Course choices, sources and notes">···</button></td></tr>';
  }
  function openDialog(html,label='Degree plan details') {costSummaryEpoch++;const dialog=$('sheet-dialog');if(!dialog.open){restoreFocus=document.activeElement;restoreFocusContext={requirementId:restoreFocus?.dataset?.compareRow||restoreFocus?.dataset?.row||restoreFocus?.closest?.('[data-requirement]')?.dataset?.requirement||null,action:restoreFocus?.dataset?.action||null,id:restoreFocus?.id||null};}dialog.classList.toggle('is-course-comparison',label.startsWith('Compare courses for '));$('sheet-dialog-content').innerHTML=html;dialog.setAttribute('aria-label',label);if(!dialog.open)dialog.showModal();else if(!dialog.contains?.(document.activeElement))$('close-sheet-dialog')?.focus({preventScroll:true});updateSavings();}
  function returnHome() {location.assign(returnPage?returnPage[0]:query.get('from')==='compare'&&task==='cost-time'?'compare-plans.html':'plan.html');}
  function closeDialog(stay=false) {courseUpdateReview=null;comparisonTicket++;if(task&&!stay)return returnHome();const correcting=Boolean(progressCorrection);progressCorrection=null;const dialog=$('sheet-dialog');dialog.close();dialogRow=null;if(correcting)render();let target=restoreFocus?.isConnected&&!dialog.contains?.(restoreFocus)?restoreFocus:null;if(!target&&restoreFocusContext?.requirementId){const id=CSS.escape(restoreFocusContext.requirementId);target=$('sheet-grid').querySelector('[data-compare-row="'+id+'"], [data-row="'+id+'"]');}if(!target&&restoreFocusContext?.id)target=$(restoreFocusContext.id);if(!target&&restoreFocusContext?.action)target=$('sheet-workspace').querySelector('[data-action="'+CSS.escape(restoreFocusContext.action)+'"]');if(!target||dialog.contains?.(target))target=$('sheet-app');target?.focus({preventScroll:true});if(externalPending)void refreshSavedPlan();}
  $('sheet-dialog').addEventListener('cancel',event=>{event.preventDefault();requestCloseDialog();});
  function rowDialog(id) {
    if(simplePlan()){simpleCourseDialog(id);return;}
    const row=visiblePlanRows().find(r=>r.requirementId===id);if(!row)return;dialogRow=id;const req=reqFor(row),o=row.option,record=progressRecord(row),available=Planner.availableOptions(program,id,input);
    const sourceIds=new Set([...(o?.sourceIds||[]),...(o?.identitySourceIds||[])]),evidence=(program.sources||[]).filter(s=>sourceIds.has(s.id));
    let html='<h2>'+esc(req.categoryLabel||row.title)+'</h2><p>'+esc(worksheetCode(row,req))+' · '+row.credits+' degree credits · '+esc(row.status==='confirmed'?'School-confirmed placement':row.status==='reported'?'Completed; evaluation pending':'Proposed placement')+'</p>'+creditBalanceNote(row);
    if(needsCourseChoice(row))html+=courseChoiceActions(row);
    if(openSlot(row)&&!['reported','confirmed'].includes(row.status))html+=slotChoiceHTML(row);
    if(gap(row))html+='<div class="sheet-notice warning"><p><strong>Outside option needs research.</strong> The featured university course is a fallback, not a finding that you must take this requirement at the university. Request an exact equivalent before adding an outside course.</p></div>'+button('sources','Explore credit sources','ghost');
    if(o){html+='<div class="sheet-detail"><strong>'+esc(o.provider+' · '+o.title)+'</strong><p>'+esc(o.receivingCode||o.code||'')+(o.bundleId?' · One source action may fill multiple rows; count its original credits once.':'')+'</p>'+(o.allocationType==='category-substitution'?'<p>This fills a requirement category. It does not claim an exact match to the featured university course.</p>':'')+'<p>'+link(o.url,'Open option reference')+'</p></div>';}
    if(o&&!['reported','confirmed'].includes(row.status))html+=optionAssessmentHTML(o);
    if(o?.evidence==='conditional'&&o.provider!=='University'&&!['reported','confirmed'].includes(row.status))html+='<div class="sheet-detail"><a class="button secondary" href="portal.html?view=school&amp;requirement='+encodeURIComponent(id)+'">Review eligibility condition</a></div>';
    const outcome=courseOutcomeButton(row,'View / report a school outcome');if(outcome)html+='<div class="sheet-detail"><strong>Student outcomes</strong><p>For this placement and catalog '+esc(reportYear())+'. School approval remains separate.</p>'+outcome+'</div>';
    const posting=creditPostPlaceholder(row);if(posting)html+='<div class="sheet-detail"><strong>Did this credit post?</strong><p>Student reports. The school decides transfer credit.</p>'+posting+'</div>';
    const issues=[...new Set([...(row.conditions||[]),row.notes,row.prerequisiteNotes].filter(Boolean))];
    html+='<details class="sheet-detail"><summary>Transfer conditions'+(issues.length?' · '+issues.length:'')+'</summary>'+(issues.length?'<ul>'+issues.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>':'<p>No additional course-specific conditions are recorded.</p>')+'</details>';
    html+='<details><summary>Evidence & checked dates</summary><div class="sheet-detail">'+(evidence.map(s=>'<p>'+link(s.url,s.title)+'<br>Checked '+esc(s.checked||s.checkedOn||'date not recorded')+'</p>').join('')||'<p>No course-specific evidence is recorded.</p>')+'</div></details>';
    if(!['reported','confirmed'].includes(row.status)&&!balanceEntry(row)?.creditBalanceDerived&&!needsCourseChoice(row))html+='<div class="sheet-detail"><button type="button" class="button secondary sheet-open-compare" data-compare-row="'+esc(id)+'">Compare '+available.length+' course options</button><p>Preview the change before updating your plan.</p><button class="button ghost" type="button" data-reset-row="'+esc(id)+'">Let the planner choose</button></div>';
    const earned=state.learning.filter(item=>item.status==='earned'&&Number.isFinite(item.credits)&&item.credits>0&&['semester','quarter','competency-unit'].includes(item.creditSystem));
    if(earned.length&&!['reported','confirmed'].includes(row.status))html+='<details class="sheet-detail"><summary>Use a course I already completed</summary><p>Choose the original learning record. This is your proposed placement until the school confirms it.</p><form id="sheet-placement-form" data-requirement="'+esc(id)+'">'+select('recordId','Completed learning record',[['','Choose a completed record'],...earned.map(item=>[item.id,item.provider+' · '+item.title+' · '+item.credits+' '+(item.creditSystem||'semester')+' credits'])],'')+'<label class="sheet-checklist"><span><input type="checkbox" name="confirmation"> I have the school evaluation confirming this exact placement.</span></label><button type="submit" class="button secondary">Apply to this requirement</button></form></details>';
    if(o&&!gap(row)&&!needsCourseChoice(row))html+='<h3>My progress</h3><p>Finishing the source course and receiving school approval are separate milestones.</p>'+(!record||record.status!=='earned'?'<button type="button" class="button secondary" data-complete="'+esc(id)+'">Record course completion</button>':'<p>Completed source record: '+esc(record.provider+' · '+record.title)+' ('+record.credits+' '+esc(record.creditSystem||'semester')+' credits).</p>')+(record?.status==='earned'&&row.status!=='confirmed'?'<form id="confirm-placement"><label class="sheet-checklist"><span><input type="checkbox" name="confirm" required> I have the school evaluation confirming this exact requirement placement.</span></label><button class="button" type="submit">Confirm school placement</button></form>':'');
    html+='<details class="sheet-detail"><summary>My private note</summary><label class="sheet-field"><span>Private to your plan; excluded from community posts</span><textarea id="sheet-row-note" maxlength="6000">'+esc(state.sheet.notes?.[program.id]?.[id]||'')+'</textarea></label><button type="button" class="button secondary" data-action="save-note">Save note</button></details>'+(o?'<div class="sheet-detail"><h3>Community discussion</h3><p>Ask about this source while the requirement is in view.</p><button type="button" class="button secondary" data-action="course-discussion">Discuss this course</button></div>':'');
    openDialog(html,'Details for '+(req.categoryLabel||row.title));
    if(openSlot(row))void slotCommunityLink();
  }
  let comparisonDataPromise, comparisonTicket=0, comparisonPreview=null;
  function comparisonData() {
    if(!comparisonDataPromise)comparisonDataPromise=fetch('data/cost-comparisons.json').then(r=>{if(!r.ok)throw Error('Cost sources unavailable');return r.json();}).catch(error=>{comparisonDataPromise=null;throw error;});
    return comparisonDataPromise;
  }
  function providerGuide(provider) {
    const id=({'Sophia':'sophia','Study.com':'study-com','StraighterLine':'straighterline','CLEP':'clep','Saylor':'saylor','DSST':'dsst'})[provider]||slug(provider);
    return sources.find(source=>source.id===id||source.name===provider);
  }
  function optionAssessment(option) {
    const assessment=Planner.assessmentFor?.(program,option);
    return assessment?.sources?.length&&assessment.label?assessment.label:option?.provider==='University'?'University course':'Coursework';
  }
  function optionAssessmentHTML(option) {
    if(!option)return '';
    const assessment=Planner.assessmentFor?.(program,option);
    return window.DegreeCourseAssessmentView?.factHTML?.(assessment)||'<p class="course-assessment-fact">Assessment format not classified in DegreeSteps.</p>';
  }
  function coursePreferenceSelections(nextProviders,proctoringPreference) {
    const selections={...(settings().optionSelections||{})},replaced=new Map(),replacedIds=[];
    const nextInput={...input,providers:nextProviders,proctoringPreference};
    for(const req of program?.requirements||[]){
      const current=plan?.rows.find(row=>row.requirementId===req.id);
      if(current&&current.status!=='planned')continue;
      const option=(req.options||[]).find(item=>item.id===selections[req.id]);
      const assessmentAllowed=!option||!Planner.assessmentAllowsOption||Planner.assessmentAllowsOption(program,option,nextInput,req.id);
      if(option&&option.provider&&option.provider!=='University'&&(!nextProviders.includes(option.provider)||!assessmentAllowed)){
        delete selections[req.id];replacedIds.push(req.id);replaced.set(option.provider,(replaced.get(option.provider)||0)+1);
      }
    }
    return {selections,replaced,replacedIds};
  }
  function comparePreview(id,optionId,costData) {
    const row=plan?.rows.find(item=>item.requirementId===id);
    if(!row)throw Error('This requirement is no longer in your plan.');
    if(['reported','confirmed'].includes(row.status))return {allowed:false,reason:'Your completed course is already recorded here. Open its details to review the original record.',row};
    const available=Planner.availableOptions(program,id,input),option=available.find(item=>item.id===optionId);
    if(!option)throw Error('This course is no longer available for the current plan settings.');
    const candidate=Sheet.setCourse(clone(state),program.id,id,option.id),draft=Journey.buildDraft(candidate,catalog,models);
    const selected=draft.plan?.rows.find(item=>item.requirementId===id),issues=[...(draft.plan?.setupIssues||[]),...(draft.plan?.validation?.errors||[])];
    const blocked=issues.filter(issue=>['invalid_selection','selection_conflict'].includes(issue.code));
    const allowed=Boolean(draft.plan?.validation?.academicCountsValid&&selected?.option?.id===option.id&&!blocked.length);
    const reason=allowed?'':blocked.map(issue=>issue.message).filter(Boolean).join(' ')||'This choice conflicts with another requirement or credit rule. Resolve the open items before using it.';
    const before=costData&&window.DegreeSavings?DegreeSavings.calculate(state,{state,pathway,program,plan,match,input,guidance},costData):null;
    const after=costData&&window.DegreeSavings?DegreeSavings.calculate(candidate,draft,costData):null;
    return {allowed,reason,row,option,draft,before,after,programId:program.id,requirementId:id,optionId:option.id};
  }
  function comparisonImpact(preview) {
    const before=preview.before,after=preview.after;
    if(!preview.allowed)return '<div class="sheet-comparison-blocked" data-comparison-blocker role="status"><strong>This choice needs attention</strong><p>'+esc(preview.reason)+'</p></div>';
    const beforeMix=projection().totals,afterMix=window.DegreeCoursePlanView.build(preview.draft,courseCatalog).totals;
    const university=afterMix.universityRequired+afterMix.universityReserved,delta=university-beforeMix.universityRequired-beforeMix.universityReserved;
    const mix='<div class="sheet-comparison-mix" data-comparison-mix><span><strong>'+afterMix.transfer+'</strong> outside '+esc(unitWord(afterMix.transfer))+' planned</span><span><strong>'+university+'</strong> university '+esc(unitWord(university))+' planned</span><p>'+(delta<0?Math.abs(delta)+' fewer university '+esc(unitWord(Math.abs(delta))):delta>0?delta+' more university '+esc(unitWord(delta)):'The planned university credit load stays the same.')+'</p></div>';
    if(!after?.available||!after.projected){
      const publishedMapWithoutTuition=after?.reasonCode==='course-map-needed'&&preview.draft.plan.validation?.academicCountsValid===true&&!preview.draft.targetReviewNeeded&&!preview.draft.plan.setupIssues?.some(issue=>['program_research','policy_review'].includes(issue.code))&&DegreeProgramCatalog.publishedPlans(catalog,[program]).some(route=>route.id===pathway.id&&route.modelId===program.id);
      const reason=publishedMapWithoutTuition?'A tuition estimate is not available for this degree yet. Your course choice can still be saved to the draft.':after?.reason||'A tuition estimate is not available for this degree yet. Your course choice can still be saved to the draft.';
      return mix+'<div class="sheet-comparison-impact" data-comparison-impact><strong>Course change preview</strong><p>'+esc(reason)+'</p><span>'+preview.draft.plan.coverage.mappedExternalCredits+' planned transfer '+esc(unitWord(preview.draft.plan.coverage.mappedExternalCredits))+'</span></div>';
    }
    const p=after.projected,baseline=before?.available?before.projected:null;
    const moneyDelta=baseline?Math.round((p.netDifference-baseline.netDifference)*100)/100:null;
    const termsDelta=baseline?p.termsAvoided-baseline.termsAvoided:null;
    let change=moneyDelta===null?'Based on this proposed course map.':moneyDelta>0?money(moneyDelta)+' more estimated savings':moneyDelta<0?money(Math.abs(moneyDelta))+' higher estimated cost':'Projected tuition is unchanged';
    if(termsDelta>0)change+=' · '+termsDelta+' fewer university '+(termsDelta===1?'term':'terms');
    else if(termsDelta<0)change+=' · '+Math.abs(termsDelta)+' more university '+(termsDelta===-1?'term':'terms');
    return mix+'<div class="sheet-comparison-impact" data-comparison-impact><div class="sheet-comparison-stats"><div><span>Tuition + outside budget</span><strong data-comparison-cost>'+money(p.afterTuition+p.outsideBudget)+'</strong></div><div><span>University terms</span><strong data-comparison-terms>'+p.afterTerms+'</strong></div><div><span>Transfer '+esc(unitWord(p.transferCredits))+' planned</span><strong data-comparison-credits>'+p.transferCredits+'</strong></div></div><p class="sheet-comparison-delta" data-comparison-delta role="status" aria-live="polite">'+esc(change)+'</p><small>Provisional, before aid. Your '+money(p.outsideBudget)+' outside-course budget stays fixed; individual provider charges can differ. Other fees and living costs are excluded. Outside study takes additional time.</small></div>';
  }
  function simpleChangeDialog(id) {
    const row=plan?.rows.find(row=>row.requirementId===id);if(!row)return;dialogRow=id;
    if(['reported','confirmed'].includes(row.status)){simpleCourseDialog(id);return;}
    const available=Planner.availableOptions(program,id,input);
    const options=available.map(option=>{
      const preview=comparePreview(id,option.id,null),view=window.DegreeCoursePlanView.build(preview.draft,courseCatalog),entry=Object.values(view.groups).flat().find(entry=>entry.requirementIds.includes(id)),current=option.id===row.option?.id;
      return '<li class="course-choice"><div><strong>'+esc(option.title)+'</strong><span>'+esc(option.provider==='University'?program.school:option.provider)+'</span><small>'+esc(optionAssessment(option))+'</small>'+(entry?'<small>'+esc(entry.evidenceLabel)+(entry.bundle?' · '+entry.credits+' degree '+esc(unitWord(entry.credits)):'')+'</small>':'')+(!preview.allowed?'<small class="course-choice-blocked">'+esc(preview.reason)+'</small>':'')+(entry?.courseUrl?'<a href="'+esc(entry.courseUrl)+'" target="_blank" rel="noopener">Course & pricing ↗</a>':'')+'</div><button type="button" class="button '+(current?'ghost':'secondary')+'" data-simple-use="'+esc(id)+'" data-option="'+esc(option.id)+'"'+(current||!preview.allowed?' disabled':'')+'>'+(current?'Selected':'Use course')+'</button></li>';
    }).join('');
    openDialog('<h2>Choose a course</h2><p class="course-info-meta">'+esc(reqFor(row)?.categoryLabel||row.code+' · '+row.title)+'</p><ul class="course-choices">'+options+'</ul>'+[...new Set(available.map(option=>option.provider))].map(provider=>window.DegreeProviderOfferView?.html(provider,{compact:true})||'').join(''),'Choose a course for '+(reqFor(row)?.categoryLabel||row.title));
  }

  async function compareCourses(id,optionId) {
    const row=plan?.rows.find(item=>item.requirementId===id);if(!row)return;dialogRow=id;
    if(['reported','confirmed'].includes(row.status)){rowDialog(id);return;}
    const ticket=++comparisonTicket,programId=program.id,req=reqFor(row),available=Planner.availableOptions(program,id,input);
    const selected=available.find(item=>item.id===(optionId||row.option?.id))||available[0];
    if(!selected){rowDialog(id);return;}
    const heading='<div class="sheet-comparison-heading"><h2>Compare courses</h2><p>'+esc(req.categoryLabel||row.title)+' · '+row.credits+' degree '+esc(unitWord(row.credits))+'</p></div>';
    openDialog(heading+'<div class="sheet-comparison-loading" role="status">Loading your options…</div>','Compare courses for '+(req.categoryLabel||row.title));
    let costs=null;try{costs=await comparisonData();}catch{/* Course choices remain available if the optional tuition comparison cannot load. */}
    if(ticket!==comparisonTicket||program?.id!==programId||!$('sheet-dialog').open)return;
    let preview;try{preview=comparePreview(id,selected.id,costs);}catch(error){$('sheet-dialog-content').innerHTML=heading+'<p role="alert">'+esc(error.message)+'</p>';return;}
    comparisonPreview=preview;
    const currentId=row.option?.id;
    const cards=available.map(option=>'<button type="button" class="sheet-course-pick'+(option.id===selected.id?' is-selected':'')+'" data-preview-row="'+esc(id)+'" data-option="'+esc(option.id)+'" aria-pressed="'+(option.id===selected.id)+'"><span class="sheet-provider-mark provider-'+esc(slug(option.provider))+'" aria-hidden="true">'+esc(option.provider==='University'?'U':option.provider==='Study.com'?'ST':option.provider==='StraighterLine'?'SL':option.provider.slice(0,2).toUpperCase())+'</span><span class="sheet-course-pick-body"><span class="sheet-course-pick-top"><strong>'+esc(option.provider==='University'?program.school:option.provider)+'</strong>'+(option.id===currentId?'<small class="sheet-current-tag">In my plan</small>':'')+'</span><span class="sheet-course-pick-title">'+esc(option.title)+'</span><span class="sheet-course-pick-facts">'+option.credits+' '+esc(unitWord(option.credits))+' · '+esc(optionAssessment(option))+'</span><span class="sheet-option-evidence">'+(option.provider==='University'?'University requirements apply':option.evidence==='conditional'?'Transfer match needs review':'Published transfer match')+'</span></span><span class="sheet-pick-indicator" aria-hidden="true">'+(option.id===selected.id?'✓':'')+'</span></button>').join('');
    const guide=providerGuide(selected.provider),conditions=[...new Set([...(selected.conditions||[]),...(row.conditions||[])].filter(Boolean))];
    const previewEntry=Object.values(window.DegreeCoursePlanView.build(preview.draft,courseCatalog).groups).flat().find(entry=>entry.requirementIds.includes(id));
    const previewCourseLink=previewEntry?.courseUrl?'<p class="sheet-preview-course-link">'+providerLink(previewEntry.courseUrl,'Open this course at '+(selected.provider==='University'?program.school:selected.provider),selected.provider)+'</p>':previewEntry?.providerUrl?'<p class="sheet-preview-course-link">'+providerLink(previewEntry.providerUrl,previewEntry.providerLinkLabel,selected.provider)+'</p>':'';
    const selectedDetails='<details class="sheet-comparison-details"><summary>Pricing, assessments & sources</summary>'+(guide?.priceNote?'<h3>Provider pricing</h3><p>'+esc(guide.priceNote)+'</p>':'<p>A current price quote for this option is still needed.</p>')+'<h3>Assessments</h3>'+optionAssessmentHTML(selected)+(conditions.length?'<h3>Transfer conditions</h3><ul>'+conditions.map(condition=>'<li>'+esc(condition)+'</li>').join('')+'</ul>':'')+'<p>'+(safeURL(selected.url)?link(selected.url,'Transfer / course reference'):'')+(safeURL(guide?.url)?' · '+link(guide.url,'Provider information'):'')+'</p></details>';
    const isCurrent=selected.id===currentId;
    const portability=selected.provider!=='University'?'<a class="sheet-portability" href="compare-plans.html?course='+encodeURIComponent(selected.code||selected.id)+'&amp;provider='+encodeURIComponent(selected.provider)+'">Check this course against other degrees →</a>':'';
    $('sheet-dialog-content').innerHTML=heading+comparisonImpact(preview)+'<div class="sheet-comparison-options" aria-label="Available course options">'+cards+'</div>'+hiddenTransferOptionsHTML(row)+previewCourseLink+(window.DegreeProviderOfferView?.html(selected.provider)||'')+(selected.evidence==='conditional'&&selected.provider!=='University'?'<p class="sheet-comparison-review"><span aria-hidden="true">●</span> Review the documented eligibility conditions for this course.</p>':'')+'<div class="sheet-comparison-apply"><button type="button" class="button primary" data-apply-course="'+esc(id)+'" data-option="'+esc(selected.id)+'"'+(!preview.allowed||isCurrent?' disabled':'')+'>'+(isCurrent?'Already in my plan':'Use this course')+'</button><button type="button" class="button ghost" data-row="'+esc(id)+'">Current course details</button></div>'+portability+selectedDetails;
    const active=$('sheet-dialog-content').querySelector('[data-preview-row][aria-pressed="true"]');
    if(optionId)active?.focus({preventScroll:true});
  }
  function applyComparedCourse(id,optionId) {
    if(!comparisonPreview||comparisonPreview.programId!==program?.id||comparisonPreview.requirementId!==id||comparisonPreview.optionId!==optionId)throw Error('Preview this course again before saving it.');
    const latest=comparePreview(id,optionId,null);
    if(!latest.allowed)throw Error(latest.reason||'This course choice needs review.');
    changeCourse(id,optionId);compareCourses(id,optionId);announce('Course added to your plan. Your original learning records are unchanged.');
  }

  function sourceCreditLabel(item) {return Number.isFinite(item.credits)&&item.credits>0?item.credits+' '+(item.creditSystem==='competency-unit'?'competency units':['semester','quarter'].includes(item.creditSystem)?item.creditSystem+' credits':'credits · units need checking'):'Credit details need checking';}
  function priorQuestionDialog() {
    dialogRow=null;
    openDialog('<h2>Have you finished any college courses?</h2><p>Include college classes, credit exams and training that could count toward your degree.</p><div class="sheet-actions"><button type="button" class="button primary" data-prior-choice="some">Add past courses</button><button type="button" class="button secondary" data-prior-choice="none">I have no completed credits yet</button><button type="button" class="button ghost" data-prior-choice="later">Do this later</button></div><p>Your saved and in-progress courses stay in <a href="courses.html">My courses</a>.</p><p id="sheet-prior-error" role="alert"></p>','My past courses');
  }
  function creditsDialog(editId,showForm=false) {
    // The upload page's "I don't have past college courses" / "I'll add them later" arrive here as
    // ?task=credits&prior=none|later and record the same choice as the past-course question, then return
    // to the plan. If the choice cannot be saved, the question stays open with the reason.
    const priorChoice=!editId&&!showForm&&['none','later'].includes(query.get('prior'))?query.get('prior'):'';
    if(priorChoice){priorQuestionDialog();void choosePriorCredits(priorChoice).catch(error=>{const node=$('sheet-prior-error');if(node)node.textContent=error.message;else announce(error.message);});return;}
    if(!editId&&query.get('manual')!=='1'){location.assign('import-courses.html?from='+importFrom());return;}
    if(!editId&&!showForm&&query.get('manual')!=='1'&&!state.learning.some(record=>record.status==='earned')){priorQuestionDialog();return;}
    const legacyRecords=state.learning.filter(x=>x.status!=='saved');
    dialogRow=null;const item=state.learning.find(x=>x.id===editId)||{provider:'',code:'',title:'',credits:'',creditSystem:null,status:'earned',completedOn:''};
    openDialog('<h2>Add your own courses</h2><p>Keep saved interests in <a href="courses.html">My courses</a>. Add completed coursework, training or records here. Only specific course matches or school evaluations can fill degree rows.</p><div class="sheet-actions">'+'<a class="button ghost small" href="import-courses.html?from='+esc(importFrom())+'">Upload transcript or spreadsheet</a>'+'</div>'+(legacyRecords.length?'<div>'+legacyRecords.map(x=>'<div class="sheet-record"><strong>'+esc(x.title)+'</strong><small>'+esc(x.provider)+' · '+esc(sourceCreditLabel(x))+' · '+esc({earned:'Finished','in-progress':'Taking now',planned:'Planned',saved:'Considering'}[x.status]||x.status)+'</small><div class="sheet-actions"><button type="button" class="button ghost small" data-edit-learning="'+esc(x.id)+'">Edit</button><button type="button" class="button ghost small" data-remove-learning="'+esc(x.id)+'">Remove</button></div></div>').join('')+'</div>':'')+'<h3>'+(editId?'Edit record':'Add a record')+'</h3><form id="sheet-learning-form" data-record-id="'+esc(editId||'')+'">'+field('provider','Original school or provider',item.provider,'text','required maxlength="120" list="sheet-provider-list"')+'<datalist id="sheet-provider-list">'+sources.map(s=>'<option value="'+esc(s.name)+'">').join('')+'<option value="Sophia"><option value="Study.com"><option value="StraighterLine"><option value="CLEP"></datalist>'+field('code','Original course / exam code',item.code,'text','maxlength="100"')+field('title','Course / learning title',item.title,'text','required maxlength="160"')+field('credits','Source credits (if known)',item.credits,'number','min="0.1" max="200" step="0.1"')+select('creditSystem','Credit units',[['','I’m not sure yet'],['semester','Semester credits'],['quarter','Quarter credits'],['competency-unit','Competency units']],item.creditSystem||'')+select('status','Status',[['earned','Finished'],['in-progress','Taking now'],['planned','Planned'],['saved','Considering']],item.status)+field('completedOn','Completion date (if known)',item.completedOn,'date')+'<details class="sheet-detail"'+(item.grade||item.score!==undefined&&item.score!==null&&item.score!==''?' open':'')+'><summary>Grade or exam score (optional)</summary>'+field('grade','Grade (if known)',item.grade,'text','maxlength="10" placeholder="For example, B or Pass"')+field('score','Exam score (if known)',item.score,'number','min="0" max="1000" step="0.1"')+'<p>Use the result shown on your record. Some requirements have a minimum grade or exam score.</p></details><p>These are your records. School-confirmed placements are added separately from the relevant degree row.</p><button class="button" type="submit">Save record</button></form>','My course records');
  }
  async function choosePriorCredits(choice) {
    if(read(KEY)===null)throw Error('Your saved plan could not be read. Your courses have not been changed.');
    assertCurrentDraft();
    const before=latestPlanState();await ensureRouteModels(catalog.pathways.find(route=>route.id===(before.selectedPathwayId||before.profile.pathwayId)));
    assertCurrentDraft();
    const latest=storedPlan();let next=Journey.setPriorCredits(latest.state,choice);
    if(choice==='later'&&window.DegreeChecklist){const draft=Journey.buildDraft(next,catalog,models),checklist=DegreeChecklist.build(draft.state,draft);const gather=checklist.tasks.find(item=>item.id==='gather-records');if(checklist.valid&&gather?.canSetStatus)next=DegreeChecklist.apply(draft.state,draft,{type:'set-task',taskId:gather.id,status:'waiting',planContext:checklist.planContext});}
    const serialized=JSON.stringify(next);try{if(savedRaw()!==latest.raw)throw changedDraft();localStorage.setItem(KEY,serialized);storageBaseline=serialized;}catch(error){if(error.code==='draft_changed')throw error;throw Error('This choice could not be saved. Your previous plan and courses are unchanged.');}
    state=next;render();
    if(choice==='some')creditsDialog(null,true);else{
      if($('sheet-dialog').open||task)closeDialog();
      else $('plan-next-action')?.querySelector('.primary')?.focus();
      announce(choice==='none'?'Starting from zero saved. Your saved courses are unchanged.':'Past courses set aside for now. Your plan stays provisional.');}
  }
  document.addEventListener('click',event=>{
    if(event.target.closest?.('a[data-school-email="open"]'))growth('school_email',{action:'open'});
    const fold=event.target.closest?.('[data-phone-fold]');
    if(fold?.dataset?.phoneFold){const group=fold.dataset.phoneFold,open=!phoneFolds.has(group);if(open)phoneFolds.add(group);else phoneFolds.delete(group);fold.setAttribute('aria-expanded',String(open));$('sheet-workspace')?.classList.toggle('phone-open-'+group,open);return;}
    const link=event.target.closest?.('a[data-next-detail]');
    if(link?.dataset?.nextDetail&&!event.defaultPrevented&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){
      const id=link.dataset.nextDetail;
      if(id===planNext?.requirementId&&plan?.rows.some(row=>row.requirementId===id)){
        event.preventDefault();link.focus({preventScroll:true});rowDialog(id);return;
      }
    }
    const jump=event.target.closest?.('[data-jump-courses]');
    if(jump?.dataset&&'jumpCourses' in jump.dataset){const grid=$('sheet-grid');if(!grid)return;event.preventDefault();grid.scrollIntoView?.({block:'start'});grid.focus({preventScroll:true});}
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-prior-choice]'),choice=button?.dataset?.priorChoice;
    // A missing or stale action must never refresh or write the student's draft.
    if(!['none','some','later'].includes(choice))return;
    button.disabled=true;
    try{await choosePriorCredits(choice);}
    catch(error){const node=$('sheet-prior-error');if(node)node.textContent=error.message;else announce(error.message);}
    finally{if(button.isConnected)button.disabled=false;}
  });
  let importRevision=0,importedSource='';
  function clearImportPreview() {
    imported=[];importedSource='';importRevision++;
    if($('sheet-import-preview'))$('sheet-import-preview').innerHTML='';
    $('sheet-import-form')?.querySelector('[role="alert"]')?.remove();
    return importRevision;
  }
  function importDialog() {
    clearImportPreview();
    location.assign('import-courses.html?from='+importFrom());
  }
  const readyPlanRoutes=()=>DegreeProgramCatalog.planLibraryRoutes?.(catalog,models)||[];
  // New degree choices and recommendations share one reviewed route per model.
  // Existing private targets remain open independently of this public list.
  const changeDegreeRoutes=readyPlanRoutes;
  const needsConfirmation=route=>Boolean(DegreeProgramCatalog.needsSchoolConfirmation?.(route,planIndex));
  const confirmBadge='<span class="portal-tier-badge portal-tier-confirm">Needs school confirmation</span>';
  const readyPlanCatalog=()=>({...catalog,pathways:readyPlanRoutes()});
  function hasCoursePlan(route){return DegreeProgramCatalog.isPlanAvailable(route,catalog,models);}
  function degreeOptionsFor(school){return changeDegreeRoutes().filter(route=>route.school===school).sort((a,b)=>Number(hasCoursePlan(b))-Number(hasCoursePlan(a))||a.title.localeCompare(b.title));}
  function degreeOptionLabel(route){return route.title+(needsConfirmation(route)?' · Needs school confirmation':route.modelId?' · Course plan available':hasCoursePlan(route)?' · Choose study format':' · Requirements only');}
  function targetDialog(initialId){
    const initial=catalog.pathways.find(route=>route.id===initialId)||pathway,routes=changeDegreeRoutes(),schools=[...new Set(routes.map(route=>route.school))].sort(),school=schools.includes(initial.school)?initial.school:schools[0],degrees=degreeOptionsFor(school),selected=degrees.some(route=>route.id===initial.id)?initial.id:degrees[0]?.id;
    const schoolOptions=schools.map(name=>{const count=routes.filter(route=>route.school===name).length;return[name,name+' · '+count+' plan'+(count===1?'':'s')];});
    openDialog('<h2>Choose a ready-to-use plan</h2>'+(routes.length?'<form id="sheet-target-form">'+select('school','University',schoolOptions,school)+select('pathwayId','Degree',degrees.map(route=>[route.id,needsConfirmation(route)?route.title+' · Needs school confirmation':route.title]),selected)+'<div id="sheet-target-readiness" role="status"></div><button class="button" type="submit">Review degree</button></form>':'<p>No ready-to-use plans could be loaded. Your current plan is unchanged.</p>')+(plan?'<p>Your current plan stays open until you choose its replacement.</p>':'')+'<div class="sheet-detail"><a class="button secondary" href="request-plan.html">Build from a degree link →</a> <a href="programs.html">Browse ready-to-use plans</a></div>','Choose a ready-to-use degree plan');
    if(routes.length)targetReadiness();
  }
  function preferenceLabel(value){return({online:'online study',campus:'on-campus study',essential:'in-person classes',open:'flexible classroom attendance','any-degree':'earning a degree','career-growth':'career advancement','change-career':'changing careers',teacher:'teacher preparation',lawyer:'preparing for a legal career',pilot:'professional flight training','health-professional':'health-profession qualification'})[value]||String(value||'not specified');}
  function targetIssueText(issue){if(issue.field==='goal')return 'Your goal is '+preferenceLabel(issue.current)+'. This program has not been established as preparation for that profession.';if(issue.field==='classroomImportance')return 'You require in-person classes. This program is online.';return issue.title+': you selected '+preferenceLabel(issue.current)+'. This program offers '+(issue.allowedValues?.length?issue.allowedValues.map(preferenceLabel).join(' or '):preferenceLabel(issue.required))+'.';}
  let targetReadinessRevision=0;
  async function targetReadiness(){
    const form=$('sheet-target-form'),node=$('sheet-target-readiness');if(!form||!node)return;
    const route=catalog.pathways.find(item=>item.id===form.elements.pathwayId.value),submit=form.querySelector('button[type=submit]'),ticket=++targetReadinessRevision;
    submit.disabled=true;submit.textContent='Loading course plan…';node.innerHTML='<p role="status">Loading course plan…</p>';form.dataset.formatChoice='false';delete form.dataset.discoveredRouteId;
    try{
      await ensureRouteModels(route);if(!form.isConnected||ticket!==targetReadinessRevision)return;
      if(!hasCoursePlan(route)){submit.textContent='Choose another plan';node.innerHTML='<p>This template is not ready to use. Your current plan is unchanged.</p><a class="button secondary" href="request-plan.html">Build from a degree link →</a>';return;}
      const preview=degreeCandidate(latestPlanState(),route),issues=preview?.targetIssues||[],formatOnly=issues.length&&issues.every(issue=>['modality','classroomImportance'].includes(issue.field))&&route.modalities?.length===1;
      submit.disabled=Boolean(!preview?.plan&&!formatOnly);submit.textContent=formatOnly?'Use '+(route.modalities.includes('online')?'online':'on-campus')+' and build plan':issues.length?'Preferences need review':'Build course plan';form.dataset.formatChoice=String(Boolean(formatOnly));
      const openPoints=needsConfirmation(route)?Sheet.schoolQuestions(planIndex,route.id).length:0;
      node.innerHTML=(needsConfirmation(route)?'<p class="portal-tier">'+confirmBadge+'</p>'+(openPoints?'<p>The course plan is complete, but '+openPoints+' point'+(openPoints===1?' is':'s are')+' not yet confirmed in the school’s published rules. Ask the school before paying for outside courses.</p>':''):'')+'<p><strong>'+(issues.length?'Review your study preferences':'Full course plan available')+'</strong><br>'+esc(issues.length?issues.map(targetIssueText).join(' '):'Your saved courses will be matched to this degree. Transfer choices still need school confirmation.')+'</p>'+(issues.length&&!formatOnly?'<p><a href="portal.html?view=edit">Review my preferences</a></p>':'')+(route.sources?.[0]?.url?'<p>'+link(route.sources[0].url,'View official degree source')+'</p>':'');
    }catch(error){if(!form.isConnected||ticket!==targetReadinessRevision)return;node.innerHTML='<p>'+esc(error.message)+'</p><p>Your current plan and courses are unchanged.</p>';submit.textContent='Choose another plan';}
  }
  function targetPreferencesDialog(){openDialog('<h2>Preferences for this degree</h2>'+prefTabs('target-preferences')+'<p>'+esc(pathway.title)+'</p><form id="sheet-target-preferences-form">'+select('goal','What is this degree for?',[['any-degree','Earn a degree'],['career-growth','Advance my career'],['change-career','Change careers'],['teacher','Become a teacher'],['lawyer','Prepare for a legal career'],['pilot','Become a pilot'],['health-professional','Enter a health profession']],state.profile.goal)+select('modality','Study format',[['any','Flexible'],['online','Online'],['campus','On campus']],state.profile.modality)+select('classroomImportance','In-person classes',[['open','Flexible'],['preferred','Preferred'],['essential','Required for me']],state.profile.classroomImportance)+'<button class="button primary" type="submit">Save preferences and build plan</button></form>','Preferences for this degree');}
  function chooseDialog() {
    dialogRow=null;const p={...state.profile,...(state.sheet.isExample?{field:'any',modality:'any'}:{})};openDialog('<h2>Find a degree that fits</h2><p>Your goal comes first. We will keep career requirements and classroom preferences in view.</p><form id="sheet-choose-form">'+select('goal','What do you want the degree to do?',[['any-degree','Open doors — any eligible degree'],['career-growth','Advance my career'],['change-career','Change careers'],['teacher','Become a teacher'],['lawyer','Prepare for a legal career'],['pilot','Become a pilot'],['health-professional','Enter a health profession']],p.goal)+select('degreeLevel','Degree level',[['unsure','Help me choose'],['associate','Associate'],['bachelor','Bachelor’s'],['master','Master’s'],['doctorate','Doctoral'],['specialist','Specialist']],p.degreeLevel)+select('modality','Where do you want to study?',[['any','Flexible'],['online','Online'],['campus','On campus']],p.modality)+select('field','Subject',Sheet.subjectChoices(p.field,planIndex),p.field)+select('classroomImportance','Classroom preference',[['open','Flexible'],['preferred','Some classroom time preferred'],['essential','In-person learning is essential']],p.classroomImportance)+select('militaryStatus','Military connection',[['none','None'],['active','Active duty'],['veteran','Veteran'],['reserve','Reserve / National Guard'],['dependent','Military family member']],p.militaryStatus)+select('priority','What matters most?',['balanced','transfer','speed','cost'].map(x=>[x,labels[x]]),p.priority)+'<button class="button" type="submit">Show my routes</button></form><div id="sheet-recommendations"></div><details class="sheet-detail"><summary>Build my own degree plan</summary><form id="sheet-custom-form">'+field('school','School','', 'text','required maxlength="120"')+field('degree','Exact degree / major','', 'text','required maxlength="160"')+'<button class="button secondary" type="submit">Build my own plan →</button></form></details>','Choose a degree');
  }
  function optionsDialog() {
    const s=settings(),providers=[...new Set(program?.requirements.flatMap(r=>r.options.map(o=>o.provider))||[])].filter(p=>p!=='University');
    const sourceChoices='<div class="sheet-checklist">'+providers.map(p=>'<label><input type="checkbox" name="providers" value="'+esc(p)+'"'+(s.providers.includes(p)?' checked':'')+'><span>'+esc(p)+'</span></label>').join('')+'</div>';
    const military='<details class="sheet-detail"><summary>Military learning</summary>'+select('militaryStatus','Military connection',[['none','None'],['active','Active duty'],['veteran','Veteran'],['reserve','Reserve / National Guard'],['dependent','Military family member']],state.profile.militaryStatus)+select('militaryRecords','Service education record',[['not-sure','Not sure yet'],['jst','Joint Services Transcript'],['ccaf','CCAF / Air University'],['other','Another service record']],state.profile.militaryRecords)+'<p><a href="https://jst.doded.mil/jst/" target="_blank" rel="noopener">Get a JST</a> · <a href="https://www.airuniversity.af.edu/Barnes/CCAF/" target="_blank" rel="noopener">CCAF transcript information</a></p></details>';
    const waiver=program?.transferWaiverVariant?'<label class="sheet-checklist"><span><input type="checkbox" name="useWaivers"'+(s.useWaivers?' checked':'')+'> Include Liberty’s qualifying-transfer waiver scenario. School approval is required; waived requirements earn no credits.</span></label>':'';
    openDialog('<h2>Course preferences</h2>'+prefTabs('options')+'<p class="sheet-options-scope">These choices apply to this plan only'+(pathway?.title?': <strong>'+esc(pathway.title)+'</strong>':'')+'. Other saved plans keep their own course sources.</p><form id="sheet-options-form">'+select('priority','Prioritize',[['balanced','Time and cost'],['speed','Fewer university terms'],['cost','Lower modeled cost'],['transfer','Take more courses outside my university']],state.profile.priority)+'<h3>Course sources for this plan</h3>'+sourceChoices+'<label class="sheet-checklist"><span><input type="checkbox" name="allowConditional"'+(s.allowConditional?' checked':'')+'> Include conditional transfer matches.</span></label>'+waiver+select('proctoringPreference','Exams in outside courses',[['open','Show all eligible courses'],['avoid','Prefer courses without monitored exams']],state.profile.proctoringPreference)+'<p>This preference uses published assessment policies. Finished courses and courses you are taking stay in your plan. University assessments are separate.</p>'+military+'<details class="sheet-detail"><summary>Catalog version for community reports</summary>'+field('reportCatalogYear','Catalog year or version',reportYear(),'text','required placeholder="2026-2027" maxlength="9"')+'</details><div class="sheet-dialog-footer"><div class="sheet-unapplied" data-unapplied hidden><p role="alert">You have unapplied changes to this plan’s course preferences. Apply them, or discard them and close.</p><button type="button" class="button secondary" data-discard-options>Discard changes</button></div><button class="button primary" type="submit">Apply preferences</button></div></form>','Course preferences');
    const form=$('sheet-options-form');if(form)form.dataset.initial=optionsSnapshot(form);
  }
  // Course preferences only change the plan on Apply. Closing with unapplied changes asks first
  // instead of silently discarding them; a second close (or Discard) discards.
  function optionsSnapshot(form){return JSON.stringify([...new FormData(form).entries()]);}
  function unappliedOptions(){const form=$('sheet-dialog').open&&$('sheet-options-form');return Boolean(form&&form.dataset.initial!==undefined&&optionsSnapshot(form)!==form.dataset.initial);}
  function requestCloseDialog(){
    const form=$('sheet-options-form'),prompt=form?.querySelector('[data-unapplied]');
    if(prompt&&prompt.hidden&&unappliedOptions()){prompt.hidden=false;form.querySelector('[data-discard-options]').focus({preventScroll:true});return;}
    closeDialog();
  }
  function focusOptionsTrigger(){
    const trigger=[...$('sheet-workspace').querySelectorAll('[data-action="options"]')].find(node=>node.offsetParent!==null&&!node.closest('dialog'));
    if(trigger)trigger.focus({preventScroll:true});else{const status=$('sheet-status');status.setAttribute('tabindex','-1');status.focus({preventScroll:true});}
  }
  function sourcesDialog() {
    openDialog('<h2>Explore credit sources</h2><p>Start with the sources your school allows, then find courses that fill named requirements. ACE recommends credit; the receiving university decides what applies.</p><label class="sheet-field"><span>Find a provider or credit method</span><input type="search" id="sheet-source-search" placeholder="StraighterLine, Saylor, military…"></label><div id="sheet-source-list">'+sourcesHTML('')+'</div>','Transfer credit sources');
  }
  function sourcesHTML(term) {return sources.filter(s=>[s.name,s.kind,s.creditBasis,s.summary].join(' ').toLowerCase().includes(term.toLowerCase())).map(s=>{const canonical=({sophia:'Sophia','study-com':'Study.com',saylor:'Saylor',clep:'CLEP',dsst:'DSST',tecep:'TECEP'})[s.id]||s.name,mapped=program?.requirements.some(r=>r.options.some(o=>o.provider===canonical));return '<div class="sheet-detail"><strong>'+esc(s.name)+'</strong><p>'+esc(s.creditBasis||s.kind)+' · '+esc(s.summary)+'</p><p>'+esc(s.pace||'')+' '+esc(s.priceNote||'')+'</p><p>'+esc(s.assessmentNote||'')+'</p><p>'+link(s.url,'Provider & course information')+'</p><small>'+esc(mapped?'Course choices are mapped for this worksheet; check each row’s conditions.':'Provider research available. Exact matches for this degree are not yet loaded.')+'</small><details><summary>Sources · checked '+esc(sourceChecked)+'</summary>'+s.evidence.map(e=>'<p>'+link(e.url,e.title)+'</p>').join('')+'</details></div>';}).join('')||'<p>No matching sources are loaded.</p>';}
  // Two different courses that teach the same subject (content-overlap.js). The school's published rules don't settle
  // whether both earn credit, so this is a "needs attention" item for the student to confirm, never a counted error.
  function overlapGroups() {return plan&&window.DegreeContentOverlap?DegreeContentOverlap.overlaps(plan.rows||[]):[];}
  function overlapNotice() {
    const groups=overlapGroups();if(!groups.length)return '';
    return '<div class="sheet-notice warning" data-content-overlap><p><strong>Needs attention:</strong> '+esc(groups.length===1?'two courses in this plan cover the same subject ('+groups[0].subject+').':groups.length+' pairs of courses in this plan cover the same subject.')+' Ask '+esc(program?.school||'the school')+' whether both can earn credit. '+button('checks','See which courses','ghost')+'</p></div>';
  }
  function checksDialog() {
    if(!plan){openDialog('<h2>Degree research is incomplete</h2><p>DegreeSteps has not established a complete course plan for this degree yet. Your goal and saved courses are preserved.</p><a class="button primary" href="request-plan.html">Research a degree link</a>','Degree research');return;}
    const errors=[...new Map([...(plan.validation.errors||[]),...(plan.setupIssues||[])].map(item=>[item.message,item])).values()];
    const residency=plan.coverage.derivedInstitutionMinimum??plan.coverage.publishedInstitutionMinimum;
    const source=(program.sources||[]).find(source=>source.id===(program.residencyPolicy?.sourceIds||[])[0]);
    const residencyCeilingOnly=program.externalCreditPolicyBasis==='residency-ceiling-only',conservativeResidency=program.residencyMinimumBasis==='conservative-planning-bound'||Number.isFinite(plan.coverage.conservativeInstitutionMinimum);
    const institutional=Number.isFinite(plan.totals?.institutional)?plan.totals.institutional:0;
    const facts=residencyCeilingOnly?'<p>Your plan uses '+institutional+' '+unitWord(institutional)+' at '+esc(program.school)+'. No outside course matches are verified for this DegreeSteps baseline. Its conservative residency calculation does not establish outside-credit eligibility.'+(source?' '+link(source.url,'Read the residency policy'):'')+'</p>':'<p>'+plan.coverage.mappedExternalCredits+' outside '+(program.creditSystem==='competency-unit'?'competency units':'credits')+' planned.'+(conservativeResidency?' The planner uses a conservative residency calculation, not a published university minimum.':Number.isFinite(residency)&&!program.policyUnknowns?.residency?' The published residency rule requires at least '+residency+' '+unitWord(residency)+' at the university'+(plan.coverage.derivedInstitutionMinimum?' including the additional capstone':'')+'.'+(Sheet.residencyAlternative(program,residency)?' '+esc(Sheet.residencyAlternative(program,residency).text):''):'')+(source?' '+link(source.url,'Read the residency policy'):'')+'</p>';
    const personal=(plan.personalTasks||[]).map(item=>'<li>'+esc(item.message||item.text||item.title)+'</li>').join('');
    const overlaps=overlapGroups(),overlapIds=new Set(overlaps.flatMap(group=>group.items.map(item=>item.requirementId)));
    const attention=overlaps.length?'<h3>Needs attention</h3><ul data-content-overlap>'+overlaps.map(group=>'<li>'+esc(DegreeContentOverlap.message(group,program.school))+'</li>').join('')+'</ul>':'';
    openDialog('<h2>'+(errors.length?'Plan research and exceptions':'Your plan checks')+'</h2>'+courseChoiceUpdateNotice()+facts+(errors.length?'<p>DegreeSteps is researching these specific items. They are separate from your course progress.</p><ul>'+errors.map(e=>'<li>'+esc(e.message)+'</li>').join('')+'</ul>':residencyCeilingOnly?'<p>The course counts fit the university-course baseline.</p>':'<p>The course counts and published policy checks fit this plan.</p>')+attention+(personal?'<h3>Your records</h3><ul>'+personal+'</ul>':'')+'<div class="sheet-options">'+visiblePlanRows().filter(r=>review(r)||overlapIds.has(r.requirementId)).map(r=>'<button type="button" class="sheet-option" data-row="'+esc(r.requirementId)+'"><span><strong>'+esc(r.title)+'</strong><small>'+esc(r.status==='reported'?'Finished course: official evaluation pending':r.selectionRequired?'Choose a specific course':r.option?.evidence==='conditional'?'Review the eligibility condition for this option':overlapIds.has(r.requirementId)?'Same subject as another course in this plan':'Review this course choice')+'</small></span></button>').join('')+'</div>','Your plan checks');
  }
  function nextDialog() {
    const actions=guidance.nextActions?.length?guidance.nextActions:plan?.nextActions||[],conflict=plan&&(!plan.validation.academicCountsValid||plan.setupIssues.some(i=>['invalid_selection','selection_conflict'].includes(i.code)));
    const title=conflict?'Resolve the conflicting choices':'Your next three steps';
    openDialog('<h2>'+title+'</h2><p>'+esc(conflict?'Some choices cannot be used together. Review those rows before relying on the plan.':plan?'Start with the selected courses below. Each course shows its source, degree placement and any specific eligibility conditions.':'DegreeSteps needs a complete, sourced requirement list before recommending courses for this degree.')+'</p>'+(plan?'<div class="sheet-review-summary"><strong>'+plan.coverage.mappedExternalCredits+' outside '+unitWord(plan.coverage.mappedExternalCredits)+' planned</strong>'+(plan.coverage.conditionalExternalCredits?'<span>'+plan.coverage.conditionalExternalCredits+' credits have eligibility conditions</span>':'')+(plan.totals.reported?'<span>'+plan.totals.reported+' finished credits await an official evaluation</span>':'')+'</div>':'')+'<ol>'+actions.slice(0,3).map(t=>'<li>'+esc(typeof t==='string'?t:t.text||t.title)+'</li>').join('')+'</ol>'+(plan?.validation.errors.length?button('checks','See specific plan issues','secondary'):'')+'<details><summary>Career, military & study guidance</summary>'+(guidance.militaryNotes?.length?'<ul>'+guidance.militaryNotes.map(t=>'<li>'+esc(typeof t==='string'?t:t.text)+'</li>').join('')+'</ul>':'')+(guidance.careerNotes?.length?'<ul>'+guidance.careerNotes.map(t=>'<li>'+esc(typeof t==='string'?t:t.text)+'</li>').join('')+'</ul>':'')+'<p>'+esc(guidance.tips?.[0]?.text||'Choose courses that reduce what remains in your degree.')+'</p></details><div class="sheet-detail">'+button('download','Download this plan')+'</div>','Your next steps');
  }

  function prefTabs(active){
    const tab=(action,label)=>'<button type="button" class="sheet-pref-tab'+(active===action?' is-active':'')+'" data-action="'+action+'" aria-pressed="'+(active===action)+'">'+label+'</button>';
    return '<div class="sheet-pref-tabs" role="group" aria-label="Preferences">'+tab('options','Courses and military')+tab('target-preferences','Degree goal and format')+'</div>';
  }
  // One "Ask [School]" sheet: the school questions and student email, the school page's request form, and the
  // optional contact and Plan review actions (shown only when their feature flags are on).
  function askSchoolDialog(){
    const school=program?.school||pathway?.school||'the school',questions=Sheet.schoolQuestions(planIndex,pathway?.id),email=schoolEmailActionsHTML(),leads=leadActionsHTML();
    openDialog('<h2 data-dialog="ask-school">Ask '+esc(school)+'</h2><p>Confirm transfer credit in writing before you pay for outside courses.</p>'
      +(questions.length?'<section class="sheet-detail"><h3>Questions to ask</h3><ul>'+questions.map(question=>'<li>'+esc(question)+'</li>').join('')+'</ul></section>':'')
      +'<section class="sheet-detail"><h3>Email the transfer office</h3>'+(email||'<p>Copy your plan’s courses into an email to the school’s admissions or transfer-credit office.</p>'+button('download','Download my plan','secondary'))+'</section>'
      +'<section class="sheet-detail"><h3>Request information</h3><p>Share your details with the school from its page on DegreeSteps, or withdraw them later.</p><a class="button secondary" href="school.html?school='+encodeURIComponent(school)+'">Open '+esc(school)+'</a></section>'
      +(leads?'<section class="sheet-detail sheet-ask-leads">'+leads+'</section>':''),'Ask '+school);
  }
  function moreDialog() {
    const group=(title,items)=>'<section class="sheet-more-group" aria-label="'+esc(title)+'"><h3>'+esc(title)+'</h3><div class="sheet-options">'+items.join('')+'</div></section>';
    openDialog('<h2 data-dialog="more">Plan tools</h2>'
      +group('Your plan',[button('credits','Add past coursework','secondary'),button('options','Preferences','secondary'),button('cost-time','Cost details','secondary'),button('compare','Versions','secondary'),button('checks','Plan checks','secondary'),button('ask-school','Ask the school','secondary'),button('next','Next steps','secondary')])
      +group('Degree',[button('compare-plans','Compare degrees','secondary'),button('choose','Change goal or study preferences','secondary'),'<a class="button secondary" href="portal.html?view=about">My goals, past courses and military details</a>',button('sources','Sources','secondary'),'<a class="button secondary" href="plan.html'+(simplePlan()?'?editor=1':'')+'">'+(simplePlan()?'Detailed worksheet':'Course list')+'</a>'])
      +group('Share and download',[button('download','Download / print','secondary'),button('backup','Private backup','secondary'),button('print','Print','secondary'),button('share','Share plan','secondary'),...(window.DegreeStarterWorkspace?.privateAuditEntry(state,program?.id)?[button('starting-point-copy','Make a starting-point copy','secondary')]:[])]),'Plan tools');
  }
  function baseline() {return {profile:clone(state.profile),selectedPathwayId:state.selectedPathwayId,scenarios:clone(state.scenarios),externalCredits:plan?.coverage.mappedExternalCredits??null,confirmedCredits:plan?.totals.confirmed??null,modeledSubtotal:plan?.costs.modeledSubtotal??null,scenarioWeeks:plan?.timing.scenarioWeeks??null,school:pathway.school,title:pathway.title,savedAt:new Date().toISOString()};}
  function compareDialog() {const b=state.baseline,d=plan?Sheet.compareBaseline(state,plan):null,delta=(n,u)=>n==null?'Not comparable':(n>0?'+':'')+Math.round(n*10)/10+' '+u;openDialog('<h2>What if I change my plan?</h2><p>Save this version, then change a school, course or source directly in the worksheet. Your learning records stay the same.</p>'+(b?'<div class="sheet-baseline"><strong>Saved: '+esc(b.school+' · '+b.title)+'</strong><div class="sheet-delta"><span>'+esc(delta(d?.externalCredits,'outside credits'))+'</span><span>'+esc(delta(d?.modeledSubtotal,'USD in partial modeled costs'))+'</span><span>'+esc(delta(d?.scenarioWeeks,'estimated weeks'))+'</span></div></div>':'<p>No comparison version saved yet.</p>')+'<div class="sheet-actions">'+button('save-baseline','Save current version','primary')+(b?button('restore-baseline','Restore saved choices'):'')+'</div><p>Cost differences use your assumptions and may exclude tuition, fees, housing or providers without current prices. Estimated weeks are not a promised graduation date.</p>','Compare plan versions');}
  function costTimeDialog() {
    if(!plan||!program){openDialog('<h2>Cost & time</h2><p>Add this degree’s requirements before estimating its courses.</p><a class="button primary" href="'+esc(auditURL())+'">Add requirements</a>','Cost and time assumptions');return;}
    const current={state,pathway,program,plan,match,input,guidance},price=DegreePlanComparison.remainingCosts(current,state,{});
    openDialog('<h2>Cost & timing</h2><div id="sheet-cost-summary">'+DegreeCostAssumptions.summary(price,plan.timing)+'</div>'+DegreeCostAssumptions.render(current,settings()),'Cost and time assumptions');
    const summary=$('sheet-cost-summary'),ticket=costSummaryEpoch;
    Promise.all([comparisonData().catch(()=>null),researchedEstimate(current)]).then(([data,estimate])=>{
      if(ticket!==costSummaryEpoch||!currentEstimate(current,summary)||!$('sheet-dialog').open||$('sheet-cost-summary')!==summary)return;
      const view=window.DegreePlanEstimateView;
      if(view?.available(estimate)&&!view.hasPersonalAssumptions(personalEstimateSettings(current)))summary.innerHTML=view.render(estimate);
      else if(data)summary.innerHTML=DegreeCostAssumptions.summary(DegreePlanComparison.remainingCosts(current,current.state,data),current.plan.timing);
    }).catch(()=>{/* Personal quotes remain usable while published tuition sources are unavailable. */});
  }
  function download(content,name,type) {const a=document.createElement('a'),u=URL.createObjectURL(new Blob([content],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
  function share() {if(!plan)return announce('This outline needs a course map before it can be shared as a course plan.');if(!plan.validation.academicCountsValid||plan.setupIssues.some(i=>['invalid_selection','selection_conflict'].includes(i.code)))return checksDialog();const proposed=Sheet.publicPlan(program,{...plan,rows:plan.rows.filter(row=>progressRecord(row)?.status!=='in-progress')},pathway,state.profile.priority);if(!proposed)return announce('No proposed courses are available to share. Completed records stay private.');closeDialog();const origin=state.templateOrigin?.context||'',original=/^post:[A-Za-z0-9_-]{1,120}$/.test(origin)?location.origin+'/community.html?tab=feed&post='+encodeURIComponent(origin.slice(5)):/^template:seed-[A-Za-z0-9_-]+$/.test(origin)?location.origin+'/community.html?tab=templates&template='+encodeURIComponent(origin.slice(9)):'';window.DegreeCommunity?.sharePlan({plan:proposed,title:pathway.title+' · proposed route',body:original?'Adapted from a shared DegreeSteps route: '+original+'\nProposed curriculum; confirm your own school evaluation.':''});}
  function discuss(course) {let context='program:'+(program?.id||pathway.id),title=pathway.school+' · '+pathway.title;if(course){context='course:'+(slug(course.provider)+'-'+slug((course.codeAliases||[]).find(x=>/^SOPH-/i.test(x))||course.code||course.id)).slice(0,160);title=course.provider+' · '+course.title;}closeDialog();window.DegreeCommunity?.openThread({context,title});}
  async function communityEntry() {
    const params=new URLSearchParams(location.search),previous=clone(state);let route,publicPlan,title,context,strategy;
    try {if(params.has('starter')||params.has('starterSeed')){
        if(!window.DegreeStarterWorkspace)throw Error('Refresh this page to open community starting points.');
        const source=await DegreeStarterWorkspace.load(params);assertCurrentDraft();const prepared=DegreeStarterWorkspace.prepareItem(state,source.item,{seed:source.seed,catalog});state=prepared.state;attachPrivateCurricula(state);announce(prepared.reused?'Opened your saved working copy.':'Starting point opened as your private plan.');return;
      }else if(params.has('template')){const r=await fetch('data/community-templates.json');if(!r.ok)throw Error('Starter unavailable.');const data=await r.json(),starter=data.templates.find(x=>x.id===params.get('template'));if(!starter)throw Error('Starter not found.');route=catalog.pathways.find(x=>x.id===starter.pathwayId);title=starter.title;context='template:'+starter.id;strategy=starter.strategy;}
      else if(params.has('shared')){const id=params.get('shared');if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))throw Error('Invalid shared plan.');const data=await DegreeCommunity.api('/posts/'+encodeURIComponent(id));publicPlan=DegreeCommunity.safePlan(data.item?.plan);if(!publicPlan)throw Error('No reusable course plan is attached.');route=catalog.pathways.find(x=>x.modelId===publicPlan.programId||x.id===publicPlan.programId);title=data.item.title;context='post:'+id;strategy=publicPlan.strategy;}
      else return;
      if(!route)throw Error('This exact degree does not have a ready-to-use template yet.');await ensureRouteModels(route);if(!hasCoursePlan(route))throw Error('This template is not ready to use. Build your own plan from its official requirements.');state=Sheet.selectPathway(state,route);state.profile.priority=['balanced','speed','cost','transfer'].includes(strategy)?strategy:'balanced';state.templateOrigin={title,context,pathwayId:route.id};
      await ensureRouteModels(route);
      if(publicPlan){const m=models.find(x=>x.id===route.modelId);let selections={},unmatched=0;for(const c of publicPlan.courses){const req=m?.requirements.find(x=>x.id===c.requirementId),o=req?.options.find(x=>x.id===c.courseId&&x.provider===c.provider&&x.credits===c.credits);if(o)selections[req.id]=o.id;else unmatched++;}state.scenarios={...state.scenarios,[m?.id||route.id]:{...Sheet.scenario(state,m?.id||route.id),optionSelections:selections}};state.templateOrigin.unmatchedChoices=unmatched;}
      announce('Opened '+title+' as proposed choices. Your completed learning is unchanged.');
    }catch(e){state=previous;announce('Could not open this community plan: '+e.message+' Your saved worksheet is intact.');}
  }
  function handleAction(action) {
    if(action==='starting-point-copy'){const original=window.DegreeStarterWorkspace?.privateAuditEntry(state,program?.id);if(!original)throw Error('Open your private degree outline first.');DegreeStarterWorkspace.openPrivateAuditCopy(starterContext(original));return;}
    if(action==='update-course-choices'){courseChoiceUpdateDialog();return;}
    if(action==='keep-course-choices'){courseUpdateReview=null;closeDialog();return;}
    if(action==='show-next-course'){revealCourse(planNextCourseId);return;}
    if(action==='edit-enrollment'){
      const school=program?.school||pathway.school;
      openDialog('<h2>Are you currently enrolled at '+esc(school)+'?</h2><p>Your answer helps us show the right steps before you take outside courses.</p>'+
        '<div class="sheet-options">'+button('enrollment-yes','Yes, I’m enrolled there','secondary')+button('enrollment-no','No, not yet','secondary')+'</div><p id="enrollment-error" role="alert"></p>','Edit enrollment');
      return;
    }
    if(action==='enrollment-yes'||action==='enrollment-no'){
      const answer=action.slice(11),before=state;
      try{
        state=window.DegreePlanHome.answerEnrollment(state,{state,pathway,program},answer);
        save();
        if(!saveOK)throw Error('Your enrollment answer could not be saved. Please try again.');
      }catch(error){
        state=before;
        if($('enrollment-error'))$('enrollment-error').textContent=error.message;
        else announce(error.message);
        return;
      }
      if($('sheet-dialog').open)closeDialog(true);
      render({persist:false});
      const school=program?.school||pathway?.school||'this school';
      announce(answer==='yes'?'You’re enrolled at '+school+'.':'You’re not enrolled at '+school+' yet.');
      $('plan-next-action')?.querySelector('.primary')?.focus();return;
    }
    if(action==='show-course-choices'){const first=bucketedEntries().find(item=>item.bucket==='pick'&&!Sheet.slotChoice(state,program.id,item.entry.requirementId));if(first)revealCourse(first.entry.requirementId);return;}
    if(action==='all-tasks'){const panel=$('sheet-task-panel');if(panel){panel.open=true;panel.scrollIntoView?.({block:'start'});panel.querySelector('summary')?.focus();}return;}
    if(action==='refresh-saved'){void refreshSavedPlan();return;}
    if(action==='copy-school-email'){const email=studentSchoolEmail();if(!email)return;const text='Subject: '+email.subject+'\n\n'+email.body;Promise.resolve().then(()=>navigator.clipboard.writeText(text)).then(()=>{announce('Email copied. Paste it into a new message to the school.');growth('school_email',{action:'copy'});},()=>announce('Copying is blocked in this browser. Use “Email the school these questions” instead.'));return;}
    if(action==='hide-school-check'||action==='show-school-check'){const hide=action==='hide-school-check';setSchoolCheckHidden(pathway?.id,hide);renderSchoolCheck(hide?'show-school-check':'hide-school-check');announce(hide?'School questions hidden.':'School questions shown.');return;}
    if(action==='compare-plans'){storedPlan();location.assign('compare-plans.html');return;}
    if(action==='backup'){const latest=storedPlan();download(JSON.stringify(latest.raw===storageBaseline?state:latest.state,null,2),'degreesteps-private-backup.json','application/json');announce('Private backup downloaded.');return;}
    if(action==='available-plans'){openDialog(availablePlansHTML(),'Available course plans');return;}if(action==='ask-school'){if(planIndex)askSchoolDialog();else void loadPlanIndex().then(()=>askSchoolDialog(),()=>askSchoolDialog());return;}if(action==='save-plan'){if(!window.DegreePlanSave?.open)location.assign('account.html#account-save-form');else void window.DegreePlanSave.open().then(opened=>{if(!opened)location.assign('account.html#account-save-form');});return;}if(action==='preferences'){optionsDialog();return;}if(action==='target-preferences'){targetPreferencesDialog();return;}if(action==='more')moreDialog();else if(action==='target'){if(planIndex)targetDialog();else void loadPlanIndex().then(()=>targetDialog());}else if(action==='credits')creditsDialog();else if(action==='choose')location.assign('portal.html?view=setup');else if(action==='sources')sourcesDialog();else if(action==='options')optionsDialog();else if(action==='checks')checksDialog();else if(action==='next')nextDialog();else if(action==='cost-time')costTimeDialog();else if(action==='compare')compareDialog();else if(action==='import')importDialog();else if(action==='share')share();else if(action==='discussion')discuss();else if(action==='course-discussion'){const row=plan.rows.find(r=>r.requirementId===dialogRow);if(row?.option)discuss(reqFor(row).options.some(o=>o.id===row.option.id)?row.option:null);}else if(action==='save-note'){state=Sheet.setNote(state,program.id,dialogRow,$('sheet-row-note').value);save();announce('Private note saved.');closeDialog();}else if(action==='slot-clear'){state=Sheet.setSlotChoice(state,program.id,dialogRow,{});save();render();rowDialog(dialogRow);announce('Your course choice was cleared.');}else if(action==='slot-ask'){askSlotCommunity(dialogRow);}else if(action==='use-example'){state.sheet.isExample=false;render();announce('This degree is now your draft.');}else if(action==='save-baseline'){state.baseline=baseline();save();compareDialog();announce('Comparison version saved.');}else if(action==='restore-baseline'){const b=state.baseline;state.profile=clone(b.profile);state.selectedPathwayId=b.selectedPathwayId;state.scenarios=clone(b.scenarios);state.sheet.isExample=false;closeDialog();render();announce('Saved choices restored. Learning records are unchanged.');}else if(action==='download'){openDialog('<h2>Download my plan</h2><p>Take the worksheet to an advisor, or keep a private backup of your records.</p><div class="sheet-options">'+(plan?button('csv','Worksheet CSV','primary'):'')+button('backup','Private backup (JSON)')+button('print','Print / save PDF')+'</div><p>The worksheet CSV excludes private notes. The private backup includes your learning and notes; keep it for your own use.</p>','Download my plan');}else if(action==='csv'){download(Sheet.exportCSV(program,{...plan,rows:visiblePlanRows().map(row=>progressRecord(row)?.status==='in-progress'?{...row,status:'in-progress'}:row)},undefined,rowReview),'degreesteps-worksheet.csv','text/csv;charset=utf-8');announce('Worksheet CSV downloaded.');}else if(action==='print'){closeDialog(true);window.print();if(task)handleAction('download');}else if(action==='import-confirm'){if(!imported.length||importedSource!==$('sheet-import-form')?.elements.csv.value)throw Error('Preview your current CSV before importing.');const count=imported.length;state=Sheet.mergeLearning(state,imported);if(state.journey)state.journey.creditsDeferred=false;clearImportPreview();render();closeDialog();announce(count+' source records imported. School approval was not assumed.');}
  }
  function changeCourse(id,optionId) {if(obsoleteCourseSelections().some(item=>item.requirementId===id)){try{assertCurrentDraft();const next=Sheet.setCourse(archiveCourseChoices(),program.id,id,optionId);next.sheet.isExample=false;saveCourseChoiceUpdate(next);}catch(error){error.code=error.code||'course_update_failed';throw error;}}else{state=Sheet.setCourse(state,program.id,id,optionId);state.sheet.isExample=false;render();}if(saveOK&&optionId)window.DegreeGrowth?.milestone?.('course');announce('Course choice updated. Totals recalculated; open checks show any conflicts.');}
  document.addEventListener('click',async event=>{const b=event.target.closest('button');if(!b)return;try{if(b.hasAttribute('data-source-retry')){await targetReadiness('',true);}else if(b.id==='close-sheet-dialog-review'){closeDialog();}else if(b.dataset.confirmOutline){if(await choose(customGoal&&customGoal.id===b.dataset.confirmOutline?customGoal:b.dataset.confirmOutline,false,true))closeDialog();}else if(b.dataset.recoveryOpen){if(await choose(b.dataset.recoveryOpen,true))closeDialog();}else if(b.dataset.progressFilter){showProgress(b);}else if(b.dataset.groupMode){groupMode=b.dataset.groupMode==='section'?'section':'how';render();document.querySelector('[data-group-mode="'+groupMode+'"]')?.focus({preventScroll:true});announce(groupMode==='section'?'Courses grouped by degree section.':'Courses grouped by how you will take them.');}else if(b.dataset.planningVariant){await choose(b.dataset.planningVariant,true);}else if(b.dataset.targetFormat){state.profile.modality=b.dataset.targetFormat;if(b.dataset.targetFormat==='online'&&state.profile.classroomImportance==='essential')state.profile.classroomImportance='open';state.journey={...state.journey,planReviewed:false,schoolContacted:false,answers:{...state.journey?.answers,format:state.profile.modality}};render();}else if(b.dataset.simpleUse){const preview=comparePreview(b.dataset.simpleUse,b.dataset.option,null);if(!preview.allowed)throw Error(preview.reason);changeCourse(b.dataset.simpleUse,b.dataset.option);closeDialog();}else if(b.dataset.outcomeRow){const row=plan.rows.find(r=>r.requirementId===b.dataset.outcomeRow);if(row?.option)DegreeEvidence.open(evidenceTarget(row),{title:row.option.provider+' · '+row.option.title+' → '+(reqFor(row).categoryLabel||row.code)});}else if(b.id==='close-sheet-dialog')requestCloseDialog();else if(b.hasAttribute('data-discard-options'))closeDialog();else if(b.dataset.action)handleAction(b.dataset.action);else if(b.dataset.priority){state.profile.priority=b.dataset.priority;render();announce(labels[b.dataset.priority]+' priority applied. Your selected courses stay fixed.');}else if(b.dataset.compareRow)compareCourses(b.dataset.compareRow);else if(b.dataset.previewRow)compareCourses(b.dataset.previewRow,b.dataset.option);else if(b.dataset.applyCourse)applyComparedCourse(b.dataset.applyCourse,b.dataset.option);else if(b.hasAttribute('data-cancel-progress-correction'))closeDialog(true);else if(b.dataset.row)rowDialog(b.dataset.row);else if(b.dataset.selectRow){const id=b.dataset.selectRow;changeCourse(id,b.dataset.option);rowDialog(id);}else if(b.dataset.resetRow){const id=b.dataset.resetRow;changeCourse(id,'');rowDialog(id);}else if(b.dataset.route){if(await choose(b.dataset.route))closeDialog();}else if(b.dataset.editLearning)creditsDialog(b.dataset.editLearning);else if(b.dataset.removeLearning){const id=b.dataset.removeLearning;openDialog('<h2>Remove this learning record?</h2><p>This removes the original source and its school-specific placements from your private draft.</p><button type="button" class="button" data-confirm-remove="'+esc(id)+'">Remove record</button>','Remove learning record');}else if(b.dataset.confirmRemove){state.learning=state.learning.filter(x=>x.id!==b.dataset.confirmRemove);render();creditsDialog();announce('Record removed; plan recalculated.');}else if(b.dataset.complete){const row=plan.rows.find(r=>r.requirementId===b.dataset.complete);state=Sheet.recordProgress(state,program,reqFor(row),row.option,'completed');render();rowDialog(row.requirementId);announce('Course recorded as completed. Placement is pending school evaluation.');}}catch(e){announce(e.message);}});
  document.addEventListener('change',async event=>{const el=event.target;try{if(el.closest('#sheet-target-form')&&el.name==='school'){const rows=degreeOptionsFor(el.value);el.form.elements.pathwayId.innerHTML=opts(rows.map(route=>[route.id,degreeOptionLabel(route)]),rows[0]?.id);targetReadiness();}else if(el.closest('#sheet-target-form')&&el.name==='pathwayId'){targetReadiness();}else if(el.closest('#sheet-target-form')&&el.name==='sourceVariantId'){if(el.value)targetReadiness(el.value);}else if(el.closest('#sheet-target-form')&&el.name==='variantId'){el.form.querySelector('button[type=submit]').disabled=!el.value;}else if(el.id==='sheet-school'){const p=readyPlanRoutes().find(p=>p.school===el.value);if(p)await choose(p.id);}else if(el.id==='sheet-degree')await choose(el.value);else if(el.id==='sheet-filter'){state.sheet.filter=el.value;progressFilter='all';render();}else if(el.dataset.provider){const choices=Planner.availableOptions(program,el.dataset.provider,input).filter(x=>x.provider===el.value);if(choices.length)changeCourse(el.dataset.provider,choices[0].id);}else if(el.dataset.course)changeCourse(el.dataset.course,el.value);else if(el.dataset.progress){const id=el.dataset.progress,row=plan.rows.find(r=>r.requirementId===id);if(!row)throw Error('Open this course again before changing its progress.');assertCurrentDraft();const record=progressRecord(row);if(['planned','in-progress'].includes(el.value)&&record){if(record.evaluations?.some(evaluation=>evaluation.status==='confirmed')){progressCorrectionDialog(row,record,el.value);return;}applyProgressCorrection(row,record,el.value);}else if(el.value!=='planned'&&!['reported','confirmed'].includes(row.status)){state=Sheet.recordProgress(state,program,reqFor(row),row.option,el.value);state.sheet.isExample=false;}render();if(saveOK&&el.value==='in-progress')window.DegreeGrowth?.milestone?.('course');if($('sheet-dialog').open&&dialogRow===id){if(record&&el.value!=='completed'&&progressRecord(plan.rows.find(candidate=>candidate.requirementId===id))?.id!==record.id)closeDialog(true);else rowDialog(id);}announce(el.value==='completed'?'Completed course saved. You can change its progress at any time.':'Progress updated. Your course remains in My courses.');}else if(el.id==='sheet-csv-file'){const ticket=clearImportPreview(),box=$('sheet-import-form').elements.csv,file=el.files[0];box.value='';if(file){if(file.size>100000)throw Error('Use a CSV smaller than 100 KB.');const raw=await file.text();if(ticket===importRevision&&box.isConnected)box.value=raw;}}}catch(e){announce(e.message);if(e.code==='course_update_failed'){try{render({persist:false});}catch{}}else if(e.code!=='draft_changed'){try{render();}catch{}}}});
  document.addEventListener('toggle',event=>{const node=event.target;if(node.isConnected&&node.matches?.('[data-plan-section],[data-plan-subsection]'))sectionOpen.set(node.dataset.planSection||node.dataset.planSubsection,node.open);},true);
  document.addEventListener('input',event=>{try{if(event.target.closest('#sheet-import-form')&&event.target.name==='csv')clearImportPreview();else if(event.target.id==='sheet-search'){state.sheet.search=event.target.value;save();renderGrid();}else if(event.target.id==='sheet-source-search')$('sheet-source-list').innerHTML=sourcesHTML(event.target.value);}catch(error){announce(error.message);}});
  document.addEventListener('submit',async event=>{
    const form=event.target;if(!form.id.startsWith('sheet-')&&form.id!=='confirm-placement')return;event.preventDefault();const data=new FormData(form);try{
      if(form.id==='sheet-target-form'){const route=catalog.pathways.find(route=>route.id===(form.dataset.discoveredRouteId||data.get('variantId')||data.get('pathwayId')));if(await choose(route.id,Boolean(data.get('variantId'))||form.dataset.formatChoice==='true'))closeDialog();}else if(form.id==='sheet-target-preferences-form'){const goal=data.get('goal');state.profile={...state.profile,goal,modality:data.get('modality'),classroomImportance:data.get('classroomImportance')};const licensed=['teacher','lawyer','pilot','health-professional'].includes(goal);state.journey={...state.journey,planReviewed:false,schoolContacted:false,answers:{...state.journey?.answers,purpose:licensed?'licensed-career':goal,career:licensed?goal:undefined,format:state.profile.modality}};closeDialog();render();}else if(form.id==='sheet-learning-form'){const item=Object.fromEntries(data);item.credits=String(item.credits||'').trim()?num(item.credits):null;item.creditSystem=item.creditSystem||null;if(form.dataset.recordId)item.id=form.dataset.recordId;state=Sheet.updateLearning(state,item);state.sheet.isExample=false;if(state.journey&&item.status==='earned')state.journey.creditsDeferred=false;render();if(item.status==='saved'&&saveOK){location.assign('courses.html');return;}creditsDialog();announce('Learning saved. Exact matches are provisional until the school confirms.');}
      else if(form.id==='sheet-import-form'){clearImportPreview();imported=Sheet.parseCSV(data.get('csv'));importedSource=form.elements.csv.value;$('sheet-import-preview').innerHTML='<h3>'+imported.length+' records to import</h3><div class="sheet-csv-preview"><table><thead><tr><th>Provider</th><th>Course</th><th>Credits</th><th>Status</th></tr></thead><tbody>'+imported.map(x=>'<tr><td>'+esc(x.provider)+'</td><td>'+esc(x.code+' · '+x.title)+'</td><td>'+x.credits+' '+esc(x.creditSystem)+'</td><td>'+esc(x.status)+'</td></tr>').join('')+'</tbody></table></div>'+button('import-confirm','Import reviewed records','primary');}
      else if(form.id==='sheet-choose-form'){state.profile={...state.profile,...Object.fromEntries(data),entry:'explore',school:'',schoolChoice:'',degree:'',pathwayId:''};save();await loadPlanIndex();const subjectCatalog=()=>Sheet.attachRouteSubjects(readyPlanCatalog(),planIndex);await ensureRouteModels(Guide.recommend(state.profile,subjectCatalog(),models,state.learning).map(result=>result.pathway).filter(hasCoursePlan));const recommendations=Guide.recommend(state.profile,subjectCatalog(),models,state.learning).filter(c=>c.eligible!==false).slice(0,3);$('sheet-recommendations').innerHTML='<h3>Routes for your choices</h3>'+(recommendations.length?'<div class="sheet-options">'+recommendations.map((c,i)=>'<button type="button" class="sheet-option" data-route="'+esc(c.pathway.id)+'"><span><strong>'+(i===0?'Recommended: ':'Alternative: ')+esc(c.pathway.school)+'</strong>'+esc(c.pathway.title)+'<small>'+esc(c.pathway.modelId?'Course-level draft available':'Researched outline; course map pending')+'</small><small>'+esc(c.reasons.slice(0,2).join(' '))+'</small></span></button>').join('')+'</div>':'<p>No researched route matches all these choices yet. We have kept your goal. Adjust a preference or enter your exact target below.</p>');}
      else if(form.id==='sheet-custom-form'){const school=String(data.get('school')||'').trim(),title=String(data.get('degree')||'').trim();if(!school||!title)throw Error('Enter your school and exact degree name.');location.assign(auditURL({school,title}));}
      else if(form.id==='sheet-options-form'){const y=Sheet.catalogYear(data.get('reportCatalogYear'));if(!y)throw Error('Use the exact catalog year or version, such as 2026-2027 or 202605.');// Apply the same course-level assessment rules as the planner, keeping completed and enrolled work.
        const nextProviders=data.getAll('providers'),{selections,replaced,replacedIds}=coursePreferenceSelections(nextProviders,data.get('proctoringPreference'));
        updateSettings({reportCatalogYear:y,providers:nextProviders,allowConditional:data.has('allowConditional'),useWaivers:data.has('useWaivers'),optionSelections:selections});state.profile.proctoringPreference=data.get('proctoringPreference');if(data.has('priority'))state.profile.priority=data.get('priority');if(data.has('militaryStatus'))state.profile.militaryStatus=data.get('militaryStatus');if(data.has('militaryRecords'))state.profile.militaryRecords=data.get('militaryRecords');replacedRows=new Set(replacedIds);closeDialog();render();focusOptionsTrigger();const replacedCount=[...replaced.values()].reduce((sum,n)=>sum+n,0);announce('Course preferences applied to this plan.'+(replacedCount?' '+replacedCount+' course choice'+(replacedCount===1?'':'s')+' from '+[...replaced.keys()].join(' and ')+(replacedCount===1?' was':' were')+' replaced with the best available option'+(replacedCount===1?'':'s')+'. '+(replacedCount===1?'It is':'They are')+' marked “Updated” in the course plan.':''));}
      else if(form.id==='sheet-cost-form'){const latest=storedPlan(),fresh=latest.state,next=Journey.buildDraft(fresh,catalog,models);if(next.program?.id!==program?.id)throw Error('Your degree changed in another tab. Reopen My plan before editing its estimates.');const values=DegreeCostAssumptions.parse(data,next,Sheet.scenario(fresh,next.program.id));state=next.state;storageBaseline=latest.raw;updateSettings(values);render();costTimeDialog();announce('Estimates updated. Your courses and transfer decisions are unchanged.');}
      else if(form.id==='sheet-placement-form'){const id=form.dataset.requirement;state=Sheet.assignLearning(state,program,data.get('recordId'),id,{confirmation:data.has('confirmation')});state.sheet.isExample=false;render();rowDialog(id);announce(data.has('confirmation')?'School-specific placement recorded from your evaluation.':'Existing learning placed provisionally. School confirmation is still pending.');}
      else if(form.id==='sheet-slot-choice-form'){const id=form.dataset.requirement;if(!String(data.get('code')||'').trim()&&!String(data.get('title')||'').trim())throw Error('Enter the course title or code you chose.');state=Sheet.setSlotChoice(state,program.id,id,{code:data.get('code'),title:data.get('title'),credits:data.get('credits')});state.sheet.isExample=false;save();render();rowDialog(id);announce('Your course choice was saved. Confirm it with your school.');}
      else if(form.id==='sheet-course-update-form'){applyCourseChoiceUpdate();}
      else if(form.id==='sheet-progress-correction-form'){const pending=progressCorrection;if(!pending)throw Error('Open the course progress control again.');if(!data.has('confirm'))throw Error('Confirm the course correction before continuing.');assertCurrentDraft();const row=plan.rows.find(candidate=>candidate.requirementId===pending.requirementId),record=state.learning.find(candidate=>candidate.id===pending.recordId);if(!row||!record)throw Error('The course changed. Reopen its latest details.');applyProgressCorrection(row,record,pending.progress,{confirmation:true,expectedRecord:pending.snapshot});progressCorrection=null;render();if(pending.returnToCourse&&progressRecord(plan.rows.find(candidate=>candidate.requirementId===pending.requirementId))?.id===pending.recordId)rowDialog(pending.requirementId);else closeDialog(true);announce('Progress corrected. The course is still in My courses; its old credit placements were cleared.');}
      else if(form.id==='confirm-placement'){if(!data.has('confirm'))return;const id=dialogRow,row=plan.rows.find(r=>r.requirementId===id),record=progressRecord(row);if(!record||record.status!=='earned')throw Error('Save the original completed source record first.');state=Sheet.updateLearning(state,record,{confirmation:true,confirmCurrentProgram:{programId:program.id,requirementId:id,...(reqFor(row).options.some(o=>o.id===row.option?.id)?{optionId:row.option.id}:{})}});render();rowDialog(id);announce('School-specific placement confirmed from your evaluation.');}
    }catch(e){let error=form.querySelector('[role="alert"]');if(!error){error=document.createElement('p');error.setAttribute('role','alert');form.append(error);}error.textContent=e.message;}
  });
  document.addEventListener('degreepath:evidence-updated',()=>loadOutcomes(true));
  window.addEventListener('beforeprint',()=>{printView=true;renderGrid();});window.addEventListener('afterprint',()=>{printView=false;renderGrid();});
  function observeSavedChange(event={}) {
    if(!state||!catalog||event.type==='storage'&&event.key!==KEY&&event.key!==null)return;
    try{if(savedRaw()!==storageBaseline){externalNotice('Your plan changed in another window. The latest saved work is safe.');void refreshSavedPlan();}}
    catch(error){externalNotice(error.message);}
  }
  for(const type of ['storage','focus','pageshow'])window.addEventListener(type,observeSavedChange);
  window.addEventListener('DegreeSteps:leads-ready',()=>renderSchoolCheck());
  function reviewEstimateSave(){
    if(!query.has('saveEstimate')||query.size!==1)return;
    const id=query.get('saveEstimate');
    history.replaceState(history.state,'',location.pathname);
    if(!saveOK||state.sheet?.isExample||state.selectedPathwayId!==id||pathway?.id!==id||
       !mapAvailable||targetReviewNeeded||!plan?.validation?.academicCountsValid){
      announce('Check your current degree and course choices before saving. Nothing was sent to your account.');
      return;
    }
    if(window.DegreePlanSave?.open)void window.DegreePlanSave.open({estimateId:id});
    else announce('Your worksheet is open. Choose Save plan to continue.');
  }
  async function boot() {
    void window.DegreeProviderOfferView?.load();
    try {const response=await fetch('data/pathways.json');if(!response.ok)throw Error('Could not load the preloaded degree research.');catalog=await response.json();try{catalog=await DegreeProgramCatalog.load(catalog);}catch{/* Exact free-text targets remain available when directory is unavailable. */}models=DegreeProgramCatalog.loadModels?await DegreeProgramCatalog.loadModels([]):await Promise.all(DegreeProgramCatalog.modelFiles.map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Could not load the preloaded degree research.');return r.json();}));try{const r=await fetch('data/credit-sources.json');if(r.ok){const data=await r.json();sources=data.sources||[];sourceChecked=data.checkedOn||'';}}catch{/* core worksheet still works without optional source catalog */}
      try{const r=await fetch('data/course-catalog.json');if(r.ok)courseCatalog=await r.json();}catch{/* Provider directories remain available when exact course links cannot load. */}
      const raw=savedRaw();let stored;if(raw!==null){try{stored=JSON.parse(raw);}catch{throw Error('Your saved plan could not be read. It has not been replaced.');}if(stored?.version!==3||!stored.profile||typeof stored.profile!=='object'||Array.isArray(stored.profile)||!Array.isArray(stored.learning))throw Error('Your saved plan needs recovery. It has not been replaced.');}storageBaseline=raw;attachPrivateCurricula(stored);state=Journey.initialize(raw,read('degreepath-pathway-v2'),catalog);await ensureRouteModels(catalog.pathways.find(route=>route.id===(state.selectedPathwayId||state.profile?.pathwayId)));await communityEntry();if(savedRaw()!==storageBaseline&&!await refreshSavedPlan())return;
      if(raw!==null&&!task&&!query.has('template')&&!query.has('shared')&&!query.has('starter')&&!query.has('starterSeed')&&!state.learning.length){
        const previous=state,route=catalog.pathways.find(item=>item.id===state.selectedPathwayId),model=models.find(item=>item.id===route?.modelId);
        const seeded=await degreeStepsReviewedBaselineState({state:previous,catalog,model,pathway:route,readIndex:loadBaselineIndex,Planner,Catalog:DegreeProgramCatalog,Sheet,Journey,readAsset:async path=>{const response=await fetch(path.slice(1),{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Starting route unavailable');return response.text();}});
        if(seeded&&state===previous&&savedRaw()===storageBaseline)state=seeded;
        if(savedRaw()!==storageBaseline&&!await refreshSavedPlan())return;
      }
      const hasTarget=Boolean(state.selectedPathwayId||state.profile.pathwayId||state.profile.school&&state.profile.degree);if(!hasTarget&&task!=='credits'){save();location.replace('portal.html');return;}
      pathway=catalog.pathways.find(route=>route.id===(state.selectedPathwayId||state.profile?.pathwayId))||pathway;
      program=models.find(model=>model.id===pathway?.modelId)||program;
      await loadCreditPostSchool();
      render();const changedCourses=query.get('coursesUpdated');if(changedCourses&&/^(?:[1-9]\d?|1\d{2}|200)$/.test(changedCourses)){const count=Number(changedCourses);announce('Preferences applied. '+count+' future course choice'+(count===1?' was':'s were')+' updated. Your completed courses and current enrollments are kept.');}void loadPlanIndex();void loadOptionReview();if(task){const back=returnPage?returnPage[1]:query.get('from')==='compare'&&task==='cost-time'?'Back to comparisons':'Back to my plan';$('close-sheet-dialog').textContent='← '+back;$('close-sheet-dialog').setAttribute('aria-label',back);handleAction(task);}else if(query.get('share')==='1')share();else if(query.has('compare'))compareCourses(query.get('compare'));else if(query.has('course'))rowDialog(query.get('course'));
      reviewEstimateSave();
    }catch(e){$('sheet-loading').hidden=true;$('sheet-error').hidden=false;$('sheet-error').textContent=e.message+' Reload to try again. Your saved records have not been deleted.';console.error(e);}
  }
  boot();
}());
