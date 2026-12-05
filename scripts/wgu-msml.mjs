/** Exact MSML curriculum baseline. This does not create any outside graduate-course award. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {root,isMain,slug,stringifyKit,normalizeText} from './pathway-factory/lib.mjs';
import Estimate from '../dist/plan-estimate-engine.js';
import {validateProgramRequirementPacket} from './program-requirements-metadata.mjs';

export const REVIEW_PATH='content/pathway-kits/wgu/reviews/msml-2026-12-05.json';
export const CATALOG_URL='https://www.wgu.edu/content/dam/wgu-65-assets/western-governors/documents/institutional-catalog/2026/catalog-december-2026.pdf';
export const PROGRAM_URL='https://www.wgu.edu/online-business-degrees/management-leadership-masters-program.html';
export const POLICY_URL='https://cm.wgu.edu/t5/WGU-Student-Policy-Handbook/2-1-11-Residency-Requirements-and-Credentialing/ta-p/23797';
export const MSML_RATE_ID='wgu-msml-202007-reviewed-20261205';
export const MSML_REQUIREMENT_REVIEW_ID='wgu-msml-requirements-20261205';
export const MSML_PROGRAM=Object.freeze({
  slug:'management-and-leadership-ms',modelId:'curriculum-wgu-catalog-361f89603efa8208',
  routeIds:['wgu-catalog-361f89603efa8208'],
  title:'Master of Science, Management and Leadership',code:'MSML',catalog:'202007',total:31,page:92,
  rows:[
    ['MGMT 5000','C200','Managing Organizations and Leading People',3,1],
    ['MGMT 5020','C203','Becoming an Effective Leader',3,1],
    ['HRM 5010','C202','Managing Human Capital',3,1],
    ['BUS 5000','C201','Business Acumen',3,2],
    ['MGMT 5010','C204','Management Communication',3,2],
    ['MGMT 6000','C206','Ethical Leadership',3,2],
    ['MGMT 5030','C205','Leading Teams',3,3],
    ['MGMT 6040','C208','Change Management and Innovation',3,3],
    ['MGMT 6050','C209','Strategic Management',3,3],
    ['MGMT 6910','C210','Management and Leadership Capstone',4,4]
  ]
});
const read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const hash=value=>createHash('sha256').update(value).digest('hex');
const compact=value=>String(value).normalize('NFKC').replace(/[‐-―−]/g,'-').replace(/\s+/g,' ').trim();
const sourceId=role=>'wgu-msml-'+role+'-20261205';
const sameUrl=(a,b)=>new URL(a).href===new URL(b).href;
const footer='MSML 202007 Total CUs: 31';

/** Only the ten exact rows of the current MSML edition can become requirements. */
export function parseMSMLCatalog(body){
  const lines=String(body).split(/\r?\n/).map(compact);
  assert.equal(lines.filter(line=>line===footer).length,1,'The original MSML 202007/31-CU footer must appear once');
  const end=lines.indexOf(footer),rows=[];
  for(const line of lines.slice(0,end)){
    const match=line.match(/^([A-Z]{2,5} \d{4}) (C\d{3}) (.+?) (\d+) (\d+)$/);
    if(match)rows.push({ccn:match[1],code:match[2],title:match[3],credits:Number(match[4]),term:Number(match[5]),quote:line});
  }
  assert.deepEqual(rows.map(row=>[row.ccn,row.code,row.title,row.credits,row.term]),MSML_PROGRAM.rows,'Retain all exact MSML course identities, CU quantities and printed terms');
  assert.equal(new Set(rows.map(row=>row.code)).size,10);
  assert.equal(rows.reduce((sum,row)=>sum+row.credits,0),31);
  return {...MSML_PROGRAM,rows,footer};
}

