/** Reviewed LES source credit and one named Liberty balance course. Build time only. */
import assert from 'node:assert/strict';
import {readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {validateCLICaptures,validateCLIRouteAmendmentCaptures} from './cli-course-catalog.mjs';

const root=resolve(import.meta.dirname,'..');
const reviewPath='content/research-batches/liberty-cli-shortfall-reviewed-2026-11-29.json';
const historyReviewPath='content/research-batches/liberty-cli-history-shortfall-reviewed-2026-12-06.json';
const list=value=>Array.isArray(value)?value:[],unique=values=>[...new Set(values)],clone=structuredClone;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const normalized=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();
const code=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const catalog=value=>String(value??'').replace(/[–—]/g,'-');
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const safePath=value=>typeof value==='string'&&/^content\/[A-Za-z0-9_./-]+\.json$/.test(value)&&!value.split('/').some(part=>['.','..',''].includes(part));
const safeCapturePath=value=>typeof value==='string'&&/^content\/source-captures\/[a-f0-9]{16}\.txt$/.test(value);
const reviewedScopes=new Map([
 ['curriculum-liberty-psychology-bs-online',{minimum:27,maximum:36,allocatedBeforeBalance:33,outsideCredits:78,universityCredits:42,freeElectiveSourceId:'liberty-psychology-online-free-electives-20261129'}],
 ['curriculum-liberty-history-bs-online',{minimum:36,maximum:45,allocatedBeforeBalance:42,outsideCredits:69,universityCredits:51,freeElectiveSourceId:'liberty-history-degree-review-2026-11-24'}]
]);
const verified=new Map();
function fields(value,keys){assert(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key))&&keys.every(key=>Object.hasOwn(value,key)),'Unknown or missing reviewed evidence fields.');}
function frozen(value){if(value&&typeof value==='object'){for(const child of Object.values(value))frozen(child);Object.freeze(value);}return value;}
function body(review){return Object.fromEntries(['references','retention','sources','targets'].map(key=>[key,review[key]]));}
function uniqueIds(rows){assert(Array.isArray(rows)&&rows.length>0&&rows.every(row=>normalized(row.id))&&new Set(rows.map(row=>row.id)).size===rows.length,'An explicit unique evidence inventory is required.');}

