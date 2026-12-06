/** Exact build-only Geography evidence projection. Never grants student credit. */
import assert from 'node:assert/strict';
import {readFile,lstat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve(import.meta.dirname,'..'),reviewPath='content/research-batches/liberty-history-geography-reviewed-2026-12-06.json';
const modelId='curriculum-liberty-history-bs-online',requirementId='geog-200',code='SDCM-0037';
const prefix='content/research-batches/liberty-history-geography-2026-12-06/';
const clone=structuredClone,list=value=>Array.isArray(value)?value:[],unique=values=>[...new Set(values)];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const normalized=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();
const edition=value=>String(value??'').replace(/[–—]/g,'-');
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const day=value=>typeof value==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const retainedPath=value=>typeof value==='string'&&value.startsWith(prefix)&&/^[a-zA-Z0-9_./-]+\.(json|txt)$/.test(value)&&!value.split('/').some(part=>['.','..',''].includes(part));
const verified=new Set();
function fields(value,keys){assert(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key))&&keys.every(key=>Object.hasOwn(value,key)),'Unknown or missing exact Geography evidence fields.');}
function freeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
function proofBody(review){return Object.fromEntries(['retention','references','sources','identities','awards','placements','targets'].map(key=>[key,review[key]]));}
function official(source){try{const url=new URL(source.url),hosts={ace:['www.acenet.edu'],provider:['study.com'],university:['www.liberty.edu','catalog.liberty.edu']};return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&hosts[source.kind]?.includes(url.hostname);}catch{return false;}}
function one(rows,label){assert(Array.isArray(rows)&&rows.length===1&&normalized(rows[0]?.id),'Exactly one reviewed Geography '+label+' is supported.');return rows[0];}

