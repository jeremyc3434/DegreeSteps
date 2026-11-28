/** Private student export checks. Participation is not proof of authorship.
 * No detector, originality, factual-accuracy or institutional-permission claim
 * is made. This module makes no network or model requests. */
import {buildLearningReview} from './learning-review.mjs';
import {analyzeWritingRevision} from './learning-writing-quality.mjs';
import {checkLearningSources} from './learning-sources.mjs';
import {resolveAssignmentFormat} from './assignment-format.mjs';

const VERSION=1,MAX_CONTENT=48000,MAX_REFLECTION=2000;
const HASH=/^sha256:[a-f0-9]{64}$/,RUN_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const CHECKS=Object.freeze(['assignment','facts','sources','aiPolicy']);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=value=>typeof value==='string'?value.replaceAll('\r\n','\n').trim():'';
const validText=(value,min,max)=>typeof value==='string'&&text(value).length>=min&&text(value).length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const list=value=>Array.isArray(value)?value:[];
function error(status,code,message){const result=Error(message);result.status=status;result.code=code;result.extra={};return result;}
async function sha256(value){return'sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');}
export async function hashWritingContent(content){
  if(!validText(content,1,MAX_CONTENT))throw error(400,'invalid_student_revision','Save a complete paper within the supported size before reviewing its download.');
  return sha256(text(content));
}
function canonical(value,depth=0,state={nodes:0,characters:0}){
  if(++state.nodes>4096||depth>12)throw Error('bounds');
  if(value===undefined||value===null)return null;
  if(typeof value==='string'){state.characters+=value.length;if(value.length>100000||state.characters>300000)throw Error('bounds');return value;}
  if(typeof value==='number'){if(!Number.isFinite(value))throw Error('bounds');return value;}
  if(typeof value==='boolean')return value;
  if(Array.isArray(value)){if(value.length>128)throw Error('bounds');return value.map(item=>canonical(item,depth+1,state));}
  if(!object(value)||Object.keys(value).length>128)throw Error('bounds');
  return Object.fromEntries(Object.keys(value).sort().map(key=>{state.characters+=key.length;if(key.length>256||state.characters>300000)throw Error('bounds');return[key,canonical(value[key],depth+1,state)];}));
}
const sourceIdentity=source=>object(source)?Object.fromEntries(['id','title','url','excerpt','author','authors','date','publicationDate','publisher','doi','origin','retrievalStatus','onlineEvidence','verificationStatus','verificationReason'].filter(key=>Object.hasOwn(source,key)).map(key=>[key,source[key]])):null;
function digestInput(project,artifact){
  return{version:VERSION,project:{id:project.id,courseId:project.courseId,kind:project.kind,title:project.title,prompt:project.prompt,rubric:project.rubric,studentNotes:project.studentNotes,sources:list(project.sources).map(sourceIdentity)},paper:{action:artifact.action,content:text(artifact.content),createdAt:artifact.createdAt,inputDigest:artifact.inputDigest,studentRevision:artifact.studentRevision,sources:list(artifact.sources).map(sourceIdentity),savedEvidence:list(artifact.sourceChecks?.checkedSources).map(row=>object(row)?Object.fromEntries(['id','title','url','contentExcerpt','evidenceOrigin','onlineEvidence'].filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]])):null),assignmentFormat:artifact.assignmentFormat}};
}
function unfinishedPaper(content){
  // A standalone instruction block is unfinished work, unlike a scholarly
  // limitation, a quotation, or ordinary advice to verify a source.
  const prose=content.replace(/```[^\n]*\n[\s\S]*?```/g,' ').replace(/^\s*>[^\n]*(?:\n\s*>[^\n]*)*/gm,' ');
  return /(?:^|\n\s*\n)\s*\[(?:(?:[^\]\n]{1,90}\s+)?(?:section|paragraph|analysis|discussion|conclusion|introduction|abstract)\s*:\s*(?:add|insert|write|complete|develop|fill(?:\s+in)?)\b[^\]]{0,1900}|(?:insert|add|write|complete|todo)\b[^\]]{0,1900})\]\s*(?=\n\s*\n|$)/i.test(prose);
}
function revisionValid(revision,currentDigest){
  return object(revision)&&revision.version===VERSION&&typeof revision.baseRunId==='string'&&RUN_ID.test(revision.baseRunId)&&Number.isSafeInteger(revision.editedAt)&&revision.editedAt>0&&validText(revision.changesSummary,60,MAX_REFLECTION)&&HASH.test(revision.baseContentDigest||'')&&revision.contentDigest===currentDigest&&revision.baseContentDigest!==currentDigest;
}
const hardReviewKinds=new Set(['unknown-citation','unknown-source-link','word-count','format-conflict','citation-format','citation-placeholder','citation-metadata','personal-experience','research-evidence','source-evidence','requested-source-unreadable']);
const completenessIssue=flag=>['completeness','unfinished-content','incomplete-artifact','truncated-content'].includes(flag?.kind)||flag?.kind==='human-judgment'&&/\b(?:incomplete|unfinished|truncat\w*|cut off|missing (?:required )?(?:section|paragraph|analysis|conclusion)|placeholder)\b/i.test(flag.message||'');

