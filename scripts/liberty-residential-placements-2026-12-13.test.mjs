import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import Planner from '../dist/planner.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
import {compileProgram} from './pathway-factory/compile.mjs';
import {loadKit} from './pathway-factory/lib.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const verified=async(path,digest)=>{
 const body=await read(path);
 assert.equal(createHash('sha256').update(body).digest('hex'),digest,path);
 return body;
};
const review=JSON.parse(await read('content/research-batches/liberty-residential-psychology-placements-2026-12-13.json'));
const previous=JSON.parse(await verified(review.previousBaseline.path,review.previousBaseline.sha256));
const kit=await loadKit(new URL('../content/pathway-kits/liberty',import.meta.url).pathname);
const program=kit.programs.find(p=>p.slug==='psychology-bs-residential');
const model=compileProgram(kit,program);
// The registry supplies the institutional choice when the kit leaves it implicit.
for(const req of model.requirements)if(!req.options.some(option=>option.provider==='University')){
 req.options.push({id:'university-'+req.id,provider:'University',title:req.title,...(req.code?{code:req.code}:{}),credits:req.credits,upper:Boolean(req.upper),creditSystem:'semester',creditOrigin:'institutional',sourceIds:[...req.sourceIds],evidence:'published'});
}
const sources=new Map(model.sources.map(s=>[s.id,s]));
const selected=program.modelFields.reviewedBaselineChoices.optionSelections;
const run=(choices=selected)=>Planner.generate(model,{providers:['Study.com','Sophia'],priority:'transfer',allowConditional:false,optionSelections:choices,completed:[]});
const plan=run();
const expected=[
 ['inft-110','SDCM-0162','INFT 110'],
 ['free-electives-7','SDCM-0042','GOVT 220'],
 ['free-electives-8','SDCM-0067','CJUS 200'],
 ['free-electives-9','SOPH-0027','PHIL 201'],
 ['free-electives-10','SOPH-0065','PHIL 210']
];

