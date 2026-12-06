import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handlePortal } from './portal.mjs';

const origin='https://degreesteps.example',pgOrigin='https://example.supabase.co';
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
class LocalD1{
  constructor(){this.sqlite=new DatabaseSync(':memory:');this.writes=[];this.sqlite.exec('PRAGMA foreign_keys=ON');for(const entry of journal.entries)this.sqlite.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));}
  prepare(sql){const query=this.sqlite.prepare(sql);return{bind:(...values)=>({first:async()=>query.get(...values)||null,all:async()=>({results:query.all(...values)}),run:async()=>{this.writes.push(sql);return{meta:{changes:Number(query.run(...values).changes)}};}})};}
  async batch(statements){this.sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());this.sqlite.exec('COMMIT');return results;}catch(error){this.sqlite.exec('ROLLBACK');throw error;}}
}
const clone=value=>JSON.parse(JSON.stringify(value));
function state(overrides={}){return{version:3,profile:{school:'Example University',degree:'B.S. Business',priority:'speed'},learning:[{id:'original-course',provider:'College',code:'MAT100',credits:3,status:'earned',evaluations:[{programId:'business',requirementId:'math',status:'confirmed'}]}],scenarios:{business:{optionSelections:{math:'outside-math'}}},sheet:{notes:{business:{math:'Private advising note; retain all punctuation.\nSecond line.'}}},journey:{view:'home',planReviewed:false},...overrides};}
function fixture(t,overrides={}){
  const DB=new LocalD1();t.after(()=>DB.sqlite.close());const calls=[],profiles=new Map(),plans=new Map(),markers=new Map(),savedItems=new Map();let counter=1000,failure=null;
  const key=(owner,id)=>owner+':'+id;
  const meta=item=>{const{state,...rest}=item;return clone(rest);};
  const list=(owner,p={})=>[...plans.entries()].filter(([key])=>key.startsWith(owner+':')).map(([,item])=>item).filter(item=>p.p_before_updated_at===null||p.p_before_updated_at===undefined||item.updatedAt<p.p_before_updated_at||item.updatedAt===p.p_before_updated_at&&item.id<p.p_before_id).sort((a,b)=>b.updatedAt-a.updatedAt||b.id.localeCompare(a.id)).slice(0,p.p_limit||10).map(meta);
  const fail=(message,status=409)=>({error:message,status});
  const provider=async(url,options)=>{
    if(options.redirect!=='manual')throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
    const parsed=new URL(url),name=parsed.pathname.split('/').at(-1),body=JSON.parse(options.body),headers=options.headers,owner=headers.Authorization==='Bearer token-alice'?alice:headers.Authorization==='Bearer token-bob'?bob:null;calls.push({url:parsed,name,body:clone(body),headers:{...headers},options});
    let result;
    if(failure){const value=typeof failure==='function'?failure({name,body,owner}):failure;if(value)result=fail(value.message||value,value.status||503);}
    if(!result&&(!owner||body.p_actor_id!==owner))result=fail('owner_mismatch',403);
    if(!result){
      const profile=()=>{if(!profiles.has(owner))profiles.set(owner,{id:'sb-'+owner,alias:'Student',createdAt:++counter,updatedAt:counter});return profiles.get(owner);};
      if(name==='degreesteps_profile_get')result=profile();
      else if(name==='degreesteps_profile_update'){result=profile();result.alias=body.p_alias;result.updatedAt=++counter;}
      else if(name==='degreesteps_saved_items_list')result={items:[...savedItems].filter(([id])=>id.startsWith(owner+':')).map(([,item])=>item)};
      else if(name==='degreesteps_saved_item_save'){
        const id=key(owner,body.p_href),prior=savedItems.get(id);
        if(body.p_revision===null&&prior)result={item:prior};
        else if(body.p_revision!==null&&!prior)result=fail('saved_item_not_found',404);
        else if(prior&&body.p_revision!==prior.revision)result=fail('revision_conflict');
        else{
          const stamp=++counter;
          const item={href:body.p_href,title:body.p_title,note:body.p_note??prior?.note??'',revision:(prior?.revision??0)+1,createdAt:prior?.createdAt??stamp,updatedAt:stamp};
          savedItems.set(id,item);result={item};
        }
      }else if(name==='degreesteps_saved_item_delete'){
        const id=key(owner,body.p_href),prior=savedItems.get(id);
        if(!prior)result=fail('saved_item_not_found',404);
        else if(body.p_revision!==prior.revision)result=fail('revision_conflict');
        else{savedItems.delete(id);result={deleted:true};}
      }
      else if(name==='degreesteps_plan_list')result=list(owner,body);
      else if(name==='degreesteps_plan_get')result=plans.get(key(owner,body.p_id))||fail('plan_not_found',404);
      else if(name==='degreesteps_plan_save'){
        const prior=plans.get(key(owner,body.p_id));
        if(body.p_revision===null){if(!body.p_consent)result=fail('consent_required',400);else if(list(owner).length>=10)result=fail('plan_limit');}
        else if(!prior)result=fail('plan_not_found',404);else if(prior.revision!==body.p_revision)result=fail('revision_conflict');
        if(!result){profile();const item={id:body.p_id,title:body.p_title,school:body.p_state.profile.school||'',degree:body.p_state.profile.degree||'',state:clone(body.p_state),revision:prior?prior.revision+1:1,createdAt:prior?.createdAt||++counter,updatedAt:++counter};plans.set(key(owner,item.id),item);result=item;}
      }else if(name==='degreesteps_plan_delete'){
        const prior=plans.get(key(owner,body.p_id));if(!prior)result=fail('plan_not_found',404);else if(prior.revision!==body.p_revision)result=fail('revision_conflict');else{plans.delete(key(owner,body.p_id));result={deleted:true,id:body.p_id};}
      }else if(name==='degreesteps_migration_status')result=markers.get(owner)||null;
      else if(name==='degreesteps_migrate_legacy'){
        const marker=markers.get(owner),staged=new Map(plans);
        if(marker&&marker.manifest!==body.p_manifest)result=fail('migration_source_changed');
        else if(marker)result={alreadyMigrated:true,imported:0,manifest:body.p_manifest,items:list(owner)};
        else{
          let imported=0;
          for(const item of body.p_items){const existing=staged.get(key(owner,item.id));if(existing&&(existing.revision!==item.revision||existing.title!==item.title||JSON.stringify(existing.state)!==JSON.stringify(item.state))){result=fail('revision_conflict');break;}if(!existing){if([...staged.keys()].filter(k=>k.startsWith(owner+':')).length>=10){result=fail('plan_limit');break;}staged.set(key(owner,item.id),clone(item));imported++;}}
          if(!result){plans.clear();for(const[k,v]of staged)plans.set(k,v);const current=profile();if(current.alias==='Student')current.alias=body.p_alias;markers.set(owner,{manifest:body.p_manifest,alias:body.p_alias,revisions:body.p_items.map(({id,revision})=>({id,revision})),migratedAt:++counter});result={alreadyMigrated:false,imported,manifest:body.p_manifest,items:list(owner)};}
        }
      }else if(name==='degreesteps_portal_delete'){for(const collection of [plans,savedItems])for(const k of [...collection.keys()])if(k.startsWith(owner+':'))collection.delete(k);profiles.delete(owner);markers.delete(owner);result={deleted:true,scope:'portal'};}
      else result=fail('Unexpected RPC',503);
    }
    if(result?.error)return new Response(JSON.stringify({code:'PT'+result.status,message:result.error}),{status:result.status,headers:{'Content-Type':'application/json'}});
    return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});
  };
  const env={DB,PORTAL_STORAGE_BACKEND:'supabase',PORTAL_AUTH_REQUIRED:true,PORTAL_AUTH_CONFIGURED:true,PORTAL_SUPABASE_URL:pgOrigin,PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture_only',PORTAL_DATA_FETCH:provider,...overrides};
  async function call(path,{method='GET',owner=alice,body,headers={},token,authUser,...requestOptions}={}){
    const h={...headers};if(method!=='GET'){if(!Object.hasOwn(h,'Origin'))h.Origin=origin;if(!Object.hasOwn(h,'X-Portal-Request'))h['X-Portal-Request']='1';if(!Object.hasOwn(h,'Content-Type'))h['Content-Type']='application/json';}
    const request=new Request(origin+'/api/portal'+path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)}),...requestOptions});
    const response=await handlePortal(request,{...env,PORTAL_USER:authUser===undefined?(owner?{id:'sb-'+owner,email:'private@example.invalid'}:null):authUser,PORTAL_USER_ACCESS_TOKEN:token||(owner===alice?'token-alice':'token-bob')});return{status:response.status,body:await response.json(),headers:response.headers};
  }
  const create=async(owner=alice,overrides={})=>{const response=await call('/plans',{method:'POST',owner,body:{title:'My degree',state:state(),consent:true,...overrides}});assert.equal(response.status,201,JSON.stringify(response.body));return response.body.item;};
  function legacy(owner=alice,{alias='Legacy Student',items=[{id:'legacy-plan-one',title:'Original degree',state:state(),revision:3}]}={}){
    DB.sqlite.prepare('INSERT INTO portal_profiles (id,alias,created_at,updated_at) VALUES (?,?,1,2) ON CONFLICT(id) DO UPDATE SET alias=excluded.alias').run('sb-'+owner,alias);
    const insert=DB.sqlite.prepare('INSERT INTO portal_plans (id,user_id,title,school,degree,state_json,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)');
    for(const item of items)insert.run(item.id,'sb-'+owner,item.title,item.state.profile.school||'',item.state.profile.degree||'',JSON.stringify(item.state),item.revision,1,2);
  }
  return{DB,env,call,create,legacy,calls,profiles,plans,markers,setFailure:value=>{failure=value;},key};
}

