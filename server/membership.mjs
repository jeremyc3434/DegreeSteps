/** $9.99 DegreeSteps membership for CLEP prep and PLA support. Stripe receipts only; no card data. */
import {learningPaymentsConfigured,learningPlanConfigured} from './learning-payments.mjs';
import {findLearningSubscription} from './learning-billing.mjs';
import {recordGrowthEvent} from './growth-metrics.mjs';

const API='https://api.stripe.com/v1',VERSION='2026-11-18.endive',MAX_BODY=262144;
const USER=/^(?:sb-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|preview-[a-z0-9-]{1,40})$/i;
const PLAN_APP='degreesteps-membership',PLAN_CENTS=999;
const PLAN_STATUSES=['incomplete','incomplete_expired','trialing','active','past_due','unpaid','canceled','paused'];
const PRODUCT=Object.freeze({id:'degreesteps-membership',name:'DegreeSteps membership',priceCents:999,currency:'USD',interval:'month',description:'Unlimited CLEP prep and guided PLA portfolio support. Cancel anytime.'});

class Problem extends Error{constructor(status,message,code){super(message);this.status=status;this.code=code;}}
const fail=(status,message,code)=>{throw new Problem(status,message,code);};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Vary':'Cookie, Authorization'}});
const now=env=>typeof env.LEARNING_NOW==='function'?env.LEARNING_NOW():Date.now();
const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
const first=async(db,sql,...values)=>await stmt(db,sql,...values).first();
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const liveMode=env=>env.LEARNING_STRIPE_MODE==='live'?1:0;

function priceId(env){
  const membership=env.MEMBERSHIP_STRIPE_PRICE_ID,learning=env.LEARNING_STRIPE_PRICE_ID;
  const value=typeof membership==='string'&&membership?membership:learning;
  return typeof value==='string'&&/^price_[A-Za-z0-9]{8,200}$/.test(value)?value:null;
}
export function membershipCheckoutConfigured(env={}){return Boolean(learningPaymentsConfigured(env)&&priceId(env));}
export function membershipTestMode(env={}){return env.MEMBERSHIP_TEST_MODE==='1'&&!membershipCheckoutConfigured(env);}

function configuration(env){
  const key=env.LEARNING_STRIPE_SECRET_KEY,secret=env.LEARNING_STRIPE_WEBHOOK_SECRET,mode=env.LEARNING_STRIPE_MODE;
  if(env.LEARNING_PAYMENTS_ENABLED!=='1'||typeof key!=='string'||! /^(?:rk|sk)_(?:test|live)_[A-Za-z0-9_]{12,300}$/.test(key)||typeof secret!=='string'||!/^whsec_[A-Za-z0-9_]{12,300}$/.test(secret)||!['test','live'].includes(mode)||!key.startsWith('rk_'+mode+'_')&&!key.startsWith('sk_'+mode+'_'))return null;
  return{key,secret,live:mode==='live'};
}