/** Capture metadata is independently pinned in this program's academic review. */
export async function loadMSMLEvidence(review=undefined){
  review??=await read(REVIEW_PATH);
  assert.equal(review.version,1);assert.equal(review.id,'wgu-msml-review-2026-12-05');
  assert.equal(review.checkedOn,'2026-12-05');
  assert.deepEqual(review.program,{code:'MSML',catalog:'202007',totalCredits:31,page:92});
  assert.equal(review.captures.length,4);
  assert.deepEqual(review.captures.map(source=>source.role).sort(),['capstone-descriptions','catalog','program-page','residency']);
  const texts=new Map();
  for(const source of review.captures){
    assert(/^content\/source-captures\/[a-f0-9]{16}\.txt$/.test(source.capture),'Retain actual canonical university captures');
    const body=await readFile(resolve(root,source.capture),'utf8'),meta=await read(source.capture.replace(/\.txt$/,'.json'));
    assert.equal(hash(body),source.sha256);assert.equal(meta.sha256,source.sha256);
    assert([200,206].includes(meta.status),'An origin response must retain its actual successful status');
    assert.equal(source.fetchedAt,meta.fetchedAt,'Do not replace original retrieval time with a review date');
    assert(meta.fetchedAt.slice(0,10)<=review.checkedOn);
    assert(sameUrl(meta.finalUrl||meta.url,source.url));
    if(['catalog','capstone-descriptions'].includes(source.role)){
      assert(sameUrl(source.url,CATALOG_URL));assert.equal(source.documentSha256,meta.documentSha256);
      assert(/^[a-f0-9]{64}$/.test(source.documentSha256));assert.equal(source.pages,meta.pages);assert.equal(source.columns,meta.columns);
      if(source.role==='catalog'){assert.equal(source.pages,'92');assert.equal(source.columns,1);}
      else {assert.equal(source.pages,'270-271');assert.equal(source.columns,2);}
    }
    if(source.role==='program-page')assert(sameUrl(source.url,PROGRAM_URL));
    if(source.role==='residency'){
      assert(sameUrl(source.url,POLICY_URL));assert.equal(source.retrieval,'retained-primary-source-rereview');
      assert.equal(source.capture,'content/source-captures/6b16dfcc2ae041d6.txt');
      assert.equal(source.sha256,'6b16dfcc2ae041d617820db0691891157060f40fc59d90a2ae13e967979c37e5');
      assert.equal(source.fetchedAt,'2026-11-25T23:11:15.097Z');
    }
    texts.set(source.role,body);
  }
  const documentHashes=review.captures.filter(source=>source.documentSha256).map(source=>source.documentSha256);
  assert.equal(new Set(documentHashes).size,1,'Ledger and capstone sections belong to the same actual December catalog');
  const definition=parseMSMLCatalog(texts.get('catalog'));
  const policy=normalizeText(texts.get('residency')),descriptions=normalizeText(texts.get('capstone-descriptions')),page=normalizeText(texts.get('program-page'));
  assert(policy.includes('for graduate degree programs, students must earn at least 50% of the required degree competency units directly from the program the student is actively pursuing at wgu.'));
  assert(policy.includes('in addition to any required capstone course(s) or clinical(s).'));
  assert(descriptions.includes('c210 - management and leadership capstone - this course is the culminating assessment of the msml curriculum'));
  assert(page.includes('tuition per six-month term is $4,850'));
  assert(/e-books (?:and|&) resources fee (?:\+ )?\$ ?200/.test(page),'Keep the separate mandatory resource charge');
  assert(page.includes('recognized, accredited institution')&&page.includes('bachelor')&&page.includes('do not need to take the gre or gmat'));
  assert(page.includes('competency-based')&&page.includes('10 courses')&&page.includes('100% online'));
  return {review,definition,texts};
}