export function validateLibertyCLIShortfallReview(review){
 fields(review,['kind','version','id','checkedOn','automaticApprovals','studentCreditsAwarded','references','retention','sources','targets','proofSha256']);
 assert(review.kind==='liberty-cli-reviewed-credit-shortfall'&&review.version===1&&normalized(review.id)&&day(review.checkedOn)&&review.automaticApprovals===0&&review.studentCreditsAwarded===0,'A dated evidence review cannot award student credit.');
 assert(hash(review.proofSha256)&&digest(JSON.stringify(body(review)))===review.proofSha256,'The complete scoped proof changed.');
 fields(review.retention,['manifestPath','manifestSha256','originHttpCaptureClaimed']);assert(safePath(review.retention.manifestPath)&&hash(review.retention.manifestSha256)&&review.retention.originHttpCaptureClaimed===false,'Retain actual connector extraction bytes without an HTTP claim.');
 uniqueIds(review.references);assert(review.references.length===3,'Source offerings, route amendment and university map are separate references.');
 for(const ref of review.references){fields(ref,['id','kind','path','sha256']);assert(['route-amendment','original-provider-review','receiving-map-snapshot'].includes(ref.kind)&&safePath(ref.path)&&hash(ref.sha256),'Historical evidence references need exact file hashes.');}
 assert(new Set(review.references.map(ref=>ref.kind)).size===3,'All independent historical evidence roles are required.');
 uniqueIds(review.sources);
 for(const source of review.sources){
  const captured=Object.hasOwn(source,'nativeReceiptPath'),retained=Object.hasOwn(source,'reviewSnapshotPath');
  fields(source,captured?['id','kind','title','url','checkedOn','roles','shortQuote','nativeReceiptPath','nativeReceiptSha256','originHttpCapture','retrievalMethod']:retained?['id','kind','title','url','checkedOn','roles','shortQuote','reviewSnapshotPath','reviewSnapshotSha256','capturePath','captureSha256','freshRetrievalClaimed']:['id','kind','title','url','checkedOn','roles','snapshotPath','snapshotSha256','freshRetrievalClaimed']);
  const url=new URL(source.url);assert(source.kind==='university'&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(url.hostname==='liberty.edu'||url.hostname.endsWith('.liberty.edu'))&&day(source.checkedOn)&&source.checkedOn<=review.checkedOn&&Array.isArray(source.roles)&&source.roles.length,'Reviewed university sources require the correct authority and role.');
  if(captured)assert(safePath(source.nativeReceiptPath)&&source.nativeReceiptPath.startsWith(dirname(review.retention.manifestPath)+'/')&&hash(source.nativeReceiptSha256)&&normalized(source.shortQuote)&&normalized(source.shortQuote).split(' ').length<=25&&source.originHttpCapture===false,'Every current source needs its exact bounded extraction.');
  else if(retained)assert(safePath(source.reviewSnapshotPath)&&hash(source.reviewSnapshotSha256)&&safeCapturePath(source.capturePath)&&hash(source.captureSha256)&&normalized(source.shortQuote)&&normalized(source.shortQuote).split(' ').length<=25&&source.freshRetrievalClaimed===false&&source.roles.includes('program-free-elective-range'),'Bind retained program evidence without claiming a fresh retrieval.');
  else assert(safePath(source.snapshotPath)&&hash(source.snapshotSha256)&&source.freshRetrievalClaimed===false,'Do not describe the retained calculator as a new live response.');
 }
 uniqueIds(review.targets);
 const placements=new Set();
 for(const target of review.targets){
  fields(target,['id','modelId','school','format','catalogYear','totalCredits','institutionMinCredits','externalMaxCredits','requirementId','receivingCode','nativeCredits','fromOptionId','newOptionId','sourceIdentityId','provider','providerCode','sourceCredits','sourceCreditSystem','sourceUpper','rawReceivingMapCredits','mapInstitutionCode','mapSourceId','academicRoute','gradeCriterion','prerequisite','policySourceIds','balanceCourseSourceIds','freeElectiveSourceIds','balance','historicalOnlyOptionIds','historicalOnlyReason','baseline','conditions']);
  const scope=reviewedScopes.get(target.modelId);assert(scope,'Only an exact independently reviewed program may opt in.');
  assert(normalized(target.modelId)&&target.school==='Liberty University'&&target.format==='Online'&&target.catalogYear==='2026-2027'&&target.totalCredits===120&&target.institutionMinCredits===30&&target.externalMaxCredits===90,'Only the independently reviewed online degree policy is supported.');
  assert.deepEqual(target.freeElectiveSourceIds,[scope.freeElectiveSourceId],'An exact program needs its own retained elective-range authority.');
  const placement=target.modelId+':'+target.requirementId;assert(!placements.has(placement),'One reviewed target per requirement.');placements.add(placement);
  assert(target.provider==='Christian Leaders Institute'&&code(target.providerCode)==='THE101'&&code(target.receivingCode)==='THEO104'&&target.nativeCredits===4&&target.rawReceivingMapCredits===4&&target.sourceCredits===3&&target.sourceCreditSystem==='semester'&&target.sourceUpper===null&&target.mapInstitutionCode==='M12424'&&normalized(target.sourceIdentityId)&&normalized(target.newOptionId)&&target.newOptionId!==target.fromOptionId,'Original source credits and the raw university map must remain distinct.');
  fields(target.academicRoute,['kind','academicSchool','sourceCreditSystem','academicTranscriptRequired','freeCdsStudyAwardsAcademicCredit','personalAdmissionGuaranteed','sourceIds']);
  assert(target.academicRoute.kind==='les-transfer-only'&&target.academicRoute.academicSchool==='Leadership Excellence School'&&target.academicRoute.sourceCreditSystem==='semester'&&target.academicRoute.academicTranscriptRequired===true&&target.academicRoute.freeCdsStudyAwardsAcademicCredit===false&&target.academicRoute.personalAdmissionGuaranteed===false&&list(target.academicRoute.sourceIds).length>0,'The original-semester-credit pilot requires the documented LES academic route.');
  fields(target.gradeCriterion,['minimumLetterGrade','minimumProviderPercent','providerPassingPercent','sourceIds']);assert(target.gradeCriterion.minimumLetterGrade==='C−'&&target.gradeCriterion.minimumProviderPercent===70&&target.gradeCriterion.providerPassingPercent===60&&list(target.gradeCriterion.sourceIds).length,'Provider completion alone is below the transfer grade minimum.');
  fields(target.prerequisite,['code','title','completionStatus','additionalDegreeCredit','sourceIds']);assert(code(target.prerequisite.code)==='MIN100'&&target.prerequisite.title==='Christian Leaders Connections'&&target.prerequisite.completionStatus==='personal-task-unresolved'&&target.prerequisite.additionalDegreeCredit===0&&list(target.prerequisite.sourceIds).length,'MIN100completion is personal and cannot manufacture extra degree credit.');
  fields(target.balance,['requirementId','optionId','code','title','credits','nativeRequirementCredits','freeElectiveRange']);fields(target.balance.freeElectiveRange,['minimum','maximum','allocatedBeforeBalance']);
  assert(code(target.balance.code)==='INFT151'&&target.balance.title==='Mobile Media Techniques'&&target.balance.credits===1&&target.balance.nativeRequirementCredits===0&&target.balance.freeElectiveRange.minimum===scope.minimum&&target.balance.freeElectiveRange.maximum===scope.maximum&&target.balance.freeElectiveRange.allocatedBeforeBalance===scope.allocatedBeforeBalance&&normalized(target.balance.requirementId)&&normalized(target.balance.optionId),'The only balance is the named one-credit course inside the reviewed elective range.');
  fields(target.baseline,['outsideCredits','universityCredits','totalCredits']);assert(target.baseline.outsideCredits===scope.outsideCredits&&target.baseline.universityCredits===scope.universityCredits&&target.baseline.totalCredits===120,'Retain the actual published baseline for the pilot witness.');
  assert(Array.isArray(target.historicalOnlyOptionIds)&&target.historicalOnlyOptionIds.length===1&&target.historicalOnlyOptionIds[0]===target.fromOptionId&&normalized(target.historicalOnlyReason),'Preserve the historical raw-map choice while excluding it from new credit counting.');
  for(const key of ['policySourceIds','balanceCourseSourceIds','freeElectiveSourceIds'])assert(Array.isArray(target[key])&&target[key].length>0&&new Set(target[key]).size===target[key].length&&target[key].every(id=>review.sources.some(source=>source.id===id)),'University source role references must resolve.');
  assert(review.sources.some(source=>source.id===target.mapSourceId&&source.roles.includes('receiving-school-transfer-map'))&&Array.isArray(target.conditions)&&target.conditions.length>0&&target.conditions.every(value=>typeof value==='string'&&normalized(value)),'A target needs its separately retained map and personal conditions.');
 }
 return review;
}

