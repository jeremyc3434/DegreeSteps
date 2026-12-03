import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { handleLearning } from './learning.mjs';
import { unstuckInput, validateUnstuck, validateAnswerCheck, revealsAnswer, unstuckArtifact } from './learning-coach.mjs';
import { UNSTUCK_PROMPT_VERSION } from './prompts/unstuck-v1.mjs';
import { learningTestD1, learningMemoryStorage, learningProviderFixture, learningTestOrigin as origin, learningTestAlice as alice } from '../test-support/learning-memory.mjs';

const problem='A train travels 240 miles in 4 hours. What is its average speed in miles per hour?';
const reply=fields=>({problemText:problem,finalAnswer:'60 mph',hint:'',exampleProblem:'',steps:[],answer:'',verdict:'',where:'',nextStep:'',...fields});

test('inputs: a problem or photo is required, graded is explicit, and photos only start with a hint',()=>{
  assert.deepEqual(unstuckInput('hint',{problem:' '+problem+' ',graded:true,mode:'hint'}),{problem,image:null,graded:true,mode:'hint'});
  assert.throws(()=>unstuckInput('hint',{problem:'',graded:true,mode:'hint'}),/Paste the problem/);
  assert.throws(()=>unstuckInput('hint',{problem,mode:'hint'}),/graded or practice/);
  assert.throws(()=>unstuckInput('hint',{problem,graded:true,mode:'answer'}),/hint, an example/);
  assert.throws(()=>unstuckInput('hint',{problem:'',graded:true,mode:'example',image:{mediaType:'image/jpeg',data:'aGVsbG8='}}),/Start with a hint/);
  assert.throws(()=>unstuckInput('hint',{problem,graded:true,mode:'hint',image:{mediaType:'image/gif',data:'aGVsbG8='}}),/JPEG or PNG/);
  assert.throws(()=>unstuckInput('answer_check',{problem,graded:true}),/answer and work/);
  assert.throws(()=>unstuckInput('answer_check',{problem,graded:true,answer:'60',mode:'hint'}),/unsupported fields/);
});

