import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {normalizeText,loadKit} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {compileKit,compileProgram} from './pathway-factory/compile.mjs';
const base=resolve(import.meta.dirname,'..');
const read=async path=>JSON.parse(await readFile(resolve(base,path),'utf8'));
const path='content/pathway-kits/tiffin/research/tiffin-campus-asu-eighteen-2026-11-29.json';

test('Eighteen original ASU credits preserve separate institutional origin, units and levels',async()=>{
 const packet=await read(path);
 assert.equal(packet.sourceCourseCount,6);assert.equal(packet.totalOriginalASUSemesterCredits,18);
 assert.deepEqual(packet.courses.map(row=>row.code),['CIS105','CIS308','CIS310','ENG101','ENG102','MAT117']);
 assert.equal(packet.courses.reduce((total,row)=>total+row.sourceCredits,0),18);
 assert(packet.courses.every(row=>row.sourceCredits===3&&row.sourceCreditSystem==='semester'&&row.creditOrigin==='institutional'&&row.issuingInstitution==='Arizona State University'));
 assert.equal(packet.sourceUpperCredits,6);assert.equal(packet.sourceLowerCredits,12);
 assert.deepEqual(packet.courses.filter(row=>row.sourceUpper).map(row=>row.code),['CIS308','CIS310']);
 const sourceMap=new Map(packet.sources.map(source=>[source.id,source]));
 for(const course of packet.courses){
  assert.equal(course.sourceInstitution.type,'four-year');assert.equal(course.sourceInstitution.accreditation,'accredited');assert.equal(course.sourceInstitution.reviewStatus,'reviewed');
  assert(course.sourceInstitution.sourceIds.every(id=>sourceMap.get(id)?.kind==='university'&&sourceMap.get(id)?.type==='university'&&sourceMap.get(id)?.url.startsWith('https://')));
 }
 const priorBytes=await readFile(resolve(base,'content/research/gcu-institutional-maps-2026-11-19.json')),prior=JSON.parse(priorBytes.toString('utf8'));
 for(const course of packet.courses.filter(row=>row.identityReuse)){
  const identity=prior.providerIdentities.find(row=>row.courseCode===course.code);
  assert.equal(course.identityReuse.sha256,createHash('sha256').update(priorBytes).digest('hex'));
  for(const field of ['title','sourceCredits','sourceCreditSystem','sourceUpper'])assert.equal(course[field],identity[field]);
  assert.equal(course.identityCheckedOn,'2026-11-19','Reusing an identity does not advance its review date');
 }
 const texts=new Map();
 for(const source of packet.sources)if(source.capture){const text=await readFile(resolve(base,source.capture),'utf8');assert.equal(createHash('sha256').update(text).digest('hex'),source.sha256);texts.set(source.id,normalizeText(text));}
 const visit=value=>{if(!value||typeof value!=='object')return;if(Array.isArray(value))return value.forEach(visit);if(value.sourceId&&typeof value.text==='string')assert(texts.get(value.sourceId)?.includes(normalizeText(value.text)),value.text);Object.values(value).forEach(visit);};
 visit(packet);
});

test('ASU source evidence creates no Tiffin receiving quantity, level, placement or published option',async()=>{
 const packet=await read(path);
 assert.equal(packet.receivingAwardsApplied,0);assert.equal(packet.tiffinProvenReceivingCredits,null);assert.equal(packet.publicationAllowed,false);
 for(const course of packet.courses){
  for(const field of ['tiffinReceivingCode','tiffinReceivingCredits','tiffinReceivingCreditSystem','tiffinReceivingUpper','tiffinDegreePlacement'])assert.equal(course[field],null,course.code+' '+field);
  assert.equal(course.receivingAwardStatus,'unverified');assert.equal(course.applicableToTiffinDegreeVerified,false);
  assert(!('universityMapRecord'in course));assert(!('mappingEvidence'in course));assert(!('degreePlacementEvidence'in course));
 }
 const kit=await loadKit(resolve(base,'content/pathway-kits/tiffin')),program=kit.programs.find(row=>row.slug==='business-management-bba-campus-2026');
 assert(kit.equivalencies.equivalencies.every(row=>row.provider!=='ASU Universal Learner'));
 const model=compileProgram(kit,program);assert(model.requirements.every(row=>row.options.every(option=>option.provider!=='ASU Universal Learner')));
 assert.equal(compileKit(kit).doc.models.length,0);assert.equal(program.review.status,'draft');
 assert.deepEqual((await verifyKit(kit,{base,asOf:'2026-11-29'})).errors,[]);
});

test('The conditional four-year illustration includes ASU within ninety outside credits and retains Tiffin policy proof',async()=>{
 const packet=await read(path),scenario=packet.conditionalFourYearIllustration;
 assert.equal(scenario.proposedOutsideASUInstitutionalCredits+scenario.tiffinInstitutionalCredits,48);
 assert.equal(scenario.proposedOutsideASUInstitutionalCredits+scenario.otherProposedOutsideCredits,90);
 assert.equal(scenario.totalProposedOutsideCredits+scenario.tiffinInstitutionalCredits,120);
 assert.equal(scenario.degreeApplicabilityVerified,false);assert.equal(scenario.oneYearCampusCompletionVerified,false);
 assert.equal(packet.budgetIllustration.totalForSixPostedCourses,2550);assert.equal(packet.budgetIllustration.feesPaid,0);
 const kit=await loadKit(resolve(base,'content/pathway-kits/tiffin')),program=kit.programs.find(row=>row.slug==='business-management-bba-campus-2026');
 const proof=program.modelFields.policyEvidence.fourYearInstitutionMinCredits;
 assert.equal(proof.value,48);assert.equal(proof.creditSystem,'semester');assert.equal(program.modelFields.fourYearInstitutionMinimumIncludesTiffin,true);
 const source=program.sources.find(row=>row.id===proof.sourceIds[0]);assert.equal(source.kind,'university');
 const catalog=normalizeText(await readFile(resolve(base,source.capture),'utf8'));
 assert(proof.quotes.every(quote=>catalog.includes(normalizeText(quote.text))));
});
