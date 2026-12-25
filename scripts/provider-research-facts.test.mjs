import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {recommendationWindowStatus,recommendationsOn,renderProviderResearchFacts} from './provider-research-facts.mjs';
const catalog=JSON.parse(await readFile(new URL('../dist/data/credit-sources.json',import.meta.url),'utf8'));
const google=catalog.sources.find(s=>s.id==='google-certificates');
test('a recommendation end date cannot revoke a historical completion or upgrade its source quantity',()=>{
 const record=google.recommendationReview.records[0],before=JSON.stringify(record);
 assert.deepEqual(recommendationWindowStatus(record,{asOf:'2026-12-01',completedOn:'2026-11-30'}),{status:'completed-in-reviewed-window',studentRecordsChanged:false});
 assert.equal(recommendationWindowStatus(record,{asOf:'2026-12-01',completedOn:'2025-11-30'}).status,'match-historical-version');
 assert.equal(recommendationWindowStatus(record,{asOf:'2026-12-01',plannedCompletionOn:'2026-12-01'}).status,'future-window-not-verified');
 assert.equal(recommendationWindowStatus(record,{asOf:'2026-11-27',plannedCompletionOn:'2026-11-30'}).status,'planned-in-reviewed-window');
 assert.equal(recommendationWindowStatus(record,{asOf:'2026-12-01'}).status,'renewal-not-verified');
 assert.equal(JSON.stringify(record),before);
});
test('public provider details preserve exact source versions, dates and receiving-award separation',()=>{
 const html=renderProviderResearchFacts(google);
 assert.match(html,/GOOG-0009/);assert.match(html,/GOOG-0007/);assert.match(html,/GOOG-0008/);
 assert.match(html,/2025-12-01 to 2026-11-30/);assert.match(html,/10 semester credits/);assert.match(html,/7 semester credits/);
 assert.match(html,/not the credits a particular college awards/);assert.match(html,/remain intact/);assert.match(html,/renewed/);
 assert.doesNotMatch(html,/These reviewed recommendation periods have ended/);
 assert.match(html,/2026-12-01 to 2029-11-30/);
 assert.match(html,/minimum score of 80/);
 assert.match(html,/Career Development/);
 assert.match(html,/See earlier certificate versions/);
 const expired=structuredClone(google);
 expired.recommendationReview.records=expired.recommendationReview.records.filter(r=>r.version===2);
 expired.recommendationReview.renewalNote='These periods ended November 30, 2026.';
 assert.match(renderProviderResearchFacts(expired),/An earlier completion or university award is not revoked/);
 assert.equal(renderProviderResearchFacts({id:'another-provider'}),'');
});
test('a later renewal or overlapping version is evaluated separately without rewriting a historical version',()=>{
 const original=google.recommendationReview.records[0],snapshot=JSON.stringify(original);
 const renewed={...original,version:3,recommendationStart:'2026-12-01',recommendationEnd:'2027-11-30'};
 assert.equal(recommendationWindowStatus(original,{asOf:'2026-12-05',completedOn:'2026-11-30'}).status,'completed-in-reviewed-window');
 assert.equal(recommendationWindowStatus(original,{asOf:'2026-12-05',plannedCompletionOn:'2026-12-01'}).status,'future-window-not-verified');
 assert.equal(recommendationWindowStatus(renewed,{asOf:'2026-12-05',plannedCompletionOn:'2026-12-01'}).status,'planned-in-reviewed-window');
 const overlapping={...renewed,recommendationStart:'2026-11-01'};
 assert.equal(recommendationWindowStatus(overlapping,{asOf:'2026-12-05',completedOn:'2026-11-30'}).status,'completed-in-reviewed-window');
 assert.equal(JSON.stringify(original),snapshot);
 const source=structuredClone(google);source.recommendationReview.records=[original,renewed];
 assert.doesNotMatch(renderProviderResearchFacts(source),/These reviewed recommendation periods have ended/);
 assert.equal(source.mappingStatus,'catalog-only');
});
test('malformed periods and executable source URLs cannot enter public research details',()=>{
 const record=google.recommendationReview.records[0];
 assert.throws(()=>recommendationWindowStatus(record,{asOf:'2026-02-30'}));
 assert.throws(()=>recommendationWindowStatus({...record,recommendationStart:'2027-01-01'},{asOf:'2026-11-27'}));
 const changed=structuredClone(google);changed.recommendationReview.records[0].url='javascript:alert(1)';assert.throws(()=>renderProviderResearchFacts(changed));
 const escaped=structuredClone(google);escaped.recommendationReview.records[0].title='<img src=x onerror=alert(1)>';assert.doesNotMatch(renderProviderResearchFacts(escaped),/<img/);
});
test('WGU offers and ASU timing are informational and do not create receiving-course mappings',()=>{
 const wgu=catalog.sources.find(s=>s.id==='wgu-single-courses'),asu=catalog.sources.find(s=>s.id==='asu-ulc');
 assert(wgu);assert.equal(wgu.mappingStatus,'catalog-only');assert.match(wgu.priceNote,/\$750/);assert.match(wgu.priceNote,/\$99/);assert.match(wgu.priceNote,/\$59/);assert.match(wgu.priceNote,/\$149\/month/);
 assert.doesNotMatch(wgu.priceNote,/\$(?:25|49|199)\b/);
 assert.equal(wgu.evidence.find(row=>row.url===wgu.url).checkedOn,'2026-12-25');
 assert(wgu.evidence.some(row=>row.url.endsWith('/catalog-december-2026.pdf') && row.checkedOn==='2026-12-25'));
 assert.match(wgu.assessmentNote,/proctored/);assert.match(wgu.creditBasis,/official WGU transcript/i);assert.match(wgu.creditBasis,/not established/);
 assert.match(asu.pace,/six weeks/);assert.match(asu.pace,/four weeks/);assert.match(asu.pace,/two weeks/);
 assert.equal(wgu.checkedOn,'2026-12-25');
 assert.equal(wgu.assessmentCheckedOn,'2026-11-27');
 for(const entry of [google,asu])assert.equal(entry.checkedOn,'2026-11-27');
 assert.equal(catalog.checkedOn,'2026-11-01','Unreviewed provider dates must not be advanced as a batch');
});

