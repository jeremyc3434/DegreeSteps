import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { handleLearning } from './learning.mjs';
import { validateUnderstand, understandArtifact, coachActionAllowed } from './learning-coach.mjs';
import { UNDERSTAND_PROMPT_VERSION } from './prompts/understand-v1.mjs';
import { learningTestD1, learningMemoryStorage, learningProviderFixture, learningTestOrigin as origin, learningTestAlice as alice } from '../test-support/learning-memory.mjs';

const project={kind:'writing',title:'Case analysis',prompt:'Analyze one decision by a company you know. Use two course concepts such as SWOT. Write 1,000-1,250 words in APA style with at least 2 scholarly sources. Due Friday.',rubric:'Analysis (40%): applies two concepts accurately.\nEvidence (30%): cites scholarly sources.\nWriting (30%): clear, APA formatted.'};
const brief={task:'Write a case analysis of one company decision using two course concepts.',wants:['Pick one specific company decision','Apply two course concepts accurately','Support claims with scholarly sources'],requirements:[{label:'Length',value:'1,000-1,250 words'},{label:'Style',value:'APA'},{label:'Sources',value:'At least 2 scholarly sources'},{label:'Sources',value:'5 peer-reviewed articles'},{label:'Due date',value:'Friday'}],rubric:[{criterion:'Analysis (40%)',lookFor:'Both concepts applied accurately to the decision.'},{criterion:'Evidence (30%)',lookFor:'Claims cite scholarly sources.'}],questions:['Which decision do you know well enough to analyze?','Which two concepts fit it best?'],unclear:['Does the 1,250-word cap include references?']};

test('the Understand brief keeps only grounded requirements and short lines',()=>{
  const out=validateUnderstand(brief,{project,course:{syllabus:''}});
  assert.equal(out.task,brief.task);assert.equal(out.wants.length,3);
  assert.deepEqual(out.requirements.map(r=>r.value),['1,000-1,250 words','APA','At least 2 scholarly sources'],'Invented numbers (5 articles) and due dates are dropped');
  assert.equal(out.rubric.length,2);assert.equal(out.questions.length,2);assert.equal(out.unclear.length,1);
  const noRubric=validateUnderstand(brief,{project:{...project,rubric:''}});assert.equal(noRubric.rubric.length,0,'No rubric means no invented rubric checklist');
  const lead=validateUnderstand({...brief,wants:['- 2 course concepts, applied','**Bold** claim','x '.repeat(40)]},{project});
  assert.deepEqual(lead.wants,['2 course concepts, applied','Bold claim'],'List markers are removed without eating numbers, and long prose is dropped');
  assert.throws(()=>validateUnderstand({...brief,task:''},{project}),{code:'invalid_ai_response'});
  assert.throws(()=>validateUnderstand({...brief,wants:['']},{project}),{code:'invalid_ai_response'});
  assert.throws(()=>validateUnderstand([],{project}),{code:'invalid_ai_response'});
  const many=validateUnderstand({...brief,wants:Array.from({length:9},(_,i)=>'Point '+i),questions:Array.from({length:9},(_,i)=>'Question '+i+'?'),rubric:Array.from({length:14},(_,i)=>({criterion:'C'+i,lookFor:'Look '+i}))},{project});
  assert.equal(many.wants.length,5);assert.equal(many.questions.length,3);assert.equal(many.rubric.length,10);
});

test('the stored artifact mirrors the brief into legacy fields for older views',()=>{
  const artifact=understandArtifact(validateUnderstand(brief,{project}),{kind:'writing'});
  assert.equal(artifact.action,'understand');assert.equal(artifact.summary,brief.task);assert.match(artifact.content,/What your instructor wants/);
  assert.equal(artifact.coach.step,'understand');assert.equal(artifact.coach.promptVersion,UNDERSTAND_PROMPT_VERSION);
  assert.deepEqual(artifact.checks.map(c=>c.status),['review','review']);for(const key of ['quiz','flashcards','slides','sources'])assert.deepEqual(artifact[key],[]);
  assert.match(understandArtifact(validateUnderstand(brief,{project}),{kind:'study'}).nextStep,/first problem/);
  assert.equal(coachActionAllowed('understand','writing'),true);assert.equal(coachActionAllowed('understand','quiz'),false);assert.equal(coachActionAllowed('outline','writing'),false);
});

