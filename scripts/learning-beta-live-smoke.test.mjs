import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {betaStudentRevision,betaStudentRevisionFlow,writingBodyWordCount} from './learning-beta-live-smoke.mjs';
import {handleLearning} from '../server/learning.mjs';
import {learningTestD1,learningMemoryStorage,learningProviderFixture,learningTestOrigin as origin,learningTestAlice as alice} from '../test-support/learning-memory.mjs';

const words=count=>Array.from({length:count},()=> 'reasoning').join(' ');
const references='## References\nOriginal reference entries remain unchanged.\n';
const paper=count=>words(count)+'\n\n'+references;

test('synthetic revision adds a specific student decision at the lower boundary without padding or changing references',()=>{
  const original=paper(2375),result=betaStudentRevision(original);assert.equal(result.mode,'insert-student-reasoning');assert.equal(result.beforeBodyWords,2375);assert(result.afterBodyWords>2375&&result.afterBodyWords<=2625);assert.equal(writingBodyWordCount(result.content),result.afterBodyWords);assert(result.content.startsWith(words(2375)));assert(result.content.endsWith(references));assert.match(result.content,/I would first record why a sale was missed/);assert(result.changesSummary.length>=60);assert.equal(original,paper(2375));
});
test('an upper-bound paper uses only an explicit uncited student-view paragraph instead of truncating sourced work',()=>{
  const paragraph='I would evaluate this recommendation by first identifying the decision that needs to be made and the observations that would support it. My preference is to make a limited initial commitment, keep the assumptions visible, and reconsider the choice when relevant evidence changes.';
  const remainder=words(2625-writingBodyWordCount(paragraph)),original=paragraph+'\n\n'+remainder+'\n\n'+references,result=betaStudentRevision(original);assert.equal(result.beforeBodyWords,2625);assert.equal(result.mode,'replace-student-reasoning');assert(result.afterBodyWords>=2375&&result.afterBodyWords<=2625);assert(result.content.includes(remainder));assert(result.content.endsWith(references));assert.match(result.content,/record why a sale was missed/);assert(result.changesSummary.length>=60);
});
test('no safe edit is invented for invalid lengths or a full paper with no replaceable student viewpoint',()=>{
  for(const count of[2374,2626])assert.throws(()=>betaStudentRevision(paper(count)),/already pass/);
  assert.throws(()=>betaStudentRevision(paper(2625)),/No meaningful bounded/);assert.throws(()=>betaStudentRevision(words(2500)),/reference-list/);assert.throws(()=>betaStudentRevision('x'.repeat(48001)),/bounded saved paper/);
});

