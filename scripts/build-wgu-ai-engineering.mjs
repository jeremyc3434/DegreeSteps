/** Reproducible current-catalog AI Engineering coursework plan from exact WGU evidence. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import Assessment from '../dist/course-assessment.js';
import {isMain,root,stringifyKit} from './pathway-factory/lib.mjs';
import {buildPrograms} from './wgu-agreement-ledgers.mjs';
import {loadAIEngineeringEvidence,PAGE,PROGRAM,validateAICatalog} from './wgu-ai-engineering.mjs';
import {validateWguProgramReview} from './wgu-data-analytics.mjs';

export const CURRENT_REVIEW_PATH='content/pathway-kits/wgu/reviews/ai-engineering-2026-12-07.json';
export const ROUTE={id:'wgu-bs-ai-engineering-reviewed',school:'Western Governors University',title:'AI Engineering – B.S.',level:'bachelor',modalities:['online'],url:PAGE,field:'technology',fields:['technology']};
const REVIEW_ID='wgu-bsaie-baseline-review-2026-12-07';
const CHECKED='2026-12-07';
const read=async file=>JSON.parse(await readFile(resolve(root,file),'utf8'));

async function loadCurrentEvidence(){
  const [review,prior,assessments]=await Promise.all([read(CURRENT_REVIEW_PATH),loadAIEngineeringEvidence(),read('content/discovery/course-assessment-reviews.json')]);
  await validateWguProgramReview(review,{program:PROGRAM,reviewId:REVIEW_ID,pageUrl:PAGE,checkedOn:CHECKED});
  const get=role=>review.captures.find(source=>source.role===role);
  const updatedCourses=(await read(get('curriculum').capture))[0].courses;
  const rows=validateAICatalog(prior.support.get('catalog-ledger').body,updatedCourses);
  assert.equal(updatedCourses.filter(course=>/\bcapstone course\b/i.test(course.courseDescription)).map(course=>course.courseCode).join(','),'E090');
  assert.deepEqual(review.capstonePlan,{code:'E090',treatment:'complete-at-wgu-in-this-plan',receivingRecordId:prior.guideline.id,receivingRecordVersion:prior.guideline.recordVersion});
  for(const source of review.captures){
    const receipt=await read(source.capture.replace(/\.txt$/,'.json'));
    assert.equal(source.fetchedAt,receipt.fetchedAt);
    if(source.role==='receiving-map')assert.equal(source.receivingCheckedOn,CHECKED);
  }
  const metadata=await read(get('metadata').capture);
  assert.equal(metadata.find(program=>program.id===270)?.approvalStatus,'Pending','Review a newly approved AI Engineering catalog separately');
  const page=await readFile(resolve(root,get('program-page').capture),'utf8');
  assert(/E-Books and Resources Fee\s*\+\s*\$\s*200/i.test(page)&&/Tuition\s*\$\s*4200/i.test(page)&&/per six-month term/i.test(page)&&/competency-based/i.test(page),'Review the exact tuition, resource fee and competency format together');
  const policy=review.undergraduateTransferPolicy;
  assert.equal(policy.url,'https://cm.wgu.edu/t5/WGU-Student-Policy-Handbook/1-3-2-Undergraduate-Transfer-Credit/ta-p/49140');
  const receipt=await read(policy.capture.replace(/\.txt$/,'.json'));
  const policyBytes=await readFile(resolve(root,policy.capture));
  assert.equal(createHash('sha256').update(policyBytes).digest('hex'),policy.sha256);
  assert.equal(receipt.status,200);assert.equal(receipt.url,policy.url);assert.equal(receipt.sha256,policy.sha256);

  const {Sophia:scopedIdentity}=review.identityOverrides;
  assert.deepEqual(Object.keys(review.identityOverrides),['Sophia']);
  assert.deepEqual(Object.keys(scopedIdentity),['SOPH-0070']);
  const lab=scopedIdentity['SOPH-0070'];
  assert.equal(lab.providerCourseCode,'SCIE1031');assert.equal(lab.sourceCredits,1);assert.equal(lab.sourceCreditSystem,'semester');
  assert.equal(lab.sourceCreditStatus,'verified');assert(lab.recommendationStart<=CHECKED&&lab.recommendationEnd>=CHECKED);

  const assessment=Assessment.create(assessments,{asOf:CHECKED});
  assert(assessment.valid,'Exact course assessment records must validate before the plan publishes');
  const reviewedAssessmentCourses={};
  for(const entry of assessments.reviews){
    if(entry.provider==='University')continue;
    for(const code of entry.courseCodes)if(assessment.describe(null,{provider:entry.provider,code}).reviewId)
      (reviewedAssessmentCourses[entry.provider]??=[]).push(code);
  }
  return {review,prior,rows,page:get('program-page'),reviewedAssessmentCourses};
}

export async function buildAIEngineering({check=false}={}){
  const {review,prior,rows,page,reviewedAssessmentCourses}=await loadCurrentEvidence();
  const modelId='curriculum-'+ROUTE.id;
  const pageId='wgu-bsaie-current-program-20261207';
  const catalogId='wgu-bsaie-printed-catalog-20261126';
  const capstoneId='wgu-bsaie-e090-capstone-20261126';
  const policyId='wgu-bsaie-undergraduate-transfer-policy-20261207';
  const guideId='wgu-bsaie-transfer-guidelines-20261207';
  const scope={schoolName:ROUTE.school,programName:ROUTE.title,programId:PROGRAM.programId,programCode:PROGRAM.code,level:'bachelor',modality:'online',catalogYear:PROGRAM.catalog,creditSystem:'competency-unit'};
  const source=(id,title,record,roles,checked=CHECKED)=>({id,title,url:record.url,kind:'university',roles,checked,capture:record.capture,sha256:record.sha256,scope});
  const seed={
    modelId,routeIds:[ROUTE.id],title:ROUTE.title,transferNotices:'reviewed-options-with-coverage-caveat',
    reviewedCourseOrder:rows.map(row=>row.code),reviewedAssessmentCourses,
    modelFields:{pricing:{model:'subscription',amount:4400,tuitionPerTerm:4200,resourceFeePerTerm:200,includesResourceFee:true,period:'6 months',currency:'USD',sourceUrl:PAGE,sourceIds:[pageId],checkedOn:CHECKED,notes:['WGU bills tuition and the resource fee every six months. Total cost depends on the number of terms you need and any separate provider charges.']}},
    supplementalSources:[
      source(pageId,'WGU AI Engineering program, six-month tuition, resource fee and admission requirements',page,['pricing','admissions','learning-format']),
      source(catalogId,'WGU November 2026 institutional catalog, AI Engineering standard path',prior.support.get('catalog-ledger'),['degree-catalog','course-sequence'],'2026-11-26'),
      source(capstoneId,'WGU November 2026 institutional catalog, E090 Applied AI Engineering capstone',prior.support.get('capstone-description'),['capstone-description'],'2026-11-26'),
      source(policyId,'WGU Undergraduate Transfer Credit policy',review.undergraduateTransferPolicy,['transfer-policy'])
    ],
    reviewedCapstoneCourses:[{...review.capstonePlan,title:prior.capstone.courseName,programId:PROGRAM.programId,programCode:PROGRAM.code,catalogTerm:PROGRAM.catalog,sourceId:capstoneId,sourceSha256:prior.review.capstoneReview.sourceSha256,quote:prior.review.capstoneReview.quote}],
    additionalResearchNotices:[
      {owner:'student',status:'personal-task',message:'Confirm which WGU admission route applies. WGU requires a high school diploma or equivalent and qualifying precalculus and programming preparation.',sourceIds:[pageId]},
      {owner:'student',status:'personal-task',message:'This plan schedules Applied AI Engineering (E090) at WGU. If you already completed an equivalent course, ask WGU to confirm its use for E090 and its effect on residency before changing this course.',sourceIds:[capstoneId,guideId,policyId]},
      {owner:'student',status:'personal-task',message:'Confirm the catalog for your enrollment date and submit outside coursework for evaluation before starting at WGU.',sourceIds:[catalogId,policyId]}
    ]
  };
  const study=review.captures.find(source=>source.provider==='Study.com');
  const studyReview={id:review.id,checkedOn:study.receivingCheckedOn,provider:study.provider,agreementId:study.agreementId,agreementRecordVersion:study.agreementRecordVersion,sourceSha256:study.sha256,scope:{programs:[{programId:PROGRAM.programId,programCode:PROGRAM.code,catalog:PROGRAM.catalog}]}};
  const api=review.captures.filter(source=>source.role!=='program-page');
  const result=await buildPrograms({check,configs:[PROGRAM],review:{id:review.id,checkedOn:CHECKED,reviewer:'DegreeSteps exact program and partner agreement review'},seeds:{[PROGRAM.slug]:seed},studyReview,captureReviews:Object.fromEntries(api.map(source=>[source.url,source.sha256])),captureFiles:api.map(source=>source.capture),identityOverrides:review.identityOverrides});
  const schoolPath='content/pathway-kits/wgu/school.json';
  const school=await read(schoolPath),publication=school.publish.documents.find(document=>document.path==='content/curricula/wgu-pathway-kit.json');
  if(!school.programOrder.includes(PROGRAM.slug))school.programOrder.push(PROGRAM.slug);
  if(!publication.programs.includes(PROGRAM.slug))publication.programs.push(PROGRAM.slug);
  for(const routes of [school.routes,publication.routes])if(!routes.some(route=>route.id===ROUTE.id))routes.push(ROUTE);
  const output=stringifyKit(school)+'\n';
  if(check){
    assert.deepEqual(result.stale,[],'Rebuild the exact WGU AI Engineering ledger and receiving maps');
    assert.equal(await readFile(resolve(root,schoolPath),'utf8'),output,'Register the reviewed WGU AI Engineering route');
  }else await writeFile(resolve(root,schoolPath),output);
  return result;
}

if(isMain(import.meta))console.log(JSON.stringify(await buildAIEngineering({check:process.argv.includes('--check')}),null,2));
