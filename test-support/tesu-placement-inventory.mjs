/** Frozen old/new allocation counts. This prevents a larger total hiding a
 * regression in any of the five previously released degree ledgers. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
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
export function assertTESUPlacementInventory(models){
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
 const oldIds=new Set(Object.keys(TESU_PLACEMENT_COUNTS)),newIds=new Set(Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS));
 assert.deepEqual(models.map(model=>model.id).sort(),[...oldIds,...newIds].sort(),'Every old and new ledger is present exactly once');
 const historical=models.filter(model=>oldIds.has(model.id)),additions=models.filter(model=>newIds.has(model.id));
 const historicalCounts=assertTESUPlacementInventory(historical);
 const packet=JSON.parse(readFileSync(new URL('../content/pathway-kits/tesu/course-placements-review-2026-11-27.json',import.meta.url),'utf8'));
 assert.equal(packet.checkedOn,'2026-11-27');assert.equal(packet.courseEligibilityReviewId,'tesu-exact-course-eligibility-2026-11-26');
 assert.deepEqual(packet.models.map(model=>model.modelId).sort(),[...newIds].sort());
 const packetCounts=Object.fromEntries(packet.models.map(model=>[model.modelId,packet.placements.filter(placement=>placement.modelId===model.modelId).length]));
 const additionalCounts=Object.fromEntries(additions.map(model=>[model.id,model.requirements.flatMap(row=>row.options).filter(option=>option.courseEligibilityResolution).length]));
 assert.deepEqual(packetCounts,TESU_ADDITIONAL_PLACEMENT_COUNTS);assert.deepEqual(additionalCounts,packetCounts);
 assert.equal(packet.placements.length,202);assert.equal(Object.values(additionalCounts).reduce((sum,count)=>sum+count,0),202);
 return {historical,additions,historicalCounts,additionalCounts,packet};
}

/** Current ledgers add one separately reviewed December 5 outline. The frozen
 * ten-program assertion above remains independently callable and unchanged. */
