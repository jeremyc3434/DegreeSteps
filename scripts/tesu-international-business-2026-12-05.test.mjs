import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {root,loadKit,universityFallbackAllowed} from './pathway-factory/lib.mjs';
import {compileProgram} from './pathway-factory/compile.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {reviewedTESUBusinessSource} from './tesu-business-blocks.mjs';
import {buildTESUInternationalBusinessOutline,authorTESUInternationalBusiness,TESU_IB_MODEL,TESU_IB_UNMATCHED_IDS} from './tesu-international-business-2026-12-05.mjs';
import {tesuBusinessFitReviewId} from './tesu-business-metadata.mjs';
import {loadProgramManifests,createProgramManifestRegistry,checkProgramManifestBindings} from './pathway-factory/program-manifest.mjs';
import {checks} from '../content/pathway-kits/tesu/guards.mjs';
import Planner from '../dist/planner.js';
import {assessPathwayQuality} from './pathway-quality.mjs';

const copy=structuredClone,read=async path=>JSON.parse(await readFile(root+'/'+path,'utf8'));
const kit=await loadKit(root+'/content/pathway-kits/tesu');
const program=kit.programs.find(p=>p.modelId===TESU_IB_MODEL),model=compileProgram(kit,program);
const sum=rows=>rows.reduce((n,r)=>n+r.credits,0);

test('International Business adds the full official 120-credit outline and twelve honest transfer-required credits',async()=>{
 const authored=await buildTESUInternationalBusinessOutline();
 assert.equal(authored.program.requirements.length,40);assert.equal(sum(model.requirements),120);
 assert.equal(sum(model.requirements.filter(r=>r.category==='general')),45);
 assert.equal(sum(model.requirements.filter(r=>r.group==='business-core')),42);
 assert.equal(sum(model.requirements.filter(r=>r.group==='area-of-study')),18);
 assert.equal(sum(model.requirements.filter(r=>r.freeElective)),15);
 const unknown=model.requirements.filter(r=>r.transferRequired);
 assert.deepEqual(unknown.map(r=>r.id),TESU_IB_UNMATCHED_IDS);assert.equal(sum(unknown),12);
 for(const r of unknown){assert.equal(r.code,undefined);assert.equal(r.institutionalOnly,false);assert.deepEqual(r.options,[]);assert(r.sourceUrl.includes('bs-in-international-business'));assert(r.details.includes('-TRSFR REQ.'));assert.equal(r.minimumGrade,'C');}
 assert.deepEqual(model.requirements.filter(r=>r.group==='area-of-study'&&r.code).map(r=>[r.code,r.credits,r.upper]),[['ECO-4900',3,true],['FIN-3340',3,true]]);
 assert.deepEqual(model.upperGroupMinimums,[{group:'area-of-study',credits:12},{group:'business-core',credits:3},{groups:['area-of-study','business-core'],credits:18}]);
 assert.deepEqual(program.modelSourceIds,authored.manifestEntry.sourceRefs.modelSourceIds);
});

test('every new official body reconstructs from its exact pinned native receipt',async()=>{
 const packet=await read('content/pathway-kits/tesu/international-business-review-2026-12-05.json');
 assert.equal(packet.publicationPromotionAllowed,false);
 for(const source of packet.sources){
  const result=await reviewedTESUBusinessSource(source,{reviewedOn:'2026-12-05'});assert(result.body.length>100);
  const sidecar=await read(source.capture.replace(/\.txt$/,'.json'));assert.equal(sidecar.status,null);assert.equal(sidecar.rawBodyCaptured,false);
  await assert.rejects(reviewedTESUBusinessSource({...source,sha256:'0'.repeat(64)},{reviewedOn:'2026-12-05'}));
 }
 const verification=await verifyKit(kit,{asOf:'2026-12-05',routeIds:new Set(kit.school.publish.documents.flatMap(d=>(d.routes||[]).map(r=>r.id)))});
 assert.deepEqual(verification.errors,[]);
});

test('the new exception cannot turn unmatched official transfer rows into invented university courses or relax old ledgers',async()=>{
 for(const check of checks)await check({models:[model]},kit);
 for(const mutation of [m=>{m.requirements.find(r=>r.transferRequired).transferRequired=false;},m=>{m.requirements.find(r=>r.transferRequired).code='IB-9999';},m=>{m.requirements.find(r=>r.transferRequired).options=[{id:'fabricated',provider:'University',code:'IB-9999',title:'Invented',credits:3}];},m=>{m.upperGroupMinimums[0].credits=6;}]){
  const changed=copy(model);mutation(changed);await assert.rejects(async()=>{for(const check of checks)await check({models:[changed]},kit);});
 }
 const old=compileProgram(kit,kit.programs.find(p=>p.slug==='bs-general-management'));
 const first=old.requirements[0];delete first.code;for(const option of first.options.filter(o=>o.provider==='University'))delete option.code;
 await assert.rejects(async()=>{for(const check of checks)await check({models:[old]},kit);});
});

