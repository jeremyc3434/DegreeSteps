'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('dist/growth-metrics.js','utf8'),choice='degreesteps-growth-choice-v1';
const BROWSER_UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({path='/',growthContext,dnt='0',gpc=false,storedChoice,blockedStorage=false,visibility='visible',plans=[],failFetch=false,planIndex=['liberty-business-residential','tesu-bsba-accounting'],userAgent=BROWSER_UA,webdriver=false}={}){
 const calls=[],reads=[],writes=[],handlers=new Map(),observers=[],indexReads=[];
 const toggle={checked:false,disabled:false,addEventListener(name,fn){this.handler=fn;}},status={textContent:''};
 const document={readyState:'complete',visibilityState:visibility,body:{dataset:{growthContext}},querySelectorAll(selector){return selector==='[data-growth-toggle]'?[toggle]:selector==='[data-growth-status]'?[status]:selector==='[data-growth-plan]'?plans:[];},addEventListener(name,fn){const key='document:'+name,prior=handlers.get(key);handlers.set(key,prior?event=>{prior(event);fn(event);}:fn);}};
 Object.defineProperty(document,'referrer',{get(){throw Error('Referrer must never be read');}});Object.defineProperty(document,'cookie',{get(){throw Error('Cookies must never be read');}});
 const location={pathname:path,origin:'https://degreesteps.example'};Object.defineProperty(location,'search',{get(){throw Error('Private query values must never be read');}});
 const context={document,location,URL,navigator:{doNotTrack:dnt,globalPrivacyControl:gpc,userAgent,webdriver},localStorage:{getItem(key){reads.push(key);if(blockedStorage)throw Error('Unavailable');return key===choice?storedChoice:JSON.stringify({transcript:'PRIVATE STUDENT TRANSCRIPT'});},setItem(key,value){writes.push([key,value]);}},fetch(url,options){if(failFetch)throw Error('Offline');if(url==='/data/plan-library-index.json'){indexReads.push(options);return planIndex?Promise.resolve({ok:true,json:async()=>({plans:Object.fromEntries(planIndex.map(id=>[id,{}]))})}):Promise.reject(Error('Unavailable'));}calls.push({url,options,payload:JSON.parse(options.body)});return Promise.resolve({status:204});},addEventListener(name,fn){handlers.set(name,fn);},IntersectionObserver:class{constructor(callback){this.callback=callback;observers.push(this);}observe(node){this.node=node;}disconnect(){this.disconnected=true;}}};context.window=context;context.globalThis=context;vm.createContext(context);vm.runInContext(code,context);
 return{api:context.DegreeGrowth,calls,reads,writes,document,handlers,observers,toggle,status,indexReads,dispatch(detail){handlers.get('DegreeSteps:growth')?.({detail});},click(target,options={}){handlers.get('document:click')?.({target,...options});}};
}

test('public page measurement sends only bounded event facts without identifiers, private storage or query/referrer access',()=>{
 const f=fixture({path:'/blog/old-credits/'});assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].payload,{event:'landing_view',context:'article'});assert.equal(f.calls[0].url,'/api/growth/events');assert.equal(f.calls[0].options.credentials,'omit');assert.equal(f.calls[0].options.referrerPolicy,'no-referrer');assert.equal(f.calls[0].options.redirect,'error');assert.equal(f.calls[0].options.headers['X-Growth-Request'],'1');assert(f.reads.every(key=>key===choice||key==='degreesteps-steps-v1'));assert.deepEqual(f.writes,[]);
 assert.equal(f.api.track('landing_view','article'),false);assert.equal(f.calls.length,1);
});