export function authorMSMLProgram(evidence){
  const {review,definition}=evidence;
  const ledgerId=sourceId('catalog'),capstoneId=sourceId('capstones'),policyId=sourceId('residency'),pageId=sourceId('program');
  const sources=[
    [ledgerId,'catalog','WGU December 2026 catalog: exact MSML 202007 course ledger',['curriculum']],
    [capstoneId,'capstone-descriptions','WGU December 2026 catalog: C210 MSML culminating capstone',['curriculum','residency']],
    [policyId,'residency','WGU active-program graduate residency; original November 25 capture rereviewed',['policy']],
    [pageId,'program-page','WGU MSML: tuition, resources, admission and competency-based format',['pricing','admissions','pace']]
  ].map(([id,role,title,roles])=>{
    const proof=review.captures.find(source=>source.role===role);
    return {id,title,url:proof.url,kind:'university',roles,checked:review.checkedOn,capture:proof.capture,sha256:proof.sha256,sourceContentHash:'sha256:'+proof.sha256,originalRetrievedAt:proof.fetchedAt,
      ...(proof.documentSha256?{documentSha256:proof.documentSha256,pages:proof.pages}:{}),
      ...(role==='residency'?{reviewMethod:'Retained primary graduate policy reread; the actual November 25 retrieval timestamp is unchanged.'}:{}),
      scope:{schoolName:'Western Governors University',level:'master',modality:'online',programs:[{programCode:'MSML',catalog:'202007'}]}};
  });
  const requirements=definition.rows.map(row=>({id:'msml-'+slug(row.title),code:row.code,title:row.title,credits:row.credits,category:row.code==='C210'?'capstone':'core',sourceIds:row.code==='C210'?[ledgerId,capstoneId]:[ledgerId],institutionalOnly:row.code==='C210',standardPathTerm:row.term,publishedCommonCourseNumber:row.ccn,quotes:[{sourceId:ledgerId,text:row.quote}]}));
  const capstone=requirements.at(-1),minimum=19.5;
  return {kind:'pathway-kit-program',version:1,slug:definition.slug,modelId:definition.modelId,routeIds:[...definition.routeIds],title:definition.title,level:'master',catalog:'202007',totalCredits:31,
    review:{status:'reviewed',reviewer:'DegreeSteps exact MSML institutional-catalog and graduate-scope review',reviewedOn:review.checkedOn},sources,
    quotes:[{sourceId:ledgerId,text:footer},{sourceId:policyId,text:'For graduate degree programs, students must earn at least 50% of the required Degree Competency Units directly from the program the student is actively pursuing at WGU.'},{sourceId:policyId,text:'Residency requires students to complete some portion of the Degree Competency Units (CUs) earned directly within the WGU program the student is actively pursuing, in addition to any required capstone course(s) or clinical(s).'}],
    modelFields:{coverage:'complete',completeExecutablePathway:true,paceSourceUrl:PROGRAM_URL,institutionMinCredits:minimum,externalMaxCredits:15.5,externalCreditPolicyBasis:'residency-ceiling-only',residencyMinimumBasis:'conservative-planning-bound',policySourceIds:[ledgerId,capstoneId,policyId],
      policyEvidence:{institutionMinCredits:{value:minimum,creditSystem:'competency-unit',sourceIds:[policyId,ledgerId,capstoneId],derived:true,calculation:'0.5 * totalCredits + capstoneCredits',basis:'Conservative sufficient condition: 50% of the 31 active-program graduate CUs plus the named four-CU capstone. The calculated 19.5 CUs are not a university-printed MSML minimum.'},externalMaxCredits:{value:15.5,creditSystem:'competency-unit',sourceIds:[policyId],note:'Necessary ceiling from the graduate residency fraction only. No outside course or prior graduate award is approved by this number; capstone residency is separate.'}},
      residencyPolicy:{type:'institution-fraction-with-capstone-exclusion',creditScope:'active-program',creditSystem:'competency-unit',fraction:0.5,capstoneRequirementIds:[capstone.id],capstoneCredits:4,sourceIds:[policyId,ledgerId,capstoneId],interpretationStatus:'verified-additional-capstone',calculatedMinimumInstitutionCUs:minimum,primaryPolicySections:['IV.2','IV.3.a','IV.3.b.ii'],conservativeSufficientCondition:{minimumNonCapstoneInstitutionCUs:15.5,basisCredits:31,derivation:'50% of required active-program graduate CUs in addition to required capstone CUs.'},capstoneEvidence:'C210 is the named four-CU MSML capstone in the current catalog ledger and its course description.'},
      curriculumReview:{id:review.id,checkedOn:review.checkedOn,programCode:'MSML',catalogTerm:'202007',sourceIds:[ledgerId,capstoneId],requirementsComplete:true,outsideAwardsProposed:0,researchLeadId:'wgu-cbe-master-management-and-leadership-m-s'},
      policyReview:[{field:'upperMinCredits',status:'resolved',resolution:'covered-by-complete-named-curriculum',sourceIds:[ledgerId],message:'The complete named graduate CU ledger is enforced directly; no undergraduate upper-division rule is imported.'}],
      pricing:{model:'subscription',amount:5050,tuitionPerTerm:4850,resourceFeePerTerm:200,includesResourceFee:true,period:'6 months',currency:'USD',sourceUrl:PROGRAM_URL,sourceIds:[pageId],checkedOn:review.checkedOn,notes:['Recurring tuition and resources per six-month term. Actual term count, personal charges, living costs and aid are separate; no fixed total-degree cost or completion time is promised.']},
      admissionRequirements:[{message:'Submit official transcripts establishing a bachelor\'s degree from a recognized, accredited institution. The program does not require the GRE or GMAT.',sourceIds:[pageId]}],
      pacePolicy:{sourceIds:[pageId],basis:'Fully online competency-based progress with mentor support; advance as mastery is demonstrated. Printed standard-path terms are not a completion guarantee.'},
      rulesNotes:['All 31 planned CUs are taken in the active WGU MSML program. No outside graduate, Sophia, Study.com or ACE course award is proposed.','The December 2026 catalog prints MSML program term 202007 and all ten exact course codes; the program term is not relabeled 202612.','Graduate transfer eligibility varies by program. This review establishes neither MSML program permission for outside credit nor any particular receiving-course award. Its residency ceiling and conservative planning bound must not appear as verified transfer capacity or a university-published minimum.','The printed standard-path terms are neither a formal prerequisite matrix nor guaranteed completion duration.'],
      unresolved:[{owner:'student',status:'personal-task',message:'Submit the graduate application and official bachelor\'s transcripts and meet WGU\'s individual admission requirements.',sourceIds:[pageId]}],mappingCheckedOn:review.checkedOn},
    modelSourceIds:[ledgerId,capstoneId,policyId,pageId],requirements};
}

