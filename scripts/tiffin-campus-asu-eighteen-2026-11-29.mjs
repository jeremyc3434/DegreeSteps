/** Retain eighteen ASU institutional source credits without creating any Tiffin receiving award. */
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const base=resolve(import.meta.dirname,'..'),schoolDir=resolve(base,'content/pathway-kits/tiffin');
const digest=value=>createHash('sha256').update(value).digest('hex');
const normalize=value=>value.normalize('NFKC').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const originalPath='content/research/gcu-institutional-maps-2026-11-19.json';
const originalBytes=await readFile(resolve(base,originalPath));
const original=JSON.parse(originalBytes.toString('utf8'));
const captureIndex=new Map();
async function indexCaptures(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=resolve(dir,entry.name);
  if(entry.isDirectory()){if(entry.name!=='retrievals')await indexCaptures(path);continue;}
  if(!entry.name.endsWith('.json'))continue;
  let meta;try{meta=JSON.parse(await readFile(path,'utf8'));}catch{continue;}
  if(typeof meta.url==='string'&&meta.status===200&&meta.sha256&&entry.name.replace(/\.json$/,'.txt')!==entry.name){
   const textPath=path.replace(/\.json$/,'.txt');
   try{const text=await readFile(textPath,'utf8');if(digest(text)===meta.sha256)captureIndex.set(meta.url,{capture:textPath.slice(base.length+1),text,meta});}catch{}
  }
 }
}
await indexCaptures(resolve(base,'content/source-captures'));
const definitions=[
 ['tiffin-asu-eng101-2026-11-29','https://courses.ea.asu.edu/english-composition-eng-101/','ASU Universal Learner ENG101 course identity'],
 ['tiffin-asu-eng102-2026-11-29','https://courses.ea.asu.edu/english-composition-eng-102/','ASU Universal Learner ENG102 course identity'],
 ['tiffin-asu-mat117-2026-11-29','https://courses.ea.asu.edu/college-algebra-mat-117/','ASU Universal Learner MAT117 course identity'],
 ['tiffin-asu-transcript-policy-2026-11-29','https://ulc.asu.edu/how-it-works/how-to-get-college-credit/','ASU Universal Learner credit conversion and identical official transcript appearance'],
 ['tiffin-asu-transfer-out-policy-2026-11-29','https://ulc.asu.edu/asu-universal-pathways/transfer-credits/','ASU receiving-institution authority over transferred ULC credit'],
 ['tiffin-asu-course-classification-2026-11-29','https://catalog.asu.edu/course_classification','ASU original course levels'],
 ['tiffin-asu-semester-unit-2026-11-29','https://registrar.asu.edu/grades','ASU University Registrar semester credit unit'],
 ['tiffin-asu-institutional-accreditation-2026-11-29','https://provost.asu.edu/upra','ASU institutional Higher Learning Commission accreditation'],
 ['tiffin-asu-baccalaureate-status-2026-11-29','https://catalog.asu.edu/undergraduatereq','ASU baccalaureate degree and institutional status']
];
const sources=[],textById=new Map();
for(const[id,url,title]of definitions){
 const capture=captureIndex.get(url);assert(capture,'Retain an actual successful raw capture for '+url);
 sources.push({id,url,title,kind:'university',type:'university',checked:'2026-11-29',capture:capture.capture,sha256:capture.meta.sha256});
 textById.set(id,capture.text);
}
const policyId='tiffin-asu-transcript-policy-2026-11-29',classificationId='tiffin-asu-course-classification-2026-11-29',unitsId='tiffin-asu-semester-unit-2026-11-29';
function quote(sourceId,text){assert(normalize(textById.get(sourceId)||'').includes(normalize(text)),'Missing quote: '+text);return {sourceId,text};}
const classificationQuotes=[quote(classificationId,'Lower-division courses, numbered from 100 to 299'),quote(classificationId,'Upper-division courses, numbered from 300 to 499')];
const semesterQuote=quote(unitsId,'The semester hour is the unit on which credit is computed.');
const transcriptQuote=quote(policyId,'These courses appear identically to a course you would take online or on campus as an enrolled ASU student. Once you complete a course and purchase the credits, the course will appear on your official ASU transcript.');
const sourceInstitution={name:'Arizona State University',type:'four-year',accreditation:'accredited',reviewStatus:'reviewed',reviewedOn:'2026-11-29',sourceIds:['tiffin-asu-institutional-accreditation-2026-11-29','tiffin-asu-baccalaureate-status-2026-11-29']};
const institutionQuotes=[quote(sourceInstitution.sourceIds[0],'All Arizona State University academic programs are fully accredited by the Higher Learning Commission.'),quote(sourceInstitution.sourceIds[1],'Students must have completed a minimum of 120 credit hours to graduate with a baccalaureate degree')];
const providerOnlyCodes=['CIS105','CIS308','CIS310'];
const selected=providerOnlyCodes.map(code=>{
 const identity=original.providerIdentities.find(row=>row.courseCode===code);assert(identity?.activeOffering&&identity.issuingInstitution==='Arizona State University');assert.equal(identity.sourceCredits,3);assert.equal(identity.sourceCreditSystem,'semester');
 const source=original.sources.find(row=>row.id==='asu-ulc-'+code.toLowerCase()+'-current');assert(source?.url&&source.checkedOn==='2026-11-19');
 sources.push({...source,title:'Existing independently reviewed ASU Universal Learner '+code+' original identity',identityOnlyReuse:true});
 return {provider:'ASU Universal Learner',issuingInstitution:identity.issuingInstitution,code:identity.courseCode,title:identity.title,sourceCredits:identity.sourceCredits,sourceCreditSystem:identity.sourceCreditSystem,creditOrigin:'institutional',sourceUpper:identity.sourceUpper,sourceDivision:identity.sourceDivision,identityCheckedOn:identity.checkedOn,classificationCheckedOn:'2026-11-29',identitySourceIds:[source.id,classificationId,unitsId,policyId],formats:identity.formats,price:structuredClone(identity.price),identityReuse:{path:originalPath,sha256:digest(originalBytes),scope:'Only original ASU provider identity, source quantity, division, formats and published source price are reused. No receiving-school maps, placements or awards are copied.'},tiffinReceivingCode:null,tiffinReceivingCredits:null,tiffinReceivingCreditSystem:null,tiffinReceivingUpper:null,tiffinDegreePlacement:null,receivingAwardStatus:'unverified',applicableToTiffinDegreeVerified:false};
});
for(const[code,title,sourceId]of [['ENG101','First-Year Composition','tiffin-asu-eng101-2026-11-29'],['ENG102','First-Year Composition','tiffin-asu-eng102-2026-11-29'],['MAT117','College Algebra','tiffin-asu-mat117-2026-11-29']]){
 const printed=code.replace(/(\d)/,' $1');
 selected.push({provider:'ASU Universal Learner',issuingInstitution:'Arizona State University',code,title,sourceCredits:3,sourceCreditSystem:'semester',creditOrigin:'institutional',sourceUpper:false,sourceDivision:'lower',identityCheckedOn:'2026-11-29',classificationCheckedOn:'2026-11-29',identitySourceIds:[sourceId,classificationId,unitsId,policyId],quotes:[quote(sourceId,printed+' - '+title),quote(sourceId,'3 credits'),semesterQuote,classificationQuotes[0],transcriptQuote],formats:code==='MAT117'?['on-demand','12-week-session','16-week-session']:['on-demand','8-week-session','12-week-session'],price:{currency:'USD',enrollmentFee:25,creditConversionFee:400,totalCourseCostWithTranscriptCredit:425,sourceIds:[sourceId,policyId]},requirementsReview:code==='MAT117'?{proctoredExams:true,photoIdRequired:true,sideAngleCameraRequired:true,quotes:[quote(sourceId,'This course contains proctored exams which requires a photo ID for verification.'),quote(sourceId,'This course requires an additional side-angle camera for proctoring.')]}:code==='ENG102'?{recommendedPriorCourse:'ENG101',quotes:[quote(sourceId,'ENG 101 First-year Composition is strongly suggested as a prerequisite for success in this course.')]}:{},tiffinReceivingCode:null,tiffinReceivingCredits:null,tiffinReceivingCreditSystem:null,tiffinReceivingUpper:null,tiffinDegreePlacement:null,receivingAwardStatus:'unverified',applicableToTiffinDegreeVerified:false});
}
assert.equal(selected.length,6);assert.equal(selected.reduce((sum,row)=>sum+row.sourceCredits,0),18);
for(const course of selected){course.sourceInstitution=structuredClone(sourceInstitution);for(const id of course.price.sourceIds||[])if(!sources.some(source=>source.id===id)){const source=original.sources.find(row=>row.id===id);assert(source&&new URL(source.url).hostname.endsWith('asu.edu'),'Reuse ASU identity/price sources only');sources.push({...source,identityOnlyReuse:true});}}
const programPath='content/pathway-kits/tiffin/programs/business-management-bba-campus-2026.json';
const program=JSON.parse(await readFile(resolve(base,programPath),'utf8'));
const receipt={kind:'campus-university-source-credit-research',version:1,checkedOn:'2026-11-29',schoolId:'tiffin',modelId:program.modelId,programPath,publicationAllowed:false,receivingAwardsApplied:0,tiffinProvenReceivingCredits:null,tiffinProvenApplicableASUCredits:null,sourceCourseCount:6,totalOriginalASUSemesterCredits:18,sourceUpperCredits:6,sourceLowerCredits:12,creditOrigin:'institutional',issuingInstitution:'Arizona State University',sourceInstitution,creditExistsOnlyAfter:'Successful completion with C or better and optional paid ASU transcript conversion within one year.',sources,originEvidence:{sourceIds:[policyId,unitsId,classificationId,...sourceInstitution.sourceIds],quotes:[transcriptQuote,semesterQuote,quote(policyId,'Complete your course with a final grade of C or better.'),quote(policyId,'pay the $400 fee to add the course grade to your transcript.'),quote(policyId,'You have one year from your completion date to add a course to your ASU transcript.'),...classificationQuotes,...institutionQuotes]},courses:selected,conditionalFourYearIllustration:{status:'arithmetic-supported-receiving-awards-unverified',degreeCredits:120,tiffinInstitutionalCredits:30,proposedOutsideASUInstitutionalCredits:18,otherProposedOutsideCredits:72,totalProposedOutsideCredits:90,totalFourYearInstitutionCredits:48,calculation:'18 ASU + 30 Tiffin = 48 four-year credits; 18 ASU + 72 other outside + 30 Tiffin = 120 degree credits.',tiffinFourYearRuleSourceId:'tiffin-campus-bulletin-2026-2027',tiffinFourYearRuleCapture:program.sources.find(row=>row.id==='tiffin-campus-bulletin-2026-2027').capture,degreeApplicabilityVerified:false,oneYearCampusCompletionVerified:false,includesASUWithinOutsideMaximum:true,basis:'ASU transcript origin supports investigating this four-year-institution mechanism. Tiffin must award and apply the exact ASU courses to this current degree; the arithmetic creates no receiving credit, category allocation or waiver.'},budgetIllustration:{currency:'USD',courseCount:6,costPerCourseWithTranscriptCredit:425,totalForSixPostedCourses:2550,personalPurchaseAuthorized:false,feesPaid:0,basis:'Six posted ASU courses at $25 enrollment plus $400 transcript conversion each. This is a source-course price illustration, not a Tiffin degree estimate.'},receivingEvidenceSearch:{status:'no-exact-current-Tiffin-ASU-map-located',sourceIds:['tiffin-asu-transfer-out-policy-2026-11-29'],quotes:[quote('tiffin-asu-transfer-out-policy-2026-11-29','It is strongly encouraged that you consult with your institution of choice to determine how these credits will be applied to their degree requirements prior to transferring your credit.')],reviewedUrls:['https://www.tiffin.edu/admissions/transfer-students/transfer-credit-guides/','https://www.tiffin.edu/admissions/transfer-students/','https://ulc.asu.edu/asu-universal-pathways/transfer-credits/'],scope:'The current Tiffin guide hub lists named Ohio community colleges and no ASU guide. Targeted ASU/Tiffin searches found no public receiving-school match. This records a research gap, not a claim that Tiffin rejects ASU credit.',prohibitedInferences:['Same or similar course title','ASU incoming equivalencies read in reverse','A third university’s receiving award','Arizona community-college/ASU equivalencies chained into Tiffin','ASU upper division inferred to be Tiffin upper division','Generic institutional-transfer eligibility treated as an exact receiving award']},remainingBlockers:[{code:'tiffin-asu-current-receiving-awards',blocking:true,message:'No exact current Tiffin receiving code, quantity, division or degree placement is established for any of these six ASU courses.'},{code:'tiffin-program-rules-and-sequence',blocking:true,message:'The full current 120-credit degree, thirty-credit institutional floor, forty-eight-credit four-year minimum, elective level rules, DEC transfer treatment and campus sequence all still apply.'},{code:'outside-library-coverage',blocking:true,message:'This research packet adds zero proven Tiffin outside credits and does not change the 50-percent supported outside-credit publication gate.'}]};
await mkdir(resolve(schoolDir,'research'),{recursive:true});
await writeFile(resolve(schoolDir,'research/tiffin-campus-asu-eighteen-2026-11-29.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({modelId:program.modelId,sourceCourses:6,originalASUSemesterCredits:18,sourceUpperCredits:6,receivingAwardsApplied:0,tiffinReceivingCredits:null,publicationAllowed:false},null,2));
