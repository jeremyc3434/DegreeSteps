import test from 'node:test';
import assert from 'node:assert/strict';
import { handleLearning } from './learning.mjs';
import { learningTestD1, learningMemoryStorage, learningProviderFixture, learningTestOrigin as origin, learningTestAlice as alice, learningTestBob as bob } from '../test-support/learning-memory.mjs';

// PR11: due dates and the graded/practice tag. Neither runs AI or changes the student's work.
function fixture(t){
  const DB=learningTestD1(t),storage=learningMemoryStorage(),provider=learningProviderFixture();
  const env={DB,LEARNING_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_AI_CONFIGURED:true,LEARNING_RESOLVE_KEY:async()=>'synthetic-learning-api-key-not-real',LEARNING_FETCH:provider.fetcher,LEARNING_DATA_FETCH:storage.fetcher,LEARNING_HASH_SALT:'synthetic-learning-private-usage-salt',PORTAL_SUPABASE_URL:'https://identity.example.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_learning_test'};
  async function call(path,{method='GET',body,owner=alice}={}){
    const headers=method==='GET'?{}:{Origin:origin,'X-Learning-Request':'1','Content-Type':'application/json'};
    const response=await handleLearning(new Request(origin+'/api/learning'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,PORTAL_USER:{id:'sb-'+owner,displayName:'Student'},PORTAL_USER_ACCESS_TOKEN:owner===alice?'token-alice':'token-bob'});
    return{status:response.status,body:await response.json()};
  }
  async function course(owner=alice){return(await call('/courses',{method:'POST',owner,body:{title:'BUS 210',provider:'Synthetic College',syllabus:''}})).body.item;}
  return{provider,call,course};
}
const DUE=Date.UTC(2026,11,9,4,59,59);

test('a due date and graded tag can be set at creation, listed, and changed without touching the work',async t=>{
  const f=fixture(t),c=await f.course();
  const created=await f.call('/projects',{method:'POST',body:{courseId:c.id,kind:'study',title:'Unit 4 set',prompt:'Problems 1-10',dueAt:DUE,graded:false}});
  assert.equal(created.status,201,JSON.stringify(created.body));assert.equal(created.body.item.dueAt,DUE);assert.equal(created.body.item.graded,false);
  const plain=await f.call('/projects',{method:'POST',body:{courseId:c.id,kind:'writing',title:'Case analysis',prompt:'Analyze one decision.'}});
  assert.equal(plain.body.item.dueAt,null);assert.equal(plain.body.item.graded,true,'Work is graded unless the student says practice');
  const list=await f.call('/projects');assert.deepEqual(list.body.items.map(item=>[item.title,item.dueAt]).sort(),[['Case analysis',null],['Unit 4 set',DUE]]);
  await f.call('/projects/'+plain.body.item.id,{method:'PATCH',body:{revision:plain.body.item.revision,studentNotes:'My notes about the case and its main decision.'}});
  const before=(await f.call('/projects/'+plain.body.item.id)).body.item;
  const moved=await f.call('/projects/'+plain.body.item.id+'/schedule',{method:'PATCH',body:{revision:before.revision,dueAt:DUE+86400000}});
  assert.equal(moved.status,200,JSON.stringify(moved.body));assert.equal(moved.body.item.dueAt,DUE+86400000);assert.equal(moved.body.item.revision,before.revision+1);
  assert.equal(moved.body.item.studentNotes,before.studentNotes);assert.equal(moved.body.item.status,before.status,'A new date never marks the work as changed');
  const cleared=await f.call('/projects/'+plain.body.item.id+'/schedule',{method:'PATCH',body:{revision:moved.body.item.revision,dueAt:null}});
  assert.equal(cleared.body.item.dueAt,null);
  const stale=await f.call('/projects/'+plain.body.item.id+'/schedule',{method:'PATCH',body:{revision:moved.body.item.revision,dueAt:DUE}});assert.equal(stale.status,409);
  assert.equal(f.provider.calls.length,0,'Dates never call AI');
});

test('schedule changes reject bad dates, other fields and other students',async t=>{
  const f=fixture(t),c=await f.course();
  const item=(await f.call('/projects',{method:'POST',body:{courseId:c.id,kind:'writing',title:'Essay',prompt:'Write about one decision.'}})).body.item;
  for(const body of [{revision:item.revision},{revision:item.revision,dueAt:'2026-12-09'},{revision:item.revision,dueAt:12},{revision:item.revision,dueAt:1.5},{revision:item.revision,graded:'yes'},{revision:item.revision,dueAt:DUE,title:'x'}]){
    const result=await f.call('/projects/'+item.id+'/schedule',{method:'PATCH',body});assert.equal(result.status,400,JSON.stringify(body));
  }
  assert.equal((await f.call('/projects',{method:'POST',body:{courseId:c.id,kind:'writing',title:'Essay',prompt:'Write.',dueAt:'soon'}})).status,400);
  assert.equal((await f.call('/projects/'+item.id+'/schedule',{method:'POST',body:{revision:item.revision,dueAt:DUE}})).status,405);
  assert.equal((await f.call('/projects/'+item.id+'/schedule',{method:'PATCH',owner:bob,body:{revision:item.revision,dueAt:DUE}})).status,404);
});