async function retainedJSON(base,path,expected){assert(safePath(path));const file=resolve(base,path),info=await lstat(file);assert(info.isFile()&&!info.isSymbolicLink()&&info.size>0&&info.size<=8*1024*1024,'Retained evidence must be a bounded regular file.');const bytes=await readFile(file);assert.equal(digest(bytes),expected,'Retained evidence bytes changed: '+path);return{bytes,value:JSON.parse(bytes.toString('utf8'))};}
async function validateObservationManifest(base,retention,kind,sources){
 const manifest=await retainedJSON(base,retention.manifestPath,retention.manifestSha256);assert(manifest.value.kind===kind&&manifest.value.version===1&&Array.isArray(manifest.value.files),'Use the exact extraction manifest.');
 const receipts=new Map();for(const item of manifest.value.files){assert(safePath(item.path)&&item.path.startsWith(dirname(retention.manifestPath)+'/')&&!receipts.has(item.path)&&hash(item.sha256)&&Number.isSafeInteger(item.bytes)&&item.bytes>0&&item.kind==='connector-extraction-observation'&&item.originHttpCapture===false,'Retained observation metadata changed.');const receipt=await retainedJSON(base,item.path,item.sha256);assert.equal(receipt.bytes.length,item.bytes);receipts.set(item.path,{...receipt,sha256:item.sha256});}
 for(const source of sources.filter(source=>source.nativeReceiptPath)){const receipt=receipts.get(source.nativeReceiptPath);assert(receipt&&receipt.sha256===source.nativeReceiptSha256&&receipt.value.kind==='native-connector-extraction-observation'&&receipt.value.url===source.url&&normalized(receipt.value.excerpt)===normalized(source.shortQuote)&&receipt.value.reviewedOn===source.checkedOn&&receipt.value.originHttpStatus===null&&receipt.value.originBytesRetained===false,'Retained URL, quote and connector observation must match.');}
}
export async function validateLibertyCLIShortfallCaptures(review,{base=root}={}){
 validateLibertyCLIShortfallReview(review);const loaded=new Map();
 for(const ref of review.references)loaded.set(ref.kind,(await retainedJSON(base,ref.path,ref.sha256)).value);
 const amendment=loaded.get('route-amendment'),original=loaded.get('original-provider-review'),map=loaded.get('receiving-map-snapshot');
 assert(amendment.kind==='christian-leaders-route-amendment'&&amendment.version===1&&amendment.provider==='Christian Leaders Institute'&&day(amendment.checkedOn)&&amendment.checkedOn<=review.checkedOn,'Use the new independently reviewed route amendment.');
 assert.equal(amendment.previousOriginalIdentityReview.sha256,review.references.find(ref=>ref.kind==='original-provider-review').sha256,'Original source review reference changed.');
 await validateCLICaptures(original,{base});
 await validateCLIRouteAmendmentCaptures(amendment,{base});
 await validateObservationManifest(base,review.retention,'liberty-cli-shortfall-native-retention',review.sources);
 const referenceIds=new Map([...amendment.sources,...original.sources,...review.sources].map(source=>[source.id,source]));
 for(const target of review.targets){
  for(const id of target.freeElectiveSourceIds){
   const source=review.sources.find(item=>item.id===id);
   const scope=reviewedScopes.get(target.modelId);
   if(scope.captureSha256)assert(source.reviewSnapshotPath&&source.roles.includes('program-free-elective-range'),'A degree-specific catalog capture is required.');
   if(!source.reviewSnapshotPath)continue;
   const snapshot=(await retainedJSON(base,source.reviewSnapshotPath,source.reviewSnapshotSha256)).value;
   const file=resolve(base,source.capturePath),info=await lstat(file);assert(info.isFile()&&!info.isSymbolicLink()&&info.size>0&&info.size<=8*1024*1024,'Retain bounded source text.');const bytes=await readFile(file);assert.equal(digest(bytes),source.captureSha256,'Retained program capture bytes changed.');
   assert(normalized(bytes.toString('utf8')).includes(normalized(source.shortQuote)),'The exact elective range must appear in retained source text.');
   if(scope.captureSha256)await verifyDegreeEvidence(base,scope,source,normalized(bytes.toString('utf8')),snapshot);
   else{
    assert(snapshot.id==='liberty-history-online-baseline-2026-11-24'&&snapshot.modelId===target.modelId&&snapshot.catalogYear===target.catalogYear&&snapshot.format===target.format&&snapshot.totalCredits===120&&snapshot.checkedOn===source.checkedOn&&snapshot.allocationReview?.freeElectiveCredits===target.balance.freeElectiveRange.allocatedBeforeBalance,'Retained exact History scope and allocation changed.');
    const retainedSource=list(snapshot.sources).find(item=>item.id===source.id);
    assert(retainedSource?.url===source.url&&retainedSource.checkedOn===source.checkedOn&&retainedSource.capture===source.capturePath&&retainedSource.captureContentHash==='sha256:'+source.captureSha256&&list(snapshot.quotes).some(quote=>quote.sourceId===source.id&&normalized(quote.text)===normalized(source.shortQuote)),'Retained program URL, quote and capture binding changed.');
   }
  }
  const offering=original.courses.find(course=>course.identityId===target.sourceIdentityId);assert(offering&&code(offering.code)===code(target.providerCode)&&offering.sourceCredits===3&&offering.sourceCreditSystem==='semester'&&offering.academicSchool==='Leadership Excellence School'&&offering.sourceUpper===null,'The actual original LES source offering must match.');
  const route=amendment.routes.find(route=>route.id===target.academicRoute.kind);assert(route?.collegeCreditRoute===true&&route.requiresLesAdmission===true&&route.fullDegreeEnrollmentRequired===false&&amendment.resolvedFacts.freeCdsAccountAloneEstablishesAcademicCredit===false,'Do not promote CDS units as LES semester credits.');
  assert(amendment.coursePrerequisite.prerequisiteCode==='MIN100'&&amendment.coursePrerequisite.prerequisiteTitle===target.prerequisite.title&&amendment.gradeCriterion.minimumPercentForThisProviderScale===target.gradeCriterion.minimumProviderPercent,'Prerequisite or transfer grade proof changed.');
  for(const ids of [target.academicRoute.sourceIds,target.gradeCriterion.sourceIds,target.prerequisite.sourceIds])assert(ids.every(id=>referenceIds.get(id)?.kind==='provider'),'The academic route and personal course criteria need provider evidence.');
  const raw=map.find(row=>row.SHBTATC_SBGI_CODE===target.mapInstitutionCode&&code(row.TRAN_CRSE?.split(' ')[0])===code(target.providerCode)&&code(row.INST_CRSE_EQUIV)===code(target.receivingCode));
  assert(raw&&Number(raw.CREDIT_HRS_LOW)===4&&Number(raw.CREDIT_HRS_HIGH)===4,'The actual university map must retain its four-credit record.');
  const source=review.sources.find(source=>source.id===target.mapSourceId),ref=review.references.find(ref=>ref.kind==='receiving-map-snapshot');assert(source.snapshotPath===ref.path&&source.snapshotSha256===ref.sha256,'Map source and historical bytes must be the same evidence.');
 }
 verified.set(review.proofSha256,{amendment,original,map});return review;
}

