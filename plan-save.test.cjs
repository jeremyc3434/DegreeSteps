'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Save=require('./dist/plan-save.js'),Return=require('./dist/account-return.js');
const accountSource=fs.readFileSync('dist/account-client.js','utf8'),saveSource=fs.readFileSync('dist/plan-save.js','utf8');
const DRAFT='degreepath-guide-v3',LINK='degreepath-account-link-v1',copy=value=>JSON.parse(JSON.stringify(value));
const original={version:3,selectedPathwayId:'degree-a',profile:{school:'Example University',degree:'Business BS'},learning:[{id:'private-original',provider:'Previous college',title:'Private course',credits:3}],sheet:{isExample:false,notes:{private:'Do not publish this note'}},targetIdentity:{programId:'degree-a',catalog:'2026–27'}};
function store(initial={}){const values=new Map(Object.entries(initial));return{values,getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};}
function fixture({queueClose=false,user={id:'account-a',displayName:'Alex Student'},draft=original,link=null,conflict=false,networkFailure=false,sessionStore=store(),path='/plan.html',search=''}={}){
 const local=store({[DRAFT]:JSON.stringify(draft),...(link?{[LINK]:JSON.stringify(link)}:{})}),calls=[],events=[],redirects=[],handlers=new Map(),dialogHandlers=new Map();let currentUser=user,failConflict=conflict,consent={checked:false,focus(){}};
 const h2={focus(){}},form={id:'plan-save-form',querySelector:selector=>selector==='[name="consent"]'?consent:null};
 const dialog={open:false,isConnected:true,_html:'',set innerHTML(v){this._html=v;consent.checked=false;},get innerHTML(){return this._html;},setAttribute(){},removeAttribute(){this.open=false;},addEventListener:(type,fn)=>dialogHandlers.set(type,fn),showModal(){this.open=true;},close(){this.open=false;if(queueClose)this.queuedClose=dialogHandlers.get('close');else dialogHandlers.get('close')?.();},querySelector:selector=>selector==='h2'?h2:selector==='form'?form:selector==='[name="consent"]'?consent:null};
 const context={console,URL,URLSearchParams,Date,localStorage:local,sessionStorage:sessionStore,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},location:{origin:'https://degreesteps.test',pathname:path,search,assign:value=>redirects.push(value)},document:{activeElement:{focus(){},isConnected:true},createElement:()=>dialog,body:{append(){}},addEventListener(type,fn){if(!handlers.has(type))handlers.set(type,[]);handlers.get(type).push(fn);}},addEventListener(type,fn){if(!handlers.has('window:'+type))handlers.set('window:'+type,[]);handlers.get('window:'+type).push(fn);},dispatchEvent:event=>events.push(event),fetch:async(path,options)=>{
  calls.push({path,options});let status=200,body;
  if(path==='/api/portal/session')body={user:currentUser};
  else if(path==='/api/auth/status')body={configured:true,providers:['email','google']};
  else if(options.method==='GET')body={item:{id:link?.planId||'old-plan',revision:link?.revision||1,school:draft.profile.school||'',degree:draft.profile.degree||'',state:copy(draft)}};
  else if(options.method==='PUT'&&failConflict){failConflict=false;status=409;body={error:'A newer account copy exists.',code:'revision_conflict'};}
  else {if(networkFailure)throw Error('Network interrupted');body={item:{id:'saved-plan',revision:options.method==='PUT'?(link?.revision||0)+1:1}};}
  return{ok:status<400,status,json:async()=>body};
 }};context.crypto=crypto;context.TextEncoder=TextEncoder;context.window=context;vm.createContext(context);vm.runInContext(accountSource,context);vm.runInContext(saveSource,context);
 const flush=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
 return{api:context.DegreePlanSave,account:context.DegreeAccount,context,local,sessionStore,calls,events,redirects,dialog,consent,flush,setUser:value=>currentUser=value,stored:()=>JSON.parse(local.getItem(DRAFT)),setDraft:value=>local.setItem(DRAFT,JSON.stringify(value)),
  async click(name){const button={dataset:{[name]:''}};for(const fn of handlers.get('click')||[])await fn({target:{closest:()=>button},preventDefault(){}});await flush();},
  async submit(){for(const fn of handlers.get('submit')||[])fn({target:form,preventDefault(){}});await flush();},
  async storageEvent(key){for(const fn of handlers.get('window:storage')||[])fn({key});await flush();}};
}
test('save return intent contains only a named local page and an expiry',()=>{
 const s=store(),now=1000;assert.equal(Save.rememberIntent('/plan.html?notes=private#secret',s,now),true);
 assert.deepEqual(JSON.parse(s.getItem(Save.KEY)),{version:1,path:'/plan.html',expiresAt:now+Save.TTL});
 assert.equal(Save.readIntent(s,now+1).path,'/plan.html');assert.equal(Save.readIntent(s,now+Save.TTL+1),null);
 for(const path of ['//evil.test/plan.html','https://evil.test/plan.html','javascript:alert(1)','/foo/../plan.html','/%70lan.html','/foo/../import-courses.html','/account.html'])assert.equal(Save.safePage(path),null,path);
 assert.equal(Save.safePage('/import-courses.html'),'/courses.html');
 s.setItem(Save.KEY,JSON.stringify({version:1,path:'/plan.html',expiresAt:now+Save.TTL,privateDraft:original}));assert.equal(Save.readIntent(s,now),null);
 assert.equal(Save.rememberIntent('/plan.html',{setItem(){throw Error('blocked');}},now),false);
});
test('blank examples cannot be saved as a personal plan, while course-first collections can',()=>{
 assert.equal(Save.meaningfulDraft({version:3,profile:{},learning:[],sheet:{isExample:true}}),false);
 assert.equal(Save.meaningfulDraft({version:3,profile:{},learning:[{id:'saved-course'}],sheet:{isExample:true}}),true);
 assert.equal(Save.meaningfulDraft({version:3,profile:'invalid',learning:[{}]}),false);
 assert.equal(Save.meaningfulDraft(original),true);
});
test('a guest chooses to save in the dialog, nothing uploads during sign-in, and the plan saves on return',async t=>{
 const s=store(),guest=fixture({user:null,sessionStore:s});await guest.api.open();
 assert.match(guest.dialog.innerHTML,/including your courses and notes/);assert.match(guest.dialog.innerHTML,/data-plan-save-google>Continue with Google</);assert.match(guest.dialog.innerHTML,/data-plan-save-signup>Create free account</);assert.match(guest.dialog.innerHTML,/data-plan-save-signin>Sign in with email</);
 assert.doesNotMatch(guest.dialog.innerHTML,/Sign in to save/);assert(!guest.calls.some(c=>c.options.method==='POST'));
 await guest.click('planSaveSignup');assert.deepEqual(guest.redirects,['/account.html?mode=signup&returnTo=%2Fplan.html']);
 assert.deepEqual(copy(guest.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'save_auth_started',context:'workspace'}]);
 const intent=JSON.parse(s.getItem(Save.KEY));
 assert.deepEqual(Object.keys(intent).sort(),['consent','expiresAt','fingerprint','path','version']);
 assert.equal(intent.fingerprint,require('node:crypto').createHash('sha256').update(JSON.stringify(original)).digest('hex'));
 assert(!guest.calls.some(c=>c.options.method==='POST'));
 const signed=fixture({sessionStore:s});await t.waitFor(()=>assert.match(signed.dialog.innerHTML,/Saved to your account/));
 assert.deepEqual(copy(signed.events.map(e=>e.detail)),[{event:'save_signin_returned',context:'workspace'},{event:'account_plan_saved',context:'workspace'}]);
 const post=signed.calls.find(c=>c.options.method==='POST');assert(post,'saved after sign-in');assert.equal(post.path,'/api/portal/plans');assert.deepEqual(JSON.parse(post.options.body),{title:'Business BS',state:original,consent:true});
 assert.deepEqual(signed.stored(),original);assert.equal(s.getItem(Save.KEY),null);assert.match(signed.dialog.innerHTML,/Saved to your account/);
});
test('"Sign in with email" returns to the same saved choice',async()=>{
 const s=store(),guest=fixture({user:null,sessionStore:s});await guest.api.open();await guest.click('planSaveSignin');
 assert.deepEqual(copy(guest.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'save_auth_started',context:'workspace'}]);
 assert.deepEqual(guest.redirects,['/account.html?returnTo=%2Fplan.html']);assert.equal(JSON.parse(s.getItem(Save.KEY)).consent,true);
});
test('another tab restoring private notes during sign-in cannot transfer consent to the new version',async t=>{
 const s=store(),guest=fixture({user:null,sessionStore:s});await guest.api.open();await guest.click('planSaveSignin');
 const changed=copy(original);changed.sheet.notes.private='Different notes from an email';
 const signed=fixture({sessionStore:s,draft:changed});await t.waitFor(()=>assert.match(signed.dialog.innerHTML,/Review this version/));
 assert.equal(s.getItem(Save.KEY),null);
 assert.equal(signed.consent.checked,false);
 assert.equal(signed.calls.some(c=>c.options.method!=='GET'),false);
 assert.ok(signed.dialog.open);assert.match(signed.dialog.innerHTML,/Review this version/);
 assert.deepEqual(signed.stored(),changed);
});
test('old unbound consent or missing Web Crypto requires a fresh review',async()=>{
 for(const legacy of [false,true]){
  const s=store(),guest=fixture({user:null,sessionStore:s});
  guest.context.crypto=undefined;await guest.api.open();await guest.click('planSaveSignin');
  if(legacy)s.setItem(Save.KEY,JSON.stringify({version:1,path:'/plan.html',consent:true,expiresAt:Date.now()+1000}));
  const signed=fixture({sessionStore:s});await signed.flush();await signed.flush();
  assert.equal(signed.calls.some(c=>c.options.method!=='GET'),false);
  assert.ok(signed.dialog.open);assert.equal(signed.consent.checked,false);
 }
});
test('a save intent without the guest\'s choice still asks for explicit consent after sign-in',async()=>{
 const s=store();Save.rememberIntent('/plan.html',s);assert.deepEqual(Object.keys(JSON.parse(s.getItem(Save.KEY))).sort(),['expiresAt','path','version']);
 const signed=fixture({sessionStore:s});await signed.flush();assert(signed.dialog.open);assert.match(signed.dialog.innerHTML,/Alex Student/);assert.equal(signed.consent.checked,false);assert(!signed.calls.some(c=>c.options.method==='POST'));
 await signed.submit();assert(!signed.calls.some(c=>c.options.method==='POST'));assert.match(signed.dialog.innerHTML,/Choose to save/);
 signed.consent.checked=true;await signed.submit();const post=signed.calls.find(c=>c.options.method==='POST');assert(post);assert.equal(post.path,'/api/portal/plans');assert.deepEqual(JSON.parse(post.options.body),{title:'Business BS',state:original,consent:true});assert.deepEqual(signed.stored(),original);assert.equal(s.getItem(Save.KEY),null);assert.match(signed.dialog.innerHTML,/Saved to your account/);
});

