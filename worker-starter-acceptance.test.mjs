/** Actual native Worker boundary. Synthetic identities, in-memory D1 and mocked private RPCs only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import PlanStarter from './dist/plan-starter.js';
import Audit from './dist/audit-curriculum.js';
import Sheet from './dist/sheet-state.js';
import {LocalD1} from './scripts/benchmark-scale.mjs';

// File URLs preserve the real native Worker's relative lazy-module imports.
const worker=(await import(pathToFileURL(resolve(import.meta.dirname,'outputs/cloudflare/runtime/worker.mjs')).href)).default;
const origin='https://starter-worker.synthetic.invalid',identityOrigin='https://identity.synthetic.invalid';
const ids={alice:'11111111-1111-4111-8111-111111111111',bob:'22222222-2222-4222-8222-222222222222'};
const seeds=JSON.parse(readFileSync(new URL('./dist/data/plan-starters.json',import.meta.url),'utf8')).items;
const clone=value=>JSON.parse(JSON.stringify(value));
function outline(overrides={}){return{
 kind:'degree-plan-starter',version:1,schoolId:'worker-demo',schoolName:'Synthetic University',programName:'Business BS',catalogYear:'2026-2027',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:'https://college.example.edu/catalog/business',
 requirements:[{id:'eng-101',code:'ENG 101',title:'English Composition',credits:3,section:'General education'},{id:'math',title:'Mathematics requirement',credits:6,section:'General education'}],
 policies:{externalMaxCredits:{value:90,status:'published',sourceUrl:'https://college.example.edu/transfer'}},choices:[],...overrides
};}
function fixture(t){
 const DB=new LocalD1(),calls={auth:[],assets:[],rpc:[],outside:[]},privatePlans=new Map(),privateProfiles=new Map();let clock=1795996800000;
 t.after(()=>DB.close());
 const tokenOwner=headers=>{const token=new Headers(headers).get('Authorization');return token==='Bearer verified-alice'?ids.alice:token==='Bearer verified-bob'?ids.bob:null;};
 const responseError=(message,status)=>Response.json({code:'PT'+status,message},{status});
 const env={
  DB,PORTAL_STORAGE_BACKEND:'supabase',PORTAL_SUPABASE_URL:identityOrigin,PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_starter_worker_synthetic',
  // Neither a caller header nor an injected environment identity may select the actor.
  PORTAL_USER:{id:'sb-forged-environment-owner',email:'forged@example.invalid'},PORTAL_USER_ACCESS_TOKEN:'forged-environment-token',
  PORTAL_AUTH_FETCH:async(address,settings={})=>{
   assert.equal(address,identityOrigin+'/auth/v1/user');const actor=tokenOwner(settings.headers);calls.auth.push(actor);
   return actor?Response.json({id:actor,email:(actor===ids.alice?'alice':'bob')+'@private.synthetic.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'}):Response.json({error:'Invalid synthetic token'},{status:401});
  },
  PORTAL_DATA_FETCH:async(address,settings={})=>{
   const parsed=new URL(address),name=parsed.pathname.split('/').at(-1),body=JSON.parse(settings.body),actor=tokenOwner(settings.headers);calls.rpc.push({name,body:clone(body),actor});
   assert.equal(parsed.origin,identityOrigin);assert.match(parsed.pathname,/^\/rest\/v1\/rpc\/degreesteps_/);assert.equal(settings.redirect,'manual');
   assert.equal(new Headers(settings.headers).get('apikey'),env.PORTAL_SUPABASE_PUBLISHABLE_KEY);
   if(!actor||body.p_actor_id!==actor)return responseError('owner_mismatch',403);
   const key=actor+':'+body.p_id;
   if(name==='degreesteps_plan_save'){
    const previous=privatePlans.get(key);if(body.p_revision!==null&&(!previous||previous.revision!==body.p_revision))return responseError(previous?'revision_conflict':'plan_not_found',previous?409:404);
    if(body.p_revision===null&&!body.p_consent)return responseError('consent_required',400);
    privateProfiles.set(actor,{id:'sb-'+actor,alias:'Synthetic student'});
    const item={id:body.p_id,title:body.p_title,school:body.p_state.profile.school,degree:body.p_state.profile.degree,state:clone(body.p_state),revision:previous?previous.revision+1:1,createdAt:previous?.createdAt||++clock,updatedAt:++clock};privatePlans.set(key,item);return Response.json(item);
   }
   if(name==='degreesteps_plan_get')return privatePlans.has(key)?Response.json(privatePlans.get(key)):responseError('plan_not_found',404);
   if(name==='degreesteps_plan_list')return Response.json([...privatePlans.entries()].filter(([key])=>key.startsWith(actor+':')).map(([,item])=>{const{state,...metadata}=item;return metadata;}));
   throw Error('Unexpected private RPC in starter acceptance: '+name);
  },
  ASSETS:{async fetch(request){const path=new URL(request.url).pathname;calls.assets.push(path);try{return new Response(readFileSync(new URL('./dist'+path,import.meta.url)));}catch{return new Response('Missing synthetic asset',{status:404});}}}
 };
 t.mock.method(globalThis,'fetch',async(...args)=>{calls.outside.push(String(args[0]));throw Error('Live HTTP is forbidden in the Worker starter acceptance test.');});
 const pending=[],ctx={waitUntil(promise){pending.push(promise);}};
 async function call(path,{method='GET',user,body,headers={}}={}){
  const h={...(user?{Cookie:'__Host-degreepath_access=verified-'+user}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json','X-Community-Request':'1','X-Portal-Request':'1'}),...headers};
  const response=await worker.fetch(new Request(origin+path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})}),env,ctx),raw=await response.text();let data;try{data=JSON.parse(raw);}catch{data={nonJson:raw.slice(0,300)};}
  await Promise.all(pending.splice(0));return{status:response.status,body:data,headers:response.headers};
 }
 async function publish(snapshot=outline(),extra={}){const result=await call('/api/plan-starters',{method:'POST',user:'alice',body:{snapshot,consent:true,alias:'Alice Learner',...extra}});assert.equal(result.status,201,JSON.stringify(result.body));return result.body.item;}
 return{DB,env,calls,call,publish,privatePlans,privateProfiles};
}

test('native starter discovery is public and creates no member or private account',async t=>{
 const f=fixture(t),result=await f.call('/api/plan-starters');
 assert.equal(result.status,200,JSON.stringify(result.body));assert.deepEqual(result.body.items,[]);assert.match(result.headers.get('Cache-Control'),/no-store/);
 assert.equal((await f.call('/api/portal/session')).body.user,null);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,0);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_profiles').get().n,0);assert.equal(f.privateProfiles.size,0);
 assert.equal(f.DB.events.filter(event=>event.write).length,0);assert.equal(f.calls.auth.length,0);assert.equal(f.calls.rpc.length,0);assert.equal(f.calls.outside.length,0);
});

test('the native Worker rejects forged actor headers and environment identity before public writes',async t=>{
 const f=fixture(t),result=await f.call('/api/plan-starters',{method:'POST',headers:{'oai-authenticated-user-id':'sb-'+ids.alice,'oai-authenticated-user-email':'alice@private.synthetic.invalid'},body:{snapshot:outline(),consent:true,alias:'Forged student'}});
 assert.equal(result.status,401,JSON.stringify(result.body));assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,0);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,0);assert.equal(f.calls.auth.length,0);
});

test('verified native sign-in publishes a community outline, rejects private payloads and cannot grant academic approval',async t=>{
 const f=fixture(t);
 for(const snapshot of[{...outline(),transcript:[{studentId:'PRIVATE-STUDENT-ID'}]},{...outline(),academicReviewed:true},{...outline(),requirements:[{...outline().requirements[0],grade:'A'}]}]){
  const result=await f.call('/api/plan-starters',{method:'POST',user:'alice',body:{snapshot,consent:true,alias:'Alice Learner'}});assert.equal(result.status,400,JSON.stringify(result.body));
 }
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,0,'Invalid snapshots must not create public profiles.');
 const published=await f.call('/api/plan-starters',{method:'POST',user:'alice',headers:{'oai-authenticated-user-id':'sb-'+ids.bob},body:{snapshot:outline(),consent:true,alias:'Alice Learner'}});
 assert.equal(published.status,201,JSON.stringify(published.body));const item=published.body.item;
 assert.equal(f.DB.sqlite.prepare('SELECT user_id FROM community_plan_starters').get().user_id,'sb-'+ids.alice);assert.equal(item.author.alias,'Alice Learner');assert.equal(item.reviewStatus,'community');assert.notEqual(item.academicReviewed,true);
 assert.equal(item.snapshot.policies.externalMaxCredits.status,'proposed');assert.equal(item.choiceCount,0);assert.equal(item.outlinedCredits,9);assert.equal(item.unallocatedCredits,111);
 const publicResult=await f.call('/api/plan-starters/'+item.id);assert.equal(publicResult.status,200);assert.equal(publicResult.body.item.author.isYou,false);
 const serialized=JSON.stringify(publicResult.body);for(const privateValue of[ids.alice,ids.bob,'private.synthetic.invalid','PRIVATE-STUDENT-ID','forged-environment-token'])assert.ok(!serialized.includes(privateValue),privateValue);
 assert.equal(f.privateProfiles.size,0);assert.equal(f.calls.rpc.length,0);assert.equal(f.calls.outside.length,0);
});

test('native seed-parent attribution reads the actual immutable seed asset rather than trusting supplied environment data',async t=>{
 const f=fixture(t),seed=seeds.find(item=>item.snapshot?.requirements?.length);assert.ok(seed);
 f.env.PLAN_STARTER_SEEDS=[{id:'forged-seed',revision:1,snapshot:outline()}];
 const bad=await f.call('/api/plan-starters',{method:'POST',user:'alice',body:{snapshot:outline(),consent:true,alias:'Alice Learner',parent:{id:'forged-seed',revision:1}}});assert.equal(bad.status,400);
 assert.ok(f.calls.assets.includes('/data/plan-starters.json'),'The real native immutable-asset loader must supply parent seeds.');
 const item=await f.publish(seed.snapshot,{parent:{id:seed.id,revision:seed.revision}});assert.deepEqual(item.parent,{id:seed.id,revision:seed.revision,kind:'seed'});assert.equal(item.snapshot.programName,seed.snapshot.programName);
 const wrongRevision=await f.call('/api/plan-starters',{method:'POST',user:'alice',body:{snapshot:outline(),consent:true,parent:{id:seed.id,revision:seed.revision+999}}});assert.equal(wrongRevision.status,400);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,1);
});

test('native revisions enforce verified ownership and stale-write protection without replacing immutable history',async t=>{
 const f=fixture(t),item=await f.publish(),changed=outline({details:'New academic context for revision two.'});
 const stranger=await f.call('/api/plan-starters/'+item.id,{method:'PATCH',user:'bob',body:{snapshot:changed,expectedRevision:1,consent:true}});assert.equal(stranger.status,403);
 const updated=await f.call('/api/plan-starters/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:changed,expectedRevision:1,consent:true}});assert.equal(updated.status,200,JSON.stringify(updated.body));assert.equal(updated.body.item.revision,2);
 const stale=await f.call('/api/plan-starters/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:outline({details:'Would overwrite newer work.'}),expectedRevision:1,consent:true}});assert.equal(stale.status,409);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,2);
 const original=await f.call('/api/plan-starters/'+item.id+'?revision=1');assert.equal(original.status,200);assert.equal(original.body.item.revision,1);assert.equal(original.body.item.snapshot.details,undefined);
 assert.equal((await f.call('/api/plan-starters/'+item.id)).body.item.snapshot.details,changed.details);assert.equal(f.calls.outside.length,0);
});

test('a private starter survives the native authenticated account RPC round trip while its public copy excludes learning and notes',async t=>{
 const f=fixture(t),entry=PlanStarter.createEntry(outline(),{id:'student-audit-native-acceptance'}),initial=Sheet.initialize(null,null,{pathways:[]});
 const state=Audit.commit(initial,entry,{catalog:{pathways:[]}});
 state.learning=[{id:'private-course-1',provider:'College',code:'PRIVATE101',title:'Private existing course',credits:3,creditSystem:'semester',status:'earned',evaluations:[]}];
 state.sheet={...state.sheet,notes:{[entry.model.id]:{'eng-101':'Private advisor note stays private.'}}};
 const before=clone(state),saved=await f.call('/api/portal/plans',{method:'POST',user:'alice',body:{title:'My starter plan',state,consent:true}});
 assert.equal(saved.status,201,JSON.stringify(saved.body));assert.deepEqual(state,before);
 const id=saved.body.item.id,restored=await f.call('/api/portal/plans/'+id,{user:'alice'});assert.equal(restored.status,200,JSON.stringify(restored.body));assert.deepEqual(restored.body.item.state,state);
 assert.equal((await f.call('/api/portal/plans/'+id,{user:'bob'})).status,404);
 const listing=await f.call('/api/portal/plans',{user:'alice'});assert.equal(listing.status,200);assert.equal(listing.body.items.length,1);assert.ok(!JSON.stringify(listing.body).includes('Private advisor note'));
 const snapshot=PlanStarter.exportSnapshot(restored.body.item.state.customCurricula[0]),published=await f.publish(snapshot);
 const publicCopy=await f.call('/api/plan-starters/'+published.id),encoded=JSON.stringify(publicCopy.body);
 for(const value of['Private advisor note','PRIVATE101','private-course-1','Private existing course'])assert.ok(!encoded.includes(value),value);
 assert.equal(f.privatePlans.size,1);assert.equal(f.privateProfiles.size,1);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_profiles').get().n,0,'Production private storage must not silently fall back to local D1.');
 assert.ok(f.calls.rpc.every(call=>call.body.p_actor_id===call.actor));assert.equal(f.calls.outside.length,0);
});
