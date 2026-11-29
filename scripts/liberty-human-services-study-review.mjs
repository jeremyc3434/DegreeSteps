/** Build-only, data-scoped Study.com evidence. No individual awards or runtime research. */
import assert from 'node:assert/strict';
import {readFile,lstat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve(import.meta.dirname,'..');
const reviewPath='content/research-batches/liberty-human-services-psyc316-reviewed-2026-11-29.json';
const list=value=>Array.isArray(value)?value:[];
const unique=values=>[...new Set(values)];
const digest=value=>createHash('sha256').update(value).digest('hex');
const clone=structuredClone;
const normalized=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();
const catalog=value=>String(value??'').replace(/[–—]/g,'-');
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const positive=value=>Number.isSafeInteger(value)&&value>0;
const retainedPath=value=>typeof value==='string'&&/^content\/research-batches\/[a-zA-Z0-9_./-]+\.json$/.test(value)&&!value.split('/').some(part=>['.','..',''].includes(part));
const verifiedProofs=new Set();
function fields(value,allowed,required=allowed){
 assert(value&&typeof value==='object'&&!Array.isArray(value),'Expected a typed evidence object.');
 assert(Object.keys(value).every(key=>allowed.includes(key)),'Unknown evidence fields require schema review.');
 assert(required.every(key=>Object.hasOwn(value,key)),'Required evidence field missing.');
}
function freeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
function indexed(rows,label){assert(Array.isArray(rows)&&rows.length>0,label+' needs an explicit inventory.');const result=new Map();for(const row of rows){assert(typeof row.id==='string'&&row.id.trim()&&!result.has(row.id),label+' IDs must be unique.');result.set(row.id,row);}return result;}
function proofBody(review){return Object.fromEntries(['retention','sources','identities','awards','placements','targets'].map(key=>[key,review[key]]));}
function official(source){
 let url;try{url=new URL(source.url);}catch{return false;}
 const hosts={ace:['www.acenet.edu'],provider:['study.com'],university:['www.liberty.edu','catalog.liberty.edu']};
 return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&hosts[source.kind]?.includes(url.hostname);
}

export function validateLibertyScopedStudyReview(review){
 fields(review,['kind','version','id','checkedOn','automaticApprovals','studentCreditsAwarded','retention','sources','identities','awards','placements','targets','independentFactReview','sharedProofSha256']);
 assert(review.kind==='liberty-scoped-study-reviewed-evidence'&&review.version===1&&typeof review.id==='string'&&day(review.checkedOn),'Use a dated scoped Study review.');
 assert(review.automaticApprovals===0&&review.studentCreditsAwarded===0,'Evidence cannot award student credit.');
 fields(review.retention,['manifestPath','manifestSha256','originHttpCaptureClaimed']);
 assert(retainedPath(review.retention.manifestPath)&&hash(review.retention.manifestSha256)&&review.retention.originHttpCaptureClaimed===false,'Retain extraction bytes without an origin HTTP claim.');
 assert(hash(review.sharedProofSha256)&&digest(JSON.stringify(proofBody(review)))===review.sharedProofSha256,'The complete shared proof and target digest changed.');
 fields(review.independentFactReview,['reviewedOn','status','note']);
 assert(day(review.independentFactReview.reviewedOn)&&review.independentFactReview.reviewedOn<=review.checkedOn&&review.independentFactReview.status==='verified-primary-chain'&&normalized(review.independentFactReview.note),'Independent source review must be recorded.');
 const sources=indexed(review.sources,'Sources'),identities=indexed(review.identities,'Identities'),awards=indexed(review.awards,'Awards'),placements=indexed(review.placements,'Placements');
 const refs=(ids,kind)=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>sources.has(id)&&(!kind||sources.get(id).kind===kind));
 for(const source of sources.values()){
  fields(source,['id','kind','title','url','checkedOn','shortQuote','nativeReceiptPath','nativeReceiptSha256','retrievalMethod','originHttpCapture']);
  assert(official(source)&&day(source.checkedOn)&&source.checkedOn<=review.checkedOn&&normalized(source.title)&&normalized(source.retrievalMethod),'Use independently identified official source authorities.');
  assert(normalized(source.shortQuote)&&normalized(source.shortQuote).split(' ').length<=25&&retainedPath(source.nativeReceiptPath)&&source.nativeReceiptPath.startsWith(dirname(review.retention.manifestPath)+'/')&&hash(source.nativeReceiptSha256)&&source.originHttpCapture===false,'Every source needs its bounded extraction and exact quote hash.');
 }
 for(const identity of identities.values()){
  fields(identity,['id','provider','aceId','aceVersion','providerCourseCode','title','sourceCredits','sourceCreditSystem','sourceUpper','recommendationStart','recommendationEnd','minimumPassingScore','sourceIds','periodSourceIds','providerSourceIds','assessment']);
  assert(identity.provider==='Study.com'&&/^SDCM-\d{4}$/.test(identity.aceId)&&positive(identity.aceVersion)&&normalized(identity.providerCourseCode)&&normalized(identity.title),'Exact provider and ACE course identities required.');
  assert(positive(identity.sourceCredits)&&identity.sourceCreditSystem==='semester'&&typeof identity.sourceUpper==='boolean'&&Number.isFinite(identity.minimumPassingScore)&&identity.minimumPassingScore>=0&&identity.minimumPassingScore<=100,'Original source quantity, level and passing criterion must be explicit.');
  assert(day(identity.recommendationStart)&&day(identity.recommendationEnd)&&identity.recommendationStart<=review.checkedOn&&identity.recommendationEnd>=review.checkedOn,'Future or expired recommendations cannot be called current.');
  assert(refs(identity.sourceIds,'ace')&&refs(identity.periodSourceIds,'ace')&&refs(identity.providerSourceIds,'provider'),'Identity, recommendation period and provider eligibility are separate source roles.');
  fields(identity.assessment,['kind','requiredAssignments','finalExamRequired','effectiveOn','sourceIds']);
  assert(identity.assessment.kind==='course-specific-provider-review'&&positive(identity.assessment.requiredAssignments)&&typeof identity.assessment.finalExamRequired==='boolean'&&day(identity.assessment.effectiveOn)&&identity.assessment.effectiveOn<=review.checkedOn&&refs(identity.assessment.sourceIds,'provider'),'Use reviewed course-specific assessment conditions.');
 }
 for(const award of awards.values()){
  fields(award,['id','providerCode','receivingCode','receivingTitle','credits','creditSystem','format','catalogYear','degreeLevel','sourcePage','guideUpdated','sourceIds']);
  assert(/^SDCM-\d{4}$/.test(award.providerCode)&&/^[A-Z]{2,5} \d{3}$/.test(award.receivingCode)&&normalized(award.receivingTitle)&&positive(award.credits)&&award.creditSystem==='semester','The university award is distinct from original source credit.');
  assert(['Online','Residential'].includes(award.format)&&/^20\d{2}-20\d{2}$/.test(award.catalogYear)&&['associate','bachelor'].includes(award.degreeLevel)&&positive(award.sourcePage)&&/^20\d\d-\d\d$/.test(award.guideUpdated)&&refs(award.sourceIds,'university'),'The receiving guide requires actual format, catalog, level and page scope.');
 }
 for(const placement of placements.values()){
  fields(placement,['id','modelId','school','format','catalogYear','requirementId','credits','category','upper','minimumGrade','allowedPrefixes','minimumCourseLevel','maximumCourseLevel','totalCredits','institutionMinCredits','externalMaxCredits','majorMinInstitutionCredits','sourceIds','excludeAlreadyUsed']);
  assert(placement.school==='Liberty University'&&normalized(placement.modelId)&&normalized(placement.requirementId)&&['Online','Residential'].includes(placement.format)&&/^20\d{2}-20\d{2}$/.test(placement.catalogYear),'Exact degree placement scope required.');
  assert(positive(placement.credits)&&placement.category==='major'&&placement.upper===true&&placement.minimumGrade==='C'&&placement.excludeAlreadyUsed===true&&Array.isArray(placement.allowedPrefixes)&&placement.allowedPrefixes.length>0&&placement.allowedPrefixes.every(code=>/^[A-Z]{2,5}$/.test(code)),'This schema supports reviewed upper-major C-grade elective placements only.');
  assert(positive(placement.minimumCourseLevel)&&positive(placement.maximumCourseLevel)&&placement.minimumCourseLevel<=placement.maximumCourseLevel&&['totalCredits','institutionMinCredits','externalMaxCredits','majorMinInstitutionCredits'].every(key=>positive(placement[key]))&&refs(placement.sourceIds,'university'),'Degree quantity and elective restrictions require university proof.');
 }
 const targets=indexed(review.targets,'Targets'),placed=new Set(),newIds=new Set();
 for(const target of targets.values()){
  fields(target,['id','identityId','awardId','placementId','fromOptionId','newOptionId','mappingReviewId','setReviewedBaselineChoice','canonicalReferences','conditions']);
  const identity=identities.get(target.identityId),award=awards.get(target.awardId),placement=placements.get(target.placementId);
  assert(identity&&award&&placement&&identity.aceId===award.providerCode&&identity.sourceCredits===award.credits&&identity.sourceUpper===placement.upper&&award.credits===placement.credits&&award.format===placement.format&&award.catalogYear===placement.catalogYear,'Shared identity, award and degree placement proofs must join exactly.');
  const parts=award.receivingCode.match(/^([A-Z]+) (\d+)$/),level=Number(parts?.[2]);
  assert(placement.allowedPrefixes.includes(parts?.[1])&&level>=placement.minimumCourseLevel&&level<=placement.maximumCourseLevel,'The receiving award does not fit the reviewed elective rule.');
  const key=placement.modelId+':'+placement.requirementId;
  assert(!placed.has(key)&&!newIds.has(target.newOptionId)&&normalized(target.fromOptionId)&&normalized(target.newOptionId)&&target.fromOptionId!==target.newOptionId&&normalized(target.mappingReviewId)&&target.setReviewedBaselineChoice===true,'Targets need unique exact requirements and separately preserved old options.');placed.add(key);newIds.add(target.newOptionId);
  assert(Array.isArray(target.canonicalReferences)&&target.canonicalReferences.length>0,'Retain exact authored canonical references.');
  for(const ref of target.canonicalReferences){fields(ref,['path','recordId']);assert(/^content\/pathway-kits\/liberty\/(programs\/[a-z0-9-]+|equivalencies)\.json$/.test(ref.path)&&normalized(ref.recordId),'Canonical references must be bounded Liberty kit records.');}
  assert(Array.isArray(target.conditions)&&target.conditions.length>0&&target.conditions.every(value=>typeof value==='string'&&normalized(value))&&target.conditions.some(value=>/grade of C/i.test(value))&&target.conditions.some(value=>/official/i.test(value)&&/record|transcript/i.test(value)),'Keep C-grade and official-record personal conditions.');
 }
 return review;
}