test('an account switch resets consent before any private draft is posted',async()=>{
 const f=fixture();await f.api.open();f.setUser({id:'account-b',displayName:'Other account'});f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);assert.match(f.dialog.innerHTML,/Other account/);assert.equal(f.consent.checked,false);assert.deepEqual(f.stored(),original);
});
test('a changed draft is re-reviewed instead of sending the old consent to new records',async()=>{
 const f=fixture();await f.api.open();const changed=copy(original);changed.learning.push({id:'new-private-course'});f.setDraft(changed);f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);assert.match(f.dialog.innerHTML,/Your device plan changed/);assert.equal(f.consent.checked,false);assert.match(f.dialog.innerHTML,/2 saved courses/);
});
test('a revision conflict keeps both copies and requires explicit new-copy consent',async()=>{
 const f=fixture({link:{ownerId:'account-a',planId:'old-plan',revision:3},conflict:true});await f.api.open();assert.match(f.dialog.innerHTML,/Save changes/);f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='PUT').length,1);assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);assert.match(f.dialog.innerHTML,/Save as a new copy/);assert.equal(f.consent.checked,false);assert.deepEqual(f.stored(),original);
 f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='POST').length,1);assert.match(f.dialog.innerHTML,/Saved to your account/);
});
test('a different exact degree or catalog receives a new copy even with an identical degree title',async()=>{
 const draft=copy(original),Account={session:async()=>({user:{id:'account-a'}}),deviceDraft:()=>draft,linkedPlan:()=>({planId:'old-plan',revision:2}),api:async()=>({item:{id:'old-plan',revision:2,school:draft.profile.school,degree:draft.profile.degree,state:{...draft,selectedPathwayId:'different-format'}}})};
 let review=await Save.prepareReview(Account);assert.equal(review.updateAllowed,false);
 Account.api=async()=>({item:{id:'old-plan',revision:2,school:draft.profile.school,degree:draft.profile.degree,state:{...draft,targetIdentity:{programId:'degree-a',catalog:'2025–26'}}}});review=await Save.prepareReview(Account);assert.equal(review.updateAllowed,false);
});
test('a successful server save is not retried when the device cannot store its link',async()=>{
 const f=fixture();await f.api.open();const previous=f.local.setItem;f.local.setItem=(key,value)=>{if(key===LINK)throw Error('quota');previous(key,value);};f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='POST').length,1);assert.match(f.dialog.innerHTML,/Saved to your account/);assert.match(f.dialog.innerHTML,/could not link/);assert.deepEqual(f.stored(),original);
});
test('cancel and device removal do not upload or retain an authentication save request',async()=>{
 const f=fixture();await f.api.open();Save.rememberIntent('/plan.html',f.sessionStore);await f.click('planSaveCancel');assert.equal(f.dialog.open,false);assert.equal(f.sessionStore.getItem(Save.KEY),null);assert.equal(f.calls.filter(c=>c.options.method!=='GET').length,0);assert.deepEqual(f.stored(),original);
 assert.equal(Return.normalize('/growth.html?notes=private','https://degreesteps.test'),'/growth.html');assert.equal(Return.normalize('/campuses.html?next=https://evil.test','https://degreesteps.test'),'/campuses.html');
});
test('an interrupted save never retries automatically and directs the student to check account copies',async()=>{
 const f=fixture({networkFailure:true});await f.api.open();f.consent.checked=true;await f.submit();assert.equal(f.calls.filter(c=>c.options.method==='POST').length,1);assert.match(f.dialog.innerHTML,/could not confirm/);assert.match(f.dialog.innerHTML,/Check my saved plans/);assert.doesNotMatch(f.dialog.innerHTML,/id="plan-save-form"/);assert.deepEqual(f.stored(),original);
});

