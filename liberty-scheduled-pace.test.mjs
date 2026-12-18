import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import Catalog from './dist/program-catalog.js';
import {buildProgramFit} from './scripts/program-fit-metadata.mjs';
import {loadProgramManifests,selectProgramManifests,groupProgramManifestBindings} from './scripts/pathway-factory/program-manifest.mjs';

const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const review=await read('./content/discovery/program-fit-reviews.json');
const registry=await read('./dist/data/curriculum-registry.json');
const publication=await read('./dist/data/publication-index.json');
const libertyAssociates=new Set([
 'curriculum-liberty-accounting-aa-online-univ104',
 'curriculum-liberty-business-aa-online-univ104',
 'curriculum-liberty-criminal-justice-aa-online-univ104',
 'curriculum-liberty-apologetics-aa-online-univ104',
 'curriculum-liberty-religion-aa-online-univ104',
 'curriculum-liberty-interdisciplinary-aa-online',
 'curriculum-liberty-psychology-aa-online-univ104'
]);
const expected=[
 ...libertyAssociates,
 'curriculum-liberty-healthcare-administration-bs-online',
 'curriculum-liberty-history-bs-online',
 'curriculum-liberty-human-services-bs-online',
 'curriculum-liberty-psychology-addictions-online',
 'curriculum-liberty-psychology-bs-online',
 'curriculum-liberty-psychology-bs-residential',
 'curriculum-liberty-psychology-christian-counseling-online',
 'curriculum-liberty-psychology-criminal-psychology-online',
 'curriculum-liberty-psychology-crisis-counseling-online',
 'curriculum-liberty-psychology-developmental-psychology-online',
 'curriculum-liberty-psychology-military-resilience-online',
 'liberty-business-residential',
 'liberty-criminal-justice-online',
 'liberty-criminal-justice-residential',
 'curriculum-liberty-business-finance-bs-online',
 'curriculum-liberty-business-hrm-bs-online',
 'curriculum-liberty-business-marketing-analytics-bs-online',
 'curriculum-liberty-criminal-justice-homeland-security-bs-online',
 'curriculum-liberty-information-systems-bs-online',
 'curriculum-liberty-interdisciplinary-studies-bs-online',
 'curriculum-liberty-paralegal-studies-bs-online',
 'curriculum-liberty-political-science-bs-online',
].sort();
const libertyReviews=review.reviews.filter(record=>record.id.startsWith('liberty-'));
const tesuExpected=['curriculum-tesu-ba-english','curriculum-tesu-ba-liberal-studies','curriculum-tesu-ba-psychology','curriculum-tesu-bsba-accounting','curriculum-tesu-bsba-finance'].sort();
const tesuBusinessExpected=['curriculum-tesu-bsba-human-resources-organizational-management','curriculum-tesu-bsba-marketing','curriculum-tesu-bs-general-management'].sort();
const tesuAdditionalExpected=['curriculum-tesu-bs-computer-information-systems','curriculum-tesu-bs-healthcare-management'].sort();
const tesuDecemberExpected=['curriculum-tesu-bs-international-business'];
const tesuManifestRoster=selectProgramManifests(await loadProgramManifests(),{schoolId:'tesu'}),tesuGroups=new Map(groupProgramManifestBindings(tesuManifestRoster,{kind:'fit'}).map(group=>[group.id,group.programs.map(entry=>entry.modelId).sort()]));
const frozenPublishedTESU=new Set([...tesuExpected,...tesuBusinessExpected,...tesuAdditionalExpected].filter(id=>id!=='curriculum-tesu-bsba-marketing'));

