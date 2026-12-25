/** Anonymous aggregate event counters. This module never reads a student plan. */
const DegreeGrowthMetrics=(()=>{
  'use strict';
  // These anonymous counters never include answers, plan IDs, tokens or user details.
  const ASSESSMENT_EVENTS=['assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened'];
  const SAVE_EVENTS=['account_plan_saved','email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed'];
  // Clients report milestones locally. Only the kind of milestone is visible here,
  // including the two fixed experiment arms. No identifier or cohort date is sent.
  const ACTIVATION_EVENTS=[
    'entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup',
    'signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action',
    'return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b'
  ];
  const WORKSPACE_EVENTS=[...SAVE_EVENTS,...ACTIVATION_EVENTS];
  // Navigation intent only, without any source/destination URL or plan dimension.
  const EDITORIAL_EVENTS=['editorial_planner_clicked','editorial_courses_clicked'];
  const MEMBERSHIP_EVENTS=['membership_checkout_started','clep_diagnostic_completed','clep_practice_attempted','clep_qualifying_ready','pla_packet_exported'];
  const EVENTS=['landing_view','plan_previewed','course_saved','plan_started','first_task_completed','finder_used','guided_started','guided_quiz_started','guided_results','plan_built','credits_worth_used','transfer_page_view','provider_click','school_email','share_link_copied','school_inquiry','plan_review_request',...ASSESSMENT_EVENTS,...WORKSPACE_EVENTS,...MEMBERSHIP_EVENTS,...EDITORIAL_EVENTS];
  // Recorded only by the server after a verified account action (email plan alerts); never accepted from browsers.
  const SERVER_EVENTS=['alert_subscribed','alert_unsubscribed','plan_email_requested','plan_email_unsubscribed','membership_paid'],ALL_EVENTS=[...EVENTS,...SERVER_EVENTS];
  const ALERT_UNSUBSCRIBE_METHODS=['settings','link','one-click'];
  // "Email me this plan": sent, or saved with a copyable link when email could not be sent; unsubscribes by link or one-click.
  const PLAN_EMAIL_RESULTS=['sent','saved'],PLAN_EMAIL_UNSUBSCRIBE_METHODS=['link','one-click'];
  const CONTEXTS=['home','article','provider','school','degree-plan','workspace','transfer','homeschool','membership'];
  const HOMESCHOOL_EVENTS=['landing_view','finder_used','plan_started','plan_built','course_saved'];
  // Fixed detail values. A provider name is recorded only for provider_click and an action only for school_email and school_inquiry.
  const PROVIDERS=['Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other'];
  const SCHOOL_EMAIL_ACTIONS=['open','copy'];
  // A school inquiry is counted once, when the student submits it (no plan contents or contact details).
  const SCHOOL_INQUIRY_ACTIONS=['submitted'];
  const PLAN_FORMAT=/^[a-z0-9][a-z0-9-]{0,127}$/;
  const KEYS=['event','context','planId','provider','action'];
  const MAX_BODY=1024,MAX_BUCKET=1000000,MAX_PER_MINUTE=1200,RETENTION_DAYS=90;
  // Named crawlers plus generic automation tokens. Matching stays case-insensitive
  // and never treats ordinary desktop or mobile browsers as bots. CUBOT phone
  // model names contain "bot" as a substring, so "bot" is matched as a token.
  const NAMED_AUTOMATION=['meta-webindexer','meta-externalagent','meta-externalfetcher','oai-searchbot','chatgpt-user','gptbot','claudebot','claude-web','anthropic-ai','perplexitybot','perplexity-user','bytespider','amazonbot','keenablebot','googlebot','google-inspectiontool','storebot-google','bingbot','adidxbot','applebot','duckduckbot','duckassistbot','yandexbot','yandeximages','ahrefsbot','semrushbot','facebookexternalhit','facebot','linkedinbot','twitterbot','slackbot','telegrambot','baiduspider','petalbot','dotbot','mj12bot','sogou web spider','sogou inst spider','ia_archiver'];
  const AUTOMATION_TOKEN=/(?:crawler|spider|slurp|scraper|headlesschrome|headless|playwright|puppeteer|lighthouse|phantomjs|selenium|webdriver|python-requests|python-urllib|go-http-client|node-fetch|undici)/i;
  const SCRIPT_AGENT=/(?:^|[\s;])(?:curl|wget)(?:\/|\s|$)/i;
  function automatedAgent(ua){
    const value=typeof ua==='string'?ua.trim():'';
    if(!value)return true;
    const lower=value.toLowerCase();
    if(lower.startsWith('degreesteps-'))return true;
    if(NAMED_AUTOMATION.some(name=>lower.includes(name)))return true;
    if(AUTOMATION_TOKEN.test(value)||SCRIPT_AGENT.test(value))return true;
    for(const token of lower.split(/[^a-z0-9]+/)){
      if(token&&token!=='cubot'&&(token==='bot'||token.endsWith('bot')))return true;
    }
    return false;
  }
  function automatedRequest(request){
    if(request?.cf?.botManagement?.verifiedBot===true)return true;
    return automatedAgent(request?.headers?.get?.('User-Agent'));
  }
  let windowMinute=-1,windowCount=0;const pruneDays=new WeakMap();
  class Problem extends Error{constructor(status,message){super(message);this.status=status;}}
  const fail=(status,message)=>{throw new Problem(status,message);};
  const response=(value,status=200)=>new Response(value===null?null:JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}});
  const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
  const clock=context=>Number.isFinite(context?.now)?context.now:Date.now();
  const day=now=>new Date(now).toISOString().slice(0,10);
  async function owner(env,context){
    const user=env.PORTAL_USER;
    if(!user||typeof user.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/.test(user.id))fail(401,'Sign in to open growth measurement.');
    if(!env.DB)fail(503,'Aggregate measurement is temporarily unavailable.');
    // The Worker supplies this proof after the pinned subject check. A community
    // membership is independent of the business owner's access.
    if(context?.ownerAuthorized===true)return;
    if(context?.ownerAuthorized===false)fail(403,'Only a DegreeSteps owner can open aggregate measurement.');
    const configured=typeof env.COMMUNITY_ADMIN_EMAIL==='string'?env.COMMUNITY_ADMIN_EMAIL.trim().toLowerCase():'';
    if(configured&&typeof user.email==='string'&&user.email.trim().toLowerCase()===configured)return;
    const record=await stmt(env.DB,'SELECT role FROM community_users WHERE id=?',user.id).first();
    if(record?.role!=='owner')fail(403,'Only a DegreeSteps owner can open aggregate measurement.');
  }
  async function body(request){
    const origin=new URL(request.url).origin;
    if(request.headers.get('Origin')!==origin||request.headers.get('X-Growth-Request')!=='1'||request.headers.get('Sec-Fetch-Site')==='cross-site')fail(403,'Use DegreeSteps on this site.');
    if((request.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'Send application/json.');
    if(Number(request.headers.get('Content-Length'))>MAX_BODY)fail(413,'The event is too large.');
    const reader=request.body?.getReader();if(!reader)fail(400,'Send an event.');
    let size=0;const parts=[];
    while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_BODY){await reader.cancel();fail(413,'The event is too large.');}parts.push(part.value);}
    const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail(400,'Send valid JSON.');}
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!KEYS.includes(key))||!EVENTS.includes(value.event)||!CONTEXTS.includes(value.context)||value.planId!==undefined&&(typeof value.planId!=='string'||!PLAN_FORMAT.test(value.planId)))fail(400,'Choose a supported public event.');
    if((ASSESSMENT_EVENTS.includes(value.event)||WORKSPACE_EVENTS.includes(value.event))&&value.planId!==undefined)fail(400,'Choose a supported public event.');
    if(WORKSPACE_EVENTS.includes(value.event)&&value.context!=='workspace')fail(400,'Choose a supported public event.');
    if(EDITORIAL_EVENTS.includes(value.event)&&(value.context!=='article'||Object.keys(value).some(key=>key!=='event'&&key!=='context')))fail(400,'Choose a supported public event.');
    if(value.context==='homeschool'&&(!HOMESCHOOL_EVENTS.includes(value.event)||value.planId!==undefined||value.provider!==undefined||value.action!==undefined))fail(400,'Choose a supported public event.');
    // Each event has exactly one permitted detail: a provider for provider_click, open/copy for school_email, submitted for school_inquiry, otherwise none.
    if(value.event==='provider_click'?!PROVIDERS.includes(value.provider):value.provider!==undefined)fail(400,'Choose a supported public event.');
    if(value.event==='school_email'?!SCHOOL_EMAIL_ACTIONS.includes(value.action):value.event==='school_inquiry'?!SCHOOL_INQUIRY_ACTIONS.includes(value.action):value.action!==undefined)fail(400,'Choose a supported public event.');
    return{event:value.event,context:value.context,planId:value.planId||'',detail:value.provider||value.action||''};
  }
  // Plan ids are optional. A supplied id must be a plan in the public plan library index; an unknown id is rejected.
  // When the index cannot be read, the event is still counted without the plan dimension.
  async function knownPlans(env){
    const source=env.GROWTH_PLAN_IDS;if(!source)return null;
    try{const value=typeof source==='function'?await source():source;return value instanceof Set?value:Array.isArray(value)?new Set(value):null;}catch{return null;}
  }
  async function prune(env,context={}){
    if(!env.DB)return false;
    const now=clock(context),today=day(now);if(pruneDays.get(env.DB)===today)return false;
    await stmt(env.DB,'DELETE FROM growth_daily_counts WHERE day<?',day(now-RETENTION_DAYS*86400000)).run();pruneDays.set(env.DB,today);return true;
  }
  async function handle(request,env,context={}){
    const url=new URL(request.url),publicEvent=url.pathname==='/api/growth/events',report=url.pathname==='/api/admin/growth-summary';
    if(!publicEvent&&!report)return null;
    try{
      if(publicEvent){
        if(request.method!=='POST')fail(405,'Use POST for aggregate events.');
        const event=await body(request);
        if(event.planId){const plans=await knownPlans(env);if(plans&&!plans.has(event.planId))fail(400,'Choose a supported public event.');if(!plans)event.planId='';}
        // Privacy signals are respected at the server as well as in the client.
        if(request.headers.get('DNT')==='1'||request.headers.get('Sec-GPC')==='1'||env.GROWTH_METRICS_DISABLED==='1')return response(null,204);
        // Authoritative bot filter: ignore crawlers and automated checks without writing a counter.
        if(automatedRequest(request))return response(null,204);
        if(!env.DB)fail(503,'Aggregate measurement is temporarily unavailable.');
        const now=clock(context),minute=Math.floor(now/60000);if(minute!==windowMinute){windowMinute=minute;windowCount=0;}
        if(++windowCount>MAX_PER_MINUTE)return response(null,204);
        await stmt(env.DB,'INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,1) ON CONFLICT(day,event,context,plan_id,detail) DO UPDATE SET count=count+1 WHERE count<?',day(now),event.event,event.context,event.planId,event.detail,MAX_BUCKET).run();
        return response(null,204);
      }
      if(request.method!=='GET')fail(405,'Use GET to read aggregate measurement.');
      await owner(env,context);
      if([...url.searchParams.keys()].some(key=>key!=='days'))fail(400,'Choose a supported date range.');
      const days=url.searchParams.has('days')?Number(url.searchParams.get('days')):30;
      if(!Number.isInteger(days)||days<1||days>RETENTION_DAYS)fail(400,'Choose between 1 and 90 days.');
      const now=clock(context),end=day(now),start=day(now-(days-1)*86400000);
      const rows=(await stmt(env.DB,'SELECT day,event,context,plan_id AS planId,detail,count FROM growth_daily_counts WHERE day>=? AND day<=? ORDER BY day DESC,event,context,plan_id,detail',start,end).all()).results||[];
      const totals=ALL_EVENTS.map(event=>({event,count:rows.filter(row=>row.event===event).reduce((sum,row)=>sum+Number(row.count),0)}));
      const result=response({period:{start,end,days},events:totals,rows,dimensions:{providers:PROVIDERS,schoolEmailActions:SCHOOL_EMAIL_ACTIONS,schoolInquiryActions:SCHOOL_INQUIRY_ACTIONS,alertUnsubscribeMethods:ALERT_UNSUBSCRIBE_METHODS,planEmailResults:PLAN_EMAIL_RESULTS,planEmailUnsubscribeMethods:PLAN_EMAIL_UNSUBSCRIBE_METHODS},methodology:{unit:'aggregate events',uniquePeopleMeasured:false,conversionRateMeasured:false,visitorIdentifiersStored:false,cookiesUsed:false,privateRecordsIncluded:false,retentionDays:RETENTION_DAYS,milestones:'The browser counts each milestone at most once per UTC day. Returns count on the day observed. Shared or cleared storage and other devices can affect these counts.',limits:'Counts exclude visitors who opt out or send browser privacy signals, and they ignore known bots, AI crawlers, missing User-Agent values and automated checks. Duplicate visits, blocked requests and rate limits affect totals. These are directional event counts, not unique students or linked conversion rates.'}});
      result.headers.set('Vary','Cookie');return result;
    }catch(error){return response({error:error instanceof Problem?error.message:'Aggregate measurement is temporarily unavailable.'},error instanceof Problem?error.status:503);}
  }
  /** Server-side counter for verified account actions. Same table, caps and kill switch; no identifiers. */
  async function record(env,value,context={}){
    if(!env?.DB||env.GROWTH_METRICS_DISABLED==='1')return false;
    const event=value?.event,where=value?.context,planId=value?.planId||'',detail=value?.detail||'';
    const contexts=event==='plan_email_requested'?['workspace','degree-plan','article']:event==='plan_email_unsubscribed'?['email']:event==='membership_paid'?['membership']:['workspace','email'];
    const details=event==='alert_unsubscribed'?ALERT_UNSUBSCRIBE_METHODS:event==='plan_email_requested'?PLAN_EMAIL_RESULTS:event==='plan_email_unsubscribed'?PLAN_EMAIL_UNSUBSCRIBE_METHODS:[''];
    if(!SERVER_EVENTS.includes(event)||!contexts.includes(where)||planId&&!PLAN_FORMAT.test(planId)||!details.includes(detail))return false;
    await stmt(env.DB,'INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,1) ON CONFLICT(day,event,context,plan_id,detail) DO UPDATE SET count=count+1 WHERE count<?',day(clock(context)),event,where,planId,detail,MAX_BUCKET).run();
    return true;
  }
  return{handle,prune,record,automatedAgent,automatedRequest};
})();
export async function handleGrowthMetrics(request,env,context={}){return DegreeGrowthMetrics.handle(request,env,context);}
export async function pruneGrowthMetrics(env,context={}){return DegreeGrowthMetrics.prune(env,context);}
export async function recordGrowthEvent(env,value,context={}){return DegreeGrowthMetrics.record(env,value,context);}
export function isAutomatedGrowthAgent(userAgent){return DegreeGrowthMetrics.automatedAgent(userAgent);}
export function isAutomatedGrowthRequest(request){return DegreeGrowthMetrics.automatedRequest(request);}

