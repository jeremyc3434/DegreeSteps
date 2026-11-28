import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWritingExportReadiness,validateStudentExportReview,hashWritingContent} from './learning-export-review.mjs';

const BASE='12345678-1234-4234-8234-123456789abc';
const body=Array.from({length:100},(_,i)=>i%2?'reasoning':'evidence').join(' ');
const reflection='I checked the assignment against this revision, read the cited passages, corrected the reasoning, and checked the course rules for AI assistance.';
const checks=()=>({assignment:true,facts:true,sources:true,aiPolicy:true});
const make=()=>({id:'23456789-1234-4234-8234-123456789abc',courseId:BASE,kind:'writing',title:'A synthetic analysis',prompt:'Explain an inventory choice clearly.',rubric:'',studentNotes:'My own reasoning about the decision.',sources:[],artifact:{action:'draft',content:body,checks:[],sources:[],sourceChecks:{checkedSources:[],overlaps:[]},createdAt:100,inputDigest:'synthetic-assignment-digest',stale:false}});
async function revised(project=make()){
  project.artifact.studentRevision={version:1,baseRunId:BASE,editedAt:200,changesSummary:reflection,baseContentDigest:await hashWritingContent(body+' Original generated conclusion.'),contentDigest:await hashWritingContent(project.artifact.content)};return project;
}
async function approved(project=make()){
  await revised(project);const readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'review-required',JSON.stringify(readiness));
  project.exportReview={...validateStudentExportReview({artifactDigest:readiness.artifactDigest,checks:checks(),reflection},readiness),reviewedAt:300};return project;
}
const codes=readiness=>readiness.blockers.map(row=>row.code);

test('an unedited AI paper cannot be approved or downloaded, even with a copied review attestation',async()=>{
  const project=make(),readiness=await buildWritingExportReadiness({project});assert.equal(readiness.canExport,false);assert.equal(readiness.status,'review-required');assert(codes(readiness).includes('student-revision-required'));assert.equal(readiness.bodyWordCount,100);assert.match(readiness.artifactDigest,/^sha256:[a-f0-9]{64}$/);assert.equal(readiness.aiFreeCertified,false);assert.equal(readiness.detectorAssessment,'not-performed');
  project.exportReview={version:1,artifactDigest:readiness.artifactDigest,checks:checks(),reflection,reviewedAt:300};assert.equal((await buildWritingExportReadiness({project})).canExport,false);
  assert.throws(()=>validateStudentExportReview({artifactDigest:readiness.artifactDigest,checks:checks(),reflection},readiness),error=>error.status===409&&error.code==='export_review_blocked');
});

test('a saved changed revision and digest-bound student review permit export without authorship or detector certification',async()=>{
  const project=await approved(),before=JSON.stringify(project),readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'reviewed-by-student');assert.equal(readiness.canExport,true);assert.deepEqual(readiness.blockers,[]);assert.equal(readiness.aiFreeCertified,false);assert.equal(readiness.detectorAssessment,'not-performed');assert.equal(JSON.stringify(project),before);assert.doesNotMatch(JSON.stringify(readiness),/reasoning evidence|My own reasoning/);
});

test('same-content, whitespace-only, reverted and malformed saved revisions cannot substitute for changed content',async()=>{
  for(const change of[
    revision=>{delete revision.version;},revision=>{revision.baseContentDigest=revision.contentDigest;},revision=>{revision.contentDigest='sha256:'+'0'.repeat(64);},revision=>{revision.baseRunId='not-a-run';},revision=>{revision.editedAt=0;},revision=>{revision.changesSummary='minor change';},revision=>{delete revision.baseContentDigest;}
  ]){const project=await revised();change(project.artifact.studentRevision);const readiness=await buildWritingExportReadiness({project});assert.equal(readiness.canExport,false);assert(codes(readiness).includes('student-revision-required'));}
  const project=await revised();project.artifact.studentRevision.baseContentDigest=await hashWritingContent('\r\n '+body+' \r\n');assert(codes(await buildWritingExportReadiness({project})).includes('student-revision-required'));
  const reversed=await revised();reversed.artifact.content=body+' Original generated conclusion.';reversed.artifact.studentRevision.contentDigest=await hashWritingContent(reversed.artifact.content);assert(codes(await buildWritingExportReadiness({project:reversed})).includes('student-revision-required'));
});