test('scheduled-course discovery evidence stays bound to the exact reviewed Liberty degree editions',async()=>{
 assert.equal(review.schemaVersion,1);
 const allIds=review.reviews.flatMap(record=>record.modelIds),ids=libertyReviews.flatMap(record=>record.modelIds);
 assert.equal(new Set(allIds).size,allIds.length);
 assert.deepEqual([...ids].sort(),expected);
 const published=new Set(publication.plans.map(plan=>plan.modelId));
 for(const record of libertyReviews){
  assert.equal(record.catalogYear,'2026-2027');
  assert.equal(record.paceModel,'course-term');
  assert.deepEqual(record.programBindings.map(binding=>binding.modelId),record.modelIds);
  for(const binding of record.programBindings){
   assert(published.has(binding.modelId),binding.modelId+' remains an existing published plan');
   const entry=registry.models.find(entry=>entry.id===binding.modelId);
   const payload=await read('./dist/'+entry.path);
   const model=(payload.models||[payload]).find(model=>model.id===binding.modelId);
   assert.equal(model.school,'Liberty University');
   assert.equal(Catalog.publicationLevel(model.level||entry.level),libertyAssociates.has(binding.modelId)?'associate':'bachelor');
   assert.equal(String(model.catalogYear||model.catalog).replace(/[–—]/g,'-'),record.catalogYear);
   assert.equal(model.format,record.modality==='online'?'Online':'Residential');
   assert(model.sources.some(source=>source.url===binding.degreeUrl),binding.modelId+' has its actual receiving-school degree source');
  }
 }
});

test('pace review citations are primary, dated, brief, and do not invent raw capture hashes',()=>{
 const quotesByURL=new Map(),uniqueExcerpts=new Set();
 for(const record of libertyReviews)for(const source of [record.source,...record.supportingSources]){
  const url=new URL(source.url);
  assert.equal(url.protocol,'https:');assert.equal(url.username,'');assert.equal(url.password,'');
  assert(['www.liberty.edu','catalog.liberty.edu'].includes(url.hostname));
  assert(source.id&&source.title&&source.quote);
  assert.equal(source.checkedOn,'2026-11-24');
  assert.match(source.reviewMethod,/Official.*opened/i);
  assert.equal(source.sha256,undefined);assert.equal(source.capture,undefined);
  const excerpt=source.url+'\n'+source.quote;if(!uniqueExcerpts.has(excerpt)){uniqueExcerpts.add(excerpt);quotesByURL.set(source.url,(quotesByURL.get(source.url)||0)+source.quote.trim().split(/\s+/).length);}
 }
 assert([...quotesByURL.values()].every(words=>words<=25));
 assert.match(libertyReviews[0].source.quote,/deadlines specified by the professor/);
 assert(libertyReviews[0].supportingSources.some(source=>/assignments due weekly/.test(source.quote)));
 assert.match(libertyReviews[1].source.quote,/structured face-to-face lectures.*semester-by-semester/);
});

