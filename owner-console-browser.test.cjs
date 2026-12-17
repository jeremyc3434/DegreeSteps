/* Intercepted owner/help UI contracts. No real emails, provider calls or production writes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const ORIGIN='https://console.degreesteps.test',contexts=[],errors=[];let browser,passed=0;
const owner={id:'sb-owner',email:'owner@example.invalid'},date=Date.now();
async function test(name,fn){await fn();passed++;console.log('PASS '+name);}
async function fixture({authorized=true,anonymous=false,viewport={width:1440,height:1000},help=false}={}){
 const context=await browser.newContext({viewport});contexts.push(context);const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const state={writes:[],reads:[],tasks:[],articles:[],connections:false,ticketRevision:1,dirtyTest:false};
 const task=id=>state.tasks.find(item=>item.id===id),article=id=>state.articles.find(item=>item.id===id);
 const ticket={id:'ticket-1',subject:'A question about my plan',category:'plan',body:'How can I add my old courses?',status:'open',priority:'normal',revision:1,createdAt:date,updatedAt:date};
 await page.route(ORIGIN+'/**',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method(),data=method==='GET'?null:JSON.parse(request.postData()||'{}');
  if(!p.startsWith('/api/')){
   if(['/admin.html','/coverage.html','/growth.html'].includes(p))return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><head></head><body><header class="ds-header">Existing header</header><main class="tw-main"><h1>Existing secure workspace</h1></main></body></html>'});
   const file=path.resolve('dist','.'+p);if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:'Not found'});return route.fulfill({status:200,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/html',body:fs.readFileSync(file,'utf8')});
  }
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});if(data)state.writes.push({path:p,method,body:data});else state.reads.push(request.url());
  if(p==='/api/learning/billing/owner-summary'&&method==='GET')return authorized?json(state.billing||{}):json({error:'Owner access required.'},403);
  if(p==='/api/owner/email'){
   const days=Number(url.searchParams.get('days')),linked=days===90||days===365,empty=days===7;
   const period=empty?{requests:0,unique:0,sent:0,saved:0,subscribers:0,activeFromRequests:0,unsubscribed:0}
     :{requests:10,unique:6,sent:9,saved:1,subscribers:3,activeFromRequests:2,unsubscribed:1};
   return json({days,generatedAt:date,startAt:date-(days-1)*86400000,ownerExcluded:true,period,
     directory:{status:linked?'available':empty?'needs-sync':'not-connected',syncedAt:linked?date-5000:null,newerRequests:days===365},
     sources:empty?[]:[
      {id:'degree-plan',label:'Degree plans',requests:4,unique:3,activeFromRequests:1,sent:4,saved:0},
      {id:'workspace',label:'My plan',requests:1,unique:1,activeFromRequests:0,sent:1,saved:0},
      {id:'article',label:'Guides and articles',requests:2,unique:2,activeFromRequests:0,sent:2,saved:0},
      {id:'estimate',label:'Calculator estimates',requests:3,unique:2,activeFromRequests:1,sent:2,saved:1}
     ],
     audience:{unique:linked?12:null,registered:linked?9:null,overlap:linked?4:null,formAddresses:7,planAddresses:6,subscribers:3},
     accounts:linked?{existing:2,joinedAfter:1,unmatched:2,unknownDate:1}:null});
  }
  if(p==='/api/owner/session')return authorized?json({authorized:true,owner}):json({error:anonymous?'Sign in first.':'Owner access required.'},anonymous?401:403);
  if(p==='/api/portal/session')return json({user:anonymous?null:{id:'sb-student',alias:'Student'},authConfigured:true});
  if(p==='/api/community/session')return json({user:{id:owner.id,alias:'Owner',role:'owner'}});
  if(p.startsWith('/api/community/moderation/'))return json({items:[],cursor:null});
  if(p==='/api/owner/overview')return json({generatedAt:date,metrics:[{id:'accounts',label:'Student accounts',value:null,availability:'not-connected',source:'Account directory not connected',description:'Not a count of roles.'},{id:'tasks',label:'Open tasks',value:3,availability:'available',source:'Owner task records',description:'Saved internal work.'}],attention:[{id:'support',title:'Student requests need attention',count:2}],sources:[{id:'directory',label:'Account directory',status:'not-connected',description:'Connect it before showing account totals.'}]});
  if(p==='/api/owner/students')return json({availability:'not-connected',items:[],total:null,page:1,hasMore:false,directory:{syncedAt:null,complete:false},message:'Connect the account directory to see actual account records.'});
  if(p==='/api/owner/connections')return json({items:[{id:'supabase-admin',label:'Account directory',configured:state.connections,source:state.connections?'encrypted':'none',storageReady:true,canConnect:true,revision:1,description:'Server-side account directory only.'}]});
  if(p==='/api/owner/connections/supabase-admin'&&method==='PUT'){state.connections=true;return json({configured:true});}
  if(p==='/api/owner/settings')return json({owner,security:{singleOwner:true,pinned:true},capabilities:{}});
  if(p==='/api/owner/operations')return json({generatedAt:date,checks:[{id:'auth',label:'Authentication',status:'connected',description:'Verified identity service.'}]});
  if(p==='/api/owner/activity')return json({items:[{id:'audit-1',action:'task.create',targetType:'task',targetId:'task-1',createdAt:date}],cursor:null});
  if(p==='/api/owner/tasks'&&method==='POST'){const item={id:'task-1',...data,revision:1,createdAt:date,updatedAt:date};state.tasks.push(item);return json({item},201);}
  if(p==='/api/owner/tasks')return json({items:state.tasks,nextCursor:null,summary:{},options:{}});
  if(p==='/api/owner/tasks/task-1'&&method==='PATCH'){Object.assign(task('task-1'),data,{revision:2});return json({item:task('task-1')});}
  if(p==='/api/owner/tasks/task-1')return json({item:task('task-1')});
  if(['/api/owner/support','/api/owner/leads','/api/owner/partners','/api/owner/finance'].includes(p))return json({items:[],nextCursor:null,options:{sources:[]},summary:{currencies:{}}});
  if(p==='/api/owner/content/articles'&&method==='POST'){const item={id:'article-1',content:data.content,type:'article',status:'draft',revision:1,reviewedRevision:null,publishedRevision:null,createdAt:date,updatedAt:date};state.articles.push(item);return json({item},201);}
  if(p==='/api/owner/content/articles')return json({items:state.articles,cursor:null});
  if(p==='/api/owner/content/articles/article-1/preview')return json({html:'<article><h1>Saved draft preview</h1></article>',title:'Preview',revision:1,previewOnly:true});
  if(p==='/api/owner/content/articles/article-1/review'){article('article-1').reviewedRevision=1;return json({item:article('article-1')});}
  if(p==='/api/owner/content/articles/article-1/publish'){if(article('article-1').reviewedRevision!==1)return json({error:'Review the current revision.'},409);Object.assign(article('article-1'),{status:'published',publishedRevision:1});return json({item:article('article-1')});}
  if(p==='/api/owner/content/articles/article-1')return json({item:article('article-1'),versions:[]});
  if(p.startsWith('/api/owner/content/'))return json({items:[],cursor:null});
  if(p==='/api/owner/search-console')return json({property:{domain:'degreesteps.com',sitemapUrl:'https://degreesteps.com/sitemap.xml'},connection:{mode:'manual-csv',apiConnected:false,hasData:false},verification:{revision:2,verificationToken:'',dnsStatus:'unchecked',googleOwnershipReported:true,sitemapSubmittedReported:false},summary:null,imports:[],limits:{maxCsvBytes:2097152,maxRows:5000}});
  if(p==='/api/owner/search-console/settings')return json({verification:{revision:3}});
  if(p==='/api/support/login-help')return json({ok:true,receiptId:'support-receipt'},201);
  if(p==='/api/support/tickets/ticket-1/messages'){state.ticketRevision++;return json({item:{...ticket,revision:state.ticketRevision},emailSent:false});}
  if(p==='/api/support/tickets/ticket-1')return json({item:{...ticket,revision:state.ticketRevision},messages:[{id:'message-1',body:'Your reply is available here.',authorRole:'owner',createdAt:date}],messagesNextCursor:null});
  if(p==='/api/support/tickets')return url.searchParams.has('cursor')?json({items:[{...ticket,id:'ticket-2',subject:'An older saved question'}],nextCursor:null}):json({items:[ticket],nextCursor:'older-page'});
  return json({error:'Unknown mocked route: '+p},404);
 });
 await page.goto(ORIGIN+(help?'/help.html':'/owner.html'),{waitUntil:'networkidle'});await page.locator(help?'#help-workspace':'#owner-gate').waitFor({state:'attached'});return{page,state};
}
async function nav(page,id,tab){await page.locator('[data-section="'+id+'"]').click();if(tab)await page.locator('[data-tab="'+tab+'"]').click();await page.waitForTimeout(30);}
(async()=>{try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 await test('anonymous and non-owner visitors receive a gate with no functional owner workspace',async()=>{for(const anonymous of [true,false]){const{page,state}=await fixture({authorized:false,anonymous});assert(!await page.locator('#owner-workspace').isVisible());assert.equal(state.writes.length,0);assert.equal(state.reads.filter(url=>url.includes('/api/owner/')).length,1);assert.match(await page.locator('#owner-gate-title').innerText(),anonymous?/Sign in/:/DegreeSteps owner/);}});
 await test('the verified owner sees eight sections, a Today queue, and unknown account totals instead of fabricated zeros',async()=>{const{page,state}=await fixture();await page.locator('.owner-metric').first().waitFor();assert.equal(await page.locator('.owner-nav-button').count(),8);assert.match(await page.locator('#owner-view').innerText(),/Not available/);assert.match(await page.locator('#owner-view').innerText(),/Student requests need attention/);assert.equal(state.writes.length,0);await page.screenshot({path:'/tmp/degreesteps-owner-1440.png',fullPage:true});await page.setViewportSize({width:384,height:844});await page.waitForTimeout(240);await page.screenshot({path:'/tmp/degreesteps-owner-384.png',fullPage:true});await page.screenshot({path:'/tmp/degreesteps-owner-384-menu-closed.png',fullPage:true});const geometry=await page.evaluate(()=>{const selectors=['#owner-main','#owner-heading','.owner-section-heading h1','#owner-view','.owner-cards','.owner-metric','.owner-panel','.owner-queue-item','.owner-queue-item h3','.owner-metric-label'];const boxes=selectors.flatMap(selector=>Array.from(document.querySelectorAll(selector)).map(node=>{const rect=node.getBoundingClientRect();return{selector,left:rect.left,right:rect.right,width:rect.width,clientWidth:node.clientWidth,scrollWidth:node.scrollWidth};}));const textLines=['.owner-section-heading h1','.owner-queue-item h3','.owner-metric-label'].flatMap(selector=>Array.from(document.querySelectorAll(selector)).flatMap(node=>{const range=document.createRange();range.selectNodeContents(node);return Array.from(range.getClientRects()).map(rect=>({selector,left:rect.left,right:rect.right,width:rect.width}));}));return{viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,boxes,textLines};});fs.writeFileSync('/tmp/degreesteps-owner-mobile-geometry.json',JSON.stringify(geometry,null,2));assert(geometry.documentWidth<=geometry.viewport,'The document must not overflow horizontally');for(const box of geometry.boxes){assert(box.left>=-1&&box.right<=geometry.viewport+1,'Owner card extends beyond the viewport: '+JSON.stringify(box));assert(box.scrollWidth<=box.clientWidth+1,'Owner content is clipped inside a card: '+JSON.stringify(box));}for(const line of geometry.textLines)assert(line.left>=-1&&line.right<=geometry.viewport+1,'A visible text line is clipped: '+JSON.stringify(line));await page.locator('#owner-menu').click();await page.waitForTimeout(220);assert(await page.locator('#owner-sidebar').isVisible());assert(await page.locator('#owner-mobile-backdrop').isVisible());await page.screenshot({path:'/tmp/degreesteps-owner-384-menu-open.png',fullPage:true});await page.keyboard.press('Escape');assert.equal(await page.locator('#owner-menu').getAttribute('aria-expanded'),'false');assert(!await page.locator('#owner-mobile-backdrop').isVisible());await page.locator('#owner-menu').click();await page.locator('#owner-mobile-backdrop').click({position:{x:300,y:350}});assert.equal(await page.locator('#owner-menu').getAttribute('aria-expanded'),'false');await page.locator('#owner-menu').click();await page.locator('[data-section="students"]').click();await page.getByText('Student accounts',{exact:true}).waitFor();assert.match(await page.locator('#owner-view').innerText(),/Total accounts are not available/);});
 await test('task create and edit use real revision-bound writes only after an explicit save',async()=>{const{page,state}=await fixture();await nav(page,'home','tasks');await page.locator('[data-action="new-record"]').click();await page.locator('#owner-record-form [name="title"]').fill('Review the next degree');await page.locator('#owner-record-form [name="description"]').fill('Check the current university source.');assert.equal(state.writes.length,0);await page.locator('#owner-record-form button[type="submit"]').click();await page.locator('[data-edit-resource="task-1"]').waitFor();assert.equal(state.writes[0].path,'/api/owner/tasks');await page.locator('[data-edit-resource="task-1"]').click();await page.locator('#owner-record-form [name="status"]').selectOption('doing');await page.locator('#owner-record-form button[type="submit"]').click();await page.waitForFunction(()=>!document.getElementById('owner-dialog').open);assert.equal(state.writes.at(-1).method,'PATCH');assert.equal(state.writes.at(-1).body.revision,1);assert.equal(state.writes.at(-1).body.status,'doing');});
 await test('unsaved form navigation offers an accessible keep-editing choice',async()=>{const{page}=await fixture();await nav(page,'home','tasks');await page.locator('[data-action="new-record"]').click();await page.locator('#owner-record-form [name="title"]').fill('Unsaved task');await page.locator('#owner-dialog-close').click();await page.locator('#owner-discard[open]').waitFor();await page.locator('#owner-discard-stay').click();assert.equal(await page.locator('#owner-record-form [name="title"]').inputValue(),'Unsaved task');await page.locator('#owner-dialog-close').click();await page.locator('#owner-discard-leave').click();assert(!await page.locator('#owner-dialog').isVisible());});
 await test('Course help shows live and test payments separately, with no invented counts for disabled or missing checkout data',async()=>{
  const {page,state}=await fixture();
  const panel=page.getByRole('region',{name:'Free trial to first payment · All time'});
  for(const mode of ['test','live','disabled','missing']){
   const disabled=mode==='disabled';
   state.billing={paymentsEnabled:!disabled,pilotEnabled:true,day:'2026-11-28',
    trialToPayment:mode==='missing'?undefined:{period:'all-time',mode,trialAccounts:12,firstPaymentAccounts:disabled?null:3,refundedFirstPaymentAccounts:disabled?null:1}};
   await nav(page,'operations','learning');
   await panel.waitFor({timeout:3000});
   const text=await panel.innerText();
   if(mode==='missing')assert.match(text,/Trial and payment data are unavailable/);
   else if(disabled)assert.match(text,/12 accounts used free Course help. Checkout is disabled/);
   else{
    assert.match(text,mode==='live'?/Live payments/i:/Test payments only/i);
    assert.match(text,/refunded or disputed/);assert.match(text,/subscriptions/);
   }
   assert.deepEqual(await panel.locator('dd').allTextContents(),disabled||mode==='missing'?[]:['12','3','1']);
   assert.doesNotMatch(text,/%/);
   assert.match(await page.locator('#owner-view').innerText(),/across live and test modes/);
   if(mode==='live'){
    await page.setViewportSize({width:390,height:940});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Course help overflows on mobile');
    await page.setViewportSize({width:1440,height:1000});
   }
   await nav(page,'home','today');
  }
  assert.deepEqual(state.reads.filter(url=>url.includes('/api/learning/')),Array(4).fill(ORIGIN+'/api/learning/billing/owner-summary'));
  assert.deepEqual(state.writes,[]);
 });
 await test('email signups distinguish consent, missing account data and stale conversions on desktop and phone',async()=>{
  for(const width of [1440,390]){
   const {page,state}=await fixture({viewport:{width,height:940}});
   await page.getByRole('button',{name:'View email signups'}).click();
   const panel=page.locator('.owner-email'),period=page.locator('#owner-email-days');
   await panel.getByText('Check connections',{exact:true}).waitFor();
   assert.match(page.url(),/#marketing\/email$/);
   assert.equal(await panel.locator('.owner-metric strong').first().textContent(),'Unavailable');
   assert.equal(await panel.locator('dl div').filter({hasText:'Chose updates on these requests'}).locator('dd').textContent(),'2');
   assert.equal(await panel.locator('dl div').filter({hasText:'Currently opted in'}).locator('dd').textContent(),'3');
   assert.match(await panel.innerText(),/Excludes your signed-in address/);
   const sources=panel.locator('.owner-email-sources section');
   assert.equal(await sources.count(),4);
   const estimate=sources.filter({hasText:'Calculator estimates'});
   assert.deepEqual(await estimate.locator('dd').allTextContents(),['2','1','3','2','1']);
   const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Email report overflows at '+width);
   await fits();
   await period.selectOption('7');
   await panel.getByText(/No requests in this period/).waitFor();
   assert.match(await panel.innerText(),/Sync the directory/);
   assert.equal(await panel.locator('.owner-email-sources').count(),0);
   await period.selectOption('90');
   await panel.getByText('1 of 3',{exact:true}).waitFor();
   assert.equal(await panel.locator('.owner-metric strong').first().textContent(),'12');
   assert.match(await panel.innerText(),/Unknown signup date/);
   await fits();
   await period.selectOption('365');
   await panel.getByText(/Some requests are newer/).waitFor();
   assert.doesNotMatch(await panel.innerText(),/1 of 3/);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'owner-email-days');
   assert.deepEqual(state.reads.filter(u=>u.includes('/api/owner/email')).map(u=>new URL(u).search),['?days=30','?days=7','?days=90','?days=365']);
   await panel.getByRole('button',{name:'Open account directory'}).click();
   assert.match(page.url(),/#students\/directory$/);
   assert.deepEqual(state.writes,[]);
  }
 });
 await test('articles remain drafts until a saved revision is separately reviewed and published',async()=>{const{page,state}=await fixture();await nav(page,'marketing','articles');await page.locator('[data-action="new-content"]').click();for(const[name,value]of Object.entries({title:'A useful student guide',slug:'a-useful-student-guide',description:'A clear explanation of transfer planning.',body:'## Begin with the school\n\nGet the exact degree requirements before choosing outside courses.'}))await page.locator('#owner-content-form [name="'+name+'"]').fill(value);await page.locator('#owner-content-form button[type="submit"]').click();await page.locator('[data-content-id="article-1"]').waitFor();assert.equal(state.articles[0].status,'draft');assert(!state.writes.some(write=>write.path.endsWith('/publish')));await page.locator('[data-content-id="article-1"]').click();await page.locator('[data-action="review-content"]').click();await page.waitForFunction(()=>!document.getElementById('owner-dialog').open);await page.locator('[data-content-id="article-1"]').click();await page.locator('[data-action="publish-content"]').click();await page.waitForFunction(()=>!document.getElementById('owner-dialog').open);assert.equal(state.articles[0].status,'published');assert.deepEqual(state.writes.filter(write=>write.path.endsWith('/review')||write.path.endsWith('/publish')).map(write=>write.body.expectedRevision),[1,1]);});
 await test('campaigns are drafts without a send or publish action and academic tools stay inside the console',async()=>{const{page,state}=await fixture();await nav(page,'marketing','campaigns');await page.locator('[data-action="new-content"]').click();assert.equal(await page.locator('[data-action="publish-content"]').count(),0);assert.match(await page.locator('#owner-dialog-body').innerText(),/does not send messages/);await page.locator('#owner-dialog-close').click();await nav(page,'degrees','research');assert.match(await page.locator('#owner-embedded-workspace').getAttribute('src'),/admin\.html\?ownerEmbed=1/);assert.match(page.url(),/owner\.html/);assert.equal(state.writes.length,0);});
 await test('the account-directory key is cleared before the secure save and is never stored in browser storage',async()=>{const{page,state}=await fixture();await nav(page,'settings','connections');await page.locator('[data-connection-id="supabase-admin"]').click();const key='sb_secret_mock_not_a_real_key';await page.locator('#owner-directory-key-form [name="apiKey"]').fill(key);await page.locator('#owner-directory-key-form button[type="submit"]').click();await page.waitForFunction(()=>!document.getElementById('owner-dialog').open);assert.equal(state.writes.at(-1).body.apiKey,key);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage})).then(value=>value.includes(key)),false);assert(!await page.locator('body').innerText().then(value=>value.includes(key)));});
 await test('Search Console is labelled manual, unknown data stays unknown, and checklist writes are explicit',async()=>{const{page,state}=await fixture();await nav(page,'marketing','seo');assert.match(await page.locator('#owner-view').innerText(),/Google API is not connected/);assert.match(await page.locator('#owner-view').innerText(),/Not imported/);assert(await page.locator('[name="googleOwnershipReported"]').isChecked());assert.equal(state.writes.length,0);await page.locator('[name="sitemapSubmittedReported"]').check();await page.locator('#owner-seo-settings-form button[type="submit"]').click();await page.waitForTimeout(30);assert.equal(state.writes.at(-1).body.revision,2);assert.equal(state.writes.at(-1).body.sitemapSubmittedReported,true);});
 await test('anonymous sign-in help requires contact consent, enforces its byte limit, and never claims an email was sent',async()=>{const{page,state}=await fixture({help:true,anonymous:true});await page.locator('.help-login-fallback summary').click();await page.locator('#help-login-form [name="email"]').fill('student@example.invalid');await page.locator('#help-login-form [name="body"]').fill('I cannot finish signing in.');await page.locator('#help-login-form button[type="submit"]').click();assert.equal(state.writes.length,0);await page.locator('[name="contactConsent"]').check();await page.locator('#help-login-form [name="body"]').fill('é'.repeat(3000));await page.locator('#help-login-form button[type="submit"]').click();await page.getByText(/Shorten your sign-in help request/).waitFor();assert.equal(state.writes.length,0);await page.locator('#help-login-form [name="body"]').fill('I cannot finish signing in.');await page.locator('#help-login-form button[type="submit"]').click();await page.getByText(/support-receipt/).waitFor();assert.equal(state.writes[0].body.contactConsent,true);assert.match(await page.locator('#help-status').innerText(),/does not send email automatically/);});
 await test('student support paginates requests and preserves the original focus after saving a reply',async()=>{const{page,state}=await fixture({help:true});await page.locator('[data-older-tickets]').click();await page.getByText('An older saved question',{exact:true}).waitFor();await page.locator('[data-ticket="ticket-1"]').click();await page.getByText('DegreeSteps support',{exact:true}).waitFor();await page.locator('#help-message-form [name="body"]').fill('Thank you, here is the detail.');await page.locator('#help-message-form button[type="submit"]').click();await page.waitForTimeout(35);assert.equal(state.writes[0].body.revision,1);await page.locator('#help-dialog-close').click();assert.equal(await page.evaluate(()=>document.activeElement.dataset.ticket),'ticket-1');});
 assert.deepEqual(errors,[]);console.log('\n'+passed+' owner-console and help browser journeys passed.');
}catch(error){console.error(error.stack||error);process.exitCode=1;}finally{await Promise.all(contexts.map(context=>context.close().catch(()=>{})));await browser?.close();}})();
