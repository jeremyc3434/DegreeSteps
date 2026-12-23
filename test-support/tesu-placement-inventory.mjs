/** Frozen old/new allocation counts. This prevents a larger total hiding a
 * regression in any of the five previously released degree ledgers. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assertHumanCultures,cultures} from '../scripts/tesu-human-cultures.mjs';
import {createProgramManifestRegistry,selectProgramManifests,groupProgramManifestBindings} from '../scripts/pathway-factory/program-manifest.mjs';
export const TESU_PLACEMENT_COUNTS=Object.freeze({
 'curriculum-tesu-ba-english':253,
 'curriculum-tesu-ba-liberal-studies':331,
 'curriculum-tesu-ba-psychology':226,
 'curriculum-tesu-bsba-accounting':103,
 'curriculum-tesu-bsba-finance':83,
 'curriculum-tesu-bs-general-management':99,
 'curriculum-tesu-bsba-human-resources-organizational-management':99,
 'curriculum-tesu-bsba-marketing':103
});
export const TESU_ADDITIONAL_PLACEMENT_COUNTS=Object.freeze({
 'curriculum-tesu-bs-computer-information-systems':103,
 'curriculum-tesu-bs-healthcare-management':99
});
// Compare the historical cohorts independently, after checking every new placement.
function originalCohort(models){
 return models.map(model=>{
  assertHumanCultures(model);
  return {...model,requirements:model.requirements.map(row=>({...row,options:row.options.filter(option=>option.coursePlacementReviewId!==cultures.id)}))};
 });
}
export function assertTESUPlacementInventory(models){
 return assertOriginalPlacementInventory(originalCohort(models));
}
function assertOriginalPlacementInventory(models){
 const counts=Object.fromEntries(models.map(model=>[model.id,model.requirements.flatMap(row=>row.options).filter(option=>option.courseEligibilityResolution).length]));
 assert.deepEqual(counts,TESU_PLACEMENT_COUNTS);
 const old=['ba-english','ba-liberal-studies','ba-psychology','bsba-accounting','bsba-finance'];
 assert.equal(old.reduce((sum,slug)=>sum+counts['curriculum-tesu-'+slug],0),996);
 assert.equal(Object.values(counts).reduce((sum,count)=>sum+count,0),1297);
 return counts;
}

/** Preserve the old inventory as its own assertion; additions must also agree
 * with their independent November 27 placement packet, never just a new total. */
export function assertTESUExpandedPlacementInventory(models){
 return assertOriginalExpandedInventory(originalCohort(models));
}
function assertOriginalExpandedInventory(models){
 const oldIds=new Set(Object.keys(TESU_PLACEMENT_COUNTS)),newIds=new Set(Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS));
 assert.deepEqual(models.map(model=>model.id).sort(),[...oldIds,...newIds].sort(),'Every old and new ledger is present exactly once');
 const historical=models.filter(model=>oldIds.has(model.id)),additions=models.filter(model=>newIds.has(model.id));
 const historicalCounts=assertOriginalPlacementInventory(historical);
 const packet=JSON.parse(readFileSync(new URL('../content/pathway-kits/tesu/course-placements-review-2026-11-27.json',import.meta.url),'utf8'));
 assert.equal(packet.checkedOn,'2026-11-27');assert.equal(packet.courseEligibilityReviewId,'tesu-exact-course-eligibility-2026-11-26');
 assert.deepEqual(packet.models.map(model=>model.modelId).sort(),[...newIds].sort());
 const packetCounts=Object.fromEntries(packet.models.map(model=>[model.modelId,packet.placements.filter(placement=>placement.modelId===model.modelId).length]));
 const additionalCounts=Object.fromEntries(additions.map(model=>[model.id,model.requirements.flatMap(row=>row.options).filter(option=>option.courseEligibilityResolution).length]));
 assert.deepEqual(packetCounts,TESU_ADDITIONAL_PLACEMENT_COUNTS);assert.deepEqual(additionalCounts,packetCounts);
 assert.equal(packet.placements.length,202);assert.equal(Object.values(additionalCounts).reduce((sum,count)=>sum+count,0),202);
 return {historical,additions,historicalCounts,additionalCounts,packet};
}

