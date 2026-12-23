const test=require('node:test'),assert=require('node:assert/strict'),Catalog=require('./dist/program-catalog.js');
const clone=value=>JSON.parse(JSON.stringify(value));
const model=id=>({id,school:'Example University',title:'Business B.S.',totalCredits:3,creditSystem:'semester',institutionMinCredits:0,sources:[{id:'degree',url:'https://example.edu/business/'}],requirements:[{id:'composition',title:'Composition',code:'ENG101',credits:3,category:'general',options:[{id:'university-english',provider:'University',code:'ENG101',title:'Composition',credits:3,evidence:'published',sourceIds:['degree']}]}]});
const index={version:1,checkedOn:'2026-11-09',models:[{id:'business-online',path:'data/curricula/example.json',routeIds:['official-business','old-business'],school:'Example University',status:'reviewed',coverage:'partial',modalities:['online']},{id:'pending-business',path:'data/curricula/pending.json',routeIds:['pending-degree'],school:'Example University',status:'pending-review'}]};
const base={pathways:[{id:'official-business',school:'Example University',title:'Business',modalities:[]},{id:'old-business',school:'Example University',title:'Business old',modalities:['online']},{id:'pending-degree',school:'Example University',title:'Pending',modalities:[]},{id:'another-degree',school:'Example University',title:'Another Business',modalities:[]}]};
function fetcher(files){const calls=[];const fn=async path=>{calls.push(path);return path in files?{ok:true,status:200,json:async()=>clone(files[path])}:{ok:false,status:404};};fn.calls=calls;return fn;}
test('only exact reviewed routes acquire curricula and sourced format metadata',()=>{const before=JSON.stringify(base),c=Catalog.attachRegistry(base,index);assert.equal(JSON.stringify(base),before);assert.equal(c.pathways[0].modelId,'business-online');assert.deepEqual(c.pathways[0].modalities,['online']);assert.equal(c.pathways[1].modelId,'business-online');assert.equal(c.pathways[2].modelId,undefined);assert.equal(c.pathways[3].modelId,undefined);assert.equal(c.curriculumRegistry.modelCount,1);});
test('registry rejects cross-school or conflicting existing curriculum attachment',()=>{assert.throws(()=>Catalog.attachRegistry({...base,pathways:[{...base.pathways[0],school:'Another University'}]},index),/different school/);assert.throws(()=>Catalog.attachRegistry({...base,pathways:[{...base.pathways[0],modelId:'saved-working-model'}]},index),/replace an existing/);});
test('registry paths and duplicate assignments cannot activate arbitrary data',()=>{for(const path of['https://outside.edu/model.json','data/../secrets.json','data//model.json','data/model.json?x=1'])assert.throws(()=>Catalog.validateRegistry({...index,models:[{...index.models[0],path}]}),/invalid/);assert.throws(()=>Catalog.validateRegistry({...index,models:[index.models[0],{...index.models[0],id:'other',routeIds:['official-business']}]}),/more than one/);});
test('targeted lazy loading deduplicates a school pack and preserves payload models',async()=>{const pack={models:[model('business-online'),model('business-campus')]},i={...index,models:[index.models[0],{...index.models[0],id:'business-campus',routeIds:['campus-business']}]},f=fetcher({'data/curriculum-registry.json':i,'data/curricula/example.json':pack});const models=await Catalog.loadModels(['official-business','business-online','campus-business'],{fetcher:f,includeLegacy:false});assert.deepEqual(models.map(m=>m.id),['business-online','business-campus']);assert.equal(f.calls.filter(path=>path==='data/curricula/example.json').length,1);assert.equal(pack.models[0].id,'business-online');});
test('all four established curricula remain available with a missing optional registry',async()=>{const files=Object.fromEntries(Catalog.modelFiles.map(path=>[path,require('./dist/'+path)])),f=fetcher(files),models=await Catalog.loadModels([],{fetcher:f});assert.equal(models.length,4);assert(models.some(m=>m.id==='liberty-criminal-justice-online'));const attached=await Catalog.loadIndex(base,{fetcher:f});assert.equal(attached.curriculumRegistry.available,false);assert.equal(attached.pathways,base.pathways);await assert.rejects(Catalog.loadIndex(base,{fetcher:f,required:true}),/Could not load/);});
test('a curriculum with an incomplete ledger or unsupported evidence never loads',async()=>{const invalid=model('business-online');invalid.totalCredits=120;const f=fetcher({'data/curricula/example.json':invalid});await assert.rejects(Catalog.loadModels(['business-online'],{fetcher:f,index,includeLegacy:false}),/do not add up/);const bad=model('business-online');bad.requirements[0].options[0].sourceIds=['unknown-source'];assert.throws(()=>Catalog.validateModel(bad,index.models[0]),/valid evidence/);assert.throws(()=>Catalog.validateModel(model('different-id'),index.models[0]),/does not match/);});
test('catalog loading attaches reviewed curricula and route loading reuses the registry',async()=>{const f=fetcher({'data/program-catalog.json':{version:1,programs:[],sources:[]},'data/curriculum-registry.json':index,'data/curricula/example.json':model('business-online')});const c=await Catalog.load(base,{fetcher:f});const models=await Catalog.modelsForRoutes(c.pathways,{fetcher:f,includeLegacy:false});assert.equal(c.pathways[0].modelId,'business-online');assert.equal(models.length,1);assert.equal(f.calls.filter(path=>path==='data/curriculum-registry.json').length,1);});

test('registry cannot change established models or accept invalid credit metadata',()=>{
 assert.throws(()=>Catalog.validateRegistry({...index,models:[{...index.models[0],id:'tesu-general-management'}]}),/established/);
 for(const patch of [{routeIds:[]},{routeIds:['official-business','official-business']},{degreeCredits:-3},{creditUnit:'hours'},{modalities:'online'}])assert.throws(()=>Catalog.validateRegistry({...index,models:[{...index.models[0],...patch}]}),/invalid/);
 const route={id:'official-business',school:'Example University',title:'Different degree',level:'bachelor',modalities:['online'],url:'https://example.edu/business/'};
 assert.throws(()=>Catalog.attachRegistry(base,{...index,routes:[route]}),/degree identity/);
});

test('receiving awards keep source credits separate and require explicit valid units and conversion evidence',()=>{
 const m=model('business-online'),option=m.requirements[0].options[0];
 option.sourceCredits=4;option.sourceCreditSystem='semester';assert.equal(Catalog.validateModel(m,index.models[0]).requirements[0].options[0].credits,3);
 for(const patch of [{sourceCredits:NaN},{sourceCreditSystem:'hours'},{creditSystem:'quarter'},{sourceCredits:undefined}]){const broken=clone(m);Object.assign(broken.requirements[0].options[0],patch);assert.throws(()=>Catalog.validateModel(broken,index.models[0]),/valid evidence/);}
 const converted=clone(m);converted.creditConversions=[{from:'semester',to:'competency-unit',ratio:1,sourceIds:['unknown']}];assert.throws(()=>Catalog.validateModel(converted,index.models[0]),/conversion/);
 const mismatch={...index.models[0],degreeCredits:4};assert.throws(()=>Catalog.validateModel(m,mismatch),/does not match/);
 for(const patch of [{sources:[]},{creditSystem:'hours'},{institutionMinCredits:-1},{upperMinCredits:4}])assert.throws(()=>Catalog.validateModel({...m,...patch},index.models[0]));
 const empty=clone(m);empty.requirements[0].options=[];assert.throws(()=>Catalog.validateModel(empty,index.models[0]),/allocations/);
 empty.requirements[0].researchGap=true;assert.equal(Catalog.validateModel(empty,index.models[0]).requirements.length,1);
});