export function assertTESUCurrentPlacementInventory(models){
 const modelId='curriculum-tesu-bs-international-business',oldIds=new Set([...Object.keys(TESU_PLACEMENT_COUNTS),...Object.keys(TESU_ADDITIONAL_PLACEMENT_COUNTS)]);
 assert.deepEqual(models.map(model=>model.id).sort(),[...oldIds,modelId].sort(),'The current inventory contains exactly the historical ten and the separately reviewed International Business outline');
 const previous=assertTESUExpandedPlacementInventory(models.filter(model=>oldIds.has(model.id))),december=models.filter(model=>model.id===modelId),model=december[0];
 const decemberPacket=JSON.parse(readFileSync(new URL('../content/pathway-kits/tesu/course-placements-review-2026-12-05.json',import.meta.url),'utf8'));
 assert.equal(decemberPacket.id,'tesu-exact-course-placements-2026-12-05');assert.equal(decemberPacket.checkedOn,'2026-12-05');
 assert.equal(decemberPacket.courseEligibilityReviewId,'tesu-exact-course-eligibility-2026-11-26');assert.equal(decemberPacket.providerApprovalStatusChanged,false);assert.equal(decemberPacket.residencyCreditAwarded,0);
 assert.deepEqual(decemberPacket.models.map(scope=>scope.modelId),[modelId]);assert.equal(decemberPacket.placements.length,103);
 const scope=decemberPacket.models[0],degreeId='tesu-bs-international-business-current-2026-12-05';
 assert.equal(scope.degreeSourceId,degreeId);assert.equal(scope.catalog,model.catalog);assert.equal(model.catalogIdentity.checkedOn,'2026-12-05');assert.equal(model.catalogIdentity.sourceId,degreeId);
 assert.deepEqual(scope.requirements.map(row=>row.id),model.requirements.map(row=>row.id));
 for(const source of decemberPacket.sources){
  const expectedDate=source.id===degreeId?'2026-12-05':'2026-11-26';assert.equal(source.kind,'university');assert.equal(source.checked,expectedDate);
  const retained=model.sources.find(candidate=>candidate.id===source.id);assert(retained);assert.equal(retained.url,source.url);assert.equal(retained.checked,expectedDate);assert.equal(retained.sha256,source.sha256);
  const body=readFileSync(new URL('../'+source.capture,import.meta.url));assert.equal(createHash('sha256').update(body).digest('hex'),source.sha256);assert.equal(decemberPacket.sourceHashes[source.id],source.sha256);
 }
 const degree=decemberPacket.sources.find(source=>source.id===degreeId);assert(degree);assert.equal(degree.url,model.catalogIdentity.sourceUrl);assert.equal(degree.sha256,model.catalogIdentity.sourceSha256);
 const gaps=['international-business-introduction','international-business-elective-1','international-business-elective-2','international-business-elective-3'];
 const required=model.requirements.filter(row=>row.transferRequired);assert.deepEqual(required.map(row=>row.id),gaps);assert.equal(required.reduce((sum,row)=>sum+row.credits,0),12);
 assert.deepEqual(scope.requirements.filter(row=>row.transferRequired).map(row=>row.id),gaps);
 for(const row of required){assert.equal(row.transferRequired,true);assert.equal(row.code,undefined);assert.deepEqual(row.options,[]);assert(row.sourceIds.includes(degreeId));assert(!decemberPacket.placements.some(placement=>placement.requirementId===row.id));}
 const eligibility=JSON.parse(readFileSync(new URL('../content/pathway-kits/tesu/course-specific-eligibility-review-2026-11-26.json',import.meta.url),'utf8'));
 assert.equal(eligibility.checkedOn,'2026-11-26');assert.equal(eligibility.claims.length,35);assert.equal(eligibility.providerApprovalStatusChanged,false);assert.equal(eligibility.individualCreditAwards,0);
 const actual=model.requirements.flatMap(row=>row.options.filter(option=>option.courseEligibilityResolution).map(option=>({row,option}))),key=(requirementId,optionId)=>requirementId+'|'+optionId;
 assert.equal(actual.length,103);assert.equal(new Set(decemberPacket.placements.map(placement=>key(placement.requirementId,placement.optionId))).size,103);
 assert.deepEqual(actual.map(({row,option})=>key(row.id,option.id)).sort(),decemberPacket.placements.map(placement=>key(placement.requirementId,placement.optionId)).sort());
 for(const placement of decemberPacket.placements){
  assert.equal(placement.modelId,modelId);assert(placement.sourceIds.includes(degreeId));assert(placement.primarySourceIds.includes(degreeId));
  const {row,option}=actual.find(({row,option})=>row.id===placement.requirementId&&option.id===placement.optionId),claim=eligibility.claims.find(claim=>claim.rowId===placement.rowId);assert(claim,'Every December placement must reuse one of the original 35 exact awards');
  const {rowId,...resolution}=claim;assert.deepEqual(option.courseEligibilityResolution,resolution,'A new degree placement cannot invent or alter its original receiving award, original quantity, version, dates or individual approval');
  assert.equal(option.provider,placement.provider);assert.equal(option.code,placement.providerCourseCode);assert.equal(option.courseVersion,placement.courseVersion);assert.equal(option.receivingCode,placement.receivingCode);assert.equal(option.credits,placement.credits);assert.equal(option.creditSystem,placement.creditSystem);assert.equal(option.sourceCredits,claim.sourceCredits);assert.equal(option.sourceCreditSystem,claim.sourceCreditSystem);
  const evidence=option.degreePlacementEvidence;assert.equal(evidence.modelId,modelId);assert.equal(evidence.requirementId,row.id);assert.equal(evidence.receivingCode,placement.receivingCode);assert.equal(evidence.credits,placement.credits);assert.equal(evidence.placementType,placement.placementType);assert(evidence.sourceIds.includes(degreeId));
 }
 const decemberCounts={[modelId]:actual.length};assert.deepEqual(decemberCounts,{[modelId]:103});
 return {...previous,december,decemberCounts,decemberPacket};
}
