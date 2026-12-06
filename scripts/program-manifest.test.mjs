import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createProgramManifestRegistry,loadProgramManifests,selectProgramManifests,resolveProgramManifest,checkProgramManifestBindings,groupProgramManifestBindings} from './pathway-factory/program-manifest.mjs';
import {TESU_PLACEMENT_COUNTS,TESU_ADDITIONAL_PLACEMENT_COUNTS} from '../test-support/tesu-placement-inventory.mjs';

const document=JSON.parse(await readFile(new URL('../content/factory-manifests/tesu.json',import.meta.url),'utf8'));
const clone=structuredClone;
const registry=createProgramManifestRegistry([document]);
const business=()=>clone(document.programs.find(entry=>entry.slug==='bsba-human-resources-organizational-management'));
function candidate(){
 const entry=business();entry.slug='bsba-reviewed-test';entry.modelId='curriculum-tesu-bsba-reviewed-test';entry.routeIds=['tesu-bsba-reviewed-test'];entry.title='B.S.B.A. in Reviewed Test';entry.programPath='content/pathway-kits/tesu/programs/'+entry.slug+'.json';entry.outputPath='content/curricula/tesu-reviewed-test.json';entry.pricing.comparison.modelId=entry.modelId;
 Object.assign(entry.authoring.spec,{slug:entry.slug,title:entry.title});return entry;
}
const withEntry=entry=>({...clone(document),programs:[...clone(document.programs),entry]});

test('TESU pilot preserves eight historical ledgers and separately binds November27 additions and the December5 transfer-required outline',async()=>{
 const loaded=await loadProgramManifests({validateBindings:true});assert(loaded.documents.some(document=>document.school.id==='tesu'));
 const historicalIds=new Set(Object.keys(TESU_PLACEMENT_COUNTS)),additionalIds=new Set(Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS)),historical=loaded.programs.filter(entry=>historicalIds.has(entry.modelId)),additions=loaded.programs.filter(entry=>additionalIds.has(entry.modelId));
 const decemberIds=['curriculum-tesu-bs-international-business'],december=loaded.programs.filter(entry=>decemberIds.includes(entry.modelId));
 assert.equal(historical.length,8);assert.equal(additions.length,2);assert.equal(december.length,1);assert.deepEqual(loaded.programs.filter(entry=>historicalIds.has(entry.modelId)||additionalIds.has(entry.modelId)||decemberIds.includes(entry.modelId)).map(entry=>entry.modelId).sort(),[...historicalIds,...additionalIds,...decemberIds].sort(),'Every frozen pilot identity remains present exactly once');
 for(const entry of historical)assert(entry.authoringReview.reviewedOn<='2026-11-26');for(const entry of additions){assert.equal(entry.authoringReview.reviewedOn,'2026-11-27');assert.equal(entry.sourceRefs.degree.checkedOn,'2026-11-27');}
 const international=december[0];
 assert.equal(international.authoringReview.reviewedOn,'2026-12-05');assert.equal(international.sourceRefs.degree.checkedOn,'2026-12-05');
 assert.equal(international.sourceRefs.degree.sourceId,'tesu-bs-international-business-current-2026-12-05');
 assert.deepEqual(international.context.fitReviewIds,['tesu-business-expansion-standard-online-scheduled-20261205']);
 assert.deepEqual(international.context.requirementReviewIds,['tesu-bs-international-business-requirements-business-expansion-20261205']);
 assert.deepEqual(international.pricing.rateIds,['tesu-standard-business-expansion-20261205']);assert.equal(international.pricing.comparison.pricingSourceCheckedOn,'2026-11-25');
 const unmatched=international.curriculum.majorRequirements.filter(row=>row.transferRequired);assert.equal(unmatched.length,4);assert.equal(unmatched.reduce((sum,row)=>sum+row.credits,0),12);assert(unmatched.every(row=>!row.code&&row.sourceIds.includes(international.sourceRefs.degree.sourceId)));
 const result=await checkProgramManifestBindings(loaded);assert.deepEqual(result,{programs:loaded.programs.length,academicModelsChanged:0,publicationDecisionsMade:0});
 assert.equal(selectProgramManifests(loaded,{schoolId:'wgu'}).length,0,'An absent school manifest is outside this pilot, not a failed degree');
 for(const [stage,oldCount,newCount,decemberCount]of [['business-major',2,2,0],['business-metadata',3,2,1],['course-placements',8,2,1]]){const selected=selectProgramManifests(loaded,{stage});assert.equal(selected.filter(entry=>historicalIds.has(entry.modelId)).length,oldCount);assert.equal(selected.filter(entry=>additionalIds.has(entry.modelId)).length,newCount);assert.equal(selected.filter(entry=>decemberIds.includes(entry.modelId)).length,decemberCount);}
 assert.equal(resolveProgramManifest(loaded,'tesu-general-management'),null,'No automatic legacy migration');assert.equal(resolveProgramManifest(loaded,'tesu-bs-general-management').modelId,'curriculum-tesu-bs-general-management');
 assert.equal(loaded.legacyIdentities[0].path,'dist/data/tesu.json');
});

