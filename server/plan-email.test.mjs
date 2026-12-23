/** "Email me this plan": validation, honeypot, both daily limits, sent vs not configured, reopen, unsubscribe,
 *  owner export and retention. Synthetic data only; the email provider is a local stub. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTrustedDatabase} from '../scripts/d1-snapshot.mjs';
import {handlePlanEmail,prunePlanEmail,isPlanEmailPath,planEmailInternals} from './plan-email.mjs';

const origin='https://plans.synthetic.invalid',DAY=86400000,now=Date.UTC(2026,11,10,12);
const migration=readFileSync(new URL('../drizzle/0029_plan_email_requests.sql',import.meta.url),'utf8');
function fixture(t,{resend=true,user={id:'owner-1'},providerStatus=200}={}){
 const sqlite=createTrustedDatabase();t.after(()=>sqlite.close());
 for(const [id,role]of[['owner-1','owner'],['member-1','member']])sqlite.prepare('INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,'Synthetic '+role,role,1,1);
 const DB={prepare(sql){const statement=sqlite.prepare(sql);return{bind(...values){return{first:async()=>statement.get(...values)||null,all:async()=>({results:statement.all(...values)}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})};}};}};
 const sent=[],growth=[];
 const env={DB,LEADS_HASH_SALT:'synthetic-plan-email-salt-01',PORTAL_USER:user,
  PLAN_EMAIL_DATA:async()=>({planTitle:id=>id==='synthetic-bs-business'?'Synthetic BS Business — Synthetic University':'',pageTitle:async path=>path==='/blog/synthetic-guide/'?'Synthetic guide title':''}),
  PLAN_EMAIL_GROWTH:value=>{growth.push(value);},
  ...(resend?{RESEND_API_KEY:'re_synthetic_not_a_key',EMAIL_POSTAL_ADDRESS:'1 Synthetic Way, Testville',EMAIL_FETCH:async(url,init)=>{sent.push({url,init,body:JSON.parse(init.body)});return new Response(JSON.stringify(providerStatus===200?{id:'email-'+sent.length}:{}),{status:providerStatus,headers:{'Content-Type':'application/json'}});}}:{})};
 return{sqlite,env,sent,growth,rows:()=>sqlite.prepare('SELECT * FROM plan_email_requests ORDER BY created_at').all()};
}
const post=(body,{headers={},ip='203.0.113.7'}={})=>new Request(origin+'/api/plan-email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Plan-Email-Request':'1','Sec-Fetch-Site':'same-origin','CF-Connecting-IP':ip,...headers},body:typeof body==='string'?body:JSON.stringify(body)});
const exchange=(token,headers={})=>new Request(origin+'/api/plan-email/reopen',{method:'POST',
 headers:{Origin:origin,'Content-Type':'application/json','X-Plan-Email-Request':'1',...headers},
 body:JSON.stringify({token})});
const call=(f,request,at=now)=>handlePlanEmail(request,f.env,{now:at});
const base=(extra={})=>({email:'student@example.com',sourcePath:'/degree-plans/synthetic-bs-business/',planId:'synthetic-bs-business',consentVersion:extra.sourcePath==='/plan.html'?'plan-email-workspace-v2':'plan-email-v1',...extra});
const draft={version:3,profile:{name:''},selectedPathwayId:'synthetic-bs-business',learning:[{id:'c1',title:'Synthetic course'},{id:'c2',title:'Second course'}]};

test('migration 0029 creates the request and rate-limit tables and allows the new growth events',t=>{
 assert.match(migration,/CREATE TABLE `plan_email_requests`/);assert.match(migration,/CREATE TABLE `plan_email_rate_limits`/);
 assert.match(migration,/'plan_email_requested','plan_email_unsubscribed'/);assert.match(migration,/'one-click','sent','saved'/);
 assert.match(migration,/INSERT INTO `__new_growth_daily_counts`.*SELECT/);assert.doesNotMatch(migration,/DROP TABLE `(?!growth_daily_counts)/);
 const f=fixture(t),columns=f.sqlite.prepare("PRAGMA table_info('plan_email_requests')").all().map(c=>c.name);
 assert.deepEqual(columns,['id','email','source_path','plan_id','plan_title','plan_snapshot_json','reopen_token_hash','unsubscribe_token_hash','consent_version','consent_text','updates_opt_in','send_status','send_error','created_at','unsubscribed_at','expires_at']);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO plan_email_requests(id,email,source_path,reopen_token_hash,unsubscribe_token_hash,consent_version,consent_text,send_status,created_at,expires_at) VALUES('x','a@b.co','/plan.html',?,?,'v','consent text long enough here','bogus',1,2)").run('a'.repeat(64),'b'.repeat(64)));
 f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-12-10','plan_email_requested','degree-plan','','sent',1)").run();
 assert(['/api/plan-email','/api/plan-email/reopen','/api/plan-email/unsubscribe','/api/admin/plan-email-requests'].every(isPlanEmailPath));assert(!isPlanEmailPath('/api/plan-emails'));
});

test('validation: same-origin header, JSON, email, source, consent version, plan and unexpected fields',async t=>{
 const f=fixture(t);
 assert.equal((await call(f,post(base(),{headers:{'X-Plan-Email-Request':''}}))).status,403);
 assert.equal((await call(f,post(base(),{headers:{Origin:'https://evil.invalid'}}))).status,403);
 assert.equal((await call(f,post(base(),{headers:{'Sec-Fetch-Site':'cross-site'}}))).status,403);
 assert.equal((await call(f,post(base(),{headers:{'Content-Type':'text/plain'}}))).status,415);
 assert.equal((await call(f,post('{bad'))).status,400);
 for(const value of ['','nope','a@b',' ','x'.repeat(250)+'@example.com',42]){const r=await call(f,post(base({email:value})));assert.equal(r.status,400,String(value));assert.equal((await r.json()).code,'invalid_email');}
 assert.equal((await (await call(f,post(base({sourcePath:'https://evil.invalid/'})))).json()).code,'invalid_source');
 assert.equal((await (await call(f,post(base({sourcePath:'/blog/not-a-page/'})))).json()).code,'invalid_source');
 assert.equal((await (await call(f,post(base({consentVersion:'old'})))).json()).code,'consent_outdated');
 assert.equal((await (await call(f,post(base({planId:'unknown-plan'})))).json()).code,'invalid_plan');
 assert.equal((await (await call(f,post(base({planId:undefined})))).json()).code,'invalid_plan');
 assert.equal((await (await call(f,post(base({planId:'Bad Id'})))).json()).code,'invalid_plan');
 assert.equal((await (await call(f,post(base({extra:1})))).json()).code,'invalid_request');
 assert.equal((await (await call(f,post(base({updates:'yes'})))).json()).code,'invalid_request');
 assert.equal((await call(f,new Request(origin+'/api/plan-email',{method:'GET'}))).status,405);
 assert.equal(f.rows().length,0);assert.equal(f.sent.length,0);
});

test('honeypot answers like a success and stores and sends nothing',async t=>{
 const f=fixture(t),r=await call(f,post(base({website:'http://spam.invalid'})));
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,sent:true,reopenUrl:null,fallback:false});
 assert.equal(f.rows().length,0);assert.equal(f.sent.length,0);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM plan_email_rate_limits').get().n,0);
});

test('sends one email with the reopen link, one-click unsubscribe headers and the postal address, and stores only token hashes',async t=>{
 const f=fixture(t),r=await call(f,post(base({updates:true})));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.ok,true);assert.equal(data.sent,true);assert.equal(data.fallback,false);
 assert.match(data.reopenUrl,/^https:\/\/plans\.synthetic\.invalid\/reopen-plan\.html#[A-Za-z0-9_-]{43}$/);
 assert.equal(f.sent.length,1);const mail=f.sent[0].body;
 assert.deepEqual(mail.to,['student@example.com']);assert.match(mail.subject,/Synthetic BS Business/);
 assert(mail.text.includes(data.reopenUrl));assert(mail.html.includes(data.reopenUrl));assert.match(mail.text,/1 Synthetic Way/);assert.doesNotMatch(mail.text+mail.html,/account\.html|returnTo=|mode=signup/);
 assert.match(mail.text,/Save to my account/);assert.match(mail.html,/Save to my account/);
 assert(mail.text.includes('https://plans.synthetic.invalid/degree-plans/synthetic-bs-business/'));assert(mail.html.includes('/degree-plans/synthetic-bs-business/'));
 assert(mail.text.includes('https://plans.synthetic.invalid/credit-matcher/'));assert(mail.html.includes('/credit-matcher/'));
 assert.match(mail.headers['List-Unsubscribe'],/^<https:\/\/plans\.synthetic\.invalid\/api\/plan-email\/unsubscribe\?token=[A-Za-z0-9_-]{43}>$/);assert.equal(mail.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
 assert.equal(f.sent[0].init.headers['Idempotency-Key'].startsWith('plan-email/'),true);
 const [row]=f.rows();assert.equal(row.send_status,'sent');assert.equal(row.updates_opt_in,1);assert.equal(row.plan_id,'synthetic-bs-business');assert.equal(row.expires_at-row.created_at,365*DAY);
 assert.match(row.consent_text,/occasional updates/);const token=data.reopenUrl.split('#')[1];
 assert(!JSON.stringify(row).includes(token));assert.match(row.reopen_token_hash,/^[0-9a-f]{64}$/);
 assert.deepEqual(f.growth,[{event:'plan_email_requested',context:'degree-plan',planId:'synthetic-bs-business',detail:'sent'}]);
});

test('without an email provider the plan is still saved and a copyable link is returned',async t=>{
 const f=fixture(t,{resend:false}),r=await call(f,post(base()));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.sent,false);assert.equal(data.fallback,true);assert.match(data.reopenUrl,/reopen-plan\.html#/);
 const [row]=f.rows();assert.equal(row.send_status,'not_configured');assert.equal(row.updates_opt_in,0);assert.equal(f.growth[0].detail,'saved');
 const failing=fixture(t,{providerStatus:500}),failed=await (await call(failing,post(base()))).json();assert.equal(failed.sent,false);assert.equal(failing.rows()[0].send_status,'failed');assert.equal(failing.rows()[0].send_error,'provider_unavailable');
 assert.equal(failing.sqlite.prepare('SELECT count FROM email_send_days').get().count,0,'a failed send gives back its daily slot');
});

test('daily limits: five per IP hash and three per normalized email hash; no raw IP or address in the limit table',async t=>{
 const f=fixture(t,{resend:false});
 for(let i=0;i<3;i++)assert.equal((await call(f,post(base({email:i%2?'Student@Example.com':'student@example.com'})))).status,200);
 const limited=await call(f,post(base({email:'STUDENT@example.com'})));assert.equal(limited.status,429);assert.equal((await limited.json()).code,'daily_limit');
 assert.equal((await call(f,post(base({email:'other@example.com'})))).status,200);
 const g=fixture(t,{resend:false});
 for(let i=0;i<5;i++)assert.equal((await call(g,post(base({email:'s'+i+'@example.com'})))).status,200);
 assert.equal((await call(g,post(base({email:'s9@example.com'})))).status,429);
 assert.equal((await call(g,post(base({email:'s9@example.com'}),{ip:'198.51.100.2'}))).status,200);
 assert.equal((await call(g,post(base({email:'s8@example.com'})),now+DAY)).status,200,'limits reset the next day');
 const dump=JSON.stringify(g.sqlite.prepare('SELECT * FROM plan_email_rate_limits').all());assert(!dump.includes('203.0.113.7'));assert(!dump.includes('example.com'));
});

test('workspace consent is versioned separately from public pages and old valid links still open',async t=>{
 const f=fixture(t),workspace=base({sourcePath:'/plan.html',snapshot:draft});
 for(const body of [{...workspace,consentVersion:'plan-email-v1'},base({consentVersion:'plan-email-workspace-v2'})]){
   const response=await call(f,post(body));
   assert.equal(response.status,400);assert.equal((await response.json()).code,'consent_outdated');
 }
 assert.equal(f.rows().length,0);assert.equal(f.sent.length,0);
 const result=await (await call(f,post(workspace))).json();
 const row=f.rows()[0],mail=f.sent[0].body;
 assert.equal(mail.html.split(result.reopenUrl).length,2);
 assert.equal(mail.text.split(result.reopenUrl).length,2);
 assert.match(mail.html,/Save to my account/);
 assert.doesNotMatch(mail.html+mail.text,/account\.html|mode=signup|returnTo=|Synthetic course/);
 assert.equal(row.consent_version,'plan-email-workspace-v2');
 assert.equal(row.consent_text,'Anyone with the link can open this copy, including your courses and private notes. Check your email address before sending. Privacy Policy: https://degreesteps.com/privacy/#plan-email');
 assert.equal(row.updates_opt_in,0);
 await call(f,post({...workspace,updates:true}),now+1);
 assert.equal(f.rows()[1].consent_text,row.consent_text+' '+planEmailInternals.UPDATES_TEXT);
 await call(f,post(base()),now+2);
 assert.equal(f.rows()[2].consent_version,'plan-email-v1');
 assert.equal(f.rows()[2].consent_text,planEmailInternals.CONSENT_TEXT);
 f.sqlite.prepare('UPDATE plan_email_requests SET consent_version=?,consent_text=? WHERE id=?').run('plan-email-v1',planEmailInternals.CONSENT_TEXT,row.id);
 const old=await call(f,exchange(new URL(result.reopenUrl).hash.slice(1)));
 assert.equal(old.status,200);assert.deepEqual((await old.json()).snapshot,draft);
});

test('workspace structure limits apply before delivery and on retrieval of previously stored snapshots',async t=>{
 const f=fixture(t),workspace=base({sourcePath:'/plan.html',snapshot:draft});
 const invalid=[
   ...['__proto__','prototype','constructor','x'.repeat(257)].map(key=>JSON.stringify({...draft,sheet:{notes:[{[key]:'private'}]}})),
   JSON.stringify({...draft,deep:Array.from({length:30}).reduce(value=>[value],0)}),
   JSON.stringify({...draft,wide:Array(50000).fill(0)}),
   JSON.stringify({...draft,credits:'overflow'}).replace('"overflow"','1e400')
 ];
 for(const raw of invalid){
   const payload=JSON.stringify(workspace).replace(JSON.stringify(draft),()=>raw);
   const response=await call(f,post(payload));
   assert.equal(response.status,400);assert.equal((await response.json()).code,'invalid_plan');
 }
 assert.equal(f.rows().length,0);assert.equal(f.sent.length,0);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM plan_email_rate_limits').get().n,0);
 const result=await (await call(f,post(workspace))).json();
 const token=new URL(result.reopenUrl).hash.slice(1);
 for(const raw of [...invalid,'{broken','{}',null]){
   f.sqlite.prepare('UPDATE plan_email_requests SET plan_snapshot_json=?').run(raw);
   const response=await call(f,exchange(token)),body=await response.json();
   assert.equal(response.status,503);assert.equal(body.code,'snapshot_unavailable');
   assert.equal(Object.hasOwn(body,'snapshot'),false);assert.equal(Object.hasOwn(body,'planId'),false);
 }
});

test('workspace requests keep the exact draft, reject oversized drafts cleanly, and reopen restores it',async t=>{
 const f=fixture(t,{resend:false});
 const r=await (await call(f,post(base({sourcePath:'/plan.html',planId:'synthetic-bs-business',snapshot:draft})))).json();
 assert.equal(r.sent,false);const token=r.reopenUrl.split('#')[1];
 const reopened=await call(f,exchange(token));assert.equal(reopened.status,200);
 assert.deepEqual(await reopened.json(),{planId:'synthetic-bs-business',title:'Synthetic BS Business — Synthetic University',sourcePath:'/plan.html',snapshot:draft});
 const big=await call(f,post(base({sourcePath:'/plan.html',planId:undefined,snapshot:{...draft,profile:{note:'x'.repeat(planEmailInternals.MAX_SNAPSHOT)}}})));assert.equal(big.status,413);assert.equal((await big.json()).code,'too_large');
 assert.equal((await call(f,post(base({sourcePath:'/plan.html',planId:undefined,snapshot:{version:2}})))).status,400);
 assert.equal((await call(f,post(base({snapshot:draft})))).status,400,'public pages never send a draft');
 for(const bad of ['short','a'.repeat(43).replace(/a$/,'!'),'b'.repeat(43)])assert.equal((await call(f,exchange(bad))).status,404);
 assert.equal((await call(f,exchange(token),now+366*DAY)).status,404,'expired links do not reopen');
 const guide=await (await call(f,post(base({sourcePath:'/blog/synthetic-guide/',planId:undefined})))).json();const row=f.rows().at(-1);assert.equal(row.plan_title,'Synthetic guide title');assert.equal(row.plan_snapshot_json,null);assert(guide.reopenUrl);
});

test('unsubscribe: GET only confirms, POST and RFC 8058 one-click turn updates off for that address',async t=>{
 const f=fixture(t);await call(f,post(base({updates:true})));await call(f,post(base({updates:true,email:'STUDENT@example.com'}),{ip:'198.51.100.9'}));
 const link=f.sent[0].body.headers['List-Unsubscribe'].slice(1,-1),path=new URL(link).pathname+new URL(link).search;
 const confirm=await call(f,new Request(origin+path));assert.equal(confirm.status,200);const copy=await confirm.text();assert.match(copy,/<form method="post"/);assert.match(copy,/won’t change saved-plan alerts/);assert.doesNotMatch(copy,/Stop all DegreeSteps/);assert.equal(f.rows()[0].unsubscribed_at,null,'GET changes nothing');
 const one=await call(f,new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'}));assert.equal(one.status,200);assert.equal(await one.text(),'Unsubscribed');
 for(const row of f.rows()){assert.equal(row.updates_opt_in,0);assert.equal(row.unsubscribed_at,now);}
 assert.deepEqual(f.growth.at(-1),{event:'plan_email_unsubscribed',context:'email',planId:'',detail:'one-click'});
 const again=await call(f,new Request(origin+path,{method:'POST'}));assert.equal(again.status,200);assert.match(await again.text(),/unsubscribed/);
 assert.equal((await call(f,new Request(origin+'/api/plan-email/unsubscribe?token=nope'))).status,404);
 assert.equal((await call(f,new Request(origin+'/api/plan-email/unsubscribe?token=x&y=1'))).status,400);
});

test('owner export: sign-in and owner role required; JSON and spreadsheet-safe CSV without tokens',async t=>{
 const f=fixture(t,{resend:false});await call(f,post(base({email:'=cmd@example.com'})));
 const list=(env)=>handlePlanEmail(new Request(origin+'/api/admin/plan-email-requests'+(env.csv?'?format=csv':'')),env.e,{now});
 assert.equal((await list({e:{...f.env,PORTAL_USER:null}})).status,401);
 assert.equal((await list({e:{...f.env,PORTAL_USER:{id:'member-1'}}})).status,403);
 const ok=await list({e:f.env});assert.equal(ok.status,200);const data=await ok.json();assert.equal(data.items.length,1);assert.equal(data.items[0].email,'=cmd@example.com');assert.equal(data.items[0].send_status,'not_configured');
 assert(!JSON.stringify(data).includes('token'));
 const raw=new Uint8Array(await (await list({e:f.env,csv:true})).arrayBuffer());assert.deepEqual([...raw.slice(0,3)],[0xef,0xbb,0xbf]);const csv=new TextDecoder().decode(raw);assert.match(csv,/^Requested \(UTC\),Email/);assert.match(csv,/'=cmd@example.com/);assert(!/[0-9a-f]{64}/.test(csv));
 assert.equal((await handlePlanEmail(new Request(origin+'/api/admin/plan-email-requests?format=xml'),f.env,{now})).status,400);
});

test('an unstored plan never generates a dead email, even with an available provider',async t=>{
 const f=fixture(t);
 f.sqlite.exec("CREATE TRIGGER unavailable BEFORE INSERT ON plan_email_requests BEGIN SELECT RAISE(ABORT,'storage offline'); END");
 assert.equal((await call(f,post(base()))).status,503);
 assert.equal(f.sent.length,0);assert.equal(f.rows().length,0);assert.equal(f.growth.length,0);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM email_send_days').get().n,0);
});

test('a delivered link works before acknowledgement, even when recording delivery fails',async t=>{
 const f=fixture(t);
 f.sqlite.exec("CREATE TRIGGER unavailable BEFORE UPDATE OF send_status ON plan_email_requests BEGIN SELECT RAISE(ABORT,'status offline'); END");
 let atDelivery;
 const provider=f.env.EMAIL_FETCH;
 f.env.EMAIL_FETCH=async(url,init)=>{
   const token=JSON.parse(init.body).text.match(/reopen-plan\.html#([\w-]{43})/)[1];
   atDelivery=await call(f,exchange(token));
   return provider(url,init);
 };
 const response=await call(f,post(base({sourcePath:'/plan.html',snapshot:draft})));
 assert.equal(response.status,200);assert.equal((await response.json()).sent,true);
 assert.equal(atDelivery.status,200);assert.deepEqual((await atDelivery.json()).snapshot,draft);
 assert.equal(f.sent.length,1);assert.equal(f.rows()[0].send_error,'delivery_unconfirmed');
 const list=await call(f,new Request(origin+'/api/admin/plan-email-requests'));
 assert.equal((await list.json()).items[0].send_status,'unconfirmed');
});

test('unknown delivery preserves a working fallback and the daily reservation without resending',async t=>{
 const f=fixture(t);let attempts=0;
 f.env.EMAIL_FETCH=async()=>{attempts++;throw Error('No response');};
 const data=await (await call(f,post(base()))).json();
 assert.equal(attempts,1);assert.equal(data.sent,false);assert.equal(data.fallback,true);
 assert.equal(f.sqlite.prepare('SELECT count FROM email_send_days').get().count,1);
 assert.equal((await call(f,exchange(new URL(data.reopenUrl).hash.slice(1)))).status,200);
});

test('private exchange requires a bounded same-origin body and never substitutes a public plan for a broken draft',async t=>{
 const f=fixture(t,{resend:false});
 for(const snapshot of [null,{...draft,learning:undefined},{...draft,learning:[null]}])
   assert.equal((await call(f,post(base({sourcePath:'/plan.html',snapshot})))).status,400);
 const data=await (await call(f,post(base({sourcePath:'/plan.html',snapshot:draft})))).json();
 const url=new URL(data.reopenUrl),token=url.hash.slice(1);
 assert.equal(url.search,'');
 assert.equal((await call(f,new Request(origin+'/api/plan-email/reopen?token='+token))).status,405);
 assert.equal((await call(f,exchange(token,{Origin:'https://elsewhere.invalid'}))).status,403);
 assert.equal((await call(f,exchange(token,{'X-Plan-Email-Request':''}))).status,403);
 assert.equal((await call(f,exchange('x'.repeat(300)))).status,413);
 const response=await call(f,exchange(token));
 assert.match(response.headers.get('cache-control'),/private, no-store/);
 assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 assert.equal((await call(f,exchange(token),now+365*DAY)).status,404);
 f.sqlite.exec("UPDATE plan_email_requests SET plan_snapshot_json='null'");
 assert.equal((await call(f,exchange(token))).status,503);
});

test('retention deletes expired requests and old rate-limit rows',async t=>{
 const f=fixture(t,{resend:false});await call(f,post(base()));
 await prunePlanEmail(f.env,now+364*DAY);assert.equal(f.rows().length,1);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM plan_email_rate_limits').get().n,0);
 await prunePlanEmail(f.env,now+365*DAY);assert.equal(f.rows().length,0);
 assert.equal(await prunePlanEmail({}),false);
 assert.equal((await handlePlanEmail(post(base()),{})).status,503);
});

test('the guide email and receipt describe a guide without implying an account saves it',async t=>{
 const f=fixture(t),consentVersion=planEmailInternals.GUIDE_CONSENT_VERSION;
 const result=await call(f,post(base({sourcePath:'/blog/synthetic-guide/',planId:undefined,consentVersion})));
 assert.equal(result.status,200);
 const data=await result.json(),mail=f.sent[0].body;
 assert.match(mail.subject,/DegreeSteps guide: Synthetic guide title/);
 assert.match(mail.html,/Open my guide/);
 assert.match(mail.text,/Reopen your guide/);
 assert(mail.text.includes(data.reopenUrl));
 assert.doesNotMatch(mail.html+mail.text,/Save it to a free account|account\.html|this plan/);
 assert.equal(f.rows()[0].consent_text,planEmailInternals.GUIDE_CONSENT_TEXT);
 assert.equal(f.rows()[0].updates_opt_in,0);
 assert.equal((await call(f,post(base({consentVersion})))).status,400);
});

const estimateConsent='plan-email-estimate-v1';
const estimateRequest=extra=>base({consentVersion:estimateConsent,...extra});
const reviewedEstimate={
 id:'synthetic-bs-business',page:'/degree-plans/synthetic-bs-business/',
 school:'Synthetic University',title:'BS in Business & Finance',modality:'online',
 checkedOn:'2026-12-01',creditSystem:'semester',outside:60,university:60,total:120,
 estimate:{min:10000,max:16000,partial:false},fullCost:{min:16000,max:22200},
 savings:{min:5000,max:8000},duration:{min:29,max:44},pace:'5–8 months of outside courses + 4–6 terms at the university',
 caveats:['Confirm the transfer agreement before enrollment.']
};
async function withEstimate(t,options={}){
 const f=fixture(t,options),source=await f.env.PLAN_EMAIL_DATA();
 f.estimate=reviewedEstimate;
 f.env.PLAN_EMAIL_DATA=async()=>({...source,estimateFor:async()=>f.estimate});
 return f;
}

test('estimate mail includes the reviewed ranges at equal pace, actual units and a private estimate-only link',async t=>{
 const f=await withEstimate(t);
 const response=await call(f,post(estimateRequest({updates:false})));
 assert.equal(response.status,200);
 const {sent,reopenUrl}=await response.json();
 assert.equal(sent,true);
 const row=f.rows()[0],mail=f.sent[0].body;
 assert.equal(row.plan_snapshot_json,null);
 assert.equal(row.updates_opt_in,0);
 assert.equal(row.consent_version,estimateConsent);
 assert.equal(row.consent_text,planEmailInternals.ESTIMATE_CONSENT_TEXT);
 assert.match(mail.subject,/DegreeSteps estimate.*BS in Business & Finance.*Synthetic University/);
 assert.match(mail.html,/BS in Business &amp; Finance/);
 for(const message of [mail.html,mail.text]){
   for(const text of ['$10,000–$16,000','$16,000–$22,200','$5,000–$8,000','120 semester credits','60 outside','60 at the university','2026-12-01','29–44 months',reviewedEstimate.pace,reviewedEstimate.caveats[0],'excludes prior credits','No sign-in required']){
     assert(message.includes(text),text);
   }
   assert.equal(message.split(reopenUrl).length,2);
   assert.doesNotMatch(message,/account\.html|optional updates|occasional updates|student@example.com/);
 }
 assert.equal(new URL(reopenUrl).search,'');
 assert.equal(mail.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
 assert.deepEqual(f.growth,[{event:'plan_email_requested',context:'degree-plan',planId:reviewedEstimate.id,detail:'sent'}]);
 const token=new URL(reopenUrl).hash.slice(1);
 assert(!JSON.stringify(row).includes(token));
 const receipt=await call(f,exchange(token));
 assert.equal(receipt.headers.get('Cache-Control'),'private, no-store');
 assert.equal(receipt.headers.get('Referrer-Policy'),'no-referrer');
 assert.deepEqual(await receipt.json(),{estimate:true,planId:reviewedEstimate.id,title:row.plan_title,sourcePath:reviewedEstimate.page,snapshot:null});
 assert.equal((await call(f,exchange(token),now+365*DAY)).status,404);
 f.estimate=null;
 assert.equal((await call(f,exchange(token))).status,404,'withdrawn estimates must not open an unrelated degree');
});

test('incomplete costs, missing costs and zero outside units never get a savings comparison',async t=>{
 const f=await withEstimate(t);
 const cases=[
  [{creditSystem:'quarter',estimate:{min:12100,max:12100,partial:true},caveats:['Partial estimate. Excludes course charges.']},['Known costs only before aid','quarter credits','$12,100','Excludes course charges.']],
  [{creditSystem:'competency-unit',estimate:null},['A complete price is unavailable','competency units']],
  [{outside:0,university:120},['0 outside','120 at the university']]
 ];
 for(const [changes,expected] of cases){
  f.estimate={...reviewedEstimate,...changes};
  const result=await call(f,post(estimateRequest()));
  assert.equal(result.status,200);
  for(const body of [f.sent.at(-1).body.html,f.sent.at(-1).body.text]){
   for(const line of expected)assert(body.includes(line),line);
   assert.doesNotMatch(body,/\$5,000|Estimated savings|All courses at the university|undefined|NaN/);
  }
 }
});

test('the estimate is bound to a published page and accepts no answers, snapshots or customer prices',async t=>{
 const f=await withEstimate(t);
 for(const headers of [{Origin:'https://other.invalid'},{'Sec-Fetch-Site':'cross-site'},{'X-Plan-Email-Request':''}]){
  assert.equal((await call(f,post(estimateRequest(),{headers}))).status,403);
 }
 assert.equal((await call(f,post(estimateRequest(),{headers:{'Content-Type':'text/plain'}}))).status,415);
 for(const extra of [{sourcePath:'/degree-plans/wrong-school/'},{sourcePath:'/blog/synthetic-guide/'},{sourcePath:'/plan.html',snapshot:draft},{planId:'another-id'},{planId:null},{snapshot:null},{snapshot:draft},{estimate:0},{budget:123},{credits:22},{timeline:6},{savings:150},{school:'Other'}]){
  assert.equal((await call(f,post(estimateRequest(extra)))).status,400,JSON.stringify(extra));
 }
 for(const bad of [null,{...reviewedEstimate,id:'other-id'}]){
  f.estimate=bad;
  const result=await call(f,post(estimateRequest()));
  assert.equal(result.status,400);
  assert.equal((await result.json()).code,'invalid_estimate');
 }
 assert.equal(f.rows().length,0);assert.equal(f.sent.length,0);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM plan_email_rate_limits').get().n,0);
});

test('estimate requests share ordinary mail quotas, retain opt-in separately and can reopen when delivery is disabled',async t=>{
 const f=await withEstimate(t,{resend:false});
 const result=await (await call(f,post(estimateRequest({updates:true})))).json();
 assert.equal(result.sent,false);assert.equal(result.fallback,true);
 assert.equal(f.rows()[0].updates_opt_in,1);
 assert.equal(f.rows()[0].consent_text,planEmailInternals.ESTIMATE_CONSENT_TEXT+' '+planEmailInternals.UPDATES_TEXT);
 const token=new URL(result.reopenUrl).hash.slice(1);
 assert.equal((await call(f,exchange(token,{Origin:'https://other.invalid'}))).status,403);
 assert.equal((await (await call(f,exchange(token))).json()).estimate,true);
 assert.equal((await call(f,post(base()))).status,200);
 assert.equal((await call(f,post(base()))).status,200);
 assert.equal((await call(f,post(estimateRequest()))).status,429);
});