test('content, assignment, rubric, notes, format and evidence changes invalidate the exact approved version',async()=>{
  for(const update of[
    project=>{project.artifact.content+=' A new sentence.';},project=>{project.prompt+=' Include a different comparison.';},project=>{project.rubric='Use section headings.';},project=>{project.studentNotes+=' A changed personal viewpoint.';},project=>{project.id='33456789-1234-4234-8234-123456789abc';},project=>{project.artifact.assignmentFormat={style:'unspecified',layout:{lineSpacing:2}};},project=>{project.sources=[{id:'S1',url:'https://openstax.org/one',title:'Reading',excerpt:'New research context.'}];},project=>{project.artifact.sources=[{id:'S1',url:'https://openstax.org/one',title:'Reading',excerpt:'New saved evidence.',onlineEvidence:{retrievedAt:123}}];}
  ]){const project=await approved(),old=project.exportReview.artifactDigest;update(project);const readiness=await buildWritingExportReadiness({project});assert.notEqual(readiness.artifactDigest,old);assert.equal(readiness.canExport,false);}
  const project=await approved(),prior=structuredClone(project.artifact);project.artifact.content+=' A revised ending.';project.artifact.studentRevision.contentDigest=await hashWritingContent(project.artifact.content);const next=await buildWritingExportReadiness({project});assert.equal(next.canExport,false);project.exportReview={...validateStudentExportReview({artifactDigest:next.artifactDigest,checks:checks(),reflection},next),reviewedAt:400};assert.equal((await buildWritingExportReadiness({project,artifact:prior})).canExport,false,'approval of a newer paper must not approve a historical version');
});

test('storage fences and harmless revision bookkeeping do not recursively invalidate the digest',async()=>{
  const project=await approved(),first=await buildWritingExportReadiness({project});project.revision=99;project.updatedAt=999;project.artifact.exportReviewDigest=first.artifactDigest;const second=await buildWritingExportReadiness({project});assert.equal(second.artifactDigest,first.artifactDigest);assert.equal(second.canExport,true);
});

test('stale papers, plans and review reports cannot masquerade as downloadable reviewed papers',async()=>{
  for(const action of['plan','review','discussion']){const project=await approved();project.artifact.action=action;const readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'blocked');assert(codes(readiness).includes('not-a-paper'));}
  const project=await approved();project.artifact.stale=true;const readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'blocked');assert(codes(readiness).includes('stale-paper'));assert.equal(readiness.canExport,false);
});

const passage='Reliable decisions require a transparent explanation of the evidence and the assumptions behind each recommendation';
function sourced(content){const project=make();project.artifact.content=content;project.artifact.sources=[{id:'S1',title:'Evidence and decisions',url:'https://openstax.org/evidence',excerpt:passage}];project.artifact.sourceChecks.checkedSources=[{id:'S1',url:'https://openstax.org/evidence',status:'retrieved'}];return project;}
test('fresh checks block unknown source identities and substantial unquoted or uncited source wording',async()=>{
  for(const content of[body+' [S99]',body+' https://www.nature.com/unsupported-paper']){const project=await revised(sourced(content)),readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'blocked');assert(codes(readiness).includes('unknown-source'));}
  for(const content of[passage+' [S1]','“'+passage+'”']){const project=await revised(sourced(content)),readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'blocked');assert(codes(readiness).includes('source-attribution'));}
  const project=await revised(sourced('“'+passage+'” [S1]')),readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'review-required');assert(!codes(readiness).includes('source-attribution'));assert.equal(readiness.aiFreeCertified,false);
});

