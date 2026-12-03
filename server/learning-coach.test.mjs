import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { handleLearning } from './learning.mjs';
import { validateUnderstand, understandArtifact, coachActionAllowed, validateOutline, questionsOnly, outlineArtifact, notesOverlap, OUTLINE_LIMITS } from './learning-coach.mjs';
import { OUTLINE_PROMPT_VERSION } from './prompts/outline-v1.mjs';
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
  assert.equal(coachActionAllowed('understand','writing'),true);assert.equal(coachActionAllowed('understand','quiz'),false);assert.equal(coachActionAllowed('outline','writing'),true);assert.equal(coachActionAllowed('outline','discussion'),true);assert.equal(coachActionAllowed('outline','study'),false);assert.equal(coachActionAllowed('check','writing'),true);assert.equal(coachActionAllowed('check','study'),false);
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

const notes='I want to analyze the Netflix decision to stop DVD rentals. SWOT: strength was streaming brand, threat was cheaper rivals. Porter five forces maybe for rivals. Source: the Harvard case from week 2.';
const outline={sections:[
  {heading:'Intro: your claim',points:['Netflix decision to stop DVD rentals'],gap:'What is your main claim about this decision?'},
  {heading:'SWOT strengths',points:['streaming brand was the strength'],gap:''},
  {heading:'Threats and rivals',points:['threat was cheaper rivals','Porter five forces for rivals'],gap:''},
  {heading:'Conclusion',points:[],gap:'What should a reader take away?'}],
  rubricMissing:['Evidence (30%)'],nextStep:'Write the SWOT section first.'};

test('the outline keeps the student\'s own phrases and enforces the prose limits',()=>{
  const clean=validateOutline(outline,{project:{kind:'writing',studentNotes:notes}});
  assert.equal(clean.problem,null);assert.equal(clean.outline.sections.length,4);assert.deepEqual(clean.outline.sections[2].points,['threat was cheaper rivals','Porter five forces for rivals']);
  assert.equal(clean.outline.sections[3].gap,'What should a reader take away?');assert.deepEqual(clean.outline.rubricMissing,['Evidence (30%)']);
  const invented=validateOutline({...outline,sections:[{heading:'Body',points:['Quantum supply chains revolutionized global logistics markets','streaming brand was the strength'],gap:''}]},{project:{kind:'writing',studentNotes:notes}});
  assert.deepEqual(invented.outline.sections[0].points,['streaming brand was the strength'],'A bullet that is not from the notes is dropped');assert.equal(invented.outline.droppedPoints,1);
  const long=validateOutline({...outline,sections:[{heading:'Body',points:['streaming '.repeat(OUTLINE_LIMITS.bulletWords+1).trim(),'streaming brand'],gap:''}]},{project:{studentNotes:notes}});
  assert.equal(long.problem,'bullet_length');assert.deepEqual(long.outline.sections[0].points,['streaming brand']);
  const prose=validateOutline({...outline,sections:[{heading:'Body',points:['Netflix rentals '.repeat(70).trim()],gap:'Why?'}]},{project:{studentNotes:notes}});assert.equal(prose.problem,'prose');
  const paragraph=validateOutline({...outline,sections:[{heading:'Body',points:['Netflix stopped DVD rentals in 2023. The streaming brand was strong.'],gap:'Why?'}]},{project:{studentNotes:notes}});assert.equal(paragraph.problem,'paragraph');
  const discussion=validateOutline(outline,{project:{kind:'discussion',studentNotes:notes}});assert.equal(discussion.outline.sections.length,OUTLINE_LIMITS.discussionSections);
  assert.throws(()=>validateOutline({sections:[]},{project:{studentNotes:notes}}),{code:'invalid_ai_response'});
  assert.throws(()=>validateOutline(null,{}),{code:'invalid_ai_response'});
  assert.ok(notesOverlap('cheaper rivals threat',notes)>0.9);assert.ok(notesOverlap('blockchain tokenomics',notes)<0.34);
  const questions=questionsOnly(clean.outline);assert.equal(questions.mode,'questions-only');assert.ok(questions.sections.every(section=>!section.points.length));
  const artifact=outlineArtifact(clean.outline,{notesDigest:'a'.repeat(64)});
  assert.equal(artifact.action,'outline');assert.equal(artifact.coach.step,'outline');assert.equal(artifact.coach.promptVersion,OUTLINE_PROMPT_VERSION);
  assert.equal(artifact.questions.length,2);assert.deepEqual(artifact.checks.map(c=>c.status),['missing']);for(const key of ['quiz','flashcards','slides','sources'])assert.deepEqual(artifact[key],[]);
});