export const libertyCLIShortfallReview=frozen(JSON.parse(await readFile(resolve(root,reviewPath),'utf8')));
await validateLibertyCLIShortfallCaptures(libertyCLIShortfallReview);
export const libertyCLIHistoryShortfallReview=frozen(JSON.parse(await readFile(resolve(root,historyReviewPath),'utf8')));
await validateLibertyCLIShortfallCaptures(libertyCLIHistoryShortfallReview);

// Reuse the retained LES and Liberty evidence, including the original three-credit
// identity and the four-credit calculator entry. Each degree must independently
// establish its own elective headroom and waiver language.
const batchPath='content/research-batches/liberty-cli-placements-2026-12-13.json';
const batch=frozen(JSON.parse(await readFile(resolve(root,batchPath),'utf8')));
const waiverNotice='If Liberty accepts 60 or more incoming undergraduate credits, check your evaluation before taking THE 101. Liberty waives THEO 104 at that threshold. A waiver adds no credits to the 120 needed for graduation.';
assert(batch.transferWaiversAssumed===false && batch.catalogYear==='2026-2027' && batch.format==='Online' && day(batch.checkedOn));
await retainedJSON(root,reviewPath,batch.sharedEvidenceSha256);
const placements=new Map();
for(const placement of batch.placements){
 const {modelId,minimum,maximum,allocatedBeforeBalance,outsideCredits}=placement;
 assert(!reviewedScopes.has(modelId) && /^curriculum-liberty-[a-z0-9-]+-online$/.test(modelId));
 assert([minimum,maximum,allocatedBeforeBalance,outsideCredits].every(Number.isSafeInteger)
  && minimum>=0 && minimum<=allocatedBeforeBalance && allocatedBeforeBalance+1<=maximum
  && outsideCredits>=0 && outsideCredits+3<=90,'The named balance must fit within the original degree.');
 const freeElectiveSourceId=modelId+'-elective-range-20261213';
 reviewedScopes.set(modelId,{...placement,universityCredits:120-outsideCredits,freeElectiveSourceId});
}

