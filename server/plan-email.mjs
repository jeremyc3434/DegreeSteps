/** One requested email reopens a public plan, calculator estimate, guide or private plan.
 *  The student can opt in separately to occasional updates. The checkbox starts unchecked.
 *  Stored in D1 (plan_email_requests), never sold or shared, deleted after 365 days. Reopen and unsubscribe links are
 *  random 256-bit tokens; only their SHA-256 hashes are stored. Rate limits use salted one-way hashes, never raw IPs. */
import {sendEmail,emailSettings,validEmailAddress} from './email.mjs';
import {faviconLinks} from './site-icons.mjs';
import {enqueuePlanEmailFollowups,cancelPlanEmailFollowups,prunePlanEmailFollowups} from './plan-email-followups.mjs';

const PlanEmail=(()=>{
  'use strict';
  const DAY=86400000,RETENTION_DAYS=365,IP_DAILY_LIMIT=5,EMAIL_DAILY_LIMIT=3,MAX_BODY=220000,MAX_SNAPSHOT=200000,MAX_LIST=5000,MAX_COURSES=2000;
  const CONSENT_VERSION='plan-email-v1';
  const CONSENT_TEXT='DegreeSteps will email this plan and a private link to reopen it. Privacy Policy: https://degreesteps.com/privacy/';
  const ESTIMATE_CONSENT_VERSION='plan-email-estimate-v1';
  const ESTIMATE_CONSENT_TEXT='We’ll email this estimate and a private link to reopen it. Your answers stay in this window. Privacy Policy: https://degreesteps.com/privacy/#plan-email';
  const GUIDE_CONSENT_VERSION='plan-email-guide-v1';
  const GUIDE_CONSENT_TEXT='We’ll email a private link to reopen this guide. Privacy Policy: https://degreesteps.com/privacy/#plan-email';
  const WORKSPACE_CONSENT_VERSION='plan-email-workspace-v2';
  const WORKSPACE_CONSENT_TEXT='Anyone with the link can open this copy, including your courses and private notes. Check your email address before sending. Privacy Policy: https://degreesteps.com/privacy/#plan-email';
  const UPDATES_TEXT='Send me occasional updates when transfer rules or prices change.';
  const TOKEN=/^[A-Za-z0-9_-]{43}$/,PLAN=/^[a-z0-9][a-z0-9-]{0,127}$/;
  const SOURCE=/^\/(?:plan\.html|degree-plans\/[a-z0-9-]{1,128}\/|(?:blog|guides)\/[a-z0-9-]{1,128}\/)$/;
  const baseHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
  class Problem extends Error{constructor(status,message,code){super(message);this.status=status;this.code=code;}}
  const fail=(status,message,code)=>{throw new Problem(status,message,code);};
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean=value=>String(value??'').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
  const changes=result=>Number(result?.meta?.changes)||0;
  const dayOf=now=>new Date(now).toISOString().slice(0,10);
  const object=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
  const bytes=text=>new TextEncoder().encode(text).byteLength;
  const hex=buffer=>Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
  async function sha256(text){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));}
  // LEADS_HASH_SALT is the dedicated secret. Without it, a fixed per-feature value keeps hashes one-way but guessable
  // for IPv4 within a day; rows are deleted after two days either way.
  function salt(env){const value=typeof env.LEADS_HASH_SALT==='string'?env.LEADS_HASH_SALT.trim():'';return value.length>=16?value:'degreesteps-plan-email-rate-v1';}
  async function keyedHash(env,parts){
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(salt(env)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(parts.join('|'))));
  }
  function randomToken(){const raw=crypto.getRandomValues(new Uint8Array(32));let text='';for(const byte of raw)text+=String.fromCharCode(byte);return btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  const normalizeEmail=value=>value.trim().toLowerCase();

  // ---------- Input ----------
  function protectWrite(request){
    const origin=new URL(request.url).origin,site=request.headers.get('Sec-Fetch-Site');
    if(request.headers.get('Origin')!==origin||request.headers.get('X-Plan-Email-Request')!=='1'||site&&!['same-origin','none'].includes(site))fail(403,'Use the form on DegreeSteps.','same_origin_required');
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))fail(415,'Send the form as JSON.','json_required');
  }
  const TOO_LARGE='This plan is too large to email. Create a free account to save it instead.';
  async function readJson(request,limit=MAX_BODY){
    const limitError=limit===MAX_BODY?TOO_LARGE:'This link is not complete.';
    const length=Number(request.headers.get('Content-Length'));if(Number.isFinite(length)&&length>limit)fail(413,limitError,'too_large');
    const reader=request.body?.getReader();if(!reader)fail(400,'Enter your email.','invalid_request');
    const chunks=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel().catch(()=>{});fail(413,limitError,'too_large');}chunks.push(value);}
    let body;try{const merged=new Uint8Array(size);let offset=0;for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(merged));}catch{fail(400,'Send the form as JSON.','invalid_request');}
    if(!object(body))fail(400,'Enter your email.','invalid_request');
    return body;
  }
  function email(value){
    if(typeof value!=='string')fail(400,'Enter your email.','invalid_email');
    const text=value.trim();if(!text)fail(400,'Enter your email.','invalid_email');
    if(text.length>254||!validEmailAddress(text))fail(400,'Enter an email address like name@example.com.','invalid_email');
    return text;
  }
  // The exact local draft from the plan workspace (degreepath-guide-v3). Shape-checked and size-capped; never interpreted as HTML.
  function snapshot(value){
    if(!object(value)||value.version!==3||!object(value.profile)||!Array.isArray(value.learning)||value.learning.length>MAX_COURSES||!value.learning.every(object))fail(400,'This plan could not be read. Reload the page and try again.','invalid_plan');
    // Keep the JSON shape limits in sync with both portal backends. Check
    // before serializing so deeply nested input never reaches JSON.stringify.
    let nodes=0;
    function inspect(item,depth=0){
      if(depth>30||++nodes>50000)fail(400,'The plan structure is too complex.','invalid_plan');
      if(item===null||typeof item==='boolean'||typeof item==='string'||Number.isFinite(item))return;
      if(typeof item!=='object')fail(400,'The plan must contain valid JSON values.','invalid_plan');
      if(Array.isArray(item)){for(const child of item)inspect(child,depth+1);return;}
      for(const [key,child] of Object.entries(item)){
        if(key.length>256||['__proto__','prototype','constructor'].includes(key))fail(400,'The plan contains an unsupported field.','invalid_plan');
        inspect(child,depth+1);
      }
    }
    inspect(value);
    const text=JSON.stringify(value);if(bytes(text)>MAX_SNAPSHOT)fail(413,TOO_LARGE,'too_large');
    return text;
  }
  const honeypot=body=>typeof body.website==='string'&&body.website.trim()!=='';

  async function reserve(env,kind,hash,limit,now){
    const result=await stmt(env.DB,'INSERT INTO plan_email_rate_limits(day,key_hash,kind,count) VALUES(?,?,?,1) ON CONFLICT(day,key_hash,kind) DO UPDATE SET count=count+1 WHERE plan_email_rate_limits.count<?',dayOf(now),hash,kind,limit).run();
    if(!changes(result))fail(429,kind==='ip'?'You have sent several plans today. Please try again tomorrow.':'We already sent this address several plans today. Check your inbox, or try again tomorrow.','daily_limit');
  }
  async function reserveSend(env,now,cap){if(cap<=0)return false;return changes(await stmt(env.DB,'INSERT INTO email_send_days(day,count) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET count=count+1 WHERE count<?',dayOf(now),cap).run())>0;}
  async function releaseSend(env,now){await stmt(env.DB,'UPDATE email_send_days SET count=count-1 WHERE day=? AND count>0',dayOf(now)).run();}
  async function data(env){
    const source=env.PLAN_EMAIL_DATA,value=typeof source==='function'?await source():null;
    return{
      estimateFor:typeof value?.estimateFor==='function'?value.estimateFor:()=>null,
      planTitle:typeof value?.planTitle==='function'?value.planTitle:()=>'',
      pageTitle:typeof value?.pageTitle==='function'?value.pageTitle:()=>'',
      pageFor:typeof value?.pageFor==='function'?value.pageFor:()=>'',
      followUpFor:typeof value?.followUpFor==='function'?value.followUpFor:null
    };
  }
  async function growth(env,value){try{if(typeof env.PLAN_EMAIL_GROWTH==='function')await env.PLAN_EMAIL_GROWTH(value);}catch{}}
  const contextFor=path=>path==='/plan.html'?'workspace':path.startsWith('/degree-plans/')?'degree-plan':'article';

  // ---------- Email ----------
  function wrapHTML(title,inner){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title></head><body style="margin:0;background:#f6f7fb"><div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d2433;background:#ffffff">'+inner+'</div></body></html>';}
  // Preserve the published ranges. Subtracting independent endpoints would
  // compare different course loads, especially for subscription tuition.
  function estimateLines(plan){
    const units={semester:'semester credits',quarter:'quarter credits','competency-unit':'competency units'}[plan.creditSystem];
    const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
    const price=range=>usd.format(range.min)+(range.min===range.max?'':'–'+usd.format(range.max));
    const {estimate,savings,fullCost,duration}=plan;
    const lines=[(plan.modality==='campus'?'On campus':'Online')+' · Checked '+plan.checkedOn];
    if(!estimate)lines.push('A complete price is unavailable.');
    else{
      lines.push((estimate.partial?'Known costs only':'Estimated cost')+' before aid · '+price(estimate));
      if(!plan.reviewPending&&estimate.partial===false&&plan.outside>0&&savings&&fullCost){
        lines.push('All courses at the university · '+price(fullCost),
          'Estimated savings at the same study pace · '+price(savings));
      }
    }
    lines.push(plan.total+' '+units+' · '+plan.outside+' outside the university and '+plan.university+' at the university.');
    if(duration&&!plan.reviewPending){
      const months=duration.min===duration.max?duration.min:duration.min+'–'+duration.max;
      lines.push('Estimated time · '+months+(months===1?' month':' months')+(plan.pace?' ('+plan.pace+')':''));
    }else if(plan.pace)lines.push('Estimated pace · '+plan.pace);
    lines.push('This estimate excludes prior credits, financial aid, books, taxes and living expenses.');
    if(plan.outside)lines.push('Your school decides which courses transfer. The estimate assumes it accepts the proposed courses.');
    return lines;
  }
  function planPageUrl(origin,sourcePath,planId,store){
    if(typeof sourcePath==='string'&&/^\/degree-plans\/[a-z0-9][a-z0-9-]{0,127}\/$/.test(sourcePath))return origin+sourcePath;
    const page=typeof store?.pageFor==='function'?store.pageFor(planId):'';
    if(page===true&&PLAN.test(planId||''))return origin+'/degree-plans/'+planId+'/';
    return typeof page==='string'&&/^\/degree-plans\/[a-z0-9][a-z0-9-]{0,127}\/$/.test(page)?origin+page:'';
  }
  function message({origin,title,courses,reopenUrl,unsubscribeUrl,updates,postal,guide=false,estimate=null,planUrl='',matcherUrl=''}){
    const item=estimate?'estimate':guide?'guide':'plan';
    // One safe destination on any device. A generic signup URL cannot recover
    // the plan, and an account callback must never carry a private link.
    const saveHint=estimate?'Open the estimate to see the latest prices and sources or start your plan. No sign-in required.':guide?'':'To keep this plan on every device, open it and choose “Save to my account.” You can create a free account there.';
    const subject='Your DegreeSteps '+item+': '+title.slice(0,150);
    const lines=estimate?estimateLines(estimate):courses?[courses+' course'+(courses===1?'':'s')+' in your plan.']:[];
    const notes=estimate?.caveats||[];
    const why='You asked DegreeSteps to email you this '+item+'.'+(updates?' You also asked for occasional updates when transfer rules or prices change.':'');
    const planLine=planUrl?'Open your degree plan and progress tracker: '+planUrl:'';
    const matcherLine=matcherUrl?'Match existing Sophia, Study.com, or CLEP credit: '+matcherUrl:'';
    const text=['Your '+item+': '+title,...lines,'','Reopen your '+item+': '+reopenUrl,planLine,matcherLine,'',saveHint,'',...notes,'—',why,'Unsubscribe from plan updates: '+unsubscribeUrl,postal?'DegreeSteps · '+postal:'DegreeSteps'].filter((line,i)=>line!==''||i>0).join('\n');
    const html=wrapHTML(subject,'<p style="margin:0 0 4px;font-size:14px;color:#5a6275">DegreeSteps</p><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">'+esc(title)+'</h1>'+lines.map(line=>'<p style="margin:0 0 12px">'+esc(line)+'</p>').join('')+
      '<p style="margin:0 0 20px"><a href="'+esc(reopenUrl)+'" style="display:inline-block;background:#1D4ED8;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">Open my '+item+'</a></p>'+
      (planUrl?'<p style="margin:0 0 12px"><a href="'+esc(planUrl)+'" style="color:#1D4ED8">Open your degree plan and progress tracker</a></p>':'')+
      (matcherUrl?'<p style="margin:0 0 20px"><a href="'+esc(matcherUrl)+'" style="color:#1D4ED8">Match existing credit</a></p>':'')+
      (guide?'':'<p style="margin:0 0 24px">'+esc(saveHint)+'</p>')+
      notes.map(note=>'<p style="margin:0 0 12px;font-size:15px">'+esc(note)+'</p>').join('')+
      '<p style="margin:0;font-size:13px;color:#5a6275">'+esc(why)+' <a href="'+esc(unsubscribeUrl)+'" style="color:#5a6275">Unsubscribe</a>.<br>'+esc(postal?'DegreeSteps · '+postal:'DegreeSteps')+'</p>');
    return{subject,text,html};
  }

  // ---------- Routes ----------
  async function submit(request,env,now){
    protectWrite(request);const body=await readJson(request);
    for(const key of Object.keys(body))if(!['email','sourcePath','planId','snapshot','updates','consentVersion','website'].includes(key))fail(400,'The form has an unexpected field.','invalid_request');
    const sourcePath=typeof body.sourcePath==='string'&&SOURCE.test(body.sourcePath)?body.sourcePath:fail(400,'Use the form on a DegreeSteps plan or guide.','invalid_source');
    if(honeypot(body))return json({ok:true,sent:true,reopenUrl:null,fallback:false});
    const address=email(body.email);
    if(body.updates!==undefined&&typeof body.updates!=='boolean')fail(400,'Choose whether you want updates.','invalid_request');
    const workspace=sourcePath==='/plan.html',guide=contextFor(sourcePath)==='article';
    // Preserve the original consent receipt for guides submitted by older clients.
    const guideConsent=guide&&body.consentVersion===GUIDE_CONSENT_VERSION;
    const pagePlan=sourcePath.startsWith('/degree-plans/');
    const estimateConsent=pagePlan&&body.consentVersion===ESTIMATE_CONSENT_VERSION;
    const consentVersion=estimateConsent?ESTIMATE_CONSENT_VERSION:workspace?WORKSPACE_CONSENT_VERSION:guideConsent?GUIDE_CONSENT_VERSION:CONSENT_VERSION;
    if(body.consentVersion!==consentVersion)fail(400,'Reload the page and try again.','consent_outdated');
    const store=await data(env);
    let planId='';if(body.planId!==undefined&&body.planId!==null&&body.planId!==''){if(typeof body.planId!=='string'||!PLAN.test(body.planId))fail(400,'Choose a DegreeSteps plan.','invalid_plan');planId=body.planId;}
    if(estimateConsent&&Object.hasOwn(body,'snapshot'))fail(400,'The form has an unexpected field.','invalid_request');
    const snap=workspace?snapshot(body.snapshot):body.snapshot===undefined||body.snapshot===null?null:fail(400,'The form has an unexpected field.','invalid_request');
    // Public plan page paths use a readable slug; the plan itself is named by its plan library id.
    if(pagePlan&&!planId)fail(400,'Choose a DegreeSteps plan.','invalid_plan');
    if(guide)planId='';
    // Titles come from DegreeSteps' own build data, never from the browser.
    let title=clean(planId?await store.planTitle(planId):'');
    if(planId&&!title){if(pagePlan)fail(400,'Choose a DegreeSteps plan.','invalid_plan');planId='';}
    let estimate=null;
    if(estimateConsent){
      estimate=await store.estimateFor(planId);
      if(!estimate||estimate.id!==planId||estimate.page!==sourcePath)fail(400,'This estimate is unavailable. Reload the calculator and try again.','invalid_estimate');
      title=clean(estimate.title+' · '+estimate.school);
    }
    if(!title&&sourcePath!=='/plan.html'){title=clean(await store.pageTitle(sourcePath));if(!title)fail(400,'Use the form on a DegreeSteps plan or guide.','invalid_source');}
    if(!title)title='Your DegreeSteps plan';title=title.slice(0,200);
    const ip=request.headers.get('CF-Connecting-IP')||'';
    await reserve(env,'ip',await keyedHash(env,['plan-email','ip',ip,dayOf(now)]),IP_DAILY_LIMIT,now);
    await reserve(env,'email',await keyedHash(env,['plan-email','email',normalizeEmail(address),dayOf(now)]),EMAIL_DAILY_LIMIT,now);
    const id=crypto.randomUUID(),reopen=randomToken(),unsubscribe=randomToken(),updates=body.updates===true;
    const origin=new URL(request.url).origin,reopenUrl=origin+'/reopen-plan.html#'+reopen,unsubscribeUrl=origin+'/api/plan-email/unsubscribe?token='+unsubscribe;
    const consentText=(estimateConsent?ESTIMATE_CONSENT_TEXT:workspace?WORKSPACE_CONSENT_TEXT:guideConsent?GUIDE_CONSENT_TEXT:CONSENT_TEXT)+(updates?' '+UPDATES_TEXT:'');
    const courses=workspace?body.snapshot.learning.length:0;
    // Store a usable link before contacting Resend. The existing schema has no
    // pending state, so an interrupted attempt is conservatively unconfirmed.
    const settings=emailSettings(env),configured=Boolean(settings.keyConfigured&&settings.from);
    let status=configured?'failed':'not_configured',error=configured?'delivery_unconfirmed':'';
    const stored=await env.DB.prepare('INSERT INTO plan_email_requests(id,email,source_path,plan_id,plan_title,plan_snapshot_json,reopen_token_hash,unsubscribe_token_hash,consent_version,consent_text,updates_opt_in,send_status,send_error,created_at,unsubscribed_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,?)')
      .bind(id,address,sourcePath,planId,title,snap,await sha256(reopen),await sha256(unsubscribe),consentVersion,consentText,updates?1:0,status,error,now,now+RETENTION_DAYS*DAY).run();
    if(changes(stored)!==1)fail(503,'We couldn’t save a private link. Your plan has not changed.','plan_email_unavailable');
    if(configured){
      try{
        if(await reserveSend(env,now,settings.dailyCap)){
          const planUrl=guide?'':planPageUrl(origin,sourcePath,planId,store);
          const mail=message({origin,title,courses,reopenUrl,unsubscribeUrl,updates,guide,estimate,postal:settings.postalAddress,planUrl,matcherUrl:planUrl?origin+'/credit-matcher/':''});
          const result=await sendEmail(env,{to:address,...mail,headers:{'List-Unsubscribe':'<'+unsubscribeUrl+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},idempotencyKey:'plan-email/'+id,tags:[{name:'kind',value:'plan_email'}]});
          if(result.ok){status='sent';error='';}
          else{
            // Timeouts and unreadable acknowledgments may follow acceptance.
            // Keep the send reservation in those cases and never resend here.
            if(!['network','timeout','invalid_response'].includes(result.code)){
              error=result.code;
              await releaseSend(env,now);
            }
          }
        }else error='daily_cap';
        await stmt(env.DB,'UPDATE plan_email_requests SET send_status=?,send_error=? WHERE id=?',status,error,id).run();
      }catch{
        // The private link is durable even if accounting fails. Never ask
        // students to resubmit a message the provider may already have sent.
        console.warn('Plan email delivery accounting could not be completed.');
      }
    }
    await growth(env,{event:'plan_email_requested',context:contextFor(sourcePath),planId,detail:status==='sent'?'sent':'saved'});
    try{await enqueuePlanEmailFollowups(env,{id,email:address,planId,sourcePath,title},now);}catch(error){console.warn('Plan email follow-ups could not be queued.');}
    return json({ok:true,sent:status==='sent',reopenUrl,fallback:status!=='sent'});
  }
  async function byToken(env,column,token,now){
    if(typeof token!=='string'||!TOKEN.test(token))return null;
    return stmt(env.DB,'SELECT id,email,source_path,plan_id,plan_title,plan_snapshot_json,consent_version,updates_opt_in,unsubscribed_at FROM plan_email_requests WHERE '+column+'=? AND expires_at>?',await sha256(token),now).first();
  }
  async function reopen(request,env,now){
    // Legacy emails still forward to the same fragment page. Its exchange
    // always sends the bearer token in a same-origin body, never a query.
    if(request.method!=='POST')fail(405,'Open the link from your email.','method_not_allowed');
    protectWrite(request);
    const body=await readJson(request,256);
    if(new URL(request.url).search||Object.keys(body).some(key=>key!=='token'))fail(400,'This link is not complete.','invalid_token');
    const row=await byToken(env,'reopen_token_hash',body.token,now);
    if(!row)fail(404,'This plan link has expired or is not complete. Start a new plan, or sign in to open a saved one.','not_found');
    // Never downgrade a damaged private copy to a public template.
    let snap=null;
    try{
      if(row.source_path==='/plan.html'){
        snap=JSON.parse(row.plan_snapshot_json);
        snapshot(snap);
      }else if(row.plan_snapshot_json!==null)throw new Error('Unexpected private copy.');
    }catch{fail(503,'We couldn’t read this copy of your plan.','snapshot_unavailable');}
    const result={planId:row.plan_id||'',title:row.plan_title||'',sourcePath:row.source_path,snapshot:snap};
    if(row.consent_version===ESTIMATE_CONSENT_VERSION){
      const store=await data(env),plan=await store.estimateFor(result.planId);
      if(!plan||plan.id!==result.planId||plan.page!==result.sourcePath)fail(404,'This estimate is no longer available.','not_found');
      result.estimate=true;
    }
    return json(result);
  }
  function page(title,body,status=200){
    return new Response('<!doctype html><html lang="en"><head>'+faviconLinks+'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>'+esc(title)+' — DegreeSteps</title><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/brand.css"><style>.alerts-page{max-width:560px;margin:0 auto;padding:56px 16px}.alerts-page button{font:inherit;padding:12px 20px;border-radius:10px;border:0;background:var(--tok-acc-btn,#1D4ED8);color:#fff;cursor:pointer;min-height:44px}.alerts-page p{line-height:1.55}</style></head><body><main class="alerts-page"><p><a href="/">DegreeSteps</a></p><h1>'+esc(title)+'</h1>'+body+'</main></body></html>',{status,headers:{...baseHeaders,'Content-Type':'text/html; charset=utf-8'}});
  }
  const INCOMPLETE='<p>This link is not complete or has expired. Use the unsubscribe link from your most recent DegreeSteps email.</p>';
  async function unsubscribe(request,env,now){
    const url=new URL(request.url),token=url.searchParams.get('token')||'';
    if([...url.searchParams.keys()].some(key=>key!=='token'))return page('Check this unsubscribe link',INCOMPLETE,400);
    const row=await byToken(env,'unsubscribe_token_hash',token,now);
    if(request.method==='GET'||request.method==='HEAD'){
      // GET never changes anything, so link scanners in mail systems cannot unsubscribe a student by accident.
      if(!row)return page('Check this unsubscribe link',INCOMPLETE,404);
      if(row.unsubscribed_at!==null&&row.unsubscribed_at!==undefined)return page('You’re unsubscribed','<p>You’ve turned off optional updates from emailed plans. Your links still work. Manage saved-plan alerts separately in your account.</p>');
      return page('Unsubscribe from plan updates','<p>Stop optional updates from emailed plans for this address. Your links will still work. This won’t change saved-plan alerts in your account.</p><form method="post" action="/api/plan-email/unsubscribe?token='+esc(token)+'"><button type="submit">Unsubscribe</button></form>');
    }
    if(request.method!=='POST')return page('Check this unsubscribe link',INCOMPLETE,405);
    // RFC 8058 one-click: mail providers POST "List-Unsubscribe=One-Click" without cookies or an Origin header.
    const form=await request.text().catch(()=>'');const oneClick=/(?:^|&)List-Unsubscribe=One-Click(?:&|$)/.test(form.slice(0,200));
    if(!row)return oneClick?new Response('Not found',{status:404,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8'}}):page('Check this unsubscribe link',INCOMPLETE,404);
    if(row.unsubscribed_at===null||row.unsubscribed_at===undefined){
      await stmt(env.DB,'UPDATE plan_email_requests SET updates_opt_in=0,unsubscribed_at=? WHERE email=? COLLATE NOCASE AND unsubscribed_at IS NULL',now,row.email).run();
      try{await cancelPlanEmailFollowups(env,row.email,now);}catch{console.warn('Plan email follow-ups could not be cancelled.');}
      await growth(env,{event:'plan_email_unsubscribed',context:'email',planId:'',detail:oneClick?'one-click':'link'});
    }
    return oneClick?new Response('Unsubscribed',{status:200,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8'}}):page('You’re unsubscribed','<p>You’ve turned off optional updates from emailed plans. Your links still work. Manage saved-plan alerts separately in your account.</p>');
  }

  // ---------- Owner export ----------
  async function owner(env){
    const user=env.PORTAL_USER;
    if(!user||typeof user.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/.test(user.id))fail(401,'Sign in to view requests.','sign_in_required');
    const configured=typeof env.COMMUNITY_ADMIN_EMAIL==='string'?env.COMMUNITY_ADMIN_EMAIL.trim().toLowerCase():'';
    if(configured&&typeof user.email==='string'&&user.email.trim().toLowerCase()===configured)return;
    const record=await stmt(env.DB,'SELECT role FROM community_users WHERE id=?',user.id).first();
    if(record?.role!=='owner')fail(403,'Only a DegreeSteps owner can view requests.','owner_required');
  }
  const iso=value=>value===null||value===undefined?'':new Date(Number(value)).toISOString();
  const COLUMNS=[['created_at','Requested (UTC)',row=>iso(row.created_at)],['email','Email'],['source_path','Page'],['plan_id','Plan id'],['plan_title','Plan'],['has_snapshot','Saved draft',row=>row.has_snapshot?'Yes':'No'],['updates_opt_in','Updates opt-in',row=>row.updates_opt_in?'Yes':'No'],['unsubscribed_at','Unsubscribed (UTC)',row=>iso(row.unsubscribed_at)],['send_status','Email status'],['consent_text','Consent shown']];
  const cell=value=>{let text=String(value??'');if(/^[=+\-@\t\r]/.test(text))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;};
  const csv=rows=>'\ufeff'+[COLUMNS.map(column=>cell(column[1])).join(','),...rows.map(row=>COLUMNS.map(([key,,read])=>cell(read?read(row):row[key])).join(','))].join('\r\n')+'\r\n';
  async function ownerList(request,env,now){
    if(request.method!=='GET')fail(405,'Use GET.','method_not_allowed');
    await owner(env);
    const url=new URL(request.url);if([...url.searchParams.keys()].some(key=>key!=='format'))fail(400,'Choose a supported format.','invalid_request');
    const format=url.searchParams.get('format')||'json';if(!['json','csv'].includes(format))fail(400,'Choose a supported format.','invalid_request');
    const rows=(await stmt(env.DB,'SELECT created_at,email,source_path,plan_id,plan_title,plan_snapshot_json IS NOT NULL AS has_snapshot,updates_opt_in,unsubscribed_at,CASE WHEN send_error=\'delivery_unconfirmed\' THEN \'unconfirmed\' ELSE send_status END AS send_status,consent_text,id FROM plan_email_requests WHERE expires_at>? ORDER BY created_at DESC,id DESC LIMIT ?',now,MAX_LIST).all()).results||[];
    if(format==='csv')return new Response(csv(rows),{status:200,headers:{...baseHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="plan-email-requests-'+dayOf(now)+'.csv"',Vary:'Cookie'}});
    const items=rows.map(row=>Object.fromEntries(COLUMNS.map(([key,,read])=>[key,read?read(row):row[key]])));
    const result=json({items,limit:MAX_LIST,retentionDays:RETENTION_DAYS,columns:COLUMNS.map(([key,label])=>({key,label}))});result.headers.set('Vary','Cookie');return result;
  }

  const ROUTES=Object.freeze({'/api/plan-email':'request','/api/plan-email/reopen':'reopen','/api/plan-email/unsubscribe':'unsubscribe','/api/admin/plan-email-requests':'owner'});
  const owned=path=>Object.hasOwn(ROUTES,path);
  async function handle(request,env={},context={}){
    const path=new URL(request.url).pathname;if(!owned(path))return null;
    const route=ROUTES[path],now=Number.isFinite(context?.now)?context.now:Date.now();
    try{
      if(!env.DB)fail(503,'Email is temporarily unavailable. Your plan has not changed.','plan_email_unavailable');
      if(route==='unsubscribe')return await unsubscribe(request,env,now);
      if(route==='reopen')return await reopen(request,env,now);
      if(route==='owner')return await ownerList(request,env,now);
      if(request.method!=='POST')fail(405,'Use POST.','method_not_allowed');
      return await submit(request,env,now);
    }catch(error){
      if(route==='unsubscribe')return page('Unsubscribe is temporarily unavailable','<p>Please try the link again in a few minutes.</p>',503);
      return error instanceof Problem?json({error:error.message,code:error.code},error.status):json({error:'Email is temporarily unavailable. Your plan has not changed.',code:'plan_email_unavailable'},503);
    }
  }
  /** Retention: requests are deleted when they expire (365 days); rate-limit rows after two days. */
  async function prune(env,now=Date.now()){
    if(!env?.DB)return false;
    try{await prunePlanEmailFollowups(env,now);}catch{/* Follow-up table may be absent until migration 0037 is applied. */}
    await stmt(env.DB,'DELETE FROM plan_email_requests WHERE expires_at<=?',now).run();
    await stmt(env.DB,'DELETE FROM plan_email_rate_limits WHERE day<?',dayOf(now-2*DAY)).run();
    return true;
  }
  return{handle,prune,owned,internals:Object.freeze({CONSENT_VERSION,CONSENT_TEXT,ESTIMATE_CONSENT_VERSION,ESTIMATE_CONSENT_TEXT,WORKSPACE_CONSENT_VERSION,WORKSPACE_CONSENT_TEXT,GUIDE_CONSENT_VERSION,GUIDE_CONSENT_TEXT,UPDATES_TEXT,RETENTION_DAYS,IP_DAILY_LIMIT,EMAIL_DAILY_LIMIT,MAX_SNAPSHOT,csv,message})};
})();
export async function handlePlanEmail(request,env={},context={}){return PlanEmail.handle(request,env,context);}
export async function prunePlanEmail(env,now){return PlanEmail.prune(env,now);}
export function isPlanEmailPath(path){return PlanEmail.owned(path);}
export const planEmailInternals=PlanEmail.internals;