test('Outline needs the student\'s notes, reads the saved brief, repairs once and then falls back to questions only',async t=>{
  const f=fixture(t),item=await f.create('writing');
  const tooShort=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action:'outline',requestId:randomUUID()}});
  assert.equal(tooShort.status,400);assert.equal(tooShort.body.code,'student_input_needed');assert.equal(f.bodies.length,0,'No AI call without notes');
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(brief)}]}));
  const understood=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:item.revision,action:'understand',requestId:randomUUID()}});assert.equal(understood.status,200);
  const saved=await f.call('/projects/'+item.id,{method:'PATCH',body:{revision:understood.body.item.revision,studentNotes:notes}});assert.equal(saved.status,200,JSON.stringify(saved.body));
  f.bodies.length=0;
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(outline)}]}));
  const requestId=randomUUID(),result=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:saved.body.item.revision,action:'outline',requestId}});
  assert.equal(result.status,200,JSON.stringify(result.body));const artifact=result.body.item.artifact;
  assert.equal(artifact.action,'outline');assert.equal(artifact.coach.mode,'outline');assert.equal(artifact.coach.repaired,false);assert.match(artifact.coach.notesDigest,/^[a-f0-9]{64}$/);
  assert.equal(f.bodies.length,1);const body=f.bodies[0];assert.equal(body.tools,undefined);assert.match(body.system,/Step 2 of 4/);assert.ok(body.max_tokens<=8000);
  const input=JSON.parse(body.messages[0].content);assert.equal(input.studentNotes,notes);assert.equal(input.assignmentBrief.task,brief.task,'The outline reads the saved Understand brief');
  const row=f.DB.sqlite.prepare('SELECT action,workflow,prompt_version,status FROM learning_billing_runs WHERE request_id=?').get(requestId);
  assert.deepEqual({...row},{action:'outline',workflow:'outline',prompt_version:OUTLINE_PROMPT_VERSION,status:'completed'});
  // A result that breaks the limits gets one repair call; a second break keeps only headings and questions.
  f.bodies.length=0;const broken={...outline,sections:outline.sections.map(section=>({...section,points:['Netflix stopped DVD rentals because streaming was cheaper. The brand was strong and rivals were weak.']}))};
  f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(broken)}]}));
  const fallback=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:result.body.item.revision,action:'outline',requestId:randomUUID()}});
  assert.equal(fallback.status,200,JSON.stringify(fallback.body));assert.equal(f.bodies.length,2,'Exactly one repair pass');assert.ok(JSON.parse(f.bodies[1].messages[0].content).repair);
  const fb=fallback.body.item.artifact.coach;assert.equal(fb.mode,'questions-only');assert.equal(fb.repaired,true);assert.ok(fb.sections.every(section=>!section.points.length));
  // A repair that comes back clean is used as-is.
  f.bodies.length=0;let calls=0;f.provider.setOverride(()=>Response.json({stop_reason:'end_turn',usage:{input_tokens:900,output_tokens:300},content:[{type:'text',text:JSON.stringify(calls++?outline:broken)}]}));
  const repaired=await f.call('/projects/'+item.id+'/run',{method:'POST',body:{revision:fallback.body.item.revision,action:'outline',requestId:randomUUID()}});
  assert.equal(repaired.status,200);assert.equal(repaired.body.item.artifact.coach.mode,'outline');assert.equal(repaired.body.item.artifact.coach.repaired,true);
  const homework=await f.create('study');
  const refused=await f.call('/projects/'+homework.id+'/run',{method:'POST',body:{revision:homework.revision,action:'outline',requestId:randomUUID()}});assert.equal(refused.status,400);
});