test('one reviewed data entry joins every declared stage without another production ID list',async()=>{
 const entry=candidate(),extended=createProgramManifestRegistry([withEntry(entry)]);
 for(const stage of entry.stages)assert(selectProgramManifests(extended,{schoolId:'tesu',stage}).some(program=>program.modelId===entry.modelId));
 assert.equal(resolveProgramManifest(extended,entry.routeIds[0]).modelId,entry.modelId);
 assert.equal(resolveProgramManifest(extended,'tesu/'+entry.slug).modelId,entry.modelId);
 await assert.rejects(checkProgramManifestBindings(extended),/ENOENT|Placement packet membership/,'Registration alone cannot manufacture a source-reviewed canonical degree or extend an existing reviewed packet');
 assert(!('ready' in resolveProgramManifest(extended,entry.modelId)));assert(Object.isFrozen(resolveProgramManifest(extended,entry.modelId).sourceRefs.degree));
});

test('cross-school, cross-catalog, traversal and all accidental identity collisions fail closed',()=>{
 for(const mutate of [
  entry=>entry.schoolId='wgu',entry=>entry.modelId='curriculum-wgu-bsba-test',entry=>entry.routeIds=['wgu-bsba-test'],
  entry=>entry.programPath='content/pathway-kits/wgu/programs/'+entry.slug+'.json',entry=>entry.outputPath='content/curricula/wgu-test.json',
  entry=>entry.sourceRefs.degree.label='A different receiving catalog',entry=>entry.sourceRefs.degree.capture='content/source-captures/../../secrets.txt',
  entry=>entry.pricing.comparison.catalogIdentity.sourceUrl='https://www.example.edu/unrelated-degree',
  entry=>entry.pricing.comparison.modelId='curriculum-tesu-bsba-accounting',entry=>entry.metadataBasis.degreePath='/a-different-degree',
  entry=>entry.modelId=document.programs[0].modelId,entry=>entry.routeIds=document.programs[0].routeIds,
  entry=>entry.outputPath=document.programs[0].outputPath,entry=>entry.programPath=document.programs[0].programPath,
  entry=>entry.ready=true,entry=>entry.publicationAuthority='manifest-approved',
 ]){const entry=candidate();mutate(entry);assert.throws(()=>createProgramManifestRegistry([withEntry(entry)]));}
 const reserved=clone(document);reserved.legacyIdentities[0].modelId=reserved.programs[0].modelId;assert.throws(()=>createProgramManifestRegistry([reserved]),/Legacy identity/);
});

test('same-school grouped output must be declared, retaining distinct model and route identities',()=>{
 const entry=candidate(),grouped=clone(document);entry.outputPath=grouped.programs[0].outputPath;entry.outputGroup=grouped.programs[0].outputGroup='tesu-reviewed-group';grouped.programs.push(entry);
 const groupedRegistry=createProgramManifestRegistry([grouped]);assert.equal(groupedRegistry.programs.length,document.programs.length+1);
 entry.creditSystem='quarter';assert.throws(()=>createProgramManifestRegistry([grouped]),/Output path collision/);
});

test('canonical source, units, modalities, pricing dates, major requirements and prerequisite holds cannot drift',async()=>{
 for(const mutate of [
  entry=>entry.sourceRefs.degree.sourceSha256='a'.repeat(64),
  entry=>{entry.sourceRefs.degree.sourceUrl='https://tesu.smartcatalogiq.com/current/unrelated';entry.pricing.comparison.catalogIdentity=clone(entry.sourceRefs.degree);},
  entry=>{entry.catalog='A different catalog';entry.sourceRefs.degree.label=entry.catalog;entry.pricing.comparison.catalogIdentity=clone(entry.sourceRefs.degree);},
  entry=>entry.modalities=['campus'],entry=>entry.creditSystem='quarter',
  entry=>entry.pricing.comparison.pricingSourceCheckedOn='2026-11-26',
  entry=>entry.curriculum.majorRequirements[0].credits=6,
  entry=>entry.curriculum.constraints.upperGroupMinimums[0].credits=9,
  entry=>entry.context.fitReviewIds=[],
  entry=>entry.authoring.courseBindings[0].source.url='https://tesu.smartcatalogiq.com/current/unrelated-course',
 ]){const changed=clone(document);mutate(changed.programs.find(entry=>entry.slug==='bsba-human-resources-organizational-management'));await assert.rejects(async()=>checkProgramManifestBindings(createProgramManifestRegistry([changed])));}
 const marketing=resolveProgramManifest(registry,'tesu-bsba-marketing');
 assert(marketing.curriculum.constraints.unresolved.some(item=>item.id==='tesu-marketing-mar3060-formal-prerequisite'&&item.status==='needs-research'));
 assert(marketing.curriculum.majorRequirements.find(row=>row.code==='MKT-4410').unresolvedPrerequisiteCodes.includes('MAR-3060'));
 const publication=JSON.parse(await readFile(new URL('../dist/data/publication-index.json',import.meta.url),'utf8'));
 assert(!JSON.stringify(publication).includes('curriculum-tesu-bsba-marketing'),'Reviewed authoring status does not publish the held Marketing degree');
});

