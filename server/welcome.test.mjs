/** Local SQLite, synthetic identities and a mocked email transport only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handlePortal} from './portal.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {handleWelcome,runWelcome,pruneWelcome,syncWelcomePlan} from './welcome.mjs';

const T=Date.UTC(2026,11,15,15),DAY=86400000,origin='https://test.invalid';
const user={id:'sb-11111111-1111-4111-8111-111111111111',email:'student@example.org'};
const other={id:'sb-22222222-2222-4222-8222-222222222222',email:'other@example.org'};
const planId='private-plan-123',version='planning-tips-v1';
const signup={subscribe:true,portalPlanId:planId,consentVersion:version};
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
const dbFile=tag=>readFileSync(new URL('../drizzle/'+tag+'.sql',import.meta.url),'utf8');
const state={version:3,profile:{school:'Hidden College',degree:'Hidden Major'},selectedPathwayId:'hidden-plan',learning:[],sheet:{notes:'Hidden Text'}};
const writeHeaders={Origin:origin,'X-Portal-Request':'1','Content-Type':'application/json'};
function fixture(t,overrides={}){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  for(const m of journal.entries)sqlite.exec(dbFile(m.tag));
  t.after(()=>sqlite.close());
  const DB={prepare(sql){
    assert.doesNotMatch(sql,/\b(CREATE|ALTER|DROP)\b/i);
    const q=sqlite.prepare(sql);
    return{bind:(...args)=>({first:async()=>q.get(...args)||null,all:async()=>({results:q.all(...args)}),run:async()=>({meta:q.run(...args)})})};
  },async batch(statements){
    sqlite.exec('BEGIN');
    try{
      const results=[];for(const statement of statements)results.push(await statement.run());
      sqlite.exec('COMMIT');return results;
    }catch(error){sqlite.exec('ROLLBACK');throw error;}
  }};
  const sent=[];
  const env={DB,PORTAL_USER:user,WELCOME_EMAILS_ENABLED:'1',EMAIL_SITE_ORIGIN:origin,EMAIL_POSTAL_ADDRESS:'1 Synthetic Road',RESEND_API_KEY:'synthetic-test-only',
    WELCOME_PLAN_LOOKUP:async id=>id===planId?{id,state}:null,
    EMAIL_FETCH:async(url,options)=>{
      assert.equal(url,'https://api.resend.com/emails');assert.equal(options.redirect,'manual');
      sent.push({message:JSON.parse(options.body),key:options.headers['Idempotency-Key']});return Response.json({id:'receipt'});
    },...overrides};
  const call=(body,now=T,opts={},headers={})=>handleWelcome(new Request(origin+'/api/welcome',body===undefined?{}:
    {method:'POST',body:JSON.stringify(body),headers:{...writeHeaders,...headers}}),{...env,...opts},now);
  const rows=(table='welcome_series')=>sqlite.prepare('SELECT * FROM '+table).all();
  return {env,sqlite,sent,call,rows};
}

test('migration is additive, preserves prior opt-ins and starts empty',async t=>{
  assert.equal(journal.entries.find(e=>e.idx===31).tag,'0031_welcome_sequence');
  const sql=dbFile('0031_welcome_sequence');
  assert.doesNotMatch(sql,/^\s*(?:DROP|ALTER|UPDATE|INSERT|DELETE)/mi);
  const {env,sqlite,sent,rows}=fixture(t);
  sqlite.prepare(`INSERT INTO plan_alert_subscriptions (id,user_id,portal_plan_id,plan_id,email,fingerprint,summary_json,created_at,confirmed_at)
   VALUES('a',?,'plan-id-foo','plan-a',?,?,'{}',?,?)`).run(user.id,user.email,'a'.repeat(64),T,T);
  await runWelcome(env,T+DAY*5);
  assert.equal(sent.length,0);assert.equal(rows().length,0);
  assert.equal(rows('plan_alert_subscriptions').length,1);
});

test('account choice requires verified identity, same-origin explicit consent and a saved plan owned through the portal',async t=>{
  const {env,call,rows,sent}=fixture(t);
  assert.equal((await call(undefined,T,{PORTAL_USER:null})).status,401);
  assert.equal((await call(signup,T,{PORTAL_USER:{id:'anonymous',email:user.email}})).status,401);
  assert.equal((await call(signup,T,{}, {Origin:'https://evil.invalid'})).status,403);
  assert.equal((await call(signup,T,{}, {'X-Portal-Request':'0'})).status,403);
  assert.equal((await call(signup,T,{}, {'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await call(signup,T,{}, {'Content-Type':'text/plain'})).status,415);
  for(const body of [{...signup,subscribe:'true'},{...signup,consentVersion:'old'},{...signup,email:other.email},{...signup,portalPlanId:'/'},{...signup,portalPlanId:'a'.repeat(1100)}]){
    assert.equal((await call(body)).status,400);
  }
  assert.equal((await call({...signup,portalPlanId:'other-saved-plan'})).status,404);
  for(const cfg of [{WELCOME_EMAILS_ENABLED:'0'},{EMAIL_POSTAL_ADDRESS:''},{RESEND_API_KEY:''},{EMAIL_DAILY_CAP:0},{EMAIL_SITE_ORIGIN:'http://fake.invalid'}]){
    assert.equal((await call(signup,T,cfg)).status,503);
    assert.deepEqual(await runWelcome({...env,...cfg},T+DAY*2),{skipped:'disabled'});
  }
  const unavailable=await call(signup,T,{WELCOME_PLAN_LOOKUP:async()=>{throw Error('private information');}});
  assert.equal(unavailable.status,503);assert.doesNotMatch(await unavailable.text(),/private information/);
  assert.equal(rows().length,0);assert.equal(sent.length,0);
});

test('one account enrollment, exact consent, no immediate email, scoped settings and no course or token exposure',async t=>{
  const {call,rows,sent}=fixture(t);
  const initial=await call();assert.match(initial.headers.get('Cache-Control'),/no-store/);
  assert.equal((await initial.json()).active,false);
  const result=await (await call(signup)).json();
  assert.equal(result.active,true);assert.equal(result.portalPlanId,planId);
  assert.equal(result.consentVersion,version);assert.equal(result.startedAt,T);
  assert.equal((await (await call(signup,T+60000)).json()).startedAt,T);
  assert.equal((await (await call(undefined,T,{PORTAL_USER:other})).json()).active,false);
  await call({subscribe:false},T,{PORTAL_USER:other});
  assert.equal(rows().length,1);assert.equal(rows()[0].consent_text,result.consentText);
  assert.equal(rows()[0].next_at,T+2*DAY);assert.equal(rows()[0].email,user.email);
  assert.doesNotMatch(JSON.stringify(rows()),/hidden/i);assert.doesNotMatch(JSON.stringify(result),/@|token|hidden/i);
  assert.equal(sent.length,0);
});

const collection={version:3,profile:{},learning:[{id:'hidden-course',title:'Hidden Course',provider:'Hidden Provider',status:'in-progress'}]};
for(const list of [true,false])for(const earned of [false,true]){
  test(`tips for a ${list?'course list':'degree'} with ${earned?'finished work':'no finished work'} use relevant, private links`,async t=>{
    const saved={...(list?collection:state),learning:[{...collection.learning[0],status:earned?'earned':'in-progress'}]};
    const {env,sent,call,rows}=fixture(t,{WELCOME_PLAN_LOOKUP:async id=>({id,state:saved})});
    assert.equal((await (await call()).json()).active,false);
    assert.equal(rows().length,0);
    assert.equal((await call(signup)).status,200);
    assert.equal(rows()[0].has_courses,Number(earned));
    assert.doesNotMatch(JSON.stringify(rows()),/hidden/i);
    const courses='/courses.html?tab=mine',finder='/start.html?sort=fit&fit=1';
    const targets=list
      ? (earned?[finder,courses,courses,finder]:[courses,'/start.html',courses,'/start.html'])
      : ['/plan.html','/plan.html?task=cost-time','/plan.html?task=ask-school','/plan.html?task=next'];
    for(const [i,day] of [2,5,10,21].entries()){
      assert.equal((await runWelcome(env,T+day*DAY)).sent,1);
      const {message}=sent[i];
      const href=origin+targets[i];
      assert.ok(message.text.includes(href+'\n'));
      assert.ok(message.html.includes('href="'+href.replaceAll('&','&amp;')+'"'));
      assert.ok(message.text.includes(origin+'/account.html#saved-plans'));
      assert.equal(message.text.includes('This is your last tip.'),i===3);
      assert.doesNotMatch(JSON.stringify(message),/hidden|private-plan|sb-1111|synthetic-test-only/i);
    }
    assert.match(sent[2].message.text,earned?/completed course/:/provider/i);
    assert.equal(rows()[0].reason,'completed');
  });
}

test('course-list tips stop when the list empties or a degree is selected, including after a student finishes a course',async t=>{
  const {env,sent,call,rows}=fixture(t,{WELCOME_PLAN_LOOKUP:async id=>({id,state:collection})});
  const save=(saved,day)=>syncWelcomePlan(env,user,planId,Response.json({item:{id:planId,state:saved}}),T+day*DAY);
  for(const invalid of [{learning:[]},{learning:[null,{status:'earned'}]},{sheet:{isExample:true}},{selectedPathwayId:'custom-target'}]){
    assert.equal((await call(signup,T,{WELCOME_PLAN_LOOKUP:async id=>({id,state:{...collection,...invalid}})})).status,409);
  }
  await save(collection,0);
  assert.equal(rows().length,0);
  await call(signup);await save({...collection,learning:[]},1);
  assert.equal(rows()[0].reason,'plan');
  await call(signup,T+DAY);
  const learning=[{...collection.learning[0],status:'earned'}];
  await save({...collection,learning},2);
  assert.equal((await runWelcome(env,T+3*DAY)).sent,1);
  assert.match(sent[0].message.text,/Find matching degrees/);
  await save({...state,learning},4);
  assert.ok(rows().every(row=>row.reason==='plan'&&row.email===null&&row.plan_hash===null));
  assert.equal((await runWelcome(env,T+6*DAY)).sent,0);
});

test('only days 2, 5, 10 and 21 send and saved-course changes personalize the next tip without exposing the course',async t=>{
  const {env,call,rows,sent}=fixture(t);await call(signup);
  for(const [i,day] of [2,5,10,21].entries()){
    assert.equal((await runWelcome(env,T+day*DAY-1)).sent,0);
    if(day===5)await syncWelcomePlan(env,user,planId,Response.json({item:{id:planId,state:{...state,learning:[{title:'Hidden Course',status:'earned'}]}}}),T+4*DAY);
    const concurrent=await Promise.all([runWelcome(env,T+day*DAY),runWelcome(env,T+day*DAY)]);
    assert.equal(concurrent.reduce((sum,x)=>sum+x.sent,0),1);
    assert.equal((await runWelcome(env,T+day*DAY+120000)).sent,0);
    const {message,key}=sent[i];
    assert.equal(key,'welcome/'+rows()[0].id+'/'+i);
    assert.deepEqual(message.to,[user.email]);
    assert.match(message.text,/1 Synthetic Road/);
    assert.match(message.html,/Stop planning tips/);
    assert(message.text.includes(origin+'/account.html'));
    if(day===5)assert.match(message.text,/match one course you finished/);
    assert.doesNotMatch(JSON.stringify(message),/hidden|private-plan|sb-1111|synthetic-test-only/i);
    assert.equal(message.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
    const token=new URL(message.headers['List-Unsubscribe'].slice(1,-1)).searchParams.get('token');
    assert.equal(rows('welcome_tokens')[i].token_hash,createHash('sha256').update(token).digest('hex'));
    assert(!JSON.stringify(rows('welcome_tokens')).includes(token));
  }
  assert.equal(new Set(sent.map(x=>x.message.subject)).size,4);
  assert.equal(rows()[0].email,null);assert.equal(rows()[0].portal_plan_id,null);
  assert.equal(rows()[0].reason,'completed');assert.equal(rows()[0].has_courses,0);
  assert.equal(rows('email_send_days').reduce((sum,r)=>sum+r.count,0),4);
  assert.equal((await (await call(undefined,T+22*DAY)).json()).active,false);
  await pruneWelcome(env,T+112*DAY);assert.equal(rows().length,0);assert.equal(rows('welcome_tokens').length,0);
});

test('mail scanners cannot cancel. Manual and RFC 8058 links are scoped, idempotent and work when sending is disabled',async t=>{
  const {env,sent,rows,call}=fixture(t);await call(signup);await runWelcome(env,T+2*DAY);
  const href=sent[0].message.headers['List-Unsubscribe'].slice(1,-1);
  const link=(url,body)=>handleWelcome(new Request(url,body?{method:'POST',body:new URLSearchParams(body)}:{}),{...env,WELCOME_EMAILS_ENABLED:'0'},T+3*DAY);
  const page=await link(href);assert.equal(page.status,200);assert.match(await page.text(),/Stop planning tips/);
  assert.equal((await link(href+'&token=bad')).status,400);
  assert.equal((await link(href,{confirm:'no'})).status,400);assert.equal(rows()[0].ended_at,null);
  assert.equal((await link(href,{confirm:'1'})).status,200);
  assert.equal(rows()[0].reason,'unsubscribe');assert.equal(rows()[0].email,null);
  assert.equal((await call(signup,T+3*DAY)).status,200);
  const body={'List-Unsubscribe':'One-Click'};
  assert.equal((await link(href,body)).status,200);assert.equal(rows()[1].ended_at,null);
  assert.equal((await runWelcome(env,T+5*DAY)).sent,1);
  const newer=sent[1].message.headers['List-Unsubscribe'].slice(1,-1);
  const canceled=await handleWelcome(new Request(newer,{method:'POST',body:new URLSearchParams(body)}),env,T+6*DAY);
  assert.equal(canceled.status,200);assert.equal(rows()[1].reason,'unsubscribe');
  assert.equal((await runWelcome(env,T+8*DAY)).sent,0);
});

test('account opt-out, address change, plan deletion, graduation, goal change and profile deletion suppress future tips',async t=>{
  const {env,call,rows,sent}=fixture(t);
  await call(signup);await call({subscribe:false},T+1,{WELCOME_EMAILS_ENABLED:'0'});assert.equal(rows()[0].reason,'unsubscribe');
  await call(signup,T+DAY);
  await call(undefined,T+DAY+1,{PORTAL_USER:{...user,email:other.email}});assert.equal(rows()[1].reason,'account');
  await call(signup,T+2*DAY);
  await syncWelcomePlan(env,user,'different-id',null,T+2*DAY+1);assert.equal(rows()[2].ended_at,null);
  await syncWelcomePlan(env,user,planId,null,T+2*DAY+2);assert.equal(rows()[2].reason,'plan');
  await call(signup,T+3*DAY);
  const sync=(state,now)=>syncWelcomePlan(env,user,planId,Response.json({item:{id:planId,state}}),now);
  await sync({...state,selectedPathwayId:'new-school'},T+3*DAY+1);assert.equal(rows()[3].reason,'plan');
  await call(signup,T+4*DAY);
  await sync({...state,checklist:{plans:{[state.selectedPathwayId]:{items:{'apply-to-graduate':{status:'done'}}}}}},T+4*DAY+1);
  assert.equal(rows()[4].reason,'completed');
  await runWelcome(env,T+6*DAY);assert.equal(sent.length,0);
  await call(signup,T+7*DAY);await runWelcome(env,T+9*DAY);assert.equal(sent.length,1);
  await syncWelcomePlan(env,user,null,null,T+9*DAY+1);assert.equal(rows().length,0);assert.equal(rows('welcome_tokens').length,0);
});

test('missed windows are skipped, daily cap is shared and delivery uncertainty is never retried',async t=>{
  const {env,call,rows,sqlite,sent}=fixture(t,{EMAIL_DAILY_CAP:'1'});await call(signup);
  assert.equal((await runWelcome(env,T+3*DAY)).sent,0);assert.equal(rows()[0].next_at,T+5*DAY);
  sqlite.prepare('INSERT INTO email_send_days VALUES(?,1)').run(new Date(T+5*DAY).toISOString().slice(0,10));
  assert.equal((await runWelcome(env,T+5*DAY)).capped,true);
  assert.equal((await runWelcome(env,T+6*DAY)).sent,0);assert.equal(rows()[0].next_at,T+10*DAY);
  const timeout={...env,EMAIL_FETCH:async()=>{throw Error('unknown delivery');}};
  assert.equal((await runWelcome(timeout,T+10*DAY)).failed,1);
  assert.equal((await runWelcome(env,T+10*DAY+1)).sent,0);
  assert.equal(rows()[0].reason,'delivery');assert.equal(sent.length,0);
  await call(signup,T+12*DAY);await pruneWelcome(env,T+34*DAY);
  assert.equal(rows()[1].reason,'expired');assert.equal(rows()[1].email,null);
});

test('a recent plan alert delays a tip within its window without modifying or enrolling alerts',async t=>{
  const {env,sqlite,call,rows,sent}=fixture(t);
  const due=T+2*DAY, alertAt=due-3600000;
  sqlite.prepare(`INSERT INTO plan_alert_subscriptions (id,user_id,portal_plan_id,plan_id,email,fingerprint,summary_json,created_at,confirmed_at,last_change_email_at)
   VALUES('a',?,'plan-id-foo','plan-a',?,?,'{}',?,?,?)`).run(user.id,user.email,'a'.repeat(64),T,T,alertAt);
  const original=rows('plan_alert_subscriptions');
  await call(signup);
  assert.equal((await runWelcome(env,due)).skipped,1);
  assert.equal(sent.length,0);assert.equal(rows('email_send_days').length,0);
  assert.equal(rows()[0].next_at,alertAt+DAY);
  assert.equal((await runWelcome(env,alertAt+DAY)).sent,1);
  assert.deepEqual(rows('plan_alert_subscriptions'),original);
});

test('repeated opt-ins are bounded but an unsubscribe stays available',async t=>{
  const {call,rows,sent}=fixture(t);
  for(let i=0;i<4;i++){
    assert.equal((await call(signup,T+i*2)).status,200);
    assert.equal((await call({subscribe:false},T+i*2+1)).status,200);
  }
  assert.equal((await call(signup,T+10)).status,429);
  assert.equal((await call({subscribe:false},T+11)).status,200);
  assert.equal(rows().length,4);assert(rows().every(r=>r.email===null));
  assert.equal((await call(signup,T+DAY)).status,200);
  assert.equal(sent.length,0);
});

test('a completed checklist for another goal never prevents enrollment or ends the selected goal’s tips',async t=>{
  const {env,call,rows}=fixture(t);
  const id='liberty-catalog-048aa55ff75b7f01',index=JSON.parse(readFileSync(new URL('../dist/data/plan-library-index.json',import.meta.url),'utf8')).plans;
  const active=index[id].modelId;
  assert.ok(active&&active!==id);
  const done={items:{'apply-to-graduate':{status:'done'}}};
  const plans={'previous-degree':done,[active]:{items:{'apply-to-graduate':{status:'doing'}}}};
  const selected={...state,selectedPathwayId:id,checklist:{version:1,plans}};
  const lookup={WELCOME_PLAN_LOOKUP:async()=>({id:planId,state:selected}),WELCOME_PLAN_INDEX:async()=>index};
  assert.equal((await call(signup,T,lookup)).status,200);
  assert.equal((await (await call(undefined,T+1,lookup)).json()).active,true);
  const save=()=>syncWelcomePlan({...env,...lookup},user,planId,Response.json({item:{id:planId,state:selected}}),T+2);
  await save();assert.equal(rows()[0].ended_at,null);
  plans[active]=done;
  await save();assert.equal(rows()[0].reason,'completed');
  assert.equal((await call(signup,T+3,lookup)).status,409);
});

test('a custom goal matches the checklist’s normalized school and degree hash',async t=>{
  const {default:checklist}=await import('../dist/student-checklist.js');
  const {call}=fixture(t);
  const selected={...state,selectedPathwayId:'custom-target',profile:{school:'  New   College ',degree:'BA Arts'}};
  const scope=checklist.build(selected,{}).scope;
  assert.match(scope,/^custom-target-[a-f0-9]{16}$/);
  const plans={'custom-target-old':{items:{'apply-to-graduate':{status:'done'}}}};
  const lookup={WELCOME_PLAN_LOOKUP:async()=>({id:planId,state:{...selected,checklist:{version:1,plans}}})};
  assert.equal((await call(signup,T,lookup)).status,200);
  plans[scope]=plans['custom-target-old'];
  assert.equal((await (await call(undefined,T+1,lookup)).json()).active,false);
});

test('explicit email origin must match the account host and staging has no implicit production fallback',async t=>{
  const {env,call,sent}=fixture(t);
  for(const cfg of [{EMAIL_SITE_ORIGIN:''},{EMAIL_SITE_ORIGIN:undefined},{EMAIL_SITE_ORIGIN:'https://degreesteps.com'},{WELCOME_EMAILS_STAGING:true}]){
    assert.equal((await call(signup,T,cfg)).status,503);
    assert.equal((await (await call(undefined,T,cfg)).json()).enabled,false);
  }
  await call(signup);
  for(const cfg of [{EMAIL_SITE_ORIGIN:''},{WELCOME_EMAILS_STAGING:true},{WELCOME_EMAILS_STAGING:true,EMAIL_SITE_ORIGIN:'https://degreesteps.com'}]){
    assert.deepEqual(await runWelcome({...env,...cfg},T+2*DAY),{skipped:'disabled'});
  }
  assert.equal(sent.length,0);
  assert.equal((await call({subscribe:false},T+1,{EMAIL_SITE_ORIGIN:''})).status,200);
});

test('a plan disappearing during signup leaves no sendable enrollment',async t=>{
  const {env,call,sent,rows}=fixture(t);let checks=0;
  const result=await call(signup,T,{WELCOME_PLAN_LOOKUP:async()=>++checks===1?{id:planId,state}:null});
  assert.equal(result.status,409);assert.equal(rows()[0].email,null);
  await runWelcome(env,T+2*DAY);assert.equal(sent.length,0);
});

for(const backend of ['d1','supabase']){
  for(const target of ['plan','profile']){
    test(backend+': '+target+' deletion cannot succeed while stopping tips fails, even when mail is disabled',async t=>{
      const mutatingRPCs=[];
      const {env,sent,call,sqlite,rows}=fixture(t,{
        PORTAL_STORAGE_BACKEND:backend,PORTAL_AUTH_REQUIRED:true,PORTAL_USER_ACCESS_TOKEN:'synthetic-access',
        PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_only',PORTAL_SUPABASE_URL:'https://identity.invalid',
        PORTAL_DATA_FETCH:async(url,options)=>{
          const action=new URL(url).pathname.split('/').at(-1);
          const payload=JSON.parse(options.body);
          assert.equal(payload.p_actor_id,user.id.slice(3));
          if(action==='degreesteps_plan_get')return Response.json({id:planId,revision:1,state});
          assert(['degreesteps_plan_delete','degreesteps_portal_delete'].includes(action));
          mutatingRPCs.push(action);return Response.json({deleted:true});
        }
      });
      const request=(path,method,body)=>handlePortal(new Request(origin+'/api/portal'+path,{
        method,headers:writeHeaders,body:JSON.stringify(body)
      }),{...env,WELCOME_EMAILS_ENABLED:'0'});
      let id=planId;
      if(backend==='d1'){
        const created=await request('/plans','POST',{consent:true,state,title:'Test plan'});
        assert.equal(created.status,201);
        id=(await created.json()).item.id;
      }
      assert.equal((await call({...signup,portalPlanId:id},T,{WELCOME_PLAN_LOOKUP:async()=>({id,state})})).status,200);
      const isPlan=target==='plan',path=isPlan?'/plans/'+id:'/profile';
      const remove=body=>request(path,'DELETE',body);
      const valid=isPlan?{revision:1}:{confirmation:'DELETE MY PORTAL DATA'};
      assert.equal((await remove(isPlan?{revision:2}:{confirmation:'invalid'})).status,isPlan?409:400);
      assert.equal(rows()[0].ended_at,null);
      sqlite.exec(`CREATE TRIGGER fail_revocation BEFORE ${isPlan?'UPDATE':'DELETE'} ON welcome_series
        BEGIN SELECT RAISE(ABORT, 'Synthetic private error'); END`);
      const failed=await remove(valid);
      assert(failed.status>=500);assert.doesNotMatch(await failed.text(),/Synthetic private error/);
      assert.equal(rows()[0].ended_at,null);assert.equal(mutatingRPCs.length,0);
      if(backend==='d1')assert.equal(rows('portal_plans').length,1);
      sqlite.exec('DROP TRIGGER fail_revocation');
      assert.equal((await remove(valid)).status,200);
      if(isPlan){assert.equal(rows()[0].reason,'plan');assert.equal(rows()[0].email,null);}
      else assert.equal(rows().length,0);
      if(backend==='d1')assert.equal(rows('portal_plans').length,0);
      else assert.deepEqual(mutatingRPCs,[isPlan?'degreesteps_plan_delete':'degreesteps_portal_delete']);
      await runWelcome(env,T+2*DAY);assert.equal(sent.length,0);
    });
  }
}