async function verifyDegreeEvidence(base,scope,source,text,metadata){
 assert.equal(source.reviewSnapshotSha256,scope.metadataSha256);
 assert.equal(source.captureSha256,scope.captureSha256);
 assert.equal(source.url,scope.programUrl);
 assert.equal(source.checkedOn,scope.checkedOn);
 assert.equal(metadata.sha256,source.captureSha256);
 assert.equal(source.shortQuote,'Choose '+scope.minimum+'-'+scope.maximum+' credit hours of Free Electives');
 if(metadata.kind==='retained-catalog-excerpt'){
  const universityCatalog=JSON.parse(await readFile(resolve(base,'content/source-captures/3ecdd73b31d300b6.json'),'utf8'));
  assert(scope.modelId==='curriculum-liberty-healthcare-administration-bs-online'
   && universityCatalog.status===200 && universityCatalog.finalUrl==='https://catalog.liberty.edu/pdf/LibertyUniversity2026-2027UndergraduateCatalog.pdf'
   && text.includes('program in fall 2026 through summer 2027')
   && metadata.documentSha256===universityCatalog.documentSha256 && metadata.url===universityCatalog.finalUrl+'#page=644'
   && metadata.retrievedOn===universityCatalog.fetchedAt.slice(0,10) && metadata.retrievedOn===source.checkedOn
   && metadata.freshRetrievalClaimed===false && text.includes('Healthcare Administration (B.S.) Online'));
  assert.deepEqual(metadata.pages,[644,645]);
 }else{
  assert(metadata.url===source.url && metadata.finalUrl===source.url && metadata.status===200 && metadata.fetchedAt.slice(0,10)===source.checkedOn);
  assert(text.includes('Catalog 2026-2027'),'The program must match the reviewed catalog year.');
 }
 assert(/THEO 104 Introduction to Theology Survey (?:Hours )?(?:2 )?4\b/.test(text) && text.includes('120 Total hours')
  && text.includes('Students transferring in 60 or more UG credit hours will also have the requirement of THEO 104 waived'),
 'Retain the original requirement, graduation total and transfer waiver.');
}

