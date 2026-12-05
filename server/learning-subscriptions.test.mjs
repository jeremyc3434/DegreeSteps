import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleLearningBilling,getLearningUsage,reserveLearningRun,settleLearningRun,learningBillingInternals} from './learning-billing.mjs';
import {learningPlanConfigured} from './learning-payments.mjs';

// Monthly plan: Stripe is faked at the HTTP boundary; webhooks are signed with a
// synthetic secret exactly as Stripe signs them. No real Stripe account is used.
const USER='sb-11111111-1111-4111-8111-111111111111',OTHER='sb-22222222-2222-4222-8222-222222222222';
const origin='https://degreesteps.com',stamp=Date.parse('2026-11-28T12:00:00Z'),DAY=86400000;
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
class LocalD1{
  constructor(){this.queue=Promise.resolve();this.sqlite=new DatabaseSync(':memory:');for(const e of journal.entries)this.sqlite.exec(readFileSync(new URL('../drizzle/'+e.tag+'.sql',import.meta.url),'utf8'));}
  prepare(sql){const q=this.sqlite.prepare(sql);return{bind:(...values)=>({first:async()=>q.get(...values)||null,all:async()=>({results:q.all(...values)}),run:async()=>({meta:{changes:Number(q.run(...values).changes)}})})};}
  async batch(statements){const job=this.queue.then(async()=>{this.sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());this.sqlite.exec('COMMIT');return out;}catch(error){this.sqlite.exec('ROLLBACK');throw error;}});this.queue=job.catch(()=>{});return job;}
}
function subscription(patch={},item={}){
  const start=Math.floor((stamp-DAY)/1000),end=Math.floor((stamp+29*DAY)/1000);
  return{id:'sub_test0001',object:'subscription',livemode:false,status:'active',customer:'cus_test0001',cancel_at_period_end:false,cancel_at:null,metadata:{application:'degreesteps-learning-plan',learning_user_id:USER},items:{data:[{quantity:1,current_period_start:start,current_period_end:end,price:{id:'price_test0001',unit_amount:999,currency:'usd',recurring:{interval:'month',interval_count:1}},...item}]},...patch};
}
function fixture(t,extra={}){
  const DB=new LocalD1();t.after(()=>DB.sqlite.close());
  const stripe={calls:[],subs:new Map([['sub_test0001',subscription()]]),sessions:new Map()};
  const env={DB,LEARNING_ENABLED:'1',LEARNING_PILOT_ENABLED:'1',LEARNING_PAYMENTS_ENABLED:'1',LEARNING_STRIPE_MODE:'test',LEARNING_STRIPE_SECRET_KEY:'rk_'+'test_'+'synthetic'.repeat(4),LEARNING_STRIPE_WEBHOOK_SECRET:'whsec_'+'synthetic'.repeat(4),LEARNING_STRIPE_PRICE_ID:'price_test0001',PORTAL_USER:{id:USER},LEARNING_NOW:()=>stamp,...extra};
  env.LEARNING_STRIPE_FETCH=async(url,options)=>{
    stripe.calls.push({url,options,form:options.body?new URLSearchParams(options.body):null});assert(url.startsWith('https://api.stripe.com/v1/'));assert.equal(options.headers.Authorization,'Bearer '+env.LEARNING_STRIPE_SECRET_KEY);
    const path=url.slice('https://api.stripe.com/v1'.length);
    if(path==='/checkout/sessions'&&options.method==='POST'){const form=new URLSearchParams(options.body),id='cs_test_plan'+String(stripe.sessions.size+1).padStart(4,'0');const session={id,object:'checkout.session',mode:form.get('mode'),livemode:false,status:'open',client_reference_id:form.get('client_reference_id'),metadata:Object.fromEntries([...form].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v])),subscription:null,url:'https://checkout.stripe.com/c/pay/'+id};stripe.sessions.set(id,session);return Response.json(session);}
    if(path.startsWith('/checkout/sessions/'))return stripe.sessions.has(decodeURIComponent(path.slice(19)))?Response.json(stripe.sessions.get(decodeURIComponent(path.slice(19)))):new Response('{}',{status:404});
    if(path.startsWith('/subscriptions/'))return stripe.subs.has(decodeURIComponent(path.slice(15)))?Response.json(stripe.subs.get(decodeURIComponent(path.slice(15)))):new Response('{}',{status:404});
    if(path==='/billing_portal/sessions'){const form=new URLSearchParams(options.body);return Response.json({object:'billing_portal.session',customer:form.get('customer'),livemode:false,url:'https://billing.stripe.com/p/session/test_synthetic'});}
    return new Response('{}',{status:404});
  };
  return{env,stripe,DB};
}
const post=(path,body,headers={})=>new Request(origin+'/api/learning/billing/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Learning-Request':'1',...headers},body:JSON.stringify(body)});
const event=(type,object,id='evt_test'+Math.random().toString(36).slice(2,10))=>({id,type,livemode:false,data:{object}});
function hook(env,data,{secret=env.LEARNING_STRIPE_WEBHOOK_SECRET,timestamp=Math.floor(stamp/1000),raw=JSON.stringify(data)}={}){return new Request(origin+'/api/learning/billing/webhook',{method:'POST',headers:{'Content-Type':'application/json','Stripe-Signature':'t='+timestamp+',v1='+createHmac('sha256',secret).update(timestamp+'.'+raw).digest('hex')},body:raw});}
const deliver=async(env,data,options)=>{const response=await handleLearningBilling(hook(env,data,options),{...env,PORTAL_USER:null});return{status:response.status,body:await response.json()};};
const row=f=>f.DB.sqlite.prepare('SELECT * FROM learning_subscriptions').get();
const run=(extra={})=>({userId:USER,projectId:crypto.randomUUID(),requestId:crypto.randomUUID(),kind:'writing',action:'plan',maxCostMicroUsd:900000,...extra});
const known={input_tokens:1000,output_tokens:100,cache_creation_input_tokens:0,cache_read_input_tokens:0};