test('graded hints and answer checks never carry the answer; examples must be a different problem',()=>{
  assert.equal(revealsAnswer('The speed is 60 mph.','60 mph'),true);assert.equal(revealsAnswer('Divide the distance by the time.','60 mph'),false);
  const leak=validateUnstuck(reply({hint:'Divide 240 by 4 to get 60 mph.'}),{mode:'hint',level:2,input:{problem,graded:true}});
  assert.equal(leak.replaced,true);assert.doesNotMatch(leak.hint,/60/);
  const practice=validateUnstuck(reply({hint:'Divide 240 by 4 to get 60 mph.'}),{mode:'hint',level:2,input:{problem,graded:false}});assert.equal(practice.replaced,false,'Practice hints are left alone');
  const ok=validateUnstuck(reply({hint:'Speed is distance divided by time. Which numbers are those here?'}),{mode:'hint',level:1,input:{problem,graded:true}});assert.equal(ok.replaced,false);
  assert.throws(()=>validateUnstuck(reply({exampleProblem:problem,steps:['a','b']}),{mode:'example',level:1,input:{problem,graded:true}}),{code:'invalid_ai_response'});
  const example=validateUnstuck(reply({exampleProblem:'A car travels 150 miles in 3 hours. What is its average speed?',steps:['Speed is distance over time.','150 / 3 = 50.'],answer:'50 mph'}),{mode:'example',level:1,input:{problem,graded:true}});
  assert.equal(example.steps.length,2);assert.equal(example.answer,'50 mph');
  const check=validateAnswerCheck(reply({verdict:'incorrect',where:'You multiplied; the answer is 60 mph.',nextStep:'Use 60 mph.'}),{input:{problem,graded:true,answer:'960'}});
  assert.equal(check.withheld,true);assert.doesNotMatch(check.where+check.nextStep,/60 mph/);
  const right=validateAnswerCheck(reply({verdict:'correct',where:'ignored',nextStep:'Move on to the next problem.'}),{input:{problem,graded:true,answer:'60 mph'}});assert.equal(right.where,'');
  const artifact=unstuckArtifact(ok,{graded:true,problemHash:'a'.repeat(64)});assert.equal(artifact.action,'hint');assert.equal(artifact.coach.promptVersion,UNSTUCK_PROMPT_VERSION);
  assert.equal(JSON.stringify(artifact).includes('finalAnswer'),false,'The answer used for leak checks is never stored');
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

test('the hint ladder climbs per problem, solutions open only for practice after 2 hints, and nothing is stored from a photo',async t=>{
  const f=fixture(t);
  const course=(await f.call('/courses',{method:'POST',body:{title:'MATH 101',provider:'Synthetic College',syllabus:''}})).body.item;
  let item=(await f.call('/projects',{method:'POST',body:{courseId:course.id,kind:'study',title:'Unit 4 set',prompt:'Solve each problem and show your work.',rubric:'',studentNotes:'',sources:[]}})).body.item;
  f.provider.setOverride((url,options,body)=>{const input=JSON.parse(body.messages[0].content.at(-1).text);return Response.json({stop_reason:'end_turn',usage:{input_tokens:500,output_tokens:150},content:[{type:'text',text:JSON.stringify(reply(input.mode==='hint'?{hint:'Hint for level '+input.level+'. Which formula links distance and time?'}:input.mode==='solution'?{steps:['Speed = distance / time.','240 / 4 = 60.'],answer:'60 mph'}:{verdict:'incorrect',where:'You multiplied instead of dividing.',nextStep:'Divide the distance by the time.'}))}]});});
  const run=async(action,unstuck)=>{const result=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action,requestId:randomUUID(),unstuck}});if(result.status===200)item=result.body.item;return result;};
  const locked=await run('hint',{problem,graded:false,mode:'solution'});assert.equal(locked.status,403);assert.equal(locked.body.code,'solution_locked');
  for(const level of [1,2]){const hint=await run('hint',{problem,graded:false,mode:'hint'});assert.equal(hint.status,200,JSON.stringify(hint.body));assert.equal(hint.body.item.artifact.coach.level,level);}
  const solution=await run('hint',{problem:problem+'  ',graded:false,mode:'solution'});assert.equal(solution.status,200,JSON.stringify(solution.body));assert.equal(solution.body.item.artifact.coach.answer,'60 mph');
  const third=await run('hint',{problem,graded:false,mode:'hint'});assert.equal(third.body.item.artifact.coach.level,3);
  assert.equal((await run('hint',{problem,graded:false,mode:'hint'})).body.code,'hints_used');
  const other='Solve 2x + 3 = 11.';
  await run('hint',{problem:other,graded:true,mode:'hint'});await run('hint',{problem:other,graded:true,mode:'hint'});
  const graded=await run('hint',{problem:other,graded:false,mode:'solution'});assert.equal(graded.status,403,'Switching a graded problem to practice does not unlock the solution');
  const checked=await run('answer_check',{problem,graded:true,answer:'960 mph'});assert.equal(checked.status,200);assert.equal(checked.body.item.artifact.coach.verdict,'incorrect');
  const photo=await run('hint',{problem:'',graded:true,mode:'hint',image:{mediaType:'image/jpeg',data:Buffer.from('synthetic image').toString('base64')}});
  assert.equal(photo.status,200);assert.equal(photo.body.item.artifact.coach.problemText,problem,'The photo is transcribed to text');
  assert.equal(f.bodies.at(-1).messages[0].content[0].type,'image');assert.equal(JSON.stringify(photo.body).includes('synthetic image'),false);
  assert.equal(JSON.stringify([...f.DB.sqlite.prepare('SELECT * FROM learning_billing_runs').all()]).includes(Buffer.from('synthetic image').toString('base64')),false,'The photo is not stored');
  const rows=f.DB.sqlite.prepare("SELECT workflow,prompt_version FROM learning_billing_runs WHERE status='completed'").all();assert.ok(rows.every(row=>row.prompt_version===UNSTUCK_PROMPT_VERSION));assert.ok(rows.some(row=>row.workflow==='answer_check'));
});
