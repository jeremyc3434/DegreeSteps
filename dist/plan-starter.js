/* Public starting outlines and private copies. A linked fact is never an academic approval. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreePlanStarter=api;}(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const KIND='degree-plan-starter',VERSION=1,MAX_ROWS=180,MAX_BYTES=120000,MAX_CREDITS=500;
 const levels=['associate','bachelor','master','doctorate','specialist'],units=['semester','quarter','competency-unit'],modes=['online','campus','hybrid'];
 const fields=['kind','version','schoolId','schoolName','programName','programId','catalogYear','modality','level','creditSystem','totalCredits','sourceUrl','requirements','policies','choices','details'];
 const requirementFields=['id','code','title','credits','section','upperLevel','requiredAtUniversity','transferRequired','sourceUrl','details'];
 const choiceFields=['requirementId','provider','code','catalogId','title','credits','creditSystem','sourceUrl','upperLevel','creditOrigin','status'];
 const policyNames=['externalMaxCredits','alternativeMaxCredits','institutionMinCredits','upperMinCredits','lowerDivisionTransferMaxCredits','upperDivisionTransferMaxCredits','majorMinInstitutionCredits','majorResidencyMinCredits','majorResidencyBasisCredits','majorResidencyFraction','majorInstitutionFraction','fourYearInstitutionMinCredits','fourYearInstitutionMinimumIncludesReceivingInstitution'];
 const booleanPolicies=new Set(['fourYearInstitutionMinimumIncludesReceivingInstitution']),fractionPolicies=new Set(['majorResidencyFraction','majorInstitutionFraction']);
 const copy=v=>JSON.parse(JSON.stringify(v)),list=v=>Array.isArray(v)?v:[],near=(a,b)=>Math.abs(a-b)<0.001;
 const plain=v=>{if(!v||typeof v!=='object'||Array.isArray(v))return false;const p=Object.getPrototypeOf(v);return p===null||Object.getPrototypeOf(p)===null&&Object.prototype.hasOwnProperty.call(p,'constructor')&&p.constructor.name==='Object';};
 const codeKey=v=>String(v||'').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g,'');
 function isReceivingProvider(provider,snapshot){const value=codeKey(provider);return Boolean(value)&&(value==='UNIVERSITY'||value===codeKey(snapshot?.schoolName)||value===codeKey(snapshot?.schoolId)||value===codeKey(String(snapshot?.schoolId||'').replace(/^school[-_:]/i,'')));}
 function only(v,allowed,label){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k)))throw Error(label+' contains unsupported fields. Share the outline, not private records.');}
 function text(v,label,max,optional=false){if(optional&&(v===undefined||v===null||v===''))return'';if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||/<(?:script|iframe|object|style)\b/i.test(v))throw Error('Check '+label+'.');return v.trim();}
 function identifier(v,label,max=120){const value=text(v,label,max);if(!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value)||['constructor','prototype','__proto__'].includes(value))throw Error('Check '+label+'.');return value;}
 function quantity(v,label,max=MAX_CREDITS,zero=false){if(typeof v!=='number'||!Number.isFinite(v)||v<(zero?0:Number.EPSILON)||v>max)throw Error('Check '+label+'.');return v;}
 function url(v,label,optional=false){
  if(optional&&(v===undefined||v===null||v===''))return'';
  const raw=text(v,label,1800);let parsed;try{parsed=new URL(raw);}catch{throw Error('Use a public https link for '+label+'.');}
  const host=parsed.hostname.toLowerCase();
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||!host.includes('.')||host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal')||host.startsWith('[')||/^\d+(?:\.\d+){3}$/.test(host))throw Error('Use a public https link for '+label+'.');
  const secret=/^(?:access.?token|refresh.?token|id.?token|token|session(?:.?id)?|student.?id|user.?id|email|password|passwd|authorization|auth|api.?key|secret|credential|signature|sig)$/i;
  for(const key of parsed.searchParams.keys())if(secret.test(key)||/^x[-_](?:amz|goog)[-_](?:credential|signature|security[-_]token|signedheaders|algorithm)$/i.test(key)||key.toLowerCase()==='code'&&/\/(?:oauth|auth|callback)(?:\/|$)/i.test(parsed.pathname))throw Error('Remove private access or student details from '+label+'.');
  if(/(?:access_token|id_token|refresh_token|session|password|email)=/i.test(parsed.hash))throw Error('Remove private access or student details from '+label+'.');
  try{if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(decodeURIComponent(parsed.pathname)))throw Error('Remove private contact details from '+label+'.');}catch(error){if(error.message.startsWith('Remove'))throw error;}
  return parsed.href;
 }
 function flag(v,label){if(v===undefined)return false;if(typeof v!=='boolean')throw Error('Use true or false for '+label+'.');return v;}
 function normalize(value,options={}){
  only(value,fields,'The starting plan');
  if(value.kind!==KIND||value.version!==VERSION)throw Error('Choose a supported starting plan.');
  const normalized={kind:KIND,version:VERSION,schoolId:identifier(value.schoolId,'the school ID'),schoolName:text(value.schoolName,'the school name',120),programName:text(value.programName,'the degree name',200),...(value.programId?{programId:text(value.programId,'the program ID',200)}:{}),catalogYear:text(value.catalogYear,'the catalog year',100,true),modality:value.modality,level:value.level,creditSystem:value.creditSystem,totalCredits:quantity(value.totalCredits,'the degree total'),sourceUrl:url(value.sourceUrl,'the degree source'),...(value.details?{details:text(value.details,'the outline details',1500)}:{}),requirements:[],policies:{},choices:[]};
  if(!levels.includes(normalized.level)||!modes.includes(normalized.modality)||!units.includes(normalized.creditSystem))throw Error('Choose the degree level, study format and credit units.');
  if(!Array.isArray(value.requirements)||!value.requirements.length||value.requirements.length>MAX_ROWS)throw Error('Add between 1 and '+MAX_ROWS+' known requirements.');
  const seenIds=new Set(),seenCodes=new Set();let outlined=0;
  normalized.requirements=value.requirements.map((row,index)=>{
   only(row,requirementFields,'Requirement '+(index+1));
   const id=identifier(row.id,'the requirement ID'),code=text(row.code,'the requirement course code',100,true),key=codeKey(code);
   if(seenIds.has(id)||key&&seenCodes.has(key))throw Error('Do not count a requirement or named course twice.');seenIds.add(id);if(key)seenCodes.add(key);
   const credits=quantity(row.credits,'the requirement credits',200);outlined+=credits;
   const requiredAtUniversity=flag(row.requiredAtUniversity,'university-only requirement'),transferRequired=flag(row.transferRequired,'transfer-required requirement');
   if(requiredAtUniversity&&transferRequired)throw Error('A requirement cannot both require transfer credit and require credit at the university.');
   return{id,...(code?{code}:{}),title:text(row.title,'the requirement title',200),credits,section:text(row.section,'the requirement section',100),upperLevel:flag(row.upperLevel,'upper-level requirement'),requiredAtUniversity,...(transferRequired?{transferRequired:true}:{}),...(row.sourceUrl?{sourceUrl:url(row.sourceUrl,'the requirement source')}: {}),...(row.details?{details:text(row.details,'the requirement details',1500)}:{})};
  });
  if(outlined>normalized.totalCredits+0.001)throw Error('The outlined requirements exceed the degree total. Check overlaps and duplicate credits.');
  if(value.policies!==undefined){only(value.policies,policyNames,'The policy facts');for(const[field,fact]of Object.entries(value.policies)){
   only(fact,['value','sourceUrl','status'],'The '+field+' policy');if(!['published','proposed','unknown'].includes(fact.status))throw Error('Record whether each policy is published, proposed or unknown.');
   const unknown=fact.value===null||fact.status==='unknown';let amount=unknown?null:fact.value;
   if(!unknown){if(booleanPolicies.has(field)){if(typeof amount!=='boolean')throw Error('Check '+field+'.');}else amount=quantity(amount,field,fractionPolicies.has(field)?1:normalized.totalCredits,true);}
   const sourceUrl=fact.sourceUrl?url(fact.sourceUrl,'the '+field+' source'):'';
   if(!unknown&&!sourceUrl)throw Error('Add a source link for the '+field+' policy.');
   normalized.policies[field]={value:amount,status:unknown?'unknown':options.publicSubmission===true?'proposed':fact.status,...(sourceUrl?{sourceUrl}:{})};
  }}
  if(value.choices!==undefined&&!Array.isArray(value.choices))throw Error('Course choices must be a list.');
  if(list(value.choices).length>MAX_ROWS*3)throw Error('Use at most '+(MAX_ROWS*3)+' explicit course choices.');
  const usedRequirements=new Map(),usedCourses=new Set(),usedCatalogIds=new Set(),requirements=new Map(normalized.requirements.map(row=>[row.id,row]));
  normalized.choices=list(value.choices).map((choice,index)=>{
   only(choice,choiceFields,'Course choice '+(index+1));
   const requirementId=identifier(choice.requirementId,'the chosen requirement'),requirement=requirements.get(requirementId);
   if(!requirement)throw Error('A course choice must belong to a known requirement.');
   const provider=text(choice.provider,'the course provider',100),code=text(choice.code,'the chosen course code',100,true),catalogId=choice.catalogId?identifier(choice.catalogId,'the catalog course ID'):'',providerKey=provider.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,''),origin=(providerKey==='sophialearning'?'sophia':providerKey)+'|'+(code?codeKey(code):'catalog:'+catalogId);
   if(code&&!codeKey(code))throw Error('Check the provider course code.');
   if(!codeKey(code)&&!catalogId)throw Error('Add the provider course code or choose a course from the catalog.');
   if(usedCourses.has(origin)||catalogId&&usedCatalogIds.has(catalogId))throw Error('Do not count the same source course twice.');usedCourses.add(origin);if(catalogId)usedCatalogIds.add(catalogId);
   if(requirement.requiredAtUniversity&&provider!=='University')throw Error('This requirement must be completed at the university.');
   if(requirement.transferRequired&&isReceivingProvider(provider,normalized))throw Error('This requirement needs transfer credit from another college or provider.');
   if(choice.status!=='proposed')throw Error('A shared course choice is a proposal, not a school-accepted award.');
   const credits=quantity(choice.credits,'the chosen course credits',200);
   const allocated=(usedRequirements.get(requirementId)||0)+credits;if(allocated>requirement.credits+0.001||choice.creditSystem!==normalized.creditSystem)throw Error('The choices must fit within the requirement credits and use the same units.');usedRequirements.set(requirementId,allocated);
   if(!['alternative','institutional','exam'].includes(choice.creditOrigin))throw Error('Choose the course credit type.');
   if(provider==='University'&&choice.creditOrigin!=='institutional')throw Error('University courses use institutional credit.');
   return{requirementId,provider,...(code?{code}:{}),...(catalogId?{catalogId}:{}),title:text(choice.title,'the chosen course title',200),credits,creditSystem:normalized.creditSystem,...(choice.sourceUrl?{sourceUrl:url(choice.sourceUrl,'the course source')}:{}),upperLevel:flag(choice.upperLevel,'the receiving course level'),creditOrigin:choice.creditOrigin,status:'proposed'};
  });
  if(options.publicSubmission===true){
   const publicText=[normalized.schoolName,normalized.programName,normalized.details,...normalized.requirements.flatMap(row=>[row.title,row.details,row.section]),...normalized.choices.flatMap(row=>[row.provider,row.code,row.title])].filter(Boolean).join('\n');
   if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b\d{3}-\d{2}-\d{4}\b|\b(?:student|learner|account)[_\s]*(?:(?:id|number)\b|#)\s*[:=#-]?\s*[A-Z0-9_-]{4,}/i.test(publicText))throw Error('Remove personal contact or student ID details before sharing this outline.');
  }
  if(new TextEncoder().encode(JSON.stringify(normalized)).length>MAX_BYTES)throw Error('This starting plan is too large to share. Use fewer requirement rows or shorter source links.');
  return normalized;
 }
 function summary(value){const s=normalize(value),outlinedCredits=s.requirements.reduce((sum,r)=>sum+r.credits,0),allocated=new Map();for(const choice of s.choices)allocated.set(choice.requirementId,(allocated.get(choice.requirementId)||0)+choice.credits);const open=s.requirements.filter(row=>(allocated.get(row.id)||0)<row.credits-0.001).length;return{schoolId:s.schoolId,schoolName:s.schoolName,programName:s.programName,...(s.programId?{programId:s.programId}:{}),catalogYear:s.catalogYear,modality:s.modality,level:s.level,creditSystem:s.creditSystem,totalCredits:s.totalCredits,requirementCount:s.requirements.length,outlinedCredits,unallocatedCredits:Math.max(0,Math.round((s.totalCredits-outlinedCredits)*1000)/1000),choiceCount:s.choices.length,openChoiceCount:open,selectedCredits:s.choices.reduce((sum,row)=>sum+row.credits,0),unselectedCredits:outlinedCredits-s.choices.reduce((sum,row)=>sum+row.credits,0),completeRequirements:near(outlinedCredits,s.totalCredits),hasPublishedPolicies:Object.values(s.policies).some(fact=>fact.status==='published')};}
 const category=section=>{const text=section.toLowerCase();return/general|gen[ -]?ed|ppe/.test(text)?'general':/elective/.test(text)?'elective':/minor/.test(text)?'minor':/concentration|emphasis|specialization/.test(text)?'concentration':/core|foundation/.test(text)?'core':/university|institutional|residency/.test(text)?'institutional':'major';};
 function createEntry(value,options={}){
  const snapshot=normalize(value),facts=summary(snapshot),id=options.id||'student-audit-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
  if(typeof id!=='string'||!/^student-audit-[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('Choose a valid private starting-plan ID.');
  const sources=[],sourceIds=new Map(),sections=new Map();
  const source=(address,title,kind='community')=>{const key=address+'|'+kind;if(sourceIds.has(key))return sourceIds.get(key);const sid='starter-source-'+(sourceIds.size+1);sourceIds.set(key,sid);sources.push({id:sid,title,url:address,kind,checked:null,evidenceType:'community-linked-reference'});return sid;};
  source(snapshot.sourceUrl,'Degree requirements reference');
  const choices=new Map();for(const choice of snapshot.choices){if(!choices.has(choice.requirementId))choices.set(choice.requirementId,[]);choices.get(choice.requirementId).push(choice);}
  const requirements=snapshot.requirements.map(row=>{
   const sid=source(row.sourceUrl||snapshot.sourceUrl,'Requirement reference'),sectionKey=row.section.normalize('NFKC').toLowerCase();
   if(!sections.has(sectionKey))sections.set(sectionKey,{id:'starter-section-'+(sections.size+1),title:row.section,requirementIds:[],sourceId:sid});sections.get(sectionKey).requirementIds.push(row.id);
   const proposed=[];
   for(const [index,choice]of (choices.get(row.id)||[]).entries()){const choiceSource=choice.sourceUrl?source(choice.sourceUrl,'Proposed course reference'):null;proposed.push({id:'starter-choice-'+row.id+'-'+(index+1),provider:choice.provider,...(choice.code?{code:choice.code}:{}),...(choice.catalogId?{catalogCourseId:choice.catalogId}:{}),title:choice.title,credits:choice.credits,creditSystem:snapshot.creditSystem,creditOrigin:choice.creditOrigin,upper:choice.upperLevel,...(choice.sourceUrl?{url:choice.sourceUrl}:{}),sourceIds:choiceSource?[choiceSource]:[],evidence:'conditional',evidenceType:'community-proposed-choice',conditions:['Proposed course choice. Its application to this degree has not been verified.'],receivingCode:row.code||undefined});}
   return{id:row.id,...(row.code?{code:row.code}:{}),title:row.title,credits:row.credits,category:category(row.section),upper:row.upperLevel,institutionalOnly:row.requiredAtUniversity,...(row.transferRequired?{transferRequired:true}:{}),sourceIds:[sid],studentProvided:true,starterRequirement:true,...(row.details?{starterDetails:row.details}:{}),options:[],starterChoices:proposed};
  });
  const policyReview=[];
  const model={id,school:snapshot.schoolName,title:snapshot.programName,level:snapshot.level,format:snapshot.modality==='campus'?'Residential':snapshot.modality==='online'?'Online':'Hybrid',creditSystem:snapshot.creditSystem,totalCredits:snapshot.totalCredits,catalog:snapshot.catalogYear,catalogYear:snapshot.catalogYear,requirements,sources,curriculumSections:[...sections.values()],starterMode:true,unallocatedRequirementCredits:facts.unallocatedCredits,starterSnapshot:copy(snapshot),coverageLabel:'Community starting plan',completeExecutablePathway:false,policyReview,policyEvidence:{},unresolved:[],auditProvenance:{status:'community-starter',reviewedByStudent:false,independentlyVerified:false,referenceUrl:snapshot.sourceUrl,...(options.templateId?{templateId:identifier(options.templateId,'the public template ID')} :{}),...(options.revision!==undefined?{templateRevision:options.revision}:{})}};
  if(options.revision!==undefined&&(!Number.isSafeInteger(options.revision)||options.revision<1))throw Error('Choose a valid starting-plan revision.');
  for(const[field,fact]of Object.entries(snapshot.policies)){
   if(fact.status==='published'&&fact.value!==null&&fact.sourceUrl){const sid=source(fact.sourceUrl,'Published '+field+' policy reference','university');model[field]=fact.value;model.policyEvidence[field]={value:fact.value,creditSystem:snapshot.creditSystem,sourceIds:[sid]};}
   else policyReview.push({field,status:'unverified',message:fact.value===null?'This policy has not been entered.':'This linked policy is proposed and has not been independently checked.',...(fact.value!==null?{proposedValue:fact.value}:{}),...(fact.sourceUrl?{sourceUrl:fact.sourceUrl}:{})});
  }
  for(const field of ['externalMaxCredits','alternativeMaxCredits','institutionMinCredits','upperMinCredits'])if(!Object.hasOwn(snapshot.policies,field))policyReview.push({field,status:'unverified',message:'This policy has not been entered.'});
  const route={id,modelId:id,school:snapshot.schoolName,title:snapshot.programName,level:snapshot.level,creditSystem:snapshot.creditSystem,catalog:snapshot.catalogYear,modalities:[snapshot.modality],url:snapshot.sourceUrl,routeType:'student-audit',sourceStatus:'student-provided',courseMapStatus:'community-starter',starterMode:true,field:'any',fields:[],goals:['any-degree','career-growth','change-career'],sources:[{title:'Degree requirements reference',url:snapshot.sourceUrl}],summary:'An editable starting plan with course choices left open.'};
  validateModel(model);return{route,model,createdAt:new Date().toISOString()};
 }
 function modelSnapshot(model){
  if(!plain(model?.starterSnapshot))throw Error('The starting-plan reference could not be read.');
  const old=normalize(model.starterSnapshot),sourceById=new Map(list(model.sources).map(item=>[item.id,item]));
  const sectionById=new Map();for(const section of list(model.curriculumSections))for(const id of list(section.requirementIds))sectionById.set(id,section.title);
  const reference=ids=>list(ids).map(id=>sourceById.get(id)?.url).find(Boolean);
  const requirements=list(model.requirements).map(row=>({id:row.id,...(row.code?{code:row.code}:{}),title:row.title,credits:row.credits,section:sectionById.get(row.id)||old.requirements.find(item=>item.id===row.id)?.section||'Requirements',upperLevel:row.upper===true,requiredAtUniversity:row.institutionalOnly===true,...(row.transferRequired!==undefined?{transferRequired:row.transferRequired}:{}),sourceUrl:reference(row.sourceIds)||old.sourceUrl,...(row.starterDetails?{details:row.starterDetails}:{})}));
  const choices=[];
  for(const row of list(model.requirements)){
   for(const choice of list(row.starterChoices))choices.push({requirementId:row.id,provider:choice.provider,...(choice.code?{code:choice.code}:{}),...(choice.catalogCourseId?{catalogId:choice.catalogCourseId}:{}),title:choice.title,credits:choice.credits,creditSystem:choice.creditSystem||model.creditSystem,...((choice.url||reference(choice.sourceIds))?{sourceUrl:choice.url||reference(choice.sourceIds)}:{}),upperLevel:choice.upper===true,creditOrigin:choice.creditOrigin,status:'proposed'});
  }
  return normalize({...old,schoolName:model.school,programName:model.title,level:model.level,creditSystem:model.creditSystem,catalogYear:model.catalog||'',modality:model.format==='Online'?'online':model.format==='Hybrid'?'hybrid':'campus',totalCredits:model.totalCredits,sourceUrl:model.auditProvenance?.referenceUrl||old.sourceUrl,requirements,choices});
 }
 function validateModel(model){
  if(!plain(model)||model.starterMode!==true||typeof model.id!=='string'||!/^student-audit-[A-Za-z0-9_-]{1,100}$/.test(model.id)||model.completeExecutablePathway!==false||model.auditProvenance?.status!=='community-starter'||model.auditProvenance.independentlyVerified!==false||model.auditProvenance.reviewedByStudent!==false||model.communityTemplate!==undefined||!['Online','Residential','Hybrid'].includes(model.format)||model.catalogYear!==model.catalog)throw Error('This starting plan cannot claim academic verification.');
  const sourceIds=new Set();for(const source of list(model.sources)){if(typeof source.id!=='string'||sourceIds.has(source.id))throw Error('This starting plan has duplicate source references.');url(source.url,'the source reference');sourceIds.add(source.id);}
  for(const row of list(model.requirements)){
   if(row.transferRequired!==undefined&&typeof row.transferRequired!=='boolean')throw Error('Use true or false for a transfer-required requirement.');
   if(!Array.isArray(row.options)||row.options.length||!Array.isArray(row.starterChoices)||!list(row.sourceIds).length||row.sourceIds.some(id=>!sourceIds.has(id)))throw Error('This requirement needs a valid reference.');
   for(const option of row.starterChoices)if(option.evidence!=='conditional'||option.evidenceType!=='community-proposed-choice'||option.confirmed===true||option.status==='confirmed'||!Array.isArray(option.sourceIds)||option.sourceIds.some(id=>!sourceIds.has(id)))throw Error('A starting-plan course remains a proposal until its school evaluation is recorded separately.');
  }
  const snapshot=modelSnapshot(model),facts=summary(snapshot);
  if(!near(facts.unallocatedCredits,model.unallocatedRequirementCredits))throw Error('The unallocated degree credits no longer match the requirements.');
  for(const field of policyNames){const fact=snapshot.policies[field],value=model[field];if(fact?.status==='published'&&fact.value!==null){if(value!==fact.value||model.policyEvidence?.[field]?.value!==value||!list(model.policyEvidence?.[field]?.sourceIds).length||model.policyEvidence[field].sourceIds.some(id=>!sourceIds.has(id)))throw Error('The starting-plan policy differs from its linked reference.');}else if(value!==undefined)throw Error('An unknown or proposed policy cannot claim a confirmed numeric limit.');}
  return copy(model);
 }
 function exportSnapshot(value){const model=value?.model||value;if(model?.starterMode===true){validateModel(model);return modelSnapshot(model);}return normalize(value);}
 function validateEntry(entry){
  const model=validateModel(entry?.model),route=entry?.route,modality=model.format==='Online'?'online':model.format==='Hybrid'?'hybrid':'campus';
  if(!plain(route)||route.id!==model.id||route.modelId!==model.id||route.sourceStatus!=='student-provided'||route.starterMode!==true||route.courseMapStatus!=='community-starter'||route.school!==model.school||route.title!==model.title||route.level!==model.level||route.creditSystem!==model.creditSystem||route.catalog!==model.catalog||!Array.isArray(route.modalities)||route.modalities.length!==1||route.modalities[0]!==modality||url(route.url,'the degree reference')!==url(model.auditProvenance.referenceUrl,'the degree reference'))throw Error('The starting outline does not match its private degree.');
  return copy(entry);
 }
 function updateEntry(state,entry){
  if(!plain(state)||state.version!==3||!plain(state.profile)||!Array.isArray(state.learning)||!Array.isArray(state.customCurricula))throw Error('Your private plan could not be read. It has not been changed.');
  entry=validateEntry(entry);const model=entry.model;
  const matches=state.customCurricula.filter(value=>value.route?.id===model.id);
  if(matches.length!==1||matches[0].model?.starterMode!==true)throw Error('Open a private starting-plan copy before editing it.');
  const previous=validateModel(matches[0].model);
  for(const field of ['school','title','level','format','catalog','creditSystem','totalCredits'])if(previous[field]!==model[field])throw Error('Create a new plan when changing the degree, catalog or published degree total. Your current plan is intact.');
  if(state.customCurricula.length>5)throw Error('Keep up to five private imported plans. Export a backup before adding another.');
  const next=copy(state),replacement={...copy(entry),createdAt:matches[0].createdAt||entry.createdAt,updatedAt:new Date().toISOString()};
  next.customCurricula=next.customCurricula.map(value=>value.route?.id===model.id?replacement:value);
  const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
  if(size(next.customCurricula)>220000||size(next)>480000)throw Error('This private plan is too large to save. Your previous plan has not been changed.');
  return next;
 }
 return Object.freeze({kind:KIND,version:VERSION,normalize,validate:normalize,isReceivingProvider,summary,createEntry,validateModel,validateEntry,exportSnapshot,updateEntry,limits:Object.freeze({maxRows:MAX_ROWS,maxBytes:MAX_BYTES,maxCredits:MAX_CREDITS})});
}));