test('five exact residential awards use separate original quantities and catalog evidence',async()=>{
 assert.equal(review.modelId,model.id);
 assert.equal(review.format,'Residential');
 assert.equal(review.catalogYear,'2026-2027');
 assert.equal(review.onlineReceivingAwardsInherited,false);
 assert.equal(review.personalAwardsCreated,0);
 assert.deepEqual(review.outsideAwards.map(r=>[r.requirementId,r.code,r.receivingCode]),expected);
 const catalog=await verified(review.degreeEvidence.path,review.degreeEvidence.sha256);
 for(const quote of review.degreeEvidence.quotes)assert(catalog.includes(quote));
 const technology=JSON.parse(await verified(review.technologyChoice.path,review.technologyChoice.sha256));
 assert.equal(technology.degree.technologyChoice.code,'INFT 110');
 assert.equal(technology.degree.technologyChoice.credits,3);
 assert.equal(review.technologyChoice.assumedAssessmentWaiver,false);
 for(const a of review.outsideAwards){
  const req=model.requirements.find(r=>r.id===a.requirementId);
  if(a.placementType==='free-elective')assert(req.freeElective&&req.excludeAlreadyUsed&&!req.institutionalOnly);
  else assert.equal(req.code,a.receivingCode);
  const option=req.options.find(o=>o.id===selected[req.id]);
  const old=kit.equivalencies.equivalencies.find(row=>row.id===a.campusAwardRowId);
  assert.deepEqual([old.optionId,old.code,old.receivingCode,old.credits],[option.id,option.code,option.receivingCode,option.credits]);
  assert.equal(a.priorChoiceId,previous.baselineOptionSelections[req.id]);
  assert.equal(option.mappingReviewId,review.id);
  assert.equal(option.evidence,'published');
  assert.equal(option.degreePlacementEvidence.modelId,model.id);
  assert.equal(option.degreePlacementEvidence.requirementId,req.id);
  assert.equal(option.degreePlacementEvidence.modality,'campus');
  const guide=a.receivingGuide;
  const source=sources.get(option.residentialPsychologyAwardReview.currentCampusSourceId);
  assert(source&&source.modality==='campus'&&source.url===guide.url&&option.sourceIds.includes(source.id));
  assert(guide.url.startsWith('https://www.liberty.edu/residential/'));
  assert.equal(option.mappingChecked,guide.checkedOn);
  const text=await verified(guide.capture,guide.sha256);
  assert(text.split('\n').includes(guide.quote));
  assert(guide.quote.startsWith(option.code+' '+option.providerCourseCode+' '));
  assert(guide.quote.endsWith(' 3 '+option.receivingCode+' '+option.receivingTitle+' 3'));
  const packet=JSON.parse(await verified(a.originalIdentityReviewPath,a.originalIdentitySha256));
  const course=(packet.courses||packet.studyAwards).find(c=>(c.aceId||c.code)===a.code);
  assert(course);
  assert.equal(a.identityCheckedOn,packet.checkedOn||packet.reviewedOn);
  assert.equal(option.sourceCreditEvidence.checkedOn,a.identityCheckedOn);
  assert.equal(option.providerCourseCode,course.providerCourseCode||course.providerCourse);
  assert.equal(Number(option.courseVersion),course.aceVersion||course.courseVersion);
  assert.equal(option.providerCoursePassingPercent,course.minimumPassingScore);
  assert.equal(option.sourceCredits,course.sourceCredits);
  assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);
  assert.deepEqual([option.sourceCredits,option.credits,option.creditSystem,option.upper],[3,3,'semester',false]);
  assert.equal(option.recommendationStart,course.recommendationStart);
  assert.equal(option.recommendationEnd,course.recommendationEnd);
  assert(option.recommendationStart<=review.checkedOn&&option.recommendationEnd>=review.checkedOn);
  assert(option.identitySourceIds.every(id=>!option.sourceIds.includes(id)&&sources.has(id)));
  for(const kind of ['provider','ace'])assert(option.identitySourceIds.some(id=>sources.get(id).kind===kind));
 }
});

test('the current and saved 120-credit schedules preserve upper, major, residency and nonduplication rules',()=>{
 const assess=assessPathwayQuality({model,plan,asOf:review.checkedOn});
 assert.equal(assess.publication.ready,true);
 assert.deepEqual(plan.validation.errors,[]);
 assert.equal(plan.validation.policyChecksComplete,true);
 assert.equal(model.externalMaxCredits,90);
 assert.equal(model.institutionMinCredits,30);
 assert.equal(model.upperMinCredits,30);
 assert.equal(model.alternativeMaxCredits,undefined);
 assert.equal(review.numericAlternativeCapInvented,false);
 assert.equal(model.majorResidencyBasisCredits,51);
 assert.equal(model.majorInstitutionFraction,.25);
 function totals(p){
  const t=p.totals;
  return [t.accounted,t.external,t.institutional,t.majorInstitutional,t.upper,t.confirmed,t.reported];
 }
 assert.deepEqual(totals(plan),[120,75,45,27,42,0,0]);
 const outside=plan.rows.filter(r=>r.option.provider!=='University');
 assert.equal(new Set(outside.map(r=>r.option.provider+'|'+r.option.code)).size,25);
 assert.equal(new Set(outside.map(r=>r.option.receivingCode)).size,25);
 assert.deepEqual(totals(run(previous.baselineOptionSelections)),[120,60,60,27,54,0,0]);
 const mixed=run({...selected,'free-electives-8':previous.baselineOptionSelections['free-electives-8']});
 assert.deepEqual(mixed.validation.errors,[]);
 assert.equal(mixed.rows.find(r=>r.requirementId==='free-electives-6').option.code,'PSYC 305');
 assert.equal(mixed.rows.find(r=>r.requirementId==='free-electives-8').option.code,'PSYC 307');
 assert.deepEqual(totals(mixed),[120,72,48,27,45,0,0]);
});