test('reopening a plan invalidates existing approvals even when draft fingerprints match',async()=>{
 for(const [path,search] of [['/portal.html','?usePlan=degree-a&then=reopened'],['/plan.html','?reopened=1']]){
  const sessionStore=store();
  Save.rememberIntent(path,sessionStore,Date.now(),require('node:crypto').createHash('sha256').update(JSON.stringify(original)).digest('hex'));
  const f=fixture({path,search,sessionStore});await f.flush();
  assert.equal(sessionStore.getItem(Save.KEY),null);
  assert.equal(f.calls.length,0);
  assert.equal(f.events.length,0);
  assert.equal(f.dialog.open,false);
  await f.api.open({fromEmail:true});
  assert.match(f.dialog.innerHTML,/Business BS/);
  await f.submit();
  assert.equal(f.events.length,0,'no save measured for unchecked consent');
  f.consent.checked=true;await f.submit();
  assert.deepEqual(copy(f.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'account_plan_saved',context:'workspace'}]);
 }
});
test('a guest can review a restored plan or dismiss it without another email prompt',async()=>{
 const guest=fixture({user:null});
 guest.context.DegreePlanEmail={markup:()=>'<form data-plan-email-form></form>'};
 await guest.api.open({fromEmail:true});
 assert.match(guest.dialog.innerHTML,/Business BS/);
 assert.match(guest.dialog.innerHTML,/data-plan-save-cancel/);
 assert.doesNotMatch(guest.dialog.innerHTML,/data-plan-email-form/);
 await guest.click('planSaveCancel');
 assert.deepEqual(copy(guest.events.map(e=>e.detail)),[{event:'save_dismissed',context:'workspace'}]);
 assert.equal(guest.redirects.length,0);
 assert(!guest.calls.some(call=>call.options.method!=='GET'));
});

