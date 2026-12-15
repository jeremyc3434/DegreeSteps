/** Email plan alerts through the actual compiled Worker: flag boundary, ownership via the portal, scheduled send, cleanup. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTrustedDatabase} from './scripts/d1-snapshot.mjs';

const origin='https://alerts.synthetic.invalid',uuid='22222222-2222-4222-8222-222222222222',student='sb-'+uuid,KEY='re_worker_test_key_not_real_0001';
const workers=await Promise.all([['Sites','./outputs/site/dist/server/index.js'],['native','./outputs/cloudflare/runtime/worker.mjs']].map(async([kind,path])=>({kind,worker:(await import(kind==='native'?new URL(path,import.meta.url):'data:text/javascript;base64,'+readFileSync(new URL(path,import.meta.url)).toString('base64'))).default})));
const index=JSON.parse(readFileSync(new URL('./dist/data/plan-library-index.json',import.meta.url),'utf8')).plans;
const registry=JSON.parse(readFileSync(new URL('./dist/data/curriculum-registry.json',import.meta.url),'utf8')).models;
const planId='liberty-business-residential',entry=registry.find(item=>item.id===index[planId].modelId);
function fixture(t,flags={}){
  const sqlite=createTrustedDatabase();t.after(()=>sqlite.close());const calls={auth:0,queries:[],mail:[]};
  const bind=(sql,values)=>{const statement=sqlite.prepare(sql);return{first:async()=>statement.get(...values)||null,all:async()=>({results:statement.all(...values)}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})};};
  const DB={prepare(sql){calls.queries.push(sql);return{bind:(...values)=>bind(sql,values)};},async batch(statements){sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
  const env={DB,PORTAL_SUPABASE_URL:'https://identity.synthetic.invalid',PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_alerts_test',
    PORTAL_AUTH_FETCH:async url=>{calls.auth++;if(new URL(url).pathname==='/auth/v1/user')return Response.json({id:uuid,email:'student@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'});throw Error('Unexpected synthetic identity request');},
    ASSETS:{async fetch(request){return new Response(readFileSync(new URL('./dist'+new URL(request.url).pathname,import.meta.url)));}},
    RESEND_API_KEY:KEY,EMAIL_POSTAL_ADDRESS:'DegreeSteps, PO Box 0000, Example City, ST 00000',EMAIL_SITE_ORIGIN:origin,
    EMAIL_FETCH:async(url,options)=>{calls.mail.push({url,options,body:JSON.parse(options.body)});return Response.json({id:'synthetic-email'});},...flags};
  t.mock.method(globalThis,'fetch',async()=>{throw Error('No live provider calls are allowed in this test');});
  const pending=[];return{sqlite,env,calls,ctx:{waitUntil(promise){pending.push(promise);}},settle:()=>Promise.allSettled(pending.splice(0))};
}
const cookie='__Host-degreepath_access=verified-access';
const write=(path,method,body)=>new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Portal-Request':'1',Cookie:cookie},body:JSON.stringify(body)});
const state={version:3,profile:{school:entry.school,degree:entry.title,pathwayId:planId},selectedPathwayId:planId,learning:[]};

for(const {kind,worker}of workers){
  test(kind+': with EMAIL_ALERTS_ENABLED unset every alert route is 404 before identity or database work',async t=>{
    const f=fixture(t);
    for(const request of [new Request(origin+'/api/alerts/subscriptions',{headers:{Cookie:cookie}}),write('/api/alerts/subscriptions','POST',{portalPlanId:'x'.repeat(10),planId,consent:true}),new Request(origin+'/api/alerts/unsubscribe?token='+'a'.repeat(43),{method:'POST'})]){
      const response=await worker.fetch(request,f.env,f.ctx);assert.equal(response.status,404);
    }
    await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,12,30)},f.env,f.ctx);await f.settle();
    assert.equal(f.calls.auth,0);assert(!f.calls.queries.some(sql=>/plan_alert|email_send/.test(sql)));assert.equal(f.calls.mail.length,0);
  });
  test(kind+': a signed-in owner subscribes a saved plan, the scheduled run emails one change, and deleting the plan removes the alert',async t=>{
    const f=fixture(t,{EMAIL_ALERTS_ENABLED:'1'});
    const saved=await worker.fetch(write('/api/portal/plans','POST',{title:'My plan',state,consent:true}),f.env,f.ctx);assert.equal(saved.status,201,await saved.clone().text());const portalPlanId=(await saved.json()).item.id;
    const wrong=await worker.fetch(write('/api/alerts/subscriptions','POST',{portalPlanId:'not-my-plan-0001',planId,consent:true}),f.env,f.ctx);assert.equal(wrong.status,404);
    const created=await worker.fetch(write('/api/alerts/subscriptions','POST',{portalPlanId,planId,consent:true}),f.env,f.ctx);const body=await created.json();
    assert.equal(created.status,201,JSON.stringify(body));assert.equal(body.email,'student@example.invalid');assert.equal(body.item.title,entry.title+' — '+entry.school);
    assert.deepEqual(f.sqlite.prepare("SELECT event,plan_id FROM growth_daily_counts").all().map(row=>({...row})),[{event:'alert_subscribed',plan_id:planId}]);
    await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,12,30)},f.env,f.ctx);await f.settle();assert.equal(f.calls.mail.length,0,'Nothing changed in the built plan');
    f.sqlite.prepare("UPDATE plan_alert_subscriptions SET fingerprint=?,summary_json=?").run('0'.repeat(64),JSON.stringify({credits:120,outside:80,university:40,costMin:1000,costMax:2000,costPartial:false,tier:'confirmation',openItems:3,questions:3,model:'old'}));
    await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,13,15)},f.env,f.ctx);await f.settle();assert.equal(f.calls.mail.length,0,'Alerts run once an hour');
    await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,13,30)},f.env,f.ctx);await f.settle();
    assert.equal(f.calls.mail.length,1);const mail=f.calls.mail[0];assert.equal(mail.url,'https://api.resend.com/emails');assert.equal(mail.options.redirect,'manual');
    assert.equal(mail.body.subject,'Your '+entry.title+' — '+entry.school+' plan changed');assert.match(mail.body.text,/degree-plans\/liberty-business-residential\//);assert.ok(mail.body.headers['List-Unsubscribe-Post']);
    await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,14,30)},f.env,f.ctx);await f.settle();assert.equal(f.calls.mail.length,1,'The same change is sent once');
    const listed=await (await worker.fetch(new Request(origin+'/api/alerts/subscriptions',{headers:{Cookie:cookie}}),f.env,f.ctx)).text();assert(!listed.includes(KEY));
    const removed=await worker.fetch(write('/api/portal/plans/'+portalPlanId,'DELETE',{revision:1}),f.env,f.ctx);assert.equal(removed.status,200);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM plan_alert_subscriptions').get().n,0);assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM plan_alert_tokens').get().n,0);
  });
  test(kind+': planning tips require a separate choice on the signed-in account, use the scheduled job and stop on plan deletion',async t=>{
    const f=fixture(t,{WELCOME_EMAILS_ENABLED:'1'});
    const call=(request,env=f.env)=>worker.fetch(request,env,f.ctx);
    const settings=()=>new Request(origin+'/api/welcome',{headers:{Cookie:cookie}});
    assert.equal((await call(new Request(origin+'/api/welcome'))).status,401);
    const initial=await (await call(settings())).json();
    assert.equal(initial.enabled,true);assert.equal(initial.active,false);
    const saved=await call(write('/api/portal/plans','POST',{title:'My plan',state,consent:true}));
    assert.equal(saved.status,201);const portalPlanId=(await saved.json()).item.id;
    const enroll=id=>write('/api/welcome','POST',{subscribe:true,portalPlanId:id,consentVersion:initial.consentVersion});
    assert.equal((await call(enroll('not-my-plan-0001'))).status,404);
    assert.equal((await call(enroll(portalPlanId),{...f.env,WELCOME_EMAILS_ENABLED:'0'})).status,503);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM welcome_series').get().n,0);
    const enrolled=await call(enroll(portalPlanId));assert.equal(enrolled.status,200,await enrolled.clone().text());
    assert.equal((await enrolled.json()).active,true);assert.equal(f.calls.mail.length,0);
    assert.equal((await (await call(settings())).json()).portalPlanId,portalPlanId);
    const run=async env=>{await worker.scheduled({scheduledTime:Date.UTC(2026,10,22,14,4)},env,f.ctx);await f.settle();};
    const now=Date.now();
    f.sqlite.prepare('UPDATE welcome_series SET started_at=?, next_at=?').run(now-2*86400000,now);
    await run({...f.env,WELCOME_EMAILS_ENABLED:'0'});assert.equal(f.calls.mail.length,0);
    await run(f.env);await run(f.env);assert.equal(f.calls.mail.length,1);
    const mail=f.calls.mail[0].body;
    assert.deepEqual(mail.to,['student@example.invalid']);assert.equal(mail.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
    assert.equal((await call(write('/api/portal/plans/'+portalPlanId,'DELETE',{revision:1}))).status,200);
    const ended=f.sqlite.prepare('SELECT email,reason FROM welcome_series').get();
    assert.equal(ended.email,null);assert.equal(ended.reason,'plan');
    const link=mail.headers['List-Unsubscribe'].slice(1,-1);assert.equal(new URL(link).origin,origin);
    const response=await call(new Request(link,{method:'POST',body:new URLSearchParams({'List-Unsubscribe':'One-Click'})}),{...f.env,WELCOME_EMAILS_ENABLED:'0'});
    assert.equal(response.status,200);
  });
  test(kind+': planning tips check the signed-in student’s Supabase plan via the normal portal RPC and honor goal changes',async t=>{
    const id='owned-supabase-plan',requests=[];
    const f=fixture(t,{WELCOME_EMAILS_ENABLED:'1',PORTAL_STORAGE_BACKEND:'supabase',PORTAL_DATA_FETCH:async(url,options)=>{
      const body=JSON.parse(options.body);requests.push({path:new URL(url).pathname,subject:body.p_actor_id,plan:body.p_id,authorization:options.headers.Authorization});
      return Response.json({id,title:'My plan',state:body.p_state||state,revision:body.p_revision?2:1});
    }});
    const call=request=>worker.fetch(request,f.env,f.ctx);
    const signup=write('/api/welcome','POST',{subscribe:true,portalPlanId:id,consentVersion:'planning-tips-v1'});
    assert.equal((await call(signup)).status,200);
    const updated=await call(write('/api/portal/plans/'+id,'PUT',{title:'My plan',state:{...state,selectedPathwayId:'new-goal'},revision:1}));
    assert.equal(updated.status,200,await updated.clone().text());
    assert.deepEqual(requests,['get','get','save'].map(action=>({path:'/rest/v1/rpc/degreesteps_plan_'+action,subject:uuid,plan:id,authorization:'Bearer verified-access'})));
    const ended=f.sqlite.prepare('SELECT * FROM welcome_series').get();
    assert.equal(ended.reason,'plan');assert.equal(ended.email,null);assert.doesNotMatch(JSON.stringify(ended),/verified-access/);
    assert.equal(f.calls.mail.length,0);
  });
}