function scopedReview(placement){
 const {modelId,programUrl,checkedOn,captureSha256,metadataSha256,minimum,maximum,allocatedBeforeBalance,outsideCredits}=placement;
 const id=batch.id+'-'+modelId.slice('curriculum-liberty-'.length);
 const sourceId=reviewedScopes.get(modelId).freeElectiveSourceId;
 const stem='content/source-captures/'+captureSha256.slice(0,16);
 const degree={id:sourceId,kind:'university',title:'Online degree requirements, transfer waivers and free electives',url:programUrl,
  checkedOn,roles:['curriculum','degree-placement','program-free-elective-range'],
  shortQuote:'Choose '+minimum+'-'+maximum+' credit hours of Free Electives',
  reviewSnapshotPath:stem+'.json',reviewSnapshotSha256:metadataSha256,capturePath:stem+'.txt',captureSha256,freshRetrievalClaimed:false};
 const shared=libertyCLIShortfallReview,original=shared.targets[0];
 const target={...original,modelId,id:id+'-the101',newOptionId:id+'-les-the101',freeElectiveSourceIds:[sourceId],
  balance:{...original.balance,requirementId:id+'-balance',optionId:id+'-inft151',freeElectiveRange:{minimum,maximum,allocatedBeforeBalance}},
  baseline:{outsideCredits,universityCredits:120-outsideCredits,totalCredits:120},conditions:[waiverNotice,...original.conditions]};
 const review={...shared,id,checkedOn:batch.checkedOn,targets:[target],sources:[
  ...shared.sources.filter(source=>!source.roles.includes('program-free-elective-range')),degree]};
 review.proofSha256=digest(JSON.stringify(body(review)));
 return frozen(review);
}
for(const placement of batch.placements){
 const review=scopedReview(placement);
 await validateLibertyCLIShortfallCaptures(review);
 placements.set(placement.modelId,review);
}
export const libertyCLIPlacementReviews=frozen([...placements.values()]);