export function validateLibertyHistoryGeographyReview(review){
 fields(review,['kind','version','id','checkedOn','automaticApprovals','studentCreditsAwarded','retention','references','sources','identities','awards','placements','targets','independentFactReview','sharedProofSha256']);
 assert(review.kind==='liberty-history-geography-reviewed-evidence'&&review.version===1&&review.id==='liberty-history-geography-reviewed-2026-12-06'&&review.checkedOn==='2026-12-06'&&review.automaticApprovals===0&&review.studentCreditsAwarded===0,'A scoped evidence review cannot grant credit or invent dates.');
 assert(hash(review.sharedProofSha256)&&digest(JSON.stringify(proofBody(review)))===review.sharedProofSha256,'The exact source, target and retention proof changed.');
 fields(review.retention,['manifestPath','manifestSha256','originHttpCaptureClaimed']);
 assert(retainedPath(review.retention.manifestPath)&&hash(review.retention.manifestSha256)&&review.retention.originHttpCaptureClaimed===false,'Keep actual native observations without an origin HTTP claim.');
 assert(Array.isArray(review.references)&&review.references.length===2,'Keep both original dated History references.');
 for(const ref of review.references){fields(ref,['id','kind','originalPath','path','sha256','originalCheckedOn']);assert(['history-program-review','history-program-text'].includes(ref.id)&&['retained-program-review','retained-program-text'].includes(ref.kind)&&retainedPath(ref.path)&&hash(ref.sha256)&&ref.originalCheckedOn==='2026-11-24'&&/^content\/(curricula\/snapshots\/liberty\/history-online-baseline-review-2026-11-24\.json|source-captures\/88dcc4ac8b0536dc\.txt)$/.test(ref.originalPath),'Do not rewrite original History review or source dates.');}
 assert(new Set(review.references.map(ref=>ref.id)).size===2);
 const sources=new Map();assert(Array.isArray(review.sources)&&review.sources.length===7);
 for(const source of review.sources){
  fields(source,['id','kind','title','url','checkedOn','roles','provider','courseCodes','shortQuote','nativeReceiptPath','nativeReceiptSha256','retrievalMethod','originHttpCapture','reviewedFacts']);
  assert(normalized(source.id)&&!sources.has(source.id)&&official(source)&&day(source.checkedOn)&&source.checkedOn<=review.checkedOn&&normalized(source.title)&&normalized(source.retrievalMethod)&&Array.isArray(source.roles)&&source.roles.length&&Array.isArray(source.courseCodes),'Use the exact independently identified source authority.');
  assert(retainedPath(source.nativeReceiptPath)&&hash(source.nativeReceiptSha256)&&source.originHttpCapture===false&&normalized(source.shortQuote).split(' ').length<=25&&normalized(source.shortQuote),'Retain bounded source observations and exact hashes.');
  sources.set(source.id,source);
 }
 const identity=one(review.identities,'identity'),award=one(review.awards,'award'),placement=one(review.placements,'placement'),target=one(review.targets,'target');
 fields(identity,['id','provider','aceId','aceVersion','providerCourseCode','title','sourceCredits','sourceCreditSystem','sourceUpper','recommendationStart','recommendationEnd','minimumPassingScore','sourceIds','periodSourceIds','providerSourceIds','gradeSourceIds','historicalContextSourceIds','prerequisites','assessment']);
 assert(identity.provider==='Study.com'&&identity.aceId===code&&identity.aceVersion===5&&identity.providerCourseCode==='Geography 101'&&identity.title==='Human & Cultural Geography'&&identity.sourceCredits===3&&identity.sourceCreditSystem==='semester'&&identity.sourceUpper===false&&identity.minimumPassingScore===70&&identity.recommendationStart==='2026-06-01'&&identity.recommendationEnd==='2029-05-31'&&identity.recommendationStart<=review.checkedOn&&identity.recommendationEnd>=review.checkedOn,'Original current version5 identity, units and period are independent from receiving credits.');
 const refs=(ids,kind)=>Array.isArray(ids)&&ids.length===1&&sources.get(ids[0])?.kind===kind;
 assert(refs(identity.sourceIds,'ace')&&refs(identity.periodSourceIds,'ace')&&refs(identity.providerSourceIds,'provider')&&refs(identity.gradeSourceIds,'provider')&&refs(identity.historicalContextSourceIds,'provider')&&Array.isArray(identity.prerequisites)&&identity.prerequisites.length===0);
 assert.deepEqual(identity.sourceIds,['ace-study-sdcm0037-v5-20261206']);assert.deepEqual(identity.periodSourceIds,['ace-study-sdcm0037-current-period-20261206']);assert.deepEqual(identity.providerSourceIds,['study-geography101-offering-20261206']);assert.deepEqual(identity.gradeSourceIds,['study-transcript-letter-grade-current-20261129']);assert.deepEqual(identity.historicalContextSourceIds,['study-geography-generic-table-historical-20261206']);
 fields(identity.assessment,['kind','requiredAssignments','finalExamRequired','checkedOn','effectiveOn','sourceIds']);
 assert(identity.assessment.kind==='course-specific-provider-review'&&identity.assessment.requiredAssignments===2&&identity.assessment.finalExamRequired===true&&identity.assessment.checkedOn===review.checkedOn&&identity.assessment.effectiveOn===null,'An observed assessment format is not a dated policy change.');
 assert.deepEqual(identity.assessment.sourceIds,identity.providerSourceIds);
 const ace=sources.get(identity.sourceIds[0]),period=sources.get(identity.periodSourceIds[0]),offering=sources.get(identity.providerSourceIds[0]),history=sources.get(identity.historicalContextSourceIds[0]);
 assert(new URL(ace.url).searchParams.get('cid')==='700004d6-7b42-f111-88b5-000d3a3063b4'&&new URL(ace.url).searchParams.get('oid')==='82099b28-9016-e811-810f-5065f38bf0e1'&&ace.roles.includes('provider-identity'));
 assert.deepEqual(ace.reviewedFacts,{aceId:code,aceVersion:5,providerCourseCode:'Geography 101',sourceCredits:3,sourceCreditSystem:'semester',sourceUpper:false,minimumPassingScore:70});
 assert.deepEqual(period.reviewedFacts,{aceId:code,recommendationStart:identity.recommendationStart,recommendationEnd:identity.recommendationEnd,sourceCredits:3,sourceCreditSystem:'semester',linkedCourseId:'700004d6-7b42-f111-88b5-000d3a3063b4'});
 assert(offering.url==='https://study.com/academy/course/human-cultural-geography-course.html'&&offering.roles.includes('active-provider-offering')&&offering.reviewedFacts.sourceCredits===3&&offering.reviewedFacts.offered===true);
 assert(history.roles.includes('historical-context')&&history.reviewedFacts.observedGenericTableCredits===1&&history.reviewedFacts.tableHeaderModifiedOn==='2026-02-25'&&history.reviewedFacts.tableBodySaysUpdatedOn==='2024-04-25','Retain the old generic one-credit table without promoting it as current identity.');
 fields(award,['id','providerCode','receivingCode','receivingTitle','credits','creditSystem','format','catalogYear','degreeLevel','sourcePage','guideUpdated','sourceIds','historicalAwardId','guideSpecifiesACEVersion']);
 assert(award.providerCode===code&&award.receivingCode==='GEOG 200'&&award.receivingTitle==='Introduction to Geography'&&award.credits===3&&award.creditSystem==='semester'&&award.format==='Online'&&award.catalogYear==='2026-2027'&&award.degreeLevel==='bachelor'&&award.sourcePage===2&&award.guideUpdated==='2026-05'&&award.historicalAwardId==='liberty-online-sdcm-0037-geog-200'&&award.guideSpecifiesACEVersion===false&&refs(award.sourceIds,'university'));
 assert.deepEqual(award.sourceIds,['liberty-study-geog200-current-guide-20261206']);
 assert(sources.get(award.sourceIds[0]).url==='https://www.liberty.edu/online/wp-content/uploads/Study.com-Course-Equivalency-Guide.pdf','Residential guide evidence cannot substitute for the online guide.');
 fields(placement,['id','modelId','school','format','catalogYear','requirementId','receivingCode','credits','category','group','upper','totalCredits','institutionMinCredits','externalMaxCredits','majorResidencyBasisCredits','majorInstitutionFraction','upperMinCredits','sourceIds','overlap','before','after']);
 assert(placement.modelId===modelId&&placement.school==='Liberty University'&&placement.format==='Online'&&placement.catalogYear==='2026-2027'&&placement.requirementId===requirementId&&placement.receivingCode==='GEOG 200'&&placement.credits===3&&placement.category==='major'&&placement.group==='major-foundations'&&placement.upper===false&&placement.totalCredits===120&&placement.institutionMinCredits===30&&placement.externalMaxCredits===90&&placement.majorResidencyBasisCredits===42&&placement.majorInstitutionFraction===.25&&placement.upperMinCredits===30&&refs(placement.sourceIds,'university'),'Only the exact reviewed History allocation may opt in.');
 assert.deepEqual(placement.sourceIds,['liberty-history-geog200-program-retained-20261124']);assert.equal(sources.get(placement.sourceIds[0]).checkedOn,'2026-11-24');
 assert.deepEqual(placement.overlap,{requirementId,alsoSatisfies:'Information Literacy Elective',creditsCountedOnce:3});
 assert.deepEqual(placement.before,{outsideCredits:72,universityCredits:48,totalCredits:120,upperCredits:42,majorInstitutionalCredits:36});
 assert.deepEqual(placement.after,{outsideCredits:75,universityCredits:45,totalCredits:120,upperCredits:42,majorInstitutionalCredits:33});
 fields(target,['id','modelId','requirementId','identityId','awardId','placementId','fromOptionId','newOptionId','mappingReviewId','setReviewedBaselineChoice','conditions']);
 assert(target.id==='history-geog200-sdcm0037-v5-20261206'&&target.modelId===modelId&&target.requirementId===requirementId&&target.identityId===identity.id&&target.awardId===award.id&&target.placementId===placement.id&&target.fromOptionId==='university-geog-200'&&target.newOptionId==='liberty-reviewed-study-sdcm-0037-history-geog-200-20261206'&&target.mappingReviewId===review.id&&target.setReviewedBaselineChoice===true&&Array.isArray(target.conditions)&&target.conditions.length>=4&&target.conditions.every(normalized),'Keep one named target, personal conditions and the previous University option.');
 fields(review.independentFactReview,['reviewedOn','status','note']);assert(review.independentFactReview.reviewedOn===review.checkedOn&&review.independentFactReview.status==='verified-primary-chain'&&normalized(review.independentFactReview.note));
 return review;
}