test('opening a homepage match clears interrupted consent for the portal or destination plan',async()=>{
 for(const path of ['/portal.html','/plan.html']){
  const sessionStore=store(),fingerprint=require('node:crypto').createHash('sha256').update(JSON.stringify(original)).digest('hex');
  Save.rememberIntent(path,sessionStore,Date.now(),fingerprint);
  const f=fixture({path:'/portal.html',search:'?usePlan=degree-a&then=review',sessionStore});await f.flush();
  assert.equal(sessionStore.getItem(Save.KEY),null);assert(!f.dialog.open);
  const plan=fixture({path:'/plan.html',sessionStore});await plan.flush();
  assert(!plan.dialog.open);assert.equal(f.calls.length+plan.calls.length,0);assert.equal(f.events.length+plan.events.length,0);
 }
});

test('a new estimate cancels earlier consent even if the worksheet is identical',async()=>{
 for(const [path,search] of [['/portal.html','?usePlan=degree-a&then=save'],['/plan.html','?saveEstimate=degree-a']]){
  const storeForTab=store(),fingerprint=require('node:crypto').createHash('sha256').update(JSON.stringify(original)).digest('hex');
  Save.rememberIntent(path,storeForTab,Date.now(),fingerprint);
  const f=fixture({path,search,sessionStore:storeForTab});await f.flush();
  assert.equal(storeForTab.getItem(Save.KEY),null);
  assert.equal(f.calls.length,0);assert.equal(f.events.length,0);
  await f.api.open({estimateId:'degree-a',fingerprint});
  assert.match(f.dialog.innerHTML,/Save this private plan/);
  assert.equal(f.consent.checked,false);
  assert(!f.calls.some(call=>call.options.method!=='GET'));
 }
});
test('a guest can use Google directly from an estimate with a clean return URL and no background upload',async()=>{
 const f=fixture({user:null,search:'?saveEstimate=degree-a'});
 f.context.DegreeAccountReturn=Return;
 f.context.DegreePlanEmail={markup:()=>'<form data-plan-email-form></form>'};
 await f.api.open({estimateId:'degree-a'});
 assert.match(f.dialog.innerHTML,/Business BS/);
 assert.match(f.dialog.innerHTML,/including your courses and notes/);
 assert.match(f.dialog.innerHTML,/data-plan-save-google>Continue with Google/);
 assert.match(f.dialog.innerHTML,/data-plan-save-signup/);
 assert.doesNotMatch(f.dialog.innerHTML,/data-plan-email-form/);
 assert.equal(f.sessionStore.getItem(Save.KEY),null);
 await f.click('planSaveGoogle');
 assert.deepEqual(f.redirects,['/auth/google?returnTo=%2Fplan.html']);
 assert.equal(Return.resolve('?authError=cancelled',f.sessionStore,f.context.location.origin),'/plan.html');
 assert.equal(JSON.parse(f.sessionStore.getItem(Save.KEY)).consent,true);
 assert.deepEqual(copy(f.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'save_auth_started',context:'workspace'}]);
 assert(!f.calls.some(call=>call.options.method!=='GET'));
});
test('a different active degree never opens as the student’s calculator choice, including on retry',async()=>{
 const f=fixture();
 assert.equal(await f.api.open({estimateId:'degree-b'}),false);
 assert.match(f.dialog.innerHTML,/Your draft changed/);
 await f.click('planSaveRetry');
 assert.doesNotMatch(f.dialog.innerHTML,/id="plan-save-form"/);
 assert(!f.calls.some(call=>call.options.method!=='GET'));
});
test('guest consent to save a plan never silently updates a matching account copy on return',async()=>{
 const guest=fixture({user:null,search:'?saveEstimate=degree-a'});
 await guest.api.open({estimateId:'degree-a'});await guest.click('planSaveGoogle');
 const signed=fixture({sessionStore:guest.sessionStore,link:{ownerId:'account-a',planId:'old-plan',revision:3}});
 await signed.flush();
 assert.match(signed.dialog.innerHTML,/Save as a new copy/);
 assert.equal(signed.consent.checked,false);
 assert(!signed.calls.some(call=>call.options.method!=='GET'));
});
test('a confirmation link reopens an unchecked review even in a new tab without a previous intent',async()=>{
 for(const path of ['/plan.html','/week.html','/portal.html','/courses.html','/credits-worth.html','/compare-plans.html','/degree-audit.html'])for(const remembered of [false,true]){
  const sessionStore=store();
  if(remembered)Save.rememberIntent(path,sessionStore,Date.now(),require('node:crypto').createHash('sha256').update(JSON.stringify(original)).digest('hex'));
  const f=fixture({sessionStore,path,search:'?auth=confirmed'});await f.flush();
  assert.match(f.dialog.innerHTML,/Review this plan before saving/);assert.equal(f.consent.checked,false);
  assert.equal(f.sessionStore.getItem(Save.KEY),null);
  assert(!f.calls.some(call=>call.options.method!=='GET'));
 }
});
test('an unavailable Google provider is never offered',async()=>{
 const f=fixture({user:null}),fetch=f.context.fetch;
 f.context.fetch=async(path,options)=>path==='/api/auth/status'?{ok:true,json:async()=>({configured:true,providers:['email']})}:fetch(path,options);
 await f.api.open({estimateId:'degree-a'});
 assert.match(f.dialog.innerHTML,/data-plan-save-signup/);
 assert.doesNotMatch(f.dialog.innerHTML,/data-plan-save-google/);
 await f.click('planSaveGoogle');assert.equal(f.redirects.length,0);
});

