import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {handleOwnerConsole,authorizeConsoleOwner,requireConsoleOwner,ownerContext,handleSupport} from './owner-console.mjs';

const origin='https://degreesteps.example',provider='https://owner-project.supabase.co',owner='sb-11111111-1111-4111-8111-111111111111',other='sb-22222222-2222-4222-8222-222222222222';
const hash=value=>createHash('sha256').update(value).digest('hex'),now=Date.parse('2026-11-25T12:00:00Z'),key=['sb_secret', 'synthetic_owner_only_key'].join('_'),publicKey='sb_publishable_portal_key_unchanged';
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
function fixture(t,overrides={}){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');for(const entry of journal.entries)sqlite.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));t.after(()=>sqlite.close());const statements=[],providerCalls=[];let providerHandler=null;
 const DB={prepare(sql){assert.doesNotMatch(sql,/\b(?:CREATE|ALTER|DROP)\b/i,'No request-time DDL');const prepared=sqlite.prepare(sql);return{bind:(...args)=>({first:async()=>{statements.push({sql,args,write:false});return prepared.get(...args)||null;},all:async()=>{statements.push({sql,args,write:false});return{results:prepared.all(...args)};},run:async()=>{statements.push({sql,args,write:true});return{meta:{changes:Number(prepared.run(...args).changes)}};}})};},async batch(items){sqlite.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
 const env={DB,PORTAL_USER:{id:owner,email:'owner@example.edu'},OWNER_CONSOLE_SUBJECT_SHA256:hash(owner),PORTAL_SUPABASE_URL:provider,PORTAL_SUPABASE_PUBLISHABLE_KEY:publicKey,AI_CONNECTIONS_MASTER_KEY:'ab'.repeat(32),OWNER_NOW:()=>now,OWNER_SUPABASE_FETCH:async(url,init)=>{providerCalls.push({url,init});return providerHandler?providerHandler(url,init):Response.json({users:[],total:0});},OWNER_PUBLIC_DATA:async kind=>kind==='overview'?{counts:{'Ready degree plans':12},asOf:'2026-11-25',source:'reviewed-build-reports'}:kind==='operations'?{aiConfigured:true,emailConfigured:false,researchQueueConfigured:true,deadLetterQueueConfigured:true}:null,...overrides};
 async function call(path,{method='GET',body,user=env.PORTAL_USER,headers={},environment={}}={}){const h={...headers};if(method!=='GET'){if(!Object.hasOwn(h,'Origin'))h.Origin=origin;if(!Object.hasOwn(h,'X-Portal-Request'))h['X-Portal-Request']='1';if(!Object.hasOwn(h,'Content-Type'))h['Content-Type']='application/json';}const response=await handleOwnerConsole(new Request(origin+'/api/owner'+path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,...environment,PORTAL_USER:user});return{status:response.status,body:await response.json(),headers:response.headers};}
 async function connect(){const response=await call('/connections/supabase-admin',{method:'PUT',body:{revision:0,apiKey:key}});assert.equal(response.status,200,JSON.stringify(response.body));return response;}
 return{sqlite,DB,env,call,connect,statements,providerCalls,setProvider:fn=>{providerHandler=fn;}};
}
const account=(n,extra={})=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),email:'student'+n+'@example.edu',email_confirmed_at:'2026-11-20T12:00:00Z',created_at:'2026-11-20T12:00:00Z',last_sign_in_at:'2026-11-24T12:00:00Z',...extra});

