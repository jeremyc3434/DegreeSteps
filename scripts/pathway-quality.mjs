/* Catalog research quality. Never awards student credit or runs the optimizer. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import Planner from '../dist/planner.js';
import {SOURCE_FRESHNESS_DAYS} from './source-freshness.mjs';

const list=value=>Array.isArray(value)?value:[];
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const near=(left,right)=>Math.abs(left-right)<0.001;
const text=value=>typeof value==='string'?value.trim():'';
const day=86400000;
const level=value=>({bachelor:'bachelor',bachelors:'bachelor',associate:'associate',associates:'associate',master:'master',masters:'master',doctorate:'doctorate',doctoral:'doctorate',specialist:'specialist'})[text(value).toLowerCase().replace(/[^a-z]/g,'')]||null;
const format=value=>/^(online)$/i.test(text(value))?'online':/^(residential|campus|on campus)$/i.test(text(value))?'campus':/^(hybrid)$/i.test(text(value))?'hybrid':null;
const unique=values=>[...new Set(values.filter(Boolean))].sort();
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
function date(value){if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))return null;const stamp=Date.parse(value+'T00:00:00Z');return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value?stamp:null;}
function https(value){try{const address=new URL(value);return address.protocol==='https:'&&!address.username&&!address.password?address.href:null;}catch{return null;}}
function sourceMap(model){return new Map(list(model?.sources).map(source=>[source.id,source]));}
function bound(sources,ids){return list(ids).length>0&&ids.every(id=>https(sources.get(id)?.url));}
function sourceDate(source){return [source?.checked,source?.checkedOn,source?.checkedAt].find(value=>date(value)!==null)||null;}
function assertDate(value){if(date(value)===null)throw Error('Use a real quality-review date in YYYY-MM-DD format.');}
function idFor(modelId,code,value){return String(modelId||'unidentified')+':'+code+':'+createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,16);}
function finding(model,category,code,message,extra={}){
 const requirementIds=unique(list(extra.requirementIds)),optionIds=unique(list(extra.optionIds)),sourceIds=unique(list(extra.sourceIds));
 const value={category,code,message,requirementIds,optionIds,sourceIds,field:extra.field||null};
 return {id:idFor(model?.id,code,value),modelId:model?.id||null,category,code,message,owner:category==='student-task'?'student':'research',blocking:category==='missing-research'||category==='conditional-policy',scope:optionIds.length?'option':'program',...extra,requirementIds,optionIds,sourceIds};
}

// These statements delimit a baseline; they do not establish a missing academic fact.
// Unknown notes deliberately remain research findings instead of being blanket-cleared.
function scopeNote(message){
 if(/^(?:Individual catalog eligibility, state CPA eligibility, course currency and registration availability depend on the student; this plan does not make a licensure or admissions decision|Personal admission\/catalog eligibility, course currency and future registration availability depend on the individual record)\.$/.test(message))return 'student-task';
 if(/^This (?:baseline|model|plan) uses (?:the )?standard nonmilitary residency; military, foreign-credit and Edison Accelerate scenarios need their applicable policies\.$/.test(message)||/^The standard nonmilitary residency route is modeled\. Military enrollment, foreign-credit rules and Edison Accelerate require a separately evaluated scenario\.$/.test(message))return 'student-task';
 if(/^Published (?:standard )?tuition is a (?:provisional )?planning basis; (?:books, provider subscriptions and applicable fees are separate|provider subscriptions, books and applicable fees remain separate)\.$/.test(message))return 'estimate';
 if(/^Existing receiving-school (?:transfer candidates|awards) retain their original provider(?:\/version\/format restrictions|, course-version, credit-unit, delivery and individual-evaluation conditions)\. No (?:additional )?provider award is inferred from (?:a matching course title|a course title)\.$/.test(message))return 'student-task';
 return null;
}
// Legacy importers emitted prose for several distinct questions. Keep those
// strings auditable, but classify the question from current scoped evidence.
// New batch adapters can emit the same typed topics directly; an unknown topic
// or an unproved topic remains a normal blocking research item.
const wguNoticeTopics=new Map([
 ['WGU course identifiers are not printed in the guide; titles are retained without invented course codes.','curriculum-identifiers'],
 ['University courses without an outside option are not proof that no transfer exists. Additional approved provider matches require further current program-specific research.','additional-transfer-options'],
 ['Confirm the student’s applicable program catalog; the official program-guide version is recorded above.','personal-catalog-selection'],
 ['These are the complete named standard-path courses in the cited WGU guide. Current individual transfer approval and receiving level remain unresolved on each outside option.','selected-transfer-awards']
]);
function currentSource(source,asOf){
 const checked=date(sourceDate(source)),now=date(asOf);
 return https(source?.url)&&checked!==null&&checked<=now&&now-checked<SOURCE_FRESHNESS_DAYS*day;
}
function officialWgu(source){
 try{const url=new URL(source?.url);return source.kind==='university'&&url.protocol==='https:'&&!url.username&&!url.password&&(url.hostname==='wgu.edu'||url.hostname.endsWith('.wgu.edu'));}catch{return false;}
}
function reviewedWguLedger(model,sources,asOf){
 const review=model?.curriculumReview,requirements=list(model?.requirements),catalog=text(model?.catalogYear||model?.catalog);
 if(model?.school!=='Western Governors University'||level(model.level)!=='bachelor'||format(model.format)!=='online'||model.creditSystem!=='competency-unit'||model.auditProvenance?.status==='student-provided'||!/^20\d{2}(?:0[1-9]|1[0-2])$/.test(catalog))return null;
 if(review?.status!=='current-complete-named-ledger'||review.catalog!==catalog||!Number.isInteger(review.programId)||review.programId<=0||!text(review.programCode)||!Number.isInteger(review.recordVersion)||review.recordVersion<=0||!/^[a-f0-9]{64}$/.test(review.ledgerSha256||''))return null;
 const reviewDate=date(review.checkedOn),now=date(asOf),ids=list(review.sourceIds);
 if(reviewDate===null||reviewDate>now||now-reviewDate>=SOURCE_FRESHNESS_DAYS*day||ids.length<2||new Set(ids).size!==ids.length)return null;
 const scoped=source=>officialWgu(source)&&currentSource(source,asOf)&&sourceDate(source)===review.checkedOn&&source.scope?.schoolName===model.school&&source.scope?.programId===review.programId&&source.scope?.programCode===review.programCode&&source.scope?.catalogYear===catalog&&source.scope?.level==='bachelor'&&source.scope?.modality==='online'&&source.scope?.creditSystem==='competency-unit';
 const evidence=ids.map(id=>sources.get(id));
 if(!evidence.every(scoped)||!evidence.some(source=>source.publicRecordId===review.programId&&source.publicRecordVersion===review.recordVersion&&source.approvalStatus==='Approved'&&source.inactiveProgram===0))return null;
 if(!finite(model.totalCredits)||model.totalCredits<=0||!requirements.length||new Set(requirements.map(row=>row.id)).size!==requirements.length||!near(requirements.reduce((sum,row)=>sum+(finite(row.credits)?row.credits:0),0),model.totalCredits))return null;
 if(requirements.some(row=>!text(row.id)||!text(row.title)||!finite(row.credits)||row.credits<=0||row.researchGap||!list(row.sourceIds).some(id=>ids.includes(id))))return null;
 return {sourceIds:ids,catalog,review};
}
function completeNamedBaseline(model,plan){
 const requirements=list(model?.requirements),rows=list(plan?.rows),byId=new Map(requirements.map(row=>[row.id,row]));
 return plan?.validation?.academicCountsValid===true&&plan?.validation?.policyChecksComplete===true&&requirements.length>0&&rows.length===requirements.length&&new Set(rows.map(row=>row.requirementId)).size===rows.length&&rows.every(row=>{
  const requirement=byId.get(row.requirementId),option=list(requirement?.options).find(option=>option.id===row.option?.id&&option.provider===row.option?.provider&&option.code===row.option?.code);
  return requirement&&row.status==='planned'&&!row.selectionRequired&&option&&!option.selectionRequired&&text(option.code)&&text(option.title)&&near(row.credits,requirement.credits)&&near(option.credits,requirement.credits);
 });
}
const identityAuthorities={
 CLEP:{domains:['clep.collegeboard.org'],aceOrganizationId:'e9089b28-9016-e811-810f-5065f38bf0e1',acePrefix:'CLEP',names:['clep','collegeboard','collegeboardscollegelevelexaminationprogramclep']},
 Sophia:{domains:['sophia.org'],aceOrganizationId:'76099b28-9016-e811-810f-5065f38bf0e1',acePrefix:'SOPH',names:['sophia','sophialearning','sophialearningllc']},
 'Study.com':{domains:['study.com'],aceOrganizationId:'82099b28-9016-e811-810f-5065f38bf0e1',acePrefix:'SDCM',names:['studycom','studycomllc']},
 StraighterLine:{domains:['straighterline.com'],aceOrganizationId:'80099b28-9016-e811-810f-5065f38bf0e1',acePrefix:'OOSL',names:['straighterline']},
 Saylor:{domains:['saylor.org'],aceOrganizationId:'68099b28-9016-e811-810f-5065f38bf0e1',acePrefix:'SAYA',names:['saylor','sayloracademy','sayloruniversity']}
};
const normalizedIdentity=value=>text(value).toLowerCase().replace(/[^a-z0-9]/g,'');
function declaredIdentityMatches(source,option,authority){
 const aliases=new Set([option.code,option.aceId,option.providerCourseCode,...list(option.codeAliases)].map(normalizedIdentity).filter(Boolean));
 for(const provider of [source.provider,source.scope?.provider,source.observed?.provider])if(provider!==undefined&&!authority.names.includes(normalizedIdentity(provider)))return false;
 for(const codes of [source.courseCodes,source.scope?.courseCodes])if(codes!==undefined&&(!Array.isArray(codes)||!codes.length||!codes.some(code=>aliases.has(normalizedIdentity(code)))))return false;
 for(const record of [source,source.observed,source.reviewedFacts]){
  if(!record||typeof record!=='object')continue;
  for(const value of [record.aceId,record.providerCourseCode])if(value!==undefined&&!aliases.has(normalizedIdentity(value)))return false;
  if(record.sourceCredits!==undefined&&!near(record.sourceCredits,option.sourceCredits)||record.sourceCreditSystem!==undefined&&record.sourceCreditSystem!==option.sourceCreditSystem||record.offered===false)return false;
  for(const key of ['recommendationStart','recommendationEnd'])if(record[key]!==undefined&&record[key]!==option[key])return false;
  const version=record.aceVersion??record.courseVersion;
  if(version!==undefined&&String(version)!==String(option.courseVersion??option.version))return false;
 }
 const aceCode=text(option.aceId||option.code).toUpperCase();
 return !/^[A-Z]{4}-\d{4}$/.test(aceCode)||aceCode.startsWith(authority.acePrefix+'-');
}
/** Publisher identity is independent from the receiving university award.
 * Provider pages and exact ACE/Credly recommendation exhibits are both valid
 * primary sources. Domain, declared issuer/course bindings and current dates
 * must agree; an arbitrary accreditor or another school's map never qualifies. */
