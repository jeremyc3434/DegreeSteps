/** Reuse original issuer facts from retained reviews; never copy university awards. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {SOURCE_FRESHNESS_MS} from './source-freshness.mjs';

export const retainedSophiaPath='content/catalog/liberty-core-sophia-identities-reviewed-2026-11-24.json';
export const retainedSophiaCodes=['SOPH-0009','SOPH-0024'];
const root=resolve(import.meta.dirname,'..'),copy=structuredClone;
const hash=value=>createHash('sha256').update(value).digest('hex');
const safe=value=>typeof value==='string'&&/^content\/[A-Za-z0-9_./-]+\.(?:txt|json)$/.test(value)&&!value.split('/').includes('..');
const usDate=value=>{const[y,m,d]=value.split('-').map(Number);return m+'/'+d+'/'+y;};
const code=value=>String(value).replace(/[^A-Za-z0-9]/g,'').toUpperCase();

/** A receiving table can use a published former provider code, but not an
 * unrelated course number beside the same ACE identifier. */
export function retainedSophiaMatchesReceivingLabel(course,partnerCourse,aceId){
 if(!retainedSophiaCodes.includes(aceId)||course?.identityReviewId!=='liberty-core-sophia-identities-2026-11-24')return true;
 const labels=[...String(partnerCourse).matchAll(/([A-Za-z]+\s*\d{3,4})\s*\(\s*(SOPH\s*-\s*\d{4})\s*\)/gi)].filter(match=>code(match[2])===code(aceId)).map(match=>code(match[1]));
 const aliases=String(course.providerCourseCode).match(/[A-Za-z]+\s*\d{3,4}/g)?.map(code)||[];
 return labels.every(label=>aliases.includes(label));
}

export async function readRetainedSophiaCaptures(review,{base=root}={}){
 const captures={};
 for(const course of review.courses.filter(course=>retainedSophiaCodes.includes(course.code))){
  for(const item of course.normalizedCaptures){
   assert(safe(item.capturePath)&&safe(item.metadataPath));
   captures[item.capturePath]={body:await readFile(resolve(base,item.capturePath),'utf8'),metadata:JSON.parse(await readFile(resolve(base,item.metadataPath),'utf8'))};
  }
  const path=course.activeOfferingEvidence.snapshotPath;assert(safe(path));
  captures[path]={body:await readFile(resolve(base,path),'utf8')};
 }
 return captures;
}

