/** Source-bound requirements-only scenarios; never modifies academic models or awards. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import Starter from '../dist/plan-starter.js';

const ROOT=resolve(import.meta.dirname,'..');
const reviewPath='content/curricula/snapshots/liberty/associate-starter-scenarios-reviewed-2026-12-05.json';
const scopePath='content/curricula/snapshots/liberty/associate-shared-award-scope-reviewed-2026-12-05.json';
const slugs=['accounting-aa-online','apologetics-aa-online','religion-aa-online'];
const captureFiles={'accounting-aa-online':'2af0720cb69bfbe4','apologetics-aa-online':'43f1d44125cac1ac','religion-aa-online':'dd895b04dc1640ee'};
const degreePaths={'accounting-aa-online':'business/accounting-major-aa/accounting-aa-online/','apologetics-aa-online':'rawlings-divinity/apologetics-major-aa/apologetics-aa/','religion-aa-online':'rawlings-divinity/religion-major-aa/religion-online/'};
const policyUrl='https://catalog.liberty.edu/pdf/LibertyUniversity2026-2027UndergraduateCatalog.pdf#pages=29-56&columns=2';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ledger=program=>({modelId:program.modelId,totalCredits:program.totalCredits,requirements:program.requirements.map(row=>Object.fromEntries(['id','code','title','publishedRequirementTitle','credits','category','group','upper','institutionalOnly','sourceIds'].filter(key=>row[key]!==undefined).map(key=>[key,row[key]])))});
const sourceFact=(value,sourceUrl)=>({value,status:'published',sourceUrl});
const unknown=()=>({value:null,status:'unknown'});
const flat=text=>text.replace(/\s+/g,' ').trim();

export async function readLibertyAAStarterInputs(base=ROOT){
 const read=async file=>JSON.parse(await readFile(resolve(base,file),'utf8'));
 const [review,scope,programs,policyMeta,policyBody]=await Promise.all([
  read(reviewPath),read(scopePath),Promise.all(slugs.map(slug=>read('content/pathway-kits/liberty/programs/'+slug+'.json'))),
  read('content/source-captures/bda2fa4ed237b6d8.json'),readFile(resolve(base,'content/source-captures/bda2fa4ed237b6d8.txt'),'utf8')
 ]);
 // Review text never chooses a filesystem path. Only these already retained
 // program captures are read, and their declared bindings are checked below.
 const captures=Object.fromEntries(await Promise.all(slugs.map(async slug=>[slug,{body:await readFile(resolve(base,'content/source-captures/'+captureFiles[slug]+'.txt'),'utf8'),meta:await read('content/source-captures/'+captureFiles[slug]+'.json')}])));
 return{review,scope,programs,captures,policyMeta,policyBody};
}

export function createLibertyAAStarterScenarios({review,scope,programs,captures,policyMeta,policyBody}){
 assert(review?.id==='liberty-aa-starter-scenarios-2026-12-05'&&review.version===1&&review.reviewStatus==='approved'&&review.reviewedOn==='2026-12-05'&&review.catalogYear==='2026-2027','Use the exact reviewed starter scenarios.');
 assert.deepEqual(review.programs.map(item=>item.slug).sort(),slugs);
 assert.deepEqual(programs.map(item=>item.slug).sort(),slugs);
 assert.deepEqual(review.defaultScenario,{id:'univ104-required',totalCredits:63,univ104Credits:3,status:'proposed-student-starter'});
 assert(review.alternateScenario.id==='univ104-waived'&&review.alternateScenario.totalCredits===60&&review.alternateScenario.univ104Credits===0&&review.alternateScenario.requires.includes('Liberty has confirmed'));
 assert(review.waiverReview.currentAutomaticEligibilityConfirmed===false,'Do not infer an automatic current waiver from an old sample syllabus.');
 const policySource=review.residencySource;
 assert(policySource?.url===policyUrl&&policySource.capture==='content/source-captures/bda2fa4ed237b6d8.txt'&&policySource.sha256===hash(policyBody)&&policyMeta.sha256===policySource.sha256&&policyMeta.url===policySource.url&&policyMeta.status===200&&policyMeta.fetchedAt===policySource.fetchedAt,'Residency arithmetic needs the exact retained current full-catalog evidence.');
 assert(flat(policyBody).includes(policySource.quote)&&policySource.quote.includes('25% of the credit hours required for the associate’s degree')&&policySource.quote.includes('25% of the credit hours in the major component'),'A bachelor or military-only transfer statement cannot establish this associate rule.');
 return programs.map(program=>{
  const reviewed=review.programs.find(item=>item.slug===program.slug),source=scope.programs.find(item=>item.slug===program.slug)?.degreeSource,capture=captures[program.slug];
  assert(program.modelId==='curriculum-liberty-'+program.slug&&program.catalog==='2026–2027'&&program.level==='associate'&&JSON.stringify(program.modalities)==='["online"]'&&program.totalCredits===60,'Original academic identities and sixty-credit scenarios must stay unchanged.');
  assert(hash(JSON.stringify(ledger(program)))===reviewed.baselineLedgerSha256,'The preserved historical ledger changed; review the new scenario separately.');
  assert(source&&source.url==='https://catalog.liberty.edu/undergraduate/colleges-schools/'+degreePaths[program.slug]&&reviewed.sourceCapture==='content/source-captures/'+captureFiles[program.slug]+'.txt'&&reviewed.sourceCapture===source.capture&&reviewed.sourceSha256===source.sha256&&reviewed.sourceFetchedAt===source.fetchedAt,'Scenario evidence must match this exact degree source.');
  assert(hash(capture.body)===source.sha256&&capture.meta.sha256===source.sha256&&capture.meta.url===source.url&&capture.meta.status===200&&capture.meta.fetchedAt===source.fetchedAt,'Retain actual extracted capture bytes, dates, URL and HTTP status.');
  assert(capture.body.includes(program.title.replace(/[—–]/g,'-'))&&capture.body.includes('Catalog 2026-2027')&&reviewed.quotes.every(quote=>capture.body.includes(quote)),'The full scenario must remain bound to the published degree, quantities and sequence.');
  assert(/First Semester Hours\n(?:[^\n]*\n){0,8}UNIV 104 Instructional Technology for Successful Online Learning (?:0-3|3)\n/.test(capture.body),'The first-semester note needs the program’s actual suggested sequence.');
  assert(program.requirements.reduce((sum,row)=>sum+row.credits,0)===60&&!program.requirements.some(row=>row.id==='univ-104'),'Never alter or silently waive an existing requirement.');
  const requirements=program.requirements.map(row=>{
   const category=row.publishedRequirementTitle;
   const details=[];
   if(category)details.push('Choose an eligible course for this published requirement. No course has been selected.');
   if(category==='Math Elective MATH 114 or higher')details.push('Use a course from the approved online list at MATH 114 or higher.');
   if(category==='ACCT Elective')details.push('Choose any ACCT course not already required in the major; this slot is not automatically upper-level.');
   if(program.slug==='accounting-aa-online'&&row.id==='math-121')details.push('This scenario counts a separate math course and BUSI 230 in the major once each. Do not use BUSI 230 twice.');
   if(program.slug==='accounting-aa-online'&&row.id==='busi-201')details.push('BUSI 201 also fills the Information Literacy Elective. Its three credits are counted once across both requirements.');
   if(row.id==='busi-301')details.push('University prerequisites apply, including the unresolved BUSI 105 online prerequisite/offering question. This outline does not establish an online substitution or course sequence.');
   return{id:row.id,...(!category&&row.code?{code:row.code}:{}),title:category||row.title,credits:row.credits,section:row.category==='general'?'General education':row.group==='major-foundations'?'Major foundations':'Major requirements',upperLevel:!category&&row.upper===true,requiredAtUniversity:row.institutionalOnly===true,sourceUrl:source.url,...(details.length?{details:details.join(' ')}:{})};
  });
  const sharedDetails='Requirements-only starting plan for the 2026–2027 online catalog. No course choices or transfer awards have been selected. Major residency, prerequisites, minimum grades and duplicate-credit rules still apply. Religious-course waivers and Christian Leaders Institute eligibility are not assumed.';
  const accounting=program.slug==='accounting-aa-online'?' BUSI 201 fills information literacy and is counted once. A separate math slot and zero additional free electives keep this scenario at its stated total. BUSI 301’s online prerequisite question remains open.':'';
  const build=(waived)=>{
   const totalCredits=waived?60:63,institutionMinimum=totalCredits*.25,externalMaximum=totalCredits-institutionMinimum;
   const rows=JSON.parse(JSON.stringify(requirements));
   if(!waived)rows.splice(3,0,{id:'univ-104',code:'UNIV 104',title:'Instructional Technology for Successful Online Learning',credits:3,section:'General education',upperLevel:false,requiredAtUniversity:false,sourceUrl:source.url,details:'The degree lists UNIV 104 at 0–3 credits and places it in the suggested first semester. Keep all 3 credits unless Liberty confirms your waiver for this degree and catalog. Projected transfer credits do not automatically establish the waiver; no outside-course match has been selected.'});
   const details=(waived?'60-credit scenario: use only after Liberty has confirmed your UNIV 104 waiver for this degree and catalog. No waiver is inferred from projected transfer credits. ':'63-credit scenario includes UNIV 104 at 3 credits. The university publishes a 60-credit graduation minimum and a variable course sequence; this is the no-waiver planning allocation. ')+sharedDetails+accounting+' The '+externalMaximum+'-credit outside ceiling and '+institutionMinimum+'-credit institutional floor are derived from the published 25% associate-degree residency rule for this scenario; the degree page also requires at least 15 credits through Liberty. These are not guaranteed transfer awards; actual course sizes and the separate 25% major rule may require more credits at Liberty. No fractional-credit rounding is assumed.';
   const snapshot=Starter.normalize({kind:'degree-plan-starter',version:1,schoolId:'liberty',schoolName:'Liberty University',programId:program.modelId,programName:program.title,catalogYear:'2026–2027',modality:'online',level:'associate',creditSystem:'semester',totalCredits,sourceUrl:source.url,details,requirements:rows,choices:[],policies:{externalMaxCredits:sourceFact(externalMaximum,policySource.url),institutionMinCredits:sourceFact(institutionMinimum,policySource.url),majorResidencyBasisCredits:sourceFact(program.modelFields.majorResidencyBasisCredits,source.url),majorInstitutionFraction:sourceFact(.25,policySource.url),alternativeMaxCredits:unknown(),upperMinCredits:unknown()}});
   assert.equal(snapshot.requirements.reduce((sum,row)=>sum+row.credits,0),totalCredits,'No unknown balance is disguised as electives.');
   return snapshot;
  };
  return{id:'seed-liberty-'+program.slug,snapshot:build(false),variants:[{id:'univ104-waived',label:'Liberty confirmed my UNIV104 waiver',snapshot:build(true)}]};
 });
}

export async function buildLibertyAAStarterScenarios({base=ROOT}={}){return createLibertyAAStarterScenarios(await readLibertyAAStarterInputs(base));}