test('subject-hash authorization is required before any business query, including unknown and bare owner routes',async t=>{
 const f=fixture(t);for(const path of ['', '/session','/overview','/email','/students','/connections','/operations','/settings','/activity','/tasks','/content/articles','/search-console','/social','/unknown']){
  assert.equal((await f.call(path,{user:null})).status,401,path);
  assert.equal((await f.call(path,{user:{id:other,email:'owner@example.edu',role:'owner',user_metadata:{role:'owner'}}})).status,403,path);
 }
 assert.equal(f.statements.length,0);assert.equal(f.providerCalls.length,0);assert.equal((await f.call('/session',{environment:{OWNER_CONSOLE_SUBJECT_SHA256:undefined}})).body.code,'owner_binding_required');assert.equal((await f.call('/session',{environment:{OWNER_CONSOLE_SUBJECT_SHA256:undefined}})).status,503);assert.equal(f.statements.length,0);
});
test('the exact verified subject pins once and generic owners or moderators never inherit access',async t=>{
 const f=fixture(t);for(const[id,role]of[[other,'owner'],['sb-33333333-3333-4333-8333-333333333333','moderator']])f.sqlite.prepare('INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,?,?,1,1)').run(id,'Existing '+role,role);
 const result=await f.call('/session');assert.equal(result.body.authorized,true);assert.equal(result.body.owner.id,owner);assert.equal(f.sqlite.prepare('SELECT user_id FROM business_owner').get().user_id,owner);const writes=f.statements.filter(s=>s.write).length;await f.call('/session');assert.equal(f.statements.filter(s=>s.write).length,writes);assert.equal((await f.call('/session',{user:{id:other,role:'owner'}})).status,403);
});
test('a changed configured hash cannot silently move an existing business pin',async t=>{
 const f=fixture(t);await f.call('/session');const response=await f.call('/session',{user:{id:other},environment:{OWNER_CONSOLE_SUBJECT_SHA256:hash(other)}});assert.equal(response.status,403);assert.equal(response.body.code,'owner_binding_conflict');assert.equal(f.sqlite.prepare('SELECT user_id FROM business_owner').get().user_id,owner);
});
test('legacy authorization adapter returns sanitized responses and owner context exposes the shared proof',async t=>{
 const f=fixture(t),request=new Request(origin+'/api/admin/colleges');assert.equal(await authorizeConsoleOwner(request,f.env),null);const denied=await authorizeConsoleOwner(request,{...f.env,PORTAL_USER:{id:other}});assert.equal(denied.status,403);assert(!JSON.stringify(await denied.json()).includes(owner));const ctx=await ownerContext(request,f.env);assert.equal(ctx.ownerAuthorized,true);assert.equal(typeof ctx.now,'number');assert.equal(ctx.db,f.DB);await assert.rejects(requireConsoleOwner(request,{...f.env,PORTAL_USER:null}),error=>error.status===401);
});
test('mutations require exact origin and custom header, and unknown actions remain bounded JSON',async t=>{
 const f=fixture(t);for(const headers of [{Origin:'https://attacker.invalid'},{'X-Portal-Request':'0'},{'Sec-Fetch-Site':'same-site'}])assert.equal((await f.call('/connections/supabase-admin',{method:'PUT',headers,body:{revision:0,apiKey:key}})).status,403);assert.equal(f.providerCalls.length,0);assert.equal((await f.call('/not-an-action')).status,404);const bare=await f.call('');assert.equal(bare.status,404);assert.equal(bare.headers.get('Cache-Control'),'private, no-store');
});
test('overview labels event counts honestly, excludes guide footprints and leaves account totals unknown until connected and synced',async t=>{
 const f=fixture(t);f.sqlite.prepare("INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES('ds-guide-planning','DegreeSteps Planning Guide','member',1,1)").run();f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-11-25','plan_started','workspace','','',7)").run();const response=await f.call('/overview');assert.equal(response.status,200);const accounts=response.body.metrics.find(m=>m.id==='student-accounts');assert.equal(accounts.value,null);assert.equal(accounts.availability,'not-connected');assert.equal(response.body.metrics.find(m=>m.id==='plan-start-actions').value,7);assert.match(response.body.metrics.find(m=>m.id==='plan-start-actions').description,/not unique/);assert.equal(response.body.metrics.find(m=>m.id==='public-ready-degree-plans').value,12);assert(!f.statements.some(s=>/FROM portal_plans|state_json|transcript/i.test(s.sql)));
});
test('connection form encrypts the separate administrative key, preserves portal auth settings and never returns credentials',async t=>{
 const f=fixture(t);const response=await f.connect();assert.equal(response.body.item.configured,true);assert.equal(response.body.item.source,'encrypted');assert.equal(f.env.PORTAL_SUPABASE_PUBLISHABLE_KEY,publicKey);assert.equal(f.providerCalls[0].url,provider+'/auth/v1/admin/users?page=1&per_page=1');assert.equal(f.providerCalls[0].init.headers.apikey,key);assert.equal(f.providerCalls[0].init.headers.Authorization,undefined,'Modern secret keys use the server-side API key header, not a fake JWT');const row=f.sqlite.prepare('SELECT * FROM business_connections').get();assert(row.ciphertext);assert(!JSON.stringify(row).includes(key));assert(!JSON.stringify(response.body).includes(key));assert(!JSON.stringify((await f.call('/connections')).body).includes(row.ciphertext));assert(!JSON.stringify(f.sqlite.prepare('SELECT * FROM business_audit').all()).includes(key));
});
test('publishable keys, stale revisions, missing encryption and provider rejections cannot overwrite a valid admin connection',async t=>{
 const f=fixture(t);assert.equal((await f.call('/connections/supabase-admin',{method:'PUT',body:{revision:0,apiKey:publicKey}})).status,400);assert.equal(f.providerCalls.length,0);await f.connect();const before=f.sqlite.prepare('SELECT * FROM business_connections').get();assert.equal((await f.call('/connections/supabase-admin',{method:'PUT',body:{revision:0,apiKey:key+'changed'}})).status,409);f.setProvider(()=>Response.json({error:'Never echo '+key},{status:401}));const rejected=await f.call('/connections/supabase-admin',{method:'PUT',body:{revision:1,apiKey:key+'changed'}});assert.equal(rejected.status,400);assert(!JSON.stringify(rejected.body).includes(key));assert.deepEqual(f.sqlite.prepare('SELECT * FROM business_connections').get(),before);assert.equal((await f.call('/connections/supabase-admin',{method:'PUT',body:{revision:1,apiKey:key},environment:{AI_CONNECTIONS_MASTER_KEY:undefined}})).status,503);
});
test('project changes never send a stored project key to another host, and connection tests do not mutate accounts',async t=>{
 const f=fixture(t);await f.connect();const initial=f.providerCalls.length;const moved=await f.call('/students',{environment:{PORTAL_SUPABASE_URL:'https://different.supabase.co'}});assert.equal(moved.body.availability,'not-connected');assert.equal(f.providerCalls.length,initial);assert.equal((await f.call('/connections/supabase-admin/test',{method:'POST',body:{revision:1}})).body.tested,true);assert(f.providerCalls.every(call=>call.init.method==='GET'));
});
test('an environment override never inherits an encrypted key verification timestamp',async t=>{
 const f=fixture(t);await f.connect();const response=await f.call('/connections/supabase-admin',{environment:{OWNER_SUPABASE_ADMIN_KEY:key+'environment'}});assert.equal(response.body.item.source,'environment');assert.equal(response.body.item.verifiedAt,null);
});
test('a connection changed during its test cannot record a misleading successful verification',async t=>{
 const f=fixture(t);await f.connect();f.setProvider(()=>{f.sqlite.prepare('UPDATE business_connections SET revision=revision+1,verified_at=NULL WHERE id=?').run('supabase-admin');return Response.json({users:[],total:0});});const response=await f.call('/connections/supabase-admin/test',{method:'POST',body:{revision:1}});assert.equal(response.status,409);assert.equal(response.body.code,'revision_conflict');assert.equal(f.sqlite.prepare('SELECT verified_at FROM business_connections').get().verified_at,null);assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS n FROM business_audit WHERE action='connections.test'").get().n,0);
});
test('administrative fetch uses Workers-compatible manual redirects and never follows a credential-bearing redirect',async t=>{
 const f=fixture(t);f.setProvider((url,init)=>{assert.equal(init.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://attacker.invalid/collect'}});});const response=await f.call('/connections/supabase-admin',{method:'PUT',body:{revision:0,apiKey:key}});assert.equal(response.status,503);assert.equal(f.providerCalls.length,1);assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_connections').get().n,0);assert(!JSON.stringify(response.body).includes(key));
});
test('actual student account pages exclude exact guide/test/owner identities but never names containing Test',async t=>{
 const f=fixture(t);await f.connect();const actual=account(1,{user_metadata:{full_name:'Test Learner'}});f.setProvider(()=>Response.json({users:[actual,account(2,{app_metadata:{degreesteps_test_account:true}}),{id:'ds-guide-planning',email:'guide@example.edu'},account(3,{id:owner.slice(3),email:'owner@example.edu'})],total:4}));const response=await f.call('/students');assert.equal(response.status,200);assert.equal(response.body.items.length,1);assert.equal(response.body.items[0].id,'sb-'+actual.id);assert.equal(response.body.total,null);assert.equal(response.body.items[0].source,'supabase-auth');assert.equal(response.body.items[0].user_metadata,undefined);assert(f.providerCalls.every(call=>!call.url.includes('/rest/v1/')));
});
test('bounded directory sync resumes full pages with unknown totals and deduplicates actual account IDs',async t=>{
 const f=fixture(t);await f.connect();f.setProvider(url=>{const page=Number(new URL(url).searchParams.get('page'));return Response.json({users:page<3?Array.from({length:100},(_,i)=>account((page-1)*100+i+1)):Array.from({length:2},(_,i)=>account(201+i)),total:page===1?null:''});});const first=await f.call('/students/sync',{method:'POST',body:{}});assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.complete,false);assert.equal(first.body.nextPage,3);assert.equal(first.body.count,null);const second=await f.call('/students/sync',{method:'POST',body:{}});assert.equal(second.body.complete,true);assert.equal(second.body.count,202);const search=await f.call('/students?query=student201%40example.edu');assert.equal(search.body.total,1);assert.equal(search.body.items[0].email,'student201@example.edu');const overview=await f.call('/overview');assert.equal(overview.body.metrics.find(m=>m.id==='student-accounts').value,202);assert.equal((await f.call('/students',{environment:{OWNER_SUPABASE_ADMIN_KEY:undefined,AI_CONNECTIONS_MASTER_KEY:undefined}})).body.availability,'not-connected');
});
test('asynchronous provider and schema errors become sanitized JSON instead of uncaught Worker errors',async t=>{
 const f=fixture(t);await f.connect();f.setProvider(()=>{throw Error('Private transport diagnostics '+key);});const result=await f.call('/students');assert.equal(result.status,503);assert.equal(result.body.code,'provider_unavailable');assert(!JSON.stringify(result.body).includes(key));f.sqlite.exec('DROP TABLE business_student_sync');const missing=await f.call('/overview');assert.equal(missing.status,503);assert.equal(missing.body.code,'owner_unavailable');
});
test('audit appends only after successful CAS, rejects credential fields and remains private',async t=>{
 const f=fixture(t),ctx=await ownerContext(new Request(origin+'/api/owner/session'),f.env);await f.DB.batch([f.DB.prepare('UPDATE business_owner SET created_at=? WHERE singleton=1 AND user_id=?').bind(now,owner),ctx.audit('settings.test','settings','owner',{revision:1})]);assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_audit').get().n,1);await f.DB.batch([f.DB.prepare('UPDATE business_owner SET created_at=? WHERE singleton=1 AND user_id=?').bind(now,other),ctx.audit('settings.stale','settings','owner',{revision:2})]);assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_audit').get().n,1);assert.throws(()=>ctx.audit('bad','connection','admin',{apiKey:key}),error=>error.status===400);assert.equal((await f.call('/activity')).body.items[0].action,'settings.test');
});
test('runtime connection checks include existing encrypted Claude and leave balances unknown',async t=>{
 const f=fixture(t);const response=await f.call('/connections');assert.equal(response.body.items.find(row=>row.id==='claude').configured,true);const ops=await f.call('/operations');assert.equal(ops.body.checks.find(row=>row.id==='research-queue').status,'configured');assert.equal(ops.body.checks.find(row=>row.id==='claude').status,'configured');assert.deepEqual(ops.body.balances,{billing:null,provider:null});const settings=await f.call('/settings');assert.equal(settings.body.security.singleOwner,true);assert.equal(settings.body.security.studentPlansIncluded,false);
});
test('student support is separate from owner access and requires its own same-origin request header',async t=>{
 const f=fixture(t);const request=(headers)=>new Request(origin+'/api/support/tickets',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify({subject:'Import help',category:'course',body:'A synthetic support question.'})});const denied=await handleSupport(request({'X-Portal-Request':'1'}),{...f.env,PORTAL_USER:{id:other,email:'student@example.edu'}});assert.equal(denied.status,403);const response=await handleSupport(request({'X-Support-Request':'1'}),{...f.env,PORTAL_USER:{id:other,email:'student@example.edu'}});assert.equal(response.status,201,await response.clone().text());const data=await response.json();assert.equal(f.sqlite.prepare('SELECT user_id FROM support_tickets WHERE id=?').get(data.item.id).user_id,other);assert.equal(data.item.userId,undefined);assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_owner').get().n,0);assert.equal((await f.call('/session',{user:{id:other}})).status,403);
});

