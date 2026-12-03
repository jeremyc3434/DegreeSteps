import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readinessChecks, inTextCitations, referenceEntries, splitReferences } from './learning-readiness.mjs';
import { validateReadiness, readinessArtifact, findQuote } from './learning-coach.mjs';
import { READINESS_PROMPT_VERSION } from './prompts/readiness-v1.mjs';
import { handleLearning } from './learning.mjs';
import { learningTestD1, learningMemoryStorage, learningProviderFixture, learningTestOrigin as origin, learningTestAlice as alice } from '../test-support/learning-memory.mjs';

const project={kind:'writing',title:'Case analysis',prompt:'Analyze one company decision using two course concepts. Write 1,000-1,250 words in APA style with at least 3 scholarly sources.',rubric:'Analysis (40%): applies two concepts accurately.\nEvidence (30%): cites scholarly sources.\nWriting (30%): clear, APA formatted.'};
const draft='Netflix made the right call when it stopped renting DVDs in 2023. Its streaming brand was its main strength (Smith, 2020). Rivals were cheaper (Lee & Park, 2019; Jones et al., 2018, p. 4). As Brown (2021) argues, the DVD unit was a cost center.\n\nReferences\nSmith, J. (2020). Streaming wars. Journal of Media, 4(2), 1-10.\nLee, A., & Park, B. (2019). Platforms. Harvard Business Review.\nGarcia, M. (2017). Old media. Media Press.';

test('deterministic checks: length against the prompt, citations against the reference list, source count',()=>{
  const {items,stats}=readinessChecks({content:draft,project});
  const by=id=>items.find(item=>item.id===id);
  assert.equal(by('length').severity,'fix');assert.match(by('length').title,/^Add about \d{3} words$/);assert.match(by('length').detail,/1,000–1,250 words \(references not counted\)/);
  assert.equal(by('cite-jones-2018').severity,'fix');assert.equal(by('cite-jones-2018').quote,'Jones et al., 2018, p. 4','The quote is the exact text in the draft');
  assert.ok(draft.includes(by('cite-brown-2021').quote));
  assert.ok(!by('cite-smith-2020'),'Cited sources that are listed pass');
  assert.equal(by('refs-uncited').severity,'consider');assert.match(by('refs-uncited').detail,/Garcia \(2017\)/);
  assert.equal(by('source-count'),undefined,'3 listed sources meet "at least 3"');
  assert.equal(stats.format,'apa');assert.ok(stats.sentences>=4);
  const noList=readinessChecks({content:draft.split('\n\nReferences')[0],project});assert.equal(noList.items.find(i=>i.id==='refs-missing').severity,'fix');
  const fits=readinessChecks({content:('word '.repeat(1100)).trim(),project:{...project,prompt:'Write 1,000-1,250 words.'}});assert.equal(fits.items.find(i=>i.id==='length').severity,'ok');
  const long=readinessChecks({content:'This '+('very '.repeat(45))+'long sentence keeps going without a break.',project:{...project,prompt:'Write a paper.'}});assert.equal(long.items.find(i=>i.id==='long-sentences').severity,'consider');
  assert.deepEqual(inTextCitations('No citations here (see below).'),[]);
  assert.deepEqual(referenceEntries(splitReferences(draft).references).map(e=>e.surname+e.year),['smith2020','lee2019','garcia2017']);
});