/** Exact price binding; institutional application-fee evidence keeps its original review date. */
export function authorMSMLRates(evidence,existing,feeReview){
  Estimate.assertRates(existing);
  const program=authorMSMLProgram(evidence),pricing=program.modelFields.pricing;
  assert.equal(pricing.tuitionPerTerm,4850);assert.equal(pricing.resourceFeePerTerm,200);
  assert.equal(feeReview.checkedOn,'2026-11-17');assert.equal(feeReview.pricing.applicationFeeOneTime,65);
  const feeSource=existing.sources.find(source=>source.id==='wgu-november-catalog');
  const reviewedCatalog=feeReview.sources.find(source=>source.id==='wgu-current-catalog');
  assert(feeSource&&reviewedCatalog);assert.equal(feeSource.url,reviewedCatalog.url);assert.equal(feeSource.checkedOn,feeReview.checkedOn);
  assert.equal(reviewedCatalog.printedPages.pricing,27,'Reuse the existing institutional application-fee review, not another program price');
  const page=program.sources.find(source=>source.id===pricing.sourceIds[0]);
  const source={id:page.id,title:page.title,url:page.url,kind:page.kind,checkedOn:page.checked,capture:page.capture,sha256:page.sha256,sourceContentHash:page.sourceContentHash,originalRetrievedAt:page.originalRetrievedAt};
  const entry={id:MSML_RATE_ID,modelIds:[program.modelId],school:'Western Governors University',modality:'online',creditSystem:'competency-unit',degreeUnits:31,catalogs:['202007'],
    tuition:{type:'paid-term',termRate:4850,defaultBeforeTerms:4,defaultAfterTerms:4},feesPerTerm:200,oneTimeFees:65,
    feeBreakdown:[{label:'E-books and resources',amount:200,frequency:'per-term'},{label:'Application fee before any waiver',amount:65,frequency:'one-time'}],
    pace:{min:1,max:31,defaultMin:8,defaultMax:16},termLabel:'6-month term',termMonths:6,sourceIds:[source.id,feeSource.id],
    missing:['Application fee waivers, optional supplies and any additional program or testing charges are not assumed.'],
    notes:['Published MSML tuition and mandatory resources are charged per six-month term. The 8–16 CU default range is a planning assumption, not an enrollment limit or completion promise.','The institutional application fee reuses its November 17 review; no fee-source review date was refreshed.','This profile prices the full 31-CU WGU baseline. It establishes no outside-credit permission, transfer award or university-published 19.5-CU minimum.']};
  const result=structuredClone(existing);
  assert(!result.entries.some(old=>old.id!==entry.id&&old.modelIds.includes(program.modelId)),'Another reviewed estimate already owns this exact MSML program');
  const oldSource=result.sources.find(old=>old.id===source.id);
  if(oldSource)assert.deepEqual(oldSource,source,'A prior MSML price source may not silently change');else result.sources.push(source);
  const index=result.entries.findIndex(old=>old.id===entry.id);
  if(index<0)result.entries.push(entry);else {assert.deepEqual(result.entries[index],entry,'Previously reviewed MSML prices may not silently change');result.entries[index]=entry;}
  result.checkedOn=[existing.checkedOn,evidence.review.checkedOn].sort().at(-1);
  Estimate.assertRates(result);return result;
}