const emailDay=86400000;
function planRequest(f,email,{at=now-100,source='/plan.html',version='v1',updates=0,withdrawn=null,expires=now+emailDay,status='sent',error=''}={}){
 const id=crypto.randomUUID();
 f.sqlite.prepare(`INSERT INTO plan_email_requests
 (id,email,source_path,reopen_token_hash,unsubscribe_token_hash,consent_version,consent_text,
  updates_opt_in,send_status,send_error,created_at,unsubscribed_at,expires_at)
 VALUES(?,?,?,?,?,?,'Private synthetic consent text',?,?,?,?,?,?)`)
 .run(id,email,source,hash(id),hash('unsubscribe'+id),version,updates,status,error,at,withdrawn,expires);
}

test('email metrics are owner-only, read-only, bounded to UTC days and distinguish a disconnected directory from zero accounts',async t=>{
 const f=fixture(t);
 for(const query of ['?days=0','?days=1','?filter=email','?days=30&days=30','?days=','?days=7.0']){
  assert.equal((await f.call('/email'+query)).status,400);
 }
 assert.equal((await f.call('/email',{method:'POST',body:{}})).status,405);
 const response=await f.call('/email');
 assert.equal(response.status,200,JSON.stringify(response.body));
 assert.match(response.headers.get('Cache-Control'),/no-store/);
 assert.equal(response.body.startAt,Date.parse('2026-10-27T00:00:00Z'));
 assert.equal(response.body.days,30);
 assert.equal(response.body.ownerExcluded,true);
 assert.deepEqual(response.body.period,{requests:0,unique:0,subscribers:0,activeFromRequests:0,sent:0,saved:0,unsubscribed:0});
 assert.deepEqual(response.body.audience,{formAddresses:0,planAddresses:0,subscribers:0,registered:null,overlap:null,unique:null});
 assert.equal(response.body.directory.status,'not-connected');
 assert.equal(response.body.accounts,null);
 assert.equal((await f.call('/email',{user:{id:owner}})).body.ownerExcluded,false);
 assert.equal(f.providerCalls.length,0);
});

