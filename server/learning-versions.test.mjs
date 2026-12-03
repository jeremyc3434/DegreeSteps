import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleLearning } from './learning.mjs';
import { learningTestD1, learningMemoryStorage, learningProviderFixture, learningTestOrigin as origin, learningTestAlice as alice, learningTestBob as bob } from '../test-support/learning-memory.mjs';

// Step 3 Write: saved versions of the student's own text. No AI call is ever made here.
function fixture(t){
  const DB=learningTestD1(t),storage=learningMemoryStorage(),provider=learningProviderFixture();
  const env={DB,LEARNING_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_AI_CONFIGURED:true,LEARNING_RESOLVE_KEY:async()=>'synthetic-learning-api-key-not-real',LEARNING_FETCH:provider.fetcher,LEARNING_DATA_FETCH:storage.fetcher,LEARNING_HASH_SALT:'synthetic-learning-private-usage-salt',PORTAL_SUPABASE_URL:'https://identity.example.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_learning_test'};
  async function call(path,{method='GET',body,owner=alice}={}){
    const headers=method==='GET'?{}:{Origin:origin,'X-Learning-Request':'1','Content-Type':'application/json'};
    const token=owner===alice?'token-alice':'token-bob';
    const response=await handleLearning(new Request(origin+'/api/learning'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,PORTAL_USER:{id:'sb-'+owner,displayName:'Student'},PORTAL_USER_ACCESS_TOKEN:token});
    return{status:response.status,body:await response.json()};
  }
  async function create(kind,owner=alice){
    const course=(await call('/courses',{method:'POST',owner,body:{title:'BUS 210',provider:'Synthetic College',syllabus:''}})).body.item;
    const created=await call('/projects',{method:'POST',owner,body:{courseId:course.id,kind,title:'Case analysis',prompt:'Analyze one company decision.',rubric:'',studentNotes:'',sources:[]}});assert.equal(created.status,201,JSON.stringify(created.body));return created.body.item;
  }
  return{storage,provider,call,create};
}

test('each save appends a version with server-computed words and hash, and lists never carry the text',async t=>{
  const f=fixture(t),item=await f.create('writing');
  const draft='Netflix stopped renting DVDs in 2023.\r\nThat choice reflected its streaming strength.';
  const first=await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:draft,origin:'typed'}});
  assert.equal(first.status,201,JSON.stringify(first.body));
  assert.equal(first.body.item.wordCount,12);assert.equal(first.body.item.origin,'typed');assert.equal(first.body.item.content,undefined);
  assert.equal(first.body.item.contentHash,createHash('sha256').update(draft.replaceAll('\r\n','\n')).digest('hex'),'Line endings are normalized before hashing');
  const same=await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:draft}});
  assert.equal(same.status,200);assert.equal(same.body.unchanged,true);assert.equal(same.body.item.id,first.body.item.id,'Saving the same text keeps one version');
  const second=await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:draft+' It also cut costs.',origin:'pasted'}});
  assert.equal(second.status,201);assert.equal(second.body.item.origin,'pasted');
  const list=await f.call('/projects/'+item.id+'/versions');
  assert.equal(list.status,200);assert.deepEqual(list.body.items.map(v=>v.id),[second.body.item.id,first.body.item.id],'Newest first');
  assert.ok(list.body.items.every(v=>v.content===undefined),'Lists never include the text');
  const one=await f.call('/projects/'+item.id+'/versions/'+first.body.item.id);
  assert.equal(one.status,200);assert.equal(one.body.item.content,draft.replaceAll('\r\n','\n'));
  assert.equal(f.provider.calls.length,0,'Writing never calls AI');
  const project=await f.call('/projects/'+item.id);assert.equal(project.body.item.revision,item.revision,'Saving a version never changes the assignment revision');
});

test('versions reject empty, oversized, control-character and unknown-origin text, and only papers and posts have them',async t=>{
  const f=fixture(t),item=await f.create('writing');
  for(const [body,pattern] of [[{content:'   \n'},/Write something/],[{content:'x'.repeat(120001)},/120,000/],[{content:'bad\u0000text'},/can’t be saved/],[{content:'ok',origin:'ai'},/supported version source/],[{content:'ok',extra:1},/unsupported fields/],[{content:42},/must be text/]]){
    const result=await f.call('/projects/'+item.id+'/versions',{method:'POST',body});assert.equal(result.status,400,JSON.stringify(body).slice(0,60));assert.match(result.body.error,pattern);
  }
  const study=await f.create('study');
  const refused=await f.call('/projects/'+study.id+'/versions',{method:'POST',body:{content:'My work'}});assert.equal(refused.status,400);
  const discussion=await f.create('discussion');
  assert.equal((await f.call('/projects/'+discussion.id+'/versions',{method:'POST',body:{content:'My post'}})).status,201);
  assert.equal((await f.call('/projects/'+item.id+'/versions',{method:'DELETE',body:{}})).status,405);
  assert.equal((await f.call('/projects/'+item.id+'/versions/'+'e'.repeat(8)+'-eeee-4eee-8eee-'+'e'.repeat(12))).status,404);
});

test('another student cannot read or add versions',async t=>{
  const f=fixture(t),item=await f.create('writing');
  const saved=await f.call('/projects/'+item.id+'/versions',{method:'POST',body:{content:'My own paragraph.'}});assert.equal(saved.status,201);
  assert.equal((await f.call('/projects/'+item.id+'/versions',{owner:bob})).status,404);
  assert.equal((await f.call('/projects/'+item.id+'/versions/'+saved.body.item.id,{owner:bob})).status,404);
  assert.equal((await f.call('/projects/'+item.id+'/versions',{method:'POST',owner:bob,body:{content:'Not mine.'}})).status,404);
});
