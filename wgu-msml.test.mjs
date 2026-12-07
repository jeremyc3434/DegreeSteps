import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {MSML_PROGRAM,MSML_RATE_ID,MSML_REQUIREMENT_REVIEW_ID,REVIEW_PATH,PROGRAM_URL,parseMSMLCatalog,loadMSMLEvidence,authorMSMLProgram,buildMSML} from './scripts/wgu-msml.mjs';
import {loadKit,normalizeText} from './scripts/pathway-factory/lib.mjs';
import {compileProgram,compileKit,runGuards} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import publicationIndex from './dist/data/publication-index.json' with {type:'json'};
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';
import {loadMBAFamilyEvidence,parseMBACatalog} from './scripts/wgu-mba-family.mjs';

const require=createRequire(import.meta.url),Planner=require('./dist/planner.js');
const Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js'),Catalog=require('./dist/program-catalog.js');
const read=async path=>JSON.parse(await readFile(path,'utf8')),clone=value=>structuredClone(value);
const evidence=await loadMSMLEvidence();
const expectedRows=[
 ['C200','Managing Organizations and Leading People',3,1],['C203','Becoming an Effective Leader',3,1],
 ['C202','Managing Human Capital',3,1],['C201','Business Acumen',3,2],['C204','Management Communication',3,2],
 ['C206','Ethical Leadership',3,2],['C205','Leading Teams',3,3],['C208','Change Management and Innovation',3,3],
 ['C209','Strategic Management',3,3],['C210','Management and Leadership Capstone',4,4]
];
function withUniversityChoices(model){
 const result=clone(model);
 for(const row of result.requirements)row.options.push({id:'university-'+row.id,provider:'University',code:row.code,title:row.title,credits:row.credits,creditSystem:'competency-unit',creditOrigin:'institutional',sourceIds:row.sourceIds,evidence:'published'});
 return result;
}

test('the December catalog keeps the original MSML edition and all ten exact named CU rows',()=>{
 const parsed=parseMSMLCatalog(evidence.texts.get('catalog'));
 assert.equal(parsed.catalog,'202007');assert.equal(parsed.total,31);
 assert.deepEqual(parsed.rows.map(row=>[row.code,row.title,row.credits,row.term]),expectedRows);
 for(const mutate of [
  body=>body.replace('MSML 202007 Total CUs: 31','MSML 202612 Total CUs: 31'),
  body=>body.replace('C201 Business Acumen 3 2','C201 Business Acumen 4 2'),
  body=>body.replace('C210 Management and Leadership Capstone','C216 Management and Leadership Capstone'),
  body=>body.replace('C203 Becoming an Effective Leader','C203 Generic Leadership Elective'),
  body=>body.replace('MGMT 5020 C203','MGMT 5000 C203'),
  body=>body.replace('HRM 5010 C202 Managing Human Capital 3 1','')
 ])assert.throws(()=>parseMSMLCatalog(mutate(evidence.texts.get('catalog'))));
});

test('all four source roles retain actual captures, same-document sections and the original policy retrieval',async()=>{
 const review=await read(REVIEW_PATH);assert.equal(review.captures.length,4);
 for(const capture of review.captures){
  const body=await readFile(capture.capture,'utf8'),meta=await read(capture.capture.replace('.txt','.json'));
  assert.equal(createHash('sha256').update(body).digest('hex'),capture.sha256);assert.equal(meta.sha256,capture.sha256);assert.equal(meta.fetchedAt,capture.fetchedAt);
 }
 assert.equal(new Set(review.captures.filter(source=>source.documentSha256).map(source=>source.documentSha256)).size,1);
 const policy=review.captures.find(source=>source.role==='residency');assert.equal(policy.fetchedAt,'2026-11-25T23:11:15.097Z');
 assert.equal(policy.retrieval,'retained-primary-source-rereview');
 for(const change of [
  value=>value.program.catalog='202612',
  value=>value.captures[0].sha256='0'.repeat(64),
  value=>value.captures.find(source=>source.role==='catalog').documentSha256='0'.repeat(64),
  value=>value.captures.find(source=>source.role==='catalog').pages='91',
  value=>value.captures.find(source=>source.role==='residency').fetchedAt='2026-12-05T00:00:00.000Z',
  value=>value.captures.find(source=>source.role==='program-page').url='https://www.wgu.edu/online-business-degrees/mba-masters-business-administration-program.html'
 ]){
  const broken=clone(review);change(broken);await assert.rejects(()=>loadMSMLEvidence(broken));
 }
});