test('Postgres selection keeps anonymous sessions read-only and never trusts native headers',async t=>{const f=fixture(t);const result=await f.call('/session',{owner:null,headers:{'oai-authenticated-user-id':'sb-'+alice}});assert.equal(result.body.user,null);assert.equal(result.body.storageBackend,'supabase');assert.equal(f.calls.length,0);assert.equal(f.DB.writes.length,0);assert.equal((await f.call('/plans',{owner:null})).status,401);});
test('saved guide notes use the verified owner in the Postgres RPC and preserve private notes on retries',async t=>{
  const f=fixture(t),path='/saved-items';
  const href='/high-school/homeschool-dual-enrollment/application-checklist/?program=columbus-state&term=fall-2027#ohio';
  const title='Ohio · Fall 2027',note='Check the transcript instructions.\nThen ask a counselor.';
  const post=(body,options)=>f.call(path,{method:'POST',body,...options});
  assert.equal((await f.call(path,{owner:null})).status,401);
  assert.equal((await post({href,title,note,p_actor_id:bob})).status,400);
  assert.equal((await post({href,title,note},{headers:{Origin:'https://another.example'}})).status,403);
  assert.equal(f.calls.length,0);
  const saved=await post({href,title,note});
  assert.equal(saved.status,200);
  assert.equal(saved.headers.get('Cache-Control'),'private, no-store');
  assert.equal(saved.body.item.note,note);
  assert.equal(f.calls[0].name,'degreesteps_saved_item_save');
  assert.deepEqual(f.calls[0].body,{p_actor_id:alice,p_href:href,p_title:title,p_note:note,p_revision:null});
  assert.equal(f.calls[0].headers.Authorization,'Bearer token-alice');
  assert.deepEqual((await post({href,title})).body.item,saved.body.item);
  assert.deepEqual((await f.call(path,{owner:bob})).body.items,[]);
  assert.equal((await f.call(path,{owner:bob,token:'token-alice'})).status,403);
  assert.equal((await post({href,title,revision:1},{owner:bob})).status,404);
  const requestsBeforeMismatch=f.calls.length;
  for(const method of ['GET','POST','DELETE']){
    const body=method==='GET'?undefined:method==='POST'?{href,title,note}:{href,revision:1};
    const mismatch=await f.call(path,{method,owner:bob,body,headers:{'X-Portal-Owner':'sb-'+alice}});
    assert.equal(mismatch.status,409);
    assert.equal(mismatch.body.code,'account_changed');
  }
  assert.equal(f.calls.length,requestsBeforeMismatch);
  assert.deepEqual((await f.call(path,{headers:{'X-Portal-Owner':'sb-'+alice}})).body.items,[saved.body.item]);
  const edited=await post({href,title,revision:1,note:'Updated note'});
  assert.equal(edited.body.item.revision,2);
  assert.equal((await f.call(path,{method:'DELETE',body:{href,revision:1}})).body.code,'revision_conflict');
  assert.deepEqual((await f.call(path)).body.items,[edited.body.item]);
  assert.deepEqual((await f.call(path,{method:'DELETE',body:{href,revision:2}})).body,{deleted:true});
  assert.deepEqual((await f.call(path)).body.items,[]);
  assert.equal(f.DB.writes.length,0);
});
test('saved-item responses reject unsafe returned links and mismatched item references',async t=>{
  const href='/homeschool/#application-checklist',title='Checklist';
  const item={href:'/homeschool/#different-checklist',title,note:'An unrelated account response',revision:1,createdAt:1,updatedAt:1};
  const f=fixture(t,{PORTAL_DATA_FETCH:async url=>Response.json(url.endsWith('_list')?{items:[{...item,href:'https://other.example/#lesson'}]}:{item})});
  for(const result of [await f.call('/saved-items'),await f.call('/saved-items',{method:'POST',body:{href,title}})]){
    assert.equal(result.status,503);
    assert.equal(result.body.code,'storage_unavailable');
    assert(!JSON.stringify(result.body).includes(item.note));
  }
});
test('deleting portal data clears the owner’s saved notes in Postgres and legacy D1',async t=>{
  const f=fixture(t),href='/homeschool/#application-checklist',title='Checklist';
  const insert=f.DB.sqlite.prepare('INSERT INTO portal_saved_items (user_id,href,title,note,created_at,updated_at) VALUES (?,?,?,?,1,1)');
  for(const owner of [alice,bob]){
    f.legacy(owner,{items:[]});
    insert.run('sb-'+owner,href,title,'Legacy note');
    assert.equal((await f.call('/saved-items',{method:'POST',owner,body:{href,title,note:'Portal note'}})).status,200);
  }
  const result=await f.call('/profile',{method:'DELETE',body:{confirmation:'DELETE MY PORTAL DATA'}});
  assert.equal(result.status,200);
  assert.deepEqual((await f.call('/saved-items')).body.items,[]);
  assert.equal((await f.call('/saved-items',{owner:bob})).body.items.length,1);
  assert.deepEqual(f.DB.sqlite.prepare('SELECT user_id FROM portal_saved_items').all().map(row=>row.user_id),['sb-'+bob]);
});
test('verified user JWT and publishable key reach owner-binding RPCs without leaking to responses',async t=>{const f=fixture(t);const result=await f.call('/session');assert.equal(result.body.user.id,'sb-'+alice);assert.equal(result.body.user.email,undefined);assert.equal(f.calls[0].url.origin,pgOrigin);assert.equal(f.calls[0].headers.Authorization,'Bearer token-alice');assert.equal(f.calls[0].headers.apikey,'sb_publishable_fixture_only');assert.equal(f.calls[0].body.p_actor_id,alice);assert(!JSON.stringify(result.body).includes('token-alice'));assert.equal(result.headers.get('Cache-Control'),'private, no-store');assert.equal(result.headers.get('Access-Control-Allow-Origin'),null);});
test('profile reads write one compatibility stub and never expose private Postgres aliases to D1',async t=>{const f=fixture(t);await f.call('/session');await f.call('/session');await f.call('/profile');assert.equal(f.DB.writes.filter(sql=>sql.startsWith('INSERT INTO portal_profiles')).length,1);const result=await f.call('/profile',{method:'PATCH',body:{alias:'Private account nickname'}});assert.equal(result.body.user.alias,'Private account nickname');assert.equal(f.DB.sqlite.prepare('SELECT alias FROM portal_profiles WHERE id=?').get('sb-'+alice).alias,'Student');});
test('private provider names accompany Postgres profiles without rewriting either storage alias or public identities',async t=>{
  const f=fixture(t),custom="  Chosen ' & 雪  ";f.legacy(alice,{alias:'Student',items:[]});f.legacy(bob,{alias:'Legacy private alias',items:[]});
  f.profiles.set(alice,{id:'sb-'+alice,alias:'Student',createdAt:1,updatedAt:2});f.profiles.set(bob,{id:'sb-'+bob,alias:custom,createdAt:3,updatedAt:4});
  f.DB.sqlite.prepare('INSERT INTO community_users (id,alias,role,created_at,updated_at) VALUES (?,?,?,?,?)').run('sb-'+alice,'Public pen name','member',1,2);
  const postgresBefore=clone([...f.profiles]),d1Before=f.DB.sqlite.prepare('SELECT * FROM portal_profiles ORDER BY id').all(),publicBefore=f.DB.sqlite.prepare('SELECT * FROM community_users').all();
  for(const owner of [alice,bob])for(const path of ['/session','/profile']){
    const authUser={id:'sb-'+owner,email:'private@example.invalid',displayName:'Zoë 李',role:'admin',user_metadata:{id:'sb-'+alice,private_key:'never-forward-this'}};
    const result=await f.call(path,{owner,authUser,headers:{'oai-authenticated-user-id':'sb-'+alice}});
    assert.equal(result.status,200);assert.deepEqual(result.body.user,{...f.profiles.get(owner),displayName:'Zoë 李'});
    for(const secret of ['private_key','never-forward-this','private@example.invalid','role','token-alice','token-bob','sb_publishable_fixture_only'])assert(!JSON.stringify(result.body).includes(secret),secret);
  }
  assert.deepEqual([...f.profiles],postgresBefore);assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM portal_profiles ORDER BY id').all(),d1Before);assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM community_users').all(),publicBefore);assert.equal(f.DB.writes.length,0);
  assert(f.calls.every(call=>call.name==='degreesteps_profile_get'&&Object.keys(call.body).join(',')==='p_actor_id'));
  const updated=await f.call('/profile',{method:'PATCH',authUser:{id:'sb-'+alice,displayName:'Zoë 李'},body:{alias:'My chosen nickname'}});
  assert.equal(updated.body.user.alias,'My chosen nickname');assert.equal(updated.body.user.displayName,'Zoë 李');assert.deepEqual(f.calls.at(-1).body,{p_actor_id:alice,p_alias:'My chosen nickname'});
  assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM portal_profiles ORDER BY id').all(),d1Before);assert.deepEqual(f.profiles.get(bob),postgresBefore[1][1]);assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM community_users').all(),publicBefore);
});
test('provider presentation fields never select a Postgres owner or bypass the user JWT',async t=>{
  const f=fixture(t),saved=await f.create(),authUser={id:'sb-'+bob,displayName:'sb-'+alice,role:'admin',user_metadata:{id:'sb-'+alice}};
  const before=clone(f.plans.get(f.key(alice,saved.id)));
  assert.deepEqual((await f.call('/plans',{owner:bob,authUser})).body.items,[]);
  for(const [method,body]of [['GET'],['PUT',{title:'Take over',state:state(),revision:1}],['DELETE',{revision:1}]])assert.equal((await f.call('/plans/'+saved.id,{method,owner:bob,authUser,body})).status,404);
  assert.equal((await f.call('/session',{owner:bob,authUser,token:'token-alice'})).status,403);
  assert.equal((await f.call('/profile',{method:'PATCH',owner:bob,authUser,body:{alias:'My name',displayName:'Client name'}})).status,400);
  for(const displayName of [42,'a'.repeat(81),'Name\u202e','Name\n',[]])assert.equal((await f.call('/session',{owner:bob,authUser:{id:'sb-'+bob,displayName}})).body.user.displayName,undefined);
  assert.deepEqual(f.plans.get(f.key(alice,saved.id)),before);assert(f.calls.every(call=>!Object.hasOwn(call.body,'displayName')&&!Object.hasOwn(call.body,'role')));
});
test('foreign-owner profile responses fail closed before attaching a provider name or writing a compatibility stub',async t=>{
  const f=fixture(t,{PORTAL_DATA_FETCH:async()=>new Response(JSON.stringify({id:'sb-'+bob,alias:'Foreign private alias',createdAt:1,updatedAt:2}),{headers:{'Content-Type':'application/json'}})});
  for(const [path,method,body]of [['/session','GET'],['/profile','GET'],['/profile','PATCH',{alias:'My nickname'}]]){
    const result=await f.call(path,{method,body,authUser:{id:'sb-'+alice,displayName:'Alice provider name'}});
    assert.equal(result.status,503);assert.equal(result.body.code,'storage_unavailable');assert(!JSON.stringify(result.body).includes('Foreign private alias'));assert(!JSON.stringify(result.body).includes('Alice provider name'));
  }
  assert.equal(f.DB.writes.length,0);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_profiles').get().n,0);
});
test('legacy D1 profile reads also avoid repeated INSERTs',async t=>{const f=fixture(t,{PORTAL_STORAGE_BACKEND:'d1'});await f.call('/session');await f.call('/session');await f.call('/profile');assert.equal(f.DB.writes.filter(sql=>sql.startsWith('INSERT INTO portal_profiles')).length,1);});
test('invalid backend or missing credentials fails closed without reading or writing legacy plan data',async t=>{const f=fixture(t,{PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_secret_forbidden'});f.legacy();assert.equal((await f.call('/plans')).status,503);assert.equal(f.calls.length,0);assert.equal(f.DB.writes.length,0);const other=fixture(t,{PORTAL_STORAGE_BACKEND:'typo'});assert.equal((await other.call('/plans')).body.code,'storage_not_configured');assert.equal(other.calls.length,0);});
test('private state round-trips with notes, evaluations and per-program choices intact; lists omit snapshots',async t=>{const f=fixture(t),original=state(),saved=await f.create(alice,{state:original});assert.deepEqual(saved.state,original);assert.deepEqual((await f.call('/plans/'+saved.id)).body.item.state,original);const list=await f.call('/plans');assert.equal(list.body.items.length,1);assert.equal(list.body.items[0].state,undefined);assert(!JSON.stringify(list.body).includes('Private advising note'));assert.deepEqual(f.calls.find(c=>c.name==='degreesteps_plan_save').body.p_state,original);});
test('another account cannot read or mutate the same plan and JWT/actor mismatches are rejected',async t=>{const f=fixture(t),saved=await f.create();assert.deepEqual((await f.call('/plans',{owner:bob})).body.items,[]);assert.equal((await f.call('/plans/'+saved.id,{owner:bob})).status,404);assert.equal((await f.call('/plans/'+saved.id,{method:'DELETE',owner:bob,body:{revision:1}})).status,404);assert.equal((await f.call('/session',{owner:bob,token:'token-alice'})).status,403);assert.equal((await f.call('/plans/'+saved.id)).status,200);});
test('consent, CSRF, ownership fields and invalid snapshots are rejected before RPC writes',async t=>{const f=fixture(t);for(const consent of [false,undefined,'true'])assert.equal((await f.call('/plans',{method:'POST',body:{title:'Mine',state:state(),consent}})).status,400);for(const headers of [{Origin:'https://attacker.invalid'},{'X-Portal-Request':'0'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await f.call('/plans',{method:'POST',headers,body:{title:'Mine',state:state(),consent:true}})).status,403);assert.equal((await f.call('/plans',{method:'POST',body:{title:'Mine',state:state(),consent:true,userId:bob}})).status,400);assert.equal((await f.call('/plans',{method:'POST',body:{title:'Mine',state:state({version:2}),consent:true}})).status,400);assert.equal((await f.call('/plans',{method:'POST',body:{title:'Mine',state:state({large:'x'.repeat(524288)}),consent:true}})).status,413);assert.equal(f.calls.length,0);});
test('CAS conflicts retain the current cloud snapshot and durable limits preserve the API error codes',async t=>{const f=fixture(t),saved=await f.create();const changed=state({learning:[]});const update=await f.call('/plans/'+saved.id,{method:'PUT',body:{title:'Updated',state:changed,revision:1}});assert.equal(update.body.item.revision,2);assert.equal((await f.call('/plans/'+saved.id,{method:'PUT',body:{title:'Stale',state:state(),revision:1}})).body.code,'revision_conflict');assert.equal((await f.call('/plans/'+saved.id,{method:'DELETE',body:{revision:1}})).body.code,'revision_conflict');assert.deepEqual((await f.call('/plans/'+saved.id)).body.item.state,changed);f.setFailure({message:'write_limit',status:429});assert.equal((await f.call('/plans/'+saved.id,{method:'DELETE',body:{revision:2}})).status,429);});
test('keyset pagination uses the owner index order without duplicate or omitted plans',async t=>{const f=fixture(t);for(let i=0;i<5;i++)await f.create(alice,{title:'Route '+i});const first=await f.call('/plans?limit=2');assert.equal(first.body.items.length,2);assert(first.body.cursor);const second=await f.call('/plans?limit=2&cursor='+first.body.cursor),third=await f.call('/plans?limit=2&cursor='+second.body.cursor);assert.equal(third.body.cursor,null);const ids=[...first.body.items,...second.body.items,...third.body.items].map(item=>item.id);assert.equal(ids.length,5);assert.equal(new Set(ids).size,5);assert.equal((await f.call('/plans?limit=20')).status,400);assert.equal((await f.call('/plans?cursor=invalid')).status,400);});
test('Postgres outage never falls back to existing D1 copies or creates a second legacy save',async t=>{const f=fixture(t);f.legacy();const before=f.DB.sqlite.prepare('SELECT * FROM portal_plans').all();f.setFailure({message:'unavailable',status:503});assert.equal((await f.call('/plans')).status,503);assert.equal((await f.call('/plans',{method:'POST',body:{title:'New',state:state(),consent:true}})).status,503);assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM portal_plans').all(),before);assert.equal(f.DB.writes.length,0);});

test('private-storage redirects are stopped before reading a substituted account or forwarding its JWT',async t=>{
 for(const status of [301,302,303,307,308]){
  let cancelled=false;const requests=[];
  const f=fixture(t,{PORTAL_DATA_FETCH:async(url,options)=>{
   assert.equal(options.redirect,'manual','Use a Cloudflare-supported mode without following credential-bearing redirects');requests.push({url,options});
   return new Response(new ReadableStream({cancel(){cancelled=true;}}),{status,headers:{Location:'https://other.synthetic.invalid/collect'}});
  }});
  f.legacy();const response=await f.call('/session');
  assert.equal(response.status,503);assert.equal(response.body.code,'storage_unavailable');assert(cancelled);assert.equal(requests.length,1);assert.equal(new URL(requests[0].url).origin,pgOrigin);assert.equal(f.DB.writes.length,0);
  assert(!JSON.stringify(response.body).includes('token-alice'));assert(!JSON.stringify(response.body).includes('sb_publishable_fixture_only'));
 }
});
test('migration preview sends no learning to Postgres; explicit consent moves one atomic owner snapshot',async t=>{const f=fixture(t);f.legacy();f.legacy(bob,{alias:'Another student',items:[{id:'bob-legacy-plan',title:'Another degree',state:state(),revision:2}]});const legacyBefore=f.DB.sqlite.prepare('SELECT * FROM portal_plans ORDER BY user_id').all(),preview=await f.call('/migration');assert.equal(preview.body.status,'available');assert.equal(preview.body.available,true);assert.equal(preview.body.items.length,1);assert.equal(preview.body.items[0].revision,3);assert(!JSON.stringify(preview.body).includes('Private advising note'));assert(f.calls.every(call=>call.name==='degreesteps_migration_status'&&!JSON.stringify(call.body).includes('MAT100')));const payload={consent:true,manifest:preview.body.manifest,revisions:preview.body.items.map(({id,revision})=>({id,revision}))};const migrated=await f.call('/migration',{method:'POST',body:payload});assert.equal(migrated.status,200);assert.equal(migrated.body.imported,1);assert.equal(migrated.body.alreadyMigrated,false);const detail=await f.call('/plans/legacy-plan-one');assert.deepEqual(detail.body.item.state,state());assert.equal(detail.body.item.revision,3);assert.equal(f.profiles.get(alice).alias,'Legacy Student');assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM portal_plans ORDER BY user_id').all(),legacyBefore);assert.equal((await f.call('/plans',{owner:bob})).body.items.length,0);const replay=await f.call('/migration',{method:'POST',body:payload});assert.equal(replay.body.alreadyMigrated,true);assert.equal(replay.body.imported,0);assert.equal((await f.call('/migration')).body.status,'complete');});
test('changed source revisions invalidate consented migration without target writes or lost source notes',async t=>{const f=fixture(t);f.legacy();const preview=(await f.call('/migration')).body;f.DB.sqlite.prepare('UPDATE portal_plans SET revision=revision+1 WHERE user_id=?').run('sb-'+alice);const response=await f.call('/migration',{method:'POST',body:{consent:true,manifest:preview.manifest,revisions:preview.items.map(({id,revision})=>({id,revision}))}});assert.equal(response.status,409);assert.equal(response.body.code,'migration_source_changed');assert.equal(f.plans.size,0);assert(!f.calls.some(call=>call.name==='degreesteps_migrate_legacy'));assert.deepEqual(JSON.parse(f.DB.sqlite.prepare('SELECT state_json FROM portal_plans').get().state_json),state());});
test('a conflicting target rejects the entire migration and same-manifest retries never overwrite edited cloud plans',async t=>{const f=fixture(t);f.legacy(alice,{items:[{id:'legacy-plan-one',title:'Original degree',state:state(),revision:3},{id:'legacy-plan-two',title:'Second degree',state:state(),revision:2}]});f.plans.set(f.key(alice,'legacy-plan-two'),{id:'legacy-plan-two',title:'Newer edited degree',state:state({learning:[]}),revision:4,school:'Example University',degree:'B.S. Business',createdAt:1,updatedAt:3});const preview=(await f.call('/migration')).body,response=await f.call('/migration',{method:'POST',body:{consent:true,manifest:preview.manifest,revisions:preview.items.map(({id,revision})=>({id,revision}))}});assert.equal(response.body.code,'revision_conflict');assert.equal(f.plans.size,1);assert.equal(f.plans.has(f.key(alice,'legacy-plan-one')),false);assert.equal(f.markers.size,0);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans').get().n,2);});
test('migration errors preserve legacy copies and a full backup is returned only by the explicit backup endpoint',async t=>{const f=fixture(t);f.legacy();assert.equal((await f.call('/migration',{method:'POST',body:{consent:false,manifest:'a'.repeat(64),revisions:[]}})).body.code,'consent_required');const preview=(await f.call('/migration')).body;f.setFailure({message:'unavailable',status:503});assert.equal((await f.call('/migration',{method:'POST',body:{consent:true,manifest:preview.manifest,revisions:preview.items.map(({id,revision})=>({id,revision}))}})).status,503);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans').get().n,1);const backup=await f.call('/migration/backup');assert.deepEqual(backup.body.items[0].state,state());assert.equal((await f.call('/migration/backup',{owner:bob})).body.items.length,0);});
test('portal deletion withdraws legacy college permissions and removes both account copies only for the actor',async t=>{const f=fixture(t,{COLLEGE_ACCESS_ENABLED:true});f.legacy();await f.create();await f.create(bob);f.DB.sqlite.prepare("INSERT INTO college_organizations (id,name,website,status,revision,created_by,created_at,updated_at) VALUES ('college-one','College One','https://college.example','verified',1,'owner',1,1)").run();f.DB.sqlite.prepare("INSERT INTO college_interest_requests (id,user_id,organization_id,contact_name,contact_email,consent_version,consent_text,consented_at,created_at,updated_at) VALUES ('interest-one',?,'college-one','Private Alice','alice@private.invalid','college-contact-v1','Explicit permission',1,1,1)").run('sb-'+alice);const response=await f.call('/profile',{method:'DELETE',body:{confirmation:'DELETE MY PORTAL DATA'}});assert.equal(response.status,200);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans WHERE user_id=?').get('sb-'+alice).n,0);assert(f.DB.sqlite.prepare('SELECT withdrawn_at FROM college_interest_requests').get().withdrawn_at>0);assert.equal(f.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM college_access_audit WHERE action='withdraw'").get().n,1);assert.equal([...f.plans.keys()].filter(key=>key.startsWith(alice)).length,0);assert.equal([...f.plans.keys()].filter(key=>key.startsWith(bob)).length,1);});
test('partial cross-store deletion reports retryable incompleteness instead of claiming all data was deleted',async t=>{const f=fixture(t);f.legacy();await f.create();f.setFailure(call=>call.name==='degreesteps_portal_delete'?{message:'unavailable',status:503}:null);const response=await f.call('/profile',{method:'DELETE',body:{confirmation:'DELETE MY PORTAL DATA'}});assert.equal(response.status,503);assert.equal(response.body.code,'deletion_incomplete');assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM portal_plans').get().n,0);assert.equal(f.plans.size,1);f.setFailure(null);assert.equal((await f.call('/profile',{method:'DELETE',body:{confirmation:'DELETE MY PORTAL DATA'}})).status,200);assert.equal(f.plans.size,0);});
test('SQL draft locks exposed tables with owner RLS and authenticated-only invoker RPCs; rate helper stays private',()=>{const sql=readFileSync(new URL('../db/postgres/portal.sql',import.meta.url),'utf8');for(const table of ['profiles','plans','migrationmarkers']){assert(sql.includes('alter table public.degreesteps_'+table+' enable row level security'));assert(sql.includes('using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)'));}const publicFunctions=[...sql.matchAll(/create function public\.([^\s(]+)[\s\S]*?\$\$;/g)];assert.equal(publicFunctions.length,10);assert(publicFunctions.every(match=>match[0].includes('security invoker')));assert.equal((sql.match(/security definer/g)||[]).length,1);assert(sql.includes('degreesteps_private.guard_portal_write()'));assert(sql.includes('from public,anon,authenticated,service_role'));assert(sql.includes('pg_advisory_xact_lock'));assert(sql.includes('degreesteps_plans_owner_page'));assert(!sql.includes('create policy')||!sql.includes('user_metadata'));});
