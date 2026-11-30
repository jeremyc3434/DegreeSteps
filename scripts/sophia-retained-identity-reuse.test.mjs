import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {retainedSophiaPath,readRetainedSophiaCaptures,reuseRetainedSophiaIdentities,retainedSophiaMatchesReceivingLabel as matches} from './sophia-retained-identity-reuse.mjs';
import {applySophiaPromotions} from './wgu-promote-sophia-identities.mjs';
const review=JSON.parse(await readFile(new URL('../'+retainedSophiaPath,import.meta.url),'utf8')),captures=await readRetainedSophiaCaptures(review),clone=structuredClone;
const reuse=(r=review,c=captures)=>reuseRetainedSophiaIdentities(r,c);

test('the two provider passing scores compile as machine guards without changing other provider records',async()=>{
 const provider=JSON.parse(await readFile(new URL('../content/pathway-kits/providers/sophia.json',import.meta.url),'utf8')),{loadDataAnalyticsIdentities}=await import('./wgu-data-analytics-identities.mjs'),{bundle,sophiaCandidates:candidates}=await loadDataAnalyticsIdentities();
 const actual=applySophiaPromotions(provider,{bundle,sophiaCandidates:candidates});
 assert.deepEqual(actual,provider);
 for(const code of ['SOPH-0009','SOPH-0024']){const course=actual.courses.find(course=>course.code===code);assert.equal(course.minScore,70);assert.equal(course.minScoreSourceIds.length,1);const source=actual.sources.find(source=>source.id===course.minScoreSourceIds[0]);assert.equal(source.kind,'ace');assert(course.identitySourceIds.includes(source.id));}
 const changed=clone(candidates);changed.find(course=>course.code==='SOPH-0024').providerCoursePassingPercent=60;assert.throws(()=>applySophiaPromotions(provider,{bundle,sophiaCandidates:changed}));
});

test('receiving labels accept only exact current or expressly published former provider codes',()=>{
 const courses=reuse().courses.map(course=>({...course,identityReviewId:review.id})),publicSpeaking=courses.find(course=>course.aceId==='SOPH-0024'),visual=courses.find(course=>course.aceId==='SOPH-0009');
 assert(matches(publicSpeaking,'*COMM1002 (SOPH-0024)','SOPH-0024'));
 assert(matches(visual,'*COMM1005 (SOPH-0009)(formerly VisComm1001)','SOPH-0009'));
 assert(matches(visual,'*VisComm1001 (SOPH-0009)','SOPH-0009'));
 assert(!matches(publicSpeaking,'*COMM1005 (SOPH-0024)','SOPH-0024'));
 assert(!matches(visual,'*COMM1010 (SOPH-0009)','SOPH-0009'));
 assert(matches(publicSpeaking,'comm1002 (soph - 0024)','SOPH-0024'));
 assert(!matches(publicSpeaking,'comm9999 (soph - 0024)','SOPH-0024'));
});