test('D1-0026 is additive and stores only Stripe identifiers, status and dates',()=>{
  assert.equal(journal.entries.find(entry=>entry.idx===26)?.tag,'0026_learning_subscriptions');
  const sql=readFileSync(new URL('../drizzle/0026_learning_subscriptions.sql',import.meta.url),'utf8');
  assert.doesNotMatch(sql,/\b(?:ALTER|DROP|UPDATE|DELETE|INSERT)\b/i);
  assert.deepEqual([...sql.matchAll(/CREATE (?:UNIQUE )?(?:TABLE|INDEX) `([a-z_]+)`/g)].map(m=>m[1]),['learning_subscriptions','learning_subscriptions_customer','learning_subscriptions_subscription','learning_subscriptions_access']);
  const db=new LocalD1().sqlite,insert=(patch={})=>{const r={user_id:USER,customer_id:'cus_test0001',subscription_id:'sub_test0001',price_id:'price_test0001',status:'active',livemode:0,current_period_end:10,access_until:10,cancel_at_period_end:0,created_at:1,updated_at:1,...patch};const k=Object.keys(r);db.prepare('INSERT INTO learning_subscriptions('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...Object.values(r));};
  assert.deepEqual(db.prepare('PRAGMA table_info(learning_subscriptions)').all().map(c=>c.name),['user_id','customer_id','subscription_id','price_id','status','livemode','current_period_end','access_until','cancel_at_period_end','created_at','updated_at']);
  insert();
  for(const bad of [{status:'gold'},{customer_id:'acct_1'},{subscription_id:'si_123456'},{price_id:'prod_12345678'},{livemode:2},{cancel_at_period_end:3},{access_until:11}])assert.throws(()=>insert({user_id:'sb-bad-'+Object.keys(bad)[0],customer_id:'cus_other'+Object.keys(bad)[0],subscription_id:'sub_other'+Object.keys(bad)[0],...bad}),/CHECK constraint/,JSON.stringify(bad));
  assert.throws(()=>insert({user_id:OTHER,subscription_id:'sub_test0002'}),/UNIQUE/,'one customer belongs to one account');
  db.close();
});