async function retained(base,path){
 assert(retainedPath(path),'Retained paths must stay inside the exact evidence packet.');const file=resolve(base,path),info=await lstat(file);
 assert(info.isFile()&&!info.isSymbolicLink()&&info.size>0&&info.size<=1024*1024,'Use bounded regular retained files.');
 const bytes=await readFile(file);return{bytes,value:path.endsWith('.json')?JSON.parse(bytes.toString('utf8')):bytes.toString('utf8')};
}
async function validateCaptures(review,{base=root}={}){
 validateLibertyHistoryGeographyReview(review);const manifest=await retained(base,review.retention.manifestPath);
 assert.equal(digest(manifest.bytes),review.retention.manifestSha256,'Retained manifest hash changed.');
 fields(manifest.value,['kind','version','checkedOn','scope','files']);assert(manifest.value.kind==='liberty-history-geography-native-retention'&&manifest.value.version===1&&manifest.value.checkedOn===review.checkedOn&&normalized(manifest.value.scope));
 const files=new Map();for(const item of list(manifest.value.files)){
  fields(item,['path','sha256','bytes','kind','originHttpCapture']);assert(!files.has(item.path)&&hash(item.sha256)&&Number.isSafeInteger(item.bytes)&&item.bytes>0&&['connector-extraction-observation','native-research-tool-result','retained-program-review','retained-program-text'].includes(item.kind)&&item.originHttpCapture===false);
  const body=await retained(base,item.path);assert.equal(body.bytes.length,item.bytes,'Retained byte size changed.');assert.equal(digest(body.bytes),item.sha256,'Retained bytes hash changed.');files.set(item.path,{...item,...body});
 }
 const payload=ref=>{const item=files.get(ref?.path);assert(item&&item.sha256===ref.sha256&&item.kind==='native-research-tool-result','The actual retained native tool result is required.');return list(item.value.result?.content).filter(block=>block.type==='text').map(block=>block.text).join('\n');};
 for(const source of review.sources){
  const item=files.get(source.nativeReceiptPath);assert(item&&item.sha256===source.nativeReceiptSha256&&item.kind==='connector-extraction-observation','A source must resolve to its actual retained receipt.');
  const receipt=item.value;assert(receipt.kind==='native-connector-extraction-observation'&&receipt.url===source.url&&normalized(receipt.excerpt)===normalized(source.shortQuote)&&receipt.reviewedOn===source.checkedOn&&receipt.originHttpStatus===null&&receipt.originBytesRetained===false,'Native source URL, date and excerpt binding changed.');
  if(receipt.reviewedFacts)assert.deepEqual(receipt.reviewedFacts,source.reviewedFacts);
  if(receipt.nativeToolResult){
   const native=payload(receipt.nativeToolResult),section=native.split('【'+receipt.nativeReference+'】')[1]?.split(/\n-{30,}\n/)[0],body=section?.replace(/^L\d+(?:@P\d+(?:-\d+)?)?:\s*/gm,'');
   assert(body&&normalized(body).includes(normalized(source.shortQuote)),'The quoted current fact must appear in its own retained native source section.');
  }
  if(receipt.linkedExhibitNativeToolResult){
   const native=payload(receipt.linkedExhibitNativeToolResult);assert(native.includes('700004d6-7b42-f111-88b5-000d3a3063b4')&&/Source: click\(\{[^}]*"id":53/.test(native),'The exact organization card must link to the reviewed version5 exhibit.');
  }
 }
 const references=new Map(review.references.map(ref=>{const entry=files.get(ref.path);assert(entry&&entry.sha256===ref.sha256&&entry.kind===ref.kind,'Original dated program evidence changed.');return[ref.id,entry];}));
 const program=references.get('history-program-review').value,text=references.get('history-program-text').value;
 assert(program.id==='liberty-history-online-baseline-2026-11-24'&&program.modelId===modelId&&program.catalogYear==='2026-2027'&&program.format==='Online'&&program.creditSystem==='semester'&&program.totalCredits===120&&program.checkedOn==='2026-11-24','The retained exact original program scope changed.');
 const source=list(program.sources).find(source=>source.id==='liberty-history-degree-review-2026-11-24'),choice=list(program.choices).find(choice=>choice.requirementId===requirementId);
 assert(source?.url===review.sources.find(source=>source.roles.includes('program-requirements')).url&&source.checkedOn==='2026-11-24'&&source.captureContentHash==='sha256:'+references.get('history-program-text').sha256&&choice?.providerCode==='GEOG 200'&&choice.credits===3&&list(program.allocationReview?.generalEducationOverlaps).includes('GEOG 200')&&normalized(text).includes('GEOG 200')&&normalized(text).includes('Information Literacy Elective'),'Retained program requirement and counted-once information-literacy evidence changed.');
 verified.add(review.sharedProofSha256);return review;
}
export async function readLibertyHistoryGeographyReview({base=root}={}){
 const bytes=await readFile(resolve(base,reviewPath)),review=JSON.parse(bytes.toString('utf8'));await validateCaptures(review,{base});return review;
}
export const libertyHistoryGeographyReview=freeze(await readLibertyHistoryGeographyReview());

export function applyLibertyHistoryGeographyReview(input,review=libertyHistoryGeographyReview){
 validateLibertyHistoryGeographyReview(review);assert(verified.has(review.sharedProofSha256),'Validate actual retained native evidence before applying a different review.');
 if(input?.school!=='Liberty University'||input.id!==modelId||input.format!=='Online'||edition(input.catalogYear||input.catalog)!=='2026-2027'||input.creditSystem!=='semester'||input.auditProvenance?.status==='student-provided'||input.appliedTransferWaiver||input.transferWaiverVariant||input.derivedVariant||input.variantOf||input.derivedFrom)return input;
 const model=clone(input),identity=review.identities[0],award=review.awards[0],placement=review.placements[0],target=review.targets[0];
 for(const key of ['totalCredits','institutionMinCredits','externalMaxCredits','majorResidencyBasisCredits','majorInstitutionFraction','upperMinCredits'])assert.equal(model[key],placement[key],'The exact reviewed History academic policy changed: '+key);
 assert(!model.generalEducationMinimums&&!model.writingIntensiveRule&&model.alternativeMaxCredits===undefined,'Additional academic policies require their own composition review.');
 const row=list(model.requirements).find(row=>row.id===requirementId);
 assert(row&&row.code==='GEOG 200'&&row.title==='Introduction to Geography'&&row.credits===3&&row.category==='major'&&row.group==='major-foundations'&&row.upper===false&&!row.institutionalOnly&&!row.requiredAtUniversity&&!row.upperOnly&&list(row.prerequisites).length===0&&row.minimumGrade===undefined&&Array.isArray(row.options)&&list(row.sourceIds).length,'The original exact GEOG200 requirement must remain intact.');
 let old=row.options.find(option=>option.id===target.fromOptionId);
 if(!old){
  // The raw factory row precedes generic registry compilation. Its one named
  // University fallback has the exact shape the registry already generates.
  // Materialize it here so the additive outside option keeps the old ordering.
  assert(row.options.length===0,'An unexpected raw option needs a separate composition review.');
  old={id:target.fromOptionId,provider:'University',title:row.title,code:row.code,credits:row.credits,upper:false,creditSystem:'semester',creditOrigin:'institutional',sourceIds:clone(row.sourceIds),evidence:'published'};
  row.options.unshift(old);
 }
 assert(old.provider==='University'&&old.code==='GEOG 200'&&old.credits===3&&old.evidence==='published','The existing University option must remain intact.');
 assert.equal(model.requirements.filter(row=>row.code==='GEOG 200').length,1);assert.deepEqual(list(model.overlaps).find(item=>item.requirementId===requirementId),placement.overlap,'GEOG200 must retain its single counted-once overlap.');
 assert(model.degreeCreditBalancePolicy?.reviewId==='liberty-cli-history-les-shortfall-reviewed-2026-12-06'&&model.reviewedBaselineChoices?.optionSelections?.['theo-104']==='liberty-reviewed-cli-the101-les-to-theo104-history-three-credits-20261206','Compose only after the independently reviewed CLI History stage.');
 const sources=new Map(list(model.sources).map(source=>[source.id,source]));
 for(const source of review.sources){const prior=sources.get(source.id);assert(!prior||prior.url===source.url,'An existing source ID has a different authority.');sources.set(source.id,{...clone(prior||{}),...clone(source)});}
 const identityIds=unique([...identity.sourceIds,...identity.providerSourceIds]),sourceIds=unique([...identityIds,...identity.periodSourceIds,...identity.gradeSourceIds,...award.sourceIds,...placement.sourceIds]);
 const next={id:target.newOptionId,provider:identity.provider,code:identity.aceId,aceId:identity.aceId,providerCourseCode:identity.providerCourseCode,title:identity.title,receivingCode:award.receivingCode,receivingTitle:award.receivingTitle,credits:award.credits,creditSystem:award.creditSystem,creditOrigin:'alternative',upper:false,sourceCredits:identity.sourceCredits,sourceCreditSystem:identity.sourceCreditSystem,sourceUpper:false,courseVersion:String(identity.aceVersion),url:review.sources.find(source=>identity.providerSourceIds.includes(source.id)).url,sourceCreditStatus:'verified-current-provider-and-ace',sourceCreditBasis:'Independent current ACE version5 source quantity; exact online receiving award and counted-once History placement reviewed separately.',identityReviewId:review.id,identityCheckedOn:review.checkedOn,identitySourceIds:identityIds,recommendationStart:identity.recommendationStart,recommendationEnd:identity.recommendationEnd,recommendationPeriodSourceIds:clone(identity.periodSourceIds),providerCoursePassingPercent:identity.minimumPassingScore,providerCoursePassingSourceIds:clone(identity.sourceIds),minScore:identity.minimumPassingScore,minScoreSourceIds:clone(identity.sourceIds),minimumTransferGrade:'C',minimumTransferGradeSourceIds:clone(identity.gradeSourceIds),assessmentReview:clone(identity.assessment),prerequisites:[],sourceCreditEvidence:{status:'reviewed',sourceIds:clone(identity.sourceIds),aceVersion:identity.aceVersion,checkedOn:review.checkedOn},sourceCreditVerification:{credits:3,creditSystem:'semester',sourceIds:clone(identity.sourceIds)},sourceIds,evidence:'published',evidenceType:'official-receiving-school-equivalency',mappingChecked:review.checkedOn,mappingReviewId:target.mappingReviewId,mappingResearchClosed:true,receivingMapStatus:'published-exact-named-requirement',preapprovalRequired:true,degreeLevels:['bachelor'],modalities:['online'],catalogs:['2026-2027'],sourcePage:2,conditions:clone(target.conditions),eligibilityReview:{eligibleToStart:true,status:'current-provider-version-reviewed',recommendationPeriodStatus:'reviewed-current-window',sourceIds:unique([...identityIds,...identity.periodSourceIds,...identity.gradeSourceIds]),reviewId:review.id,reviewedOn:review.checkedOn,individualApproval:false},mappingScope:'Exact GEOG200 placement in the reviewed2026–2027 HistoryBSOnline requirement; counted once with its information-literacy overlap.',mappingEvidence:{schoolName:model.school,programName:model.title,modelId:model.id,level:'bachelor',modality:'online',catalogYear:placement.catalogYear,provider:identity.provider,providerCourseCode:identity.aceId,receivingCode:award.receivingCode,credits:3,creditSystem:'semester',creditOrigin:'alternative',sourceIds:clone(award.sourceIds)},degreePlacementEvidence:{modelId:model.id,catalogYear:placement.catalogYear,modality:'online',requirementId,receivingCode:award.receivingCode,credits:3,creditSystem:'semester',placementType:'exact-named-requirement',sourceIds:clone(placement.sourceIds)},reviewedTargetId:target.id,reviewedSharedProofSha256:review.sharedProofSha256,historicalIdentitySourceIds:clone(identity.historicalContextSourceIds),historicalIdentityObservations:[{sourceId:identity.historicalContextSourceIds[0],observedGenericTableCredits:review.sources.find(source=>source.id===identity.historicalContextSourceIds[0]).reviewedFacts.observedGenericTableCredits,scope:'Older generic table; no exact historical version/window or individual award inferred.'}]};
 const existing=row.options.find(option=>option.id===next.id);if(existing)assert.deepEqual(existing,next,'A reviewed Geography option or canonical projection changed.');else row.options.push(next);
 const baseline=model.reviewedBaselineChoices;model.reviewedBaselineChoices={...baseline,previousReviewId:baseline.previousReviewId||baseline.reviewId,reviewId:review.id,checkedOn:review.checkedOn,sourceIds:unique([...list(baseline.sourceIds),...sourceIds]),optionSelections:{...baseline.optionSelections,[requirementId]:next.id}};
 model.reviewedSourceProjectionIds=unique([...list(model.reviewedSourceProjectionIds),review.id]);model.sources=[...sources.values()];return model;
}