function discovery(programId='official-business',requirementsHash='b'.repeat(64)){
 const id='source-curriculum-'+requirementsHash.slice(0,32),m=model(id),url=m.sources[0].url;
 return {version:1,status:'ready',programId,model:m,route:{id:programId+'-source-'+requirementsHash.slice(0,16),parentId:programId,modelId:id,school:m.school,title:m.title,level:'bachelor',modalities:['online'],url},source:{url,hash:'a'.repeat(64),requirementsHash,algorithm:'sha256',checkedOn:'2026-11-09',reviewStatus:'automated-public-source'}};
}

test('ready imports bind the exact parent, requirement revision, route and university source',()=>{
 const good=discovery();assert.equal(Catalog.validateDiscovery(good).source.requirementsHash,good.source.requirementsHash);
 for(const change of [d=>d.source.hash='_'.repeat(64),d=>d.source.requirementsHash='g'.repeat(64),d=>d.route.id='another-degree',d=>d.route.parentId='another-degree',d=>d.route.modelId='another-model',d=>d.route.school='Another University',d=>d.route.title='Another degree',d=>d.route.url='https://elsewhere.edu/',d=>d.source.checkedOn='2026-02-30',d=>d.model.sources[0].url='https://elsewhere.edu/',d=>d.route.modalities='online']){const bad=clone(good);change(bad);assert.throws(()=>Catalog.validateDiscovery(bad));}
});

test('saved imports round trip with immutable versions, exact parent choices and lazy runtime loading',async()=>{
 const result=discovery(),state={profile:{name:'Test'},sourceCurricula:[]},saved=Catalog.rememberDiscovery(state,result),before=JSON.stringify(base);
 assert.equal(state.sourceCurricula.length,0);assert.equal(saved.sourceCurricula[0].source.algorithm,'sha256');assert.equal(Catalog.sourceModels(saved)[0].id,result.model.id);
 const nextVersion=discovery('official-business','c'.repeat(64)),revised=Catalog.rememberDiscovery(saved,nextVersion);assert.equal(Catalog.sourceModels(revised).length,2);
 const attached=Catalog.attachSourceCurricula(base,revised);assert.equal(JSON.stringify(base),before);assert.deepEqual(attached.pathways[0].planningVariants,[result.route.id,nextVersion.route.id]);
 assert.equal(attached.pathways.find(route=>route.id===result.route.id).planningVariants,undefined);
 const loaded=await Catalog.loadModels([result.model.id],{index:{version:1,models:[]},includeLegacy:false});assert.equal(loaded[0].id,result.model.id);
 assert.equal(Catalog.attachSourceCurricula(base,{sourceCurricula:[discovery('unlisted-degree')]}).pathways.length,base.pathways.length);
 assert.equal(Catalog.sourceModels({sourceCurricula:[...saved.sourceCurricula,...saved.sourceCurricula]}).length,1);
 const oversized={...state,sheet:{notes:{private:'x'.repeat(480000)}}};
 assert.throws(()=>Catalog.rememberDiscovery(oversized,result),/too large for an account copy/);
 assert.equal(oversized.sourceCurricula.length,0,'a size failure must preserve the original workspace');
 const collision={pathways:[...base.pathways,{...result.route,modelId:'established-model'}]};assert.equal(Catalog.attachSourceCurricula(collision,saved).pathways.at(-1).modelId,'established-model');
});

test('discovery validates selection responses and permits retry after a temporary failure',async()=>{
 const good=discovery(),route=base.pathways[0],path='api/curriculum?program=official-business';let calls=0;
 const f=async()=>({ok:true,json:async()=>++calls===1?{status:'needs-audit',programId:route.id,reason:'Try again'}:clone(good)});
 assert.equal((await Catalog.discover(route,{fetcher:f})).status,'needs-audit');assert.equal((await Catalog.discover(route,{fetcher:f})).status,'ready');assert.equal(calls,2);
 await Catalog.discover(route,{fetcher:f});assert.equal(calls,2);await Catalog.discover(route,{fetcher:f,force:true});assert.equal(calls,3);
 const other=fetcher({[path]:{...good,programId:'another-degree'}});assert.equal((await Catalog.discover(route,{fetcher:other})).status,'needs-audit');
 const variants={status:'choose-variant',programId:route.id,source:{url:'https://example.edu/business/'},variants:[{id:'d'.repeat(16),title:'Business online',modalities:['online'],url:'https://example.edu/business/online/'}]},vf=fetcher({[path]:variants});assert.equal((await Catalog.discover(route,{fetcher:vf})).status,'choose-variant');
 const bad=clone(variants);bad.variants[0].url='https://different.edu/';assert.equal((await Catalog.discover(route,{fetcher:fetcher({[path]:bad})})).status,'needs-audit');
 await assert.rejects(Catalog.discover(route,{fetcher:f,variant:'https://evil.test'}),/university-provided/);
});