export function isIndependentProviderIdentitySource(source,option,{asOf}={}){
 assertDate(asOf);
 const authority=identityAuthorities[option?.provider];
 if(!authority||!currentSource(source,asOf)||officialWgu(source)||!declaredIdentityMatches(source,option,authority))return false;
 const url=new URL(source.url),host=url.hostname,owns=domain=>host===domain||host.endsWith('.'+domain),roles=list(source.roles);
 if(source.roles!==undefined&&!roles.some(role=>['provider-identity','source-credit-recommendation','recommendation-period'].includes(role)))return false;
 if(authority.domains.some(owns))return !source.kind||source.kind==='provider';
 if(owns('acenet.edu')){
  if(!['ace','accreditor'].includes(source.kind)||!/^\/National-Guide\/Pages\/Course\.aspx$/i.test(url.pathname)||!roles.includes('provider-identity'))return false;
  const cid=url.searchParams.get('cid'),organizationId=url.searchParams.get('oid'),organization=url.searchParams.get('org');
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cid||'')||organizationId&&organizationId.toLowerCase()!==authority.aceOrganizationId||organization&&!authority.names.includes(normalizedIdentity(organization)))return false;
  return organizationId?.toLowerCase()===authority.aceOrganizationId||Boolean(organization&&authority.names.includes(normalizedIdentity(organization)));
 }
 if(owns('credly.com')){
  // Public organization recommendation pages are source documents. A learner's
  // individual awarded badge is not a provider-course definition.
  const organization=url.pathname.match(/^\/(?:org|organizations)\/([^/]+)\/badge\//i)?.[1],issuer=normalizedIdentity(organization),knownIssuer=authority.names.includes(issuer)||['americancounciloneducation','americancounciloneducationace'].includes(issuer);
  return ['ace','accreditor','provider'].includes(source.kind)&&roles.includes('provider-identity')&&knownIssuer&&authority.names.includes(normalizedIdentity(source.provider||source.scope?.provider))&&list(source.courseCodes).some(code=>[option.code,option.aceId,option.providerCourseCode,...list(option.codeAliases)].some(value=>normalizedIdentity(value)===normalizedIdentity(code)));
 }
 return false;
}
function reviewedSelectedAwards(model,plan,sources,asOf){
 const selected=selectedOptions(model,plan).filter(({option})=>option?.provider!=='University');
 if(!selected.length)return false;
 return selected.every(({requirement,option})=>{
  const award=option.mappingEvidence,identity=option.sourceCreditVerification,awardIds=list(award?.sourceIds),identityIds=list(option.identitySourceIds);
  if(mappingFinding(model,requirement,option,{asOf})||option.evidence!=='published'||option.evidenceType!=='official-receiving-school-equivalency'||!text(option.mappingReviewId)||date(option.mappingChecked)===null||date(option.mappingChecked)>date(asOf)||date(asOf)-date(option.mappingChecked)>=SOURCE_FRESHNESS_DAYS*day||option.eligibilityReview?.providerReviewPending===true&&!hasReviewedCourseEligibility(model,requirement,option,{asOf})||option.eligibilityReview?.eligibleToStart===false)return false;
  if(award?.schoolName!==model.school||award.programName!==model.title||award.catalogYear!==text(model.catalogYear||model.catalog)||award.level!=='bachelor'||award.modality!=='online'||award.provider!==option.provider||award.providerCourseCode!==option.code||award.receivingCode!==requirement.code||!near(award.credits,option.credits)||award.creditSystem!==model.creditSystem||!bound(sources,awardIds)||!awardIds.every(id=>list(option.sourceIds).includes(id)))return false;
  if(!awardIds.every(id=>{const source=sources.get(id);return officialWgu(source)&&currentSource(source,asOf)&&source.scope?.schoolName===model.school&&source.scope?.programName===model.title&&source.scope?.catalogYear===award.catalogYear&&source.scope?.level==='bachelor'&&source.scope?.modality==='online'&&list(source.roles).includes('receiving-map');}))return false;
  return option.sourceCreditStatus==='verified'&&finite(option.sourceCredits)&&option.sourceCredits>0&&['semester','quarter','competency-unit'].includes(option.sourceCreditSystem)&&near(identity?.credits,option.sourceCredits)&&identity?.creditSystem===option.sourceCreditSystem&&bound(sources,identityIds)&&identityIds.every(id=>!awardIds.includes(id)&&isIndependentProviderIdentitySource(sources.get(id),option,{asOf}))&&bound(sources,identity?.sourceIds)&&identity.sourceIds.every(id=>!awardIds.includes(id)&&isIndependentProviderIdentitySource(sources.get(id),option,{asOf}));
 });
}
function noticeModelDigest(model){
 const canonical=value=>Array.isArray(value)?value.map(canonical):plain(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
 const {unresolved,...academic}=model;
 return createHash('sha256').update(JSON.stringify(canonical(academic))).digest('hex');
}
function compiledNoticeBaseline(model,input,{asOf,sources}){
 const proof=input.noticeCompilation,choices=proof?.baselineOptionSelections,requirements=list(model.requirements);
 if(proof?.version!==1||proof.modelId!==model.id||proof.catalog!==text(model.catalogYear||model.catalog)||proof.modality!==format(model.format)||proof.creditSystem!==model.creditSystem||proof.academicInputSha256!==noticeModelDigest(model)||date(proof.classifiedAsOf)===null||date(proof.classifiedAsOf)>date(asOf)||!plain(choices)||Object.keys(choices).length!==requirements.length)return null;
 if(!list(input.sourceIds).every(id=>proof.sourceReviewDates?.[id]===sourceDate(sources.get(id)))||requirements.some(row=>!text(choices[row.id])||!list(row.options).some(option=>option.id===choices[row.id])))return null;
 try{return Planner.generate(model,{providers:unique(requirements.flatMap(row=>list(row.options).map(option=>option.provider)).filter(provider=>provider!=='University')),allowConditional:true,priority:'transfer',completed:[],optionSelections:choices});}catch{return null;}
}
function classifyScopedNotice(model,input,{asOf,plan,sources}){
 const typed=plain(input)&&input.kind==='degree-research-notice'&&input.scope===undefined&&input.appliesWhen===undefined&&input.requirementIds===undefined&&input.optionIds===undefined&&['curriculum-identifiers','additional-transfer-options','personal-catalog-selection','selected-transfer-awards'].includes(input.topic)&&input.status===(input.topic==='personal-catalog-selection'?'personal-task':'informational');
 const topic=typeof input==='string'?wguNoticeTopics.get(input):typed?input.topic:null;
 if(!topic)return null;
 const ledger=reviewedWguLedger(model,sources,asOf);
 if(!ledger||typed&&(!bound(sources,input.sourceIds)||!input.sourceIds.every(id=>ledger.sourceIds.includes(id))))return null;
 const compiledBaseline=typed&&input.noticeCompilation?compiledNoticeBaseline(model,input,{asOf,sources}):null;
 if(typed&&input.noticeCompilation&&!compiledBaseline)return null;
 const common={blocking:false,classificationBasis:'current-scoped-ledger-and-typed-question',sourceIds:[...ledger.sourceIds],field:topic};
 if(topic==='curriculum-identifiers')return {category:'missing-research',code:'curriculum-identifier-format',...common};
 if(topic==='personal-catalog-selection')return {category:'student-task',code:'personal-catalog-selection',executionRequired:true,...common};
 const evaluatedPlan=plan||compiledBaseline;
 if(!completeNamedBaseline(model,evaluatedPlan))return null;
 if(topic==='additional-transfer-options')return {category:'missing-research',code:'additional-transfer-options',...common};
 if(topic==='selected-transfer-awards'&&reviewedSelectedAwards(model,evaluatedPlan,sources,asOf))return {category:'missing-research',code:'selected-transfer-awards-reviewed',...common};
 return null;
}
/** Compile source-proven notice states for the student planner as well as the
 * publication report. This changes notice metadata only: no academic course,
 * transfer award, numeric rule, source review date or learner record is changed. */
export function compileScopedResearchNotices(model,{asOf}={}){
 assertDate(asOf);
 const notices=list(model?.unresolved),known=note=>typeof note==='string'?wguNoticeTopics.has(note):plain(note)&&note.kind==='degree-research-notice';
 if(!notices.some(known))return model;
 const sources=sourceMap(model),providers=unique(list(model.requirements).flatMap(row=>list(row.options).map(option=>option.provider)).filter(provider=>provider!=='University'));
 let plan=null;
 try{plan=Planner.generate(model,{providers,allowConditional:true,priority:'transfer',completed:[]});}catch{/* A failed baseline cannot support a nonblocking compilation. */}
 const unresolved=notices.map(input=>{
  if(!known(input))return input;
  const message=typeof input==='string'?input:text(input.message),proof=classifyScopedNotice(model,input,{asOf,plan,sources});
  if(!proof){
   if(typeof input==='string')return input;
   return {...input,status:'unresolved',owner:'DegreeSteps',blocking:true,noticeProofStatus:'needs-current-scoped-evidence'};
  }
  const topic=typeof input==='string'?wguNoticeTopics.get(input):input.topic;
  return {...(plain(input)?input:{}),kind:'degree-research-notice',topic,message,status:proof.category==='student-task'?'personal-task':'informational',owner:proof.category==='student-task'?'student':'DegreeSteps',blocking:false,sourceIds:[...proof.sourceIds],noticeProofStatus:'current-scoped-evidence',noticeCompilation:{version:1,modelId:model.id,catalog:text(model.catalogYear||model.catalog),modality:format(model.format),creditSystem:model.creditSystem,classificationCode:proof.code,classifiedAsOf:asOf,academicInputSha256:noticeModelDigest(model),baselineOptionSelections:Object.fromEntries(list(plan?.rows).map(row=>[row.requirementId,row.option?.id||null])),sourceReviewDates:Object.fromEntries(proof.sourceIds.map(id=>[id,sourceDate(sources.get(id))]))}};
 });
 return {...model,unresolved};
}
function selectedOptions(model,plan){
 const requirements=new Map(list(model?.requirements).map(row=>[row.id,row]));
 if(!plan)return list(model?.requirements).flatMap(requirement=>list(requirement.options).map(option=>({requirement,option})));
 return list(plan.rows).filter(row=>row.status==='planned'&&row.option).map(row=>{
  const requirement=requirements.get(row.requirementId),option=list(requirement?.options).find(option=>option.id===row.option.id&&option.provider===row.option.provider&&option.code===row.option.code);
  return {requirement,option:option||row.option};
 });
}
function selectedNote(note,plan){
 if(!plan||note.scope!=='selected-options')return true;
 return list(plan.rows).some(row=>row.status==='planned'&&row.option&&(!note.requirementIds||note.requirementIds.includes(row.requirementId))&&(!note.optionIds||note.optionIds.includes(row.option.id))&&(!note.selectionRequiredOnly||row.selectionRequired||row.option.selectionRequired));
}
function reviewedCategoryPlacement(model,requirement,option,sources){
 const award=option?.mappingEvidence,placement=option?.degreePlacementEvidence;
 return option?.categoryPlacementReviewed===true&&option.evidenceType==='official-receiving-school-equivalency'&&option.receivingMapStatus==='published-institutional-category'&&option.mappingResearchClosed===true&&
  text(option.receivingCategory)&&award?.receivingCategory===option.receivingCategory&&placement?.receivingCategory===option.receivingCategory&&
  award.schoolName===model.school&&award.publisher===model.school&&award.provider===option.provider&&award.providerCourseCode===option.code&&near(award.credits,option.credits)&&award.creditSystem===model.creditSystem&&bound(sources,award.sourceIds)&&
  placement.modelId===model.id&&placement.schoolName===model.school&&placement.catalogYear===model.catalogYear&&placement.modality===format(model.format)&&placement.requirementId===requirement.id&&near(placement.actualAllocatedCredits,option.credits)&&placement.creditSystem===model.creditSystem&&bound(sources,placement.sourceIds)&&
  (placement.placementType==='general-category'&&requirement.category==='general'||placement.placementType==='free-elective-category'&&requirement.freeElective===true);
}
const proofText=value=>text(value).normalize('NFKC').replace(/\s+/g,' ');
const proofCode=value=>text(value).toUpperCase().replace(/[^A-Z0-9]/g,'');
const proofHash=value=>text(value).replace(/^sha256:/,'');
function capturedEligibilitySource(source,expected,asOf){
 if(!currentSource(source,asOf)||!/^[a-f0-9]{64}$/.test(expected||'')||!/^content\/source-captures\/[a-f0-9]{16}\.txt$/.test(source.capture||''))return null;
 const declared=[source.sha256,source.sourceContentHash].filter(Boolean);
 if(!declared.length||declared.some(value=>proofHash(value)!==expected))return null;
 try{
  const path=resolve(import.meta.dirname,'..',source.capture),body=readFileSync(path,'utf8'),meta=JSON.parse(readFileSync(path.replace(/\.txt$/,'.json'),'utf8'));
  if(createHash('sha256').update(body).digest('hex')!==expected||meta.sha256!==expected||meta.url!==source.url||!(meta.status>=200&&meta.status<300)||!Number.isFinite(Date.parse(meta.fetchedAt))||Date.parse(meta.fetchedAt)>date(asOf)+day)return null;
  return proofText(body);
 }catch{return null;}
}
/** Resolve only an exact institution-submitted course award. Generic provider
 * governance, degree placement and the student's own evaluation stay separate. */
export function hasReviewedCourseEligibility(model,requirement,option,{asOf}={}){
 if(date(asOf)===null)return false;
 const r=option?.courseEligibilityResolution,a=option?.mappingEvidence,e=option?.eligibilityReview,sources=sourceMap(model),catalog=text(model?.catalogYear||model?.catalog);
 if(model?.school!=='Thomas Edison State University'||model.auditProvenance?.status==='student-provided'||model.creditSystem!=='semester'||!['bachelor','associate'].includes(level(model.level))||!['online','campus'].includes(format(model.format)))return false;
 if(r?.kind!=='institution-submitted-course-award'||r.status!=='resolved'||!text(r.reviewId)||r.individualApproval!==false||r.providerApprovalStatusUnchanged!==true||r.enrollmentPermission!=='not-established-by-this-course-map'||e?.eligibleToStart===false)return false;
 if(date(r.checkedOn)===null||date(r.checkedOn)>date(asOf)||date(asOf)-date(r.checkedOn)>=SOURCE_FRESHNESS_DAYS*day||r.schoolName!==model.school||r.targetCatalog!==catalog||r.provider!==option.provider||r.creditSystem!==model.creditSystem||r.creditOrigin!=='alternative')return false;
 if(a?.claimOrigin!=='receiving-institution-submitted'||a.publisher!=='American Council on Education'||a.scope!=='university-course-equivalency'||a.individualApproval!==false||option.mappingResearchClosed!==true||option.receivingMapStatus!=='published-school-submitted'||option.evidenceType!=='school-submitted-equivalency')return false;
 for(const key of ['schoolName','provider','providerCourseCode','providerOrganizationCode','courseVersion','catalogYear','receivingCode','credits','creditSystem','creditOrigin'])if(r[key]!==a[key])return false;
 if(!/^20\d{2}-20\d{2}$/.test(r.catalogYear)||!Number.isInteger(r.courseVersion)||r.courseVersion<1||!finite(r.credits)||r.credits<=0||!near(r.credits,option.credits)||!/^[A-Z]+-\d{4}$/.test(text(r.receivingCode))||r.receivingCode!==option.receivingCode||proofCode(r.providerCourseCode)!==proofCode(option.aceId||option.code)||r.providerOrganizationCode!==option.providerCourseCode||r.courseVersion!==option.courseVersion)return false;
 if(option.sourceCreditStatus!=='verified'||!finite(option.sourceCredits)||option.sourceCredits<=0||option.sourceCreditSystem!=='semester'||!near(option.sourceCreditVerification?.credits,option.sourceCredits)||option.sourceCreditVerification?.creditSystem!=='semester')return false;
 if(r.recommendationStart!==option.recommendationStart||r.recommendationEnd!==option.recommendationEnd||date(r.recommendationStart)===null||date(r.recommendationEnd)===null||date(r.recommendationStart)>date(asOf)||date(r.recommendationEnd)<date(asOf))return false;
 const ids=list(r.sourceIds),receiving=list(r.receivingSourceIds),policy=list(r.policySourceIds),period=list(r.recommendationSourceIds),quotes=list(r.quotes);
 if(!receiving.length||policy.length<2||period.length!==1||!ids.length||new Set(ids).size!==ids.length||receiving.some(id=>!ids.includes(id)||!list(a.sourceIds).includes(id))||[...policy,...period].some(id=>!ids.includes(id))||ids.some(id=>!receiving.includes(id)&&!policy.includes(id)&&!period.includes(id))||Object.keys(r.sourceHashes||{}).length!==ids.length)return false;
 if(!receiving.some(id=>list(option.identitySourceIds).includes(id)&&list(option.recommendationPeriodSourceIds).includes(id)&&list(option.sourceCreditVerification?.sourceIds).includes(id)))return false;
 const bodies=new Map();
 for(const id of ids){const source=sources.get(id),body=capturedEligibilitySource(source,r.sourceHashes?.[id],asOf);if(!body)return false;bodies.set(id,body);}
 // These consecutive labeled fields belong to the original exhibit, not a
 // receiving-course title or a substring elsewhere in the page. Bind the full
 // source course/version and organization ID even if every declared copy was
 // changed together.
 if(!receiving.some(id=>{
  const printed=bodies.get(id).match(/(?:^|\s)ACE ID:\s*(\S+)\s+Version:\s*(\d+)\s+Organization['\u2019]s ID:\s*([A-Za-z0-9_-]+)(?:\s+\((?:[Ff]ormerly|[Pp]reviously)\s+[^()]+\))?\s+Organization:/);
  return printed&&printed[1]===text(option.aceId||option.code)&&Number(printed[2])===r.courseVersion&&printed[3]===r.providerOrganizationCode;
 }))return false;
 const printedDate=(body,value)=>{const [year,month,day]=value.split('-');return body.includes(value)||new RegExp('(?:^|[^0-9])0?'+Number(month)+'/0?'+Number(day)+'/'+year+'(?:[^0-9]|$)').test(body);};
 if(!receiving.some(id=>printedDate(bodies.get(id),r.recommendationStart)&&printedDate(bodies.get(id),r.recommendationEnd)))return false;
 // Read the original issuer's bounded recommendation table, not the separate
 // university receiving row. The quantities can legitimately differ.
 if(!receiving.some(id=>{
  const section=bodies.get(id).split('Credit Recommendation & Competencies')[1]?.split('Description')[0];
  if(!section?.includes('Credits (SH)'))return false;
  const quantities=[...section.matchAll(/(?:Lower-Division|Upper-Division) Baccalaureate\s+(\d+(?:\.\d+)?)/gi)].map(match=>Number(match[1]));
  return quantities.length>0&&near(quantities.reduce((sum,value)=>sum+value,0),option.sourceCredits);
 }))return false;
 const selection=r.recommendationPeriodSelection,periodSource=sources.get(period[0]);
 if(selection?.kind!=='ace-exact-exhibit-period-option'||selection.sourceId!==period[0]||selection.sourceHash!==r.sourceHashes[period[0]]||selection.sourceUrl!==periodSource.url||selection.courseVersion!==r.courseVersion||selection.recommendationStart!==r.recommendationStart||selection.recommendationEnd!==r.recommendationEnd||date(selection.checkedOn)===null||date(selection.checkedOn)>date(asOf))return false;
 try{
  const sourceUrl=new URL(selection.sourceUrl),selectedUrl=new URL(selection.optionValue,sourceUrl),cid=sourceUrl.searchParams.get('cid');
  if(sourceUrl.hostname!=='www.acenet.edu'||!/^\/National-Guide\/Pages\/Course\.aspx$/i.test(sourceUrl.pathname)||!cid||cid!==selection.courseId||selectedUrl.origin!==sourceUrl.origin||selectedUrl.pathname!==sourceUrl.pathname||selectedUrl.searchParams.get('cid')!==cid||!receiving.some(id=>new URL(sources.get(id).url).searchParams.get('cid')===cid))return false;
  const excerpt=readFileSync(resolve(import.meta.dirname,'..',periodSource.capture),'utf8'),options=[...excerpt.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)].filter(match=>/(?:^|\s)selected(?:\s|=|$)/i.test(match[1]));
  if(options.length!==1)return false;
  const unescape=value=>value.replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
  const value=unescape(options[0][1].match(/\bvalue\s*=\s*["']([^"']*)["']/i)?.[1]||''),label=proofText(unescape(options[0][2].replace(/<[^>]+>/g,'')));
  if(value!==selection.optionValue||label!==selection.periodLabel||!printedDate(label,r.recommendationStart)||!printedDate(label,r.recommendationEnd))return false;
  const meta=JSON.parse(readFileSync(resolve(import.meta.dirname,'..',periodSource.capture.replace(/\.txt$/,'.json')),'utf8'));
  if(meta.captureFormat!=='raw-html-recommendation-period-select-excerpt'||!/^[a-f0-9]{64}$/.test(meta.rawResponseSha256||''))return false;
 }catch{return false;}
 if(quotes.some(q=>!ids.includes(q?.sourceId)||proofText(q.text).length<12||!bodies.get(q.sourceId).includes(proofText(q.text)))||ids.some(id=>!quotes.some(q=>q.sourceId===id)))return false;
 const receivingQuotes=quotes.filter(q=>receiving.includes(q.sourceId));
 // The catalog, receiving school, quantity and full code must be one printed
 // row. Independent occurrences in a larger legitimate quotation do not bind
 // an unrelated credit quantity to that receiving award.
 const receivingRow=proofText([r.catalogYear,model.school,String(r.credits),r.receivingCode].join(' '));
 if(!receivingQuotes.some(q=>(' '+proofText(q.text)+' ').includes(' '+receivingRow+' ')))return false;
 if(!receivingQuotes.some(q=>proofCode(q.text).includes(proofCode(r.providerCourseCode))&&new RegExp('Version:\\s*'+r.courseVersion+'(?:\\s|$)').test(proofText(q.text))))return false;
 for(const id of receiving){const source=sources.get(id);try{const url=new URL(source.url);if(url.hostname!=='www.acenet.edu'||!/^\/National-Guide\/Pages\/Course\.aspx$/i.test(url.pathname)||!['ace','accreditor'].includes(source.kind)||!list(source.roles).includes('receiving-institution-submitted-equivalency')||!isIndependentProviderIdentitySource(source,option,{asOf}))return false;}catch{return false;}}
 for(const id of policy){const source=sources.get(id);try{const url=new URL(source.url);if(!(url.hostname==='tesu.edu'||url.hostname.endsWith('.tesu.edu'))||source.kind!=='university'||!list(source.roles).some(role=>['provider-policy','transfer-policy'].includes(role)))return false;}catch{return false;}}
 if(!policy.some(id=>new URL(sources.get(id).url).pathname==='/student-resources/transfer-credits/send-transcripts.php')||!policy.some(id=>new URL(sources.get(id).url).pathname==='/admissions/methods-of-earning-credit/educational-provider-review.php'))return false;
 return true;
}
export function mappingFinding(model,requirement,option,{asOf}={}){
 const sources=sourceMap(model),details={requirementIds:[requirement?.id],optionIds:[option?.id],sourceIds:list(option?.sourceIds)};
 if(option?.provider==='University')return null;
 const typedCategory=['general-category','free-elective-category'].includes(option?.allocationType)&&!text(option?.receivingCode);
 const receivingIdentity=typedCategory?reviewedCategoryPlacement(model,requirement,option,sources):text(option?.receivingCode||requirement?.code);
 if(!text(option?.code)||!receivingIdentity||!bound(sources,option?.sourceIds))return finding(model,'missing-research','mapping-evidence','An outside course needs its exact source identity, receiving award and usable evidence references.',details);
 const eligibility=option.eligibilityReview,documented=option.mappingResearchClosed===true&&/^published-/.test(option.receivingMapStatus||'');
 if(eligibility?.eligibleToStart===false||eligibility?.providerReviewPending===true&&!hasReviewedCourseEligibility(model,requirement,option,{asOf}))return finding(model,'conditional-policy','provider-eligibility','The provider review remains provisional or unresolved. A receiving-course match and an individual credit award are separate claims.',{...details,sourceIds:[...details.sourceIds,...list(eligibility.sourceIds)],mappingDocumented:documented,evidenceStrength:documented?'documented':'conditional'});
 if(/same.school.*(?:another degree|other degree)|exact degree.*require confirmation|researched in another degree/i.test(option.mappingScope||''))return finding(model,'missing-research','mapping-scope','A receiving match researched for another pathway needs an explicit applicable school, format and catalog scope.',details);
 if(option.evidence==='published')return null;
 if(option.evidence!=='conditional')return finding(model,'missing-research','mapping-status','The outside award has no published or reviewed conditional mapping status.',details);
 if(documented&&list(option.conditions).length>0&&list(option.conditions).every(condition=>!/unknown|pending|unverified|provisional|confirm.*(?:school|equival|policy|program|course|grade|award)|var(?:y|ies) by degree|program.specific/i.test(condition)&&/individual|transcript|pass(?:ing)?|minimum grade|before.*enroll|complete.*before|recommendation (?:window|period).*\d{4}/i.test(condition)))return finding(model,'student-task','documented-personal-conditions','The receiving match is documented; the student must satisfy its published personal conditions.',{...details,blocking:false,evidenceStrength:'documented',executionRequired:true});
 if(/var(?:y|ies) by degree|confirm.*exact program|program.specific|receiving.*title/i.test(list(option.conditions).join(' '))||option.evidenceType==='provider-partnership')return finding(model,'missing-research','mapping-applicability','A provider or title-level match still needs exact receiving-program applicability.',details);
 return finding(model,'conditional-policy','conditional-award','The selected outside award has documented conditions that have not been cleared as enrollment-ready.',{...details,evidenceStrength:'conditional'});
}

/** Resolutions that rest on what a published source says (or does not say). Each needs its quote and a linked source. */
export const EVIDENCE_RESOLUTIONS=Object.freeze(['no-separate-limit-published','non-binding-for-plan','published-current-catalog']);
function quotedResolution(check,sources){
 const quotes=list(check?.quotes),ids=list(check?.sourceIds);
 return quotes.length>0&&bound(sources,ids)&&quotes.every(quote=>text(quote?.text)&&ids.includes(quote?.sourceId));
}
// A disclosed source conflict is the one reviewed way a school-level research note stops blocking a plan from opening. It is narrow
// on purpose: Walden's two handbook transfer rows for a master's program that proposes no incoming award, priced with no transfer.
// The plan stays confirm-with-school (never publication-ready); every other unresolved note keeps blocking, and any missing proof
// below returns null so the note falls back to the ordinary blocking research item.
const DISCLOSED_ROWS={'may-2024-or-later':{label:'May 2024 or later',creditSystem:'quarter'},'before-may-2024':{label:'Before May 2024',creditSystem:'semester'}};
const squash=value=>text(value).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').toLowerCase();
function waldenHandbookSource(source,asOf,{host=false}={}){
 try{const url=new URL(source?.url);return source.kind==='university'&&url.protocol==='https:'&&!url.username&&!url.password&&(!host||url.hostname==='waldenu.edu'||url.hostname.endsWith('.waldenu.edu'))&&currentSource(source,asOf);}catch{return false;}
}
export function disclosedConflictProof(model,input,{asOf}={}){
 if(!plain(input)||input.kind!=='disclosed-source-conflict'||input.topic!=='handbook-transfer-rows'||input.status!=='disclosed'||input.resolution!=='confirm-with-school'||input.estimateAssumesNoTransfer!==true)return null;
 if(model?.school!=='Walden University'||level(model.level)!=='master'||format(model.format)!=='online'||model.creditSystem!=='semester'||model.pricing?.model!=='subscription'||!plain(model.policyEvidence?.externalMaxCredits))return null;
 // No incoming award may be proposed: the conflict only matters to a student who counts transfer credit, which this plan never does.
 if(list(model.requirements).some(row=>list(row.options).some(option=>option?.provider!=='University')))return null;
 const sources=sourceMap(model),rows=list(input.rows),catalog=sources.get(input.catalogSourceId);
 if(rows.length!==2||new Set(rows.map(row=>row?.id)).size!==2||!rows.every(row=>plain(row)&&Object.hasOwn(DISCLOSED_ROWS,row.id)))return null;
 if(!waldenHandbookSource(catalog,asOf,{host:true})||!list(model.policySourceIds).includes(catalog.id)||catalog.id===rows[0].sourceId)return null;
 const out=[];
 for(const row of rows){
  const spec=DISCLOSED_ROWS[row.id],source=sources.get(row.sourceId),quote=squash(row.quote),excluded=list(row.excludedCourses);
  if(!waldenHandbookSource(source,asOf)||!list(model.policySourceIds).includes(row.sourceId)||row.creditSystem!==spec.creditSystem||!finite(row.credits)||row.credits<=0||!excluded.length||!excluded.every(code=>text(code)&&quote.includes(squash(code))))return null;
  if(!quote.includes(squash(row.credits+' '+row.creditSystem+' credits'))||!/starting|beginning/.test(quote)||!quote.includes(squash(row.id==='may-2024-or-later'?'May 2024 or later':'prior to May 2024'))||text(row.quote).length>300)return null;
  out.push({...spec,id:row.id,sourceId:row.sourceId,quote:text(row.quote),credits:row.credits});
 }
 if(new Set(out.map(row=>row.creditSystem)).size!==2)return null;
 const sourceIds=unique([...out.map(row=>row.sourceId),catalog.id]);
 const questions=['Which transfer rule applies to you? Walden’s student handbook gives two for this program, and Walden’s catalog doesn’t say which one applies to Tempo Learning students. Confirm with Walden before counting any transfer credit; this estimate assumes no transfer.',
  ...['may-2024-or-later','before-may-2024'].map(id=>{const row=out.find(item=>item.id===id);return 'Handbook rule, '+row.label+' ('+row.credits+' '+row.creditSystem+' credits): “'+row.quote.replace(/\s*\n\s*/g,' / ')+'”';})];
 return {rows:out,sourceIds,questions};
}
export function classifyModelFindings(model,{asOf,plan}={}){
 assertDate(asOf);
 const sources=sourceMap(model),items=[];
 const add=(category,code,message,extra)=>items.push(finding(model,category,code,message,extra));
 for(const input of [model?.policyReview,model?.unresolvedChecks]){
  const checks=Array.isArray(input)?input:plain(input)?Object.entries(input).map(([field,value])=>plain(value)?{field,...value}:{field,message:value}):typeof input==='string'?[input]:[];
  for(const check of checks){
   if(check==null||check===false||check===true)continue;
   if(plain(check)&&['verified','confirmed','resolved','not-applicable'].includes(check.status)){
    // "No separate limit published", "doesn't affect this plan" and similar evidence-based resolutions count only
    // when they carry the quote and a linked source that establish them.
    if(!EVIDENCE_RESOLUTIONS.includes(check.resolution)||quotedResolution(check,sources))continue;
    add('missing-research','policy-unresolved','This policy resolution needs the exact quote and a linked official source that establish it.',{field:check?.field||null,sourceIds:list(check?.sourceIds),resolution:check.resolution});continue;
   }
   add('missing-research','policy-unresolved',typeof check==='string'?check:text(check?.message)||text(check?.notes)||'A degree-specific academic policy needs reviewed evidence.',{field:check?.field||null,sourceIds:list(check?.sourceIds),...(text(check?.question)?{question:text(check.question)}:{})});
  }
 }
 for(const input of list(model?.unresolved)){
  const note=typeof input==='string'?{message:input}:plain(input)?input:{message:String(input)};
  if(plain(input)&&input.kind==='disclosed-source-conflict'){
   const proof=disclosedConflictProof(model,input,{asOf}),message=text(input.message)||'The school’s published sources disagree on a transfer rule.';
   if(proof)add('conditional-policy','disclosed-source-conflict',message,{field:'handbook-transfer-rows',sourceIds:proof.sourceIds,questions:proof.questions,rows:proof.rows,classificationBasis:'reviewed-disclosed-source-conflict'});
   else add('missing-research','unresolved-research',message,{field:input.field||null,sourceIds:list(input.sourceIds),classificationBasis:'disclosed-conflict-proof-not-established'});
   continue;
  }
  const typedNotice=plain(input)&&input.kind==='degree-research-notice';
  if(!typedNotice&&!selectedNote(note,plan))continue;
  if(!typedNotice&&note.status==='resolved'&&bound(sources,note.sourceIds)&&(!EVIDENCE_RESOLUTIONS.includes(note.resolution)||quotedResolution(note,sources)))continue;
  if(!typedNotice&&note.appliesWhen==='transfer-waiver'&&!model.appliedTransferWaiver)continue;
  const message=text(note.message)||'A degree research item has not been classified.';
  const extra={field:note.field||null,requirementIds:list(note.requirementIds),optionIds:list(note.optionIds),sourceIds:list(note.sourceIds)};
  const scopedNotice=classifyScopedNotice(model,input,{asOf,plan,sources});
  if(scopedNotice){const {category,code,...proof}=scopedNotice;add(category,code,message,{...extra,...proof});continue;}
  if(typedNotice){add('missing-research','unresolved-research',message,{...extra,blocking:true,classificationBasis:'typed-notice-proof-not-established'});continue;}
  if(note.missingEvidence==='reviewed-source-identity'){
   for(const {requirement,option} of selectedOptions(model,plan)){
    if(option?.provider==='University'||note.requirementIds&&!note.requirementIds.includes(requirement?.id)||note.optionIds&&!note.optionIds.includes(option?.id)||note.selectionRequiredOnly&&!option?.selectionRequired&&!requirement?.selectionRequired)continue;
    if(text(option?.code)&&bound(sources,option?.identitySourceIds)&&text(option?.mappingReviewId)&&date(option?.mappingChecked||option?.mappingCheckedOn)!==null)continue;
    add('missing-research','selected-source-identity','The exact original course identity, version and recommendation period need reviewed provider evidence.',{...extra,requirementIds:[requirement?.id],optionIds:[option?.id],sourceIds:unique([...extra.sourceIds,...list(option?.sourceIds)]),blocking:true,legacyBlocking:note.blocking!==false,publicationPolicy:'complete-source-and-award-evidence'});
   }
   continue;
  }
  if(/duplicate.award exclusions?/i.test(message)){
   add('missing-research','duplicate-award-research',message,{...extra,blocking:true,legacyBlocking:note.blocking!==false,publicationPolicy:'complete-source-and-award-evidence'});continue;
  }
  if(note.owner==='student'&&note.status==='personal-task'&&bound(sources,note.sourceIds))add('student-task','personal-condition',message,{...extra,blocking:false,executionRequired:true,...(text(note.question)?{question:text(note.question)}:{})});
  else if(typeof input==='string'&&scopeNote(message))add(scopeNote(message),'baseline-scope',message,{...extra,blocking:false,executionRequired:false,classificationBasis:'recognized-scope-statement'});
  else if(note.blocking===false&&bound(sources,note.sourceIds))add('missing-research','optional-research',message,{...extra,blocking:false});
  else add('missing-research','unresolved-research',message,extra);
 }
 for(const {requirement,option} of selectedOptions(model,plan)){
  const item=mappingFinding(model,requirement,option,{asOf});if(item)items.push(item);
  // Provider governance cannot conceal a separate missing receiving award or
  // cross-program scope. Inspect that claim independently, without modifying
  // the option or treating its course conditions as cleared.
  if(option?.eligibilityReview?.providerReviewPending===true||option?.eligibilityReview?.eligibleToStart===false){
   const {eligibilityReview,...award}=option,awardIssue=mappingFinding(model,requirement,award,{asOf});
   if(awardIssue?.category==='missing-research')items.push(awardIssue);
  }
  if(option?.preapprovalRequired===true)add('student-task','preapproval-required','Obtain the university’s required individual pre-approval before purchasing this course.',{requirementIds:[requirement?.id],optionIds:[option.id],sourceIds:list(option.sourceIds),blocking:false,executionRequired:true});
 }
 const grouped=new Map();
 for(const item of items){
  const key=JSON.stringify([item.category,item.code,item.message,item.optionIds,item.sourceIds,item.field,item.blocking]);
  if(!grouped.has(key))grouped.set(key,item);else grouped.get(key).requirementIds=unique([...grouped.get(key).requirementIds,...item.requirementIds]);
 }
 return [...grouped.values()].map(item=>({...item,id:idFor(model?.id,item.code,[item.category,item.message,item.requirementIds,item.optionIds,item.sourceIds,item.field,item.blocking])}));
}

function catalogIdentity(model,sources){
 const label=text(model?.catalogYear||model?.catalog).replace(/[–—]/g,'-'),ranges=unique(label.match(/20\d{2}-20\d{2}/g)||[]);
 if(ranges.length===1&&Number(ranges[0].slice(5))===Number(ranges[0].slice(0,4))+1)return {kind:'academic-year',value:ranges[0]};
 if(/^20\d{2}(?:(?:0[1-9]|1[0-2]))?$/.test(label))return {kind:label.length===6?'monthly-catalog':'calendar-year',value:label};
 const identity=model?.catalogIdentity;
 if(identity?.kind==='reviewed-current-catalog'&&text(identity.label)&&identity.label===model.catalog&&date(identity.checkedOn)!==null&&https(identity.sourceUrl)&&[...sources.values()].some(source=>https(source.url)===https(identity.sourceUrl)&&sourceDate(source)===identity.checkedOn))return {kind:'reviewed-current-catalog',value:https(identity.sourceUrl),reviewedOn:identity.checkedOn};
 return null;
}
function estimateAxes(model,plan,add){
 const cost=plan?.costs||{},timing=plan?.timing||{},rounded=value=>Math.round(value*100)/100;
 const breakdown=finite(cost.universityTuition)&&cost.universityTuition>=0&&finite(cost.fees)&&cost.fees>=0&&Array.isArray(cost.providerCosts)&&cost.providerCosts.every(quote=>finite(quote.amount)&&quote.amount>=0);
 const componentTotal=breakdown?rounded(cost.universityTuition+cost.fees+cost.providerCosts.reduce((sum,quote)=>sum+quote.amount,0)):null;
 const complete=cost.costComplete===true&&finite(cost.total)&&cost.total>=0&&finite(cost.knownSubtotal)&&near(cost.total,cost.knownSubtotal)&&breakdown&&near(cost.total,componentTotal)&&Array.isArray(cost.missing)&&cost.missing.length===0&&!cost.universityTermConflict;
 if(cost.costComplete===true&&!complete)add('estimate','invalid-complete-cost','A complete price claim needs a reconciled nonnegative tuition, provider and fee breakdown with no missing price assumptions.',{blocking:true});
 if(cost.costComplete!==true&&cost.total!=null)add('estimate','unqualified-total','An incomplete price cannot be presented as a complete total.',{blocking:true});
 if(timing.scenarioWeeks!=null&&(!finite(timing.scenarioWeeks)||timing.scenarioWeeks<0||timing.verified!==true&&!list(timing.assumptions).length))add('estimate','unsupported-duration','A finish-time estimate needs valid units and declared assumptions.',{blocking:true});
 return {cost:{status:complete?'complete-estimate':finite(cost.knownSubtotal)||finite(cost.universityTuition)?'partial-estimate':'not-estimated',total:complete?cost.total:null,knownSubtotal:finite(cost.knownSubtotal)?cost.knownSubtotal:null,feesComplete:complete,missing:list(cost.missing).filter(value=>typeof value==='string')},timing:{status:finite(timing.scenarioWeeks)?timing.verified===true?'source-supported-scenario':'assumption-based-scenario':'not-estimated',weeks:finite(timing.scenarioWeeks)?timing.scenarioWeeks:null,assumptions:list(timing.assumptions).filter(value=>typeof value==='string')}};
}

function derivedValidationFindings(model,plan,findings){
 const sources=sourceMap(model),output=[],rows=list(plan?.rows);
 for(const [collection,issues] of [['errors',plan?.validation?.errors],['researchNotes',plan?.validation?.researchNotes],['personalTasks',plan?.validation?.personalTasks]])for(const issue of list(issues)){
  const message=text(issue?.message);if(!message)continue;
  const requirementIds=unique([...list(issue.requirementIds),issue.requirementId]),optionIds=unique([...list(issue.optionIds),issue.optionId]);
  const relevant=rows.filter(row=>(!requirementIds.length||requirementIds.includes(row.requirementId))&&(!optionIds.length||optionIds.includes(row.option?.id)));
  const sourceIds=unique([...list(issue.sourceIds),...relevant.flatMap(row=>list(row.option?.sourceIds))]);
  if(list(model?.unresolved).some(note=>typeof note==='string'&&note===message&&scopeNote(note)))continue;
  if(findings.some(item=>item.message===message&&requirementIds.every(id=>item.requirementIds.includes(id))))continue;
  if(issue.code==='conditional_mapping'&&relevant.some(row=>findings.some(item=>item.optionIds.includes(row.option?.id)&&item.requirementIds.includes(row.requirementId))))continue;
  let category='missing-research',blocking=collection==='errors'||issue.blocking!==false,code='validation-'+text(issue.code||collection),extra={};
  if(collection==='personalTasks'||issue.owner==='student'&&['personal-task','reported_credit'].includes(issue.status||issue.code)){
   if(bound(sources,sourceIds)){category='student-task';blocking=false;extra.executionRequired=true;}
  }else if(issue.code==='conditional_mapping'||issue.code==='waiver_confirmation')category='conditional-policy';
  // Open course choices are the student's to make and the school's to confirm: the plan stays at the confirmation tier.
  else if(issue.code==='selection_required'&&requirementIds.length&&requirementIds.every(id=>Planner.isOpenSlot?.(list(model?.requirements).find(row=>row.id===id)))){category='conditional-policy';code='open-course-choice';}
  const criticalIdentity=issue.missingEvidence==='reviewed-source-identity',criticalDuplicate=/duplicate.award exclusions?/i.test(message);
  if(criticalIdentity&&findings.some(item=>item.code==='selected-source-identity'&&requirementIds.every(id=>item.requirementIds.includes(id))&&optionIds.every(id=>item.optionIds.includes(id))))continue;
  if(criticalDuplicate&&findings.some(item=>item.code==='duplicate-award-research'&&optionIds.every(id=>item.optionIds.includes(id))))continue;
  // Legacy planner notes were allowed to be nonblocking display warnings. A
  // complete published pathway still needs these actual source/award facts.
  if(criticalIdentity||criticalDuplicate){category='missing-research';blocking=true;code=criticalIdentity?'selected-source-identity':'duplicate-award-research';extra.publicationPolicy='complete-source-and-award-evidence';}
  output.push(finding(model,category,code,message,{...extra,requirementIds,optionIds,sourceIds,blocking,scope:requirementIds.length||optionIds.length?'selected-options':'program',legacyBlocking:issue.blocking!==false,derivedFrom:'validation.'+collection,field:issue.field||null}));
 }
 return output;
}

// Course-level findings: a single course row is unsettled (the student picks it, it counts only under a published
// condition, or its match for this exact degree is not published). They never block building a plan; each row is
// labelled in the worksheet and the student confirms it with the school. Every other blocking finding is a school-level
// rule (credit caps, residency, catalog identity, unresolved research, an incomplete or invalid ledger) and blocks.
export const COURSE_LEVEL_FINDINGS=Object.freeze(['disclosed-source-conflict','open-course-choice','conditional-award','provider-eligibility','mapping-evidence','mapping-scope','mapping-applicability','mapping-status']);
export function assessPathwayQuality({model,plan,route,asOf,studentPlan,minimumOutsideFraction=0.5}={}){
 assertDate(asOf);
 if(!finite(minimumOutsideFraction)||minimumOutsideFraction<0||minimumOutsideFraction>1)throw Error('Use a transfer-coverage fraction between zero and one.');
 if(list(plan?.rows).some(row=>['reported','confirmed'].includes(row.status)))throw Error('Catalog quality requires a fresh baseline; provide private results separately as studentPlan.');
 const findings=classifyModelFindings(model,{asOf,plan}),sources=sourceMap(model);
 findings.push(...derivedValidationFindings(model,plan,findings));
 const add=(category,code,message,extra={})=>findings.push(finding(model,category,code,message,extra));
 const identity=catalogIdentity(model,sources),degreeLevel=level(model?.level||route?.level),mode=format(model?.format),requirements=list(model?.requirements),rows=list(plan?.rows),required=new Map(requirements.map(row=>[row.id,row]));
 const identified=Boolean(text(model?.id)&&text(model?.school)&&text(model?.title)&&degreeLevel&&mode);
 if(!identified)add('missing-research','exact-program-identity','The exact school, degree level and study format need a stable researched identity.');
 if(!identity)add('missing-research','catalog-identity','The applicable catalog needs an exact edition or a source-bound reviewed current-catalog identity.');
 if(route&&(route.modelId!==model?.id||text(route.school)!==text(model?.school)||list(route.modalities).length&&!route.modalities.includes(mode)))add('missing-research','route-identity','The available route must identify this same researched degree and study format.');
 const ledger=finite(model?.totalCredits)&&model.totalCredits>0&&required.size===requirements.length&&requirements.length>0&&requirements.every(row=>text(row.id)&&text(row.title)&&finite(row.credits)&&row.credits>=0&&!row.researchGap)&&near(requirements.reduce((sum,row)=>sum+row.credits,0),model.totalCredits);
 if(!ledger)add('missing-research','incomplete-ledger','Every published degree requirement must be allocated once and the quantities must equal the degree total.');
 const balance=Planner.creditBalancePolicy(model),balanceValid=model?.degreeCreditBalancePolicy?.enabled!==true||Boolean(balance);
 if(!balanceValid)add('missing-research','earned-credit-policy','The earned-credit balance needs its exact reviewed course identities and policy evidence.');
 const completeRow=row=>{
  const requirement=required.get(row.requirementId);
  // An open slot planned as a course at the school (the student picks it) is a complete, sourced row.
  if(!balance&&row.status==='planned'&&Planner.openSlotPlaceholder?.(requirement,row.option)&&near(row.credits,requirement.credits))return list(requirement.options).some(option=>option.id===row.option.id&&option.provider===row.option.provider);
  if(row.status!=='planned'||!requirement||row.selectionRequired)return false;
  if(balance?.balanceRequirementIds.includes(requirement.id)){
   if(row.creditBalanceDerived!==true||row.nativeRequirementCredits!==0)return false;
   if(row.option===null)return row.credits===0;
   if(!row.option)return false;
   const option=requirement.options[0];return row.option.id===option.id&&row.option.provider===option.provider&&row.option.code===option.code&&near(row.credits,option.credits)&&near(row.option.credits,option.credits)&&!row.option.selectionRequired;
  }
  if(!row.option||!text(row.option.code)||row.option.selectionRequired)return false;
  if(near(row.credits,requirement.credits))return !balance||near(row.option.credits,row.credits)&&list(requirement.options).some(option=>option.id===row.option.id&&option.provider===row.option.provider&&option.code===row.option.code&&near(option.credits,row.credits));
  const binding=balance?.equivalencies.find(item=>item.requirementId===requirement.id);
  return Boolean(binding&&row.nativeRequirementCredits===requirement.credits&&near(row.credits,binding.awardedCredits)&&near(row.option.credits,binding.awardedCredits)&&binding.options.some(option=>option.optionId===row.option.id&&option.provider===row.option.provider&&option.code===row.option.code));
 };
 const completePlan=ledger&&balanceValid&&rows.length===requirements.length&&new Set(rows.map(row=>row.requirementId)).size===rows.length&&rows.every(completeRow)&&(!balance||near(rows.reduce((sum,row)=>sum+(finite(row.credits)?row.credits:0),0),model.totalCredits));
  if(!completePlan)add('missing-research','baseline-course-choices','A complete named, solver-checked baseline course plan is required.');
  // A university course counts once. When a starting plan repeats one in several rows, the student must pick a
  // different listed course for each row, so the plan stays at the confirmation tier.
  const universityRows=new Map();
  for(const row of rows)if(row.status==='planned'&&row.option?.provider==='University'&&text(row.option.code)){const key=row.option.code.replace(/\s+/g,' ').trim().toUpperCase();universityRows.set(key,[...(universityRows.get(key)||[]),row.requirementId]);}
  for(const [code,requirementIds] of universityRows)if(requirementIds.length>1)add('conditional-policy','open-course-choice','The starting plan uses '+code+' in '+requirementIds.length+' rows, but a course counts once. Choose a different listed course for each of these rows and confirm it with the school.',{requirementIds,repeatedCourse:code});
 if(plan?.validation?.academicCountsValid!==true)add('missing-research','academic-feasibility','The baseline does not pass the existing academic allocation and credit-rule checks.');
 if(plan?.validation?.policyChecksComplete!==true&&!findings.some(item=>item.code==='policy-unresolved'))add('missing-research','academic-policy-scope','Required credit, residency or level policies are not fully established.');
 for(const row of rows){
  const requirement=required.get(row.requirementId),option=list(requirement?.options).find(option=>option.id===row.option?.id&&option.provider===row.option?.provider&&option.code===row.option?.code);
  if(row.option&&!option)add('missing-research','unsupported-baseline-choice','A baseline choice is not part of the reviewed curriculum.',{requirementIds:[row.requirementId]});
  if(row.option?.provider==='University'&&!bound(sources,row.option.sourceIds))add('missing-research','university-course-evidence','A named university course needs its curriculum or offering evidence.',{requirementIds:[row.requirementId],sourceIds:list(row.option.sourceIds)});
 }
 const usedIds=unique([...rows.flatMap(row=>[...list(row.option?.sourceIds),...list(row.option?.identitySourceIds),...list(row.option?.eligibilityReview?.sourceIds),...list(row.option?.sourceCreditEvidence?.sourceIds)]),...list(model?.policySourceIds),...list(model?.residencyPolicy?.sourceIds),...list(model?.gradePolicy?.sourceIds),...list(model?.transferPolicyReview?.sourceIds),...list(model?.existingCreditReview?.sourceIds),...Object.values(model?.policyEvidence||{}).flatMap(rule=>list(rule?.sourceIds))]);
 for(const id of usedIds){
  const source=sources.get(id),review=sourceDate(source),stamp=date(review);
  if(!https(source?.url))add('missing-research','source-reference','An active evidence reference is missing or invalid.',{sourceIds:[id]});
  else if(stamp===null||stamp>date(asOf)||date(asOf)-stamp>=SOURCE_FRESHNESS_DAYS*day)add('missing-research','source-review-due','An active evidence reference needs a real current review date.',{sourceIds:[id]});
 }
 const outside=rows.filter(row=>row.option&&row.option.provider!=='University'),sum=values=>values.reduce((total,row)=>total+(finite(row.credits)?row.credits:0),0),outsideCredits=sum(outside),outsideFraction=ledger?outsideCredits/model.totalCredits:null;
 const price=model?.pricing||{},selfPaced=/(?:competency|self.paced|direct.assessment)/.test(String(model?.paceModel||route?.paceModel||model?.learningFormat||'').toLowerCase())&&bound(sources,price.sourceIds)&&https(price.sourceUrl)&&[...sources.values()].some(source=>https(source.url)===https(price.sourceUrl));
 const undergraduate=['associate','bachelor'].includes(degreeLevel),mechanism=undergraduate&&outsideFraction>=minimumOutsideFraction?'mapped-transfer':selfPaced?'self-paced':null;
 const acceleration={eligible:mechanism!==null,mechanism,minimumOutsideFraction:undergraduate?minimumOutsideFraction:null,reason:mechanism?null:undergraduate?'The actual optimized outside-credit share does not reach the accelerated-library threshold.':'A source-supported accelerated or self-paced mechanism is not established.'};
 const estimates=estimateAxes(model,plan,add),blockingResearch=findings.filter(item=>item.blocking&&item.category==='missing-research'),conditional=findings.filter(item=>item.blocking&&item.category==='conditional-policy');
 const unavailable=!model||!ledger||!completePlan||plan?.validation?.academicCountsValid!==true;
 const status=unavailable?'unavailable':blockingResearch.length?'needs-research':conditional.length?'conditional':'research-ready';
 const invalidEstimates=findings.filter(item=>item.category==='estimate'&&item.blocking),publicationReady=status==='research-ready'&&acceleration.eligible&&!invalidEstimates.length;
 const schoolLevel=findings.filter(item=>item.blocking&&!COURSE_LEVEL_FINDINGS.includes(item.code)),buildable=publicationReady||['needs-research','conditional'].includes(status)&&!schoolLevel.length;// a research-ready plan left out of the library (e.g. acceleration not established) stays closed
 const publicTasks=findings.filter(item=>item.category==='student-task').map(({id,code,message,sourceIds,requirementIds,executionRequired})=>({id,code,message,sourceIds,requirementIds,executionRequired:executionRequired===true}));
 return {version:1,asOf,modelId:model?.id||null,status,publication:{ready:publicationReady,buildable,schoolLevelBlockers:unique(schoolLevel.map(item=>item.code)),reasonCodes:unique([...blockingResearch,...conditional,...invalidEstimates].map(item=>item.code).concat(acceleration.eligible?[]:['acceleration-not-established']))},research:{status,blockingFindings:blockingResearch.length,conditionalFindings:conditional.length,exactProgramIdentity:identified,exactCatalogIdentity:identity,completeRequirementLedger:ledger,completeNamedBaseline:completePlan,academicCountsValid:plan?.validation?.academicCountsValid===true},acceleration,execution:{personalTasks:publicTasks,reportedRecordsCount:list(studentPlan?.rows).filter(row=>row.status==='reported').length,confirmedRecordsCount:list(studentPlan?.rows).filter(row=>row.status==='confirmed').length,awardedCreditsInBaseline:0},estimates,metrics:{degreeCredits:finite(model?.totalCredits)?model.totalCredits:null,feasibleOutsideCredits:completePlan&&plan?.validation?.academicCountsValid===true?outsideCredits:null,outsideFraction:completePlan&&plan?.validation?.academicCountsValid===true?outsideFraction:null,publishedOutsideCredits:sum(outside.filter(row=>row.option.evidence==='published')),conditionalOutsideCredits:sum(outside.filter(row=>row.option.evidence==='conditional'))},findings};
}
