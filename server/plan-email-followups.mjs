/** Day-3 and day-7 follow-ups for newly captured degree-plan email leads.
 * Historical plan_email_requests rows are never scanned or enqueued. Each email + plan + step
 * can be stored once. Staging and a missing Resend key skip sending without touching student inboxes. */
import {sendEmail,emailSettings} from './email.mjs';
import {faviconLinks} from './site-icons.mjs';

const PlanEmailFollowups=(()=>{
  'use strict';
  const DAY=86400000,BATCH=10,CLAIM_MS=10*60*1000;
  const STEPS=Object.freeze({day3:3*DAY,day7:7*DAY});
  const PLAN=/^[a-z0-9][a-z0-9-]{0,127}$/,SCHOOL=/^[a-z0-9][a-z0-9-]{0,79}$/;
  const TOKEN=/^[A-Za-z0-9_-]{8,400}\.[a-f0-9]{64}$/;
  const baseHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
  const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
  const changes=result=>Number(result?.meta?.changes)||0;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hex=buffer=>Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
  const normalizeEmail=value=>String(value||'').trim().toLowerCase();
  const slugify=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
  function secret(env){
    for(const key of ['PLAN_EMAIL_FOLLOWUP_SECRET','LEADS_HASH_SALT']){
      const value=typeof env?.[key]==='string'?env[key].trim():'';
      if(value.length>=16&&value.length<=1024)return value;
    }
    return 'degreesteps-plan-email-followup-v1';
  }
  async function hmac(env,text){
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret(env)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text)));
  }
  function b64url(text){
    const bytes=new TextEncoder().encode(text);let raw='';
    for(const byte of bytes)raw+=String.fromCharCode(byte);
    return btoa(raw).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function fromB64url(text){
    const padded=text.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((text.length+3)%4);
    const raw=atob(padded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }
  function safeEqual(a,b){
    if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
    let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
    return diff===0;
  }
  async function signUnsubscribe(env,email){
    const address=normalizeEmail(email);
    return b64url(address)+'.'+await hmac(env,'plan-email-followup-unsub-v1|'+address);
  }
  async function readUnsubscribe(env,token){
    if(typeof token!=='string'||!TOKEN.test(token))return '';
    const split=token.lastIndexOf('.'),payload=token.slice(0,split),mac=token.slice(split+1);
    let email='';
    try{email=normalizeEmail(fromB64url(payload));}catch{return '';}
    if(email.length<3||email.length>254||!email.includes('@'))return '';
    return safeEqual(mac,await hmac(env,'plan-email-followup-unsub-v1|'+email))?email:'';
  }
  function originOf(env,fallback=''){
    for(const value of [fallback,env?.EMAIL_SITE_ORIGIN,'https://degreesteps.com']){
      try{const url=new URL(String(value||''));if((url.protocol==='https:'||url.hostname==='127.0.0.1'||url.hostname==='localhost')&&!url.username&&!url.password)return url.origin;}catch{/* try the next origin */}
    }
    return 'https://degreesteps.com';
  }
  function staging(env){return env?.WELCOME_EMAILS_STAGING===true||env?.PLAN_EMAIL_FOLLOWUPS_STAGING===true||env?.PLAN_EMAIL_FOLLOWUPS_STAGING==='1';}
  function sendAllowed(env){
    if(staging(env)&&env?.PLAN_EMAIL_FOLLOWUPS_ALLOW_SEND!=='1')return{ok:false,reason:'staging'};
    const settings=emailSettings(env);
    if(!settings.keyConfigured||!settings.from)return{ok:false,reason:'not_configured'};
    return{ok:true,settings};
  }
  function wrapHTML(title,inner){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title></head><body style="margin:0;background:#f6f7fb"><div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d2433;background:#ffffff">'+inner+'</div></body></html>';}
  function cutoffText(value){
    const text=typeof value==='string'?value.replace(/\s+/g,' ').trim():'';
    return text&&text.length<=280?text:'';
  }
  function planPath(slug){return PLAN.test(slug)?'/degree-plans/'+slug+'/':'';}
  function message({step,title,planUrl,matcherUrl,cutoff,unsubscribeUrl,postal,firstCourse}){
    const name=String(title||'your degree plan').slice(0,150);
    const course=typeof firstCourse==='string'&&firstCourse.trim()?firstCourse.trim().slice(0,120):'';
    const reminder=cutoffText(cutoff);
    if(step==='day3'){
      const subject='Start the first course on your DegreeSteps plan';
      const action=course?'Open your plan and start '+course+'.':'Open your plan and start the first unfinished course.';
      const lines=['You emailed yourself '+name+' a few days ago.',action];
      if(reminder)lines.push(reminder);
      const text=[...lines,'',planUrl,'','Unsubscribe from these follow-ups: '+unsubscribeUrl,postal?'DegreeSteps · '+postal:'DegreeSteps'].join('\n');
      const html=wrapHTML(subject,'<p style="margin:0 0 4px;font-size:14px;color:#5a6275">DegreeSteps</p><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Start your first course</h1>'+
        '<p style="margin:0 0 12px">You emailed yourself '+esc(name)+' a few days ago.</p>'+
        '<p style="margin:0 0 20px">'+esc(action)+'</p>'+
        '<p style="margin:0 0 20px"><a href="'+esc(planUrl)+'" style="display:inline-block;background:#C84A00;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">Open my plan</a></p>'+
        (reminder?'<p style="margin:0 0 20px">'+esc(reminder)+'</p>':'')+
        '<p style="margin:0;font-size:13px;color:#5a6275"><a href="'+esc(unsubscribeUrl)+'" style="color:#5a6275">Unsubscribe</a> from these follow-ups.<br>'+esc(postal?'DegreeSteps · '+postal:'DegreeSteps')+'</p>');
      return{subject,text,html};
    }
    const subject='Check progress on your DegreeSteps plan';
    const text=['You emailed yourself '+name+' a week ago.','Open the progress tracker on your plan and check off any course you finished.','If you already have Sophia, Study.com, or CLEP credit, match it in the Credit Matcher.','If you are stuck, reply to this email.','',planUrl,matcherUrl,'','Unsubscribe from these follow-ups: '+unsubscribeUrl,postal?'DegreeSteps · '+postal:'DegreeSteps'].join('\n');
    const html=wrapHTML(subject,'<p style="margin:0 0 4px;font-size:14px;color:#5a6275">DegreeSteps</p><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Check your plan progress</h1>'+
      '<p style="margin:0 0 12px">You emailed yourself '+esc(name)+' a week ago.</p>'+
      '<p style="margin:0 0 12px">Open the progress tracker on your plan and check off any course you finished.</p>'+
      '<p style="margin:0 0 20px">If you already have Sophia, Study.com, or CLEP credit, match it in the Credit Matcher.</p>'+
      '<p style="margin:0 0 12px"><a href="'+esc(planUrl)+'" style="display:inline-block;background:#C84A00;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">Open my progress tracker</a></p>'+
      '<p style="margin:0 0 20px"><a href="'+esc(matcherUrl)+'" style="color:#C84A00">Match existing credit</a></p>'+
      '<p style="margin:0 0 20px">If you are stuck, reply to this email.</p>'+
      '<p style="margin:0;font-size:13px;color:#5a6275"><a href="'+esc(unsubscribeUrl)+'" style="color:#5a6275">Unsubscribe</a> from these follow-ups.<br>'+esc(postal?'DegreeSteps · '+postal:'DegreeSteps')+'</p>');
    return{subject,text,html};
  }
  async function followupContext(env,planId,sourcePath){
    const store=typeof env.PLAN_EMAIL_DATA==='function'?await env.PLAN_EMAIL_DATA():env.PLAN_EMAIL_DATA;
    if(typeof store?.followUpFor==='function'){
      try{const value=await store.followUpFor(planId,sourcePath);if(value&&PLAN.test(value.planSlug||''))return value;}catch{/* published data is optional */}
    }
    const match=typeof sourcePath==='string'?sourcePath.match(/^\/degree-plans\/([a-z0-9][a-z0-9-]{0,127})\/$/):null;
    if(!match)return null;
    return{planSlug:match[1],schoolSlug:'unknown',page:sourcePath,cutoff:'',firstCourse:'',title:''};
  }
  async function enqueue(env,lead,now=Date.now()){
    if(!env?.DB||!lead?.id||!lead?.email)return{enqueued:0};
    const sourcePath=String(lead.sourcePath||'');
    if(sourcePath.startsWith('/blog/')||sourcePath.startsWith('/guides/'))return{enqueued:0};
    const context=await followupContext(env,lead.planId||'',sourcePath);
    if(!context)return{enqueued:0};
    const email=normalizeEmail(lead.email),planSlug=context.planSlug,schoolSlug=SCHOOL.test(context.schoolSlug||'')?context.schoolSlug:'unknown';
    if(!email||!PLAN.test(planSlug))return{enqueued:0};
    const blocked=await stmt(env.DB,"SELECT 1 AS n FROM plan_email_followups WHERE email=? AND status='unsubscribed' LIMIT 1",email).first();
    if(blocked)return{enqueued:0};
    const unsub=await stmt(env.DB,'SELECT 1 AS n FROM plan_email_requests WHERE email=? COLLATE NOCASE AND unsubscribed_at IS NOT NULL LIMIT 1',email).first();
    if(unsub)return{enqueued:0};
    let enqueued=0;
    for(const [step,delay] of Object.entries(STEPS)){
      const result=await stmt(env.DB,'INSERT OR IGNORE INTO plan_email_followups(id,request_id,email,plan_slug,school_slug,step,scheduled_at,status,resend_message_id,sent_at,error_message,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),lead.id,email,planSlug,schoolSlug,step,now+delay,'pending','',null,'',now,now).run();
      enqueued+=changes(result);
    }
    return{enqueued};
  }
  async function cancelEmail(env,email,now=Date.now()){
    if(!env?.DB)return 0;
    const address=normalizeEmail(email);if(!address)return 0;
    return changes(await stmt(env.DB,"UPDATE plan_email_followups SET status='unsubscribed',updated_at=?,error_message='' WHERE email=? AND status IN ('pending','failed')",now,address).run());
  }
  async function summary(env){
    const counts={pending:0,sent:0,skipped:0,failed:0,unsubscribed:0};
    if(!env?.DB)return counts;
    const rows=(await stmt(env.DB,'SELECT status,COUNT(*) AS n FROM plan_email_followups GROUP BY status').all()).results||[];
    for(const row of rows)if(Object.hasOwn(counts,row.status))counts[row.status]=Number(row.n)||0;
    return counts;
  }
  async function owner(env){
    const user=env.PORTAL_USER;
    if(!user||typeof user.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/.test(user.id))return false;
    const configured=typeof env.COMMUNITY_ADMIN_EMAIL==='string'?env.COMMUNITY_ADMIN_EMAIL.trim().toLowerCase():'';
    if(configured&&typeof user.email==='string'&&user.email.trim().toLowerCase()===configured)return true;
    const record=await stmt(env.DB,'SELECT role FROM community_users WHERE id=?',user.id).first();
    return record?.role==='owner';
  }
  function page(title,body,status=200){
    return new Response('<!doctype html><html lang="en"><head>'+faviconLinks+'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>'+esc(title)+' — DegreeSteps</title><style>html,body{margin:0;max-width:100%;overflow-x:hidden}body{font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d2433;background:#ffffff}main{box-sizing:border-box;max-width:560px;margin:0 auto;padding:56px 16px}a{color:#9A3412}button{font:inherit;padding:12px 20px;border-radius:10px;border:0;background:#9A3412;color:#fff;cursor:pointer;min-height:44px}p{line-height:1.55}h1{font-size:1.75rem;line-height:1.3}</style></head><body><main><p><a href="/">DegreeSteps</a></p><h1>'+esc(title)+'</h1>'+body+'</main></body></html>',{status,headers:{...baseHeaders,'Content-Type':'text/html; charset=utf-8'}});
  }
  const INCOMPLETE='<p>This link is not complete or has expired. Use the unsubscribe link from your most recent DegreeSteps follow-up email.</p>';
  async function unsubscribe(request,env,now){
    const url=new URL(request.url),token=url.searchParams.get('token')||'';
    if([...url.searchParams.keys()].some(key=>key!=='token'))return page('Check this unsubscribe link',INCOMPLETE,400);
    const email=await readUnsubscribe(env,token);
    if(request.method==='GET'||request.method==='HEAD'){
      if(!email)return page('Check this unsubscribe link',INCOMPLETE,404);
      const pending=await stmt(env.DB,"SELECT 1 AS n FROM plan_email_followups WHERE email=? AND status IN ('pending','failed') LIMIT 1",email).first();
      if(!pending)return page('You’re unsubscribed','<p>You will not receive further DegreeSteps plan follow-ups at this address. Your saved plan links still work.</p>');
      return page('Unsubscribe from plan follow-ups','<p>Stop the day-3 and day-7 follow-ups for the degree plan you asked DegreeSteps to email. Your plan links will still work.</p><form method="post" action="/api/plan-email/follow-up/unsubscribe?token='+esc(token)+'"><button type="submit">Unsubscribe</button></form>');
    }
    if(request.method!=='POST')return page('Check this unsubscribe link',INCOMPLETE,405);
    const form=await request.text().catch(()=>'');const oneClick=/(?:^|&)List-Unsubscribe=One-Click(?:&|$)/.test(form.slice(0,200));
    if(!email)return oneClick?new Response('Not found',{status:404,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8'}}):page('Check this unsubscribe link',INCOMPLETE,404);
    await cancelEmail(env,email,now);
    await stmt(env.DB,'UPDATE plan_email_requests SET updates_opt_in=0,unsubscribed_at=COALESCE(unsubscribed_at,?) WHERE email=? COLLATE NOCASE',now,email).run();
    return oneClick?new Response('Unsubscribed',{status:200,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8'}}):page('You’re unsubscribed','<p>You will not receive further DegreeSteps plan follow-ups at this address. Your saved plan links still work.</p>');
  }
  async function run(env,now=Date.now()){
    const result={processed:0,sent:0,skipped:0,failed:0,deferred:0};
    if(!env?.DB){console.warn('Plan email follow-ups skipped: database is not configured.');return result;}
    const gate=sendAllowed(env);
    if(!gate.ok){
      console.warn(gate.reason==='staging'?'Plan email follow-ups skipped: staging does not send student email unless PLAN_EMAIL_FOLLOWUPS_ALLOW_SEND=1.':'Plan email follow-ups skipped: RESEND_API_KEY is missing.');
      result.deferred=1;return result;
    }
    const due=(await stmt(env.DB,"SELECT id,request_id,email,plan_slug,school_slug,step,scheduled_at,status,updated_at FROM plan_email_followups WHERE status='pending' AND scheduled_at<=? ORDER BY scheduled_at ASC,id ASC LIMIT ?",now,BATCH).all()).results||[];
    const origin=originOf(env),postal=gate.settings.postalAddress;
    for(const row of due){
      result.processed++;
      const claimed=changes(await stmt(env.DB,"UPDATE plan_email_followups SET error_message='in_flight',updated_at=? WHERE id=? AND status='pending' AND NOT (error_message='in_flight' AND updated_at>?)",now,row.id,now-CLAIM_MS).run());
      if(!claimed)continue;
      const lead=await stmt(env.DB,'SELECT id,email,plan_id,plan_title,source_path,unsubscribed_at,expires_at FROM plan_email_requests WHERE id=?',row.request_id).first();
      if(!lead||lead.expires_at<=now||lead.unsubscribed_at){
        await stmt(env.DB,"UPDATE plan_email_followups SET status=?,updated_at=?,error_message=? WHERE id=? AND status='pending'",lead?.unsubscribed_at?'unsubscribed':'skipped',now,lead?'lead_closed':'lead_missing',row.id).run();
        result.skipped++;continue;
      }
      const already=await stmt(env.DB,"SELECT 1 AS n FROM plan_email_followups WHERE email=? AND plan_slug=? AND step=? AND status='sent' AND id<>? LIMIT 1",row.email,row.plan_slug,row.step,row.id).first();
      if(already){
        await stmt(env.DB,"UPDATE plan_email_followups SET status='skipped',updated_at=?,error_message='already_sent' WHERE id=? AND status='pending'",now,row.id).run();
        result.skipped++;continue;
      }
      const context=await followupContext(env,lead.plan_id,lead.source_path)||{planSlug:row.plan_slug,cutoff:'',firstCourse:'',title:lead.plan_title};
      const path=planPath(row.plan_slug)||planPath(context.planSlug);
      if(!path){
        await stmt(env.DB,"UPDATE plan_email_followups SET status='skipped',updated_at=?,error_message='missing_plan' WHERE id=? AND status='pending'",now,row.id).run();
        result.skipped++;continue;
      }
      const token=await signUnsubscribe(env,row.email),unsubscribeUrl=origin+'/api/plan-email/follow-up/unsubscribe?token='+encodeURIComponent(token);
      const mail=message({step:row.step,title:lead.plan_title||context.title,planUrl:origin+path,matcherUrl:origin+'/credit-matcher/',cutoff:context.cutoff,unsubscribeUrl,postal,firstCourse:context.firstCourse});
      try{
        if(gate.settings.dailyCap<=0){
          await stmt(env.DB,"UPDATE plan_email_followups SET status='skipped',updated_at=?,error_message='daily_cap' WHERE id=? AND status='pending'",now,row.id).run();
          result.skipped++;continue;
        }
        const reserved=changes(await stmt(env.DB,'INSERT INTO email_send_days(day,count) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET count=count+1 WHERE count<?',new Date(now).toISOString().slice(0,10),gate.settings.dailyCap).run());
        if(!reserved){
          await stmt(env.DB,"UPDATE plan_email_followups SET error_message='',updated_at=? WHERE id=? AND status='pending'",now,row.id).run();
          result.deferred++;continue;
        }
        const sent=await sendEmail(env,{to:row.email,...mail,headers:{'List-Unsubscribe':'<'+unsubscribeUrl+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},idempotencyKey:'plan-email-followup/'+row.id,tags:[{name:'kind',value:'plan_email_followup'},{name:'step',value:row.step}]});
        if(sent.ok){
          await stmt(env.DB,"UPDATE plan_email_followups SET status='sent',resend_message_id=?,sent_at=?,updated_at=?,error_message='' WHERE id=? AND status='pending'",String(sent.id||'').slice(0,200),now,now,row.id).run();
          result.sent++;
        }else{
          if(!['network','timeout','invalid_response'].includes(sent.code))await stmt(env.DB,'UPDATE email_send_days SET count=count-1 WHERE day=? AND count>0',new Date(now).toISOString().slice(0,10)).run();
          const retry=sent.retryable||['network','timeout','invalid_response'].includes(sent.code);
          await stmt(env.DB,"UPDATE plan_email_followups SET status=?,updated_at=?,error_message=? WHERE id=? AND status='pending'",retry?'pending':'failed',now,String(sent.code||'send_failed').slice(0,80),row.id).run();
          if(retry)result.deferred++;else result.failed++;
        }
      }catch{
        await stmt(env.DB,"UPDATE plan_email_followups SET status='pending',updated_at=?,error_message='send_error' WHERE id=? AND status='pending'",now,row.id).run();
        result.deferred++;
      }
    }
    return result;
  }
  const ROUTES=Object.freeze({'/api/plan-email/follow-up/unsubscribe':'unsubscribe','/api/admin/plan-email-followups':'summary'});
  const owned=path=>Object.hasOwn(ROUTES,path);
  async function handle(request,env={},context={}){
    const path=new URL(request.url).pathname;if(!owned(path))return null;
    const now=Number.isFinite(context?.now)?context.now:Date.now();
    try{
      if(!env.DB)return path.includes('unsubscribe')?page('Unsubscribe is temporarily unavailable','<p>Please try the link again in a few minutes.</p>',503):new Response(JSON.stringify({error:'Follow-up counts are temporarily unavailable.'}),{status:503,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
      if(ROUTES[path]==='unsubscribe')return await unsubscribe(request,env,now);
      if(request.method!=='GET')return new Response(JSON.stringify({error:'Use GET.'}),{status:405,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
      if(!await owner(env))return new Response(JSON.stringify({error:'Only a DegreeSteps owner can view follow-up counts.'}),{status:env.PORTAL_USER?403:401,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8','Vary':'Cookie'}});
      const counts=await summary(env);
      return new Response(JSON.stringify({counts,readOnly:true}),{status:200,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8','Vary':'Cookie'}});
    }catch{
      return path.includes('unsubscribe')?page('Unsubscribe is temporarily unavailable','<p>Please try the link again in a few minutes.</p>',503):new Response(JSON.stringify({error:'Follow-up counts are temporarily unavailable.'}),{status:503,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
    }
  }
  async function prune(env,now=Date.now()){
    if(!env?.DB)return false;
    await stmt(env.DB,'DELETE FROM plan_email_followups WHERE request_id NOT IN (SELECT id FROM plan_email_requests) OR created_at<=?',now-365*DAY).run();
    return true;
  }
  return{handle,enqueue,cancelEmail,run,prune,owned,summary,internals:Object.freeze({message,signUnsubscribe,readUnsubscribe,cutoffText,STEPS,BATCH,slugify})};
})();

export async function handlePlanEmailFollowups(request,env={},context={}){return PlanEmailFollowups.handle(request,env,context);}
export async function enqueuePlanEmailFollowups(env,lead,now){return PlanEmailFollowups.enqueue(env,lead,now);}
export async function cancelPlanEmailFollowups(env,email,now){return PlanEmailFollowups.cancelEmail(env,email,now);}
export async function runPlanEmailFollowups(env,now){return PlanEmailFollowups.run(env,now);}
export async function prunePlanEmailFollowups(env,now){return PlanEmailFollowups.prune(env,now);}
export function isPlanEmailFollowupPath(path){return PlanEmailFollowups.owned(path);}
export const planEmailFollowupInternals=PlanEmailFollowups.internals;