async function nativeJSON(base,path){
 const file=resolve(base,path),info=await lstat(file);assert(info.isFile()&&!info.isSymbolicLink()&&info.size>0&&info.size<=1024*1024,'Retained extraction must be a bounded regular JSON file.');
 const bytes=await readFile(file);return{bytes,value:JSON.parse(bytes.toString('utf8'))};
}
export async function validateLibertyScopedStudyCaptures(review,{base=root}={}){
 validateLibertyScopedStudyReview(review);
 const manifest=await nativeJSON(base,review.retention.manifestPath);assert.equal(digest(manifest.bytes),review.retention.manifestSha256,'Retained manifest hash changed.');
 fields(manifest.value,['kind','version','checkedOn','scope','files']);assert(manifest.value.kind==='liberty-study-reviewed-native-retention'&&manifest.value.version===1&&manifest.value.checkedOn===review.checkedOn&&Array.isArray(manifest.value.files),'Use the exact native extraction retention manifest.');
 const receipts=new Map();
 for(const file of manifest.value.files){
  fields(file,['path','sha256','bytes','kind','originHttpCapture']);assert(retainedPath(file.path)&&file.path.startsWith(dirname(review.retention.manifestPath)+'/')&&!receipts.has(file.path)&&hash(file.sha256)&&positive(file.bytes)&&file.kind==='connector-extraction-observation'&&file.originHttpCapture===false,'Retained extraction manifest entries must be unique and typed.');
  const receipt=await nativeJSON(base,file.path);assert.equal(receipt.bytes.length,file.bytes,'Retained extraction size changed.');assert.equal(digest(receipt.bytes),file.sha256,'Retained extraction hash changed.');receipts.set(file.path,{...file,value:receipt.value});
 }
 for(const source of review.sources){
  const receipt=receipts.get(source.nativeReceiptPath);assert(receipt&&receipt.sha256===source.nativeReceiptSha256,'Source does not match its retained extraction.');
  assert(receipt.value.kind==='native-connector-extraction-observation'&&receipt.value.url===source.url&&normalized(receipt.value.excerpt)===normalized(source.shortQuote)&&receipt.value.reviewedOn===source.checkedOn&&receipt.value.originBytesRetained===false&&receipt.value.originHttpStatus===null,'Actual source URL, quote and observation metadata must match the retained extraction.');
 }
 verifiedProofs.add(review.sharedProofSha256);return review;
}