async function bodyText(request){
  const declared=Number(request.headers.get('Content-Length'));if(declared>MAX_BODY){await request.body?.cancel();fail(413,'The request is too large.','request_too_large');}
  const reader=request.body?.getReader();if(!reader)return'';
  const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>MAX_BODY){await reader.cancel();fail(413,'The request is too large.','request_too_large');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return text;}
  catch(error){if(error instanceof Problem)throw error;fail(400,'The request could not be read.','invalid_request');}
}
function protectWrite(request){
  if(request.method!=='POST')fail(405,'Use POST.','method_not_allowed');
  if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-Membership-Request')!=='1'||!['same-origin','none',null].includes(request.headers.get('Sec-Fetch-Site')))fail(403,'Use the DegreeSteps membership form.','cross_origin');
  if((request.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'Send application/json.','invalid_request');
}
function actor(env){const id=env.PORTAL_USER?.id;if(typeof id!=='string'||!USER.test(id))fail(401,'Sign in to use membership.','sign_in_required');return id.toLowerCase();}
function paymentOrigin(request,env){
  let url;try{url=new URL(env.LEARNING_PAYMENT_ORIGIN||new URL(request.url).origin);}catch{fail(503,'Checkout needs a verified website address.','payment_configuration');}
  if(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))return url.origin;
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')fail(503,'Checkout needs a verified website address.','payment_configuration');
  if(!env.LEARNING_PAYMENT_ORIGIN&&!['degreesteps.com','degreesteps.degreesteps-d215df9a.workers.dev','degreesteps-staging.degreesteps-d215df9a.workers.dev'].includes(url.hostname))fail(503,'Checkout is not configured for this website.','payment_configuration');
  return url.origin;
}
async function stripe(env,config,path,form,idempotencyKey){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await(env.LEARNING_STRIPE_FETCH||fetch)(API+path,{method:form?'POST':'GET',headers:{Authorization:'Bearer '+config.key,'Stripe-Version':VERSION,...(form?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},...(form?{body:form.toString()}:{}),signal:controller.signal,redirect:'manual'});
    if(!response.ok){await response.body?.cancel();fail(503,'The payment provider is temporarily unavailable.','payment_provider_unavailable');}
    const text=await bodyText(response);let data;try{data=JSON.parse(text);}catch{fail(502,'The payment provider returned an invalid receipt.','invalid_receipt');}
    if(!object(data))fail(502,'The payment provider returned an invalid receipt.','invalid_receipt');
    return data;
  }catch(error){if(error instanceof Problem)throw error;fail(503,'The payment provider took longer than expected.','payment_provider_unavailable');}
  finally{clearTimeout(timer);}
}
function checkoutURL(value){let url;try{url=new URL(value);}catch{fail(502,'The payment provider did not return a checkout page.','invalid_receipt');}if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password||url.port)fail(502,'The payment provider returned an invalid checkout page.','invalid_receipt');return url.href;}
function stripeRef(value,prefix){const id=typeof value==='string'?value:object(value)?value.id:null;if(typeof id!=='string'||!id.startsWith(prefix)||!/^[A-Za-z0-9_]{6,255}$/.test(id))fail(400,'The membership receipt is invalid.','invalid_receipt');return id;}
const seconds=value=>Number.isSafeInteger(value)&&value>=0&&value<1e11?value*1000:null;

function planView(env,row,stamp=now(env)){
  if(!row)return null;
  const sameMode=row.livemode===liveMode(env),entitled=sameMode&&['active','trialing'].includes(row.status)&&row.access_until>stamp;
  return{id:PRODUCT.id,status:row.status,entitled,livemode:row.livemode===1,customerId:row.customer_id,accessUntil:row.access_until,currentPeriodEnd:row.current_period_end,cancelAtPeriodEnd:row.cancel_at_period_end===1,paymentIssue:sameMode&&['past_due','unpaid'].includes(row.status)};
}
async function subscriptionRow(db,userId){try{return await first(db,'SELECT * FROM membership_subscriptions WHERE user_id=?',userId);}catch(error){if(/no such table/i.test(String(error?.message)))return null;throw error;}}

export async function membershipAccess(env,userId){
  if(membershipTestMode(env)&&userId)return{entitled:true,source:'test-mode',plan:null,learningPlan:false};
  if(!userId||!env.DB)return{entitled:false,source:null,plan:null,learningPlan:false};
  const plan=planView(env,await subscriptionRow(env.DB,String(userId).toLowerCase()));
  let learning=null;
  try{learning=await findLearningSubscription(env,userId);}catch{learning=null;}
  const entitled=plan?.entitled===true||learning?.entitled===true;
  return{entitled,source:plan?.entitled?'membership':learning?.entitled?'learning-plan':null,plan,learningPlan:learning?.entitled===true};
}