test('binding cohorts use reviewed IDs independently of dates and keep source identities unchanged',()=>{
 const a=business(),b=candidate();b.authoringReview.reviewedOn='2026-12-05';
 for(const entry of [a,b]){entry.pricing.rateIds=['tesu-explicit-reviewed-rate'];entry.context.fitReviewIds=['tesu-explicit-reviewed-fit'];entry.context.requirementReviewIds=['tesu-explicit-reviewed-requirements'];}
 const before=JSON.stringify([a,b]);
 for(const [kind,expected]of [['rate','tesu-explicit-reviewed-rate'],['fit','tesu-explicit-reviewed-fit'],['requirements','tesu-explicit-reviewed-requirements']]){
  const groups=groupProgramManifestBindings([a,b],{kind});assert.equal(groups.length,1);assert.equal(groups[0].id,expected);assert.deepEqual(groups[0].programs.map(entry=>entry.modelId),[a.modelId,b.modelId]);assert.deepEqual(groups[0].programs.map(entry=>entry.authoringReview.reviewedOn),['2026-11-26','2026-12-05']);assert(Object.isFrozen(groups[0].programs[0].sourceRefs.degree));
 }
 assert.equal(JSON.stringify([a,b]),before,'Grouping neither mutates nor refreshes source-bound definitions');
 for(const patch of [{schoolId:'wgu'},{catalog:'A later catalog'},{creditSystem:'quarter'},{totalCredits:121},{modalities:['campus']},{level:'master'}])assert.throws(()=>groupProgramManifestBindings([a,{...b,...patch}],{kind:'rate'}),/cannot cross/);
 assert.throws(()=>groupProgramManifestBindings([a,a],{kind:'fit'}),/repeat a model/);
 assert.throws(()=>groupProgramManifestBindings([a],{kind:'unknown'}),/binding kind/);
});

test('an explicitly unpriced draft outline can join a stage without receiving estimates, approvals or publication',async()=>{
 const entry=candidate();entry.stages=['outline'];entry.authoringReview.status='draft';entry.pricing={rateIds:[],comparison:null,unavailableReason:'No exact reviewed price profile for this outline.'};entry.context={fitReviewIds:[],requirementReviewIds:[]};delete entry.placementReview;delete entry.placementBasis;
 const extended=createProgramManifestRegistry([withEntry(entry)]),outline=resolveProgramManifest(extended,entry.modelId);
 assert(selectProgramManifests(extended,{stage:'outline'}).includes(outline));
 for(const kind of ['rate','fit','requirements','placements'])assert.deepEqual(groupProgramManifestBindings([outline],{kind}),[]);
 assert.equal(outline.authoringReview.status,'draft');assert.equal(outline.publicationAuthority,'existing-academic-gates');for(const field of ['ready','verified','published'])assert(!Object.hasOwn(outline,field));
 await assert.rejects(checkProgramManifestBindings(extended),/ENOENT/,'An unpriced registration cannot invent its missing canonical model or catalog identity');
 for(const mutate of [value=>value.pricing.comparison={modelId:entry.modelId},value=>delete value.pricing.unavailableReason,value=>value.stages.push('business-metadata')]){const changed=clone(entry);mutate(changed);assert.throws(()=>createProgramManifestRegistry([withEntry(changed)]));}
});

test('placement cohorts retain exact packets independently of authoring dates and reject substituted references',async()=>{
 const groups=groupProgramManifestBindings(registry.programs,{kind:'placements'}),old=groups.find(group=>group.review.checkedOn==='2026-11-26');assert.equal(old.programs.length,8);assert(old.programs.some(entry=>entry.authoringReview.reviewedOn==='2026-11-18'),'A later placement review cannot rewrite the original degree-source review date');
 const a=business(),b=candidate();b.placementReview.sha256='0'.repeat(64);assert.throws(()=>groupProgramManifestBindings([a,b],{kind:'placements'}),/different retained packets/);
 for(const mutate of [value=>value.placementReview.sha256='0'.repeat(64),value=>value.placementReview.checkedOn='2026-11-27',value=>value.placementReview.path='content/pathway-kits/tesu/course-placements-review-2026-11-27.json']){const changed=clone(document);mutate(changed.programs[0]);await assert.rejects(async()=>checkProgramManifestBindings(createProgramManifestRegistry([changed])));}
});
