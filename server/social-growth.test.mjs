/** Social Growth Engine: owner-only APIs, publishers, cron, UTM funnel and grounded generation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {handleOwnerConsole} from './owner-console.mjs';
import {handleSocialAttribution,runDueSocialPosts,generateSocialBatch,buildTrackedUrl,funnelRollup} from './social-growth.mjs';
import {buildPublishRequest,publishSocialPost,platformCredentialStatus} from './social-publishers.mjs';

const origin='https://degreesteps.example',owner='sb-11111111-1111-4111-8111-111111111111',other='sb-22222222-2222-4222-8222-222222222222';
const hash=value=>createHash('sha256').update(value).digest('hex'),now=Date.parse('2026-12-19T12:00:00Z');
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
const catalog={
  plans:[{id:'snhu-ba-psychology',school:'Southern New Hampshire University',title:'BA Psychology',page:'/degree-plans/snhu-ba-psychology/',total:120,outside:90,university:30,savings:{min:12000,max:18000}}],
  doctoral:[{id:'south-college-dba',school:'South College',title:'Doctor of Business Administration (DBA)',estimate:{fastest:{months:12}}}],
  transfers:[{path:'/transfer/sophia/soph-0015-english-composition-i/',title:'Sophia English Composition I'}]
};

function fixture(t,overrides={}){
  const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
  for(const entry of journal.entries)sqlite.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
  t.after(()=>sqlite.close());
  const DB={prepare(sql){assert.doesNotMatch(sql,/\b(?:CREATE|ALTER|DROP)\b/i);const prepared=sqlite.prepare(sql);return{bind:(...args)=>({first:async()=>prepared.get(...args)||null,all:async()=>({results:prepared.all(...args)}),run:async()=>({meta:{changes:Number(prepared.run(...args).changes)}})})};},async batch(items){sqlite.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
  const env={DB,PORTAL_USER:{id:owner,email:'owner@example.edu'},OWNER_CONSOLE_SUBJECT_SHA256:hash(owner),OWNER_NOW:()=>now,SOCIAL_PUBLIC_DATA:catalog,...overrides};
  async function call(path,{method='GET',body,user=env.PORTAL_USER,headers={}}={}){
    const h={...headers};if(method!=='GET'){if(!Object.hasOwn(h,'Origin'))h.Origin=origin;if(!Object.hasOwn(h,'X-Portal-Request'))h['X-Portal-Request']='1';if(!Object.hasOwn(h,'Content-Type'))h['Content-Type']='application/json';}
    const response=await handleOwnerConsole(new Request(origin+'/api/owner'+path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,PORTAL_USER:user});
    return{status:response.status,body:await response.json(),headers:response.headers};
  }
  return{sqlite,DB,env,call};
}

async function attribution(env,body,{headers={}}={}){
  const response=await handleSocialAttribution(new Request(origin+'/api/social/attribution',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Social-Request':'1',...headers},body:JSON.stringify(body)}),env);
  return{status:response.status,body:await response.json()};
}

test('social owner routes reject anonymous and non-owner callers before reading social tables',async t=>{
  const f=fixture(t);
  for(const user of [null,{id:other,email:'student@example.edu'}]){
    const result=await f.call('/social',{user});
    assert.equal(result.status,user?403:401);
    assert.match(result.headers.get('Cache-Control'),/no-store/);
  }
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='social_posts'").get().n,1);
});

test('owners can create, schedule and track a post with an automatic UTM URL',async t=>{
  const f=fixture(t);
  const created=await f.call('/social/posts',{method:'POST',body:{platform:'x',pillar:'plan_breakdown',title:'SNHU psychology split',body:'Southern New Hampshire University BA Psychology is 90 outside credits and 30 university credits.',targetPath:'/degree-plans/snhu-ba-psychology/'}});
  assert.equal(created.status,201,JSON.stringify(created.body));
  assert.equal(created.body.item.trackedUrl,buildTrackedUrl({platform:'x',pillar:'plan_breakdown',postId:created.body.item.id,targetPath:'/degree-plans/snhu-ba-psychology/'}));
  assert.match(created.body.item.trackedUrl,/utm_source=x/);
  assert.match(created.body.item.trackedUrl,/utm_medium=social/);
  assert.match(created.body.item.trackedUrl,/utm_campaign=plan_breakdown/);
  const scheduled=await f.call('/social/posts/'+created.body.item.id,{method:'PATCH',body:{status:'scheduled',scheduledFor:'2026-12-19T11:00:00.000Z'}});
  assert.equal(scheduled.status,200);assert.equal(scheduled.body.item.status,'scheduled');
  const listed=await f.call('/social/posts?platform=x&status=scheduled');
  assert.equal(listed.body.items.length,1);
});

test('publisher adapters format platform requests and fail closed without Worker secrets',async()=>{
  const post={platform:'x',body:'Open the researched plan.',trackedUrl:'https://degreesteps.com/degree-plans/snhu-ba-psychology/?utm_source=x&utm_medium=social&utm_campaign=plan_breakdown&utm_content=post-1'};
  assert.equal(platformCredentialStatus({}).x.configured,false);
  assert.equal(buildPublishRequest('x',post,{}).error,'Platform credentials not configured in Worker secrets');
  const x=buildPublishRequest('x',post,{SOCIAL_X_USER_TOKEN:'user-token'});
  assert.equal(x.ok,true);assert.equal(x.request.url,'https://api.x.com/2/tweets');assert.match(x.request.body.text,/utm_source=x/);
  const linkedin=buildPublishRequest('linkedin',{...post,platform:'linkedin'},{SOCIAL_LINKEDIN_ACCESS_TOKEN:'li',SOCIAL_LINKEDIN_ORG_URN:'urn:li:organization:1'});
  assert.equal(linkedin.request.url,'https://api.linkedin.com/rest/posts');assert.equal(linkedin.request.body.author,'urn:li:organization:1');
  const ig=buildPublishRequest('instagram',{...post,platform:'instagram',mediaUrl:'https://degreesteps.com/og.png'},{SOCIAL_IG_ACCESS_TOKEN:'ig',SOCIAL_IG_USER_ID:'1789'});
  assert.match(ig.request.create.url,/\/1789\/media$/);
  const tiktok=buildPublishRequest('tiktok',{...post,platform:'tiktok',mediaUrl:'https://degreesteps.com/video.mp4'},{SOCIAL_TIKTOK_ACCESS_TOKEN:'tt'});
  assert.equal(tiktok.mode,'draft');assert.match(tiktok.request.url,/inbox\/video\/init/);
  const missing=await publishSocialPost(post,{});
  assert.equal(missing.ok,false);assert.equal(missing.error,'Platform credentials not configured in Worker secrets');
});

test('the due-post runner publishes scheduled posts and records missing-secret failures without throwing',async t=>{
  const f=fixture(t);
  const created=await f.call('/social/posts',{method:'POST',body:{platform:'linkedin',pillar:'myth_bust',title:'Transfer myth',body:'A published maximum is not a personal evaluation.',targetPath:'/degree-plans/snhu-ba-psychology/',status:'scheduled',scheduledFor:'2026-12-19T11:00:00.000Z'}});
  assert.equal(created.status,201,JSON.stringify(created.body));
  const ran=await runDueSocialPosts(f.env,{now});
  assert.equal(ran.ran,1);assert.equal(ran.failed,1);assert.equal(ran.published,0);
  const row=f.sqlite.prepare('SELECT status,last_error FROM social_posts WHERE id=?').get(created.body.item.id);
  assert.equal(row.status,'failed');assert.equal(row.last_error,'Platform credentials not configured in Worker secrets');
  const ownerRun=await f.call('/social/run-due',{method:'POST',body:{}});
  assert.equal(ownerRun.status,200);
});

test('UTM attribution stores hashed sessions and rolls funnel conversion from real events',async t=>{
  const f=fixture(t);
  const visit=await attribution(f.env,{utm_source:'x',utm_medium:'social',utm_campaign:'plan_breakdown',utm_content:'post-1',event_type:'visit',path:'/degree-plans/snhu-ba-psychology/',session:'session-token-1'});
  assert.equal(visit.status,200);assert.equal(visit.body.recorded,true);
  const again=await attribution(f.env,{utm_source:'x',utm_medium:'social',utm_campaign:'plan_breakdown',utm_content:'post-1',event_type:'visit',path:'/degree-plans/snhu-ba-psychology/',session:'session-token-1'});
  assert.equal(again.body.recorded,false);
  for(const event_type of ['plan_view','email_capture','signup','plan_save','course_help_start']){
    assert.equal((await attribution(f.env,{utm_source:'x',utm_medium:'social',utm_campaign:'plan_breakdown',utm_content:'post-1',event_type,path:'/plan.html',session:'session-token-1'})).status,200);
  }
  const stored=f.sqlite.prepare('SELECT session_hash,event_type FROM social_utm_events').all();
  assert.equal(stored.length,6);assert.equal(stored[0].session_hash.length,64);assert.doesNotMatch(JSON.stringify(stored),/session-token-1/);
  const rollup=funnelRollup(stored);
  assert.equal(rollup.visit,1);assert.equal(rollup.signup,1);assert.equal(rollup.plan_save,1);assert.equal(rollup.conversionRate,3);
  const denied=await attribution(f.env,{utm_source:'x',utm_medium:'social',utm_campaign:'plan_breakdown',utm_content:'post-1',event_type:'visit',path:'/',session:'session-token-2'},{headers:{Origin:'https://evil.example'}});
  assert.equal(denied.status,403);
});

test('the 7-day generator uses real published plan credits, school names and tracked URLs',async t=>{
  const batch=generateSocialBatch(catalog,{now});
  assert.equal(batch.length,7);
  assert.deepEqual([...new Set(batch.map(item=>item.pillar))].sort(),['doctorate_fast_track','interactive_hook','myth_bust','plan_breakdown','transfer_hack']);
  const planPost=batch.find(item=>item.pillar==='plan_breakdown');
  assert.match(planPost.body,/Southern New Hampshire University/);
  assert.match(planPost.body,/90 outside/);
  assert.match(planPost.body,/30 at the university/);
  assert.match(planPost.body,/120 credits/);
  assert.equal(planPost.targetPath,'/degree-plans/snhu-ba-psychology/');
  assert.match(planPost.trackedUrl,/utm_content=/);
  assert.doesNotMatch(planPost.body,/9999 credits|invented savings/i);
  const f=fixture(t);
  const generated=await f.call('/social/generate-batch',{method:'POST',body:{}});
  assert.equal(generated.status,200,JSON.stringify(generated.body));
  assert.equal(generated.body.items.length,7);
  assert.equal(generated.body.grounded,true);
  const dash=await f.call('/social');
  assert.equal(dash.status,200);assert.equal(dash.body.accounts.length,4);assert.equal(dash.body.posts.length,7);
});