async function saveSubscription(env,input){
  const db=env.DB;if(!db?.prepare)fail(503,'Membership records are temporarily unavailable.','membership_unavailable');
  const userId=String(input.userId||'').toLowerCase();if(!USER.test(userId))fail(400,'The membership receipt is invalid.','invalid_receipt');
  const stamp=now(env),live=input.livemode?1:0;
  await stmt(db,`INSERT INTO membership_subscriptions(user_id,customer_id,subscription_id,price_id,status,livemode,current_period_end,access_until,cancel_at_period_end,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET customer_id=excluded.customer_id,subscription_id=excluded.subscription_id,price_id=excluded.price_id,status=excluded.status,livemode=excluded.livemode,current_period_end=excluded.current_period_end,access_until=excluded.access_until,cancel_at_period_end=excluded.cancel_at_period_end,updated_at=excluded.updated_at`,
    userId,input.customerId,input.subscriptionId,input.priceId,input.status,live,input.currentPeriodEnd,input.accessUntil,input.cancelAtPeriodEnd?1:0,stamp,stamp).run();
  return planView(env,await first(db,'SELECT * FROM membership_subscriptions WHERE user_id=?',userId),stamp);
}

function unsignedStatus(env={}){
  let checkoutAvailable=false,testMode=false,paymentsConfigured=false,planConfigured=false,priceConfigured=false;
  try{checkoutAvailable=membershipCheckoutConfigured(env);}catch{checkoutAvailable=false;}
  try{testMode=membershipTestMode(env);}catch{testMode=false;}
  try{paymentsConfigured=learningPaymentsConfigured(env);}catch{paymentsConfigured=false;}
  try{planConfigured=learningPlanConfigured(env);}catch{planConfigured=false;}
  try{priceConfigured=Boolean(priceId(env));}catch{priceConfigured=false;}
  return{
    product:PRODUCT,
    checkoutAvailable,
    testMode,
    paymentsConfigured,
    paymentsEnabled:paymentsConfigured,
    learningPlanConfigured:planConfigured,
    priceConfigured,
    signedIn:false,
    authenticated:false,
    entitled:false,
    active:false,
    source:null,
    plan:null
  };
}

async function status(request,env={}){
  try{
    const userId=env.PORTAL_USER?.id&&USER.test(env.PORTAL_USER.id)?env.PORTAL_USER.id.toLowerCase():null;
    const access=userId?await membershipAccess(env,userId):{entitled:false,source:null,plan:null,learningPlan:false};
    const paymentsConfigured=learningPaymentsConfigured(env);
    return json({
      product:PRODUCT,
      checkoutAvailable:membershipCheckoutConfigured(env),
      testMode:membershipTestMode(env),
      paymentsConfigured,
      paymentsEnabled:paymentsConfigured,
      learningPlanConfigured:learningPlanConfigured(env),
      priceConfigured:Boolean(priceId(env)),
      signedIn:Boolean(userId),
      authenticated:Boolean(userId),
      entitled:access.entitled===true,
      active:access.entitled===true,
      source:access.source,
      plan:access.plan?{status:access.plan.status,entitled:access.plan.entitled,accessUntil:access.plan.accessUntil,cancelAtPeriodEnd:access.plan.cancelAtPeriodEnd,paymentIssue:access.plan.paymentIssue}:null
    });
  }catch{
    return json(unsignedStatus(env));
  }
}