test('a confirmed save closes without recording a dismissal',async()=>{
 const f=fixture();await f.api.open();f.consent.checked=true;await f.submit();await f.click('planSaveCancel');
 assert.deepEqual(copy(f.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'account_plan_saved',context:'workspace'}]);
});
test('review errors and interrupted writes emit anonymous failure signals',async()=>{
 const unavailable=fixture();
 unavailable.context.fetch=async()=>{throw Error('Private error');};
 await unavailable.api.open();
 assert.deepEqual(copy(unavailable.events.map(e=>e.detail)),[{event:'save_failed',context:'workspace'}]);
 const interrupted=fixture({networkFailure:true});await interrupted.api.open();interrupted.consent.checked=true;await interrupted.submit();
 assert.deepEqual(copy(interrupted.events.map(e=>e.detail)),[{event:'save_requested',context:'workspace'},{event:'save_failed',context:'workspace'}]);
});
test('a late review error after cancellation cannot add a failure',async()=>{
 const f=fixture();let reject;
 f.context.fetch=()=>new Promise((resolve,fail)=>{reject=fail;});
 const review=f.api.open();await f.click('planSaveCancel');reject(Error('Private network error'));await review;
 assert.deepEqual(copy(f.events.map(e=>e.detail)),[{event:'save_dismissed',context:'workspace'}]);
});