/** Current roster and review references come from the reviewed manifest. Frozen
 * historical assertions above stay independent of any future additions. */
const manifest=JSON.parse(readFileSync(new URL('../content/factory-manifests/tesu.json',import.meta.url),'utf8'));
export const TESU_CURRENT_PLACEMENT_ROSTER=Object.freeze(selectProgramManifests(createProgramManifestRegistry([manifest]),{schoolId:'tesu',stage:'course-placements'}));
export const TESU_CURRENT_PLACEMENT_REVIEW_BY_MODEL=Object.freeze(Object.fromEntries(TESU_CURRENT_PLACEMENT_ROSTER.map(entry=>[entry.modelId,entry.placementReview])));
const digest=body=>createHash('sha256').update(body).digest('hex');
const readPacket=reference=>{const body=readFileSync(new URL('../'+reference.path,import.meta.url));assert.equal(digest(body),reference.sha256,'The current inventory must use the exact retained placement review');return JSON.parse(body);};
const key=(requirementId,optionId)=>requirementId+'|'+optionId;

export function assertTESUCurrentPlacementInventory(currentModels){
 const models=originalCohort(currentModels);
 const roster=TESU_CURRENT_PLACEMENT_ROSTER,oldIds=new Set([...Object.keys(TESU_PLACEMENT_COUNTS),...Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS)]);
 assert.deepEqual(models.map(model=>model.id).sort(),roster.map(entry=>entry.modelId).sort(),'The current inventory is exactly the explicitly reviewed placement roster');
 const previous=assertOriginalExpandedInventory(models.filter(model=>oldIds.has(model.id)));
 const eligibility=JSON.parse(readFileSync(new URL('../content/pathway-kits/tesu/course-specific-eligibility-review-2026-11-26.json',import.meta.url),'utf8'));
 assert.equal(eligibility.checkedOn,'2026-11-26');assert.equal(eligibility.claims.length,35);assert.equal(eligibility.providerApprovalStatusChanged,false);assert.equal(eligibility.individualCreditAwards,0);
 const cohorts=[],byModel={};
 for(const group of groupProgramManifestBindings(roster,{kind:'placements'})){
  const packet=readPacket(group.review);assert.equal(packet.id,group.id);assert.equal(packet.checkedOn,group.review.checkedOn);
  assert.equal(packet.kind,'tesu-exact-course-degree-placement-review');assert.equal(packet.schoolName,'Thomas Edison State University');assert.equal(packet.courseEligibilityReviewId,eligibility.id);assert.equal(packet.providerApprovalStatusChanged,false);assert.equal(packet.residencyCreditAwarded,0);
  assert.deepEqual(packet.models.map(scope=>scope.modelId).sort(),group.programs.map(entry=>entry.modelId).sort());
  for(const source of packet.sources){assert.equal(source.kind,'university');assert.equal(digest(readFileSync(new URL('../'+source.capture,import.meta.url))),source.sha256);assert.equal(packet.sourceHashes[source.id],source.sha256);assert((source.checkedOn||source.checked)<=packet.checkedOn,'Independent source dates cannot be refreshed by a placement cohort');}
  const counts={},cohortModels=[];
  for(const entry of group.programs){
   const model=models.find(model=>model.id===entry.modelId),scope=packet.models.find(scope=>scope.modelId===entry.modelId),degree=packet.sources.find(source=>source.id===scope.degreeSourceId);cohortModels.push(model);
   assert.equal(scope.catalog,model.catalog);assert.deepEqual(model.catalogIdentity,entry.sourceRefs.degree,'A current fixture cannot substitute another degree source');
   assert(degree);assert.equal(degree.url,entry.sourceRefs.degree.sourceUrl);assert.equal(degree.capture,entry.sourceRefs.degree.capture);assert.equal(degree.sha256,entry.sourceRefs.degree.sourceSha256);
   assert.deepEqual(scope.requirements.map(row=>row.id),model.requirements.map(row=>row.id));
   for(const row of scope.requirements){const actual=model.requirements.find(candidate=>candidate.id===row.id);for(const field of ['code','credits','category','group','subgroup','institutionalOnly','freeElective','excludeAlreadyUsed','liberalArtsAllocation','minCourseLevel','maxCourseLevel','upperOnly','upper','allowedCoursePrefixes','allowedReceivingCodeExceptions','sourceIds','transferRequired'])if(Object.hasOwn(row,field))assert.deepEqual(actual[field],row[field],entry.modelId+': retained requirement '+row.id+' '+field);if(row.transferRequired)assert(!actual.options.some(option=>option.provider==='University'||option.creditOrigin==='institutional'),'A source-required transfer row cannot gain a synthetic university fallback');}
   const placements=packet.placements.filter(placement=>placement.modelId===entry.modelId),actual=model.requirements.flatMap(row=>row.options.filter(option=>option.courseEligibilityResolution).map(option=>({row,option})));
   assert.equal(new Set(placements.map(placement=>key(placement.requirementId,placement.optionId))).size,placements.length);
   assert.deepEqual(actual.map(({row,option})=>key(row.id,option.id)).sort(),placements.map(placement=>key(placement.requirementId,placement.optionId)).sort());
   const relevantSourceIds=new Set([scope.degreeSourceId,...placements.flatMap(placement=>placement.sourceIds)]);
   for(const source of packet.sources.filter(source=>relevantSourceIds.has(source.id))){const retained=model.sources.find(candidate=>candidate.id===source.id);assert(retained);for(const field of ['url','capture','sha256'])assert.equal(retained[field],source[field]);assert.equal(retained.checkedOn||retained.checked,source.checkedOn||source.checked);}
   for(const placement of placements){
    assert(placement.sourceIds.includes(scope.degreeSourceId));assert(placement.primarySourceIds.includes(scope.degreeSourceId));
    const {row,option}=actual.find(({row,option})=>row.id===placement.requirementId&&option.id===placement.optionId),claim=eligibility.claims.find(claim=>claim.rowId===placement.rowId);assert(claim,'Each degree placement must reuse an original exact receiving award');
    const {rowId,...resolution}=claim;assert.deepEqual(option.courseEligibilityResolution,resolution,'A new degree placement cannot invent or alter its original award, quantity, version, dates or individual approval');
    assert.equal(option.coursePlacementReviewId,group.id,'Every option stays bound to its exact reviewed placement cohort');
    for(const [optionKey,placementKey]of [['provider','provider'],['code','providerCourseCode'],['courseVersion','courseVersion'],['receivingCode','receivingCode'],['credits','credits'],['creditSystem','creditSystem'],['upper','receivingUpper']])assert.equal(option[optionKey],placement[placementKey]);
    assert.equal(option.sourceCredits,claim.sourceCredits);assert.equal(option.sourceCreditSystem,claim.sourceCreditSystem);
    const evidence=option.degreePlacementEvidence;assert.equal(evidence.modelId,model.id);assert.equal(evidence.requirementId,row.id);assert.equal(evidence.receivingCode,placement.receivingCode);assert.equal(evidence.credits,placement.credits);assert.equal(evidence.placementType,placement.placementType);assert(placement.sourceIds.every(id=>evidence.sourceIds.includes(id)));
   }
   counts[model.id]=actual.length;byModel[model.id]={reference:group.review,scope,placements};
  }
  assert.equal(Object.values(counts).reduce((sum,count)=>sum+count,0),packet.placements.length);cohorts.push({id:group.id,reference:group.review,packet,models:cohortModels,counts});
 }
 const counts=Object.assign({},...cohorts.map(cohort=>cohort.counts));
 // Compatibility for the separately frozen December 5 cohort. New assertions
 // consume cohorts/byModel and never need a new month-specific return property.
 const decemberCohort=cohorts.find(cohort=>cohort.id==='tesu-exact-course-placements-2026-12-05');
 return {...previous,cohorts,byModel,counts,...(decemberCohort?{december:decemberCohort.models,decemberCounts:decemberCohort.counts,decemberPacket:decemberCohort.packet}:{})};
}
