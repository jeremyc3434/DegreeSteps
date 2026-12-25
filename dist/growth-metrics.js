/* First-party daily counters. No visitor IDs, cookies, private drafts or URLs are sent. */
(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeGrowth=api;}(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CHOICE='degreesteps-growth-choice-v1';
  // These anonymous counters never include answers, plan IDs, tokens or user details.
  const ASSESSMENT_EVENTS=['assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened'];
  const SAVE_EVENTS=['account_plan_saved','email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed'];
  // Content-link clicks are separate from starting a plan, saving a course, or using an estimate.
  const EDITORIAL_EVENTS=['editorial_planner_clicked','editorial_courses_clicked'];
  const MEMBERSHIP_EVENTS=['membership_checkout_started','clep_diagnostic_completed','clep_practice_attempted','clep_qualifying_ready','pla_packet_exported'];
  const EVENTS=['landing_view','plan_previewed','course_saved','plan_started','first_task_completed','finder_used','guided_started','guided_quiz_started','guided_results','plan_built','credits_worth_used','transfer_page_view','provider_click','school_email','share_link_copied','school_inquiry','plan_review_request',...ASSESSMENT_EVENTS,...SAVE_EVENTS,...MEMBERSHIP_EVENTS,...EDITORIAL_EVENTS];
  const CONTEXTS=['home','article','provider','school','degree-plan','workspace','transfer','homeschool','membership'];
  const HOMESCHOOL_EVENTS=['landing_view','finder_used','plan_started','plan_built','course_saved'];
  const PROVIDERS=['Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other'];
  const ACTIONS=['open','copy'],INQUIRY_ACTIONS=['submitted'];
  // Plan ids must be in the public plan library index. The index is read only when an event names a plan.
  const PLAN=/^[a-z0-9][a-z0-9-]{0,127}$/,PLAN_INDEX='/data/plan-library-index.json';
  let planIndex=null;
  function planIds(){
    if(!planIndex)planIndex=Promise.resolve().then(()=>root.fetch(PLAN_INDEX,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})).then(response=>response&&response.ok?response.json():null).then(data=>data&&data.plans&&typeof data.plans==='object'?new Set(Object.keys(data.plans)):null).catch(()=>null);
    return planIndex;
  }
  function send(payload){
    try{Promise.resolve(root.fetch('/api/growth/events',{method:'POST',headers:{'Content-Type':'application/json','X-Growth-Request':'1'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',keepalive:true})).catch(()=>{});}catch{/* Measurement never blocks a student action or retries a request. */}
  }
  const sent=new Set(),watched=new WeakSet();let memoryChoice=null;
  const signals=()=>root.navigator?.globalPrivacyControl===true||root.navigator?.doNotTrack==='1'||root.doNotTrack==='1';
  const internal=()=>/^\/(?:admin|coverage|growth|owner|plan-starter-review|student-test|ui-demo)\.html$/.test(root.location?.pathname||'');
  // Obvious automation never contributes student visitor counts. The server repeats this check.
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
  const automated=()=>root.navigator?.webdriver===true||automatedAgent(root.navigator?.userAgent);
  const skip=()=>internal()||automated();
  function enabled(){
    if(signals())return false;if(memoryChoice!==null)return memoryChoice;
    try{return root.localStorage?.getItem(CHOICE)!=='off';}catch{return false;}
  }
  function context(){
    const explicit=root.document?.body?.dataset?.growthContext;if(CONTEXTS.includes(explicit))return explicit;
    const path=root.location?.pathname||'/';
    if(path==='/')return'home';if(/^\/(?:membership|clep-prep|pla)\//.test(path))return'membership';if(/^\/transfer\//.test(path))return'transfer';if(/^\/(?:guides|blog)\//.test(path))return'article';if(/^\/credit-sources\//.test(path))return'provider';if(/^\/schools\//.test(path))return'school';if(/^\/degree-plans\//.test(path))return'degree-plan';
    return /\.html$/.test(path)?'workspace':'article';
  }
  // Ordered milestones are paired here, never by sending a device or student ID.
  // Keep one UTC day of flags and the first observed save day for exact-day returns.
  const DAILY='degreesteps-steps-v1', TIMER='degreesteps-entry-time-v1';
  const STEPS=['entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action','return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b'];
  function clearSteps(){
    try{if(root.localStorage.getItem(DAILY)!=null)root.localStorage.removeItem(DAILY);}catch{}
    try{if(root.sessionStorage.getItem(TIMER)!=null)root.sessionStorage.removeItem(TIMER);}catch{}
  }
  function milestone(kind){
    if(skip() || !root.fetch || !enabled() || context()==='homeschool')return;
    try{
      const storage=root.localStorage;
      const now=Date.now(),day=Math.floor(now/86400000);
      const raw=storage.getItem(DAILY);
      const prior=raw && raw.length<=1024 ? JSON.parse(raw) : null;
      if(prior && (!Number.isInteger(prior.day)||!Array.isArray(prior.flags)))return;
      const done=new Set(prior?.day===day?prior.flags.filter(key=>STEPS.includes(key)):[]);
      const today=[];
      const once=key=>{if(!done.has(key)){today.push(key);done.add(key);}};
      let saved=Number.isInteger(prior?.saved)&&prior.saved<=day&&prior.saved>=day-30?prior.saved:null;
      if(kind==='visit'){
        if(root.document?.visibilityState==='hidden')return;
        if(saved!==null && day-saved===7)once('return_7d');
        if(saved!==null && day-saved===30)once('return_30d');
        if(context()!=='workspace' && context()!=='homeschool' && !/^\/(privacy|terms)\//.test(root.location.pathname) && !done.has('entry_day')){
          once('entry_day');
          // Keep the visit clock in the first tab. Only a yes/no fact leaves the browser.
          try{root.sessionStorage.setItem(TIMER,String(now));}catch{}
        }
      }else if(kind==='search'){
        if(done.has('entry_day'))once('entry_to_search');
        once('search_day');
      }else if(kind==='worksheet'){
        if(done.has('search_day'))once('search_to_plan');
        if(done.has('entry_day')&&!done.has('plan_day')){
          try{
            const started=Number(root.sessionStorage.getItem(TIMER));
            if(Math.floor(started/86400000)===day && now>=started && now-started<=120000)once('fast_plan');
            root.sessionStorage.removeItem(TIMER);
          }catch{}
        }
        once('plan_day');
      }else if(kind==='signup'){
        if(done.has('plan_day'))once('plan_to_signup');
        once('signup_day');
      }else if(kind==='save'){
        if(done.has('signup_day'))once('signup_to_save');
        once('saved_day');
        if(saved===null)saved=day;
      }else if(kind==='variant'&&done.has('saved_day')){
        if(done.has('trial_next_a'))return 'a';
        if(done.has('trial_next_b'))return 'b';
        once(Math.random()<0.5?'trial_next_a':'trial_next_b');
      }else if((kind==='next'||kind==='plan-next')&&done.has('saved_day')){
        once('save_next_clicked');
        if(kind==='plan-next'){
          if(done.has('trial_next_a'))once('trial_action_a');
          if(done.has('trial_next_b'))once('trial_action_b');
        }
      }else if((kind==='course'||kind==='action')&&done.has('saved_day')){
        if(kind==='course')once('save_to_course');
        once('save_to_action');
      }
      if(!today.length){
        if(kind==='visit'&&prior && prior.day!==day && saved===null)storage.removeItem(DAILY);
        return;
      }
      storage.setItem(DAILY,JSON.stringify({day,flags:[...done],saved}));
      for(const event of today)send({event,context:'workspace'});
      if(kind==='variant')return done.has('trial_next_b')?'b':'a';
    }catch{/* A storage error never interferes with planning or starts an experiment. */}
  }
  function observeVisit(){
    if(!enabled()){clearSteps();return;}
    milestone('visit');
  }
  // track(event, context, planId) or track(event, context, {planId, provider, action}).
  function track(event,source=context(),dimensions){
    const dims=typeof dimensions==='string'?{planId:dimensions}:dimensions&&typeof dimensions==='object'?dimensions:{};
    const {planId,provider,action}=dims;
    if(skip()||!enabled()||!EVENTS.includes(event)||!CONTEXTS.includes(source)||planId!==undefined&&!(typeof planId==='string'&&PLAN.test(planId))||!root.fetch)return false;
    if((ASSESSMENT_EVENTS.includes(event)||SAVE_EVENTS.includes(event)||EDITORIAL_EVENTS.includes(event)) &&
       (planId!==undefined || Object.keys(dims).length>0 || Array.isArray(dims) ||
        (dimensions!==undefined && (!dimensions || typeof dimensions!=='object'))))return false;
    if(SAVE_EVENTS.includes(event)&&source!=='workspace')return false;
    if(EDITORIAL_EVENTS.includes(event)&&source!=='article')return false;
    if(source==='homeschool'&&(!HOMESCHOOL_EVENTS.includes(event)||planId!==undefined||provider!==undefined||action!==undefined))return false;
    if(event==='provider_click'?!PROVIDERS.includes(provider):provider!==undefined)return false;
    if(event==='school_email'?!ACTIONS.includes(action):event==='school_inquiry'?!INQUIRY_ACTIONS.includes(action):action!==undefined)return false;
    const key=event+'|'+source+'|'+(planId||'')+'|'+(provider||action||'');
    const first=!sent.has(key)&&sent.size<64;
    if(first)sent.add(key);
    const payload={event,context:source,...(planId?{planId}:{}),...(provider?{provider}:{}),...(action?{action}:{})};
    if(!planId){
      if(first)send(payload);
      // A second course save in this document can be the first after an account save.
      if(source!=='homeschool'){
        if(event==='account_plan_saved')milestone('save');
        if(event==='worksheet_ready')milestone('worksheet');
        if(event==='course_saved')milestone('course');
        if(event==='first_task_completed')milestone('action');
        if(event==='finder_used'||event==='assessment_results')milestone('search');
      }
      return first;
    }
    if(!first)return false;
    // An id outside the public index is never sent; without the index the event is counted without a plan.
    planIds().then(ids=>{if(skip()||!enabled())return;if(!ids){delete payload.planId;send(payload);}else if(ids.has(planId))send(payload);},()=>{});
    return true;
  }
  function controls(){
    root.document?.querySelectorAll?.('[data-growth-toggle]').forEach(input=>{input.checked=enabled();input.disabled=signals();});
    root.document?.querySelectorAll?.('[data-growth-status]').forEach(node=>{node.textContent=signals()?'Your browser privacy signal has turned off optional aggregate measurement.':enabled()?'Anonymous aggregate measurement is on for this browser.':'Optional aggregate measurement is off for this browser.';});
  }
  function setEnabled(value){
    if(typeof value!=='boolean')return enabled();memoryChoice=value;
    try{root.localStorage?.setItem(CHOICE,value?'on':'off');}catch{/* The current page still respects the choice when browser storage is unavailable. */}
    if(!enabled())clearSteps();
    controls();return enabled();
  }
  function preview(){
    if(root.document?.visibilityState==='hidden')return;
    root.document?.querySelectorAll?.('[data-growth-plan]').forEach(node=>{
      const id=node.dataset?.growthPlan;if(typeof id!=='string'||!PLAN.test(id)||node.hidden||watched.has(node))return;watched.add(node);
      if(typeof root.IntersectionObserver==='function'){
        const observer=new root.IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){track('plan_previewed','degree-plan',id);observer.disconnect();}},{threshold:0.05});observer.observe(node);
      }else{
        const rect=node.getBoundingClientRect?.();if(!rect||rect.bottom>0&&rect.top<(root.innerHeight||800))track('plan_previewed','degree-plan',id);
      }
    });
  }
  // Observe native content navigation after target handlers. Only the destination
  // category leaves this page; neither URL, query, plan, nor link text is recorded.
  function editorialClick(event){
    if(context()!=='article'||!/^\/(?:guides|blog)\/[^/]/.test(root.location?.pathname||'')||
       root.document?.visibilityState==='hidden'||event?.defaultPrevented||event?.isTrusted===false||
       event?.button!==undefined&&event.button!==0)return;
    const link=event?.target?.closest?.('main a[href]');
    if(!link||link.hasAttribute?.('download')||
       link.closest?.('#ds-savings,[data-savings-open],[hidden],[inert],[aria-disabled="true"]'))return;
    try{
      const origin=root.location?.origin,href=link.getAttribute('href');
      if(!origin||typeof href!=='string')return;
      const destination=new URL(href,origin+root.location.pathname);
      if(!['http:','https:'].includes(destination.protocol)||destination.origin!==origin||
         destination.username||destination.password)return;
      const eventName=['/start.html','/portal.html','/programs.html','/plan.html'].includes(destination.pathname)
        ?'editorial_planner_clicked':destination.pathname==='/courses.html'?'editorial_courses_clicked':null;
      if(eventName)track(eventName,'article');
    }catch{/* Optional measurement never blocks the link or changes its destination. */}
  }
  function init(){
    controls();
    root.document?.querySelectorAll?.('[data-growth-toggle]').forEach(input=>input.addEventListener('change',()=>setEnabled(input.checked)));
    if(skip())return;
    observeVisit();
    root.addEventListener?.('pageshow',observeVisit);
    root.addEventListener?.('storage',ev=>{if(ev.key===CHOICE||ev.key===null){memoryChoice=null;observeVisit();controls();}});
    if(context()!=='workspace')track('landing_view');if(context()==='transfer')track('transfer_page_view','transfer');preview();
    root.document?.addEventListener?.('visibilitychange',()=>{observeVisit();preview();});
    // Outbound provider links carry data-outbound-provider (see outbound.js). Only the fixed provider name is sent.
    root.document?.addEventListener?.('click',event=>{
      const link=event?.target?.closest?.('a[data-outbound-provider]');
      const next=event?.target?.closest?.('#degree-plan-save-dialog[open] [data-plan-save-next]')?.dataset?.planSaveNext;
      if(next)milestone(next==='plan'?'plan-next':'next');
      if(!link)return;
      const provider=link.getAttribute('data-outbound-provider');track('provider_click',context(),{provider:PROVIDERS.includes(provider)?provider:'other'});
    },true);
    root.document?.addEventListener?.('click',editorialClick);
  }
  root.addEventListener?.('DegreeSteps:growth',event=>{
    const detail=event?.detail;if(!detail||typeof detail!=='object'||Array.isArray(detail)||Object.keys(detail).some(key=>!['event','context','planId','provider','action'].includes(key)))return;
    const dims={};for(const key of ['planId','provider','action'])if(detail[key]!==undefined)dims[key]=detail[key];
    track(detail.event,detail.context===undefined?context():detail.context,dims);
  });
  if(root.document){if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();}
  return Object.freeze({track,context,milestone,nextStepVariant:()=>milestone('variant')||'a',isEnabled:enabled,setEnabled,choiceKey:CHOICE,events:EVENTS,providers:PROVIDERS});
}));