async function checkout(request,env){
  protectWrite(request);
  const owner=actor(env);
  let input;try{input=JSON.parse(await bodyText(request)||'{}');}catch(error){if(error instanceof Problem)throw error;fail(400,'Send a valid membership request.','invalid_request');}
  if(!object(input)||Object.keys(input).some(key=>!['productId','requestId'].includes(key))||input.productId!==PRODUCT.id||typeof input.requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(input.requestId))fail(400,'Send the membership product and a request ID.','invalid_request');
  if(membershipTestMode(env))return json({url:paymentOrigin(request,env)+'/membership/?membership=test',sessionId:null,testMode:true},201);
  const config=configuration(env);if(!config)fail(503,'Membership checkout is not connected yet. No payment was taken.','payments_unavailable');
  const price=priceId(env);if(!price)fail(503,'The $9.99 membership price is not configured. No payment was taken.','plan_unavailable');
  const current=await membershipAccess(env,owner);if(current.entitled)fail(409,'You already have membership access.','plan_active');
  const origin=paymentOrigin(request,env);
  const form=new URLSearchParams({mode:'subscription','line_items[0][price]':price,'line_items[0][quantity]':'1',client_reference_id:owner,success_url:origin+'/membership/?membership=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/membership/?membership=cancelled'});
  for(const[key,value]of Object.entries({application:PLAN_APP,membership_user_id:owner})){form.set('metadata['+key+']',value);form.set('subscription_data[metadata]['+key+']',value);}
  const session=await stripe(env,config,'/checkout/sessions',form,'degreesteps-membership-'+owner+'-'+input.requestId.toLowerCase());
  if(session.object!=='checkout.session'||session.mode!=='subscription'||session.livemode!==config.live||session.metadata?.application!==PLAN_APP||session.client_reference_id!==owner)fail(400,'The membership receipt does not match this account.','receipt_mismatch');
  if(session.status!=='open')fail(409,'This checkout is closed. Start membership again.','purchase_closed');
  try{await recordGrowthEvent(env,{event:'membership_checkout_started',context:'membership'});}catch{}
  return json({url:checkoutURL(session.url),sessionId:session.id},201);
}

async function syncPlan(env,config,subscriptionId,expectedOwner){
  const id=stripeRef(subscriptionId,'sub_'),sub=await stripe(env,config,'/subscriptions/'+encodeURIComponent(id));
  if(!object(sub)||sub.object!=='subscription'||sub.id!==id)fail(400,'The membership receipt is invalid.','invalid_receipt');
  if(sub.metadata?.application!==PLAN_APP)return{ignored:true};
  const owner=sub.metadata?.membership_user_id;if(!USER.test(owner||'')||expectedOwner&&owner!==expectedOwner)fail(400,'The membership receipt does not match this account.','receipt_mismatch');
  const items=Array.isArray(sub.items?.data)?sub.items.data:[],item=items[0],price=item?.price;
  if(sub.livemode!==config.live||items.length!==1||!object(price)||price.unit_amount!==PLAN_CENTS||String(price.currency).toLowerCase()!=='usd'||price.recurring?.interval!=='month'||price.recurring?.interval_count!==1||(item.quantity??1)!==1||!PLAN_STATUSES.includes(sub.status))fail(400,'The membership receipt does not match the $9.99 plan.','receipt_mismatch');
  const end=seconds(sub.current_period_end??item.current_period_end),start=seconds(sub.current_period_start??item.current_period_start);if(end===null||start===null||start>end)fail(400,'The membership receipt is invalid.','invalid_receipt');
  const accessUntil=['active','trialing'].includes(sub.status)?end:['past_due','unpaid'].includes(sub.status)?Math.min(end,start):0;
  const plan=await saveSubscription(env,{userId:owner,customerId:stripeRef(sub.customer,'cus_'),subscriptionId:id,priceId:stripeRef(price.id,'price_'),status:sub.status,livemode:config.live,currentPeriodEnd:end,accessUntil,cancelAtPeriodEnd:sub.cancel_at_period_end===true||Number.isSafeInteger(sub.cancel_at)});
  if(plan?.entitled)try{await recordGrowthEvent(env,{event:'membership_paid',context:'membership'});}catch{}
  return{plan};
}