test('the December review cannot become November evidence while the earlier 27 programs remain historically valid',async()=>{
 const kit=await loadKit('content/pathway-kits/wgu');
 const programs=kit.programs.filter(program=>program.review?.reviewedOn<='2026-12-05');
 const historicalSlugs=new Set(programs.map(program=>program.slug));
 const equivalencies=kit.equivalencies.equivalencies.filter(row=>row.scope?.all||!row.scope?.programs?.length||row.scope.programs.some(slug=>historicalSlugs.has(slug)));
 const msmlEdition={...kit,programs,equivalencies:{...kit.equivalencies,equivalencies}};
 assert.equal(msmlEdition.programs.length,28);
 const historical=await verifyKit(msmlEdition,{asOf:'2026-11-26'});
 assert.equal(historical.errors.length,5,'Four December source reviews and the December program review are future evidence on November 26');
 assert(historical.errors.every(error=>error.file==='programs/management-and-leadership-ms.json'&&['source-date-future','review-incomplete'].includes(error.code)));
 assert.equal(historical.errors.filter(error=>error.code==='source-date-future').length,4);
 assert.equal(historical.errors.filter(error=>error.code==='review-incomplete').length,1);
});

test('the complete MSML baseline is 31 university CUs with graduate residency, separate fees and a named capstone',async()=>{
 const kit=await loadKit('content/pathway-kits/wgu'),program=kit.programs.find(item=>item.slug==='management-and-leadership-ms');assert(program);
 const model=compileProgram(kit,program);
 assert.equal(model.level,'master');assert.equal(model.creditSystem,'competency-unit');assert.equal(model.paceModel,'competency-subscription');
 assert.equal(model.catalog,'202007');assert.equal(model.totalCredits,31);assert.equal(model.requirements.length,10);
 assert.equal(model.institutionMinCredits,19.5);assert.equal(model.externalMaxCredits,15.5);assert.equal(model.alternativeMaxCredits,undefined);
 assert.equal(model.externalCreditPolicyBasis,'residency-ceiling-only');assert.equal(model.residencyMinimumBasis,'conservative-planning-bound');
 assert.equal(model.policyEvidence.institutionMinCredits.derived,true);assert.match(model.policyEvidence.institutionMinCredits.basis,/not a university-printed MSML minimum/);
 assert.match(model.policyEvidence.externalMaxCredits.note,/No outside course or prior graduate award is approved/);
 assert.equal(model.residencyPolicy.fraction,.5);assert.equal(model.residencyPolicy.capstoneCredits,4);assert.equal(model.requirements.at(-1).code,'C210');assert.equal(model.requirements.at(-1).institutionalOnly,true);
 assert.equal(model.pricing.amount,5050);assert.equal(model.pricing.tuitionPerTerm,4850);assert.equal(model.pricing.resourceFeePerTerm,200);assert.equal(model.pricing.period,'6 months');
 assert.equal(model.sources.length,4);assert(model.sources.every(source=>source.kind==='university'&&source.capture&&source.sha256));
 assert(model.requirements.every(row=>row.options.length===0));assert.equal(model.curriculumReview.outsideAwardsProposed,0);
 for(const requirement of program.requirements)for(const quote of requirement.quotes){
  const source=model.sources.find(item=>item.id===quote.sourceId);
  assert(normalizeText(await readFile(source.capture,'utf8')).includes(normalizeText(quote.text)));
 }
 const normalized=withUniversityChoices(model),plan=Planner.generate(normalized,{providers:[],allowConditional:false,completed:[],optimizationNodeBudget:12000});
 assert.equal(plan.totals.institutional,31);assert.equal(plan.totals.external,0);assert.equal(plan.totals.confirmed,0);assert.equal(plan.totals.reported,0);
 assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.validation.policyChecksComplete,true);assert.deepEqual(plan.validation.errors,[]);
 const quality=assessPathwayQuality({model:normalized,plan,route:{id:MSML_PROGRAM.routeIds[0],modelId:model.id,school:model.school,title:model.title,level:'master',modalities:['online'],paceModel:model.paceModel,url:PROGRAM_URL},asOf:'2026-12-05'});
 assert.equal(quality.publication.ready,true,JSON.stringify(quality.findings.filter(finding=>finding.blocking)));
});

