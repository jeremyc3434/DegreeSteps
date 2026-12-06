import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadKit} from './pathway-factory/lib.mjs';
import {compileKit} from './pathway-factory/compile.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {composeSharedAwards} from './shared-award-composition.mjs';
import {readLibertySharedAwardInputs,buildLibertySharedAwards} from './build-liberty-shared-awards.mjs';
import {adoptLibertySharedAwards} from './adopt-liberty-shared-awards-2026-12-05.mjs';

const copy=value=>JSON.parse(JSON.stringify(value));
const inputs=await readLibertySharedAwardInputs(),bundle=buildLibertySharedAwards(inputs);
const kit=await loadKit(new URL('../content/pathway-kits/liberty',import.meta.url).pathname),models=compileKit(kit).doc.models;
const targets=[['accounting-aa-online',27,19],['apologetics-aa-online',24,22],['religion-aa-online',24,22]];

test('three exact online associate outlines reuse five named awards while retaining their own ledgers and residency',()=>{
 for(const [slug,major,rows]of targets){
  const model=models.find(value=>value.id==='curriculum-liberty-'+slug);
  assert.equal(model.totalCredits,60);assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),60);
  assert.equal(model.requirements.length,rows);assert.equal(model.majorResidencyBasisCredits,major);
  assert.equal(model.institutionMinCredits,15);assert.equal(model.externalMaxCredits,45);assert.equal(model.majorInstitutionFraction,.25);
  const biology=model.requirements.find(row=>row.id==='biol-101').options.find(option=>option.id==='liberty-named-study-com-sdcm-0001-biol-101');
  assert.equal(biology.provider,'Study.com');assert.equal(biology.code,'SDCM-0001');assert.equal(biology.receivingCode,'BIOL 101');
  assert.equal(biology.credits,3);assert.equal(biology.sourceCredits,3);assert.equal(biology.sourceCreditSystem,'semester');
  assert.equal(biology.courseVersion,'5');assert.equal(biology.recommendationStart,'2026-05-01');assert.equal(biology.recommendationEnd,'2029-04-30');
  assert.equal(biology.evidence,'published');assert.equal(biology.sharedAwardProvenance.providerCourseId,'study-sdcm-0001-v5');
  assert.equal(biology.degreePlacementEvidence.modelId,model.id);assert.equal(biology.degreePlacementEvidence.requirementId,'biol-101');
  if(slug!=='accounting-aa-online'){
   const history=model.requirements.find(row=>row.id==='hius-221').options.find(option=>option.id==='sophia-soph-0022');
   assert.equal(history.provider,'Sophia');assert.equal(history.code,'SOPH-0022');assert.equal(history.receivingCode,'HIUS 221');
   assert.equal(history.credits,3);assert.equal(history.sourceCredits,3);assert.equal(history.evidence,'published');
   assert.equal(history.sharedAwardProvenance.providerCourseId,'sophia-soph-0022-v4');
  }
 }
});

test('the reused identity keeps independent ACE evidence and its original November review date',()=>{
 const course=bundle.providerCourses.find(value=>value.code==='SDCM-0001'),award=bundle.awards.find(value=>value.providerCourseId===course.id&&value.scope.level==='associate');
 assert.equal(course.sourceUpper,false);assert.equal(course.providerCoursePassingPercent,70);
 assert.equal(course.scopeAdoptionReview.sourceCheckedOn,'2026-11-18');assert.equal(course.scopeAdoptionReview.reviewedOn,'2026-12-05');
 assert.equal(course.scopeAdoptionReview.newReceivingAwardCreated,false);
 const identity=bundle.sources.find(source=>source.id===course.identitySourceIds[0]);
 assert.equal(identity.kind,'ace');assert.equal(identity.checkedOn,'2026-11-18');assert(identity.url.startsWith('https://www.acenet.edu/'));
 assert(!award.sourceIds.includes(identity.id));assert(award.sourceIds.every(id=>bundle.sources.find(source=>source.id===id).kind==='university'));
 assert.equal(bundle.checkedOn,'2026-11-20');
});

test('resolved AA research warnings are reconciled without hiding personal prerequisites, grades or costs',()=>{
 for(const [slug]of targets){
  const model=models.find(value=>value.id==='curriculum-liberty-'+slug);
  const biology=model.requirements.find(row=>row.id==='biol-101').options.find(option=>option.id==='liberty-named-study-com-sdcm-0001-biol-101');
  assert(!biology.conditions.some(text=>/quantities and recommendation windows were not established|Confirm this exact receiving award applies/.test(text)));
  assert(biology.conditions.some(text=>/Residency, major, grade and duplicate-credit rules still apply/.test(text)));
  assert(biology.conditions.some(text=>/completion date must fall within/.test(text)));
  if(slug!=='accounting-aa-online'){
   const history=model.requirements.find(row=>row.id==='hius-221').options.find(option=>option.id==='sophia-soph-0022');
   assert(!history.conditions.some(text=>/B.S. Criminal Justice|confirm individual degree applicability|recommendation dates and individual approval remain to be confirmed/.test(text)));
   assert(history.conditions.some(text=>/this online associate degree and catalog/.test(text)));
   assert(history.conditions.some(text=>/University prerequisite rules/.test(text)));
   assert(history.conditions.some(text=>/Current total charges, proctoring and individual approval/.test(text)));
  }
 }
});