test('calculator receipts and direct plan requests share a page without double-counting sends, addresses or opt-ins',async t=>{
 const f=fixture(t),source='/degree-plans/business/',version='plan-email-estimate-v1';
 planRequest(f,'returning@example.edu',{source,version:'plan-email-v1',updates:1});
 planRequest(f,' RETURNING@example.edu ',{source,version});
 planRequest(f,'new@example.edu',{source,version,updates:1,status:'not_configured'});
 planRequest(f,'new@example.edu',{source,version,status:'failed',error:'delivery_unconfirmed'});
 planRequest(f,'guest@example.edu',{source,version});
 planRequest(f,'former@example.edu',{source,version,updates:1,withdrawn:now-10});
 // A version tag alone must not reclassify another request source.
 planRequest(f,'reader@example.edu',{source:'/guides/credits/',version});
 const r=await f.call('/email?days=7');
 assert.equal(r.status,200);
 const {period,sources,audience}=r.body;
 assert.deepEqual(sources.find(item=>item.id==='estimate'),{
  id:'estimate',label:'Calculator estimates',requests:5,unique:4,subscribers:2,activeFromRequests:1,sent:3,saved:2
 });
 assert.equal(sources.find(item=>item.id==='degree-plan').requests,1);
 assert.equal(sources.find(item=>item.id==='article').requests,1);
 assert.equal(sources.reduce((sum,item)=>sum+item.requests,0),period.requests);
 assert.deepEqual(period,{requests:7,unique:5,subscribers:2,activeFromRequests:2,sent:5,saved:2,unsubscribed:1});
 assert.equal(audience.formAddresses,5);
 assert.doesNotMatch(JSON.stringify(r.body),/@|business\/|plan-email-estimate-v1|token|consent_text/i);
});