export function applyLibertyCLIShortfallReview(input,review){
 if(review===undefined && placements.has(input?.id))review=placements.get(input.id);
 if(review===undefined)return applyLibertyCLIShortfallReview(applyLibertyCLIShortfallReview(input,libertyCLIShortfallReview),libertyCLIHistoryShortfallReview);
 validateLibertyCLIShortfallReview(review);const proof=verified.get(review.proofSha256);assert(proof,'Validate retained primary evidence before applying another review.');
 if(input?.school!=='Liberty University'||input?.auditProvenance?.status==='student-provided'||input?.appliedTransferWaiver||input?.derivedVariant||input?.transferWaiverVariant||input?.variantOf||input?.derivedFrom)return input;
 const targets=review.targets.filter(target=>target.modelId===input.id&&target.format===input.format&&target.catalogYear===catalog(input.catalogYear||input.catalog));if(!targets.length)return input;
 const model=clone(input),sourceMap=new Map(list(model.sources).map(source=>[source.id,source]));
 for(const target of targets){
  assert(model.totalCredits===target.totalCredits&&model.institutionMinCredits===target.institutionMinCredits&&model.externalMaxCredits===target.externalMaxCredits&&!model.generalEducationMinimums&&!model.writingIntensiveRule,'The reviewed degree policy changed.');
  assert(!model.degreeCreditBalancePolicy||model.degreeCreditBalancePolicy.reviewId===review.id,'Another credit balance review requires an explicit composition review.');
  const offering=proof.original.courses.find(course=>course.identityId===target.sourceIdentityId),row=list(model.requirements).find(row=>row.id===target.requirementId),old=list(row?.options).find(option=>option.id===target.fromOptionId);
  assert(row&&code(row.code)===code(target.receivingCode)&&row.credits===4&&!row.institutionalOnly&&!row.upperOnly&&old&&old.provider===target.provider&&code(old.code)===code(target.providerCode)&&code(old.receivingCode)===code(target.receivingCode)&&old.credits===4&&old.creditSystem==='semester','The native requirement and original four-credit receiving option must remain intact.');
  assert(old.sourceCredits==null||old.sourceCredits===3,'Do not overwrite a conflicting original quantity.');assert(old.sourceCreditSystem==null||old.sourceCreditSystem==='semester','Do not overwrite conflicting source units.');
  const scope=reviewedScopes.get(target.modelId);
  if(scope.programUrl){
   assert(list(model.sources).some(s=>s.url===scope.programUrl && new URL(s.url).hostname==='catalog.liberty.edu' && (!s.kind||s.kind==='university')),'The degree must cite the reviewed program page.');
   assert(!model.degreeCreditBalancePolicy || model.degreeCreditBalancePolicy.reviewedModelId===model.id);
   if(Array.isArray(model.defaultProviders))model.defaultProviders=unique([...model.defaultProviders,target.provider]);
  }
  const waiverSources=scope.programUrl?target.freeElectiveSourceIds:[];
  const balance=target.balance;
  assert(!model.requirements.some(req=>req.id!==balance.requirementId&&(code(req.code)==='INFT151'||list(req.options).some(option=>code(option.receivingCode||option.code)==='INFT151'))),'The named balance course is already present.');
  const freeCredits=model.requirements.filter(req=>req.id!==balance.requirementId&&req.freeElective===true&&['elective','electives'].includes(req.category)).reduce((sum,req)=>sum+req.credits,0);assert.equal(freeCredits,balance.freeElectiveRange.allocatedBeforeBalance,'The reviewed free elective allocation changed.');
  const selectedSources=[...proof.original.sources.filter(source=>[...offering.identitySourceIds,...offering.unitProofSourceIds].includes(source.id)),...proof.amendment.sources.filter(source=>[...target.academicRoute.sourceIds,...target.gradeCriterion.sourceIds,...target.prerequisite.sourceIds].includes(source.id)),...review.sources];
  for(const source of selectedSources){const prior=sourceMap.get(source.id);assert(!prior||prior.url===source.url,'Source ID authority conflict.');const roles=target.academicRoute.sourceIds.includes(source.id)?unique([...list(source.roles),'provider-academic-route']):list(source.roles);sourceMap.set(source.id,{...clone(prior||{}),...clone(source),...(roles.length?{roles}: {})});}
  const evidenceIds=unique([target.mapSourceId,...offering.identitySourceIds,...offering.unitProofSourceIds,...target.academicRoute.sourceIds,...target.gradeCriterion.sourceIds,...target.prerequisite.sourceIds]);
  const next={...clone(old),id:target.newOptionId,credits:3,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',sourceCreditStatus:'verified',sourceUpper:null,upper:false,sourceCreditBasis:'Three original semester credits on the eligible LES academic route; the four-credit university receiving record remains separate.',sourceCreditVerification:{credits:3,creditSystem:'semester',sourceIds:unique([...offering.identitySourceIds,...offering.unitProofSourceIds])},identityCheckedOn:offering.reviewedOn,identityReviewId:proof.original.id,identitySourceIds:unique([...list(old.identitySourceIds),...offering.identitySourceIds]),unitProofSourceIds:clone(offering.unitProofSourceIds),sourceIds:unique([...list(old.sourceIds),...evidenceIds,...target.policySourceIds,...waiverSources]),evidence:'published',mappingChecked:review.checkedOn,mappingReviewId:review.id,degreeLevels:['bachelor'],modalities:['online'],catalogs:[target.catalogYear],universityMapRecord:{provider:target.provider,providerCourseCode:code(target.providerCode),receivingCode:code(target.receivingCode),credits:4,creditSystem:'semester',sourceIds:[target.mapSourceId]},eligibilityReview:{reviewId:proof.amendment.id,reviewedOn:review.checkedOn,eligibleToStart:true,eligibleToStartScope:'The provider academic transfer-only route is documented. Personal admission, course completion, grade and university evaluation remain unresolved.',academicRoute:clone(target.academicRoute)},providerPrerequisiteReview:clone(target.prerequisite),minimumTransferGradeReview:clone(target.gradeCriterion),minimumTransferGrade:target.gradeCriterion.minimumLetterGrade.replace('−','-'),minimumTransferGradeSourceIds:unique([...target.gradeCriterion.sourceIds,...target.policySourceIds]),minScore:target.gradeCriterion.minimumProviderPercent,minScoreSourceIds:clone(target.gradeCriterion.sourceIds),conditions:clone(target.conditions),mappingScope:'Exact reviewed online degree placement with three original LES semester credits satisfying native four-credit course content under Liberty policy; one named university credit balances the degree total.',reviewedTargetId:target.id,reviewedProofSha256:review.proofSha256};
  // Migration reconstructs factory rows from this option. Declare the scoped
  // planned award now, so compileOption never derives a different evidence
  // shape from the separate historical four-credit university map.
  next.mappingEvidence={schoolName:model.school,programName:model.title,modelId:model.id,level:'bachelor',modality:'online',catalogYear:target.catalogYear,provider:next.provider,providerCourseCode:next.code,receivingCode:next.receivingCode,credits:next.credits,creditSystem:next.creditSystem,creditOrigin:next.creditOrigin,sourceIds:clone(next.sourceIds)};
  const existing=row.options.find(option=>option.id===next.id);if(existing)assert.deepEqual(existing,next,'Reviewed CLI option changed.');else row.options.push(next);
  const filler={id:balance.optionId,provider:'University',code:balance.code,title:balance.title,credits:1,sourceCredits:1,creditSystem:'semester',sourceCreditSystem:'semester',creditOrigin:'institutional',sourceCreditStatus:'verified',sourceUpper:false,upper:false,evidence:'published',sourceIds:clone(target.balanceCourseSourceIds),sourceCreditVerification:{credits:1,creditSystem:'semester',sourceIds:clone(target.balanceCourseSourceIds)},url:review.sources.find(source=>source.id===target.balanceCourseSourceIds[0]).url};
  const balanceRow={id:balance.requirementId,code:balance.code,title:'Additional named elective when the reviewed transfer leaves a one-credit degree shortage',credits:0,category:'electives',group:'electives',freeElective:true,institutionalOnly:true,upper:false,selectionRequired:false,sourceIds:clone(target.balanceCourseSourceIds),options:[filler]};
  const priorBalance=model.requirements.find(req=>req.id===balance.requirementId);if(priorBalance)assert.deepEqual(priorBalance,balanceRow,'Reviewed balance row changed.');else model.requirements.push(balanceRow);
  assert.equal(model.requirements.reduce((sum,req)=>sum+req.credits,0),120,'Do not increase native required degree credits.');
  model.degreeCreditBalancePolicy={enabled:true,kind:'liberty-reviewed-credit-shortfall-v1',reviewedModelId:model.id,reviewedCatalog:target.catalogYear,reviewedFormat:target.format,reviewId:review.id,checkedOn:review.checkedOn,creditSystem:'semester',minimumDegreeCredits:120,maxBalanceCredits:1,minimumTransferCreditRatio:2/3,automaticRepeatAllowed:false,repeatabilityEstablished:false,sourceIds:clone(target.policySourceIds),balanceCourseSourceIds:clone(target.balanceCourseSourceIds),freeElectiveSourceIds:clone(target.freeElectiveSourceIds),freeElectiveRange:clone(balance.freeElectiveRange),balanceRequirementIds:[balance.requirementId],writingIntensiveRequirementIds:[],historicalOnlyOptionIds:clone(target.historicalOnlyOptionIds),historicalOnlyReason:target.historicalOnlyReason,equivalencies:[{requirementId:row.id,nativeCredits:4,receivingContentCredits:4,awardedCredits:3,sourceCredits:3,sourceCreditSystem:'semester',options:[{optionId:next.id,provider:next.provider,code:next.code,sourceCredits:3,sourceCreditSystem:'semester',sourceIds:evidenceIds}]}]};
  assert(model.reviewedBaselineChoices?.optionSelections,'A reviewed starting baseline is required.');const baseline=model.reviewedBaselineChoices;
  model.reviewedBaselineChoices={...baseline,previousReviewId:baseline.previousReviewId||baseline.reviewId,reviewId:review.id,checkedOn:review.checkedOn,sourceIds:unique([...list(baseline.sourceIds),...evidenceIds,...target.policySourceIds,...target.balanceCourseSourceIds,...target.freeElectiveSourceIds]),optionSelections:{...baseline.optionSelections,[row.id]:next.id}};
  const personalId=review.id+':personal-academic-route';model.unresolved=list(model.unresolved).filter(note=>note.id!==personalId);model.unresolved.push({id:personalId,owner:'student',status:'personal-task',sourceIds:unique([...target.academicRoute.sourceIds,...target.gradeCriterion.sourceIds,...target.prerequisite.sourceIds,...waiverSources]),message:(scope.programUrl?waiverNotice+' ':'')+'Complete eligible LES transfer-only academic admission, MIN 100 before THE 101, earn at least C− (70%), and submit the official LES transcript for Liberty degree evaluation. No personal admission, grade, credit award, zero-cost route or completion date is assumed.'});
 }
 model.sources=[...sourceMap.values()];return model;
}