test('the plan is offered only with payments on and a Stripe price ID; the price ID is not a secret',async t=>{
  const f=fixture(t);assert.equal(learningPlanConfigured(f.env),true);
  for(const patch of [{LEARNING_STRIPE_PRICE_ID:undefined},{LEARNING_STRIPE_PRICE_ID:'prod_123456789'},{LEARNING_PAYMENTS_ENABLED:'0'},{LEARNING_STRIPE_MODE:'live'}])assert.equal(learningPlanConfigured({...f.env,...patch}),false,JSON.stringify(Object.keys(patch)));
  const status=await (await handleLearningBilling(new Request(origin+'/api/learning/billing/status'),f.env)).json();
  assert.deepEqual(status.plan,{id:'monthly-plan',name:'Monthly plan',priceCents:999,currency:'USD',interval:'month',description:'Unlimited assignments and study help, within fair-use limits. Cancel anytime.',available:true});
  assert.equal(status.products.length,2,'one-time packs stay available');assert.equal(status.usage.unlimited,false);assert.equal(status.usage.plan,null);
  const closed=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),{...f.env,LEARNING_STRIPE_PRICE_ID:undefined});assert.equal(closed.status,503);assert.equal((await closed.json()).code,'plan_unavailable');assert.equal(f.stripe.calls.length,0);
  const off=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),{...f.env,LEARNING_PAYMENTS_ENABLED:'0'});assert.equal(off.status,503);assert.equal(f.stripe.calls.length,0);
});

test('plan checkout is a signed-in, server-priced Stripe subscription session with an idempotent request',async t=>{
  const f=fixture(t),requestId=crypto.randomUUID(),response=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId}),f.env);
  assert.equal(response.status,201,await response.clone().text());const body=await response.json();assert.match(body.url,/^https:\/\/checkout\.stripe\.com\//);
  const call=f.stripe.calls[0],form=call.form;assert.equal(call.options.headers['Idempotency-Key'],'degreesteps-plan-'+USER+'-'+requestId);
  assert.equal(form.get('mode'),'subscription');assert.equal(form.get('line_items[0][price]'),'price_test0001');assert.equal(form.get('line_items[0][quantity]'),'1');assert.equal(form.get('client_reference_id'),USER);
  assert.equal(form.get('success_url'),origin+'/learn.html?plan=success&session_id={CHECKOUT_SESSION_ID}');assert.equal(form.get('cancel_url'),origin+'/learn.html?plan=cancelled');
  assert.equal(form.get('subscription_data[metadata][application]'),'degreesteps-learning-plan');assert.equal(form.get('subscription_data[metadata][learning_user_id]'),USER);assert.equal(form.get('customer'),null);
  assert(![...form.keys()].some(key=>/price_data|unit_amount/.test(key)),'the browser cannot set the amount');
  for(const bad of [{productId:'monthly-plan'},{productId:'monthly-plan',requestId,projectId:crypto.randomUUID()},{productId:'monthly-plan',requestId,priceCents:1}]){const r=await handleLearningBilling(post('checkout',bad),f.env);assert.equal(r.status,400,JSON.stringify(bad));}
  const anonymous=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId}),{...f.env,PORTAL_USER:null});assert.equal(anonymous.status,401);
  const forged=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId},{Origin:'https://evil.example'}),f.env);assert.equal(forged.status,403);
  assert.equal((await getLearningUsage(f.env,USER)).unlimited,false,'starting checkout grants nothing');
});

test('signed subscription webhooks re-fetch Stripe, grant unlimited access and are safe to replay',async t=>{
  const f=fixture(t),created=event('customer.subscription.created',{id:'sub_test0001',status:'active',items:{data:[{price:{unit_amount:1}}]}},'evt_test_created');
  const first=await deliver(f.env,created);assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.entitled,true);
  const saved=row(f);assert.equal(saved.user_id,USER);assert.equal(saved.customer_id,'cus_test0001');assert.equal(saved.status,'active');assert.equal(saved.access_until,stamp+29*DAY);assert.equal(saved.livemode,0);
  for(let n=0;n<3;n++)assert.equal((await deliver(f.env,created)).status,200);assert.equal(f.DB.sqlite.prepare('SELECT count(*) AS n FROM learning_subscriptions').get().n,1);assert.deepEqual(row(f),saved);
  const usage=await getLearningUsage(f.env,USER);assert.equal(usage.unlimited,true);assert.equal(usage.label,'Monthly plan');assert.equal(usage.plan.entitled,true);assert.equal(usage.plan.paymentIssue,false);
  assert(f.stripe.calls.every(call=>call.options.method==='GET'),'webhooks never create anything in Stripe');
});