test('homeschool guide and planner counters send no plan or other dimensions',()=>{
 const guide=fixture({path:'/high-school/homeschool-dual-enrollment/',growthContext:'homeschool'});
 assert.deepEqual(guide.calls.map(c=>c.payload),[{event:'landing_view',context:'homeschool'}]);
 const planner=fixture({path:'/start.html'});
 planner.dispatch({event:'finder_used',context:'homeschool'});
 planner.dispatch({event:'plan_built',context:'homeschool',planId:'liberty-business-residential'});
 planner.dispatch({event:'course_saved',context:'homeschool',planId:'liberty-business-residential'});
 planner.dispatch({event:'course_saved',context:'homeschool'});
 planner.dispatch({event:'course_saved',context:'homeschool'});
 planner.dispatch({event:'plan_built',context:'homeschool'});
 assert.deepEqual(planner.calls.map(c=>c.payload),[{event:'finder_used',context:'homeschool'},{event:'course_saved',context:'homeschool'},{event:'plan_built',context:'homeschool'}]);
 assert.deepEqual(planner.indexReads,[]);
});

test('DNT, GPC, a saved opt-out and inaccessible storage prevent optional measurement',()=>{
 for(const options of[{dnt:'1'},{gpc:true},{storedChoice:'off'},{blockedStorage:true}]){
  const f=fixture(options);assert.equal(f.calls.length,0);assert.equal(f.api.isEnabled(),false);assert.equal(f.api.track('course_saved','workspace'),false);
 }
 const f=fixture({gpc:true});assert.equal(f.api.setEnabled(true),false);assert.equal(f.toggle.disabled,true);assert.match(f.status.textContent,/browser privacy signal/);
});

test('the privacy control changes only its anonymous measurement preference and never uploads existing student records',()=>{
 const f=fixture({storedChoice:'off'});assert.equal(f.calls.length,0);assert.equal(f.api.setEnabled(true),true);assert.deepEqual(f.writes,[[choice,'on']]);
 f.dispatch({event:'course_saved',context:'workspace'});assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].payload,{event:'course_saved',context:'workspace'});
 assert.equal(f.api.setEnabled(false),false);assert.deepEqual(f.writes[1],[choice,'off']);f.dispatch({event:'account_plan_saved',context:'workspace'});assert.equal(f.calls.length,1);
});

test('actual visible public plans produce one preview event, while a hidden tab, malformed id or plan outside the public index does not',async()=>{
 const plan={dataset:{growthPlan:'liberty-business-residential'},hidden:false},malformed={dataset:{growthPlan:'Private draft/1'},hidden:false},unknown={dataset:{growthPlan:'private-draft-id'},hidden:false};
 const f=fixture({path:'/degree-plans/liberty-business-residential/',visibility:'hidden',plans:[plan,malformed,unknown]});assert.equal(f.observers.length,0);assert.equal(f.calls.filter(c=>c.payload.event==='plan_previewed').length,0);
 f.document.visibilityState='visible';f.handlers.get('document:visibilitychange')();assert.equal(f.observers.length,2);f.observers[0].callback([{isIntersecting:false}]);assert.equal(f.calls.length,1);f.observers[0].callback([{isIntersecting:true}]);f.observers[1].callback([{isIntersecting:true}]);await settle();assert.equal(f.calls.length,2);assert.equal(f.calls[1].payload.planId,'liberty-business-residential');assert.equal(f.observers[0].disconnected,true);
 assert.equal(f.indexReads.length,1,'The public plan index is read once, only because a plan was named');assert.equal(f.indexReads[0].credentials,'omit');
 f.handlers.get('document:visibilitychange')();assert.equal(f.observers.length,2);assert.equal(f.calls.length,2);
});

test('pages without a plan never read the plan index, and an unreadable index keeps the event without its plan',async()=>{
 const f=fixture({path:'/guides/x/'});f.dispatch({event:'finder_used',context:'workspace'});await settle();assert.equal(f.indexReads.length,0);
 const offline=fixture({path:'/plan.html',planIndex:null});offline.dispatch({event:'plan_built',context:'workspace',planId:'liberty-business-residential'});await settle();assert.deepEqual(offline.calls.map(c=>c.payload),[{event:'plan_built',context:'workspace'}]);
});