test('standard residency, source price dates and old review packets remain distinct and unchanged',async()=>{
 assert.equal(model.institutionMinCredits,15);assert.equal(model.externalMaxCredits,105);assert.equal(model.alternativeMaxCredits,90);
 assert.equal(model.policyEvidence.externalMaxCredits.calculation,'120 degree credits minus 15 TESU course-residency credits.');
 assert.equal(model.tuitionComparison.pricingSourceCheckedOn,'2026-11-25');
 const scoped=await read('content/pathway-kits/tesu/course-placements-review-2026-12-05.json');
 assert.deepEqual(scoped.models.map(m=>m.modelId),[TESU_IB_MODEL]);assert.equal(scoped.placements.length,103);
 assert(scoped.placements.every(p=>!TESU_IB_UNMATCHED_IDS.includes(p.requirementId)));
 for(const [date,expected]of [['2026-11-26','fdd4e3a718ff93e7b34bd3a6e22cdc4831314caede2688711d5a20d434b709ef'],['2026-11-27','fe1744009422e7d3d9b94e0c6a47c2bfe3cf543e52e7c017f995c78ac2bd98bf']]){
  const b=await readFile(root+'/content/pathway-kits/tesu/course-placements-review-'+date+'.json');assert.equal(createHash('sha256').update(b).digest('hex'),expected,'An earlier source-bound review is not rewritten by the new cohort');
 }
});

test('unmatched requirements cannot claim complete transfer-plan publication',()=>{
 const plan=Planner.generate(model,{providers:[],completed:[],allowConditional:false,priority:'transfer',optimizationNodeBudget:200});
 const quality=assessPathwayQuality({model,plan,route:{id:'tesu-bs-international-business',school:model.school,schoolId:'tesu',level:'bachelor',modalities:['online'],url:model.catalogIdentity.sourceUrl},asOf:'2026-12-05'});
 assert.equal(quality.publication.ready,false);assert.equal(quality.research.completeNamedBaseline,false);
 assert.equal(plan.totals.confirmed,0);assert.equal(plan.totals.reported,0);
 assert(plan.rows.filter(r=>TESU_IB_UNMATCHED_IDS.includes(r.requirementId)).every(r=>r.option===null&&r.status==='unresolved'));
});

test('authoring replays the actual source-bound metadata cohort without accepting a substituted review',async()=>{
 const paths=['content/factory-manifests/tesu.json','content/pathway-kits/tesu/school.json','content/pathway-kits/tesu/programs/bs-international-business.json'];
 const before=await Promise.all(paths.map(path=>readFile(root+'/'+path,'utf8')));
 const a=await buildTESUInternationalBusinessOutline(),b=await buildTESUInternationalBusinessOutline();
 assert.deepEqual(a.manifestEntry,b.manifestEntry);
 assert.deepEqual(a.manifestEntry.context.fitReviewIds,['tesu-business-expansion-standard-online-scheduled-20261205']);
 assert.equal(tesuBusinessFitReviewId('2026-11-26'),'tesu-business-expansion-standard-online-scheduled-20261126');
 assert.throws(()=>tesuBusinessFitReviewId('2026-02-30'));
 const registry=await loadProgramManifests(),document=copy(registry.documents.find(document=>document.school.id==='tesu'));
 assert.deepEqual(document.programs.find(entry=>entry.modelId===TESU_IB_MODEL),a.manifestEntry);
 await checkProgramManifestBindings(createProgramManifestRegistry([document]));
 for(const substitute of [[],['tesu-standard-online-undergraduate-scheduled-reviewed-20261205'],['tesu-business-expansion-standard-online-scheduled-20261126']]){
  const changed=copy(document);changed.programs.find(entry=>entry.modelId===TESU_IB_MODEL).context.fitReviewIds=substitute;
  await assert.rejects(async()=>checkProgramManifestBindings(createProgramManifestRegistry([changed])),/exact fitReviewIds|one exact binding/);
 }
 await authorTESUInternationalBusiness({check:true});
 assert.deepEqual(await Promise.all(paths.map(path=>readFile(root+'/'+path,'utf8'))),before,'Check/replay cannot rewrite an existing school, programme or manifest');
});

test('public registry normalization cannot synthesize University options for source-required transfer slots',()=>{
 for(const requirement of model.requirements.filter(row=>row.transferRequired)){
  const before=JSON.stringify(requirement);
  assert.equal(universityFallbackAllowed(requirement),false);
  assert.equal(JSON.stringify(requirement),before);
  assert.deepEqual(requirement.options,[]);
  assert.throws(()=>universityFallbackAllowed({...copy(requirement),options:[{id:'invented',provider:'University'}]}),/receiving-university option/);
  assert.throws(()=>universityFallbackAllowed({...copy(requirement),institutionalOnly:true}),/both transfer-required and university-only/);
 }
 for(const requirement of model.requirements.filter(row=>!row.transferRequired))assert.equal(universityFallbackAllowed(requirement),true,'Ordinary reviewed University choices remain available');
 assert.throws(()=>universityFallbackAllowed({transferRequired:'true',options:[]}),/must be boolean/);
});
