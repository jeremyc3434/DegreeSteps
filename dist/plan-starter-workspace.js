/* Community starting points use the existing private worksheet and account save flow. */
(function(root,factory){
  const common=typeof module==='object'&&module.exports;
  const api=factory(common?require('./plan-starter.js'):root.DegreePlanStarter,common?require('./audit-curriculum.js'):root.AuditCurriculum,common?require('./sheet-state.js'):root.DegreeSheet,common?require('./transfer-capacity.js'):root.DegreeTransferCapacity);
  if(common)module.exports=api;else root.DegreeStarterWorkspace=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(Starter,Audit,Sheet,Capacity){
  'use strict';
  const list=value=>Array.isArray(value)?value:[],copy=value=>JSON.parse(JSON.stringify(value)),object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{},esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,''),idOK=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(value),number=value=>Number.isFinite(value)?value:null;
  // Short unit for the transfer-room numbers: "69 CUs", "9.5 credits", "12 quarter credits" (the plan's own unit, never a bare number).
  const shortUnit=(program,count)=>program?.creditSystem==='competency-unit'?(count===1?'CU':'CUs'):Sheet.creditUnit(program?.creditSystem,count),amount=(program,value)=>number(value)===null?'Not set':display(value)+' '+shortUnit(program,number(value));
  const unit=(program,count)=>Sheet.creditUnit(program.creditSystem,count),display=value=>number(value)===null?'Not set':String(Math.round(value*100)/100);
  const choicesFor=(snapshot,id)=>list(snapshot.choices).filter(choice=>choice.requirementId===id);
  // A bounded key is always checked against the full saved identity before use.
  const choiceIdentity=choice=>JSON.stringify([choice.requirementId,choice.provider,choice.code||null,choice.catalogId||null,choice.credits,choice.creditSystem]);
  const courseKey=choice=>{let hash=2166136261;for(const c of choiceIdentity(choice)){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619);}return 'starter-course-'+(hash>>>0).toString(16);};
  const choiceOf=(snapshot,id,key)=>choicesFor(snapshot,id).find(choice=>!key||courseKey(choice)===key);
  const recordMatches=(record,choice)=>key(record.provider)===key(choice.provider)&&(choice.code?key(record.code)===key(choice.code):!record.code&&key(record.title)===key(choice.title)&&(!record.catalogCourseId||record.catalogCourseId===choice.catalogId));
  const sourceIdentity=record=>JSON.stringify([record.provider,record.code||null,record.title,record.credits??null,record.creditSystem??null]);
  const progressFor=(state,entry,choice)=>{const saved=state.scenarios?.[entry.model.id]?.starterCourseProgress?.[courseKey(choice)],record=list(state.learning).find(record=>record.id===saved?.recordId);return saved?.identity===choiceIdentity(choice)&&record&&saved.sourceIdentity===sourceIdentity(record)?saved:null;};
  const entryFor=state=>list(state?.customCurricula).find(entry=>entry.route?.id===(state.selectedPathwayId||state.profile?.pathwayId)&&entry.model?.starterMode===true)||null;
  function recordFor(state,entry,id,choiceKey){
    const choice=choiceOf(Starter.exportSnapshot(entry),id,choiceKey);
    if(!choice)return null;
    const saved=progressFor(state,entry,choice),record=list(state.learning).find(record=>record.id===saved?.recordId);
    if(record&&recordMatches(record,choice))return record;
    const matches=list(state.learning).filter(record=>recordMatches(record,choice));
    return matches.length===1?matches[0]:null;
  }
  function rowsFor(state,entry){
    const snapshot=Starter.exportSnapshot(entry);
    return entry.model.requirements.flatMap(requirement=>{
      const choices=choicesFor(snapshot,requirement.id),allocated=choices.reduce((sum,choice)=>sum+choice.credits,0);
      const rows=choices.map(choice=>{const record=recordFor(state,entry,requirement.id,courseKey(choice)),progress=progressFor(state,entry,choice),finished=record?.status==='earned',status=finished?(progress?.accepted===true?'confirmed':'reported'):'planned';return{requirementId:requirement.id,title:requirement.title,credits:choice.credits,status,option:{id:courseKey(choice),provider:choice.provider,code:choice.code,...(choice.catalogId?{catalogCourseId:choice.catalogId}:{}),title:choice.title,credits:choice.credits,creditSystem:choice.creditSystem,creditOrigin:choice.creditOrigin,upper:choice.upperLevel===true,evidence:'conditional',...(finished?{sourceCredits:record.credits,sourceCreditSystem:record.creditSystem}:{})},learningStatus:finished?'finished':record?.status==='in-progress'?'in-progress':'not-started'};});
      if(requirement.credits-allocated>0.001)rows.push({requirementId:requirement.id,title:requirement.title,credits:requirement.credits-allocated,status:'planned',option:null,learningStatus:'not-started'});return rows;
    });
  }
  function capacityFor(state,entry){return Capacity.evaluate({program:entry.model,plan:{rows:rowsFor(state,entry)},input:{policyScenario:object(state.scenarios?.[entry.model.id]?.policyScenario)}});}
  function replaceSnapshot(state,entry,snapshot){
    const next=Starter.createEntry(snapshot,{id:entry.model.id,templateId:entry.model.auditProvenance?.templateId,revision:entry.model.auditProvenance?.templateRevision||1});
    const updated=Starter.updateEntry(state,next);Audit.validatePrivateWork(updated);return updated;
  }
  function chooseCourse(state,entry,id,choice,choiceKey){
    const snapshot=Starter.exportSnapshot(entry),requirement=snapshot.requirements.find(row=>row.id===id);if(!requirement)throw Error('This requirement is no longer in your plan.');
    const old=choiceKey?choiceOf(snapshot,id,choiceKey):null,record=old?recordFor(state,entry,id,choiceKey):null;
    if(old&&record?.status==='earned')throw Error('Change the recorded course progress to Planned before replacing this choice. Your original course remains in My courses.');
    if(choice&&snapshot.choices.some(value=>courseKey(value)!==choiceKey&&key(value.provider)===key(choice.provider)&&(choice.code&&key(value.code)===key(choice.code)||choice.catalogId&&value.catalogId===choice.catalogId||key(value.title)===key(choice.title))))throw Error('This source course is already in your plan. One course cannot be counted twice.');
    snapshot.choices=snapshot.choices.filter(row=>!(row.requirementId===id&&courseKey(row)===choiceKey));if(choice)snapshot.choices.push({...choice,requirementId:id,status:'proposed'});
    return replaceSnapshot(state,entry,snapshot);
  }
  function changeProgress(state,entry,id,{status,accepted=false,originalCredits,originalCreditSystem,confirmation=false,choiceKey}={}){
    if(!['not-started','in-progress','finished'].includes(status))throw Error('Choose Planned, Taking now or Finished.');
    const snapshot=Starter.exportSnapshot(entry),choice=choiceOf(snapshot,id,choiceKey);if(!choice)throw Error('Add a course before recording its progress.');
    if(accepted&&status!=='finished')throw Error('School acceptance applies to a completed course. Choose Finished, or clear the school-accepted confirmation.');
    const previous=recordFor(state,entry,id,courseKey(choice)),nextStatus=status==='finished'?'earned':status==='in-progress'?'in-progress':'planned';
    let next=state;
    if(previous?.status==='earned'&&nextStatus!=='earned')next=Sheet.correctProgress(next,previous.id,nextStatus,{confirmation});
    const raw=originalCredits===undefined?previous?.credits:originalCredits,credits=raw==null||raw===''?null:Number(raw),sourceUnits=originalCreditSystem===undefined?previous?.creditSystem??null:originalCreditSystem||null;
    if(credits!==null&&(!Number.isFinite(credits)||credits<=0||credits>200))throw Error('Enter the original course credits, or leave them unknown.');
    if(sourceUnits!==null&&!['semester','quarter','competency-unit'].includes(sourceUnits))throw Error('Choose the original course’s credit units.');
    if(accepted&&(!(credits>0)||sourceUnits===null))throw Error('Enter the original source credits and units before recording a school-accepted award.');
    if(accepted&&sourceUnits===entry.model.creditSystem&&credits<choice.credits)throw Error('The accepted credits cannot exceed the original course credits in the same units.');
    if(!previous&&list(next.learning).filter(record=>recordMatches(record,choice)).length>1)throw Error('This course has multiple saved records. Review them in My courses before updating progress.');
    const recordId=previous?.id||'starter-record-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36));
    next=Sheet.updateLearning(next,{...(previous||{}),id:recordId,provider:choice.provider,code:choice.code||'',...(choice.catalogId?{catalogCourseId:choice.catalogId}:{}),title:choice.title,credits,creditSystem:sourceUnits,status:nextStatus,completedOn:status==='finished'?(previous?.completedOn||new Date().toISOString().slice(0,10)):'',...(choice.provider==='University'?{institution:entry.model.school,sourceProgramId:entry.model.id}:{})});
    const updated=list(next.learning).find(record=>record.id===recordId);
    // Group requirements can contain several courses. A private, identity-bound
    // allocation avoids marking the whole group accepted for one small course.
    const scenario=object(next.scenarios?.[entry.model.id]),progress={...object(scenario.starterCourseProgress),[courseKey(choice)]:{identity:choiceIdentity(choice),sourceIdentity:sourceIdentity(updated),recordId:updated.id,status,accepted:status==='finished'&&accepted===true,credits:choice.credits,updatedAt:new Date().toISOString()}};
    return {...next,scenarios:{...object(next.scenarios),[entry.model.id]:{...scenario,starterCourseProgress:progress}}};
  }
  function updateRequirement(state,entry,id,values){
    const snapshot=Starter.exportSnapshot(entry),existing=id?snapshot.requirements.find(row=>row.id===id):null;
    if(id&&!existing)throw Error('This requirement is no longer in your plan.');
    if(existing&&(choicesFor(snapshot,id).some(choice=>recordFor(state,entry,id,courseKey(choice))?.status==='earned')||list(state.learning).some(record=>list(record.evaluations).some(value=>value.programId===entry.model.id&&value.requirementId===id))))throw Error('Clear recorded course progress before changing this requirement. Your course record will stay in My courses.');
    const row={id:existing?.id||'requirement-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)),code:String(values.code||'').trim(),title:String(values.title||'').trim(),credits:Number(values.credits),section:String(values.section||'Other requirements').trim(),sourceUrl:String(values.sourceUrl||snapshot.sourceUrl),details:String(values.details??existing?.details??'').trim(),upperLevel:values.upperLevel===true,requiredAtUniversity:values.requiredAtUniversity===true,...((values.transferRequired===undefined?existing?.transferRequired===true:values.transferRequired===true)?{transferRequired:true}:{})};
    if(existing)snapshot.requirements=snapshot.requirements.map(value=>value.id===id?row:value);else snapshot.requirements.push(row);
    if(existing&&row.credits!==existing.credits)snapshot.choices=snapshot.choices.filter(choice=>choice.requirementId!==id);
    return replaceSnapshot(state,entry,snapshot);
  }
  function removeRequirement(state,entry,id){
    const snapshot=Starter.exportSnapshot(entry);if(snapshot.requirements.length===1)throw Error('Keep at least one requirement in a starting plan.');
    if(choicesFor(snapshot,id).some(choice=>recordFor(state,entry,id,courseKey(choice))?.status==='earned')||list(state.learning).some(record=>list(record.evaluations).some(value=>value.programId===entry.model.id&&value.requirementId===id)))throw Error('Clear recorded course progress before removing this requirement. Your source course stays in My courses.');
    snapshot.requirements=snapshot.requirements.filter(row=>row.id!==id);snapshot.choices=snapshot.choices.filter(row=>row.requirementId!==id);return replaceSnapshot(state,entry,snapshot);
  }
  function policyScenario(state,entry,values){
    const scenario={};for(const field of ['externalMaxCredits','institutionMinCredits','alternativeMaxCredits','upperMinCredits'])if(values[field]!==''&&values[field]!==undefined){const value=Number(values[field]);if(!Number.isFinite(value)||value<0||value>entry.model.totalCredits)throw Error('Use a credit limit between zero and the degree total.');scenario[field]=value;}
    if(values.sourceUrl){try{const u=new URL(values.sourceUrl);if(u.protocol!=='https:'||u.username||u.password)throw Error();scenario.sourceUrl=u.href;}catch{throw Error('Use an https source link.');}}
    return {...state,scenarios:{...object(state.scenarios),[entry.model.id]:{...object(state.scenarios?.[entry.model.id]),policyScenario:scenario}}};
  }
  function publicationParent(origin){
    if(origin?.kind!=='community-starter')return null;
    const id=origin.seed&&origin.seedBaseId!==undefined?origin.seedBaseId:origin.id;
    if(!idOK(id)||!Number.isSafeInteger(origin.revision)||origin.revision<1)throw Error('The original starting-plan version is invalid.');
    return {id,revision:origin.revision};
  }
  function prepareItem(state,item,{seed=false,catalog}={}){
    if(!item||!idOK(item.id)||!Number.isSafeInteger(item.revision)||item.revision<1)throw Error('This starting plan has no usable version.');
    const variant=seed&&item.seedBaseId!==undefined;
    if(variant&&(!idOK(item.seedBaseId)||!idOK(item.seedVariantId)||item.id!==item.seedBaseId+'--'+item.seedVariantId||typeof item.seedVariantLabel!=='string'||!item.seedVariantLabel.trim()||item.seedVariantLabel.length>160))throw Error('This starting-plan variant has no usable source identity.');
    const snapshot=Starter.normalize(item.snapshot),originId=(seed?'seed-':'')+item.id;
    const existing=list(state.customCurricula).find(entry=>{const own=state.scenarios?.[entry.model?.id]?.starterPublicOrigin;return entry.model?.starterMode===true&&(entry.model.auditProvenance?.templateId===originId&&entry.model.auditProvenance?.templateRevision===item.revision||own?.id===item.id&&own?.revision===item.revision&&own.seed===seed);});
    const entry=existing||Starter.createEntry(snapshot,{templateId:originId,revision:item.revision});
    let next=existing?Sheet.selectPathway(state,existing.route):Audit.commit(state,entry,{catalog});
    next.templateOrigin={kind:'community-starter',id:item.id,revision:item.revision,seed,...(variant?{seedBaseId:item.seedBaseId,seedVariantId:item.seedVariantId,seedVariantLabel:item.seedVariantLabel}:{}),author:item.author?.alias||'',isYou:item.author?.isYou===true,title:snapshot.programName,pathwayId:entry.route.id};
    next.scenarios={...object(next.scenarios),[entry.model.id]:{...object(next.scenarios?.[entry.model.id]),starterPublicOrigin:copy(next.templateOrigin)}};
    return {state:next,entry,reused:Boolean(existing)};
  }
  function privateAuditEntry(state,id){
    const entries=list(state?.customCurricula).filter(entry=>entry.route?.id===id);if(entries.length!==1)return null;
    const entry=entries[0];if(entry.model?.starterMode||!['student-provided','ai-research'].includes(entry.model?.auditProvenance?.status))return null;
    try{return Audit.validateEntry(entry);}catch{return null;}
  }
  function copyPrivateAudit(state,original,{catalog,modality}={}){
    const source=privateAuditEntry(state,original?.route?.id||original);if(!source)throw Error('Choose a saved private degree outline before making a starting-point copy.');
    const model=source.model,mode=modality||(source.route.modalities.length===1?source.route.modalities[0]:null);
    if(!['online','campus','hybrid'].includes(mode))throw Error('Choose how this degree is offered.');
    const sourceUrl=model.auditProvenance.referenceUrl||source.route.url,policies={};
    for(const field of ['externalMaxCredits','institutionMinCredits','alternativeMaxCredits','upperMinCredits'])if(Number.isFinite(model[field]))policies[field]={value:model[field],status:'proposed',sourceUrl};
    const snapshot=Starter.normalize({kind:'degree-plan-starter',version:1,schoolId:'school-'+key(model.school).slice(0,100),schoolName:model.school,programName:model.title,catalogYear:model.catalog||source.route.catalog||'Not specified',modality:mode,level:source.route.level,creditSystem:model.creditSystem,totalCredits:model.totalCredits,sourceUrl,requirements:model.requirements.map(row=>({id:row.id,code:row.code,title:row.title,credits:row.credits,section:list(model.curriculumSections).find(section=>list(section.requirementIds).includes(row.id))?.title||row.categoryLabel||'Degree requirements',sourceUrl:list(model.sources).find(value=>list(row.sourceIds).includes(value.id))?.url||sourceUrl,upperLevel:row.upper===true,requiredAtUniversity:row.institutionalOnly===true})),policies,choices:[]});
    const entry=Starter.createEntry(snapshot),next=Audit.commit(state,entry,{catalog});
    next.templateOrigin={kind:'private-starter',title:snapshot.programName,pathwayId:entry.route.id};Audit.validatePrivateWork(next);return next;
  }
  function openPrivateAuditCopy(context){
    const original=privateAuditEntry(context.state,context.entry?.route?.id);if(!original)throw Error('This is not a saved private degree outline.');active={...context,entry:original};bind();
    const current=original.route.modalities.length===1?original.route.modalities[0]:'';
    dialogForm('copy-private-audit','','<p>Create a separate, editable starting point from your degree requirements. Your original plan, course choices and progress stay saved.</p><p>The new copy starts with no courses selected, so you can research transfer options and share the outline.</p><label><span>How is this degree offered?</span><select name="modality" required><option value="">Choose a format</option>'+[['online','Online'],['campus','On campus'],['hybrid','Hybrid']].map(([value,label])=>'<option value="'+value+'"'+(value===current?' selected':'')+'>'+label+'</option>').join('')+'</select></label>','Make a starting-point copy','Create separate copy');
  }
  const publicationRequests=new WeakMap();
  function publicationRequest(form,body){
    const payload=JSON.stringify(body),previous=publicationRequests.get(form),requestId=previous?.payload===payload?previous.requestId:'publish-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
    publicationRequests.set(form,{payload,requestId});return {...body,requestId};
  }
  async function request(url,options={}){
    const response=await fetch(url,{credentials:'same-origin',...options,headers:{...(options.body?{'Content-Type':'application/json','X-Community-Request':'1'}:{}),...options.headers}});
    let value;try{value=await response.json();}catch{throw Error('This service is temporarily unavailable. Try again shortly.');}
    if(!response.ok)throw Object.assign(Error(value.error||value.message||(response.status===401?'Sign in to publish your starting plan.':'The starting plan could not be opened.')),{status:response.status});return value;
  }
  async function load(params){
    const seed=params.has('starterSeed'),hasVariant=params.has('starterVariant'),variantId=params.get('starterVariant'),id=params.get(seed?'starterSeed':'starter');if(!idOK(id))throw Error('This starting plan link is invalid.');
    if(hasVariant&&(!seed||params.has('starter')||params.getAll('starterVariant').length!==1||!idOK(variantId)))throw Error('Choose a known DegreeSteps starting-plan variant.');
    const raw=params.get('revision'),revision=raw===null?null:Number(raw);if(raw!==null&&(!Number.isSafeInteger(revision)||revision<1))throw Error('Choose an existing starting-plan version.');
    if(seed){
      const response=await fetch('data/plan-starters.json',{credentials:'same-origin'});if(!response.ok)throw Error('Starting plans are temporarily unavailable.');
      const data=await response.json(),items=list(Array.isArray(data)?data:data.items||data.starters||data.templates),item=items.find(item=>item.id===id&&(revision===null||item.revision===revision));if(!item)throw Error('This starting-plan version was not found.');
      if(!hasVariant)return {item,seed:true};
      if(!Array.isArray(item.variants)||item.variants.length>4)throw Error('This starting-plan variant was not found.');
      const base=Starter.normalize(item.snapshot),seen=new Set(),identity=['schoolId','schoolName','programName','programId','catalogYear','modality','level','creditSystem'];
      const variants=item.variants.map(variant=>{
        if(!variant||typeof variant!=='object'||Array.isArray(variant)||Object.keys(variant).some(key=>!['id','label','snapshot'].includes(key))||!idOK(variant.id)||!idOK('seed-'+id+'--'+variant.id)||seen.has(variant.id)||typeof variant.label!=='string'||!variant.label.trim()||variant.label.length>160||/[\u0000-\u001f]/.test(variant.label))throw Error('This starting-plan variant is invalid.');
        seen.add(variant.id);const snapshot=Starter.normalize(variant.snapshot);if(identity.some(field=>(snapshot[field]??'')!==(base[field]??'')))throw Error('This starting-plan variant belongs to a different degree.');
        return {...variant,snapshot};
      });
      const variant=variants.find(value=>value.id===variantId),privateId=id+'--'+variantId;
      const collisions=items.filter(value=>value?.id===privateId||value!==item&&idOK(value?.id)&&list(value.variants).some(other=>idOK(other?.id)&&value.id+'--'+other.id===privateId));
      if(!variant||collisions.length)throw Error('This starting-plan variant was not found.');
      return {item:{...item,...Starter.summary(variant.snapshot),id:privateId,snapshot:variant.snapshot,seedBaseId:id,seedVariantId:variant.id,seedVariantLabel:variant.label.trim()},seed:true};
    }
    const value=await request('/api/plan-starters/'+encodeURIComponent(id)+(revision?'?revision='+revision:''));return{item:value.item,seed:false};
  }
  function capacityHTML({program,plan,input,state,editable=true,compact=false}={}){
    if(!Capacity?.evaluate||!program||!plan)return '';
    const scenario=object(state?.scenarios?.[program.id]?.policyScenario),result=Capacity.evaluate({program,plan,input:{...input,...(Object.keys(scenario).length?{policyScenario:scenario}:{})}}),basis=result.policyBasis==='student-provided';
    if(result.programTransferPermission==='not-established'){
      const school=program.school==='Western Governors University'?'WGU':program.school||'the university',planned=result.university?.planned,reported=result.university?.reported,accepted=result.university?.accepted;
      return '<section class="starter-capacity" aria-label="University coursework"><div class="starter-capacity-heading"><h2>Coursework at '+esc(school)+'</h2></div><p><strong>'+amount(program,planned)+'</strong> planned at '+esc(school)+'.</p>'+(number(reported)>0?'<p>'+amount(program,reported)+' finished on your records.</p>':'')+(number(accepted)>0?'<p>'+amount(program,accepted)+' recorded as accepted.</p>':'')+'<p>No outside course matches are verified for this plan.</p>'+(basis?'<p>Your planning limits are personal estimates.</p>':'')+'</section>';
    }
    const over=number(result.overCapacityCredits)>0,remaining=number(result.remainingCapacity);
    const plain={externalMaxCredits:'Overall transfer limit not entered.',institutionMinCredits:'Minimum credits at the school not entered.',alternativeMaxCredits:'Combined alternative-credit limit not entered.',upperMinCredits:'Upper-level credit requirement not entered.',majorMinInstitutionCredits:'Major-credit minimum at the school not entered.'};
    const limits=(editable?'<button type="button" class="button ghost small" data-starter-action="limits">'+(basis?'Edit my limits':'Check credit limits')+'</button>':'');
    const restrictions='<div class="starter-capacity-details"><dl><div><dt>Overall transfer limit</dt><dd>'+amount(program,result.transferLimit)+'</dd></div><div><dt>Alternative-credit room</dt><dd>'+amount(program,result.alternative?.remaining)+'</dd></div></dl>'+list(result.unknowns).map(value=>'<p>'+esc(plain[value.field]||value.message||'A credit rule needs to be entered.')+'</p>').join('')+list(result.warnings).map(value=>'<p>'+esc(value.message||value.code)+'</p>').join('')+'</div>';
    if(compact){
      const room=over?amount(program,result.overCapacityCredits):remaining===null?'Unknown':amount(program,remaining);
      const note=basis?'Using your own limits.':remaining===null?'Enter the school’s limits to see how much room you have.':over?'Review your outside courses before you enroll.':'Each course still needs to fit a requirement.';
      return '<section class="starter-capacity plan-room" aria-label="Remaining transfer capacity">'+
        '<dl><div class="starter-capacity-room'+(over?' is-over':'')+'"><dt>'+(over?'Over the transfer limit':'Room under the transfer limit')+'</dt><dd>'+room+'</dd></div></dl>'+
        '<p>'+note+(number(result.reportedCredits)>0?' '+amount(program,result.reportedCredits)+' awaiting school acceptance.':'')+'</p>'+
        '<details><summary>Transfer limits and course breakdown</summary>'+
        '<div class="starter-capacity-details"><dl><div><dt>Confirmed by the school</dt><dd>'+amount(program,result.acceptedCredits)+'</dd></div>'+
        '<div><dt>Planned outside</dt><dd>'+amount(program,result.plannedCredits)+'</dd></div></dl></div>'+
        (number(result.university?.remainingMinimum)!==null?'<p>At least <strong>'+amount(program,result.university.remainingMinimum)+'</strong> still required at '+esc(program.school)+'.</p>':'')+
        restrictions+limits+'</details></section>';
    }
    return '<section class="starter-capacity" aria-label="Remaining transfer capacity"><div class="starter-capacity-heading"><h2>Room for more transfer credits</h2>'+limits+'</div><dl><div><dt>Confirmed by the school</dt><dd>'+amount(program,result.acceptedCredits)+'</dd></div><div><dt>Planned outside</dt><dd>'+amount(program,result.plannedCredits)+'</dd></div><div class="starter-capacity-room'+(over?' is-over':'')+'"><dt>'+(over?'Over your limit':'Room under limit')+'</dt><dd>'+(over?amount(program,result.overCapacityCredits):remaining===null?'Not set':amount(program,remaining))+'</dd></div></dl><p>'+(basis?'Using your planning limits. ':remaining===null?'Add the school’s transfer limit and minimum credits at the school to calculate available room. ':'Room under the credit limits; a course still needs to fit a degree requirement. ')+(number(result.reportedCredits)>0?display(result.reportedCredits)+' completed credits await school acceptance. ':'')+'</p>'+(number(result.university?.remainingMinimum)!==null?'<p class="starter-capacity-school">At least <strong>'+display(result.university.remainingMinimum)+' '+esc(unit(program,result.university.remainingMinimum))+'</strong> still required at '+esc(program.school)+'.</p>':'')+'<details><summary>Credit limits and restrictions</summary>'+restrictions+'</details></section>';
  }
  let active=null,bound=false;
  const node=id=>document.getElementById(id),field=(name,label,value,type='text',attrs='')=>'<label><span>'+esc(label)+'</span><input name="'+name+'" type="'+type+'" value="'+esc(value??'')+'" '+attrs+'></label>',checkbox=(name,label,checked)=>'<label class="starter-check"><input name="'+name+'" type="checkbox"'+(checked?' checked':'')+'><span>'+esc(label)+'</span></label>';
  function heading(meta){return '<div class="starter-modal-heading"><h2>'+esc(meta)+'</h2></div>';}
  function open(html,label){active.openDialog(html,label);}
  function dialogForm(kind,id,body,label,button='Save changes',choiceKey=''){open(heading(label)+'<form data-starter-form="'+kind+'" data-requirement="'+esc(id||'')+'" data-choice="'+esc(choiceKey)+'" class="starter-form">'+body+'<div class="starter-form-actions"><button class="button primary" type="submit">'+esc(button)+'</button><button class="button secondary" type="button" data-starter-action="close">Cancel</button></div><p role="alert"></p></form>',label);}
  function courseDialog(id,choiceKey){
    const snapshot=Starter.exportSnapshot(active.entry),row=snapshot.requirements.find(row=>row.id===id),choice=choiceKey?choiceOf(snapshot,id,choiceKey):null;if(!row)throw Error('Choose an existing requirement.');
    const remaining=row.credits-choicesFor(snapshot,id).reduce((sum,value)=>sum+value.credits,0)+(choice?.credits||0),defaultCredits=Math.min(active.entry.model.creditSystem==='quarter'?4.5:active.entry.model.creditSystem==='competency-unit'?1:3,remaining);
    const body='<p class="starter-form-context">'+esc(row.title)+' · '+display(remaining)+' '+esc(unit(active.entry.model,remaining))+' available for this choice</p>'+(row.transferRequired?'<p class="starter-form-help"><strong>Transfer credit required.</strong> Choose a course from another college or provider.</p>':'')+field('provider',row.transferRequired?'Outside college or course provider':'College or course provider',choice?.provider,'text','required maxlength="100" list="starter-providers"')+'<datalist id="starter-providers">'+(row.transferRequired?'':'<option value="University">')+'<option value="Sophia"><option value="Study.com"><option value="StraighterLine"><option value="Saylor"><option value="CLEP"><option value="ASU Universal Learner"><option value="College"></datalist>'+field('code',choice?.catalogId?'Course code (if known)':'Course code',choice?.code,'text',(choice?.catalogId?'':'required ')+'maxlength="100"')+(choice?.catalogId?'<input type="hidden" name="catalogId" value="'+esc(choice.catalogId)+'">':'')+field('title','Course title',choice?.title,'text','required maxlength="200"')+field('credits','Credits applied to this requirement',choice?.credits??defaultCredits,'number','required min="0.01" max="'+remaining+'" step="0.01"')+'<label><span>Credit source</span><select name="creditOrigin">'+['alternative','institutional','exam'].map(value=>'<option value="'+value+'"'+(choice?.creditOrigin===value?' selected':'')+'>'+({alternative:'Alternative course',institutional:'College credit',exam:'Credit by exam'}[value])+'</option>').join('')+'</select></label><details><summary>Reference and credit details</summary>'+field('sourceUrl','Reference link (optional)',choice?.sourceUrl||'','url','maxlength="2000"')+checkbox('upperLevel','School awards upper-level credit (if documented)',choice?.upperLevel)+'</details><p class="starter-form-help">Your choice is proposed. Adding it reserves credits; it does not mark them accepted.</p>'+(choice?'<button type="button" class="button ghost" data-starter-action="remove-course" data-choice="'+esc(choiceKey)+'" data-requirement="'+esc(id)+'">Remove this choice</button>':'');
    dialogForm('course',id,body,choice?'Edit my course':'Add a course',choice?'Save my course':'Add to my plan',choiceKey);
  }
  function progressDialog(id,choiceKey){
    const entry=active.entry,choice=choiceOf(Starter.exportSnapshot(entry),id,choiceKey);if(!choice)throw Error('Add a course before recording its progress.');
    const record=recordFor(active.state,entry,id,courseKey(choice)),progress=progressFor(active.state,entry,choice),status=record?.status==='earned'?'finished':record?.status==='in-progress'?'in-progress':'not-started';
    dialogForm('progress',id,'<p>'+esc(choice.provider+' · '+choice.title)+'</p><label><span>Course progress</span><select name="status">'+[['not-started','Planned'],['in-progress','Taking now'],['finished','Finished']].map(([value,label])=>'<option value="'+value+'"'+(status===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+field('originalCredits','Original course credits (if known)',record?.credits??'','number','min="0.01" max="200" step="0.01"')+'<label><span>Original course credit units</span><select name="originalCreditSystem">'+[['','Not known'],['semester','Semester credits'],['quarter','Quarter credits'],['competency-unit','Competency units']].map(([value,label])=>'<option value="'+value+'"'+(record?.creditSystem===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+checkbox('accepted','My school accepted these '+choice.credits+' '+unit(entry.model,choice.credits)+' for this requirement',progress?.accepted===true)+'<p class="starter-form-help">Finished records learning progress. School acceptance is a separate confirmation you record.</p>'+(record?.evaluations?.some(value=>value.status==='confirmed')?checkbox('confirmation','I understand changing finished progress clears the course’s recorded degree placements.',false):''),'Update course progress','Save progress',courseKey(choice));
    const accepted=document.querySelector('[data-starter-form="progress"] [name="accepted"]');if(accepted)accepted.disabled=status!=='finished';
  }
  function requirementDialog(id){
    const snapshot=Starter.exportSnapshot(active.entry),row=snapshot.requirements.find(row=>row.id===id),sections=[...new Set(snapshot.requirements.map(row=>row.section))];
    dialogForm('requirement',id,field('section','Section',row?.section||sections[0]||'General education','text','required maxlength="100" list="starter-sections"')+'<datalist id="starter-sections">'+sections.map(section=>'<option value="'+esc(section)+'">').join('')+'</datalist>'+field('code','Required course code (if listed)',row?.code,'text','maxlength="100"')+field('title','Requirement',row?.title,'text','required maxlength="200"')+field('credits','Required credits',row?.credits??3,'number','required min="0.01" max="200" step="0.01"')+field('sourceUrl','University source link',row?.sourceUrl||snapshot.sourceUrl,'url','required maxlength="2000"')+'<details><summary>Requirement notes and restrictions</summary><label><span>Published requirement details</span><textarea name="details" maxlength="1500">'+esc(row?.details||'')+'</textarea></label></details>'+checkbox('upperLevel','Listed as an upper-level requirement',row?.upperLevel)+checkbox('requiredAtUniversity','University explicitly requires these credits at the school',row?.requiredAtUniversity)+checkbox('transferRequired','Must be transferred from another college or provider',row?.transferRequired)+(row?'<button type="button" class="button ghost" data-starter-action="remove-requirement" data-requirement="'+esc(id)+'">Remove this requirement</button>':''),row?'Edit requirement':'Add a degree requirement',row?'Save requirement':'Add requirement');
  }
  function limitsDialog(context=active){
    const current=object(context.state.scenarios?.[context.entry.model.id]?.policyScenario),model=context.entry.model,labels={externalMaxCredits:'Maximum transfer credits',institutionMinCredits:'Minimum credits at the school',alternativeMaxCredits:'Combined alternative-credit limit',upperMinCredits:'Minimum upper-level credits'};
    dialogForm('limits','',Object.entries(labels).map(([name,label])=>field(name,label,current[name]??model[name]??'','number','min="0" max="500" step="0.01"')).join('')+field('sourceUrl','Policy source link (optional)',current.sourceUrl||'','url','maxlength="2000"')+'<p class="starter-form-help">Leave unknown limits blank. These are your planning limits; saving them does not publish a verified school policy.</p>','Your planning limits','Save planning limits');
  }
  function publishDialog(){
    const snapshot=publicSnapshot(active.state,active.entry),origin=active.state.templateOrigin,ours=origin?.kind==='community-starter'&&origin.isYou&&!origin.seed,scenario=object(active.state.scenarios?.[active.entry.model.id]?.policyScenario),sharedLimits=Boolean(scenario.sourceUrl&&['externalMaxCredits','institutionMinCredits','alternativeMaxCredits','upperMinCredits'].some(field=>Number.isFinite(scenario[field])));
    const preview='<details class="starter-public-preview"><summary>Preview the public outline</summary><ol>'+snapshot.requirements.map(row=>'<li><strong>'+esc(row.title)+'</strong> · '+display(row.credits)+' '+esc(unit(active.entry.model,row.credits))+'<ul>'+choicesFor(snapshot,row.id).map(choice=>'<li>'+esc(choice.provider+' · '+choice.title)+' · '+display(choice.credits)+' proposed credits</li>').join('')+'</ul></li>').join('')+'</ol></details>';
    dialogForm('publish','','<p>Publish a separate starting point others can copy. Your learning progress, accepted credits and private notes stay private.</p><div class="starter-share-preview"><strong>'+esc(snapshot.programName)+'</strong><span>'+esc(snapshot.schoolName)+' · '+snapshot.requirements.length+' requirements · '+snapshot.choices.length+' proposed course choices</span></div>'+(sharedLimits?'<p>Your linked planning limits will be included as proposed policies, not verified school rules.</p>':'')+preview+field('alias','Public display name',origin?.isYou?origin.author:'','text','required minlength="2" maxlength="40"')+(ours?checkbox('update','Update my public starting plan with a new version',false):'')+checkbox('consent','I reviewed this public outline and agree to share it as a community starting point.',false),'Share a starting point','Publish starting point');
  }
  function reportRequest(state,reason){
    const origin=state?.templateOrigin;if(origin?.kind!=='community-starter'||origin.seed||!idOK(origin.id))throw Error('Only a public community starting point can be reported here.');
    const text=String(reason||'').trim();if(text.length<3||text.length>1000)throw Error('Explain the issue in 3 to 1,000 characters.');return {url:'/api/plan-starters/'+encodeURIComponent(origin.id)+'/reports',body:{reason:text}};
  }
  function reportDialog(){
    reportRequest(active.state,'check');
    dialogForm('report','','<p>Tell the DegreeSteps team what needs attention. Your private plan, progress and notes are not included.</p><label><span>What should we review?</span><textarea name="reason" required minlength="3" maxlength="1000" rows="5"></textarea></label>','Report this starting point','Send report');
  }
  let suggestionCatalogPromise=null;
  async function suggestionsDialog(id){
    const before=active,snapshot=Starter.exportSnapshot(before.entry),requirement=snapshot.requirements.find(row=>row.id===id);if(!requirement)throw Error('Choose an existing requirement.');
    open(heading('Find courses')+'<p role="status">Finding course options for '+esc(requirement.title)+'…</p>','Find courses');
    if(!suggestionCatalogPromise)suggestionCatalogPromise=fetch('data/course-catalog.json').then(response=>{if(!response.ok)throw Error('The course catalog is temporarily unavailable.');return response.json();}).catch(error=>{suggestionCatalogPromise=null;throw error;});
    const catalog=await suggestionCatalogPromise;if(active!==before)return;
    const remaining=requirement.credits-choicesFor(snapshot,id).reduce((sum,choice)=>sum+choice.credits,0),modelRequirement={...before.entry.model.requirements.find(row=>row.id===id),credits:remaining};
    const suggestions=globalThis.DegreeStarterCourseSuggestions?.suggest({program:before.entry.model,requirement:modelRequirement,catalog,capacity:capacityFor(before.state,before.entry),input:{policyScenario:object(before.state.scenarios?.[before.entry.model.id]?.policyScenario),remainingCredits:remaining,choices:snapshot.choices}})||[];
    const eligibleSuggestions=suggestions.filter(item=>!requirement.transferRequired||!Starter.isReceivingProvider(item.provider,snapshot));
    before.suggestions={requirementId:id,items:eligibleSuggestions};
    open(heading('Courses to check')+'<p>Possible subject matches for '+esc(requirement.title)+'. Their transfer into this degree is not verified.</p><div class="starter-suggestions">'+eligibleSuggestions.map((item,index)=>'<article><div><strong>'+esc(item.title)+'</strong><p>'+esc(item.provider)+(item.code?' · '+esc(item.code):'')+' · '+display(item.credits)+' '+esc(unit({creditSystem:item.creditSystem},item.credits))+'</p><p>'+esc(item.why||'Matches this subject and credit amount.')+'</p>'+list(item.checks).filter(check=>check.includes('academic-credit route')).map(check=>'<p><strong>'+esc(check)+'</strong></p>').join('')+(list(item.checks).some(check=>!check.includes('academic-credit route'))?'<details><summary>What to check</summary><ul>'+list(item.checks).filter(check=>!check.includes('academic-credit route')).map(check=>'<li>'+esc(check)+'</li>').join('')+'</ul></details>':'')+'</div><button type="button" class="button secondary" data-starter-action="add-suggestion" data-suggestion="'+index+'">Add as proposed</button><a href="'+esc(item.sourceUrl||item.url)+'" target="_blank" rel="noopener">Open course details</a></article>').join('')+'</div>'+(eligibleSuggestions.length?'':'<p>No course suggestions fit the information entered yet. You can browse the full catalog or add your own course choice.</p>')+'<div class="starter-form-actions"><a class="button secondary" href="'+courseSearchURL(before.entry,requirement)+'">Browse all courses</a><button type="button" class="button ghost" data-starter-action="course" data-requirement="'+esc(id)+'">Add a course myself</button></div>','Courses to check');
  }
  function render(context){
    active=context;const {state,entry}=context,snapshot=Starter.exportSnapshot(entry),rows=rowsFor(state,entry),outlined=snapshot.requirements.reduce((sum,row)=>sum+row.credits,0),missing=Math.max(0,snapshot.totalCredits-outlined),finished=rows.filter(row=>row.learningStatus==='finished').reduce((sum,row)=>sum+row.credits,0),first=snapshot.requirements.find(row=>choicesFor(snapshot,row.id).reduce((sum,choice)=>sum+choice.credits,0)<row.credits-0.001);
    document.body.classList.add('starter-plan-page');node('sheet-workspace').hidden=false;node('sheet-loading').hidden=true;
    const costs=node('sheet-savings')?.closest('details');if(costs)costs.hidden=true;if(node('sheet-task-panel'))node('sheet-task-panel').hidden=true;
    node('sheet-titlebar').classList.remove('has-plan-summary');
    node('sheet-titlebar').innerHTML='<div class="starter-plan-title"><span class="starter-label">'+(state.templateOrigin?.seed?'DegreeSteps starting point':state.templateOrigin?.kind==='private-starter'?'My starting point':'Community starting point')+'</span><h1>'+esc(snapshot.programName)+'</h1><p>'+esc(snapshot.schoolName)+' · '+esc(snapshot.modality==='campus'?'On campus':snapshot.modality==='hybrid'?'Hybrid':'Online')+' · '+esc(snapshot.catalogYear)+'</p>'+(state.templateOrigin?.seedVariantLabel?'<p class="starter-form-help">Conditional outline: '+esc(state.templateOrigin.seedVariantLabel)+'. DegreeSteps has not verified this waiver.</p>':'')+'<span id="sheet-save" class="sheet-meta"'+(context.saved===false?' role="alert"':' hidden')+'>'+esc(context.saved===false?'Changes could not be saved. Keep this page open and try again.':'')+'</span></div><div class="starter-plan-actions"><button type="button" class="button primary" '+(first||missing?'data-starter-action="'+(first?'suggestions':'requirement')+'"':'data-action="save-plan"')+(first?' data-requirement="'+esc(first.id)+'"':'')+'>'+(first?'Find courses':missing?'Add a requirement':'Save my plan')+'</button><button type="button" class="button secondary" data-action="save-plan">Save to my account</button><a href="programs.html" class="button ghost">Find a degree</a></div>';
    node('sheet-controls').innerHTML='';node('sheet-review-note').innerHTML='';
    node('sheet-summary').innerHTML='<section class="starter-progress" aria-label="Your degree outline"><div><strong>'+display(outlined)+' of '+display(snapshot.totalCredits)+' '+esc(unit(entry.model,snapshot.totalCredits))+' outlined</strong><span>'+display(finished)+' '+esc(unit(entry.model,finished))+' finished</span></div><div class="starter-progress-track" role="progressbar" aria-label="Course credits finished" aria-valuenow="'+finished+'" aria-valuemin="0" aria-valuemax="'+snapshot.totalCredits+'"><span style="width:'+Math.min(100,100*finished/snapshot.totalCredits)+'%"></span></div>'+(missing?'<p>'+display(missing)+' '+esc(unit(entry.model,missing))+' of requirements still to add. <button type="button" class="button ghost small" data-starter-action="requirement">Add requirements</button></p>':'<p>All degree credits outlined. Course choices and school acceptance are tracked separately.</p>')+'</section>'+capacityHTML({program:entry.model,plan:{rows},state});
    node('sheet-toolbar').innerHTML='<h2>Degree requirements</h2><div class="starter-toolbar-actions"><a class="button secondary small" href="import-courses.html?from=plan" data-starter-action="upload-courses">Add my courses</a><button type="button" class="button ghost small" data-starter-action="requirement">Add requirement</button><button type="button" class="button ghost small" data-starter-action="publish">Share a copy</button></div><p id="starter-upload-error" role="alert" hidden></p>';
    const groups=new Map();for(const row of snapshot.requirements){if(!groups.has(row.section))groups.set(row.section,[]);groups.get(row.section).push(row);}
    node('sheet-grid').innerHTML=[...groups].map(([section,requirements])=>'<section class="starter-section"><header><h3>'+esc(section)+'</h3><span>'+display(requirements.reduce((sum,row)=>sum+row.credits,0))+' '+esc(unit(entry.model,2))+'</span></header>'+requirements.map(requirement=>{
      const choices=choicesFor(snapshot,requirement.id),selected=choices.reduce((sum,choice)=>sum+choice.credits,0),remaining=requirement.credits-selected;
      const courses=choices.map(choice=>{const choiceKey=courseKey(choice),record=recordFor(state,entry,requirement.id,choiceKey),progress=record?.status==='earned'?'Finished':record?.status==='in-progress'?'Taking now':record?.status==='saved'?'Considering':'Planned',accepted=progressFor(state,entry,choice)?.accepted===true&&record?.status==='earned';return '<div class="starter-choice-line"><div><strong>'+esc(choice.title)+'</strong><span>'+esc(choice.provider==='University'?snapshot.schoolName:choice.provider)+' · '+(choice.code?esc(choice.code)+' · ':'')+display(choice.credits)+' '+esc(unit(entry.model,choice.credits))+'</span><span class="starter-choice-status">'+(accepted?'You marked these credits accepted':'Proposed course choice')+'</span></div><div class="starter-choice-actions"><button type="button" class="button secondary small" data-starter-action="course" data-requirement="'+esc(requirement.id)+'" data-choice="'+esc(choiceKey)+'">Edit course</button><button type="button" class="starter-progress-button '+(record?.status==='earned'?'is-done':record?.status==='in-progress'?'is-active':'')+'" data-starter-action="progress" data-requirement="'+esc(requirement.id)+'" data-choice="'+esc(choiceKey)+'">'+esc(progress)+'</button></div></div>';}).join('');
      return '<article class="starter-requirement" data-requirement="'+esc(requirement.id)+'"><div class="starter-requirement-main"><h4>'+esc(requirement.title)+'</h4><p>'+esc(requirement.code?requirement.code+' · ':'')+display(requirement.credits)+' '+esc(unit(entry.model,requirement.credits))+(requirement.requiredAtUniversity?' · Required at '+esc(snapshot.schoolName):requirement.transferRequired?' · <strong>Transfer credit required</strong>':'')+'</p><button type="button" class="starter-text-button" data-starter-action="requirement" data-requirement="'+esc(requirement.id)+'">Edit requirement</button><details class="starter-requirement-details"><summary>Requirement details and source</summary>'+(requirement.details?'<p>'+esc(requirement.details)+'</p>':'')+'<a href="'+esc(requirement.sourceUrl||snapshot.sourceUrl)+'" target="_blank" rel="noopener">Open university requirements</a></details></div><div class="starter-choice">'+(courses||'<span class="starter-no-choice">No courses selected</span>')+(remaining>0.001?'<div class="starter-add-choice"><span>'+display(remaining)+' '+esc(unit(entry.model,remaining))+' still need a course</span><button type="button" class="button secondary small" data-starter-action="course" data-requirement="'+esc(requirement.id)+'">'+(choices.length?'Add another course':'Add a course')+'</button><button type="button" class="starter-text-button" data-starter-action="suggestions" data-requirement="'+esc(requirement.id)+'">Find courses</button></div>':'')+'</div></article>';
    }).join('')+'</section>').join('');
    node('sheet-footer').innerHTML='<a href="'+esc(snapshot.sourceUrl)+'" target="_blank" rel="noopener">Official degree requirements</a><button type="button" class="button ghost small" data-starter-action="publish">Share a starting point</button>';
    for(const id of ['sheet-glance','sheet-next','sheet-home','sheet-momentum','sheet-school-check','sheet-freshness','sheet-alerts','sheet-route','sheet-savings','sheet-planning-range','sheet-savings-tracker','sheet-course-assessments','sheet-program-requirements','sheet-lead-actions']){const element=node(id);if(element){element.hidden=true;element.innerHTML='';}}
    node('sheet-context').innerHTML='<details><summary>About this starting point</summary><p>Use the official requirements and add your course choices. Proposed courses are separate from school acceptance.</p>'+(snapshot.details?'<p>'+esc(snapshot.details)+'</p>':'')+'<p>'+esc(state.templateOrigin?.author?'Based on a starting point shared by '+state.templateOrigin.author+'.':'Your private working copy.')+'</p>'+(state.templateOrigin?.kind==='community-starter'&&!state.templateOrigin.seed?'<button type="button" class="starter-text-button" data-starter-action="report">Report this starting point</button>':'')+'</details>';
    bind();return {snapshot,rows};
  }
  function courseSearchURL(entry,requirement){const params=new URLSearchParams({from:'plan',school:entry.model.school,program:entry.model.id,requirement:requirement.id,q:requirement.title,credits:String(requirement.credits),units:entry.model.creditSystem});return 'courses.html?'+esc(params.toString());}
  function bind(){
    if(bound||typeof document==='undefined')return;bound=true;
    document.addEventListener('click',async event=>{
      const button=event.target.closest?.('[data-starter-action]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();
      try{const action=button.dataset.starterAction,id=button.dataset.requirement,choiceKey=button.dataset.choice;if(!active)return;
        if(action==='upload-courses'){
          try{const alert=node('starter-upload-error');if(alert){alert.hidden=true;alert.textContent='';}if(active.saved===false)throw Error('Your plan could not be saved. Keep this page open and try again before adding courses.');active.beforeNavigate?.();globalThis.location.assign('import-courses.html?from=plan');}
          catch(error){const alert=node('starter-upload-error');if(alert){alert.textContent=error.message;alert.hidden=false;}throw error;}
        }else if(action==='close')active.closeDialog();else if(action==='course')courseDialog(id,choiceKey);else if(action==='progress')progressDialog(id,choiceKey);else if(action==='requirement')requirementDialog(id);else if(action==='limits')limitsDialog();else if(action==='publish')publishDialog();else if(action==='report')reportDialog();
        else if(action==='suggestions')await suggestionsDialog(id);
        else if(action==='add-suggestion'){const list=active.suggestions,item=list?.items[Number(button.dataset.suggestion)];if(!item)throw Error('Find course options again before adding this choice.');if(item.creditSystem!==active.entry.model.creditSystem)throw Error('The source uses different credit units. Add your own receiving-credit proposal after checking the school’s award.');const next=chooseCourse(active.state,active.entry,list.requirementId,{provider:item.provider,code:item.code||'',catalogId:item.catalogId||item.id,title:item.title,credits:item.credits,creditSystem:active.entry.model.creditSystem,sourceUrl:item.sourceUrl||item.url||'',creditOrigin:item.creditOrigin||'alternative',upperLevel:false});active.onChange(next);active.closeDialog();active.onNotice('Added as a proposed course. School acceptance is still separate.');}
        else if(action==='remove-course'){const next=chooseCourse(active.state,active.entry,id,null,choiceKey);active.onChange(next);active.closeDialog();active.onNotice('Course choice removed.');}
        else if(action==='remove-requirement'){const next=removeRequirement(active.state,active.entry,id);active.onChange(next);active.closeDialog();active.onNotice('Requirement removed. These credits remain unallocated.');}
      }catch(error){active?.onNotice(error.message);const alert=node('sheet-dialog-content')?.querySelector('[role="alert"]');if(alert)alert.textContent=error.message;}
    });
    document.addEventListener('submit',async event=>{
      const form=event.target;if(!form.matches?.('[data-starter-form]'))return;event.preventDefault();event.stopImmediatePropagation();if(!active)return;
      const data=new FormData(form),values=Object.fromEntries(data),id=form.dataset.requirement,choiceKey=form.dataset.choice,kind=form.dataset.starterForm,before=active,submit=form.querySelector('[type="submit"]');
      try{let next;
        if(kind==='course')next=chooseCourse(before.state,before.entry,id,{provider:values.provider.trim(),code:values.code.trim(),...(values.catalogId?{catalogId:values.catalogId}:{}),title:values.title.trim(),credits:Number(values.credits),creditSystem:before.entry.model.creditSystem,sourceUrl:values.sourceUrl||'',creditOrigin:values.provider==='University'?'institutional':values.creditOrigin,upperLevel:data.has('upperLevel')},choiceKey||undefined);
        else if(kind==='progress')next=changeProgress(before.state,before.entry,id,{status:values.status,accepted:data.has('accepted'),originalCredits:values.originalCredits,originalCreditSystem:values.originalCreditSystem,confirmation:data.has('confirmation'),choiceKey});
        else if(kind==='requirement')next=updateRequirement(before.state,before.entry,id||null,{...values,upperLevel:data.has('upperLevel'),requiredAtUniversity:data.has('requiredAtUniversity'),transferRequired:data.has('transferRequired')});
        else if(kind==='limits')next=policyScenario(before.state,before.entry,values);
        else if(kind==='copy-private-audit')next=copyPrivateAudit(before.state,before.entry,{catalog:before.catalog,modality:values.modality});
        else if(kind==='report'){
          const report=reportRequest(before.state,values.reason);submit.disabled=true;submit.textContent='Sending…';await request(report.url,{method:'POST',body:JSON.stringify(report.body)});
          before.closeDialog();before.onNotice('Report sent. The DegreeSteps team can now review this starting point.');return;
        }
        else if(kind==='publish'){
          if(!data.has('consent'))throw Error('Review the public preview and confirm you want to share it.');submit.disabled=true;submit.textContent='Publishing…';
          const origin=before.state.templateOrigin,update=data.has('update')&&origin?.isYou&&!origin.seed;
          const body={snapshot:publicSnapshot(before.state,before.entry),consent:true,...(update?{expectedRevision:origin.revision}:{alias:values.alias,...(origin?.kind==='community-starter'?{parent:publicationParent(origin)}:{})})};
          const response=await request('/api/plan-starters'+(update?'/'+encodeURIComponent(origin.id):''),{method:update?'PATCH':'POST',body:JSON.stringify(update?body:publicationRequest(form,body))});
          if(active!==before){active?.onNotice('Starting point published. Your current private plan was not replaced.');return;}
          next=copy(before.state);next.templateOrigin={kind:'community-starter',id:response.item.id,revision:response.item.revision,seed:false,isYou:true,author:response.item.author.alias,title:response.item.programName,pathwayId:before.entry.model.id};
          next.scenarios={...object(next.scenarios),[before.entry.model.id]:{...object(next.scenarios?.[before.entry.model.id]),starterPublicOrigin:copy(next.templateOrigin)}};
        }
        if(next){before.onChange(next);if(kind==='publish')publicationRequests.delete(form);active?.closeDialog();active?.onNotice(kind==='publish'?'Your community starting point is published.':'Changes saved.');}
      }catch(error){form.querySelector('[role="alert"]').textContent=error.message;if(error.status===401)form.querySelector('[role="alert"]').innerHTML=(kind==='report'?'Sign in to send this report. ':'Sign in to publish your starting point. ')+'<a href="account.html?returnTo='+encodeURIComponent(location.pathname+location.search)+'">Open my account</a>';}
      finally{if(submit){submit.disabled=false;submit.textContent=kind==='publish'?'Publish starting point':kind==='course'?'Save my course':kind==='progress'?'Save progress':kind==='requirement'?'Save requirement':kind==='copy-private-audit'?'Create separate copy':kind==='report'?'Send report':'Save planning limits';}}
    },true);
    document.addEventListener('change',event=>{const form=event.target.closest?.('[data-starter-form="progress"]');if(!form||event.target.name!=='status')return;const accepted=form.elements.accepted;accepted.disabled=event.target.value!=='finished';if(accepted.disabled)accepted.checked=false;});
  }
  function mountCapacity({state,entry,program,plan,input,onChange,onNotice,openDialog,closeDialog,container}){
    if(!container||!program||!plan)return;active={state,entry:entry||{model:program},onChange,onNotice,openDialog,closeDialog};container.innerHTML=capacityHTML({program,plan,input,state,compact:true});bind();
  }
  function publicSnapshot(state,entry){const snapshot=Starter.exportSnapshot(entry),scenario=object(state.scenarios?.[entry.model.id]?.policyScenario);if(scenario.sourceUrl)for(const field of ['externalMaxCredits','institutionMinCredits','alternativeMaxCredits','upperMinCredits'])if(Number.isFinite(scenario[field]))snapshot.policies[field]={value:scenario[field],status:'proposed',sourceUrl:scenario.sourceUrl};return Starter.normalize(snapshot);}
  function leave(){if(typeof document==='undefined')return;document.body.classList.remove('starter-plan-page');const costs=node('sheet-savings')?.closest('details');if(costs)costs.hidden=false;if(node('sheet-task-panel'))node('sheet-task-panel').hidden=false;}
  return Object.freeze({entryFor,rowsFor,capacityFor,chooseCourse,changeProgress,updateRequirement,removeRequirement,policyScenario,prepareItem,privateAuditEntry,copyPrivateAudit,openPrivateAuditCopy,publicationRequest,publicationParent,reportRequest,load,render,capacityHTML,mountCapacity,courseSearchURL,courseKey,publicSnapshot,leave});
}));