test('funnel v2 events send only fixed details: an allowlisted provider for provider_click and open/copy for school_email',async()=>{
 const f=fixture({path:'/plan.html'});
 for(const event of['finder_used','guided_started','guided_results','credits_worth_used','share_link_copied'])assert.equal(f.api.track(event,'workspace'),true,event);
 assert(f.api.events.includes('guided_quiz_started'),'the quiz opening is an allowed browser event');
 assert.equal(f.api.track('plan_built','workspace',{planId:'tesu-bsba-accounting'}),true);
 assert.equal(f.api.track('provider_click','workspace',{provider:'Sophia'}),true);assert.equal(f.api.track('provider_click','workspace',{provider:'sophia.org/course?ref=x'}),false);assert.equal(f.api.track('provider_click','workspace'),false);
 assert.equal(f.api.track('school_email','workspace',{action:'open'}),true);assert.equal(f.api.track('school_email','workspace',{action:'copy'}),true);assert.equal(f.api.track('school_email','workspace',{action:'send'}),false);assert.equal(f.api.track('school_email','workspace'),false);
 assert.equal(f.api.track('finder_used','workspace',{provider:'Sophia'}),false);assert.equal(f.api.track('guided_started','workspace',{action:'open'}),false);
 f.dispatch({event:'school_email',context:'workspace',action:'copy',email:'student@example.com'});
 await settle();
 assert.deepEqual(f.calls.map(c=>c.payload),[{event:'finder_used',context:'workspace'},{event:'guided_started',context:'workspace'},{event:'guided_results',context:'workspace'},{event:'credits_worth_used',context:'workspace'},{event:'share_link_copied',context:'workspace'},{event:'provider_click',context:'workspace',provider:'Sophia'},{event:'school_email',context:'workspace',action:'open'},{event:'school_email',context:'workspace',action:'copy'},{event:'plan_built',context:'workspace',planId:'tesu-bsba-accounting'}]);
 assert(f.calls.every(c=>c.options.keepalive===true&&c.options.credentials==='omit'));
});

test('clicks on outbound provider links count the fixed provider name only, and transfer pages count a transfer view',()=>{
 const f=fixture({path:'/transfer/sophia/eng-101/'});assert.deepEqual(f.calls.map(c=>c.payload),[{event:'landing_view',context:'transfer'},{event:'transfer_page_view',context:'transfer'}]);
 const link=attr=>({closest:selector=>selector==='a[data-outbound-provider]'?{getAttribute:name=>name==='data-outbound-provider'?attr:null,href:'https://sophia.org/private?student=1'}:null});
 f.click(link('Sophia'));f.click(link('Sophia'));f.click(link('Unlisted Academy'));f.click({closest:()=>null});
 assert.deepEqual(f.calls.slice(2).map(c=>c.payload),[{event:'provider_click',context:'transfer',provider:'Sophia'},{event:'provider_click',context:'transfer',provider:'other'}]);
 assert(!JSON.stringify(f.calls).includes('student=1'));
});

test('action hooks accept only known public facts, deduplicate in memory, and never retry a failed request',()=>{
 const f=fixture({path:'/plan.html'});assert.equal(f.calls.length,0);
 f.dispatch({event:'account_plan_saved',context:'workspace',email:'student@example.com'});f.dispatch({event:'course_saved',context:'workspace',planId:'private-transcript'});assert.equal(f.calls.length,0);
 f.dispatch({event:'account_plan_saved',context:'workspace'});f.dispatch({event:'account_plan_saved',context:'workspace'});assert.equal(f.calls.length,1);
 assert.equal(f.api.track('unknown','workspace'),false);assert.equal(f.api.track('plan_started','https://private.example'),false);
 const offline=fixture({path:'/plan.html',failFetch:true});assert.equal(offline.api.track('plan_started','workspace'),true);assert.equal(offline.api.track('plan_started','workspace'),false);
});

test('revenue-feature events: school_inquiry sends only action submitted, plan_review_request sends no detail',()=>{
 const f=fixture({path:'/plan.html'});f.calls.length=0;
 assert.equal(f.api.track('school_inquiry','workspace',{action:'open'}),false);assert.equal(f.api.track('school_inquiry','workspace'),false);
 assert.equal(f.api.track('plan_review_request','article',{action:'submitted'}),false);
 assert.equal(f.api.track('school_inquiry','workspace',{action:'submitted'}),true);assert.equal(f.api.track('plan_review_request','article'),true);
 assert.deepEqual(f.calls.map(call=>call.payload),[{event:'school_inquiry',context:'workspace',action:'submitted'},{event:'plan_review_request',context:'article'}]);
});