export async function buildWritingExportReadiness({project,artifact=project?.artifact}={}){
  const blockers=[],seen=new Set();let artifactDigest=null,bodyWordCount=null,hasRevision=false;
  const add=(code,message,nextAction)=>{if(!seen.has(code)&&blockers.length<12){seen.add(code);blockers.push({code,message,nextAction});}};
  const receipt=status=>({version:VERSION,status,canExport:status==='reviewed-by-student',artifactDigest,blockers,bodyWordCount,aiFreeCertified:false,detectorAssessment:'not-performed'});
  if(!object(project)||project.kind!=='writing'||!object(artifact)||artifact.action!=='draft'){
    add('not-a-paper','This result is not a saved paper draft.','Open a saved paper to revise and review its download.');return receipt('blocked');
  }
  if(!validText(artifact.content,1,MAX_CONTENT)){
    add('invalid-paper','The saved paper is empty or exceeds the supported size.','Save the complete paper within the supported size before downloading it.');return receipt('blocked');
  }
  try{const serialized=JSON.stringify(canonical(digestInput(project,artifact)));if(serialized.length>300000)throw Error('bounds');artifactDigest=await sha256(serialized);}catch{
    add('invalid-review-context','The saved paper or its evidence cannot be checked within the supported limits.','Refresh the assignment and save the paper again.');return receipt('blocked');
  }
  if(artifact.stale===true)add('stale-paper','The assignment changed after this paper was saved.','Update the paper for the current assignment and save your revision.');
  if(unfinishedPaper(artifact.content))add('unfinished-content','The paper still contains a standalone instruction to add or complete part of the work.','Replace the unfinished instruction with your completed work before reviewing the download.');
  let checked,review;
  try{
    const sources=list(artifact.sources),savedRows=list(artifact.sourceChecks?.checkedSources),identityIds=sources.filter(source=>savedRows.some(row=>row?.id===source?.id&&row?.url===source?.url&&row?.status==='retrieved')).map(source=>source.id);
    // These saved identities only bind declared bibliography entries. They do
    // not recreate network provenance or verify a fact, author or publication.
    checked=await checkLearningSources({content:artifact.content,sources,fetchSources:false,verifiedSourceIds:identityIds});
    const resolved=resolveAssignmentFormat({project}),format=resolved.source!=='none'||resolved.needsClarification?resolved:object(artifact.assignmentFormat)?artifact.assignmentFormat:resolved;
    const candidate={...artifact,sourceChecks:{...artifact.sourceChecks,...checked},review:undefined};
    review=buildLearningReview({artifact:candidate,project,format,verifiedResourceIds:[]});bodyWordCount=review.wordCount??null;
    if(bodyWordCount===0)add('empty-body','The saved document has no paper body before its reference list.','Write and save the paper body before reviewing its download.');
    const analysis=analyzeWritingRevision({artifact:candidate,review,sourceChecks:checked,project});
    if(checked.unknownCitations.length||checked.unknownSourceURLs.length)add('unknown-source','The paper includes a source label or link that does not match its saved evidence.','Replace the unsupported citation or link with a source supported by the saved evidence.');
    if(checked.overlaps.some(row=>row.wordCount>=12&&(!row.quoted||!row.cited)))add('source-attribution','A substantial matching passage still needs quotation or a supported nearby citation.','Quote and cite the passage accurately, or write a substantive paraphrase with attribution.');
    if(checked.overlapsMayBeTruncated)add('incomplete-source-check','The limited comparison could not review every matching passage.','Reduce repeated source wording and run the source review again.');
    if(analysis.issues.some(issue=>issue.kind==='word-count')||analysis.wordCountGoal?.currentWithinBounds===false)add('word-count','The paper does not meet the assignment’s reviewed body-length requirement.','Revise the main body to the requested length, excluding its reference list.');
    for(const flag of review.flags){
      if(flag.kind==='word-count'||flag.kind==='unknown-citation'||flag.kind==='unknown-source-link')continue;
      if(hardReviewKinds.has(flag.kind))add('review-'+flag.kind,flag.kind==='personal-experience'?'The assignment requests a personal example that has not been provided.':flag.kind.startsWith('citation')||flag.kind==='format-conflict'?'A required citation or assignment-format issue is unresolved.':'Required source evidence is missing or unresolved.',flag.kind==='personal-experience'?'Add your own actual experience and revise the relevant passage.':flag.kind.startsWith('citation')||flag.kind==='format-conflict'?'Resolve the specific citation or format issue, then save your updated paper.':'Replace or complete the required evidence and save your updated paper.');
      if(completenessIssue(flag))add('incomplete-review','The review identifies unfinished or incomplete work.','Complete the identified work and save a revised paper before downloading it.');
    }
  }catch{
    add('source-check-unavailable','The saved evidence could not be checked reliably.','Refresh the evidence and save the paper again before reviewing its download.');
  }
  const currentDigest=await hashWritingContent(artifact.content);hasRevision=revisionValid(artifact.studentRevision,currentDigest);
  if(!hasRevision)add('student-revision-required','This paper needs a saved revision from you before download.','Read and revise the paper, then explain the changes you made. This does not certify authorship or permitted AI use.');
  if(blockers.some(blocker=>blocker.code!=='student-revision-required'))return receipt('blocked');
  if(!hasRevision)return receipt('review-required');
  const saved=project.exportReview;
  if(!object(saved)||saved.version!==VERSION||saved.artifactDigest!==artifactDigest||!object(saved.checks)||!CHECKS.every(name=>saved.checks[name]===true)||!validText(saved.reflection,60,MAX_REFLECTION)||!Number.isSafeInteger(saved.reviewedAt)||saved.reviewedAt<artifact.studentRevision.editedAt){
    add('student-review-required','Complete your review of this saved version before downloading it.','Check the assignment, facts, sources and course AI policy, and explain what you verified.');return receipt('review-required');
  }
  return receipt('reviewed-by-student');
}

export function validateStudentExportReview(input,readiness){
  if(!object(input)||Object.keys(input).some(key=>!['revision','artifactDigest','checks','reflection'].includes(key))||!object(input.checks)||Object.keys(input.checks).length!==CHECKS.length||!CHECKS.every(name=>input.checks[name]===true)||!validText(input.reflection,60,MAX_REFLECTION)||typeof input.artifactDigest!=='string'||!HASH.test(input.artifactDigest))throw error(400,'invalid_export_review','Complete all four review checks and describe what you verified in 60–2,000 characters.');
  if(!object(readiness)||readiness.version!==VERSION||!['review-required','reviewed-by-student'].includes(readiness.status)||!Array.isArray(readiness.blockers)||readiness.blockers.some(row=>row?.code!=='student-review-required')||!HASH.test(readiness.artifactDigest||''))throw error(409,'export_review_blocked','Resolve the paper’s revision and review issues before approving its download.');
  if(input.artifactDigest!==readiness.artifactDigest)throw error(409,'export_review_stale','The paper or assignment changed. Review the current saved version before downloading it.');
  return{version:VERSION,artifactDigest:input.artifactDigest,checks:Object.fromEntries(CHECKS.map(name=>[name,true])),reflection:text(input.reflection)};
}