test('compiled ledgers retain conditional borrowed awards and admit only exact source-reviewed placements',async()=>{
 const {assertTESUCurrentPlacementInventory,TESU_CURRENT_PLACEMENT_ROSTER,TESU_PLACEMENT_COUNTS,TESU_ADDITIONAL_PLACEMENT_COUNTS}=await import('./test-support/tesu-placement-inventory.mjs');
 const {parsePlacement}=await import('./scripts/pathway-factory/lib.mjs');
 const fs=require('node:fs'),{createHash}=require('node:crypto'),registry=require('./dist/data/curriculum-registry.json'),packs=new Map(),tesuRuntimeModels=[];let borrowed=0,residentialReviewedElectives=0,interdisciplinaryReviewedElectives=0,tesuReviewedPlacements=0,tesuAdditionalPlacements=0,tesuDecemberPlacements=0;
 const scopedStudy=require('./content/research-batches/liberty-human-services-psyc316-reviewed-2026-11-29.json');let scopedStudyPlacements=0;
 const snhuSportId='curriculum-snhu-bs-sport-management',snhuElectiveCodes=new Set();
 function reviewedSNHUSportElective(model,requirement,option){
  const placement=option.degreePlacementEvidence;
  if(model.id!==snhuSportId||option.evidence!=='published')return false;
  assert.equal(requirement.freeElective,true);
  assert.equal(requirement.excludeAlreadyUsed,true);
  assert.equal(option.receivingCode,requirement.code);
  assert.equal(option.credits,requirement.credits);
  assert.deepEqual([placement?.modelId,placement?.requirementId,placement?.catalogYear,placement?.modality,placement?.placementType],
    [model.id,requirement.id,'2026-2027','online','free-elective']);
  assert.deepEqual([placement.receivingCode,placement.credits,placement.creditSystem],[requirement.code,requirement.credits,'semester']);
  const award=model.sources.find(source=>source.id.startsWith('snhu-cpl-experience-')&&option.sourceIds.includes(source.id));
  assert(award?.capture&&new URL(award.url).hostname==='snhu.kuali.co');
  assert(fs.readFileSync(award.capture,'utf8').includes(requirement.code),'The exact SNHU course is named in the receiving-school award');
  assert(placement.sourceIds.includes('snhu-fall-2026-bs-sport-management'));
  assert(placement.sourceIds.every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
  snhuElectiveCodes.add(requirement.code);
  return true;
 }
 const snhuBusiness=require('./content/pathway-kits/snhu/programs/bs-business-administration.json');
 const snhuBusinessAwards=require('./content/pathway-kits/snhu/equivalencies.json').equivalencies;
 const snhuBusinessPlacements=new Map();
 for(const requirement of snhuBusiness.requirements){
  for(const placement of requirement.optionRows.map(parsePlacement).filter(item=>item.mode==='snhu-business-reviewed-free')){
   const row=snhuBusinessAwards.find(entry=>entry.id===placement.row);
   snhuBusinessPlacements.set([requirement.id,row.provider,row.code].join('|'),row);
  }
 }
 function reviewedSNHUBusinessElective(model,requirement,option){
  if(model.id!==snhuBusiness.modelId||option.evidence!=='published')return false;
  const key=[requirement.id,option.provider,option.code].join('|'),row=snhuBusinessPlacements.get(key);
  assert(row,key);
  const placement=option.degreePlacementEvidence;
  assert.equal(requirement.freeElective,true);
  assert.equal(requirement.excludeAlreadyUsed,true);
  assert.equal(option.evidenceType,'official-receiving-school-equivalency');
  assert.equal(option.receivingCode,row.receivingCode);
  assert.equal(option.credits,requirement.credits);
  assert.deepEqual([placement?.modelId,placement?.requirementId,placement?.catalogYear,placement?.modality,placement?.placementType],
    [model.id,requirement.id,'2026-2027','online','free-elective']);
  assert.deepEqual([placement.receivingCode,placement.credits,placement.creditSystem],[row.receivingCode,3,'semester']);
  const award=model.sources.find(source=>source.id===row.sourceIds[0]);
  assert(award?.capture&&new URL(award.url).hostname==='snhu.kuali.co');
  const capture=fs.readFileSync(award.capture,'utf8');
  assert.equal(createHash('sha256').update(capture).digest('hex'),award.captureSha256);
  assert(JSON.parse(capture).rulesAchievementCriteria.includes(row.receivingCode+'</a>'));
  assert(placement.sourceIds.includes('snhu-catalog-fall-2026-bs-business-administration'));
  assert(placement.sourceIds.includes(award.id));
  assert(placement.sourceIds.every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
  snhuBusinessPlacements.delete(key);
  return true;
 }
 const snhuUndergradSlugs=['ba-psychology','bs-information-technologies','bs-healthcare-administration','bs-criminal-justice','bs-accounting','bs-finance','bs-marketing','bs-human-resource-management','bs-operations-management','bs-cybersecurity','bs-computer-science','bs-data-analytics','ba-communication','ba-english','ba-human-services','ba-sociology','ba-history','bs-health-sciences'];
 const snhuUndergradPlacements=new Map();
 const snhuUndergradModelIds=new Set();
 for(const slug of snhuUndergradSlugs){
  const prog=require('./content/pathway-kits/snhu/programs/'+slug+'.json');
  snhuUndergradModelIds.add(prog.modelId);
  for(const requirement of prog.requirements){
   for(const placement of requirement.optionRows.map(parsePlacement).filter(item=>item.mode==='snhu-undergrad-reviewed-free')){
    const row=snhuBusinessAwards.find(entry=>entry.id===placement.row);
    snhuUndergradPlacements.set([prog.modelId,requirement.id,row.provider,row.code].join('|'),{row,slug});
   }
  }
 }
 function reviewedSNHUUndergradElective(model,requirement,option){
  if(!snhuUndergradModelIds.has(model.id)||option.evidence!=='published')return false;
  const key=[model.id,requirement.id,option.provider,option.code].join('|'),entry=snhuUndergradPlacements.get(key);
  assert(entry,key);
  const {row,slug}=entry,placement=option.degreePlacementEvidence;
  assert.equal(requirement.freeElective,true);
  assert.equal(requirement.excludeAlreadyUsed,true);
  assert.equal(option.evidenceType,'official-receiving-school-equivalency');
  assert.equal(placement.placementType,'free-elective');
  assert.equal(placement.receivingCode,row.receivingCode);
  const award=model.sources.find(source=>source.id===row.sourceIds[0]);
  assert(award?.capture&&award.captureSha256);
  const capture=fs.readFileSync(award.capture,'utf8');
  assert.equal(createHash('sha256').update(capture).digest('hex'),award.captureSha256);
  assert(placement.sourceIds.includes('snhu-catalog-fall-2026-'+slug));
  assert(placement.sourceIds.includes(award.id));
  assert(placement.sourceIds.every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
  snhuUndergradPlacements.delete(key);
  return true;
 }
 function reviewedPurdueGlobalElective(model,requirement,option){
  if(!model.id.startsWith('curriculum-purdue-global-bs-')||option.mappingReviewId!=='purdue-global-credit-by-exam-review-2026-12-10')return false;
  const placement=option.degreePlacementEvidence;
  assert.equal(option.evidence,'published');assert.equal(option.evidenceType,'official-receiving-school-equivalency');
  assert(['CLEP','DSST'].includes(option.provider));
  assert.equal(requirement.freeElective,true);assert.equal(option.credits,requirement.credits);
  assert.deepEqual([placement?.modelId,placement?.requirementId,placement?.catalogYear,placement?.modality,placement?.placementType,placement?.creditSystem],
    [model.id,requirement.id,'2026-2027','online','free-elective','quarter']);
  assert.equal(placement.receivingCode,option.receivingCode);
  assert(option.sourceIds.includes('pg-credit-by-exam-crosswalk'),'The exact exam is listed on Purdue Global’s own credit-by-exam chart');
  assert(placement.sourceIds.every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
  return true;
 }
 function reviewedScopedStudy(m,req,option){
  const target=scopedStudy.targets.find(target=>target.mappingReviewId===option.mappingReviewId);if(!target)return false;
  const identity=scopedStudy.identities.find(row=>row.id===target.identityId),award=scopedStudy.awards.find(row=>row.id===target.awardId),placement=scopedStudy.placements.find(row=>row.id===target.placementId);
  assert.equal(m.id,placement.modelId);assert.equal(m.id,'curriculum-liberty-human-services-bs-online');assert.equal(m.school,'Liberty University');assert.equal(m.catalogYear,award.catalogYear);assert.equal(m.format,award.format);assert.equal(req.id,placement.requirementId);assert.equal(req.category,'major');assert.equal(req.minimumGrade,'C');
  assert.equal(option.id,target.newOptionId);assert.equal(option.reviewedTargetId,target.id);assert.equal(option.reviewedSharedProofSha256,scopedStudy.sharedProofSha256);assert.equal(option.provider,identity.provider);assert.equal(option.code,identity.aceId);assert.equal(option.sourceCredits,identity.sourceCredits);assert.equal(option.sourceCreditSystem,identity.sourceCreditSystem);assert.equal(String(option.courseVersion),String(identity.aceVersion));assert.equal(option.sourceUpper,true);
  assert.equal(option.recommendationStart,identity.recommendationStart);assert.equal(option.recommendationEnd,identity.recommendationEnd);assert.equal(option.minScore,70);assert.equal(option.minimumTransferGrade,'C');assert.equal(option.receivingCode,award.receivingCode);assert.equal(option.credits,award.credits);assert.equal(option.credits,req.credits);assert.equal(option.upper,true);assert.equal(option.evidence,'published');
  assert(identity.sourceIds.every(id=>option.identitySourceIds.includes(id)&&!award.sourceIds.includes(id)));assert([...identity.sourceIds,...identity.periodSourceIds,...award.sourceIds,...placement.sourceIds].every(id=>option.sourceIds.includes(id)));
  for(const source of scopedStudy.sources){const actual=m.sources.find(row=>row.id===source.id);assert(actual);assert.equal(actual.url,source.url);assert.equal(actual.nativeReceiptSha256,source.nativeReceiptSha256);}
  assert.equal(m.reviewedBaselineChoices.optionSelections[req.id],option.id);scopedStudyPlacements++;return true;
 }
 const {cultures}=await import('./scripts/tesu-human-cultures.mjs');
 let culturePlacements=0;
 const tesuReview=require('./content/pathway-kits/tesu/course-placements-review-2026-11-26.json'),tesuAdditionalReview=require('./content/pathway-kits/tesu/course-placements-review-2026-11-27.json'),tesuDecemberReview=require('./content/pathway-kits/tesu/course-placements-review-2026-12-05.json'),tesuReviews=[...new Set(TESU_CURRENT_PLACEMENT_ROSTER.map(entry=>entry.placementReview.path))].map(path=>JSON.parse(fs.readFileSync(path))),tesuModels=new Map(tesuReviews.flatMap(review=>review.models).map(model=>[model.modelId,model])),placementKey=(modelId,requirementId,optionId)=>JSON.stringify([modelId,requirementId,optionId]),tesuPlacements=new Map(tesuReviews.flatMap(review=>review.placements).map(placement=>[placementKey(placement.modelId,placement.requirementId,placement.optionId),placement]));
 assert.equal(tesuReview.id,'tesu-exact-course-placements-2026-11-26');assert.equal(tesuReview.courseEligibilityReviewId,'tesu-exact-course-eligibility-2026-11-26');assert.equal(tesuReview.providerApprovalStatusChanged,false);assert.equal(tesuReview.residencyCreditAwarded,0);assert.equal(tesuReview.placements.length,1297);assert.deepEqual(tesuReview.models.map(model=>model.modelId).sort(),Object.keys(TESU_PLACEMENT_COUNTS).sort());
 assert.equal(tesuAdditionalReview.id,'tesu-exact-course-placements-2026-11-27');assert.equal(tesuAdditionalReview.checkedOn,'2026-11-27');assert.equal(tesuAdditionalReview.courseEligibilityReviewId,tesuReview.courseEligibilityReviewId);assert.equal(tesuAdditionalReview.providerApprovalStatusChanged,false);assert.equal(tesuAdditionalReview.residencyCreditAwarded,0);assert.equal(tesuAdditionalReview.placements.length,202);assert.deepEqual(tesuAdditionalReview.models.map(model=>model.modelId).sort(),Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS).sort());assert.equal(new Map(tesuReviews.slice(0,2).flatMap(review=>review.placements).map(placement=>[placementKey(placement.modelId,placement.requirementId,placement.optionId),placement])).size,1297+202);
 assert.equal(tesuDecemberReview.id,'tesu-exact-course-placements-2026-12-05');assert.equal(tesuDecemberReview.checkedOn,'2026-12-05');assert.equal(tesuDecemberReview.courseEligibilityReviewId,tesuReview.courseEligibilityReviewId);assert.equal(tesuDecemberReview.providerApprovalStatusChanged,false);assert.equal(tesuDecemberReview.residencyCreditAwarded,0);assert.equal(tesuDecemberReview.placements.length,103);assert.deepEqual(tesuDecemberReview.models.map(scope=>scope.modelId),['curriculum-tesu-bs-international-business']);assert.equal(tesuPlacements.size,tesuReviews.reduce((sum,review)=>sum+review.placements.length,0));
 tesuReviews.push(cultures);
 for(const placement of cultures.placements)tesuPlacements.set(placementKey(placement.modelId,placement.requirementId,placement.optionId),placement);
 for(const review of tesuReviews)for(const source of review.sources){assert.equal(source.kind,'university');const body=fs.readFileSync(source.capture,'utf8'),hash=createHash('sha256').update(body).digest('hex');assert.equal(hash,source.sha256);assert.equal(hash,review.sourceHashes[source.id]);}
 function reviewedTESUPlacement(m,req,option){
  const review=tesuReviews.find(review=>review.id===option.coursePlacementReviewId);if(!review)return false;
  assert(review.models.some(scope=>scope.modelId===m.id),'A historical or new TESU review cannot be used for another degree cohort');
  const scope=tesuModels.get(m.id),placement=tesuPlacements.get(placementKey(m.id,req.id,option.id));assert(scope&&placement,m.id+' '+req.id+' needs its exact source-reviewed placement');
  assert.equal(m.school,tesuReview.schoolName);assert.equal(m.format,'Online');assert.equal(m.level,'bachelor');assert.equal(m.totalCredits,120);assert.equal(m.catalog,scope.catalog);assert.equal(option.evidence,'published');assert.equal(option.provider,'Sophia');assert.equal(option.code,placement.providerCourseCode);assert.equal(option.courseVersion,placement.courseVersion);assert.equal(option.receivingCode,placement.receivingCode);assert.equal(option.credits,placement.credits);assert.equal(option.credits,req.credits);assert.equal(option.creditSystem,placement.creditSystem);assert.equal(option.creditSystem,'semester');assert.equal(option.creditOrigin,'alternative');assert.equal(option.upper,placement.receivingUpper);assert.notEqual(req.institutionalOnly,true);
  const eligibility=option.courseEligibilityResolution,map=option.mappingEvidence,degree=option.degreePlacementEvidence;
  assert.equal(eligibility.status,'resolved');assert.equal(eligibility.reviewId,tesuReview.courseEligibilityReviewId);assert.equal(eligibility.targetCatalog,m.catalog);assert.equal(eligibility.providerCourseCode,option.code);assert.equal(eligibility.receivingCode,option.receivingCode);assert.equal(eligibility.courseVersion,option.courseVersion);assert.equal(eligibility.individualApproval,false);assert.equal(eligibility.providerApprovalStatusUnchanged,true);assert.equal(option.sourceCredits,eligibility.sourceCredits);assert.equal(option.sourceCreditSystem,eligibility.sourceCreditSystem);assert(option.sourceCredits>0);assert(option.identitySourceIds.length>0);
  assert.equal(map.claimOrigin,'receiving-institution-submitted');assert.equal(map.schoolName,m.school);assert.equal(map.catalogYear,eligibility.catalogYear);assert.equal(map.providerCourseCode,option.code);assert.equal(map.receivingCode,option.receivingCode);assert.equal(map.credits,option.credits);assert.equal(map.individualApproval,false);assert.notEqual(option.individualApproval,true);
  assert.equal(degree.modelId,m.id);assert.equal(degree.requirementId,req.id);assert.equal(degree.modality,'online');assert.equal(degree.receivingCode,option.receivingCode);assert.equal(degree.credits,placement.credits);assert.equal(degree.creditSystem,'semester');assert(placement.sourceIds.every(id=>degree.sourceIds.includes(id)));assert([...option.sourceIds,...option.identitySourceIds,...degree.sourceIds,...eligibility.sourceIds].every(id=>m.sources.some(source=>source.id===id)));
  if(placement.placementType==='elective'){assert.equal(req.freeElective,true);assert.equal(req.excludeAlreadyUsed,true);assert(scope.freeRequirementIds.includes(req.id));assert.equal(option.placementType,'elective');}
  else if(placement.placementType==='exact-course')assert.equal(req.code,option.receivingCode);
  else if(review.id===cultures.id){
   assert.equal(placement.placementType,'general-category');assert.equal(req.group,'human-cultures');
   assert.equal(option.allocationType,'general-category');assert.equal(req.code,placement.featuredCode);
   assert.equal(option.receivingCode,placement.receivingCode);culturePlacements++;
  }
  else if(placement.placementType==='general-category'){assert(scope.scientificRequirementIds.includes(req.id));assert(scope.scientificPermittedReceivingCodes.includes(option.receivingCode));assert.equal(option.allocationType,'general-category');}
  else{assert.equal(placement.placementType,'liberal-arts-area');assert.equal(req.liberalArtsAllocation,true);assert.equal(option.allocationType,'liberal-arts-area');}
  if(review.id===tesuReview.id)tesuReviewedPlacements++;else if(review.id===tesuAdditionalReview.id)tesuAdditionalPlacements++;else if(review.id===tesuDecemberReview.id){assert.equal(m.id,'curriculum-tesu-bs-international-business');assert.equal(scope.degreeSourceId,'tesu-bs-international-business-current-2026-12-05');assert.equal(m.institutionMinCredits,15);assert.equal(m.externalMaxCredits,105);assert.equal(m.alternativeMaxCredits,90);tesuDecemberPlacements++;}return true;
 }
 const cognates=require('./content/curricula/snapshots/liberty/psychology-cognates-reviewed-2026-11-27.json'),sharedBundle=require('./content/reuse/liberty-undergraduate-awards.json'),cognateElectiveCounts={};
 function reviewedCognateElective(m,req,option){
  assert.equal(cognates.id,'liberty-psychology-cognates-2026-11-27');assert.equal(cognates.personalAwardsCreated,0);assert.equal(cognates.waiversAssumed,0);
  const scope=cognates.programs.find(program=>program.modelId===m.id);assert(scope,'The new cognate placement must have its own reviewed degree scope');
  assert.equal(option.categoryPlacementReviewId,cognates.id);assert.equal(option.mappingReviewId,sharedBundle.id);assert.equal(option.sharedAwardProvenance,undefined,'The old bundle program approval cannot be inherited');
  const course=sharedBundle.providerCourses.find(course=>course.provider===option.provider&&course.code===option.code&&String(course.courseVersion)===String(option.courseVersion));assert(course,'The exact provider identity is retained independently');
  const award=sharedBundle.awards.find(award=>award.providerCourseId===course.id&&award.receivingCode===option.receivingCode&&award.scope.level==='bachelor');assert(award,'The original published bachelor receiving-course award is retained independently');
  assert.equal(m.school,award.scope.school);assert.equal(m.format,'Online');assert.equal(m.level,'bachelor');assert.equal(m.catalogYear,award.scope.catalog);assert.equal(award.scope.modality,'online');assert.equal(req.freeElective,true);assert.equal(req.category,'electives');assert.equal(req.excludeAlreadyUsed,true);assert.notEqual(req.institutionalOnly,true);
  assert.equal(option.evidence,'published');assert.equal(option.receivingMapStatus,'published-shared-reviewed-award');assert.equal(option.evidenceType,'official-receiving-school-equivalency');assert.equal(option.categoryPlacementReviewed,true);assert.equal(option.credits,award.credits);assert.equal(option.credits,req.credits);assert.equal(option.creditSystem,award.creditSystem);assert.equal(option.upper,award.upper);
  assert.equal(option.providerCourseCode,course.providerCourseCode);assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(option.recommendationStart,course.recommendationStart);assert.equal(option.recommendationEnd,course.recommendationEnd);
  assert(award.sourceIds.every(id=>option.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)),'The original receiving guide remains cited on the option');
  // The old program-placement mode is replaced by the new degree source. Its
  // school-wide policy evidence remains retained unchanged at model level.
  for(const id of award.scopeSourceIds){const retained=m.sources.find(source=>source.id===id),original=sharedBundle.sources.find(source=>source.id===id);assert(retained&&original);assert.equal(retained.url,original.url);assert.equal(retained.sha256||retained.captureSha256,original.sha256||original.captureSha256);}
  assert(course.identitySourceIds.every(id=>option.identitySourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
  const canonical=require('./content/pathway-kits/liberty/programs/'+scope.slug+'.json'),row=canonical.requirements.find(row=>row.id===req.id);assert(row);
  const declared=row.optionRows.map(parsePlacement).find(placement=>placement.optionId===option.id||!placement.optionId&&placement.row&&require('./content/pathway-kits/liberty/equivalencies.json').equivalencies.some(award=>award.id===placement.row&&award.optionId===option.id));assert(declared,'The exact option belongs to this separately reviewed requirement');
  const mode=cognates.placementModes[declared.mode];assert(mode);assert(mode.unset.includes('sharedAwardProvenance'));assert.deepEqual(option.placementReview,mode.set.placementReview);assert.equal(option.placementReview.modelId,m.id);assert.equal(option.placementReview.checkedOn,cognates.checkedOn);
  const placement=option.degreePlacementEvidence;assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,m.catalogYear);assert.equal(placement.modality,'online');assert.equal(placement.placementType,'free-elective');assert.equal(placement.receivingCode,award.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,'semester');assert(placement.sourceIds.includes(scope.sourceIds[0]));assert(mode.placementEvidence.extraSourceIds.every(id=>placement.sourceIds.includes(id)));assert(placement.sourceIds.every(id=>m.sources.some(source=>source.id===id)));
  const degree=m.sources.find(source=>source.id===scope.sourceIds[0]),canonicalDegree=canonical.sources.find(source=>source.id===degree.id),body=fs.readFileSync(scope.sourceCapture,'utf8'),hash=createHash('sha256').update(body).digest('hex');assert.equal(degree.checked,'2026-11-27');assert.equal(degree.capture,scope.sourceCapture);assert.equal(hash,degree.captureSha256);assert.equal(hash,canonicalDegree.captureSha256);assert.equal(degree.scope.modelId,m.id);
  cognateElectiveCounts[m.id]=(cognateElectiveCounts[m.id]||0)+1;
 }
 const aaReview=require('./content/curricula/snapshots/liberty/associate-shared-award-scope-reviewed-2026-12-05.json'),aaSeen=new Set();
 const aaExpected=new Map([
  ...['accounting-aa-online','apologetics-aa-online','religion-aa-online'].map(slug=>[placementKey('curriculum-liberty-'+slug,'biol-101','liberty-named-study-com-sdcm-0001-biol-101'),['study-sdcm-0001-v5','SDCM-0001','BIOL 101']]),
  ...['apologetics-aa-online','religion-aa-online'].map(slug=>[placementKey('curriculum-liberty-'+slug,'hius-221','sophia-soph-0022'),['sophia-soph-0022-v4','SOPH-0022','HIUS 221']])
 ]);
 function reviewedAssociateShared(m,req,option){
  const key=placementKey(m.id,req.id,option.id),expected=aaExpected.get(key);if(!expected)return false;
  assert(!aaSeen.has(key),'Each reviewed AA placement appears exactly once');aaSeen.add(key);
  const scope=aaReview.programs.find(program=>program.modelId===m.id),provenance=option.sharedAwardProvenance;
  assert(scope&&provenance);assert.equal(aaReview.reviewStatus,'approved');assert.equal(aaReview.reviewedOn,'2026-12-05');assert.equal(scope.retainedLedgerCredits,60);
  assert.equal(m.school,'Liberty University');assert.equal(m.level,'associate');assert.equal(m.format,'Online');assert.equal(m.catalogYear,'2026-2027');assert.equal(m.totalCredits,60);assert.equal(m.creditSystem,'semester');assert.equal(req.category,'general');assert.notEqual(req.institutionalOnly,true);
  assert.equal(provenance.bundleId,sharedBundle.id);assert.equal(provenance.providerCourseId,expected[0]);assert.equal(option.mappingReviewId,sharedBundle.id);assert.equal(option.evidence,'published');assert.equal(option.receivingMapStatus,'published-shared-reviewed-award');assert.equal(option.mappingResearchClosed,true);
  const course=sharedBundle.providerCourses.find(course=>course.id===expected[0]),award=sharedBundle.awards.find(award=>award.id===provenance.awardId),rule=sharedBundle.placementRules.find(rule=>rule.id===provenance.placementRuleId);assert(course&&award&&rule);
  assert.equal(rule.kind,'exact');assert(rule.modelIds.includes(m.id));assert(rule.awardIds.includes(award.id));assert(award.scope.programIds.includes(m.id));assert.equal(award.scope.school,m.school);assert.equal(award.scope.level,m.level);assert.equal(award.scope.modality,'online');assert.equal(award.scope.catalog,m.catalogYear);assert.equal(award.providerCourseId,course.id);
  assert.equal(option.provider,course.provider);assert.equal(option.code,expected[1]);assert.equal(option.receivingCode,expected[2]);assert.equal(req.code,expected[2]);assert.equal(option.credits,req.credits);assert.equal(option.credits,award.credits);assert.equal(option.creditSystem,'semester');assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(option.courseVersion,course.courseVersion);assert.equal(option.recommendationStart,course.recommendationStart);assert.equal(option.recommendationEnd,course.recommendationEnd);assert.equal(option.upper,award.upper);
  assert([...award.sourceIds,...award.scopeSourceIds,...rule.sourceIds].every(id=>option.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
  assert(course.identitySourceIds.every(id=>option.identitySourceIds.includes(id)&&!award.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
  for(const id of [...award.sourceIds,...award.scopeSourceIds,...course.identitySourceIds]){const actual=m.sources.find(source=>source.id===id),original=sharedBundle.sources.find(source=>source.id===id);assert(actual&&original);assert.equal(actual.url,original.url);assert.equal(actual.checkedOn||actual.checked,original.checkedOn||original.checked);assert.equal(actual.sourceContentHash||actual.sha256,original.sourceContentHash||original.sha256);}
  const placement=option.degreePlacementEvidence;assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,m.catalogYear);assert.equal(placement.modality,'online');assert.equal(placement.placementType,'exact-named-requirement');assert.equal(placement.receivingCode,award.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,'semester');assert(placement.sourceIds.includes(scope.degreeSource.id));
  const source=m.sources.find(source=>source.id===scope.degreeSource.id),bytes=fs.readFileSync(scope.degreeSource.capture),meta=JSON.parse(fs.readFileSync(scope.degreeSource.capture.replace(/\.txt$/,'.json'),'utf8'));assert(source);assert.equal(source.url,scope.degreeSource.url);assert.equal(source.checked,'2026-11-20');assert.equal(createHash('sha256').update(bytes).digest('hex'),scope.degreeSource.sha256);assert.equal(meta.sha256,scope.degreeSource.sha256);assert.equal(meta.url,source.url);assert.equal(meta.status,200);assert.equal(meta.fetchedAt,scope.degreeSource.fetchedAt);
  const canonical=require('./content/pathway-kits/liberty/programs/'+scope.slug+'.json'),row=canonical.requirements.find(row=>row.id===req.id),equivalencies=require('./content/pathway-kits/liberty/equivalencies.json').equivalencies;
  const authored=row.optionRows.map(parsePlacement).map(placement=>equivalencies.find(award=>award.id===placement.row)).find(award=>award?.optionId===option.id);assert(authored&&authored.authored);assert.equal(authored.status,'published');assert.deepEqual(authored.scope.programs,[scope.slug]);assert.deepEqual(authored.scope.catalogs,['2026–2027']);assert.deepEqual(authored.scope.levels,['associate']);assert.deepEqual(authored.scope.modalities,['online']);
  assert(!option.conditions.some(text=>/quantities and recommendation windows were not established|researched for B.S. Criminal Justice|Confirm this exact receiving award applies/.test(text)));
  assert(option.conditions.some(text=>/minimum grades and duplicate learning/.test(text)));return true;
 }
 for(const entry of registry.models){if(!packs.has(entry.path))packs.set(entry.path,JSON.parse(fs.readFileSync('./dist/'+entry.path)));const payload=packs.get(entry.path),m=(payload.models||[payload]).find(m=>m.id===entry.id);Catalog.validateModel(m,entry);if(tesuModels.has(m.id))tesuRuntimeModels.push(m);for(const req of m.requirements)for(const option of req.options){const tesuPlacement=reviewedTESUPlacement(m,req,option),aaPlacement=reviewedAssociateShared(m,req,option);if(!aaPlacement&&option.provider!=='University'&&option.sourceIds.some(id=>/^liberty-.*--/.test(id))){borrowed++;assert.equal(option.evidence,'conditional');assert.match(option.mappingScope,/exact degree/);}if(option.placementType==='elective'&&!tesuPlacement){if(option.sharedAwardProvenance){
       const bundle=require('./content/reuse/liberty-undergraduate-awards.json'),award=bundle.awards.find(a=>a.id===option.sharedAwardProvenance.awardId),course=bundle.providerCourses.find(c=>c.id===option.sharedAwardProvenance.providerCourseId),rule=bundle.placementRules.find(r=>r.id===option.sharedAwardProvenance.placementRuleId);
       assert(award&&course&&rule);assert.equal(option.mappingReviewId,bundle.id);assert.equal(option.receivingMapStatus,'published-shared-reviewed-award');assert.equal(option.evidence,'published');
       assert.equal(award.scope.school,m.school);assert.equal(award.scope.catalog,m.catalogYear||m.catalog);assert.equal(award.scope.modality,'online');assert.equal(m.format,'Online');assert(award.scope.programIds.includes(m.id)&&rule.modelIds.includes(m.id));
       assert.equal(req.freeElective,true);assert.equal(req.category,'electives');assert.equal(rule.kind,'free-elective');assert.equal(req.institutionalOnly===true,false);assert.equal(option.categoryPlacementReviewed,true);assert.equal(option.categoryPlacementReviewId,bundle.id);
       assert.equal(option.code,course.code);assert.equal(option.provider,course.provider);assert.equal(option.credits,award.credits);assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(option.courseVersion,course.courseVersion);
       const placement=option.degreePlacementEvidence;assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.placementType,'free-elective');assert.equal(placement.receivingCode,award.receivingCode);assert.equal(placement.credits,req.credits);
       assert([...award.sourceIds,...award.scopeSourceIds,...rule.sourceIds].every(id=>option.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
       assert(option.identitySourceIds.every(id=>!award.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
      }else if(option.categoryPlacementReviewed===true&&option.mappingReviewId==='liberty-residential-psychology-placements-2026-12-13'){
       residentialReviewedElectives++;
       const review=require('./content/research-batches/liberty-residential-psychology-placements-2026-12-13.json');
       const award=review.outsideAwards.find(row=>row.requirementId===req.id);
       assert.equal(m.id,'curriculum-liberty-psychology-bs-residential');
       assert.equal(m.format,'Residential');assert.equal(m.catalogYear,'2026-2027');
       assert.equal(review.modelId,m.id);assert.equal(review.personalAwardsCreated,0);
       assert.equal(req.freeElective,true);assert.equal(req.excludeAlreadyUsed,true);
       assert.equal(option.evidence,'published');assert.equal(option.mappingResearchClosed,true);
       assert.equal(option.categoryPlacementReviewId,review.id);
       assert.equal(option.receivingMapStatus,'published-residential-award-reviewed-placement');
       assert.deepEqual([option.provider,option.code,option.receivingCode,option.sourceCredits,option.credits],
        [award.provider,award.code,award.receivingCode,3,3]);
       assert.equal(option.sourceCreditSystem,'semester');assert.equal(option.creditSystem,'semester');
       const placement=option.degreePlacementEvidence;
       assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.modality,'campus');
       assert.equal(placement.receivingCode,award.receivingCode);assert.equal(placement.placementType,'free-elective');
       assert.equal(m.reviewedBaselineChoices.optionSelections[req.id],option.id);
       assert(option.identitySourceIds.every(id=>!option.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
       assert(option.sourceIds.some(id=>m.sources.some(s=>s.id===id&&s.modality==='campus'&&s.url===award.receivingGuide.url&&s.captureSha256===award.receivingGuide.sha256)));
      }else if(option.categoryPlacementReviewed===true&&option.mappingReviewId==='liberty-residential-psychology-baseline-2026-11-25'){
       residentialReviewedElectives++;
       const review=require('./content/curricula/snapshots/liberty/liberty-residential-psychology-baseline-2026-11-25.json'),award=review.outsideAwards.find(award=>award.requirementId===req.id);
       assert.equal(m.id,'curriculum-liberty-psychology-bs-residential');assert.equal(m.school,'Liberty University');assert.equal(m.format,'Residential');assert.equal(m.catalogYear,'2026-2027');assert.equal(m.catalog,'2026–2027');
       assert.equal(review.id,option.mappingReviewId);assert.equal(review.modelId,m.id);assert.equal(review.personalAwardsCreated,0);assert.equal(review.onlineReceivingAwardsInherited,false);
       assert.equal(option.categoryPlacementReviewId,review.id);assert.equal(option.receivingMapStatus,'published-residential-award-reviewed-placement');assert.equal(option.evidence,'published');assert.equal(option.mappingResearchClosed,true);
       const expected={'free-electives-1':['SOPH-0022','HIUS 221'],'free-electives-2':['SOPH-0025','HIUS 222'],'free-electives-3':['SOPH-0006','ARTS 201'],'free-electives-4':['SOPH-0029','ARTS 202'],'free-electives-5':['SOPH-0080','HLTH 216']};
       assert.deepEqual([option.code,option.receivingCode],expected[req.id]);assert.equal(req.freeElective,true);assert.equal(req.category,'electives');assert.equal(req.institutionalOnly===true,false);assert.equal(req.excludeAlreadyUsed,true);
       assert(award);assert.equal(award.provider,option.provider);assert.equal(award.code,option.code);assert.equal(award.receivingCode,option.receivingCode);assert.equal(award.receivingCredits,option.credits);assert.equal(award.receivingFormat,'Residential');
       const placement=option.degreePlacementEvidence;
       assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,m.catalogYear);assert.equal(placement.modality,'campus');assert.equal(placement.placementType,'free-elective');assert.equal(placement.receivingCode,option.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,'semester');
       assert(placement.sourceIds.length>0&&placement.sourceIds.every(id=>m.sources.some(source=>source.id===id)));
       const provenance=option.residentialPsychologyAwardReview;
       assert.equal(provenance.id,review.id);assert.equal(provenance.individualAwardsCreated,0);assert.equal(provenance.campusAwardRowId,award.campusAwardRowId);
       assert.equal(provenance.originalIdentityReviewPath,'content/catalog/sophia-liberty-baseline-identities-reviewed-2026-11-18.json');
       const original=require('./content/catalog/sophia-liberty-baseline-identities-reviewed-2026-11-18.json'),course=original.courses.find(course=>course.aceId===option.code);
       assert(course&&course.activeOffering);assert.equal(provenance.originalIdentityCheckedOn,original.checkedOn);assert.equal(option.provider,'Sophia');assert.equal(option.providerCourseCode,course.providerCourseCode);assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(String(option.courseVersion),String(course.aceVersion));assert.equal(option.recommendationStart,course.recommendationStart);assert.equal(option.recommendationEnd,course.recommendationEnd);
       assert(course.identitySourceIds.every(id=>option.identitySourceIds.includes(id)&&m.sources.some(source=>source.id===id)));assert(course.recommendationPeriodSourceIds.every(id=>option.recommendationPeriodSourceIds.includes(id)));
       const guide=m.sources.find(source=>source.id===provenance.currentCampusSourceId);
       assert(guide&&option.sourceIds.includes(guide.id));assert.equal(guide.url,'https://www.liberty.edu/residential/wp-content/uploads/Sophia-Learning-Transfer-Equivalencies.pdf');assert.equal(guide.modality,'campus');assert.equal(guide.evidenceType,'official-receiving-school-equivalency');assert.equal(guide.captureSha256,provenance.currentCampusCaptureSha256);assert.equal(guide.guideUpdated,provenance.currentCampusGuideUpdated);assert(!option.identitySourceIds.includes(guide.id));
       assert.equal(option.eligibilityReview.eligibleToStart,true);assert.equal(option.eligibilityReview.recommendationPeriodStatus,'reviewed-current-window');assert.equal(m.reviewedBaselineChoices.optionSelections[req.id],option.id);
      }else if(option.categoryPlacementReviewed===true&&m.id==='curriculum-liberty-interdisciplinary-aa-online'&&option.mappingReviewId==='liberty-online-baseline-awards-2026-11-24'){
       interdisciplinaryReviewedElectives++;
       const expected={'interdisciplinary-general-electives-1':['SOPH-0022','HIUS 221'],'interdisciplinary-general-electives-2':['SOPH-0025','HIUS 222'],'interdisciplinary-general-electives-3':['SOPH-0016','ENVR 215'],'interdisciplinary-general-electives-4':['SOPH-0027','PHIL 201'],'interdisciplinary-general-electives-5':['SOPH-0065','PHIL 210']};
       assert.deepEqual([option.code,option.receivingCode],expected[req.id]);assert.equal(m.school,'Liberty University');assert.equal(m.format,'Online');assert.equal(m.catalogYear,'2026-2027');assert.equal(m.catalog,'2026–2027');assert.equal(req.freeElective,true);assert.equal(req.category,'major');assert.equal(req.excludeAlreadyUsed,true);
       assert.equal(option.evidence,'published');assert.equal(option.receivingMapStatus,'published-online-receiving-award');assert.equal(option.evidenceType,'official-receiving-school-equivalency');assert.equal(option.mappingResearchClosed,true);
       const original=require('./content/catalog/sophia-liberty-baseline-identities-reviewed-2026-11-18.json'),course=original.courses.find(course=>course.aceId===option.code);
       assert(course&&course.activeOffering);assert.equal(option.provider,'Sophia');assert.equal(option.providerCourseCode,course.providerCourseCode);assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(String(option.courseVersion),String(course.aceVersion));assert.equal(option.recommendationStart,course.recommendationStart);assert.equal(option.recommendationEnd,course.recommendationEnd);
       assert.equal(option.baselineAwardReview.reviewId,original.id);assert.equal(option.baselineAwardReview.sourceIdentityOnly,true);assert.equal(option.baselineAwardReview.studentCreditsAwarded,0);assert.equal(option.baselineAwardReview.receivingAwardId,'liberty-online-'+option.code.toLowerCase()+'-'+option.receivingCode.toLowerCase().replace(' ','-'));
       assert(course.identitySourceIds.every(id=>option.identitySourceIds.includes(id)&&m.sources.some(source=>source.id===id)));assert(course.recommendationPeriodSourceIds.every(id=>option.recommendationPeriodSourceIds.includes(id)));
       const placement=option.degreePlacementEvidence;
       assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,m.catalogYear);assert.equal(placement.modality,'online');assert.equal(placement.placementType,'free-elective');assert.equal(placement.receivingCode,option.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,'semester');assert.equal(option.credits,3);
       assert(placement.sourceIds.includes('liberty-interdisciplinary-aa-retained-univ-baseline-2026-11-25-catalog'));assert(placement.sourceIds.every(id=>m.sources.some(source=>source.id===id)));
       const guide=m.sources.find(source=>source.id==='liberty-online-sophia-guide-full-2026-11-18');
       assert(guide&&option.sourceIds.includes(guide.id));assert.equal(guide.url,'https://www.liberty.edu/online/wp-content/uploads/Sophia-Learning-Transfer-Equivalencies.pdf');assert.equal(guide.modality,'online');assert.equal(guide.sha256,'c4eaeb58cc874354573a0c7fe5047c4138216e197fec270218a84326c36d3031');assert(!option.identitySourceIds.includes(guide.id));
       assert.equal(option.eligibilityReview.eligibleToStart,true);assert.equal(option.eligibilityReview.recommendationPeriodStatus,'reviewed-current-window');assert.equal(m.reviewedBaselineChoices.optionSelections[req.id],option.id);
      }else if(option.categoryPlacementReviewed===true&&option.categoryPlacementReviewId===cognates.id){reviewedCognateElective(m,req,option);}else if(option.categoryPlacementReviewed===true){assert.equal(option.evidence,'published');assert.equal(option.receivingMapStatus,'published-institutional-category');assert.equal(option.mappingEvidence?.publisher,m.school);assert.equal(option.degreePlacementEvidence?.modelId,m.id);assert.equal(option.degreePlacementEvidence?.requirementId,req.id);assert.equal(option.degreePlacementEvidence?.actualAllocatedCredits,option.credits);assert(option.mappingEvidence?.sourceIds?.length&&option.degreePlacementEvidence?.sourceIds?.length);}else if(new Set(['curriculum-liberty-business-finance-bs-online','curriculum-liberty-business-hrm-bs-online','curriculum-liberty-business-marketing-analytics-bs-online','curriculum-liberty-criminal-justice-homeland-security-bs-online','curriculum-liberty-information-systems-bs-online','curriculum-liberty-interdisciplinary-studies-bs-online','curriculum-liberty-paralegal-studies-bs-online','curriculum-liberty-political-science-bs-online']).has(m.id)&&option.evidence==='published'){assert.equal(m.school,'Liberty University');assert.equal(m.format,'Online');assert.equal(m.catalogYear,'2026-2027');assert(option.sourceIds.length>0&&option.sourceIds.every(id=>m.sources.some(s=>s.id===id)));}else if(option.evidence==='published'&&option.receivingMapStatus==='published-online-receiving-award'){
       if(option.mappingReviewId==='liberty-online-baseline-awards-2026-11-24'){
        assert.equal(m.id,'curriculum-liberty-history-bs-online');
        const expected={'free-electives-11':'SOPH-0011','free-electives-12':'SOPH-0012','free-electives-13':'SOPH-0005','free-electives-14':'SOPH-0030'};
        assert.equal(option.code,expected[req.id]);
        const review=require('./content/catalog/liberty-extra-sophia-identities-reviewed-2026-11-24.json'),course=review.courses.find(course=>course.code===option.code&&course.receivingCode===option.receivingCode);
        assert(course&&course.activeOffering===true);assert.equal(option.provider,course.provider);assert.equal(option.providerCourseCode,course.providerCourseCode);
        assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(String(option.courseVersion),String(course.aceVersion));
        assert.equal(option.recommendationStart,course.recommendationStart);assert.equal(option.recommendationEnd,course.recommendationEnd);
        assert.equal(option.credits,course.credits);assert.equal(option.creditSystem,course.receivingCreditSystem);
        assert.equal(option.baselineAwardReview.reviewId,review.id);assert.equal(option.baselineAwardReview.receivingAwardId,course.receivingAwardId);assert.equal(option.baselineAwardReview.studentCreditsAwarded,0);
        assert.equal(option.sourceCreditEvidence.status,'reviewed');assert.equal(option.eligibilityReview.eligibleToStart,true);assert.equal(option.eligibilityReview.recommendationPeriodStatus,'reviewed-current-window');
        assert([...course.identitySourceIds,...course.activeOfferingSourceIds].every(id=>option.identitySourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
        assert(course.recommendationPeriodSourceIds.every(id=>option.recommendationPeriodSourceIds.includes(id)));
        assert.equal(m.reviewedBaselineChoices.optionSelections[req.id],option.id);
       }else{
        assert(['curriculum-liberty-healthcare-administration-bs-online','curriculum-liberty-psychology-bs-online'].includes(m.id));
        assert.equal(option.mappingReviewId,'liberty-online-full-guide-awards-2026-11-18');
       }
       assert.equal(m.school,'Liberty University');assert.equal(m.format,'Online');assert.equal(m.catalogYear,'2026-2027');
       assert.match(req.id,/^free-electives-\d+$/);assert.equal(req.category,'electives');
       assert.equal(option.evidence,'published');assert.equal(option.evidenceType,'official-receiving-school-equivalency');assert.equal(option.mappingResearchClosed,true);
       assert.equal(option.sourceCreditStatus,'verified-current-provider-and-ace');assert.equal(option.eligibilityReview?.status,'current-provider-version-reviewed');
       const placement=option.degreePlacementEvidence;
       assert.equal(placement.modelId,m.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,m.catalogYear);assert.equal(placement.modality,'online');
       assert.equal(placement.receivingCode,option.receivingCode);assert.equal(placement.credits,option.credits);assert.equal(placement.creditSystem,'semester');assert.equal(placement.placementType,'free-elective');
       assert(placement.sourceIds.length>0&&placement.sourceIds.every(id=>option.sourceIds.includes(id)&&m.sources.some(source=>source.id===id)));
       const guide=m.sources.find(source=>source.id==='liberty-online-sophia-guide-full-2026-11-18');
       assert(option.sourceIds.includes(guide.id));assert.equal(guide.evidenceType,'official-receiving-school-equivalency');assert.equal(guide.modality,'online');
       assert.equal(guide.url,'https://www.liberty.edu/online/wp-content/uploads/Sophia-Learning-Transfer-Equivalencies.pdf');
       assert.equal(guide.sha256,'c4eaeb58cc874354573a0c7fe5047c4138216e197fec270218a84326c36d3031');
      }else if(reviewedScopedStudy(m,req,option)||reviewedSNHUSportElective(m,req,option)||reviewedSNHUBusinessElective(m,req,option)||reviewedSNHUUndergradElective(m,req,option)||reviewedPurdueGlobalElective(m,req,option)){}else assert.equal(option.evidence,'conditional');}}}
 assert.deepEqual([...snhuBusinessPlacements.keys()],[],'The compiled ledger must include every reviewed BS.BAD free elective.');
 assert.deepEqual([...snhuUndergradPlacements.keys()],[],'The compiled ledger must include every reviewed SNHU undergraduate free elective.');
 assert.deepEqual([...snhuElectiveCodes].sort(),['ENG220','OL215','OL342','PSY211','QSO330','QSO340']);
 assert.equal(scopedStudyPlacements,1,'The exact new published PSYC elective cannot expand into another model or requirement.');
 assert(borrowed>0);assert.equal(culturePlacements,25);assert.equal(tesuReviewedPlacements,1297);assert.equal(tesuAdditionalPlacements,202);assert.equal(tesuDecemberPlacements,103);assert.equal(aaSeen.size,5);assert.deepEqual([...aaSeen].sort(),[...aaExpected.keys()].sort());assertTESUCurrentPlacementInventory(tesuRuntimeModels);const international=tesuRuntimeModels.filter(model=>model.id==='curriculum-tesu-bs-international-business');assert.equal(international.length,1);assert.equal(international[0].requirements.flatMap(row=>row.options).filter(option=>option.coursePlacementReviewId===tesuDecemberReview.id).length,103);const missing=international[0].requirements.filter(row=>row.transferRequired);assert.equal(missing.reduce((sum,row)=>sum+row.credits,0),12);assert(missing.every(row=>row.researchGap===true&&row.options.length===0),'Transfer-required gaps must remain empty; a synthetic University fallback would violate the published requirement');assert.deepEqual(cognateElectiveCounts,{'curriculum-liberty-psychology-christian-counseling-online':52,'curriculum-liberty-psychology-criminal-psychology-online':31,'curriculum-liberty-psychology-crisis-counseling-online':52,'curriculum-liberty-psychology-developmental-psychology-online':38,'curriculum-liberty-psychology-military-resilience-online':52});assert.equal(residentialReviewedElectives,9);assert.equal(interdisciplinaryReviewedElectives,5);const library=require('./dist/data/curriculum-course-index.json');for(const row of library.courses){assert(!row.credits||['semester','quarter','competency-unit'].includes(row.creditSystem));assert.notEqual(row.recommendationStatus,'approved');}
});
