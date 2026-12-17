/* Synthetic account and shell journeys: personalization never uploads a draft. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Return=require('./dist/account-return.js');
const accountSource=fs.readFileSync('dist/account.js','utf8'),shellSource=fs.readFileSync('dist/app-shell.js','utf8');
function accountFixture({draft=null,search='',signedIn=true,recovery=false,configured=true,items=[],link=null}={}){
 const calls=[],redirects=[],growth=[],nodes=new Map(),events={},store=new Map(),openFocus=[];
 const confirm={scrollIntoView:()=>openFocus.push('scroll'),focus:()=>openFocus.push('focus')};
 if(draft)store.set('degreepath-guide-v3',JSON.stringify(draft));
 for(const id of ['account-content','account-status','account-error'])nodes.set(id,{innerHTML:'',textContent:'',hidden:false,querySelector(selector){return selector==='[data-confirm-open]'&&this.innerHTML.includes('data-confirm-open=')?confirm:null;}});
 const account={
  DRAFT_KEY:'degreepath-guide-v3',
  deviceDraft:()=>store.has('degreepath-guide-v3')?JSON.parse(store.get('degreepath-guide-v3')):null,
  linkedPlan:()=>link,
  async auth(path){calls.push({kind:'auth',path});return{configured,providers:['email','google'],recovery};},
  async session(){return{user:signedIn?{id:'synthetic-student',alias:'Student',displayName:'Alex'}:null};},
  async api(path,options={}){calls.push({kind:'api',path,...options});return{items,available:false};},
  async uploadDraft(){throw Error('Welcome must not upload private work.');},
  clearLink(){store.delete('degreepath-account-link-v1');}
 };
 const context={window:null,document:{getElementById:id=>nodes.get(id),addEventListener:(name,fn)=>{events[name]=fn;}},DegreeAccount:account,DegreeAccountReturn:Return,
  location:{origin:'https://degreesteps.test',pathname:'/account.html',search,hash:'',assign:path=>redirects.push(path)},
  sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},localStorage:{getItem:key=>store.get(key)||null,removeItem:key=>store.delete(key)},
  history:{replaceState(){}},URLSearchParams,URL,Date,console,setTimeout,requestAnimationFrame:fn=>fn()};
 context.CustomEvent=class{constructor(type,{detail}){this.type=type;this.detail=detail;}};
 context.dispatchEvent=event=>{if(event.type==='DegreeSteps:growth')growth.push(JSON.parse(JSON.stringify(event.detail)));};
 context.FormData=class{constructor(form){return form.fields;}};
 const milestones=[];
 context.DegreeGrowth={milestone:key=>milestones.push(key)};
 context.window=context;vm.runInNewContext(accountSource,context,{filename:'account.js'});
 const flush=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
 return{calls,redirects,store,flush,openFocus,account,growth,milestones,
 async save({consent=true,update=false}={}){
  const fields=new Map([['title','Private title']]);
  if(consent)fields.set('consent','on');
  events.submit({target:{id:'account-save-form',fields,querySelector(){return null;}},submitter:{value:update?'update':'new'},preventDefault(){}});
  await flush();
 },async openSaved(id){events.click({target:{closest:()=>({dataset:{openPlan:id}})}});await flush();},html:()=>nodes.get('account-content').innerHTML,async click(action){const button={dataset:{action}};events.click({target:{closest:()=>button}});await flush();}};
}
test('only an authenticated confirmation records the signup milestone',async()=>{
 for(const [search,signedIn,expected] of [['?auth=confirmed',true,['signup']],['?auth=confirmed',false,[]],['?mode=signup',true,[]],['',true,[]]]){
   const f=accountFixture({search,signedIn});await f.flush();
   assert.deepEqual(f.milestones,expected);
 }
});
test('new students can search, upload, or take the quiz without an extra setup page or empty save forms',async()=>{
 for(const draft of [null,{version:3,profile:{},learning:[],journey:{step:'start'}},{version:3,profile:{degree:'Example'},selectedPathwayId:'example',sheet:{isExample:true},learning:[]}]){
  const f=accountFixture({draft});await f.flush();
  assert.match(f.html(),/<h1>Hello, Alex[.]<[/]h1>/);
  assert.match(f.html(),/action="start.html" method="get"/);
  assert.match(f.html(),/name="q" type="search"/);
  assert.match(f.html(),/data-account-next-step>Show my options/);
  assert.match(f.html(),/href="import-courses.html[?]from=degrees"/);
  assert.match(f.html(),/href="start.html[?]step=quiz"/);
  assert.doesNotMatch(f.html(),/account-save-form|My saved plans|view=setup/);
  assert.match(f.html(),/href="portal.html[?]view=preferences">My preferences/);
  assert.deepEqual(f.redirects,[]);assert.equal(f.calls.filter(call=>call.method).length,0);
  assert.equal(f.store.size,draft?1:0);
 }
});
test('a selected worksheet takes precedence over intake, prior courses, and saved account copies',async()=>{
 for(const profileCompleted of [true,false]){
  const draft={version:3,selectedPathwayId:'liberty-criminal-justice-online',profile:{school:'Liberty University',degree:'Criminal Justice'},learning:[{id:'original'}],journey:{completed:true,profileCompleted},sheet:{notes:{private:'Keep this note'}}};
  const f=accountFixture({draft,items:[{id:'old',title:'Other degree',updatedAt:2}]});await f.flush();
  assert.match(f.html(),/data-account-next-step href="plan.html">Continue my plan/);
  assert.match(f.html(),/Criminal Justice/);assert.match(f.html(),/My saved plans/);
  assert.doesNotMatch(f.html(),/Keep this note|value="update"|view=setup/);
  assert.equal(f.html().match(/data-account-next-step/g).length,1);
  assert.deepEqual(JSON.parse(f.store.get('degreepath-guide-v3')),draft);
  assert.equal(f.calls.filter(call=>call.method).length,0);assert.deepEqual(f.redirects,[]);
 }
});
test('course collections go straight to matches and unfinished recommendations resume in the portal',async()=>{
 for(const journey of [{intakeCompleted:true},{profileCompleted:true,profileVersion:1},{}]){
  const draft={version:3,profile:{},learning:[],journey};
  const courses={...draft,learning:[{id:'original',title:'Private completed course'}]};
  const f=accountFixture({draft:courses});await f.flush();
  assert.match(f.html(),/data-account-next-step href="start.html[?]sort=fit&amp;fit=1">See matching degrees/);
  assert.doesNotMatch(f.html(),/Private completed course/);
  assert.deepEqual(JSON.parse(f.store.get('degreepath-guide-v3')),courses);
  if(journey.profileCompleted||journey.intakeCompleted){
   const g=accountFixture({draft});await g.flush();
   assert.match(g.html(),/data-account-next-step href="portal.html">Continue planning/);
  }
 }
});
test('returning on another device leads with the latest saved plan without silently opening or uploading it',async()=>{
 const f=accountFixture({items:[{id:'older-plan',title:'Old goal',updatedAt:1},{id:'latest-plan',title:'My business degree',updatedAt:2}]});await f.flush();
 assert.match(f.html(),/data-account-next-step data-open-plan="latest-plan">Open saved plan/);
 assert.doesNotMatch(f.html(),/data-account-next-step href="portal.html\?view=setup"/);
 assert.equal(f.calls.filter(call=>call.method).length,0);assert.deepEqual(f.redirects,[]);assert.equal(f.store.size,0);
 assert.match(f.html(),/<h2>My business degree<[/]h2>/);assert.match(f.html(),/My saved plans/);
 await f.openSaved('latest-plan');assert.match(f.html(),/data-confirm-open="latest-plan"/);assert.deepEqual(f.openFocus,['scroll','focus']);assert.equal(f.store.size,0);assert.equal(f.calls.filter(call=>call.method).length,0);
});
test('a requested community task resumes before unrelated account onboarding or saved-plan requests',async()=>{
 const f=accountFixture({search:'?returnTo='+encodeURIComponent('community.html?tab=templates&context=school:example')});await f.flush();
 assert.deepEqual(f.redirects,['/community.html?tab=templates&context=school%3Aexample']);
 assert.equal(f.calls.filter(call=>call.kind==='api').length,0);assert.equal(f.html(),'');
});
test('password recovery keeps its own screen instead of the signed-in personalization welcome',async()=>{
 const f=accountFixture({search:'?mode=recovery',recovery:true});await f.flush();
 assert.match(f.html(),/Choose a new password/);assert.doesNotMatch(f.html(),/data-account-next-step/);assert.deepEqual(f.redirects,[]);
});
test('signed-out students can reach preferences through My account on a mobile workspace',async()=>{
 for(const configured of [true,false]){
  const f=accountFixture({signedIn:false,configured});await f.flush();
  assert.match(f.html(),/href="portal.html\?view=preferences">My preferences/);
  assert.equal(f.calls.filter(call=>call.kind==='api').length,0);assert.deepEqual(f.redirects,[]);
 }
});
test('explicitly removing a device draft also clears unfinished preferences without changing unrelated local data',async()=>{
 const f=accountFixture({draft:{version:3,profile:{degree:'My degree'},learning:[],journey:{profileCompleted:true}}});await f.flush();
 f.store.set('degreesteps-profile-draft-v1',JSON.stringify({private:'Unfinished choices'}));f.store.set('degreepath-pathway-v2','legacy');f.store.set('degreepath-account-link-v1','linked-plan');f.store.set('unrelated-key','Keep');
 await f.click('confirm-clear-device');
 assert.deepEqual([...f.store],[['unrelated-key','Keep']]);assert.equal(f.calls.filter(call=>call.method).length,0);
});
function shellFixture(search=''){
 const shell={innerHTML:'',querySelector(){return null;}},context={window:null,location:{pathname:'/portal.html',search},URLSearchParams,Date,
  document:{createElement:()=>shell,body:{prepend(){},classList:{add(){}}},getElementById(){return null;},addEventListener(){}},addEventListener(){}};
 context.window=context;vm.runInNewContext(shellSource,context,{filename:'app-shell.js'});return shell.innerHTML;
}
test('preferences remain reachable from the workspace before account services are available',()=>{
 const markup=shellFixture();assert.match(markup,/class="dp-shell-website dp-shell-preferences" href="portal.html\?view=preferences">My preferences/);
 assert.match(markup,/data-shell-nav="week"/);assert.match(markup,/data-shell-nav="plan"/);assert.match(markup,/data-shell-nav="programs"/);assert.match(markup,/href="courses.html\?tab=mine"/);assert.match(markup,/href="community.html\?tab=feed"/);
});
test('the preferences route is identified without marking My plan as the current screen',()=>{
 const markup=shellFixture('?view=preferences');assert.match(markup,/href="portal.html\?view=preferences" aria-current="page">My preferences/);
 assert.match(markup,/id="dp-shell-page-title">My preferences/);assert.doesNotMatch(markup,/href="plan.html" aria-current="page"/);
});

test('manual account saves record a confirmed receipt before refreshing the dashboard',async()=>{
 for(const update of [false,true]){
  const draft={version:3,profile:{school:'S',degree:'D'},learning:[]};
  const link={ownerId:'synthetic-student',planId:'saved-id',revision:1};
  const f=accountFixture({draft,link,items:[{id:'saved-id',title:'Saved',school:'S',degree:'D',revision:1}]});await f.flush();
  const request={event:'save_requested',context:'workspace'}, success={event:'account_plan_saved',context:'workspace'};
  const calls=[];
  f.account.uploadDraft=async options=>{
   calls.push({...options});
   return {item:{id:'private-id',revision:2},linkSaved:false};
  };
  let beforeRefresh;
  f.account.api=async path=>{if(path==='/plans'){beforeRefresh=f.growth.slice();throw Error('private refresh error');}return{};};
  await f.save({update});
  assert.deepEqual(calls,[{title:'Private title',consent:true,update,expectedOwnerId:'synthetic-student',expectedDraft:JSON.stringify(draft),...(update?{expectedLink:link}:{})}]);
  assert.deepEqual(beforeRefresh,[request,success]);
  assert.deepEqual(f.growth,[request,success]);
 }
});
test('unchecked manual saves and nonreceipt account errors never count as confirmed saves',async()=>{
 const draft={version:3,profile:{school:'S',degree:'D'},learning:[]};
 const unchecked=accountFixture({draft});await unchecked.flush();await unchecked.save({consent:false});
 assert.deepEqual(unchecked.growth,[]);
 for(const result of [null,{item:{id:'title only'}},{item:{id:'private',revision:'2'}},Error('Private write error')]){
  const f=accountFixture({draft});await f.flush();
  f.account.uploadDraft=async()=>{if(result instanceof Error)throw result;return result;};
  await f.save();
  assert.deepEqual(f.growth,[{event:'save_requested',context:'workspace'},{event:'save_failed',context:'workspace'}]);
 }
});

test('an already newer account copy opens a conflict review before any update is offered',async()=>{
 const draft={version:3,profile:{degree:'Business',school:'Example'},learning:[]};
 const link={ownerId:'synthetic-student',planId:'p',revision:1};
 const f=accountFixture({draft,link,items:[{id:'p',revision:2,title:'Other version',...draft.profile}]});
 await f.flush();
 assert.match(f.html(),/account-save-tools" open/);
 assert.match(f.html(),/A newer account version exists/);
 assert.match(f.html(),/Save as a separate plan/);
 assert.doesNotMatch(f.html(),/value="update"|Saved to your account/);
 assert.equal(f.calls.filter(c=>c.method).length,0);
});