export const libertyHumanServicesStudyReview=freeze(JSON.parse(await readFile(resolve(root,reviewPath),'utf8')));
await validateLibertyScopedStudyCaptures(libertyHumanServicesStudyReview);

export function applyLibertyHumanServicesStudyReview(input,review=libertyHumanServicesStudyReview){
 validateLibertyScopedStudyReview(review);assert(verifiedProofs.has(review.sharedProofSha256),'Validate actual retained source hashes before applying another review.');
 if(input?.auditProvenance?.status==='student-provided'||input?.school!=='Liberty University')return input;
 const targets=review.targets.filter(target=>{const placement=review.placements.find(row=>row.id===target.placementId);return placement.modelId===input.id&&placement.format===input.format&&placement.catalogYear===catalog(input.catalogYear||input.catalog);});
 if(!targets.length)return input;
 const model=clone(input),sources=new Map(list(model.sources).map(source=>[source.id,source]));
 for(const target of targets){
  const identity=review.identities.find(row=>row.id===target.identityId),award=review.awards.find(row=>row.id===target.awardId),placement=review.placements.find(row=>row.id===target.placementId);
  for(const field of ['totalCredits','institutionMinCredits','externalMaxCredits','majorMinInstitutionCredits'])assert.equal(model[field],placement[field],'The reviewed degree policy changed: '+field);
  const row=list(model.requirements).find(row=>row.id===placement.requirementId);assert(row&&row.credits===placement.credits&&row.category===placement.category&&row.upper===placement.upper&&row.minimumGrade===placement.minimumGrade&&row.excludeAlreadyUsed===true,'The reviewed requirement changed.');
  const actualPrefixes=list(row.allowedPrefixes||row.allowedCoursePrefixes);
  assert(actualPrefixes.length>0&&new Set(actualPrefixes).size===actualPrefixes.length,'The reviewed elective needs a nonempty explicit department set.');
  assert.deepEqual([...actualPrefixes].sort(),[...placement.allowedPrefixes].sort(),'The reviewed elective department set changed.');
  assert((row.minimumCourseLevel||row.minCourseLevel)===placement.minimumCourseLevel&&(row.maximumCourseLevel||row.maxCourseLevel)===placement.maximumCourseLevel,'The reviewed elective level range changed.');
  const old=list(row.options).find(option=>option.id===target.fromOptionId);
  assert(old&&old.provider===identity.provider&&old.code===identity.aceId&&old.receivingCode===award.receivingCode&&old.credits===award.credits&&old.creditSystem===award.creditSystem,'The exact original receiving option changed.');
  assert(old.sourceCredits==null||old.sourceCredits===identity.sourceCredits,'Do not overwrite a conflicting original source quantity.');
  assert(old.sourceCreditSystem==null||old.sourceCreditSystem===identity.sourceCreditSystem,'Do not overwrite conflicting original source units.');
  assert(old.sourceUpper==null||old.sourceUpper===identity.sourceUpper,'Do not overwrite a conflicting original source level.');
  assert(old.courseVersion==null||String(old.courseVersion)===String(identity.aceVersion),'Do not overwrite a historical ACE version.');
  assert(old.recommendationStart==null||old.recommendationStart===identity.recommendationStart,'Do not overwrite a historical recommendation period.');
  assert(old.recommendationEnd==null||old.recommendationEnd===identity.recommendationEnd,'Do not overwrite a historical recommendation period.');
  const sourceIds=unique([...identity.sourceIds,...identity.periodSourceIds,...identity.providerSourceIds,...identity.assessment.sourceIds,...award.sourceIds,...placement.sourceIds]);
  const next={...clone(old),id:target.newOptionId,aceId:identity.aceId,courseVersion:String(identity.aceVersion),providerCourseCode:identity.providerCourseCode,sourceCredits:identity.sourceCredits,sourceCreditSystem:identity.sourceCreditSystem,sourceUpper:identity.sourceUpper,sourceCreditStatus:'verified-current-provider-and-ace',sourceCreditBasis:'Independent current ACE source quantity and version; university receiving award and degree application separately reviewed.',recommendationStart:identity.recommendationStart,recommendationEnd:identity.recommendationEnd,recommendationPeriodSourceIds:clone(identity.periodSourceIds),identityCheckedOn:review.checkedOn,identityReviewId:review.id,identitySourceIds:unique([...list(old.identitySourceIds),...identity.sourceIds,...identity.providerSourceIds]),sourceIds:unique([...list(old.sourceIds),...sourceIds]),evidence:'published',mappingChecked:review.checkedOn,mappingReviewId:target.mappingReviewId,degreeLevels:[award.degreeLevel],modalities:[award.format==='Online'?'online':'campus'],catalogs:[award.catalogYear],providerCoursePassingPercent:identity.minimumPassingScore,providerCoursePassingSourceIds:clone(identity.sourceIds),minScore:identity.minimumPassingScore,minScoreSourceIds:clone(identity.sourceIds),minimumTransferGrade:placement.minimumGrade,minimumTransferGradeSourceIds:clone(placement.sourceIds),assessmentReview:clone(identity.assessment),sourceCreditEvidence:{status:'reviewed',sourceIds:clone(identity.sourceIds),aceVersion:identity.aceVersion,checkedOn:review.checkedOn},sourceCreditVerification:{credits:identity.sourceCredits,creditSystem:identity.sourceCreditSystem,sourceIds:clone(identity.sourceIds)},conditions:unique([...list(old.conditions).filter(value=>!value.includes('Independent source-credit quantities and recommendation windows were not established')&&!value.startsWith('Proposed use in this published elective block.')), ...target.conditions]),reviewedTargetId:target.id,reviewedSharedProofSha256:review.sharedProofSha256};
  const existing=row.options.find(option=>option.id===next.id);if(existing)assert.deepEqual(existing,next,'A reviewed option conflicts with a previous application.');else row.options.push(next);
  assert(model.reviewedBaselineChoices&&typeof model.reviewedBaselineChoices.optionSelections==='object','The existing authored baseline must be present.');
  const baseline=model.reviewedBaselineChoices;
  model.reviewedSourceProjectionIds=unique([...list(model.reviewedSourceProjectionIds),review.id]);
  model.reviewedBaselineChoices={...baseline,previousReviewId:baseline.previousReviewId||baseline.reviewId,reviewId:review.id,checkedOn:review.checkedOn,sourceIds:unique([...list(baseline.sourceIds),...sourceIds]),optionSelections:{...baseline.optionSelections,[placement.requirementId]:next.id}};
  for(const id of sourceIds){const source=review.sources.find(source=>source.id===id),prior=sources.get(id);assert(!prior||prior.url===source.url,'A source ID conflicts with another authority.');sources.set(id,clone(source));}
 }
 model.sources=[...sources.values()];return model;
}