test('TESU standard scheduled coursework has its own exact program bindings and retained university evidence',async()=>{
 const records=review.reviews.filter(record=>record.id.startsWith('tesu-'));
 assert.deepEqual(records.map(record=>record.id).sort(),[...tesuGroups.keys()].sort(),'The original five, separately sourced three, November 27 two and December 5 single degree keep independently scoped reviews');
 const original=records.find(record=>record.id==='tesu-standard-online-undergraduate-scheduled-reviewed-20261126'),business=records.find(record=>record.id==='tesu-business-expansion-standard-online-scheduled-20261126'),additional=records.find(record=>record.id==='tesu-business-expansion-standard-online-scheduled-20261127'),december=records.find(record=>record.id==='tesu-business-expansion-standard-online-scheduled-20261205');
 assert.deepEqual(business.source,original.source);assert.deepEqual(business.supportingSources,original.supportingSources);assert(original.notes.every(note=>business.notes.includes(note)),'Reusing school policy keeps every original pacing qualification');
 assert.deepEqual(additional.source,original.source);assert.deepEqual(additional.supportingSources,original.supportingSources);assert(original.notes.every(note=>additional.notes.includes(note)),'New degree bindings retain the exact policy captures and all pacing qualifications without retimestamping them');
 assert.deepEqual(december.source,original.source);assert.deepEqual(december.supportingSources,original.supportingSources);assert(original.notes.every(note=>december.notes.includes(note)),'The December 5 cohort reuses November 26 pacing evidence without claiming a new policy retrieval');
 const manifest=await read('./content/factory-manifests/tesu.json'),placementReview=await read('./content/pathway-kits/tesu/course-placements-review-2026-11-27.json');assert.deepEqual(placementReview.models.map(model=>model.modelId).sort(),tesuAdditionalExpected);assert.equal(placementReview.checkedOn,'2026-11-27');
 const decemberPlacementReview=await read('./content/pathway-kits/tesu/course-placements-review-2026-12-05.json');assert.deepEqual(decemberPlacementReview.models.map(model=>model.modelId),tesuDecemberExpected);assert.equal(decemberPlacementReview.checkedOn,'2026-12-05');
 const published=new Set(publication.plans.map(plan=>plan.modelId));
 for(const record of records){
 assert.deepEqual([...record.modelIds].sort(),tesuGroups.get(record.id));
 assert.equal(record.paceModel,'course-term');assert.equal(record.modality,'online');assert.equal(record.baselineFormat,'standard-online-coursework');
 assert.deepEqual(record.programBindings.map(binding=>binding.modelId),record.modelIds);
 for(const binding of record.programBindings){
  if(binding.modelId==='curriculum-tesu-bsba-marketing')assert(!published.has(binding.modelId),'A genuine scheduled-course classification does not publish the held Marketing plan');
  else if(binding.modelId==='curriculum-tesu-bs-international-business')assert(!published.has(binding.modelId),'The exact December 5 scheduled-course review does not publish an International Business plan with unresolved transfer-required choices');
  else if(frozenPublishedTESU.has(binding.modelId))assert(published.has(binding.modelId),binding.modelId+' remains a published scheduled plan');
  const entry=registry.models.find(entry=>entry.id===binding.modelId);assert(entry);
  const payload=await read('./dist/'+entry.path),model=(payload.models||[payload]).find(model=>model.id===binding.modelId);
  assert.equal(model.school,'Thomas Edison State University');assert.equal(model.level,'bachelor');assert.equal(model.format,'Online');
  assert.equal(model.catalog,record.catalogYear);assert.equal(binding.degreeUrl,model.catalogIdentity.sourceUrl);assert(model.sources.some(source=>source.url===binding.degreeUrl));
  if(record===additional){const entry=manifest.programs.find(entry=>entry.modelId===binding.modelId);assert(entry);assert.equal(entry.authoringReview.reviewedOn,'2026-11-27');assert.equal(model.catalogIdentity.checkedOn,'2026-11-27');assert.deepEqual(model.catalogIdentity,entry.sourceRefs.degree);const body=await readFile(new URL(entry.sourceRefs.degree.capture,import.meta.url),'utf8');assert.equal(createHash('sha256').update(body).digest('hex'),model.catalogIdentity.sourceSha256);}
  if(record===december){
   const authored=manifest.programs.find(entry=>entry.modelId===binding.modelId);assert(authored);
   assert.equal(authored.authoringReview.reviewedOn,'2026-12-05');assert.equal(model.catalogIdentity.checkedOn,'2026-12-05');assert.deepEqual(model.catalogIdentity,authored.sourceRefs.degree);
   assert.equal(model.catalogIdentity.sourceId,'tesu-bs-international-business-current-2026-12-05');assert.equal(model.catalogIdentity.sourceUrl,binding.degreeUrl);
   const source=model.sources.find(source=>source.id===model.catalogIdentity.sourceId);assert(source);assert.equal(source.checked,'2026-12-05');assert.equal(source.url,binding.degreeUrl);
   const body=await readFile(new URL(authored.sourceRefs.degree.capture,import.meta.url),'utf8');assert.equal(createHash('sha256').update(body).digest('hex'),model.catalogIdentity.sourceSha256);
   const facts=buildProgramFit({model,reviews:{...review,reviews:[record]}});assert.equal(facts.selfPaced,false);assert.equal(facts.sources.learning.checkedOn,'2026-11-26');assert.equal(facts.sources.learning.url,original.source.url);assert.deepEqual(facts.sources.learning.sourceIds,[original.source.id]);
   assert.equal(model.completeExecutablePathway,false,'Pacing evidence does not resolve unmatched required transfer choices');
  }
  assert.equal(buildProgramFit({model,reviews:{...review,reviews:[record]}}).learningReviewId,record.id);
  for(const other of records.filter(candidate=>candidate.id!==record.id))assert.equal(buildProgramFit({model,reviews:{...review,reviews:[other]}}).learningReviewId,undefined,'Shared policy reviews never create a degree/model cross-product');
  for(const patch of[{catalog:'Unreviewed future TESU catalog'},{format:'Residential'},{id:'tesu-general-management'}])assert.equal(buildProgramFit({model:{...model,...patch},reviews:{...review,reviews:[record]}}).learningReviewId,undefined,'The exact edition, model and online scope remain mandatory');
 }
 for(const source of [record.source,...record.supportingSources]){
  assert(['tesu.smartcatalogiq.com','www.tesu.edu'].includes(new URL(source.url).hostname));
  assert.equal(source.kind,'university');assert.equal(source.checkedOn,'2026-11-26');assert(source.capture&&source.sha256);
  const body=await readFile(new URL(source.capture,import.meta.url),'utf8'),sidecar=await read(source.capture.replace(/\.txt$/,'.json'));
  assert.equal(createHash('sha256').update(body).digest('hex'),source.sha256);assert.equal(sidecar.sha256,source.sha256);assert.equal(sidecar.status,200);
  assert.equal(new URL(sidecar.url).hostname,new URL(source.url).hostname);
  assert(body.replace(/\s+/g,' ').includes(source.quote.replace(/\s+/g,' ')));
 }
 assert(record.notes.some(note=>/accelerated sections are separate/.test(note)));
 assert(record.notes.some(note=>/week-by-week assignment schedule/.test(note)));
 }
});