/** Program-specific admission and capstone context, never borrowed MBA assessment claims. */
export function authorMSMLRequirements(evidence,existing){
  validateProgramRequirementPacket(existing);
  const page=normalizeText(evidence.texts.get('program-page')),capstone=normalizeText(evidence.texts.get('capstone-descriptions'));
  assert(page.includes("bachelor's degree from a recognized, accredited institution.")&&page.includes('you do not need to take the gre or gmat to be admitted to this program.'));
  assert(capstone.includes('c210 - management and leadership capstone - this course is the culminating assessment of the msml curriculum'));
  assert(capstone.includes('students synthesize concepts from previously completed coursework'));
  const definitions=[
    {id:'wgu-msml-admissions-20261205',role:'program-page',title:'WGU MSML prior-degree and admission-test requirements',quote:'bachelor’s degree from a recognized, accredited institution.\nNOTE: You do not need to take the GRE or GMAT'},
    {id:'wgu-msml-capstone-20261205',role:'capstone-descriptions',title:'WGU December 2026 catalog: C210 MSML culminating assessment',quote:'This course is the culminating assessment of the MSML curriculum'}
  ];
  const sources=definitions.map(({role,...definition})=>{
    const proof=evidence.review.captures.find(source=>source.role===role),body=evidence.texts.get(role);
    assert(proof&&hash(body)===proof.sha256,'Requirement context must retain its exact independently reviewed capture');
    assert(normalizeText(body).includes(normalizeText(definition.quote)));
    return {...definition,url:proof.url,kind:'university',checkedOn:evidence.review.checkedOn,capture:proof.capture,sha256:proof.sha256,originalRetrievedAt:proof.fetchedAt,...(proof.documentSha256?{documentSha256:proof.documentSha256,pages:proof.pages}:{})};
  });
  const review={id:MSML_REQUIREMENT_REVIEW_ID,modelIds:[MSML_PROGRAM.modelId],catalogYear:MSML_PROGRAM.catalog,modality:'online',programBindings:[{modelId:MSML_PROGRAM.modelId,degreeUrl:PROGRAM_URL}],facts:[
    {id:'wgu-msml-prior-degree-20261205',kind:'admission',scope:'program',type:'prior-degree',label:'Bachelor’s degree required',detail:'Submit transcripts verifying a bachelor’s degree from a recognized, accredited institution. WGU evaluates individual admission.',sourceIds:[sources[0].id],prominent:true},
    {id:'wgu-msml-no-gre-gmat-20261205',kind:'admission',scope:'program',type:'no-gre-gmat',label:'GRE/GMAT not required for admission',detail:'This MSML program does not require the GRE or GMAT for admission. This entry-test policy does not describe the assessments in its university courses.',sourceIds:[sources[0].id],prominent:true},
    {id:'wgu-msml-capstone-synthesis-20261205',kind:'assessment',scope:'course',type:'capstone-synthesis',label:'Management and leadership capstone',detail:'C210 is the MSML program’s culminating assessment. Students synthesize concepts from previously completed coursework and demonstrate management and leadership understanding. The catalog description does not set a separate completed-credit threshold or establish how the assessment is monitored.',courseCodes:['C210'],sourceIds:[sources[1].id],prominent:false}
  ]};
  const result=structuredClone(existing);
  assert(!result.reviews.some(old=>old.id!==review.id&&old.modelIds.includes(MSML_PROGRAM.modelId)),'Another requirement review already owns this exact MSML program');
  for(const source of sources){const old=result.sources.find(old=>old.id===source.id);if(old)assert.deepEqual(old,source,'Previously reviewed MSML requirement evidence may not silently change');else result.sources.push(source);}
  const old=result.reviews.find(old=>old.id===review.id);if(old)assert.deepEqual(old,review,'Previously reviewed MSML requirements may not silently change');else result.reviews.push(review);
  validateProgramRequirementPacket(result);return result;
}

