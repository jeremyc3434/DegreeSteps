/** Optional four-message course planning series. A saved plan, account, alert or
 * plan email on its own never creates an enrollment. Only verified portal
 * identity and a fresh, separate choice on the student's account can do so. */
import {sendEmail,emailSettings,validEmailAddress} from './email.mjs';

const WelcomeSeries=(()=>{
  const DAY=86400000, DAYS=[2,5,10,21], END=22*DAY, VERSION='planning-tips-v1';
  const CONSENT='Send me four planning tips by email over the next 21 days. I can unsubscribe at any time.';
  function mailSite(env){
    try{
      const url=new URL(env.EMAIL_SITE_ORIGIN);
      if(env.WELCOME_EMAILS_STAGING&&url.origin!=='https://degreesteps-staging.degreesteps-d215df9a.workers.dev')return '';
      if(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/')return url.origin;
    }catch{/* Suppress sends when the configured unsubscribe origin is invalid. */}
    return '';
  }
  const planId=/^[a-zA-Z0-9][a-zA-Z0-9_-]{7,119}$/;
  const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Vary':'Cookie'};
  const json=(data,status=200)=>Response.json(data,{status,headers});
  const error=(message,status)=>json({error:message},status);
  const configReady=env=>{
    const c=emailSettings(env);
    return env.WELCOME_EMAILS_ENABLED==='1'&&Boolean(env.DB&&mailSite(env)&&c.keyConfigured&&c.from&&c.postalAddress&&c.dailyCap>0);
  };
  const stmt=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
  const changed=r=>Number(r?.meta?.changes??r?.changes??0)>0;
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
  const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const active=(env,userId)=>stmt(env,'SELECT * FROM welcome_series WHERE user_id=? AND ended_at IS NULL',userId).first();
  const end=(env,id,reason,now)=>stmt(env,
    `UPDATE welcome_series SET ended_at=?, reason=?, email=NULL, portal_plan_id=NULL, plan_hash=NULL,
      has_courses=0,next_at=NULL WHERE id=? AND ended_at IS NULL`,now,reason,id).run();
  const expiry=(env,now)=>stmt(env,
    `UPDATE welcome_series SET ended_at=?, reason='expired', email=NULL, portal_plan_id=NULL, plan_hash=NULL,
      has_courses=0,next_at=NULL WHERE ended_at IS NULL AND started_at<=?`,now,now-END).run();
  async function boundedBody(req){
    if(Number(req.headers.get('Content-Length'))>1024)return null;
    const reader=req.body?.getReader();if(!reader)return null;
    const data=new Uint8Array(1024);let length=0;
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        if(length+value.length>1024){await reader.cancel();return null;}
        data.set(value,length);length+=value.length;
      }
      return data.subarray(0,length);
    }catch{return null;}
  }
  // Only the presence of existing coursework and a hash of the selected goal are
  // retained. Never persist or put course titles, notes or student names in email.
  // Match dist/student-checklist.js context(). Custom goals use its exact
  // normalized school/degree hash. Published pathways are keyed by model ID.
  function customScope(key){
    const raw=key.map(v=>v.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ')).join('|');
    let a=2166136261,b=2246822507;
    for(let i=0;i<raw.length;i++){
      const n=raw.charCodeAt(i);a=Math.imul(a^n,16777619);b=Math.imul(b^n,3266489909);
    }
    return 'custom-target-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
  }
  async function graduated(env,key,plans){
    // Skip loading the public index for plans without a graduation check.
    const done=scope=>plans[scope]?.items?.['apply-to-graduate']?.status==='done';
    if(!plans||!Object.keys(plans).some(done))return false;
    if(Array.isArray(key))return done(customScope(key));
    const index=await env.WELCOME_PLAN_INDEX?.();
    return done(index&&Object.hasOwn(index,key)?index[key].modelId:key);
  }
  // Saved course lists have no goal yet. An object cannot collide with a
  // pathway (string) or custom goal (array). The owned portal id still scopes
  // consent to one list, and choosing a degree ends the list's series.
  const coursesOnlyHash=()=>hash(JSON.stringify({kind:'courses-only'}));
  async function facts(env,item){
    const state=item?.state;
    if(!state||state.version!==3||state.sheet?.isExample===true)return null;
    const text=v=>typeof v==='string'?v.trim():'';
    const goal=text(state.selectedPathwayId)||text(state.profile?.pathwayId);
    const key=goal&&goal!=='custom-target'?goal:[state.profile?.school||state.profile?.schoolChoice,state.profile?.degree];
    const learning=Array.isArray(state.learning)?state.learning:[];
    const hasCourses=learning.some(c=>c?.status==='earned')?1:0;
    if(Array.isArray(key)&&!key.every(v=>typeof v==='string'&&v.trim())){
      if(goal||!learning.some(c=>text(c?.title)&&['saved','planned','in-progress','earned'].includes(c.status)))return null;
      return {complete:false,planHash:await coursesOnlyHash(),hasCourses};
    }
    const complete=await graduated(env,key,state.checklist?.plans);
    return {complete,planHash:await hash(JSON.stringify(key)),hasCourses};
  }
  // Called with the verified session's owned plan from the portal's normal
  // D1/RLS handler. Cron never retains a session or impersonates the student.
  async function reconcile(env,row,user,item,now){
    if(!row)return null;
    const plan=item?.id===row.portal_plan_id?await facts(env,item):null;
    if(row.email!==user.email||!plan||plan.complete||plan.planHash!==row.plan_hash||now>=row.started_at+END){
      await end(env,row.id,row.email!==user.email?'account':plan?.complete?'completed':now>=row.started_at+END?'expired':'plan',now);
      return null;
    }
    if(plan.hasCourses!==row.has_courses)await stmt(env,'UPDATE welcome_series SET has_courses=? WHERE id=? AND ended_at IS NULL',plan.hasCourses,row.id).run();
    return row;
  }
  async function changedPlan(env,user,portalPlanId,response,now=Date.now()){
    if(!user?.id||!env.DB)return;
    if(!portalPlanId){
      // Profile deletion includes inactive enrollment receipts and revocation tokens.
      await stmt(env,'DELETE FROM welcome_series WHERE user_id=?',user.id).run();return;
    }
    const row=await active(env,user.id);
    if(!row||row.portal_plan_id!==portalPlanId)return;
    if(!response){await end(env,row.id,'plan',now);return;}
    const item=(await response.clone().json())?.item;
    await reconcile(env,row,user,item,now);
  }
  const view=(env,row)=>json({enabled:configReady(env),active:Boolean(row),portalPlanId:row?.portal_plan_id||null,
    startedAt:row?.started_at??null,consentVersion:VERSION,consentText:CONSENT});
  async function preference(req,env,now){
    const user=env.PORTAL_USER;
    if(!user?.id||typeof user.id!=='string'||!/^sb-[a-f0-9-]{36}$/i.test(user.id)||!validEmailAddress(user.email))return error('Sign in with a confirmed email address first.',401);
    if(!env.DB)return error('Email settings are temporarily unavailable.',503);
    if(req.method==='GET'){
      let row=await active(env,user.id);
      if(row)row=await reconcile(env,row,user,await env.WELCOME_PLAN_LOOKUP(row.portal_plan_id),now);
      return view(env,row);
    }
    if(req.method!=='POST')return error('Method not allowed.',405);
    if(req.headers.get('Origin')!==new URL(req.url).origin||req.headers.get('X-Portal-Request')!=='1'||
      ![null,'same-origin','none'].includes(req.headers.get('Sec-Fetch-Site')))return error('Use your DegreeSteps account to change email settings.',403);
    if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error('Send application/json.',415);
    const bytes=await boundedBody(req);let body;
    if(!bytes)return error('Send a short email preference.',400);
    try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return error('Invalid email preference.',400);}
    if(!body||typeof body.subscribe!=='boolean'||Object.keys(body).some(k=>!['subscribe','portalPlanId','consentVersion'].includes(k)))return error('Choose whether you want planning tips.',400);
    if(!body.subscribe){
      const row=await active(env,user.id);
      if(row)await end(env,row.id,'unsubscribe',now);
      return view(env,null);
    }
    if(body.consentVersion!==VERSION)return error('Refresh the page and review the email choice again.',400);
    if(!configReady(env))return error('Planning tips are currently unavailable.',503);
    if(typeof body.portalPlanId!=='string'||!planId.test(body.portalPlanId))return error('Choose a saved plan.',400);
    const item=await env.WELCOME_PLAN_LOOKUP(body.portalPlanId);
    if(!item||item.id!==body.portalPlanId)return error('Save this plan in your account first.',404);
    const plan=await facts(env,item);
    if(!plan||plan.complete)return error('Choose a saved course list or an unfinished degree plan for these tips.',409);
    // Compare-and-insert protects against duplicate submissions and repeated
    // toggles. A new subscription always gets its own revocation links.
    const enrollmentId=crypto.randomUUID();
    // Keep a new series unsendable until the plan has been checked after
    // insertion. A concurrent delete cannot leave behind a late, eligible row.
    await stmt(env,`INSERT INTO welcome_series(id,user_id,portal_plan_id,email,plan_hash,has_courses,consent_version,consent_text,started_at,next_at)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM welcome_series WHERE user_id=? AND started_at>?)<4
      ON CONFLICT DO NOTHING`,enrollmentId,user.id,item.id,user.email,plan.planHash,plan.hasCourses,VERSION,CONSENT,now,now+END,user.id,now-DAY).run();
    const row=await active(env,user.id);
    if(!row)return error('You’ve changed this setting several times today. Try again tomorrow.',429);
    if(row.portal_plan_id!==item.id||row.plan_hash!==plan.planHash||row.email!==user.email)return error('Turn off existing planning tips before changing plans.',409);
    if(row.id===enrollmentId){
      try{
        const current=await env.WELCOME_PLAN_LOOKUP(item.id);
        if(!await reconcile(env,row,user,current,now))return error('Your saved plan changed. Reopen it before enabling tips.',409);
        const ready=await stmt(env,'UPDATE welcome_series SET next_at=? WHERE id=? AND ended_at IS NULL',now+DAYS[0]*DAY,row.id).run();
        if(!changed(ready))return error('Your preference changed. Refresh your account settings.',409);
      }catch{
        await end(env,row.id,'plan',now);
        return error('We could not check your saved plan. Please try again.',503);
      }
    }
    return view(env,row);
  }

  function page(title,message,form=''){
    const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | DegreeSteps</title><main style="max-width:36rem;margin:10vh auto;padding:1rem;color:#192840;font:1rem/1.6 system-ui"><strong>DegreeSteps</strong><h1>'+title+'</h1><p>'+message+'</p>'+form+'<p><a href="/account.html">Manage my account</a></p></main></html>';
    return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
  }
  async function unsubscribe(req,env,url,now){
    const token=url.searchParams.get('token')||'';
    if([...url.searchParams].length!==1||!/^[A-Za-z0-9_-]{43}$/.test(token))return error('Check the unsubscribe link in your email.',400);
    if(req.method==='GET'||req.method==='HEAD'){
      // Link scanners must never change consent.
      if(req.method==='HEAD')return new Response(null,{headers});
      return page('Stop planning tips?','Your saved plans and other email preferences will stay the same.',
        '<form method="post" action="/api/welcome/unsubscribe?token='+token+'"><button style="padding:12px;font:inherit" name="confirm" value="1">Stop planning tips</button></form>');
    }
    if(req.method!=='POST')return error('Method not allowed.',405);
    const type=req.headers.get('Content-Type')||'';
    if(!['application/x-www-form-urlencoded','multipart/form-data'].includes(type.split(';')[0].trim().toLowerCase()))return error('Submit the unsubscribe form.',415);
    const bytes=await boundedBody(req);let form;
    if(!bytes)return error('Submit the unsubscribe form.',400);
    try{form=await new Response(bytes,{headers:{'Content-Type':type}}).formData();}catch{return error('Submit the unsubscribe form.',400);}
    const oneClick=form.get('List-Unsubscribe')==='One-Click';
    if(!oneClick&&form.get('confirm')!=='1')return error('Confirm to unsubscribe.',400);
    const row=await stmt(env,'SELECT series_id FROM welcome_tokens WHERE token_hash=?',await hash(token)).first();
    if(row)await end(env,row.series_id,'unsubscribe',now);
    return oneClick?new Response('Unsubscribed',{headers}):page('Planning tips are off','This series has stopped. Your saved plan and other email preferences are unchanged.');
  }
  async function handle(req,env,now=Date.now()){
    const url=new URL(req.url);
    try{
      if(url.pathname==='/api/welcome/unsubscribe')return await unsubscribe(req,env,url,now);
      if(url.pathname==='/api/welcome'&&!url.search)return await preference(req,mailSite(env)===url.origin?env:{...env,WELCOME_EMAILS_ENABLED:'0'},now);
      return error('Not found.',404);
    }catch{return error('We couldn’t check your email settings. Please try again.',503);}
  }

  // Only branch on the saved goal type and the presence of finished work.
  // A finished course is not proof of a transfer award or a tuition saving.
  function nextTip(stage,list,earned){
    const finder='/start.html?sort=fit&fit=1',courses='/courses.html?tab=mine';
    if(list)return [
      earned
        ? ['Where could your courses count?', 'Compare two degrees that interest you. Look for a required class your finished work might cover. A match is an estimate until the school reviews it.', 'Find matching degrees',finder]
        : ['What’s on your course list?', 'In My courses, mark a class you’re taking as Taking now. Use Finished only after you complete it. That keeps your plans separate from credits you’ve earned.', 'Review my courses',courses],
      earned
        ? ['Make one course easier to match', 'Check the course number, credits and completion date against your transcript. Keep semester and quarter credits in their original units.', 'Check my course list',courses]
        : ['Which degree would this course help with?', 'Pick one degree you’d consider. Look for the requirement you want the course to meet before you pay for it. Space for an elective may not help with your major.', 'Explore degrees','/start.html'],
      ['What will the school count?', earned
        ? 'Ask a school you’re considering, “Which requirements would my completed courses meet, and how many credits would I still need to take with you?” Have your course numbers ready.'
        : 'Before registering, ask a school you’re considering, “If I take this course with this provider, which requirement would it meet? Do I need approval first?” Include the exact course number.', 'Find my course details',courses],
      ['Choose a degree to try', earned
        ? 'Start with a degree that fits your goals. Compare what you’d still need to take and what it might cost. A school that accepts more credits may still have more requirements left.'
        : 'Pick one degree to explore. Check how many courses you’d have to take at that school and when the next term starts.', 'Browse degrees',earned?finder:'/start.html']
    ][stage];
    return [
      earned
        ? ['Could you skip a class?', 'Compare one finished course with an open requirement. Check whether the school would apply it to that requirement or count it only as an elective.', 'Review my requirements','/plan.html']
        : ['What’s the first course to check?', 'Pick one open requirement. If you have a past course that might count, add it before registering. If you’re already taking a class, mark it Taking now in My courses.', 'Open my plan','/plan.html'],
      earned
        ? ['What could a transfer actually save?', 'First, match one course you finished to a requirement. Compare what you’d pay with and without it. If you pay by term, check whether you could skip a billed term.', 'Review cost and time','/plan.html?task=cost-time']
        : ['Is an outside course cheaper?', 'Compare the school’s price with the full cost of an outside course, including exam and transcript fees. If you pay by term, check whether the switch would reduce your bill.', 'Review cost and time','/plan.html?task=cost-time'],
      ['One question for your advisor', earned
        ? 'Ask, “Under my catalog year, which requirement does this completed course meet? How many credits do I still need to earn at your school?” Include the course number, provider and completion date.'
        : 'Ask, “If I take this course now, which requirement will it meet under my catalog year? Do I need approval before I register?” Include the provider, course number and credits.', 'Prepare my question','/plan.html?task=ask-school'],
      ['Pick one task for this week', earned
        ? 'Check the deadline for sending your official transcript. If you already sent it, compare the school’s evaluation with the requirements in your plan.'
        : 'Choose one task you can finish this week. Check a registration deadline, compare two courses or set aside a study session for a class you’re taking.', 'See my next steps','/plan.html?task=next']
    ][stage];
  }

  function tipMessage(row,stage,list,token,postal,site){
    // The configured site prevents a Host header or an uploaded URL from
    // controlling a destination. No plan id or personal detail in any link.
    const [subject,body,label,path]=nextTip(stage,list,row.has_courses);
    const account=site+'/account.html#saved-plans',unsubscribe=site+'/api/welcome/unsubscribe?token='+token;
    const resume='On a different device or plan? Open your saved copy first.';
    const footer=(stage===DAYS.length-1?'This is your last tip. ':'')+'You chose four planning tips over 21 days in your DegreeSteps account.';
    const text=[subject,body,label+'\n'+site+path,resume+'\n'+account,footer,'Stop planning tips\n'+unsubscribe,'DegreeSteps · '+postal].join('\n\n');
    const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>'+esc(subject)+'</title><main style="margin:auto;padding:24px;max-width:560px;color:#192840;font:16px/1.6 system-ui,sans-serif"><strong>DegreeSteps</strong><h1 style="font-size:24px">'+esc(subject)+'</h1>'+
      '<p>'+esc(body)+'</p><a style="display:inline-block;background:#ad4500;color:#fff;padding:12px 18px;border-radius:8px" href="'+esc(site+path)+'">'+esc(label)+'</a>'+
      '<p><a href="'+account+'">'+esc(resume)+'</a></p><hr><p>'+footer+' <a href="'+unsubscribe+'">Stop planning tips</a></p><p>DegreeSteps · '+esc(postal)+'</p></main></html>';
    return {to:row.email,subject,text,html,headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},
      idempotencyKey:'welcome/'+row.id+'/'+stage,tags:[{name:'kind',value:'planning_tip_'+(stage+1)}]};
  }

  async function prune(env,now=Date.now()){
    if(!env.DB)return;
    // Expire old signups even with sending disabled. Remove the remaining
    // consent record and its token hashes 90 days after the series ends.
    await expiry(env,now);
    await stmt(env,'DELETE FROM welcome_series WHERE ended_at<?',now-90*DAY).run();
  }

  async function run(env,now=Date.now()){
    if(!configReady(env))return {skipped:'disabled'};
    const {dailyCap,postalAddress}=emailSettings(env);
    const day=new Date(now).toISOString().slice(0,10);
    const stats={sent:0,failed:0,skipped:0,capped:false};
    const rows=(await stmt(env,`SELECT * FROM welcome_series WHERE next_at<=? AND ended_at IS NULL
      ORDER BY next_at,id LIMIT 8`,now).all()).results||[];
    const listHash=rows.length?await coursesOnlyHash():null;
    for(const row of rows){
      // Never make up missed days with a burst. Once a tip is a day late,
      // jump to the next eligible tip, or expire the enrollment.
      let stage=row.stage;
      while(stage<DAYS.length&&now>=row.started_at+(DAYS[stage]+1)*DAY)stage++;
      if(stage>=DAYS.length||row.consent_version!==VERSION||row.consent_text!==CONSENT){
        await end(env,row.id,'expired',now);stats.skipped++;continue;
      }
      const due=row.started_at+DAYS[stage]*DAY;
      if(now<due){
        await stmt(env,'UPDATE welcome_series SET stage=?,next_at=? WHERE id=? AND stage=? AND ended_at IS NULL',stage,due,row.id,row.stage).run();
        stats.skipped++;continue;
      }
      // Leave existing plan alerts alone. A recent alert delays a planning tip
      // within its window. A missed window never generates a catch-up send.
      const recent=await stmt(env,`SELECT max(max(coalesce(last_change_email_at,0),coalesce(last_reminder_at,0))) AS last_at
        FROM plan_alert_subscriptions WHERE user_id=?`,row.user_id).first();
      if(recent?.last_at&&recent.last_at>now-DAY){
        await stmt(env,'UPDATE welcome_series SET next_at=? WHERE id=? AND stage=? AND ended_at IS NULL',
          Math.min(due+DAY,recent.last_at+DAY),row.id,row.stage).run();
        stats.skipped++;continue;
      }
      const reserved=await stmt(env,`INSERT INTO email_send_days(day,count) VALUES(?,1) ON CONFLICT(day)
        DO UPDATE SET count=count+1 WHERE count<?`,day,dailyCap).run();
      if(!changed(reserved)){stats.capped=true;break;}
      let attempted=false;
      try{
        // Consume the step before the provider call. Any concurrent execution
        // loses this comparison. A timeout must never retry an uncertain send.
        const next=row.started_at+(DAYS[stage+1]??22)*DAY;
        const claim=await stmt(env,`UPDATE welcome_series SET stage=?,next_at=?
          WHERE id=? AND stage=? AND next_at=? AND has_courses=? AND ended_at IS NULL`,stage+1,next,row.id,row.stage,row.next_at,row.has_courses).run();
        if(!changed(claim)){stats.skipped++;continue;}
        const token=random();
        const stored=await stmt(env,`INSERT INTO welcome_tokens(token_hash,series_id,stage)
          SELECT ?,id,? FROM welcome_series WHERE id=? AND ended_at IS NULL`,await hash(token),stage,row.id).run();
        if(!changed(stored)){stats.skipped++;continue;}
        const message=tipMessage(row,stage,row.plan_hash===listHash,token,postalAddress,mailSite(env));
        attempted=true;
        const result=await sendEmail(env,message);
        if(result.ok)stats.sent++;else stats.failed++;
        if(!result.ok||stage===DAYS.length-1)await end(env,row.id,result.ok?'completed':'delivery',now);
        if(!result.ok&&['rate_limited','not_authorized','provider_unavailable','network','timeout'].includes(result.code))break;
      }finally{
        if(!attempted)await stmt(env,'UPDATE email_send_days SET count=count-1 WHERE day=? AND count>0',day).run();
      }
    }
    return stats;
  }
  return {handle,run,prune,changedPlan};
})();

export function handleWelcome(request,env={},now){return WelcomeSeries.handle(request,env,now);}
export function runWelcome(env={},now){return WelcomeSeries.run(env,now);}
export function pruneWelcome(env={},now){return WelcomeSeries.prune(env,now);}
export function syncWelcomePlan(env,user,portalPlanId,response,now){return WelcomeSeries.changedPlan(env,user,portalPlanId,response,now);}