test('a scheduled course review does not assert unrelated CBE, assessment, or attendance traits',()=>{
 for(const record of review.reviews){
  for(const field of ['competencyBased','noProctor','fullyAsynchronous','noLiveSessions','selfPaced','billing','tuition'])assert.equal(record[field],undefined);
  if(libertyReviews.includes(record))assert(record.notes.some(note=>/No competency-based status/.test(note)));
 }
});


test('new psychology degree bindings reuse exact policy evidence without retimestamping or widening program scope',async()=>{
 const original=review.reviews.find(record=>record.id==='liberty-online-undergraduate-scheduled-2026-27-reviewed-2026-11-24'),cognates=review.reviews.find(record=>record.id==='liberty-psychology-cognates-online-scheduled-reviewed-20261127');
 assert(cognates);assert.equal(cognates.reviewedOn,'2026-11-27');assert.deepEqual(cognates.source,original.source);assert.deepEqual(cognates.supportingSources,original.supportingSources);assert(original.notes.every(note=>cognates.notes.includes(note)));assert.equal(cognates.programBindings.length,5);
 for(const binding of cognates.programBindings){
  const body=await readFile(new URL(binding.degreeCapture,import.meta.url),'utf8');assert.equal(createHash('sha256').update(body).digest('hex'),binding.degreeSha256);
  const entry=registry.models.find(entry=>entry.id===binding.modelId),payload=await read('./dist/'+entry.path),model=payload.models.find(model=>model.id===binding.modelId);
  const facts=buildProgramFit({model,reviews:{...review,reviews:[cognates]}});assert.equal(facts.selfPaced,false);assert.equal(facts.learningReviewId,cognates.id);
  for(const patch of [{id:'unreviewed-cognate'},{catalog:'2027-2028',catalogYear:'2027-2028'},{format:'Residential'}]){
   const unrelated=buildProgramFit({model:{...model,...patch},reviews:{...review,reviews:[cognates]}});assert.equal(unrelated.learningReviewId,undefined);assert.equal(unrelated.selfPaced,null,'An unmatched scope cannot acquire a negative self-paced classification');
  }
 }
});