/** Add the curriculum to existing discovery identities without duplicating public routes. */
export async function buildMSML({check=false}={}){
  const evidence=await loadMSMLEvidence(),program=authorMSMLProgram(evidence),base='content/pathway-kits/wgu/';
  const ratesPath='content/estimates/plan-estimate-rates.json',rates=authorMSMLRates(evidence,await read(ratesPath),await read('content/curricula/snapshots/wgu/bsmgt-202611-reviewed-university-policy.json'));
  const requirementsPath='content/discovery/wgu-program-requirements.json',requirements=authorMSMLRequirements(evidence,await read(requirementsPath));
  const school=await read(base+'school.json'),document=school.publish.documents.find(item=>item.path==='content/curricula/wgu-pathway-kit.json');
  assert(document,'Use the existing WGU kit publication document');
  if(!school.programOrder.includes(program.slug))school.programOrder.push(program.slug);
  if(!document.programs.includes(program.slug))document.programs.push(program.slug);
  assert(!school.routes.some(route=>program.routeIds.includes(route.id)),'The existing discovery IDs must not gain duplicate route declarations');
  assert(school.publish.documents.every(item=>!(item.routes||[]).some(route=>program.routeIds.includes(route.id))));
  for(const [path,value]of [[base+'programs/'+program.slug+'.json',program],[base+'school.json',school]]){
    const text=stringifyKit(value)+'\n';
    if(check)assert.equal(await readFile(resolve(root,path),'utf8'),text,'Regenerate '+path+' from exact MSML evidence');else await writeFile(resolve(root,path),text);
  }
  const rateBytes=JSON.stringify(rates,null,2)+'\n';
  if(check)assert((await readFile(resolve(root,ratesPath),'utf8'))===rateBytes,'Install the exact MSML reviewed price binding');else await writeFile(resolve(root,ratesPath),rateBytes);
  const requirementBytes=JSON.stringify(requirements,null,2)+'\n';
  if(check)assert((await readFile(resolve(root,requirementsPath),'utf8'))===requirementBytes,'Install the exact MSML requirement context');else await writeFile(resolve(root,requirementsPath),requirementBytes);
  return {modelId:program.modelId,routeIds:program.routeIds,catalog:program.catalog,totalCredits:31,requirements:10,universityCredits:31,outsideAwardsCreated:0,rateEntryId:MSML_RATE_ID,requirementReviewId:MSML_REQUIREMENT_REVIEW_ID,priceSourcesRefreshed:0,check};
}
if(isMain(import.meta))console.log(JSON.stringify(await buildMSML({check:process.argv.includes('--check')})));
