/* Remaining policy capacity is separate from a verified course match or an individual credit award. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./planner.js'):root.DegreePlanner);if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeTransferCapacity=api;}(typeof globalThis!=='undefined'?globalThis:this,function(Planner){
 'use strict';
 const list=value=>Array.isArray(value)?value:[],finite=value=>typeof value==='number'&&Number.isFinite(value),valid=value=>finite(value)&&value>=0,near=(a,b)=>Math.abs(a-b)<0.001;
 const key=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,''),sum=(rows,fn)=>rows.reduce((n,row)=>n+fn(row),0),own=(obj,field)=>Object.prototype.hasOwnProperty.call(obj||{},field);
 const provider=value=>({'sophialearning':'Sophia','sophia':'Sophia','studycom':'Study.com','clep':'CLEP','collegelevelexaminationprogram':'CLEP','dsst':'DSST','saylor':'Saylor','sayloracademy':'Saylor','straighterline':'StraighterLine','upistudy':'UPI Study','universitypathwaysinternational':'UPI Study','christianleadersinstitute':'Christian Leaders Institute','christianleadershipinstitute':'Christian Leaders Institute','christianleaderscollege':'Christian Leaders College','cli':'CLI','asu':'ASU Universal Learner','asuuniversallearner':'ASU Universal Learner','college':'College','othercollege':'College','communitycollege':'Community college','fouryearcollege':'Four-year college','institutionaltransfer':'Institutional transfer','priorlearning':'Prior learning','university':'University'}[String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'')]||String(value||'').trim());
 const university=row=>provider(row.option?.provider)==='University'&&!row.institutionUnknown;
 const alternative=option=>{
  const origin=String(option.creditOrigin||option.sourceType||'').toLowerCase().replace(/[ _]/g,'-');
  if(['Sophia','Study.com','CLEP','DSST','Saylor','StraighterLine','UPI Study','Christian Leaders Institute','Christian Leaders College','CLI'].includes(provider(option.provider)))return true;
  // Original institutional credit is distinct from proof that its issuer is a
  // reviewed four-year college. Guide inventory placements intentionally use
  // these institution labels without four-year issuer metadata.
  if(['institutional','institutional-credit','college','college-issued','regionally-accredited','university'].includes(origin))return false;
  if(['College','Community college','Four-year college','Institutional transfer'].includes(provider(option.provider)))return false;
  if(['alternative','alternative-credit','ace','ace-recommended','nccrs','nccrs-recommended','noncollegiate','non-collegiate','exam','credit-by-exam'].includes(origin))return true;
  return ['Sophia','Study.com','CLEP','DSST','Saylor','StraighterLine'].includes(provider(option.provider))?true:null;
 };
 const major=requirement=>['major','core','concentration','area-of-study','business-core'].includes(requirement?.category)||requirement?.major===true;
 const sourceKeys=option=>{const name=provider(option.provider),issuer=['College','Community college','Four-year college','Institutional transfer','Prior learning'].includes(name)?key(option.sourceInstitution?.name||option.originalInstitution||''):'';const aliases=[...new Set([option.aceId,option.providerCourseCode,option.code,...list(option.codeAliases)].map(key).filter(Boolean))].map(code=>name+'|'+issuer+'|'+code);if(typeof option.catalogCourseId==='string'&&option.catalogCourseId.trim())aliases.push(name+'|'+issuer+'|catalog:'+option.catalogCourseId);return aliases;};
 const bucket=()=>({accepted:0,planned:0,reported:0});
 const reserved=values=>values.planned+values.reported;
 const used=values=>values.accepted+reserved(values);
 const safeUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}};
 const policyReviews=program=>[program.policyReview,program.unresolvedChecks].flatMap(value=>Array.isArray(value)?value:value&&typeof value==='object'?Object.entries(value).map(([field,check])=>check&&typeof check==='object'?{field,...check}:{field,status:'unverified',message:String(check)}):[]);
 // Only the planner's complete reviewed policy and a fresh whole-plan check
 // can replace native course weight with the actual earned-credit allocation.
 // This includes the named balance course and its inactive zero-credit row.
 function reviewedRequirements(program,plan){
  const requirements=list(program.requirements);
  if(program.degreeCreditBalancePolicy?.enabled!==true)return requirements;
  if(!Planner?.creditBalancePolicy||!Planner?.validate||!program.id||plan.programId!==program.id||!Array.isArray(plan.rows))return null;
  try{
   if(!Planner.creditBalancePolicy(program)||new Set(requirements.map(row=>row.id)).size!==requirements.length||plan.rows.length!==requirements.length)return null;
   const rows=new Map(plan.rows.map(row=>[row.requirementId,row]));
   if(rows.size!==requirements.length||requirements.some(row=>!rows.has(row.id)))return null;
   const validation=Planner.validate(program,plan);
   if(validation.academicCountsValid!==true||validation.errors.some(issue=>['mapping_tampered','requirement_classification','prerequisite_tampered','unsupported_option','missing_evidence','ledger_shape'].includes(issue.code)))return null;
   return requirements.map(row=>({...row,credits:rows.get(row.id).credits}));
  }catch{return null;}
 }
 function evaluate({program={},plan={},input={}}={}){
  const projected=reviewedRequirements(program,plan),unknowns=[],warnings=[],assumptions=[],requirements=projected||list(program.requirements),byId=new Map(requirements.map(row=>[row.id,row])),units=program.creditSystem||'semester';
  const unknown=(field,message)=>{if(!unknowns.some(item=>item.field===field))unknowns.push({field,message});};
  const warn=(code,message)=>{if(!warnings.some(item=>item.code===code))warnings.push({code,message});};
  const unresolved=field=>policyReviews(program).some(check=>check&&typeof check==='object'&&check.field===field&&!['verified','confirmed','resolved','not-applicable','published'].includes(check.status));
  const scenario=input.policyScenario&&typeof input.policyScenario==='object'&&!Array.isArray(input.policyScenario)?input.policyScenario:{};
  const policy=(field,{optional=false}={})=>{
   if(own(scenario,field)){if(!valid(scenario[field])){unknown(field,'Check the value entered for '+field+'.');return null;}assumptions.push(field);return scenario[field];}
   if(unresolved(field)){unknown(field,'This degree’s '+field+' policy is not established.');return null;}
   if(valid(program[field]))return program[field];
   if(!optional||own(program,field))unknown(field,'This degree’s '+field+' policy is not established.');
   return null;
  };
  const total=valid(program.totalCredits)&&program.totalCredits>0?program.totalCredits:null;
  if(total===null)unknown('totalCredits','The degree total is not established.');
  const declaredLimit=policy('externalMaxCredits'),declaredResidency=policy('institutionMinCredits');
  let residency=declaredResidency;
  if(unresolved('residencyPolicy')&&!own(scenario,'institutionMinCredits')){unknown('residencyPolicy','The university residency calculation is not established.');residency=null;}
  else if(program.residencyPolicy!==undefined&&!own(scenario,'institutionMinCredits')){
   const derived=Planner?.institutionResidencyMinimum?.(program);
   if(!valid(derived)||program.residencyPolicy?.interpretationStatus!=='verified-additional-capstone'){unknown('residencyPolicy','The exact university residency calculation is not established.');residency=null;}
   else residency=declaredResidency===null?derived:Math.max(declaredResidency,derived);
  }
  if(total!==null&&[declaredLimit,residency].some(value=>value!==null&&value>total)){unknown('policyBounds','A transfer or university-credit policy exceeds the degree total.');residency=null;}
  // A residency calculation can bound a solver without establishing that this
  // program accepts an outside course. Keep that bound out of usable capacity.
  const residencyCeilingOnly=program.externalCreditPolicyBasis==='residency-ceiling-only';
  const conservativeResidency=program.residencyMinimumBasis==='conservative-planning-bound';
  const modeledTransferLimit=declaredLimit!==null&&residency!==null&&total!==null?Math.min(declaredLimit,total-residency):null;
  const transferLimit=residencyCeilingOnly||conservativeResidency?null:modeledTransferLimit;
  const altLimit=policy('alternativeMaxCredits',{optional:true}),upperMinimum=policy('upperMinCredits',{optional:true});
  let majorMinimum=policy('majorMinInstitutionCredits',{optional:true});
  if(own(program,'majorInstitutionFraction')||own(program,'majorResidencyBasisCredits')){
   const fraction=program.majorInstitutionFraction,basis=program.majorResidencyBasisCredits;
   if(!valid(fraction)||fraction>1||!finite(basis)||basis<=0||total===null||basis>total){unknown('majorResidency','The major-residency fraction needs its exact credit basis.');majorMinimum=null;}
   else majorMinimum=Math.max(majorMinimum||0,fraction*basis);
  }
  const all=bucket(),alt=bucket(),school=bucket(),sourceBuckets={},rows=[],allocatedRequirements=new Map(),actions=new Map(),bundleActions=new Map(),receivingAwards=new Map();let invalidAllocation=projected===null,unclassifiedCredits=0;
  if(projected===null)unknown('degreeCreditBalancePolicy','The earned-credit balance needs its reviewed policy, source identities and complete course allocation.');
  for(const original of list(plan.rows)){
   if(!original?.option)continue;
   const row={...original,option:{...original.option}},requirement=byId.get(row.requirementId);
   if(!requirement){warn('unknown-requirement','A course is assigned to an unknown requirement.');invalidAllocation=true;continue;}
   const allocated=(allocatedRequirements.get(row.requirementId)||0)+row.credits;
   if(!finite(row.credits)||row.credits<=0||row.credits>requirement.credits+0.001||allocated>requirement.credits+0.001||row.option.creditSystem!==undefined&&row.option.creditSystem!==units){warn('credit-quantity-or-units','Check the assigned credit amounts and units before using remaining capacity.');invalidAllocation=true;continue;}
   if(!['confirmed','reported','planned'].includes(row.status)){warn('credit-status','A selected course has an unknown acceptance or planning status.');invalidAllocation=true;continue;}
   if(!university(row)){
    const aliases=sourceKeys(row.option);
    if(!aliases.length){warn('source-identity','Identify each outside course before relying on its credit capacity.');invalidAllocation=true;}
    const previous=aliases.map(alias=>actions.get(alias)).find(Boolean),bundled=row.option.bundleId&&bundleActions.get(row.option.bundleId);
    if(bundled&&bundled!==previous){warn('duplicate-source','A bundled award must describe one original learning action.');invalidAllocation=true;continue;}
    if(previous){
     const limit=row.option.bundleCredits,validBundle=typeof row.option.bundleId==='string'&&row.option.bundleId&&row.option.bundleId===previous.option.bundleId&&finite(limit)&&near(limit,previous.option.bundleCredits)&&previous.credits+row.credits<=limit+0.001;
     if(!validBundle){warn('duplicate-source','The same outside learning is allocated more than once. Resolve the duplicate before using remaining capacity.');invalidAllocation=true;continue;}previous.credits+=row.credits;
    }
    const action=previous||{credits:row.credits,option:row.option};for(const alias of aliases)actions.set(alias,action);if(row.option.bundleId)bundleActions.set(row.option.bundleId,action);
   }
   const receiving=key(row.option.receivingCode||(university(row)?row.option.code:''));
   if(receiving&&/\d/.test(receiving)&&row.option.receivingCourseRepeatable!==true){const previous=receivingAwards.get(receiving);if(previous&&(!university(previous)||!university(row))){warn('duplicate-receiving-course','The same receiving-school course is allocated more than once.');invalidAllocation=true;continue;}receivingAwards.set(receiving,row);}
   allocatedRequirements.set(row.requirementId,allocated);rows.push(row);const status=row.status==='confirmed'?'accepted':row.status;
   if(university(row)){school[status]+=row.credits;continue;}
   all[status]+=row.credits;
   const name=provider(row.option.provider);if(!sourceBuckets[name])sourceBuckets[name]=bucket();sourceBuckets[name][status]+=row.credits;
   const type=alternative(row.option);
   if(type===true||type===null||row.unknownProvenance)alt[status]+=row.credits;
   if(type===null||row.unknownProvenance){unclassifiedCredits+=row.credits;unknown('sourceOrigin','Some outside credits need their original learning source identified.');}
  }
  if(total!==null&&sum(requirements,row=>finite(row.credits)?row.credits:0)>total+0.001||new Set(requirements.map(row=>row.id)).size!==requirements.length){warn('requirement-ledger','The requirement ledger has duplicate rows or exceeds the degree total.');invalidAllocation=true;}
  const policyHeadroom=transferLimit===null?null:transferLimit-used(all);
  const remainingCapacity=invalidAllocation?null:policyHeadroom;
  const providerLimits=program.providerMaxCredits||program.providerCreditLimits||{},providers={};
  for(const name of new Set([...Object.keys(sourceBuckets),...Object.keys(providerLimits).map(provider)])){
   const values=sourceBuckets[name]||bucket(),entry=Object.entries(providerLimits).find(([label])=>provider(label)===name)?.[1],limit=valid(entry)?entry:entry?.status==='published'&&safeUrl(entry.sourceUrl)&&valid(entry.value)?entry.value:null;
   if(entry!==undefined&&limit===null)unknown('providerMaxCredits:'+name,'This provider-specific credit limit is not established.');
   providers[name]={limit,...values,reserved:reserved(values),remaining:limit===null?null:limit-used(values)};
  }
  const majorUniversityRows=rows.filter(row=>university(row)&&major(byId.get(row.requirementId))),majorUniversity=sum(majorUniversityRows,row=>row.credits),majorAccepted=sum(majorUniversityRows.filter(row=>row.status==='confirmed'),row=>row.credits);
  const upperCredits=sum(rows.filter(row=>row.option.upper===true),row=>row.credits);
  const majorConstraint={minimum:majorMinimum,universityCredits:majorUniversity,acceptedCredits:majorAccepted,plannedCredits:sum(majorUniversityRows.filter(row=>row.status==='planned'),row=>row.credits),reportedCredits:sum(majorUniversityRows.filter(row=>row.status==='reported'),row=>row.credits),remainingMinimum:majorMinimum===null?null:Math.max(0,majorMinimum-majorAccepted),status:majorMinimum===null?'unknown':'known'};
  const acceptedUpper=sum(rows.filter(row=>row.status==='confirmed'&&row.option.upper===true),row=>row.credits);
  const upperConstraint={minimum:upperMinimum,assignedCredits:upperCredits,acceptedCredits:acceptedUpper,plannedCredits:sum(rows.filter(row=>row.status==='planned'&&row.option.upper===true),row=>row.credits),reportedCredits:sum(rows.filter(row=>row.status==='reported'&&row.option.upper===true),row=>row.credits),remainingMinimum:upperMinimum===null?null:Math.max(0,upperMinimum-acceptedUpper),status:upperMinimum===null?'unknown':'known'};
  const fourMinimum=policy('fourYearInstitutionMinCredits',{optional:true}),includesReceiving=program.fourYearInstitutionMinimumIncludesReceivingInstitution??program.fourYearInstitutionMinimumIncludesTiffin;
  const hasFour=own(program,'fourYearInstitutionMinCredits')||unresolved('fourYearInstitutionMinCredits')||own(scenario,'fourYearInstitutionMinCredits');
  const sources=new Map(list(program.sources).map(source=>[source.id,source]));
  const boundUniversity=ids=>list(ids).length>0&&list(ids).every(id=>{const source=sources.get(id);return source&&[source.kind,source.type].includes('university')&&safeUrl(source.url);});
  const qualifiesFour=row=>{
   if(university(row))return includesReceiving===true;
   const option=row.option,issuer=option.sourceInstitution;
   return alternative(option)===false&&!row.unknownProvenance&&issuer?.type==='four-year'&&issuer?.reviewStatus==='reviewed'&&issuer?.accreditation==='accredited'&&boundUniversity(issuer.sourceIds)&&valid(option.sourceCredits)&&option.sourceCredits>=row.credits&&option.sourceCreditSystem===units&&option.creditSystem===units&&option.sourceCreditStatus==='verified';
  };
  let fourKnown=!hasFour;
  if(hasFour){const proof=program.policyEvidence?.fourYearInstitutionMinCredits;fourKnown=fourMinimum!==null&&typeof includesReceiving==='boolean'&&(own(scenario,'fourYearInstitutionMinCredits')||proof&&proof.value===fourMinimum&&proof.creditSystem===units&&boundUniversity(proof.sourceIds));if(!fourKnown)unknown('fourYearInstitutionMinCredits','The four-year institution rule needs its exact units, issuer evidence and university-credit treatment.');}
  const fourCredits=sum(rows.filter(qualifiesFour),row=>row.credits),fourAccepted=sum(rows.filter(row=>row.status==='confirmed'&&qualifiesFour(row)),row=>row.credits),fourConstraint={minimum:hasFour?fourMinimum:null,assignedCredits:fourCredits,acceptedCredits:fourAccepted,includesReceiving:typeof includesReceiving==='boolean'?includesReceiving:null,status:hasFour?fourKnown?'known':'unknown':'not-applicable',remainingMinimum:hasFour&&fourKnown?Math.max(0,fourMinimum-fourAccepted):null};
  const timingRule=program.transferTiming||{},transferPolicy=program.transferPolicy||{};
  const beforeOnly=timingRule.beforeEnrollmentOnly===true||transferPolicy.beforeEnrollmentOnly===true,afterAllowed=timingRule.afterEnrollmentAllowed??transferPolicy.afterEnrollmentAllowed;
  let timingAllowed=null,timingStatus='not-specified';
  if(beforeOnly){timingAllowed=input.enrolled===true?false:input.enrolled===false?true:null;timingStatus=timingAllowed===null?'needs-enrollment-status':timingAllowed?'allowed':'closed';}
  else if(typeof afterAllowed==='boolean'&&input.enrolled===true){timingAllowed=afterAllowed;timingStatus=afterAllowed?'allowed':'closed';}
  const deadline=timingRule.deadline||transferPolicy.transferDeadline;
  if(deadline){const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));if(validDate(deadline)&&validDate(input.asOf)){timingAllowed=input.asOf<=deadline&&timingAllowed!==false;timingStatus=timingAllowed?'allowed':'closed';}else{timingAllowed=null;timingStatus='needs-date';unknown('transferTiming','Check the applicable transfer deadline and date.');}}
  if(input.enrolled===true&&afterAllowed===undefined&&!beforeOnly&&!deadline)unknown('transferTiming','The school’s policy for additional credit after enrollment is not established.');
  if(timingAllowed===false)warn('transfer-window-closed','The published transfer window does not allow additional courses in this enrollment scenario.');
  const timing={status:timingStatus,allowed:timingAllowed,deadline:deadline||null};
  const canonicalOption=(requirement,option)=>option.provider!=='University'&&option.evidence==='published'&&option.selectionRequired!==true&&option.eligibilityReview?.eligibleToStart!==false&&option.eligibilityReview?.providerReviewPending!==true&&finite(option.credits)&&option.credits>0&&option.credits<=requirement.credits&&option.creditSystem===units&&option.sourceCreditStatus==='verified'&&finite(option.sourceCredits)&&option.sourceCredits>=option.credits&&option.sourceCreditSystem===units&&list(option.sourceIds).length>0&&list(option.sourceIds).every(id=>safeUrl(sources.get(id)?.url))&&(!requirement.code||key(option.receivingCode)===key(requirement.code));
  const completeLedger=total!==null&&near(sum(requirements,row=>finite(row.credits)?row.credits:0),total);
  const assigned=new Map();for(const row of rows){if(!assigned.has(row.requirementId))assigned.set(row.requirementId,[]);assigned.get(row.requirementId).push(row);}const documentedOptionRequirementIds=[],eligibleOpenRequirementIds=[];
  const criticalReviews=policyReviews(program).some(check=>check&&typeof check==='object'&&!['verified','confirmed','resolved','not-applicable','published'].includes(check.status)&&/major|upper|residen|transfer|external|provider|fourYear/i.test(check.field||''));
  const fitAssessmentComplete=!unknowns.some(item=>item.field.startsWith('providerMaxCredits:'))&&remainingCapacity!==null&&!invalidAllocation&&!unclassifiedCredits&&!criticalReviews&&upperMinimum!==null&&majorMinimum!==null&&fourKnown&&!assumptions.length&&timingAllowed!==false&&!(input.enrolled===true&&timingAllowed===null)&&!['needs-date','needs-enrollment-status'].includes(timingStatus);
  for(const requirement of requirements){
   const current=assigned.get(requirement.id)||[],fixed=current.filter(row=>!(row.status==='planned'&&university(row))),openCredits=requirement.credits-sum(fixed,row=>row.credits);if(requirement.institutionalOnly||openCredits<0.001)continue;
   const options=list(requirement.options).filter(option=>canonicalOption(requirement,option));if(options.length)documentedOptionRequirementIds.push(requirement.id);
   if(!fitAssessmentComplete||remainingCapacity===null||remainingCapacity<0.001)continue;
   const eligible=options.some(option=>{
    const type=alternative(option),name=provider(option.provider);
    if(sourceKeys(option).some(alias=>actions.has(alias))||type===null||option.credits>openCredits+0.001||option.credits>remainingCapacity+0.001)return false;
    if(type===true&&(altLimit===null||used(alt)+option.credits>altLimit+0.001))return false;
    if(providers[name]?.limit!==null&&providers[name]?.limit!==undefined&&used(providers[name])+option.credits>providers[name].limit+0.001)return false;
    const trial=[...rows.filter(row=>row.requirementId!==requirement.id||!(row.status==='planned'&&university(row))),{requirementId:requirement.id,credits:option.credits,option,status:'planned'}];
    const perRequirement=new Map();for(const row of trial){if(!perRequirement.has(row.requirementId))perRequirement.set(row.requirementId,[]);perRequirement.get(row.requirementId).push(row);}
    const remaining=row=>Math.max(0,row.credits-sum(perRequirement.get(row.id)||[],item=>item.credits));
    const possibleUpper=sum(requirements,row=>sum((perRequirement.get(row.id)||[]).filter(item=>item.option.upper===true),item=>item.credits)+(row.upper===true?remaining(row):0));
    const possibleMajorUniversity=sum(requirements.filter(major),row=>sum((perRequirement.get(row.id)||[]).filter(university),item=>item.credits)+remaining(row));
    if(possibleUpper+0.001<upperMinimum||possibleMajorUniversity+0.001<majorMinimum)return false;
    if(hasFour){const possibleFour=sum(requirements,row=>sum((perRequirement.get(row.id)||[]).filter(qualifiesFour),item=>item.credits)+(includesReceiving===true?remaining(row):0));if(possibleFour+0.001<fourMinimum)return false;}
    if(requirement.upperOnly===true&&option.upper!==true)return false;
    if(finite(program.lowerDivisionTransferMaxCredits)&&option.upper!==true&&sum(trial.filter(row=>!university(row)&&row.option.upper!==true),row=>row.credits)>program.lowerDivisionTransferMaxCredits+0.001)return false;
    if(finite(program.upperDivisionTransferMaxCredits)&&option.upper===true&&sum(trial.filter(row=>!university(row)&&row.option.upper===true),row=>row.credits)>program.upperDivisionTransferMaxCredits+0.001)return false;
    return true;
   });if(eligible)eligibleOpenRequirementIds.push(requirement.id);
  }
  if(remainingCapacity!==null&&remainingCapacity<0)warn('transfer-cap-exceeded','The plan reserves more outside credits than the school’s transfer limit permits.');
  if(altLimit!==null&&used(alt)>altLimit+0.001)warn('alternative-cap-exceeded','The plan exceeds the combined alternative-credit limit.');
  const modeledOnly=residencyCeilingOnly||conservativeResidency;
  return {version:1,creditSystem:units,evidence:'planning-capacity-not-an-award',policyBasis:assumptions.length?'student-provided':residencyCeilingOnly?'residency-ceiling-only':conservativeResidency?'conservative-planning-bound':'program-policy',verifiedPolicy:assumptions.length===0&&transferLimit!==null,...(modeledOnly?{...(residencyCeilingOnly?{programTransferPermission:'not-established'}:{}),modeledBounds:{transferLimit:modeledTransferLimit,remainingCapacity:invalidAllocation||modeledTransferLimit===null?null:modeledTransferLimit-used(all),policyHeadroom:modeledTransferLimit===null?null:modeledTransferLimit-used(all),universityMinimum:residency}}:{}),assumedPolicyFields:[...new Set(assumptions)],totalCredits:total,completeRequirementLedger:completeLedger,unallocatedRequirementCredits:total===null?null:Math.max(0,total-sum(requirements,row=>finite(row.credits)?row.credits:0)),acceptedCredits:all.accepted,plannedCredits:all.planned,reportedCredits:all.reported,reservedCredits:reserved(all),unclassifiedCredits,transferLimit,remainingCapacity,policyHeadroom,overCapacityCredits:remainingCapacity===null?null:Math.max(0,-remainingCapacity),additionalTransferCurrentlyAllowed:residencyCeilingOnly&&timingAllowed!==false?null:timingAllowed,alternative:{limit:altLimit,...alt,reserved:reserved(alt),remaining:altLimit===null?null:altLimit-used(alt)},providers,university:{minimum:conservativeResidency?null:residency,...school,remainingMinimum:conservativeResidency||residency===null?null:Math.max(0,residency-school.accepted)},constraints:{upper:upperConstraint,major:majorConstraint,fourYear:fourConstraint,timing},fitAssessmentComplete,documentedOptionRequirementIds,eligibleOpenRequirementIds,unknowns,warnings};
 }
 return Object.freeze({evaluate});
}));