const estimateCounters=['assessment_started','assessment_results','assessment_plan_selected','assessment_no_match',
 'assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened'];
const workspaceCounters=['account_plan_saved','email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started',
 'save_dismissed','save_failed'];

test('estimate, save and email actions record a single coarse event without transmitted identifiers or answers',async()=>{
 const f=fixture({path:'/plan.html'});
 for(const event of [...estimateCounters,...workspaceCounters]){
  f.dispatch({event,context:'workspace',planId:'liberty-business-residential'});
  f.dispatch({event,context:'workspace',action:'open'});
  f.dispatch({event,context:'workspace',token:'synthetic-secret'});
  f.dispatch({event,context:'workspace',credits:45});
  f.dispatch({event,context:'workspace',provider:'Sophia'});
  for(const invalid of [{degree:'Business'},{planId:'liberty-business-residential'},{action:'open'},null,[],true]){
   assert.equal(f.api.track(event,'workspace',invalid),false);
  }
  f.dispatch({event,context:'homeschool'});
  f.dispatch({event,context:'workspace'});
  f.dispatch({event,context:'workspace'});
 }
 await settle();
 assert.deepEqual(f.calls.map(call=>call.payload),[...estimateCounters,...workspaceCounters].map(event=>({event,context:'workspace'})));
 assert.equal(f.indexReads.length,0);
 assert.deepEqual(f.writes,[]);
 for(const call of f.calls){
  assert.equal(call.options.credentials,'omit');
  assert.equal(call.options.referrerPolicy,'no-referrer');
  assert.equal(call.options.keepalive,true);
 }
 const publicPage=fixture({path:'/schools/example/'});
 publicPage.dispatch({event:'assessment_started'});
 for(const event of workspaceCounters)publicPage.dispatch({event});
 assert.deepEqual(publicPage.calls.map(call=>call.payload),[{event:'landing_view',context:'school'},{event:'assessment_started',context:'school'}]);
});

test('privacy controls, internal tools and owner pages suppress all conversion counters',()=>{
 for(const options of [
  {dnt:'1'},{gpc:true},{storedChoice:'off'},{blockedStorage:true},
  ...['owner','admin','growth','coverage','plan-starter-review','ui-demo','student-test'].map(page=>({path:'/'+page+'.html'}))
 ]){
  const f=fixture({path:'/plan.html',...options});
  for(const event of estimateCounters)f.dispatch({event,context:'article'});
  for(const event of workspaceCounters)f.dispatch({event,context:'workspace'});
  assert.equal(f.api.track('save_requested','workspace'),false);
  assert.equal(f.calls.length,0);
 }
 const f=fixture({path:'/plan.html'});
 f.dispatch({event:'plan_built',context:'workspace',planId:'liberty-business-residential'});
 f.api.setEnabled(false);
 return settle().then(()=>assert.equal(f.calls.length,0,'Opting out cancels a pending plan-index lookup before reporting'));
});