test('bad signatures, stale events and forged subscriptions never grant access',async t=>{
  const f=fixture(t),data=event('customer.subscription.created',{id:'sub_test0001'});
  assert.equal((await deliver(f.env,data,{secret:'whsec_'+'wrong'.repeat(5)})).status,400);
  assert.equal((await deliver(f.env,data,{timestamp:Math.floor(stamp/1000)-301})).status,400);
  assert.equal((await deliver(f.env,{...data,livemode:true})).status,400);
  for(const forged of [subscription({livemode:true}),subscription({},{price:{id:'price_test0001',unit_amount:100,currency:'usd',recurring:{interval:'month',interval_count:1}}}),subscription({},{price:{id:'price_test0001',unit_amount:999,currency:'usd',recurring:{interval:'year',interval_count:1}}}),subscription({},{quantity:5}),subscription({metadata:{application:'degreesteps-learning-plan',learning_user_id:'owner'}}),subscription({status:'mystery'})]){
    f.stripe.subs.set('sub_test0001',forged);const result=await deliver(f.env,data);assert.equal(result.status,400,JSON.stringify(result.body));
  }
  f.stripe.subs.set('sub_test0001',subscription({metadata:{application:'someone-else'}}));assert.equal((await deliver(f.env,data)).body.ignored,true);
  assert.equal(row(f),undefined);assert.equal((await getLearningUsage(f.env,USER)).unlimited,false);
});

test('a failed renewal ends access when the paid period ends, keeps Update card, blocks a second plan; paid invoices restore it',async t=>{
  const f=fixture(t);await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  const start=Math.floor((stamp-DAY)/1000),end=Math.floor((stamp+29*DAY)/1000);
  f.stripe.subs.set('sub_test0001',subscription({status:'past_due'},{current_period_start:start,current_period_end:end}));
  const failed=await deliver(f.env,event('invoice.payment_failed',{id:'in_test0001',parent:{subscription_details:{subscription:'sub_test0001'}}}));assert.equal(failed.status,200,JSON.stringify(failed.body));
  assert.equal(row(f).access_until,start*1000,'access ends where the unpaid period starts, with no grace');
  let usage=await getLearningUsage(f.env,USER);assert.equal(usage.unlimited,false);assert.equal(usage.plan.entitled,false);assert.equal(usage.plan.paymentIssue,true,'Update card stays available');assert.notEqual(usage.label,'Monthly plan');
  {const before=f.stripe.calls.length,blocked=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),f.env);assert.equal(blocked.status,409);assert.equal((await blocked.json()).code,'plan_payment_due');assert.equal(f.stripe.calls.some((c,i)=>i>=before&&/checkout\/sessions/.test(c.url)),false,'no second subscription checkout is created');}
  assert.equal((await getLearningUsage({...f.env,LEARNING_NOW:()=>start*1000-1},USER)).unlimited,false,'a past_due status never grants access on its own');
  f.stripe.subs.set('sub_test0001',subscription({status:'unpaid'},{current_period_start:start,current_period_end:end}));await deliver(f.env,event('customer.subscription.updated',{id:'sub_test0001'}));
  usage=await getLearningUsage(f.env,USER);assert.equal(row(f).access_until,start*1000);assert.equal(usage.unlimited,false);assert.equal(usage.plan.paymentIssue,true);
  f.stripe.subs.set('sub_test0001',subscription());await deliver(f.env,event('invoice.paid',{id:'in_test0001',subscription:'sub_test0001'}));
  usage=await getLearningUsage(f.env,USER);assert.equal(usage.plan.paymentIssue,false);assert.equal(usage.unlimited,true);assert.equal(row(f).access_until,end*1000);
  assert.equal((await deliver(f.env,event('invoice.paid',{id:'in_test0002'}))).body.ignored,true,'invoices without a subscription are ignored');
});

test('cancel at period end keeps access until the end; deletion ends it; an old subscription never replaces a live one',async t=>{
  const f=fixture(t);await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  f.stripe.subs.set('sub_test0001',subscription({cancel_at_period_end:true}));await deliver(f.env,event('customer.subscription.updated',{id:'sub_test0001'}));
  let usage=await getLearningUsage(f.env,USER);assert.equal(usage.unlimited,true);assert.equal(usage.plan.cancelAtPeriodEnd,true);
  f.stripe.subs.set('sub_test0002',subscription({id:'sub_test0002',status:'incomplete_expired'}));const stale=await deliver(f.env,event('customer.subscription.updated',{id:'sub_test0002'}));assert.equal(stale.status,200);
  assert.equal(row(f).subscription_id,'sub_test0001','a dead second checkout cannot overwrite the active plan');
  f.stripe.subs.set('sub_test0001',subscription({status:'canceled'}));await deliver(f.env,event('customer.subscription.deleted',{id:'sub_test0001'}));
  usage=await getLearningUsage(f.env,USER);assert.equal(usage.unlimited,false);assert.equal(row(f).status,'canceled');assert.equal(row(f).access_until,0);
  const again=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),f.env);assert.equal(again.status,201);assert.equal(f.stripe.calls.at(-1).form.get('customer'),'cus_test0001','restarting reuses the same Stripe customer');
});