test('a queued close cannot move focus away from the next task or cancel a new save dialog',async()=>{
 const f=fixture({queueClose:true});let focused=0;
 f.context.document.activeElement.focus=()=>focused++;
 await f.api.open();await f.click('planSaveCancel');
 assert.equal(focused,1);
 f.dialog.queuedClose();assert.equal(focused,1);
 await f.api.open();await f.click('planSaveCancel');
 const opening=f.api.open();f.dialog.queuedClose();
 assert.equal(await opening,true);assert.equal(f.dialog.open,true);
 assert.match(f.dialog.innerHTML,/id="plan-save-form"/);
});

test('switching the linked account copy after review never updates the wrong plan',async()=>{
 const link={ownerId:'account-a',planId:'old-plan',revision:2};
 const f=fixture({link});await f.api.open();
 f.local.setItem(LINK,JSON.stringify({...link,planId:'other-plan'}));
 f.consent.checked=true;await f.submit();
 assert.equal(f.calls.filter(c=>c.options.method==='PUT'||c.options.method==='POST').length,0);
 assert.deepEqual(f.stored(),original);
});
test('the receipt has one next step, preserves the saved draft and never submits it again',async()=>{
 const working={...original.learning[0],status:'in-progress'},pace={hoursPerWeek:5};
 for(const [draft,key,href] of [
  [{version:3,profile:{},learning:[working],sheet:{isExample:true},pace},'matches','start.html?sort=fit&fit=1'],
  [{version:3,profile:original.profile,learning:[]},'degree','start.html'],
  [original,'plan','plan.html#plan-next-action'],
  [{...original,learning:[working]},'pace','week.html'],
  [{...original,learning:[working],pace},'week','week.html']
 ]){
  const f=fixture({draft,path:'/courses.html'}),trials=[];
  f.context.DegreeGrowth={nextStepVariant(){trials.push(f.events.at(-1)?.detail?.event);return 'b';}};
  await f.api.open();f.consent.checked=true;await f.submit();
  assert.deepEqual(trials,key==='plan'?['account_plan_saved']:[]);
  if(key==='plan')assert.match(f.dialog.innerHTML,/What should I do next\?/);
  assert.equal((f.dialog.innerHTML.match(/data-plan-save-next=/g)||[]).length,1);
  assert.match(f.dialog.innerHTML,new RegExp('data-plan-save-next="'+key+'"'));
  assert.match(f.dialog.innerHTML,/href="account.html#saved-plans">My saved plans/);
  await f.click('planSaveNext');assert.equal(f.dialog.open,false);
  assert.deepEqual(f.redirects,[href]);assert.deepEqual(f.stored(),draft);
  assert.equal(f.calls.filter(c=>c.options.method==='POST').length,1);
 }
});
test('the next step respects a planner review action and gives it focus, even if a course is in progress',async()=>{
 const f=fixture({draft:{...original,learning:[{...original.learning[0],status:'in-progress'}]}}),actions=[];
 f.context.document.getElementById=id=>id==='plan-next-action'?{dataset:{nextAction:'admission'}}:null;
 f.context.document.querySelector=selector=>selector.includes('#plan-next-action .primary')?{closest:()=>null,scrollIntoView(){actions.push('scroll');},focus(){actions.push('focus');}}:null;
 await f.api.open();f.consent.checked=true;await f.submit();
 assert.match(f.dialog.innerHTML,/Review my next step/);await f.click('planSaveNext');
 assert.deepEqual(actions,['scroll','focus']);assert.deepEqual(f.redirects,[]);assert.equal(f.dialog.open,false);
});
test('a changed draft after save sends the student to saved plans and leaves the new work intact',async()=>{
 const f=fixture();await f.api.open();f.consent.checked=true;await f.submit();
 const changed={...original,selectedPathwayId:'different'};
 f.setDraft(changed);await f.click('planSaveNext');
 assert.deepEqual(f.redirects,['account.html#saved-plans']);assert.deepEqual(f.stored(),changed);
});
test('only a confirmed email callback with an authenticated session records signup',async()=>{
 for(const [user,expected] of [[null,[]],[{id:'account-a'},['signup']]]){
  const f=fixture({search:'?auth=confirmed',user}),events=[];
  f.context.DegreeGrowth={milestone:event=>events.push(event)};
  await f.flush();assert.deepEqual(events,expected);
  assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);
 }
});
test('courses-only saves show the actual count without implying the example is a selected degree',async()=>{
 const draft={...original,sheet:{isExample:true}};
 for(const user of [null,{id:'account-a'}]){
  const f=fixture({user,draft,path:'/courses.html'});
  await f.api.open();
  assert.match(f.dialog.innerHTML,/Save your courses/);assert.match(f.dialog.innerHTML,/<strong>1 course<\/strong>/);
  assert.doesNotMatch(f.dialog.innerHTML,/Example University|Business BS|Private course/);
  if(!user)assert.match(f.dialog.innerHTML,/Keep your courses for future degree matches/);
 }
});