function journey(){
 const day=86400000,clock={now:day*20818+123};
 function storage(){
  const items=new Map();
  return {getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k),items};
 }
 const localStorage=storage(),sessionStorage=storage(),events=[];
 const visit=(pathname,opts={})=>{
  const handlers={};
  const context={
   localStorage,sessionStorage,Date:{now:()=>clock.now},Math:{floor:Math.floor,random:()=>opts.random??0.8},
   location:{pathname},navigator:{globalPrivacyControl:opts.gpc,userAgent:opts.userAgent||BROWSER_UA,webdriver:opts.webdriver===true},
   document:{readyState:'complete',visibilityState:opts.hidden?'hidden':'visible',addEventListener:(k,fn)=>{const prior=handlers[k];handlers[k]=prior?event=>{prior(event);fn(event);}:fn;}},
   addEventListener:(k,fn)=>{handlers[k]=fn;},
   fetch:(url,init)=>{
    events.push({body:JSON.parse(init.body),url,credentials:init.credentials,referrer:init.referrerPolicy});
    return Promise.resolve({status:204});
   }
  };
  vm.runInNewContext(code,context);
  return {api:context.DegreeGrowth,handlers};
 };
 const facts=()=>events.map(x=>x.body.event).filter(key=>!['landing_view','account_plan_saved','worksheet_ready','course_saved','assessment_results'].includes(key));
 return {visit,clock,day,events,localStorage,sessionStorage,facts};
}
test('ordered actions span page loads, count only once and never transmit identifiers, timers, answers or plan contents',()=>{
 const {visit,clock,events,localStorage,sessionStorage,facts}=journey();
 const home=visit('/');
 home.api.track('assessment_results','home');
 clock.now+=120000;
 const plan=visit('/plan.html');
 plan.api.track('course_saved','workspace');
 plan.api.track('worksheet_ready','workspace');
 plan.api.milestone('signup');
 plan.api.track('account_plan_saved','workspace');
 assert.equal(plan.api.nextStepVariant(),'b');
 const next=visit('/plan.html',{random:0.1});
 assert.equal(next.api.nextStepVariant(),'b');
 next.handlers.click({target:{closest:s=>s.includes('plan-save-next')?{dataset:{planSaveNext:'plan'}}:null}});
 next.api.milestone('course');
 next.api.milestone('action');
 next.api.track('worksheet_ready','workspace');
 next.api.milestone('save');
 assert.deepEqual(facts(),['entry_day','entry_to_search','search_day','search_to_plan','fast_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','trial_next_b','save_next_clicked','trial_action_b','save_to_course','save_to_action']);
 for(const e of events){
  assert.deepEqual(Object.keys(e.body).sort(),['context','event']);
  assert.equal(e.url,'/api/growth/events');
  assert.equal(e.credentials,'omit');
  assert.equal(e.referrer,'no-referrer');
  if(facts().includes(e.body.event))assert.equal(e.body.context,'workspace');
 }
 assert.deepEqual([...localStorage.items.keys()],['degreesteps-steps-v1']);
 assert.equal(sessionStorage.items.size,0);
 assert.deepEqual(Object.keys(JSON.parse(localStorage.items.get('degreesteps-steps-v1'))).sort(),['day','flags','saved']);
});
test('later steps never backfill pairs, false successes, or a click from another button',()=>{
 const {visit,clock,facts}=journey();
 const p=visit('/plan.html',{random:0.2});
 p.api.milestone('action');
 p.api.milestone('save');
 assert.equal(p.api.nextStepVariant(),'a');
 p.api.milestone('next');
 p.api.milestone('signup');
 p.api.milestone('search');
 visit('/blog/');
 clock.now+=120001;
 p.api.milestone('worksheet');
 assert.deepEqual(facts(),['saved_day','trial_next_a','save_next_clicked','signup_day','search_day','entry_day','search_to_plan','plan_day']);
 p.api.milestone('plan-next');
 assert.equal(facts().at(-1),'trial_action_a');
});
test('return counts use visible visits exactly 7 and 30 UTC days from first observed save, then discard expired flags',()=>{
 const {visit,clock,day,facts,localStorage}=journey();
 visit('/account.html').api.milestone('save');
 const start=clock.now;
 for(const n of [1,6,7,8,29,30,31]){
  clock.now=start+day*n;
  visit('/plan.html',{hidden:true});
  visit('/growth.html');
  if(n===7||n===30)assert(!facts().includes('return_'+n+'d'));
  const page=visit('/week.html');
  page.handlers.pageshow();
  if(n===6)page.api.milestone('save');
 }
 assert.deepEqual(facts(),['saved_day','saved_day','return_7d','return_30d']);
 assert.equal(localStorage.items.size,0);
});
test('privacy changes erase the local clock and steps, including settings from another tab',()=>{
 const {visit,events,localStorage,sessionStorage}=journey();
 const home=visit('/');
 home.api.milestone('search');
 const count=events.length;
 localStorage.setItem(choice,'off');
 home.handlers.storage({key:choice});
 assert.equal(home.api.nextStepVariant(),'a');
 home.api.milestone('save');
 assert.equal(sessionStorage.items.size,0);
 assert.deepEqual([...localStorage.items.keys()],[choice]);
 home.api.setEnabled(true);
 visit('/',{gpc:true}).api.milestone('search');
 assert.equal(events.length,count);
});