test('coach feedback keeps only real quotes and instructions, never replacement wording',()=>{
  assert.equal(findQuote('its  streaming brand was its MAIN strength',draft),'Its streaming brand was its main strength');assert.equal(findQuote('a sentence that is not there',draft),'');
  const out=validateReadiness({rubric:[
    {criterion:'Analysis (40%)',status:'partly',quote:'Its streaming brand was its main strength',tip:'Name your second course concept and apply it to the DVD decision.'},
    {criterion:'Evidence (30%)',status:'met',quote:'an invented quote that does not appear',tip:''},
    {criterion:'Writing (30%)',status:'missing',quote:'',tip:'Rewrite it as "Netflix strategically pivoted toward a streaming-first model to capture growth."'}],
   thesis:{present:true,quote:'Netflix made the right call when it stopped renting DVDs in 2023.'},
   issues:[{kind:'evidence',quote:'Rivals were cheaper',tip:'Which source shows rivals were cheaper? Add the evidence.'},{kind:'argument',quote:'',tip:'Add: "The company clearly benefited from reduced overhead and stronger focus."'}]},{content:draft});
  assert.equal(out.rubric[0].quote,'Its streaming brand was its main strength');
  assert.equal(out.rubric[1].status,'partly','"Met" without a real quote is downgraded');assert.equal(out.rubric[1].quote,'');
  assert.equal(out.rubric[2].tip,'','A tip that hands over wording is dropped');
  assert.equal(out.thesis.present,true);assert.equal(out.issues.length,1,'An issue that only supplies wording is dropped');
  assert.throws(()=>validateReadiness({rubric:[]},{content:draft}),{code:'invalid_ai_response'});
  const artifact=readinessArtifact({checks:readinessChecks({content:draft,project}),review:out,version:{id:randomUUID(),contentHash:'a'.repeat(64)}});
  assert.equal(artifact.action,'check');assert.equal(artifact.coach.step,'check');assert.equal(artifact.coach.promptVersion,READINESS_PROMPT_VERSION);
  assert.deepEqual(artifact.coach.fix.map(i=>i.kind),['rubric','length','citations','citations','rubric','rubric'],'Missing rubric items first, then measured problems, then partial rubric items');
  assert.match(artifact.summary,/^6 to fix/);assert.equal(JSON.stringify(artifact).match(/detector|AI-writing|likelihood/i),null,'No AI-writing estimate anywhere');
});

function fixture(t){
  const DB=learningTestD1(t),storage=learningMemoryStorage(),provider=learningProviderFixture(),bodies=[];
  const env={DB,LEARNING_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_AI_CONFIGURED:true,LEARNING_RESOLVE_KEY:async()=>'synthetic-learning-api-key-not-real',LEARNING_FETCH:async(url,options)=>{bodies.push(JSON.parse(options.body));return provider.fetcher(url,options);},LEARNING_DATA_FETCH:storage.fetcher,LEARNING_HASH_SALT:'synthetic-learning-private-usage-salt',PORTAL_SUPABASE_URL:'https://identity.example.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_learning_test'};
  async function call(path,{method='GET',body}={}){
    const headers=method==='GET'?{}:{Origin:origin,'X-Learning-Request':'1','Content-Type':'application/json'};
    const response=await handleLearning(new Request(origin+'/api/learning'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,PORTAL_USER:{id:'sb-'+alice,displayName:'Alice'},PORTAL_USER_ACCESS_TOKEN:'token-alice'});
    return{status:response.status,body:await response.json()};
  }
  return{DB,provider,bodies,call};
}

test('Check reads the latest saved version, makes one bounded call and records the check workflow',async t=>{
  const f=fixture(t);
  const course=(await f.call('/courses',{method:'POST',body:{title:'BUS 210',provider:'Synthetic College',syllabus:''}})).body.item;
  const item=(await f.call('/projects',{method:'POST',body:{courseId:course.id,kind:'writing',title:project.title,prompt:project.prompt,rubric:project.rubric,studentNotes:'',sources:[]}})).body.item;
  const none=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action:'check',requestId:randomUUID()}});
  assert.equal(none.status,400);assert.equal(none.body.code,'student_input_needed');assert.equal(f.bodies.length,0,'No AI call without a saved draft');
  await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:'An older draft.'}});
  const saved=await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:draft}});
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:3000,output_tokens:400},content:[{type:'text',text:JSON.stringify({rubric:[{criterion:'Analysis (40%)',status:'met',quote:'Its streaming brand was its main strength',tip:''}],thesis:{present:true,quote:'Netflix made the right call when it stopped renting DVDs in 2023.'},issues:[]})}]}));
  const requestId=randomUUID(),result=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action:'check',requestId}});
  assert.equal(result.status,200,JSON.stringify(result.body));
  const artifact=result.body.item.artifact;assert.equal(artifact.action,'check');assert.equal(artifact.coach.versionId,saved.body.item.id,'The check is tied to the latest saved version');assert.equal(artifact.coach.contentHash,saved.body.item.contentHash);
  assert.equal(f.bodies.length,1);const body=f.bodies[0];assert.equal(body.tools,undefined);assert.match(body.system,/Step 4 of 4/);
  const input=JSON.parse(body.messages[0].content);assert.ok(input.draft.startsWith('Netflix made the right call'));assert.ok(!input.draft.includes('References'),'The reference list is not sent');
  const row=f.DB.sqlite.prepare('SELECT action,workflow,prompt_version,status FROM learning_billing_runs WHERE request_id=?').get(requestId);
  assert.deepEqual({...row},{action:'check',workflow:'check',prompt_version:READINESS_PROMPT_VERSION,status:'completed'});
});