test('an active subscriber cannot start a second plan and test-mode plans never grant in live mode',async t=>{
  const f=fixture(t);await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  const dup=await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),f.env);assert.equal(dup.status,409);assert.equal((await dup.json()).code,'plan_active');
  assert.equal((await getLearningUsage({...f.env,LEARNING_STRIPE_MODE:'live'},USER)).unlimited,false);
});

test('the You’re in confirmation re-fetches the checkout session for this account only',async t=>{
  const f=fixture(t);const started=await (await handleLearningBilling(post('checkout',{productId:'monthly-plan',requestId:crypto.randomUUID()}),f.env)).json();
  const pending=await (await handleLearningBilling(post('plan/confirm',{sessionId:started.sessionId}),f.env)).json();assert.equal(pending.confirmed,false);
  Object.assign(f.stripe.sessions.get(started.sessionId),{status:'complete',subscription:'sub_test0001'});
  const done=await handleLearningBilling(post('plan/confirm',{sessionId:started.sessionId}),f.env);assert.equal(done.status,200,await done.clone().text());const body=await done.json();assert.equal(body.confirmed,true);assert.equal(body.plan.entitled,true);
  const other=await handleLearningBilling(post('plan/confirm',{sessionId:started.sessionId}),{...f.env,PORTAL_USER:{id:OTHER}});assert.equal(other.status,400,'another account cannot claim this checkout');
  for(const bad of [{sessionId:'pi_123456'},{sessionId:started.sessionId,extra:1},{}])assert.equal((await handleLearningBilling(post('plan/confirm',bad),f.env)).status,400);
  const completed=await deliver(f.env,event('checkout.session.completed',{id:started.sessionId}));assert.equal(completed.status,200);assert.equal(completed.body.entitled,true);
});

test('Manage plan and Update card open the Stripe billing portal for the signed-in customer only',async t=>{
  const f=fixture(t);const none=await handleLearningBilling(post('portal',{}),f.env);assert.equal(none.status,404);assert.equal((await none.json()).code,'plan_not_found');
  await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  const manage=await handleLearningBilling(post('portal',{}),f.env);assert.equal(manage.status,201,await manage.clone().text());assert.equal((await manage.json()).url,'https://billing.stripe.com/p/session/test_synthetic');
  let form=f.stripe.calls.at(-1).form;assert.equal(form.get('customer'),'cus_test0001');assert.equal(form.get('return_url'),origin+'/learn.html?plan=managed');assert.equal(form.get('flow_data[type]'),null);
  const card=await handleLearningBilling(post('portal',{flow:'update_card'}),f.env);assert.equal(card.status,201);form=f.stripe.calls.at(-1).form;assert.equal(form.get('flow_data[type]'),'payment_method_update');
  assert.equal((await handleLearningBilling(post('portal',{flow:'cancel_everything'}),f.env)).status,400);
  assert.equal((await handleLearningBilling(post('portal',{}),{...f.env,PORTAL_USER:{id:OTHER}})).status,404);
  assert.equal((await handleLearningBilling(post('portal',{},{Origin:'https://evil.example'}),f.env)).status,403);
  const original=f.env.LEARNING_STRIPE_FETCH;f.env.LEARNING_STRIPE_FETCH=async(url,options)=>url.endsWith('/billing_portal/sessions')?Response.json({object:'billing_portal.session',customer:'cus_test0001',livemode:false,url:'https://evil.example/portal'}):original(url,options);
  assert.equal((await handleLearningBilling(post('portal',{}),f.env)).status,502,'only billing.stripe.com pages are returned');
});