async function localFlowFixture(t){
  const DB=learningTestD1(t),storage=learningMemoryStorage(),original=paper(2500),provider=learningProviderFixture({artifact:{summary:'Original synthetic recommendation.',content:original,questions:[],checks:[],nextStep:'Read the original paper and make your own substantive changes.',quiz:[],flashcards:[],slides:[]}});
  const env={DB,LEARNING_ENABLED:'1',LEARNING_DRAFTS_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_PAPER_EXPORTS_ENABLED:'0',LEARNING_AI_CONFIGURED:true,LEARNING_RESOLVE_KEY:async()=>'synthetic-canary-provider-key-not-real',LEARNING_FETCH:provider.fetcher,LEARNING_DATA_FETCH:storage.fetcher,LEARNING_SOURCE_FETCH:async()=>new Response('<html><title>Synthetic public reading</title><main><p>A synthetic public page describes how classroom examples can help learners compare assumptions, distinguish observations from conclusions, and ask which information would change a decision.</p></main></html>',{headers:{'Content-Type':'text/html'}}),PORTAL_SUPABASE_URL:'https://identity.example.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_canary_test',PORTAL_USER:{id:'sb-'+alice,displayName:'Synthetic student'},PORTAL_USER_ACCESS_TOKEN:'token-alice'};
  const requests=[];
  async function api(path,{method='GET',body,expectedStatus}={}){
    requests.push({path,method,body});const response=await handleLearning(new Request(origin+path,{method,headers:{Origin:origin,'X-Learning-Request':'1',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env),data=await response.json();assert.equal(response.status,expectedStatus??200,JSON.stringify(data));return{data,durationMs:0};
  }
  const course=(await api('/api/learning/courses',{method:'POST',body:{title:'Synthetic operations course',provider:'DegreeSteps QA',syllabus:'Synthetic practice only; these are not graded assignments.'},expectedStatus:201})).data.item;
  const project=(await api('/api/learning/projects',{method:'POST',body:{courseId:course.id,kind:'writing',title:'Synthetic paper',prompt:'Write about 2,500 body words explaining a fictional recommendation.',rubric:'Approximately 2,500 body words; include a References section.',studentNotes:'My recommendation is conditional on the evidence available and on the decision being evaluated.',sources:[]},expectedStatus:201})).data.item;
  const originalRunId=randomUUID(),generated=(await api('/api/learning/projects/'+project.id+'/run',{method:'POST',body:{revision:project.revision,action:'draft',requestId:originalRunId}})).data;
  return{DB,storage,env,api,requests,provider,projectId:project.id,originalRunId,originalArtifact:generated.item.artifact,original};
}

test('operator student-flow scenario exercises real local routes without model calls, allowance changes or a download-pause bypass',async t=>{
  const f=await localFlowFixture(t),beforeCalls=f.provider.calls.length,beforeRows=f.DB.sqlite.prepare('SELECT count(*) AS n FROM learning_billing_runs').get().n,start=f.requests.length,captured=[];
  const result=await betaStudentRevisionFlow({...f,onEdited:partial=>captured.push(partial)});assert.equal(result.status,'passed');assert.equal(result.aiActionsRequested,0);assert.equal(result.paidPurchases,0);assert.equal(result.downloadsRemainPaused,true);assert.equal(result.originalHistoryUnchanged,true);assert.notEqual(result.editedArtifact.content,f.original.trimEnd());assert(result.editedArtifact.content.endsWith(references.trimEnd()));assert(result.afterBodyWords>=2375&&result.afterBodyWords<=2625);assert.deepEqual(result.usageAfter,result.usageBefore);assert.equal(result.reviewedExportReadiness.canExport,false);assert.deepEqual(result.reviewedExportReadiness.blockers.map(row=>row.code),['paper-downloads-paused']);assert.equal(result.reviewedExportReadiness.aiFreeCertified,false);assert.equal(result.reviewedExportReadiness.detectorAssessment,'not-performed');assert.equal(f.provider.calls.length,beforeCalls);assert.equal(f.DB.sqlite.prepare('SELECT count(*) AS n FROM learning_billing_runs').get().n,beforeRows);assert.equal(captured.length,1);assert.equal(captured[0].editedArtifact.content,result.editedArtifact.content);
  const requests=f.requests.slice(start);assert(!requests.some(row=>/\/run$|\/auth\/|\/billing\/checkout/.test(row.path)));const saves=requests.filter(row=>row.method==='PATCH');assert.equal(saves.length,1);assert(saves[0].body.changesSummary.length>=60);const attestations=requests.filter(row=>row.path.endsWith('/export-review'));assert.equal(attestations.length,2);assert(attestations[1].body.reflection.length>=60);assert.deepEqual(attestations[1].body.checks,{assignment:true,facts:true,sources:true,aiPolicy:true});assert.equal(attestations[1].body.artifactDigest,result.reviewedExportReadiness.artifactDigest);
});

test('the canary refuses an export-enabled host instead of claiming the beta download pause survived',async t=>{
  const f=await localFlowFixture(t);f.env.LEARNING_PAPER_EXPORTS_ENABLED='1';const before=f.provider.calls.length;await assert.rejects(betaStudentRevisionFlow(f),/pause must remain active/);assert.equal(f.provider.calls.length,before);assert(!f.requests.some(row=>row.path.endsWith('/draft')&&row.method==='PATCH'));
});