test('fixed attribution is recomputed from the revision while substantial flags cannot be hidden by forged saved pass labels',async()=>{
  const project=await revised(sourced(passage+' [S1]'));project.artifact.sourceChecks.overlaps=[];project.artifact.review={status:'ready-for-student-review',flags:[]};assert(codes(await buildWritingExportReadiness({project})).includes('source-attribution'));
  project.artifact.content='“'+passage+'” [S1]';project.artifact.studentRevision.contentDigest=await hashWritingContent(project.artifact.content);project.artifact.sourceChecks.overlaps=[{wordCount:15,quoted:false,cited:true}];assert(!codes(await buildWritingExportReadiness({project})).includes('source-attribution'));
});

test('length, explicit citation-format conflicts and incomplete work are hard blockers',async()=>{
  const short=await revised();short.prompt='Write at least 200 words.';assert(codes(await buildWritingExportReadiness({project:short})).includes('word-count'));
  const formal=await revised(sourced('“'+passage+'” [S1]'));formal.rubric='Use APA 7 citations.';assert(codes(await buildWritingExportReadiness({project:formal})).includes('review-citation-format'));
  const conflicted=await revised();conflicted.rubric='Use APA and MLA.';assert(codes(await buildWritingExportReadiness({project:conflicted})).includes('review-format-conflict'));
  const incomplete=await revised();incomplete.artifact.checks=[{label:'Draft completeness',status:'review',detail:'The required conclusion is incomplete and must be written before this working draft is complete.'}];assert(codes(await buildWritingExportReadiness({project:incomplete})).includes('incomplete-review'));
});

test('standalone unfinished writing instructions block export without treating normal scholarly limitations as unfinished work',async()=>{
  const project=await revised();project.artifact.content+='\n\n[Comparison section: add after reading the complete journal article. Once you have the source, explain its evidence and cite it in APA form.]';project.artifact.studentRevision.contentDigest=await hashWritingContent(project.artifact.content);assert(codes(await buildWritingExportReadiness({project})).includes('unfinished-content'));
  for(const content of[body+'\n\n[Insert your conclusion here.]',body+'\n\n[TODO: develop the second comparison.]']){const project=await revised();project.artifact.content=content;project.artifact.studentRevision.contentDigest=await hashWritingContent(content);assert(codes(await buildWritingExportReadiness({project})).includes('unfinished-content'));}
  const complete=await revised();complete.artifact.content+=' The evidence has limits, so the reader should verify the comparison against the original source.';complete.artifact.studentRevision.contentDigest=await hashWritingContent(complete.artifact.content);assert(!codes(await buildWritingExportReadiness({project:complete})).includes('unfinished-content'));
});

test('export-review validation keeps only four explicit attestations and a bounded reflection with static private-safe errors',async()=>{
  const project=await revised(),readiness=await buildWritingExportReadiness({project}),input={revision:12,artifactDigest:readiness.artifactDigest,checks:checks(),reflection:' '+reflection+' '},record=validateStudentExportReview(input,readiness);assert.deepEqual(Object.keys(record).sort(),['artifactDigest','checks','reflection','version']);assert.equal(record.reflection,reflection);assert.equal(record.checks.facts,true);
  const invalid=[null,{}, {...input,checks:{...checks(),facts:false}},{...input,checks:{...checks(),authorship:true}},{...input,reflection:'x'.repeat(59)},{...input,reflection:'x'.repeat(2001)},{...input,reflection:reflection+'\u0000private-paper'},{...input,reviewedAt:123},{...input,aiFreeCertified:true},{...input,artifactDigest:'bad'}];
  for(const value of invalid)assert.throws(()=>validateStudentExportReview(value,readiness),error=>error.status===400&&error.code==='invalid_export_review'&&!/private-paper/.test(error.message));
  assert.throws(()=>validateStudentExportReview({...input,artifactDigest:'sha256:'+'0'.repeat(64)},readiness),error=>error.status===409&&error.code==='export_review_stale');
  for(const invalidReadiness of[{...readiness,status:'unknown'},{...readiness,version:2},{...readiness,blockers:[{code:'a-future-hard-blocker'}]},{...readiness,blockers:null}])assert.throws(()=>validateStudentExportReview(input,invalidReadiness),error=>error.status===409&&error.code==='export_review_blocked');
});