async function confirm(request,env){
  protectWrite(request);const owner=actor(env);
  let input;try{input=JSON.parse(await bodyText(request)||'{}');}catch(error){if(error instanceof Problem)throw error;fail(400,'Send a valid membership receipt.','invalid_request');}
  if(!object(input)||Object.keys(input).some(key=>key!=='sessionId')||typeof input.sessionId!=='string'||!/^cs_(?:test_|live_)?[A-Za-z0-9_]{4,240}$/.test(input.sessionId))fail(400,'Send a valid membership receipt.','invalid_request');
  const config=configuration(env);if(!config)fail(503,'Membership checkout is not connected yet.','payments_unavailable');
  const session=await stripe(env,config,'/checkout/sessions/'+encodeURIComponent(input.sessionId));
  if(session.metadata?.application!==PLAN_APP||session.metadata?.membership_user_id!==owner||session.client_reference_id!==owner)fail(400,'The membership receipt does not match this account.','receipt_mismatch');
  if(session.status!=='complete'||!session.subscription)return json({confirmed:false,plan:(await membershipAccess(env,owner)).plan});
  const result=await syncPlan(env,config,session.subscription,owner);
  return json({confirmed:result.plan?.entitled===true,plan:result.plan||null});
}

async function signature(raw,header,secret,stamp){
  if(typeof header!=='string'||header.length>2048)fail(400,'Payment signature is missing.','invalid_signature');
  const parts=header.split(',').map(part=>part.trim().split('=')),times=parts.filter(p=>p[0]==='t'),signatures=parts.filter(p=>p[0]==='v1').map(p=>p[1]);
  if(times.length!==1||!/^\d{1,12}$/.test(times[0][1]||'')||signatures.length<1||signatures.length>5||signatures.some(s=>!/^[a-f0-9]{64}$/.test(s)))fail(400,'Payment signature is invalid.','invalid_signature');
  const time=Number(times[0][1]);if(Math.abs(Math.floor(stamp/1000)-time)>300)fail(400,'Payment signature has expired.','invalid_signature');
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const result=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(time+'.'+raw)));
  const hex=[...result].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(!signatures.some(value=>{let diff=0;for(let i=0;i<64;i++)diff|=value.charCodeAt(i)^hex.charCodeAt(i);return diff===0;}))fail(400,'Payment signature is invalid.','invalid_signature');
}

async function webhook(request,env){
  if(request.method!=='POST')fail(405,'Use POST for payment events.','method_not_allowed');
  const config=configuration(env);if(!config)fail(503,'Membership payments are not connected.','payments_unavailable');
  const raw=await bodyText(request);await signature(raw,request.headers.get('Stripe-Signature'),config.secret,now(env));
  let event;try{event=JSON.parse(raw);}catch{fail(400,'Payment event is invalid.','invalid_event');}
  if(!object(event)||!object(event.data?.object)||event.livemode!==config.live)fail(400,'Payment event mode is invalid.','invalid_event');
  const type=event.type,objectData=event.data.object;
  if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed'].includes(type)){
    const result=await syncPlan(env,config,objectData.id);return json({received:true,...(result.ignored?{ignored:true}:{entitled:result.plan?.entitled===true})});
  }
  if(['invoice.paid','invoice.payment_failed'].includes(type)){
    const subscription=objectData.subscription??objectData.parent?.subscription_details?.subscription;if(!subscription)return json({received:true,ignored:true});
    const result=await syncPlan(env,config,subscription);return json({received:true,...(result.ignored?{ignored:true}:{entitled:result.plan?.entitled===true})});
  }
  if(type==='checkout.session.completed'){
    const session=await stripe(env,config,'/checkout/sessions/'+encodeURIComponent(objectData.id));
    if(session.metadata?.application!==PLAN_APP)return json({received:true,ignored:true});
    if(session.status!=='complete'||!session.subscription)return json({received:true,entitled:false});
    const result=await syncPlan(env,config,session.subscription,session.metadata.membership_user_id);
    return json({received:true,entitled:result.plan?.entitled===true});
  }
  return json({received:true,ignored:true});
}