test('Google recommendations follow completion dates with no addition across versions or registries',()=>{
 const records=google.recommendationReview.records, snapshot=JSON.stringify(records);
 const exact=[['GOOG-0007',10],['GOOG-0008',7],['GOOG-0009',10]];
 for (const [date,version] of [['2026-11-30',2],['2026-12-01',3],['2029-11-30',3]]) {
  const matching=recommendationsOn(records,date);
  assert.equal(matching.length,3);
  for(const [id,credits] of exact){
   const record=matching.find(r=>r.aceId===id);
   assert.equal(record.version,version);assert.equal(record.sourceCredits,credits);
   if(version===3){
    assert.equal(record.minimumPassingScore,80);assert.equal(record.level,'lower-division');
    assert.equal(record.subjects.find(s=>s.subject==='Career Development').sourceCredits,1);
    assert.equal(record.subjects.reduce((total,s)=>total+s.sourceCredits,0),credits);
   }
  }
 }
 assert.deepEqual(recommendationsOn(records,'2029-12-01'),[]);
 const repeated=records.find(r=>r.version===3);
 assert.equal(recommendationsOn([...records,{...repeated,url:'https://www.acenet.edu/'}],'2026-12-01').length,3);
 assert.throws(()=>recommendationsOn([...records,{...repeated,sourceCredits:11}],'2026-12-01'),/Conflicting/);
 assert.equal(JSON.stringify(records),snapshot);
 const broken=structuredClone(google);
 broken.recommendationReview.records.find(r=>r.version===3).subjects[0].sourceCredits++;
 assert.throws(()=>renderProviderResearchFacts(broken),/subject credits/);
});