test('MSML academic guards reject transfer leakage, altered ledgers, omitted fees and capstone changes',async()=>{
 const kit=await loadKit('content/pathway-kits/wgu'),doc=compileKit(kit).doc;
 assert.equal(await runGuards(kit,doc),7,'Existing WGU and MBA guard groups remain intact');
 for(const mutate of [
  model=>model.residencyPolicy.fraction=.25,
  model=>model.catalog='202612',model=>model.requirements[0].title='Generic Management',
  model=>model.requirements.at(-1).institutionalOnly=false,
  model=>model.requirements.at(-1).code='C216',
  model=>model.requirements[0].options.push({id:'invented-transfer',provider:'Study.com',code:'Business 301',credits:3,sourceIds:[]}),
  model=>model.alternativeMaxCredits=15.5,
  model=>model.externalMaxCredits=31*.75,
  model=>delete model.externalCreditPolicyBasis,
  model=>delete model.residencyMinimumBasis,
  model=>model.pricing.amount=4850,
  model=>model.sources.find(source=>source.id==='wgu-msml-residency-20261205').originalRetrievedAt='2026-12-05T00:00:00.000Z'
 ]){
  const broken=clone(doc),model=broken.models.find(item=>item.id===MSML_PROGRAM.modelId);mutate(model);
  await assert.rejects(()=>runGuards(kit,broken));
 }
});

test('source authoring is reproducible and preserves the original MBA parser and guards',async()=>{
 const program=authorMSMLProgram(evidence),written=await read('content/pathway-kits/wgu/programs/management-and-leadership-ms.json');
 assert.deepEqual(program,written);
 assert.deepEqual(await buildMSML({check:true}),{modelId:MSML_PROGRAM.modelId,routeIds:MSML_PROGRAM.routeIds,catalog:'202007',totalCredits:31,requirements:10,universityCredits:31,outsideAwardsCreated:0,rateEntryId:MSML_RATE_ID,requirementReviewId:MSML_REQUIREMENT_REVIEW_ID,priceSourcesRefreshed:0,check:true});
 const mba=await loadMBAFamilyEvidence();
 assert.deepEqual(parseMBACatalog(mba.texts.get('catalog')).map(item=>[item.code,item.catalog,item.rows.length,item.total]),[['MBA','201404',11,34],['MBAITM','201408',11,35],['MBAHA','202507',11,36]]);
 const kit=await loadKit('content/pathway-kits/wgu'),result=await verifyKit(kit,{asOf:publicationIndex.asOf});assert.deepEqual(result.errors,[]);
});

test('the existing discovery route opens one complete curriculum without duplicate routes or invented student awards',async()=>{
 const school=await read('content/pathway-kits/wgu/school.json'),publication=school.publish.documents.find(item=>item.path==='content/curricula/wgu-pathway-kit.json');
 assert(school.programOrder.includes(MSML_PROGRAM.slug));assert(publication.programs.includes(MSML_PROGRAM.slug));
 for(const id of MSML_PROGRAM.routeIds){assert(!school.routes.some(route=>route.id===id));assert(school.publish.documents.every(item=>!(item.routes||[]).some(route=>route.id===id)));}
 const kit=await loadKit('content/pathway-kits/wgu'),program=kit.programs.find(item=>item.slug===MSML_PROGRAM.slug),model=withUniversityChoices(compileProgram(kit,program));
 assert.deepEqual(program.routeIds,['wgu-catalog-361f89603efa8208']);
 assert.equal(model.curriculumReview.researchLeadId,'wgu-cbe-master-management-and-leadership-m-s');
 for(const id of MSML_PROGRAM.routeIds){
  const route={id,modelId:model.id,title:model.title,school:model.school,level:'master',modalities:['online'],paceModel:'competency-subscription',url:PROGRAM_URL,degreeCredits:31,creditUnit:'competency-unit',subjects:['business'],goals:['any-degree','career-growth']};
  const catalog=Catalog.merge({pathways:[route]},{programs:[]});
  const state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog),draft=Journey.buildDraft(state,catalog,[model]);
  assert.equal(draft.plan.readiness,'review-ready',JSON.stringify(draft.plan.validation.errors));assert.deepEqual(draft.targetIssues,[]);assert.deepEqual(draft.targetUnknowns,[]);
  assert.equal(draft.plan.totals.institutional,31);assert.equal(draft.plan.totals.external,0);assert.equal(draft.plan.totals.confirmed,0);assert.equal(draft.plan.totals.reported,0);
  assert(draft.plan.personalTasks.some(task=>/admission/.test(task.message)&&task.sourceIds.length));assert(!draft.plan.researchTasks.some(task=>task.code==='program_research'));
 }
});