test('email totals deduplicate across forms, preserve distinct source counts and honor expiry, consent and later withdrawals',async t=>{
 const f=fixture(t),boundary=Date.parse('2026-11-19T00:00:00Z');
 planRequest(f,'  OWNER@example.edu ',{updates:1});
 planRequest(f,'expired@example.edu',{at:now-1000,updates:1,expires:now});
 planRequest(f,'future@example.edu',{at:now+1,updates:1});
 planRequest(f,'s1@example.edu',{at:boundary-1,updates:1});
 planRequest(f,' S1@EXAMPLE.EDU ',{at:boundary,source:'/degree-plans/history/'});
 planRequest(f,'s1@example.edu',{source:'/degree-plans/business/',status:'failed',error:'delivery_unconfirmed'});
 planRequest(f,'s1@example.edu',{source:'/guides/credits/'});
 planRequest(f,'s2@example.edu',{status:'not_configured',withdrawn:now});
 planRequest(f,'s3@example.edu',{at:boundary-100,withdrawn:now-10});
 for(const [i,email] of ['S2@example.edu','fourth@example.edu','OWNER@example.edu','old@example.edu'].entries()){
  f.sqlite.prepare("INSERT INTO plan_review_requests(id,created_at,name,email,offer_price,offer_currency,offer_status,consent_version,consent_text) VALUES(?,?,'Name',?,20,'USD','waitlist','v1','Private synthetic consent text')").run(String(i),i===3?now-366*emailDay:now,email);
 }
 const r=await f.call('/email?days=7');
 assert.equal(r.status,200);
 assert.equal(r.body.startAt,boundary);
 assert.deepEqual(r.body.period,{requests:4,unique:2,subscribers:1,activeFromRequests:0,sent:2,saved:2,unsubscribed:2});
 assert.deepEqual(r.body.sources.map(({label,...s})=>s),[
  {id:'degree-plan',requests:2,unique:1,subscribers:1,activeFromRequests:0,sent:1,saved:1},
  {id:'workspace',requests:1,unique:1,subscribers:0,activeFromRequests:0,sent:0,saved:1},
  {id:'article',requests:1,unique:1,subscribers:1,activeFromRequests:0,sent:1,saved:0},
  {id:'estimate',requests:0,unique:0,subscribers:0,activeFromRequests:0,sent:0,saved:0}
 ]);
 assert.deepEqual(r.body.audience,{formAddresses:4,planAddresses:3,subscribers:1,registered:null,overlap:null,unique:null});
 assert.doesNotMatch(JSON.stringify(r.body),/@|synthetic|business\/|history\/|token|consent_text/i);
 planRequest(f,'S3@example.edu',{at:now-1,updates:1});
 const again=(await f.call('/email?days=365')).body;
 assert.equal(again.period.requests,7);
 assert.equal(again.audience.subscribers,2);
 assert.equal(again.period.activeFromRequests,2);
 assert.equal(again.sources.find(source=>source.id==='workspace').activeFromRequests,2);
 assert.equal(again.period.unsubscribed,2);
});