function fixture(t){
  const DB=learningTestD1(t),storage=learningMemoryStorage(),provider=learningProviderFixture(),bodies=[];
  const env={DB,LEARNING_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_AI_CONFIGURED:true,LEARNING_RESOLVE_KEY:async()=>'synthetic-learning-api-key-not-real',LEARNING_FETCH:async(url,options)=>{bodies.push(JSON.parse(options.body));return provider.fetcher(url,options);},LEARNING_DATA_FETCH:storage.fetcher,LEARNING_HASH_SALT:'synthetic-learning-private-usage-salt',PORTAL_SUPABASE_URL:'https://identity.example.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_learning_test'};
  async function call(path,{method='GET',body}={}){
    const headers=method==='GET'?{}:{Origin:origin,'X-Learning-Request':'1','Content-Type':'application/json'};
    const response=await handleLearning(new Request(origin+'/api/learning'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,PORTAL_USER:{id:'sb-'+alice,displayName:'Alice'},PORTAL_USER_ACCESS_TOKEN:'token-alice'});
    return{status:response.status,body:await response.json()};
  }
  async function create(kind){
    const course=(await call('/courses',{method:'POST',body:{title:'BUS 210',provider:'Synthetic College',syllabus:'Week 2 covers SWOT.'}})).body.item;
    const created=await call('/projects',{method:'POST',body:{courseId:course.id,kind,title:project.title,prompt:project.prompt,rubric:project.rubric,studentNotes:'',sources:[]}});assert.equal(created.status,201,JSON.stringify(created.body));return created.body.item;
  }
  return{DB,provider,bodies,call,create};
}

test('Understand runs as one bounded call, saves the brief and records its own workflow',async t=>{
  const f=fixture(t),item=await f.create('writing');
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(brief)}]}));
  const requestId=randomUUID(),result=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action:'understand',requestId}});
  assert.equal(result.status,200,JSON.stringify(result.body));
  const artifact=result.body.item.artifact;assert.equal(artifact.action,'understand');assert.equal(artifact.coach.requirements.length,3);assert.match(artifact.coach.basisDigest,/^[a-f0-9]{64}$/);
  assert.equal(f.bodies.length,1,'No research or repair calls');const body=f.bodies[0];
  assert.equal(body.tools,undefined);assert.equal(body.output_config.format.type,'json_schema');assert.match(body.system,/Step 1 of 4/);assert.ok(body.max_tokens<=6000);
  const input=JSON.parse(body.messages[0].content);assert.equal(input.assignment.prompt,project.prompt);assert.equal(input.assignment.studentNotes,undefined,'Understand reads the assignment, not private notes');
  const row=f.DB.sqlite.prepare('SELECT action,workflow,prompt_version,status FROM learning_billing_runs WHERE request_id=?').get(requestId);
  assert.deepEqual({...row},{action:'understand',workflow:'understand',prompt_version:UNDERSTAND_PROMPT_VERSION,status:'completed'});
  const history=await f.call('/projects/'+item.id+'/history');assert.equal(history.body.items[0].action,'understand');
});

test('Understand works for homework, is refused for retired kinds and rejects an unusable brief without saving it',async t=>{
  const f=fixture(t),study=await f.create('study');
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(brief)}]}));
  const ok=await f.call('/projects/'+study.id+'/run',{method:'POST',body:{revision:study.revision,action:'understand',requestId:randomUUID()}});
  assert.equal(ok.status,200,JSON.stringify(ok.body));assert.match(ok.body.item.artifact.nextStep,/first problem/);
  const quiz=await f.create('quiz');
  const refused=await f.call('/projects/'+quiz.id+'/run',{method:'POST',body:{revision:quiz.revision,action:'understand',requestId:randomUUID()}});assert.equal(refused.status,400);
  const paper=await f.create('writing');f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify({...brief,task:''})}]}));
  const bad=await f.call('/projects/'+paper.id+'/run',{method:'POST',body:{revision:paper.revision,action:'understand',requestId:randomUUID()}});
  assert.equal(bad.status,502);assert.equal(bad.body.code,'invalid_ai_response');
  const after=await f.call('/projects/'+paper.id);assert.equal(after.body.item.artifact,null);
});