test('subscribers get unlimited projects without spending pilot or pack units, under fair-use caps',async t=>{
  const f=fixture(t);await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  const before=await getLearningUsage(f.env,USER);
  for(let n=0;n<5;n++){const reservation=await reserveLearningRun(f.env,run({maxCostMicroUsd:100000}));await settleLearningRun(f.env,{reservationId:reservation.id,userId:USER,model:'claude-sonnet-5-5',usage:known,succeeded:true});}
  const after=await getLearningUsage(f.env,USER);assert.equal(after.projectsRemaining,before.projectsRemaining,'pilot writing projects are untouched');assert.equal(after.projectsRemaining,3);
  assert.deepEqual(f.DB.sqlite.prepare("SELECT DISTINCT credit_source FROM learning_billing_runs").all().map(r=>r.credit_source),['subscription']);
  // Personal day cap: $5 for subscribers (free accounts keep $4).
  await reserveLearningRun(f.env,run({maxCostMicroUsd:4500000}));
  await assert.rejects(()=>reserveLearningRun(f.env,run({maxCostMicroUsd:600000})),e=>e.code==='plan_fair_use_day');
});

test('the monthly fair-use cap and a lapsed plan stop new AI steps with a clear message',async t=>{
  const f=fixture(t);await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  f.DB.sqlite.prepare("INSERT INTO learning_billing_runs(id,user_id,project_id,request_id,action,day,month,status,first_charge,credit_source,reserved_micro_usd,actual_micro_usd,created_at,lease_until) VALUES(?,?,?,?,'plan','2026-11-01','2026-11','completed',1,'subscription',0,19500000,1,1)").run(crypto.randomUUID(),USER,crypto.randomUUID(),crypto.randomUUID());
  await assert.rejects(()=>reserveLearningRun(f.env,run({maxCostMicroUsd:600000})),e=>e.code==='plan_fair_use_month'&&/resets on the 1st/.test(e.message));
  const g=fixture(t);await deliver(g.env,event('customer.subscription.created',{id:'sub_test0001'}));
  const project=crypto.randomUUID(),first=await reserveLearningRun(g.env,run({projectId:project,maxCostMicroUsd:100000}));await settleLearningRun(g.env,{reservationId:first.id,userId:USER,model:'claude-sonnet-5-5',usage:known,succeeded:true});
  g.stripe.subs.set('sub_test0001',subscription({status:'canceled'}));await deliver(g.env,event('customer.subscription.deleted',{id:'sub_test0001'}));
  await assert.rejects(()=>reserveLearningRun(g.env,run({projectId:project,maxCostMicroUsd:100000})),e=>e.code==='plan_inactive');
  const free=await reserveLearningRun(g.env,run({maxCostMicroUsd:100000}));assert.equal(g.DB.sqlite.prepare('SELECT credit_source FROM learning_billing_runs WHERE id=?').get(free.id).credit_source,'pilot','after the plan ends the free monthly allowance applies again');
});

test('the sitewide breaker grows $2 per active subscriber up to a $60 ceiling; free usage keeps $10',async t=>{
  const {limits}=learningBillingInternals(),f=fixture(t);const settings=limits(f.env);
  assert.equal(settings.dailyMicroUsdCap,10000000);assert.equal(settings.accountDailyMicroUsdCap,4000000);assert.equal(settings.subscriberDailyMicroUsdCap,5000000);assert.equal(settings.subscriberMonthlyMicroUsdCap,20000000);
  f.DB.sqlite.prepare("INSERT INTO learning_billing_days(day,actual_micro_usd,reserved_micro_usd) VALUES('2026-11-28',9500000,0)").run();
  await assert.rejects(()=>reserveLearningRun(f.env,run({maxCostMicroUsd:600000})),e=>e.code==='spend_limit','free usage stops at $10');
  await deliver(f.env,event('customer.subscription.created',{id:'sub_test0001'}));
  await reserveLearningRun(f.env,run({maxCostMicroUsd:600000}));
  const insert=f.DB.sqlite.prepare("INSERT INTO learning_subscriptions(user_id,customer_id,subscription_id,price_id,status,livemode,current_period_end,access_until,cancel_at_period_end,created_at,updated_at) VALUES(?,?,?,'price_test0001','active',0,?,?,0,1,1)");
  for(let n=0;n<100;n++)insert.run('sb-'+String(n).padStart(8,'0')+'-0000-4000-8000-000000000000','cus_bulk'+n,'sub_bulk'+n,stamp+DAY,stamp+DAY);
  f.DB.sqlite.prepare("UPDATE learning_billing_days SET actual_micro_usd=59500000,reserved_micro_usd=0 WHERE day='2026-11-28'").run();
  await assert.rejects(()=>reserveLearningRun(f.env,run({maxCostMicroUsd:600000})),e=>e.code==='spend_limit','the $60 ceiling holds no matter how many subscribers');
});