test('program source substitutions, tampered captures, unsupported scopes and generic quotes cannot extend the bundle',()=>{
 const mutations=[
  d=>d.scopeExtension.programs[0].degreeSource=d.scopeExtension.programs[1].degreeSource,
  d=>d.scopeExtension.programs[0].degreeSource.sha256='0'.repeat(64),
  d=>d.scopeExtension.programs[0].degreeSource.captureStatus=304,
  d=>d.scopeExtension.programs[0].degreeSource.capture='../../outside.txt',
  d=>d.scopeExtension.programs[0].retainedLedgerCredits=63,
  d=>d.scopeExtension.programs[0].format='Residential',
  d=>d.scopeExtension.programs[0].level='master',
  d=>d.scopeExtension.programs[0].modelId='curriculum-liberty-unreviewed-aa',
  d=>d.scopeExtension.programs[0].quotes=['Catalog 2026-2027','Total Hours'],
  d=>d.scopeExtension.programs.pop()
 ];
 for(const mutate of mutations){const bad=copy(inputs);mutate(bad);assert.throws(()=>buildLibertySharedAwards(bad));}
});

test('CLI eligibility, original quantities and UNIV104/BUSI105 research remain independent and unresolved',()=>{
 for(const [slug]of targets){
  const model=models.find(value=>value.id==='curriculum-liberty-'+slug);
  const cli=model.requirements.flatMap(row=>row.options).filter(option=>option.provider==='Christian Leaders Institute');
  assert(cli.length>0);assert(cli.every(option=>option.evidence==='conditional'&&option.sourceCreditStatus==='unknown'&&option.sourceCredits===undefined));
  assert(model.obligations.some(value=>/UNIV 104/.test(value.title+' '+value.notes)));
 }
 const psychology=models.find(value=>value.id==='curriculum-liberty-psychology-aa-online');
 assert(psychology.unresolved.some(value=>/60.credit Psychology A.A.|UNIV 104/.test(typeof value==='string'?value:value.message)));
 const business=models.find(value=>value.id==='curriculum-liberty-business-bs-online');
 assert(business.unresolved.some(value=>/BUSI 105/.test(typeof value==='string'?value:value.message)));
});

test('canonical kit adoption and shared composition are idempotent without awarding student credit or deciding publication',async()=>{
 assert.deepEqual(await adoptLibertySharedAwards({check:true}),{check:true,modelsChanged:0,addedOptions:0,updatedOptions:0});
 const result=composeSharedAwards(models,bundle,{asOf:'2026-12-05'});
 assert.equal(result.report.addedOptions,0);assert.equal(result.report.updatedOptions,0);assert.equal(result.report.studentCreditsAwarded,0);assert.equal(result.report.publicationDecisionsMade,0);
 assert.equal(JSON.stringify(result.models),JSON.stringify(models));
 const originalPolicy=JSON.parse(await readFile(new URL('../content/curricula/snapshots/liberty/shared-online-policy-2026-2027-reviewed.json',import.meta.url),'utf8'));
 assert.equal(originalPolicy.programs.length,11);assert.equal(originalPolicy.checkedOn,'2026-11-18');
 assert.equal(bundle.scopeReview.programIds.length,14);assert.equal(bundle.scopeReview.extensionReview.programs.length,3);
});

test('the real kit verifier resolves original source owners and still rejects duplicate source definitions',async()=>{
 const result=await verifyKit(kit,{asOf:'2026-12-06'});
 assert.deepEqual(result.errors,[],'Canonical source ownership must pass the actual factory verifier, not just the compiler.');
 const earlier=await verifyKit(kit,{asOf:'2026-12-05'});
 assert(earlier.errors.some(error=>error.code==='source-date-future'&&error.file==='programs/psychology-aa-online-univ104.json'),'The later associate review must keep its actual evidence dates.');
 const programOwned=kit.programs.find(program=>program.slug==='accounting-aa-online').sources[0];
 const providerOwned=[...kit.providers.values()].flatMap(provider=>provider.sources||[]).find(source=>source.id==='shared-sophia--sophia-ace-composition-i-period-2026-11-19');
 assert(programOwned&&providerOwned);
 for(const source of [programOwned,providerOwned]){
  assert(!kit.school.sources.some(value=>value.id===source.id),'Reuse the existing source owner rather than copying it into school.json.');
  const bad={...kit,school:copy(kit.school)};bad.school.sources.push(copy(source));
  const rejected=await verifyKit(bad,{asOf:'2026-12-06'});
  assert(rejected.errors.some(error=>error.code==='source-duplicate'&&error.message.includes(source.id)),'The strict duplicate-source guard remains active.');
 }
});