test('obvious automation never fires growth beacons, while real desktop, mobile and in-app browsers still count',()=>{
 const blocked=[
  {webdriver:true},
  {userAgent:''},
  {userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36'},
  {userAgent:'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)'},
  {userAgent:'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)'},
  {userAgent:'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)'},
  {userAgent:'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'},
  {userAgent:'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'},
  {userAgent:'curl/8.5.0'},
  {userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Playwright/1.49.0'}
 ];
 for(const options of blocked){
  const f=fixture({path:'/blog/old-credits/',...options});
  assert.equal(f.calls.length,0,JSON.stringify(options));
  assert.equal(f.api.track('course_saved','workspace'),false);
  f.dispatch({event:'finder_used',context:'workspace'});
  assert.equal(f.calls.length,0);
 }
 const humans=[
  BROWSER_UA,
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0.0;]',
  'Mozilla/5.0 (Linux; Android 13; CUBOT_NOTE_20) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.51 Safari/537.36'
 ];
 for(const userAgent of humans){
  const f=fixture({path:'/',userAgent});
  assert.deepEqual(f.calls.map(call=>call.payload),[{event:'landing_view',context:'home'}],userAgent);
 }
 const admin=fixture({path:'/admin.html'});assert.equal(admin.calls.length,0);
 const owner=fixture({path:'/owner.html'});assert.equal(owner.calls.length,0);
});

test('a second course on the same page can be the first after an account save',()=>{
 const {visit,facts,events}=journey();
 const {api}=visit('/courses.html');
 assert(api.track('course_saved','workspace'));
 api.track('account_plan_saved','workspace');
 assert.equal(api.track('course_saved','workspace'),false);
 assert.deepEqual(facts(),['saved_day','save_to_course','save_to_action']);
 assert.equal(events.filter(r=>r.body.event==='course_saved').length,1);
});

const editorialEvents=['editorial_planner_clicked','editorial_courses_clicked'];
function editorialTarget(href,{main=true,download=false,excluded=false}={}){
 const link={getAttribute:name=>name==='href'?href:null,hasAttribute:name=>name==='download'&&download,
  closest:selector=>selector==='#ds-savings,[data-savings-open],[hidden],[inert],[aria-disabled="true"]'&&excluded?{}:null};
 Object.defineProperty(link,'href',{get(){throw Error('The resolved URL must not be read');}});
 return{closest:selector=>selector==='main a[href]'&&main?link:null};
}
test('article next-step clicks count navigation categories without URLs, identities or existing milestones',()=>{
 const f=fixture({path:'/guides/synthetic-guide/',growthContext:'article'}),initialWrites=f.writes.length;
 f.click(editorialTarget('/start.html?plan=synthetic-plan&token=synthetic-secret#private'),{isTrusted:true,button:0});
 f.click(editorialTarget('/portal.html'),{isTrusted:true,button:0});
 f.click(editorialTarget('/plan.html'),{isTrusted:true,button:0});
 f.click(editorialTarget('/courses.html?search=synthetic-private-value'),{isTrusted:true,button:0,ctrlKey:true});
 f.click(editorialTarget('/courses.html'),{isTrusted:true,button:0});
 assert.deepEqual(f.calls.map(call=>call.payload),[
  {event:'landing_view',context:'article'},
  {event:'editorial_planner_clicked',context:'article'},
  {event:'editorial_courses_clicked',context:'article'}
 ]);
 assert.equal(f.writes.length,initialWrites,'clicks introduce no storage');
 assert.equal(f.indexReads.length,0);
 assert(f.reads.every(key=>key===choice||key==='degreesteps-steps-v1'));
 assert(!JSON.stringify(f.calls).includes('synthetic-secret'));
 assert(!JSON.stringify(f.calls).includes('synthetic-private-value'));
 assert(f.calls.every(call=>call.options.keepalive&&call.options.credentials==='omit'&&call.options.referrerPolicy==='no-referrer'));
});
test('all supported planner routes use the same click event, including native keyboard activation',()=>{
 for(const href of ['/start.html','/portal.html','/programs.html','/plan.html','https://degreesteps.example/start.html','../../start.html']){
  const f=fixture({path:'/blog/synthetic-post/'});
  f.click(editorialTarget(href),{isTrusted:true,button:0,detail:0});
  assert.deepEqual(f.calls.at(-1).payload,{event:'editorial_planner_clicked',context:'article'},href);
 }
});
test('navigation measurement excludes non-content, external, intercepted, disabled and non-user clicks',()=>{
 for(const [href,link,event]of[
  ['/start.html',{main:false},{}],['/courses.html',{download:true},{}],
  ['/start.html',{excluded:true},{}],['/courses.html',{excluded:true},{}],
  ['https://outside.example/start.html',{},{}],['https://person:secret@degreesteps.example/start.html',{},{}],
  ['javascript:alert(1)',{},{}],['/account.html',{},{}],['/my-courses.html',{},{}],
  ['/import-courses.html',{},{}],['/credit-matcher/',{},{}],['/start.html.extra',{},{}],
  ['/start.html',{}, {defaultPrevented:true}],['/start.html',{}, {isTrusted:false}],
  ['/start.html',{}, {button:2}],['/courses.html',{}, {button:1}]
 ]){
  const f=fixture({path:'/guides/synthetic/'});
  f.click(editorialTarget(href,link),{isTrusted:true,button:0,...event});
  assert.equal(f.calls.length,1,href+JSON.stringify({link,event}));
 }
 for(const options of[
  {path:'/plan.html'},{path:'/schools/synthetic/'},{path:'/research/synthetic/'},
  {path:'/guides/',growthContext:'home'},{path:'/guides/synthetic/',growthContext:'homeschool'},
  {path:'/blog/synthetic/',visibility:'hidden'}
 ]){
  const f=fixture(options),before=f.calls.length;f.click(editorialTarget('/start.html'),{isTrusted:true,button:0});assert.equal(f.calls.length,before);
 }
});
test('editorial clicks inherit privacy, bot and failure guards without changing destinations',()=>{
 for(const options of[{dnt:'1'},{gpc:true},{storedChoice:'off'},{blockedStorage:true},{webdriver:true},{userAgent:'Googlebot/2.1'}]){
  const f=fixture({path:'/blog/synthetic/',...options});f.click(editorialTarget('/courses.html'),{isTrusted:true,button:0});assert.equal(f.calls.length,0);
 }
 const f=fixture({path:'/blog/synthetic/',failFetch:true});
 assert.doesNotThrow(()=>f.click(editorialTarget('/start.html'),{isTrusted:true,button:0,preventDefault(){throw Error('Never cancel navigation');}}));
 const toggled=fixture({path:'/blog/synthetic/'});toggled.api.setEnabled(false);
 const before=toggled.calls.length;toggled.click(editorialTarget('/start.html'),{isTrusted:true,button:0});assert.equal(toggled.calls.length,before);
});
test('editorial event hooks accept article context only and refuse all dimensions',()=>{
 for(const event of editorialEvents){
  const f=fixture({path:'/blog/synthetic/'});
  for(const dims of [{planId:'liberty-business-residential'},{provider:'Sophia'},{action:'open'},[],null,'synthetic-plan',{url:'/private'}])assert.equal(f.api.track(event,'article',dims),false);
  for(const context of ['home','workspace','school','homeschool'])assert.equal(f.api.track(event,context),false);
  assert.equal(f.api.track(event,'article'),true);
  assert.deepEqual(f.calls.at(-1).payload,{event,context:'article'});
  f.dispatch({event,context:'article',url:'https://private.example'});
  assert.equal(f.calls.filter(call=>call.payload.event===event).length,1);
 }
});