test('two retained issuer identities are hash-checked and reusable without copying Liberty receiving awards',()=>{
 const before=JSON.stringify({review,captures}),actual=reuse();assert.equal(JSON.stringify({review,captures}),before);
 assert.deepEqual(actual.courses.map(course=>course.aceId).sort(),['SOPH-0009','SOPH-0024']);assert.equal(actual.sources.length,3);
 for(const course of actual.courses){
  assert.equal(course.aceVersion,5);assert.equal(course.sourceCredits,3);assert.equal(course.sourceCreditSystem,'semester');assert.equal(course.sourceUpper,false);assert.equal(course.minimumPassingScore,70);assert.equal(course.providerIdentityReviewedOn,'2026-11-24');
  for(const key of ['receivingCode','receivingTitle','receivingSourceIds','receivingAwardId','receivingReviewedExtract','receivingIdentityBinding','credits','evidence','mappingEvidence','universityMapRecord'])assert.equal(Object.hasOwn(course,key),false,key);
 }
 assert.equal(actual.originHttpCapturePerformed,false);assert.equal(actual.receivingAwardsCopied,0);assert.equal(actual.studentCreditsAwarded,0);
 assert.equal(actual.courses.find(course=>course.aceId==='SOPH-0024').recommendationStart,'2026-08-01');assert.equal(actual.courses.find(course=>course.aceId==='SOPH-0009').recommendationEnd,'2028-04-30');
 for(const source of actual.sources){assert.equal(source.checkedOn,'2026-11-24');assert(source.sha256&&source.capture&&source.captureMetadataPath);assert(['ace','provider'].includes(source.kind));assert(source.roles.includes('provider-identity'));assert(!source.roles.includes('receiving-map'));}
 assert.deepEqual(reuse(),actual);
 const irrelevant=clone(review);for(const course of irrelevant.courses){course.receivingCode='UNSUPPORTED';course.receivingSourceIds=['unrelated-receiving-claim'];}
 assert.deepEqual(reuse(irrelevant).courses,actual.courses,'A receiving-school claim cannot become an original provider fact.');
});

test('unverified versions, units, scores, windows, offerings and source identities stay outside the reusable pool',()=>{
 const target=r=>r.courses.find(course=>course.code==='SOPH-0024');
 for(const mutate of [
  r=>target(r).aceVersion=4,r=>target(r).sourceCredits=4,r=>target(r).sourceCreditSystem='quarter',r=>target(r).sourceUpper=true,r=>target(r).minScore=60,r=>target(r).activeOffering=false,r=>target(r).identityReviewId='unreviewed',r=>target(r).recommendationStart='2027-01-01',r=>target(r).recommendationEnd='2026-11-28',r=>target(r).recommendationEnd='2029-07-30',r=>target(r).providerCourseCode='COMM9999',r=>target(r).url='https://example.com/untrusted',r=>target(r).activeOfferingEvidence.sourceCheckedOn='2026-09-01',r=>target(r).identitySourceIds=['missing'],r=>{const id=target(r).identitySourceIds[0];r.sources.find(source=>source.id===id).url='https://www.liberty.edu/receiving-award/';},r=>r.studentCreditsAwarded=3,r=>r.courses.push(clone(target(r))),r=>r.courses=r.courses.filter(course=>course.code!=='SOPH-0024')
 ]){const changed=clone(review);mutate(changed);assert.throws(()=>reuse(changed),mutate.toString());}
 assert.throws(()=>reuseRetainedSophiaIdentities(review,captures,{asOf:'2027-01-01'}),'Stale source review cannot be refreshed merely by regenerating a cache.');
});

test('actual retained bodies and original HTTP metadata are required, including recomputed hash tampering',()=>{
 const original=review.courses.find(course=>course.code==='SOPH-0024'),cap=original.normalizedCaptures[0];
 for(const mutate of [
  c=>c[cap.capturePath].body+='\nchanged',c=>c[cap.capturePath].metadata.sha256='0'.repeat(64),c=>c[cap.capturePath].metadata.status=403,c=>c[cap.capturePath].metadata.url='https://example.com/untrusted',c=>delete c[cap.capturePath],c=>c[original.activeOfferingEvidence.snapshotPath].body+=' changed'
 ]){const changed=clone(captures);mutate(changed);assert.throws(()=>reuse(review,changed),mutate.toString());}
 const changedReview=clone(review),changed=clone(captures),claim=changedReview.courses.find(course=>course.code==='SOPH-0024').normalizedCaptures[0];
 changed[cap.capturePath].body+='\nchanged';const sha=createHash('sha256').update(changed[cap.capturePath].body).digest('hex');claim.sha256=sha;claim.captureMetadata.sha256=sha;changed[cap.capturePath].metadata.sha256=sha;
 assert.throws(()=>reuse(changedReview,changed),'A recomputed digest cannot overwrite an immutable content-addressed capture.');
});