test('incomplete attestations, old timestamps and malformed evidence fail closed without raw paper diagnostics',async()=>{
  for(const update of[project=>{project.exportReview.reviewedAt=100;},project=>{project.exportReview.checks.aiPolicy=false;},project=>{project.exportReview.reflection='short';},project=>{project.exportReview.version=2;}]){const project=await approved();update(project);assert.equal((await buildWritingExportReadiness({project})).canExport,false);}
  const project=await revised();project.artifact.sources=[{id:'S1',url:'https://127.0.0.1/private-paper'}];const readiness=await buildWritingExportReadiness({project});assert.equal(readiness.status,'blocked');assert(codes(readiness).includes('source-check-unavailable'));assert.doesNotMatch(JSON.stringify(readiness),/127\.0\.0\.1|private-paper/);
  assert.equal((await buildWritingExportReadiness()).status,'blocked');await assert.rejects(hashWritingContent(''),error=>error.status===400&&error.code==='invalid_student_revision');
});

test('the review digest binds retained evidence and metadata while canonical key order stays stable',async()=>{
  const project=await revised(sourced('“'+passage+'” [S1]')),initial=await buildWritingExportReadiness({project});project.exportReview={...validateStudentExportReview({artifactDigest:initial.artifactDigest,checks:checks(),reflection},initial),reviewedAt:300};
  project.artifact.sourceChecks.checkedSources[0].contentExcerpt='The retained source passage changed.';const changed=await buildWritingExportReadiness({project});assert.notEqual(changed.artifactDigest,initial.artifactDigest);assert.equal(changed.canExport,false);
  const restored=await approved();restored.artifact.sources=[{id:'S1',title:'Reading',url:'https://openstax.org/reading',excerpt:'A synthetic reading.',onlineEvidence:{retrievedAt:100,excerptSha256:'synthetic-hash'}}];const first=await buildWritingExportReadiness({project:restored});restored.artifact.sources[0].onlineEvidence={excerptSha256:'synthetic-hash',retrievedAt:100};assert.equal((await buildWritingExportReadiness({project:restored})).artifactDigest,first.artifactDigest);restored.artifact.sources[0].publicationDate='2026-11-01';assert.notEqual((await buildWritingExportReadiness({project:restored})).artifactDigest,first.artifactDigest);
});

test('bibliography-only documents and oversized evidence fail closed; quoted code examples are not unfinished instructions',async()=>{
  const empty=await revised();empty.artifact.content='References\n\nA listed reading.';empty.artifact.studentRevision.contentDigest=await hashWritingContent(empty.artifact.content);assert(codes(await buildWritingExportReadiness({project:empty})).includes('empty-body'));
  const oversized=await revised();oversized.artifact.sources=[{id:'S1',title:'Reading',url:'https://openstax.org/reading',onlineEvidence:{a:'x'.repeat(100000),b:'x'.repeat(100000),c:'x'.repeat(100000),d:'x'.repeat(100000)}}];const receipt=await buildWritingExportReadiness({project:oversized});assert.equal(receipt.status,'blocked');assert(codes(receipt).includes('invalid-review-context'));
  const code=await revised();code.artifact.content+='\n\n```text\n\n[TODO: write this example.]\n\n```';code.artifact.studentRevision.contentDigest=await hashWritingContent(code.artifact.content);assert(!codes(await buildWritingExportReadiness({project:code})).includes('unfinished-content'));
});