function safePayload(value){
  const text=JSON.stringify(value??{});
  if(text.length<2||text.length>20000)fail(400,'The saved work is too large.','invalid_request');
  return text;
}
async function readProgress(env,userId,exam){
  try{return await first(env.DB,'SELECT payload,updated_at FROM membership_progress WHERE user_id=? AND exam_code=?',userId,exam);}catch(error){if(/no such table/i.test(String(error?.message)))return null;throw error;}
}
async function progress(request,env){
  const owner=actor(env);
  if(request.method==='GET'){
    const exam=new URL(request.url).searchParams.get('exam')||'CLEP-0041';
    const row=await readProgress(env,owner,exam);
    return json({exam,progress:row?JSON.parse(row.payload):null,updatedAt:row?.updated_at||null});
  }
  protectWrite(request);
  let input;try{input=JSON.parse(await bodyText(request)||'{}');}catch{fail(400,'Send valid progress.','invalid_request');}
  if(!object(input)||typeof input.exam!=='string'||!/^CLEP-\d{4}$/.test(input.exam)||!object(input.progress))fail(400,'Send exam progress.','invalid_request');
  const payload=safePayload(input.progress),stamp=now(env);
  await stmt(env.DB,`INSERT INTO membership_progress(user_id,exam_code,payload,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id,exam_code) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`,owner,input.exam,payload,stamp).run();
  return json({saved:true,updatedAt:stamp});
}
async function pla(request,env){
  const owner=actor(env);
  if(request.method==='GET'){
    let row=null;try{row=await first(env.DB,'SELECT payload,updated_at FROM membership_pla WHERE user_id=?',owner);}catch(error){if(!/no such table/i.test(String(error?.message)))throw error;}
    return json({portfolio:row?JSON.parse(row.payload):null,updatedAt:row?.updated_at||null});
  }
  protectWrite(request);
  let input;try{input=JSON.parse(await bodyText(request)||'{}');}catch{fail(400,'Send a valid portfolio.','invalid_request');}
  if(!object(input)||!object(input.portfolio))fail(400,'Send a portfolio.','invalid_request');
  const payload=safePayload(input.portfolio),stamp=now(env);
  await stmt(env.DB,`INSERT INTO membership_pla(user_id,school_slug,payload,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET school_slug=excluded.school_slug,payload=excluded.payload,updated_at=excluded.updated_at`,owner,'university-of-maine-at-presque-isle',payload,stamp).run();
  return json({saved:true,updatedAt:stamp});
}
async function plaExport(request,env){
  protectWrite(request);const owner=actor(env);
  const access=await membershipAccess(env,owner);if(!access.entitled)fail(402,'Membership is required to export a PLA packet.','membership_required');
  try{await recordGrowthEvent(env,{event:'pla_packet_exported',context:'membership'});}catch{}
  return json({ok:true});
}

export async function handleMembership(request,env={}){
  const path=new URL(request.url).pathname;
  if(!path.startsWith('/api/membership'))return null;
  try{
    if(path==='/api/membership/status'&&request.method==='GET')return await status(request,env);
    if(path==='/api/membership/checkout')return await checkout(request,env);
    if(path==='/api/membership/confirm')return await confirm(request,env);
    if(path==='/api/membership/webhook')return await webhook(request,env);
    if(path==='/api/membership/progress')return await progress(request,env);
    if(path==='/api/membership/pla')return await pla(request,env);
    if(path==='/api/membership/pla/export')return await plaExport(request,env);
    return json({error:'Not found.'},404);
  }catch(error){
    if(path==='/api/membership/status'&&request.method==='GET')return json(unsignedStatus(env));
    const known=error instanceof Problem;
    return json({error:known?error.message:'Membership is temporarily unavailable.',code:known?error.code:'membership_unavailable'},known?error.status:503);
  }
}

export function membershipCheckoutPayload(env,owner,requestId){
  const price=priceId(env);
  return{mode:'subscription',price,quantity:1,client_reference_id:owner,productId:PRODUCT.id,priceCents:PLAN_CENTS,application:PLAN_APP,requestId};
}
export {PRODUCT as MEMBERSHIP_PRODUCT};