test('email audience waits for a complete sync, excludes test identities and compares account creation with first request',async t=>{
 const f=fixture(t,{OWNER_SUPABASE_ADMIN_KEY:key});
 for(const n of [1,2,3,4])planRequest(f,'STUDENT'+n+'@example.edu',{at:now-2*emailDay});
 planRequest(f,'student2@example.edu',{at:now-1});
 assert.equal((await f.call('/email')).body.directory.status,'needs-sync');
 const users=[account(1),account(2,{created_at:'2026-11-24T10:00:00Z'}),account(3,{created_at:null}),account(5),
  account(6,{app_metadata:{degreesteps_test_account:true}}),account(7,{email:'owner@example.edu'}),account(8,{email:'student1@example.edu'})];
 f.setProvider(()=>Response.json({users,total:users.length}));
 assert.equal((await f.call('/students/sync',{method:'POST',body:{}})).body.complete,true);
 const calls=f.providerCalls.length;
 const r=await f.call('/email?days=90');
 assert.equal(r.status,200);
 assert.deepEqual(r.body.directory,{status:'available',syncedAt:now,newerRequests:false});
 assert.deepEqual(r.body.audience,{formAddresses:4,planAddresses:4,subscribers:0,registered:4,overlap:3,unique:5});
 assert.deepEqual(r.body.accounts,{existing:1,joinedAfter:1,unmatched:1,unknownDate:1});
 assert.doesNotMatch(JSON.stringify(r.body),/@|student\d|token|auth_id/i);
 f.sqlite.exec('UPDATE business_student_sync SET updated_at=updated_at-1000');
 assert.equal((await f.call('/email')).body.directory.newerRequests,true);
 f.sqlite.exec('UPDATE business_student_sync SET complete=0');
 const partial=(await f.call('/email')).body;
 assert.equal(partial.accounts,null);
 assert.equal(partial.audience.unique,null);
 assert.equal(partial.audience.formAddresses,4);
 assert.equal(partial.directory.status,'needs-sync');
 assert.equal(f.providerCalls.length,calls);
});

test('email counts include only consented, active inquiries to verified colleges and never treat them as subscribers',async t=>{
 const f=fixture(t);
 for(const status of ['pending','verified','revoked']){
  f.sqlite.prepare("INSERT INTO college_organizations(id,name,website,status,created_by,created_at,updated_at) VALUES(?,'Test College','https://example.edu',?,?,?,?)").run(status,status,owner,now,now);
 }
 for(const [org,id,withdrawn,consent] of [['pending','p',null,'yes'],['verified','a',null,'yes'],['revoked','r',null,'yes'],['verified','w',now,'yes'],['verified','x',null,' ']]){
  f.sqlite.prepare(`INSERT INTO college_interest_requests(id,user_id,organization_id,contact_name,contact_email,consent_version,consent_text,consented_at,withdrawn_at,created_at,updated_at)
    VALUES(?,?,?,'Contact',?,'v1',?,?,?,?,?)`).run(id,id,org,id+'@example.edu',consent,now,withdrawn,now,now);
 }
 const {body}=await f.call('/email');
 assert.equal(body.audience.formAddresses,1);
 assert.equal(body.audience.subscribers,0);
 assert.equal(body.period.requests,0);
});