export function reuseRetainedSophiaIdentities(review,captures,{asOf='2026-11-29'}={}){
 assert.equal(review.version,1);assert.equal(review.id,'liberty-core-sophia-identities-2026-11-24');assert.equal(review.checkedOn,'2026-11-24');assert.equal(review.studentCreditsAwarded,0);
 const originals=review.courses.filter(course=>retainedSophiaCodes.includes(course.code));
 assert.deepEqual(originals.map(course=>course.code).sort(),retainedSophiaCodes,'Only the explicitly reviewed original identities enter this batch.');
 const sources=new Map(),courses=[];
 for(const original of originals){
  assert.equal(original.provider,'Sophia');assert.equal(original.aceId,original.code);assert.equal(original.aceVersion,5);assert.equal(original.sourceCredits,3);assert.equal(original.sourceCreditSystem,'semester');assert.equal(original.sourceUpper,false);assert.equal(original.minScore,70);assert.equal(original.activeOffering,true);
  assert(original.recommendationStart<=asOf&&original.recommendationEnd>=asOf,'Expired or future recommendations stay unapproved.');
  assert.equal(original.identityReviewId,review.id);assert.equal(original.identityCheckedOn,review.checkedOn);
  const courseURL=new URL(original.url);assert.equal(courseURL.protocol,'https:');assert.equal(courseURL.hostname,'www.sophia.org');assert(!courseURL.username&&!courseURL.password);
  assert.equal(courseURL.pathname,original.code==='SOPH-0024'?'/online-courses/english-and-communication/public-speaking/':'/online-courses/english-and-communication/visual-communications/');
  const active=original.activeOfferingEvidence;
  const offeringSource=review.sources.find(source=>source.id===active.sourceId);assert(offeringSource&&original.activeOfferingSourceIds.includes(offeringSource.id));assert.equal(offeringSource.checked,active.sourceCheckedOn);assert(active.sourceCheckedOn<=asOf&&Date.parse(asOf)-Date.parse(active.sourceCheckedOn)<SOURCE_FRESHNESS_MS);
  const offeringURL=new URL(offeringSource.url);assert.equal(offeringURL.protocol,'https:');assert(offeringURL.hostname==='sophia.org'||offeringURL.hostname.endsWith('.sophia.org'));
  assert(safe(active.snapshotPath)&&captures[active.snapshotPath]);assert.equal(hash(captures[active.snapshotPath].body),active.snapshotSha256);assert.equal(review.inputFingerprints[active.snapshotPath],active.snapshotSha256);
  const offeringLine=captures[active.snapshotPath].body.split('\n')[active.physicalLineNumber-1];
  assert(offeringLine?.includes(original.code)&&offeringLine.includes(original.title),'Current Sophia offering evidence must name this exact identity.');
  const needed=new Set([...original.identitySourceIds,...original.recommendationPeriodSourceIds]);
  let independentACE=0;
  for(const id of needed){
   const source=review.sources.find(source=>source.id===id),capture=original.normalizedCaptures.find(capture=>capture.sourceId===id);assert(source&&capture&&safe(capture.capturePath)&&safe(capture.metadataPath));
   const saved=captures[capture.capturePath];assert(saved?.body&&saved.metadata);assert.equal(hash(saved.body),capture.sha256);assert(capture.capturePath.endsWith('/'+capture.sha256.slice(0,16)+'.txt'));assert.equal(capture.metadataPath,capture.capturePath.replace(/\.txt$/,'.json'));assert.equal(saved.metadata.sha256,capture.sha256);assert.equal(saved.metadata.status,200);assert.equal(saved.metadata.url,source.url);assert.deepEqual(saved.metadata,capture.captureMetadata,'Retain original retrieval metadata exactly.');
   const url=new URL(source.url);assert.equal(url.protocol,'https:');assert(!url.username&&!url.password);assert.equal(source.provider,'Sophia');assert(source.checkedOn<=asOf&&Date.parse(asOf)-Date.parse(source.checkedOn)<SOURCE_FRESHNESS_MS);
   if(source.kind==='ace'){
    assert.equal(url.hostname,'www.acenet.edu');assert.equal(url.pathname,'/National-Guide/Pages/Course.aspx');assert.equal(url.searchParams.get('oid'),'76099b28-9016-e811-810f-5065f38bf0e1');
    assert(saved.body.includes(`ACE ID:\n${original.code}\nVersion:\n${original.aceVersion}\nOrganization's ID:\n${original.providerCourseCode}\n`));
    assert(saved.body.includes(`Minimum Passing Score:\n${original.minScore}\n`));
    assert(saved.body.includes(`ACE Credit Recommendation Period:\n${usDate(original.recommendationStart)} - ${usDate(original.recommendationEnd)}\n`),'The selected version needs its actual current period, not another option in the ACE selector.');
    assert(saved.body.includes(`Lower-Division Baccalaureate\n${original.sourceCredits}\n${original.title}`));independentACE++;
   }else{
    assert.equal(source.kind,'provider');assert(url.hostname==='sophia.org'||url.hostname.endsWith('.sophia.org'));
    assert(saved.body.includes(original.providerCourseCode)&&saved.body.includes(original.code)&&/3 semester\s+hours/.test(saved.body));
   }
   sources.set(id,{...copy(source),capture:capture.capturePath,captureMetadataPath:capture.metadataPath,sha256:capture.sha256,sourceContentHash:'sha256:'+capture.sha256,courseCodes:[original.code,original.providerCourseCode],roles:[...(original.identitySourceIds.includes(id)?['provider-identity']:[]),...(original.recommendationPeriodSourceIds.includes(id)?['recommendation-period']:[])]});
  }
  assert(independentACE===1,'An exact independent ACE course exhibit is required.');
  const expectedCode=original.code==='SOPH-0024'?'COMM1002':'COMM1005FORMERLYVISCOMM1001';assert.equal(code(original.providerCourseCode),expectedCode);
  courses.push({provider:'Sophia',title:original.title,aceId:original.code,providerCourseCode:original.providerCourseCode,sourceCredits:original.sourceCredits,sourceCreditSystem:original.sourceCreditSystem,sourceUpper:original.sourceUpper,aceVersion:original.aceVersion,recommendationStart:original.recommendationStart,recommendationEnd:original.recommendationEnd,identitySourceIds:copy(original.identitySourceIds),recommendationPeriodSourceIds:copy(original.recommendationPeriodSourceIds),activeOffering:true,courseUrl:original.url,minimumPassingScore:original.minScore,providerIdentityReviewedOn:original.identityCheckedOn});
 }
 return {version:1,id:review.id,checkedOn:review.checkedOn,sources:[...sources.values()],courses,receivingAwardsCopied:0,studentCreditsAwarded:0,originHttpCapturePerformed:false,inputReviewSha256:hash(JSON.stringify(review))};
}
