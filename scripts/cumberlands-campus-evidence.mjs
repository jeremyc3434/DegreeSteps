/** Reproduce Cumberlands evidence from retained successful origin responses; no network or AI calls. */
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {root,readJSON,writeJSON,sha256,normalizeText} from './pathway-factory/lib.mjs';
import {htmlToText} from './pathway-factory/capture.mjs';
import {parseRows,buildRows,mergeRows,sourceEntry,tableSignature} from './pathway-factory/import-sophia-partner.mjs';

const kit=resolve(root,'content/pathway-kits/cumberlands');
const captures=resolve(root,'content/source-captures/cumberlands-campus-2026-11-29');
const school=await readJSON(join(kit,'school.json'));
for(const source of [
  {id:'cumberlands-campus-community-service-2026-11-29',title:'University of the Cumberlands community-service graduation requirement',url:'https://www.ucumberlands.edu/student-life/community-service',checked:'2026-11-29',kind:'university',roles:['graduation-requirements'],scope:'Current university community-service requirement and eligible service window; no transfer proration is stated.'},
  {id:'cumberlands-campus-uc-engage-2026-11-29',title:'University of the Cumberlands UC Engage academic credits and participation rules',url:'https://www.ucumberlands.edu/student-life/community-service/uc-engage',checked:'2026-11-29',kind:'university',roles:['graduation-requirements','academic-credit'],scope:'Current main-campus enrollment below senior standing, 0.50 academic credit per semester and conditional exemptions; Fall 2026 and Spring 2027 sections.'}
])if(!school.sources.some(existing=>existing.id===source.id))school.sources.push(source);
const evidence=[];
for(const name of (await readdir(captures)).filter(name=>name.endsWith('.json')).sort()){
  const metadata=await readJSON(join(captures,name));
  const path=join(captures,name.replace(/\.json$/,'.txt'));
  const body=await readFile(path,'utf8');
  assert.equal(sha256(body),metadata.sha256);
  assert.equal(metadata.status,200);
  evidence.push({metadata,path:path.slice(root.length+1),body});
}
for(const source of school.sources){
  const captured=evidence.find(item=>item.metadata.url===source.url);
  if(captured){
    source.capture=captured.path;
    source.sha256=captured.metadata.sha256;
    source.scope=source.scope.replace(/; native web reviewed, raw source capture pending\./,'.');
  }
}
school.policies.transferMaxCredits.quotes=[
  {sourceId:'cumberlands-campus-transfer-2026-11-29',text:'Undergraduate Students may transfer up to 75 percent of the credits required for their degree at University of the Cumberlands.'},
  {sourceId:'cumberlands-campus-business-program-2026-11-29',text:'Cumberlands requires all students obtain a minimum of 60 hours for an associate’s degree and a total of 120 hours for a bachelor’s degree.'}
];
const partner=evidence.find(item=>item.metadata.url==='https://ucumberlands.sophia.org/');
assert(partner,'Retain the actual successful Sophia response first.');
const rawHtmlPath='content/source-captures/cumberlands-campus-2026-11-29/cumberlands-campus-sophia-origin-2026-11-29.html';
const html=await readFile(resolve(root,rawHtmlPath),'utf8');
assert.equal(htmlToText(html),partner.body,'Use the raw HTML that generated this immutable capture.');
const parsed=parseRows(html);
const sophia=await readJSON(resolve(root,'content/pathway-kits/providers/sophia.json'));
const {rows,report}=buildRows(parsed,{school:'cumberlands',schoolName:school.name,partner:'ucumberlands',creditSystem:'semester',sophia,checked:'2026-11-29',sourceId:'cumberlands-sophia-partner-page',captureText:partner.body});
// Campus degree applicability has not been established by the receiving university.
// Any syntactically admissible row must still remain a candidate in this research kit.
for(const row of rows)if(row.status==='published'){
  row.status='candidate';
  row.extra={...row.extra,candidateReason:'campus-program-acceptance-unverified'};
}
const {doc}=mergeRows({kind:'pathway-kit-equivalencies',version:1,school:'cumberlands',equivalencies:[]},rows,{school:'cumberlands',partner:'ucumberlands',name:school.name});
school.sources=school.sources.filter(source=>source.id!=='cumberlands-sophia-partner-page');
school.sources.push(sourceEntry({school:'cumberlands',name:school.name,partner:'ucumberlands',checked:'2026-11-29',capture:partner.path,tableSha256:tableSignature(parsed)}));
const components=await readJSON(join(kit,'reviews/cumberlands-campus-business-components-2026-11-29.json'));
components.sourceCaptures=school.sources.filter(source=>source.capture).map(source=>({id:source.id,capture:source.capture}));
for(const component of components.components){
  const bodies=component.sourceIds.map(id=>{
    const source=school.sources.find(source=>source.id===id);
    assert(source?.capture,'Every curriculum component needs the retained primary response.');
    return evidence.find(item=>item.path===source.capture)?.body||'';
  });
  for(const field of ['observedQuote','constraintQuote'])if(component[field]){
    // Anchor markup can leave a space before terminal punctuation; quote only the
    // supported sentence text, without inventing a different origin rendering.
    component[field]=component[field].replace(/\.$/,'');
    assert(bodies.some(body=>normalizeText(body).includes(normalizeText(component[field]))),component.id+': quote absent from retained response');
  }
}
assert.equal(components.components.reduce((total,component)=>total+component.credits,0),76);
assert.equal(components.intendedProgram.degreeMinimumCredits-components.observedComponentsCredits,44);
components.gates=components.gates.map(gate=>gate.id==='raw-source-grounding'?{...gate,blocking:false,resolvedOn:'2026-11-29',resolution:evidence.length+' full successful origin responses with paired integrity metadata are retained. The separate current-catalog gate remains unresolved.'}:gate);
const obligations={
  kind:'cumberlands-campus-graduation-obligations',version:1,checkedOn:'2026-11-29',school:'cumberlands',scope:'Current on-campus undergraduate obligations; no provider award or completed degree is created.',
  facts:[
    {id:'approved-service-hours',value:40,unit:'clock-hours',sourceIds:['cumberlands-campus-community-service-2026-11-29'],quotes:[{sourceId:'cumberlands-campus-community-service-2026-11-29',text:'40 hours of approved community service are required for graduation.'}],basis:'Clock hours of service are not treated as academic degree credits. No current transfer proration was found.'},
    {id:'eligible-service-window',value:'summer-before-university-enrollment-through-graduation',sourceIds:['cumberlands-campus-community-service-2026-11-29'],quotes:[{sourceId:'cumberlands-campus-community-service-2026-11-29',text:'Only community service hours completed from the summer before a student enrolls at the University of the Cumberlands through the date of graduation are eligible for credit.'}]},
    {id:'uc-engage-academic-credit',courseCode:'UCEN 101-01',creditsPerSemester:0.5,creditSystem:'semester',grading:'pass/fail',eligibility:'Required for full-time undergraduates with less than senior standing (90 semester hours), for every semester at Cumberlands, subject to the stated conditional exemptions.',sourceIds:['cumberlands-campus-uc-engage-2026-11-29'],quotes:[{sourceId:'cumberlands-campus-uc-engage-2026-11-29',text:'Credit for UC Engage is pass/fail with 0.50 academic credit hours available each semester.'}],degreeAllocation:'Whether these academic credits fill the unallocated degree remainder must be reconciled against the current degree audit; no automatic 120-credit placement is assumed.'},
    {id:'uc-engage-conditional-exemptions',seniorStandingThresholdCredits:90,effectiveBefore:'15-week main-campus term begins',exemptions:['Enrolled in Orientation 100','Senior standing (90 semester hours) before term begins','25 years of age or older and/or custody of dependents','Military veteran or active service member'],automatic:false,sourceIds:['cumberlands-campus-uc-engage-2026-11-29'],quotes:[{sourceId:'cumberlands-campus-uc-engage-2026-11-29',text:'Students who meet one or more of the following criteria before the 15-week main-campus term begins may be exempt from participating in UC Engage:'}],basis:'Retain “may be exempt”; do not silently waive the requirement just because a plan reaches 90 credits.'},
    {id:'service-hours-from-passed-uc-engage',value:2,unit:'clock-hours-per-passed-semester',sourceIds:['cumberlands-campus-uc-engage-2026-11-29'],quotes:[{sourceId:'cumberlands-campus-uc-engage-2026-11-29',text:'All students who pass UC Engage (UCEN 101-01) will have two hours of community service added to their cumulative service hours credited toward graduation for the semester completed.'}]}
  ],
  remainingUnknowns:['No current official credit value for Orientation 100 was found.','No current LDCS 101 service-credit course was verified; no one-credit service course is invented.','The remaining 44-credit degree allocation and term-by-term business course rotation remain unresolved.'],
  completeDegreePublished:false
};
for(const fact of obligations.facts)for(const quote of fact.quotes){
  const source=school.sources.find(source=>source.id===quote.sourceId);
  const body=evidence.find(item=>item.path===source?.capture)?.body;
  assert(body&&normalizeText(body).includes(normalizeText(quote.text)),fact.id+': retain its exact university quote and full origin capture.');
}
obligations.sources=school.sources.filter(source=>obligations.facts.some(fact=>fact.sourceIds.includes(source.id))).map(source=>({id:source.id,url:source.url,capture:source.capture,sha256:source.sha256}));
components.campusObligationsReceipt='content/pathway-kits/cumberlands/reviews/cumberlands-campus-graduation-obligations-2026-11-29.json';
const review={
  kind:'cumberlands-campus-provider-review',version:1,checkedOn:'2026-11-29',school:'cumberlands',
  scope:'Current provider-published Cumberlands table; receiving-campus acceptance and semester award discrepancies remain unverified.',
  sourceCapture:partner.path,sourceSha256:partner.metadata.sha256,
  rawHtmlPath,rawHtmlSha256:sha256(html),rawHtmlBasis:'Exact successful origin HTML retained by the central capture; htmlToText(rawHtml) is asserted byte-identical to the paired immutable text capture.',
  previousLandscape:{checkedOn:'2026-11-26',receivingRows:77,namedCourseRows:3,basis:'content/research-batches/alt-credit-landscape-2026-11-26.json; these were discovery counts, not publication approvals.'},
  current:{allAceRows:parsed.length,receivingRows:parsed.filter(row=>row.receiving).length,withoutReceivingEquivalency:report.noReceiving,eligibleUnderUnmodifiedImporter:report.published,candidates:rows.filter(row=>row.status==='candidate').length,publishedForCampus:0,missingSharedIdentities:report.skipped.length,reasons:report.reasons},
  missingIdentities:report.skipped,
  actualQuantityMismatchExample:parsed.find(row=>row.code==='SOPH-0014'),
  rawSourceFinding:'The actual HTML td with data-title="Credits" is 4.5 for SOPH-0014, while the receiving cell names BADM133 Introduction to Business (3 credits). This is not a native-renderer rating/column alignment artifact.',
  withheldClaims:['No 4.5 quarter credits are silently converted to a 3-semester-credit receiving award.','No provider award is promoted to campus acceptance.','No full 120-credit degree or one-year campus timeline is claimed from these partial curriculum components.'],
  actionableNextSteps:['Obtain the current university catalog graduation and course-description rules.','Resolve the provider table quantity conflict against an exact university-authored equivalency record.','Confirm provider cap and campus/program eligibility before publishing a selectable outside course.']
};
await writeJSON(join(kit,'school.json'),school);
await writeJSON(join(kit,'equivalencies.json'),doc,['equivalencies']);
await writeJSON(join(kit,'reviews/cumberlands-campus-business-components-2026-11-29.json'),components);
await writeJSON(join(kit,'reviews/cumberlands-campus-graduation-obligations-2026-11-29.json'),obligations);
await writeJSON(join(kit,'reviews/cumberlands-campus-provider-review-2026-11-29.json'),review);
console.log(JSON.stringify(review.current,null,2));
