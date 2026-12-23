/* Focused UI contract checks with intercepted local assets and mocked private APIs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {HUMAN_VISITOR_UA, emulateHumanVisitor} = require('./test-support/human-visitor.cjs');
const ORIGIN = 'https://account.degreepath.test', KEY = 'degreepath-guide-v3', LINK = 'degreepath-account-link-v1';
const draft = {version:3,profile:{school:'My College',degree:'My degree'},learning:[{id:'private-source',title:'Private completed course'}],sheet:{notes:{private:'My private note'}}};
const savedState = {version:3,profile:{school:'Saved College',degree:'Saved degree'},learning:[],sheet:{notes:{}}};
const metadata = {id:'plan-1',title:'A saved plan',school:'Saved College',degree:'Saved degree',revision:2,createdAt:Date.now(),updatedAt:Date.now()};
let browser, passed = 0; const contexts = [], errors = [];
async function test(name, fn) {await fn(); passed++; console.log('PASS ' + name);}
async function setup({providers=['email','google'],configured = true,signedIn = true,recovery = false,link = null,conflict = false,viewport = {width:1440,height:1000},title = metadata.title,reject = null,expired = false,local=draft,plans=[{...metadata,title}],hash=""} = {}) {
  const context = await browser.newContext({viewport, userAgent: HUMAN_VISITOR_UA}); contexts.push(context);
  await emulateHumanVisitor(context);
  await context.addInitScript(({key,linkKey,state,link}) => {if (state && !localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(state)); if (link && !localStorage.getItem(linkKey)) localStorage.setItem(linkKey,JSON.stringify(link));}, {key:KEY,linkKey:LINK,state:local,link});
  const state = {providers,signedIn,plans,writes:[],profile:'Student',reject,expired};
  const page = await context.newPage(); page.on('pageerror',e => errors.push(e.message));
  await page.route(ORIGIN + '/**',async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (!url.pathname.startsWith('/api/')) {
      if (url.pathname === '/portal.html') return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><h1>Degree portal</h1>'});
      const filename = path.resolve('dist','.' + url.pathname);
      if (!filename.startsWith(path.resolve('dist') + path.sep) || !fs.existsSync(filename)) return route.fulfill({status:404,body:'Not found'});
      return route.fulfill({status:200,contentType:filename.endsWith('.css') ? 'text/css' : filename.endsWith('.js') ? 'application/javascript' : filename.endsWith('.json') ? 'application/json' : filename.endsWith('.woff2') ? 'font/woff2' : 'text/html',body:fs.readFileSync(filename)});
    }
    const json = (body,status = 200) => route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    const data = method !== 'GET' ? JSON.parse(request.postData() || '{}') : null;
    if (url.pathname === '/api/growth/events') return json({ok:true});
    if (data) state.writes.push({url:url.pathname,method,data});
    if (url.pathname === '/api/auth/status') return json({configured,providers:configured ? state.providers : [],recovery});
    if (url.pathname === '/api/auth/login') {state.signedIn = true; return json({ok:true,message:'Signed in.'});}
    if (url.pathname === '/api/auth/logout') {state.signedIn = false; return json({ok:true});}
    if (url.pathname === '/api/auth/forgot') return json({ok:true});
    if (url.pathname === '/api/auth/signup') return state.reject ? json({error:state.reject,field:'password',code:'password_breached'},400) : json({ok:true,needsConfirmation:true,message:'Check your email for a confirmation link. Open it in this browser to finish creating your account.'},201);
    if (url.pathname === '/api/auth/passwordchange' && state.expired) return json({error:'Your reset or sign-in session has expired. Request a new reset link.'},401);
    if (url.pathname === '/api/auth/passwordchange' && state.reject) return json({error:state.reject,field:'password',code:'password_breached'},400);
    if (url.pathname === '/api/auth/passwordchange') {state.signedIn = false; return json({ok:true,message:'Sign in with your new password.'});}
    if (url.pathname === '/api/portal/session') return json({user:state.signedIn ? {id:'student-a',alias:state.profile} : null,authConfigured:configured,limits:{maxPlans:10,maxStateBytes:524288}});
    if (url.pathname === '/api/portal/plans' && method === 'GET') return json({items:state.plans});
    if (url.pathname === '/api/portal/plans' && method === 'POST') {const item = {...metadata,id:'plan-new',title:data.title,revision:1}; state.plans.push(item); return json({item:{...item,state:data.state}},201);}
    if (url.pathname === '/api/portal/plans/plan-1' && method === 'PUT') return conflict ? json({error:'A newer version exists.',code:'revision_conflict'},409) : json({item:{...metadata,title:data.title,revision:3,state:data.state}});
    if (url.pathname === '/api/portal/plans/plan-1' && method === 'GET') return json({item:{...metadata,state:savedState}});
    if (url.pathname === '/api/portal/plans/plan-1' && method === 'DELETE') {state.plans = []; return json({ok:true});}
    if (url.pathname === '/api/portal/profile' && method === 'PATCH') {state.profile = data.alias; return json({user:{id:'student-a',alias:state.profile}});}
    return json({error:'Unknown test API.'},404);
  });
  await page.goto(ORIGIN + '/account.html' + (recovery ? '?mode=recovery' : hash),{waitUntil:'networkidle'});
  await page.locator('#account-content h1').waitFor();
  return {page,state};
}
function saveSignals(page) {
  const messages = [];
  page.on('request', request => {if (request.url() === ORIGIN+'/api/growth/events') messages.push(request.postDataJSON());});
  return messages;
}
(async () => {try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
  async function capture(page,name) {
    if(process.env.DS_ASSESSMENT_CAPTURES)await page.screenshot({path:path.join(process.env.DS_ASSESSMENT_CAPTURES,name+'.png')});
  }
  await test('the saved-plans link opens and focuses the saved list without restoring anything',async()=>{
    const {page,state}=await setup({local:null,hash:'#saved-plans'});
    await page.locator('#saved-plans[open] > summary:focus').waitFor({timeout:5000});
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),null);
    assert.deepEqual(state.writes,[]);
  });
  await test('a returning student sees real ledger progress and one course action without uploading their plan',async()=>{
    const Catalog=require('./dist/program-catalog.js'),Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js');
    const catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
    const route=catalog.pathways.find(p=>p.modelId==='tesu-general-management');
    const local=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);
    local.profile.hasPrior='none'; local.profile.learnerStage='new';
    local.learning=[{id:'approved-writing',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,creditSystem:'semester',status:'earned',grade:'A',
      evaluations:[{programId:'tesu-general-management',requirementId:'enc1010',optionId:'sophia-enc1010-3',status:'confirmed'}]}];
    const {page,state}=await setup({local,plans:[],viewport:{width:390,height:844}});
    const overview=page.locator('#account-plan-overview');
    await overview.locator('h3').waitFor({timeout:10000});
    assert.match(await overview.innerText(),/3 of 120 credits finished/);
    assert.equal(await overview.locator('progress').getAttribute('value'),'3');
    assert.match(await page.locator('[data-account-next-step]').getAttribute('href'),/^plan\.html\?course=enc1020$/);
    assert.equal(await page.locator('.account-resume .portal-primary').count(),1);
    assert.equal(await page.locator('.account-resume a[href="plan.html"]').count(),1);
    await capture(page,'account-progress-390');
    await page.locator('.account-estimates summary').click({timeout:10000});
    const estimates=await page.locator('.account-estimates').innerText();
    assert.match(estimates,/known remaining charges before aid/);
    assert.match(estimates,/if transfers are approved/);
    assert.match(estimates,/Estimated pace/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),JSON.stringify(local));
    assert.deepEqual(state.writes,[]);
  });
  await test('mobile checklist links lead to the visible worksheet action, not the closed task panel',async()=>{
    const Catalog=require('./dist/program-catalog.js'),Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js');
    const catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
    const route=catalog.pathways.find(p=>p.modelId==='curriculum-wgu-catalog-ecceaa488637ac83');
    const local=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);
    local.profile.hasPrior='none'; local.profile.learnerStage='enrolled'; local.profile.currentSchool=route.school;
    local.journey.answers={...local.journey.answers,prior:'none'};
    const {page,state}=await setup({local,plans:[],viewport:{width:390,height:844}});
    const primary=page.locator('[data-account-next-step]');
    await page.locator('#account-plan-overview h3').waitFor({timeout:10000});
    assert.equal(await primary.getAttribute('href'),'plan.html#plan-next-action');
    assert.equal(await primary.innerText(),'Review my next step');
    assert.equal(await page.locator('.account-estimates').count(),0);
    assert.deepEqual(state.writes,[]);
    await primary.click();
    const task=page.locator('#plan-next-action [data-plan-task="current-degree-audit"]');
    await task.click({timeout:10000});
    await page.locator('#sheet-task-panel[open]').waitFor({timeout:5000});
  });
  for (const width of [320,390,1440]) {
    const viewport={width,height:width===320?640:850};
    await test('a signed-in student without a plan can search directly at '+width,async()=>{
      const {page,state}=await setup({local:null,plans:[],viewport});
      const primary=page.locator('#account-content [data-account-next-step]');
      assert.equal(await primary.innerText(),'Show my options');
      assert.equal(await page.locator('#account-save-form,.account-saved').count(),0);
      assert.equal(await page.locator('.account-choice').count(),2);
      assert.equal(await page.locator('.account-profile').evaluate(el=>el.open),false);
      assert(await primary.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight-64));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.equal(await page.locator('#account-content h1').innerText(),'Welcome to DegreeSteps.');
      await capture(page,'new-account-'+width);
      if(width===1440){
        const menu=page.locator('.dp-shell-tools');
        assert(!await menu.evaluate(el=>el.open));
        await menu.locator('summary').click();
        assert(await menu.locator('a[href="compare-plans.html"]').isVisible());
        assert(await menu.locator('a[href="portal.html?view=preferences"]').isVisible());
        await menu.locator('summary').click();
      }else{
        await page.locator('.dp-shell-more-toggle').click();
        assert(await page.locator('#dp-shell-more-menu a[href="compare-plans.html"]').isVisible());
        await page.keyboard.press('Escape');
      }
      await page.locator('.account-profile > summary').click();
      assert(await page.locator('#account-profile-form').isVisible());
      await page.locator('#account-degree').fill('Business');
      await primary.click();
      await page.waitForURL(ORIGIN+'/start.html?q=Business');
      await page.locator('#start-results > *').first().waitFor({timeout:15000});
      assert.equal(await page.locator('#start-q').inputValue(),'Business');
      assert.match(await page.locator('#start-results').innerText(),/business/i);
      assert.deepEqual(state.writes,[]);
    });
    await test('a reviewed degree goes back to the worksheet and protects a changed plan at '+width,async()=>{
      const current={...draft,selectedPathwayId:'liberty-criminal-justice-online',journey:{completed:true},profile:{degree:'Criminal Justice',school:'Liberty University'}};
      const {page,state}=await setup({local:current,viewport,link:{ownerId:'student-a',planId:'plan-1',revision:2}});
      const primary=page.locator('[data-account-next-step]');
      assert.equal(await primary.getAttribute('href'),'plan.html#plan-next-action');
      assert.equal(await page.locator('.account-resume a[href="plan.html"]').count(),1);
      assert.match(await page.locator('.account-resume').innerText(),/Criminal Justice/);
      assert.equal(await page.locator('#account-save-form [value="update"]').count(),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await capture(page,'return-account-'+width);
      await page.locator('.account-save-tools > summary').click();
      await page.locator('#account-save-form [name=consent]').check();
      await page.evaluate(([key,newPlan])=>localStorage.setItem(key,JSON.stringify(newPlan)),[KEY,draft]);
      await page.locator('#account-save-form button[value=new]').click();
      await page.getByText(/Your plan or account changed/).waitFor({timeout:5000});
      assert.deepEqual(state.writes,[]);
    });
  }
  for(const width of [320,390,1280]){
    await test('signup, confirmation in a second tab and first degree search at '+width,async()=>{
      const {page,state}=await setup({signedIn:false,local:null,plans:[],viewport:{width,height:width===320?640:844},hash:'?mode=signup'});
      const email=page.locator('#account-auth-form [name=email]'),password=page.locator('#account-auth-form [name=password]');
      const submit=page.locator('#account-auth-form button[type=submit]');
      assert.equal(await submit.innerText(),'Create account');
      assert.equal(await page.locator('.account-entry .portal-primary').count(),1);
      assert(await submit.evaluate(b=>{
        const box=b.getBoundingClientRect();
        return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===b;
      }),'Create account should be visible above the mobile navigation');
      await capture(page,'signup-'+width);
      await email.fill('alex@example.test');
      await password.fill('a synthetic passphrase');
      const toggle=page.getByRole('button',{name:'Show password'});
      assert(await toggle.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.width>=44 && rect.height>=44 && parseFloat(getComputedStyle(el.form.elements.password).paddingRight)>=rect.width;
      }),'The show button needs a full tap target without covering the password');
      await toggle.click();
      assert.equal(await password.getAttribute('type'),'text');
      await page.getByRole('button',{name:'Hide password'}).click();
      assert.equal(await password.getAttribute('type'),'password');
      await submit.click();
      await page.getByRole('heading',{name:'Check your email'}).waitFor();
      assert.equal(await page.locator('#account-auth-form').count(),0);
      assert.equal(await page.locator('.account-address').innerText(),'alex@example.test');
      assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await capture(page,'email-check-'+width);
      const check=page.getByRole('button',{name:'I’ve confirmed my email'});
      await check.click();
      await page.getByText(/Open the email link in this browser first/).waitFor();
      assert.equal(await page.locator('[data-account-next-step]').count(),0);
      state.signedIn=true;
      await check.click();
      await page.locator('#account-degree').waitFor();
      await page.locator('#account-degree').fill('Business');
      await page.locator('[data-account-next-step]').click();
      await page.waitForURL('**/start.html?q=Business');
      assert.deepEqual(state.writes.map(w=>w.url),['/api/auth/signup']);
    });
  }
  await test('returning to the original signup tab opens an unchecked review of the current courses',async()=>{
    const {page,state}=await setup({signedIn:false,hash:'?mode=signup&returnTo=%2Fcourses.html'});
    await page.locator('#account-auth-form [name=email]').fill('alex@example.test');
    await page.locator('#account-auth-form [name=password]').fill('a synthetic passphrase');
    await page.locator('#account-auth-form button[type=submit]').click();
    await page.getByRole('heading',{name:'Check your email'}).waitFor();
    state.signedIn=true;
    await page.getByRole('button',{name:'I’ve confirmed my email'}).click();
    await page.locator('#plan-save-form').waitFor();
    assert.equal(await page.locator('#plan-save-form [name=consent]').isChecked(),false);
    assert.equal(page.url(),ORIGIN+'/courses.html');
    assert.deepEqual(state.writes.map(w=>w.url),['/api/auth/signup']);
  });
  await test('switching modes keeps only the email and offers a clear way to correct it',async()=>{
    const {page,state}=await setup({signedIn:false,hash:'?mode=signup&returnTo=%2Fcourses.html'});
    const email=page.locator('#account-auth-form [name=email]'),password=page.locator('#account-auth-form [name=password]');
    const submit=page.locator('#account-auth-form button[type=submit]');
    await page.evaluate(()=>sessionStorage.setItem('degreesteps-plan-save-intent-v1','previous'));
    await email.fill('typo@example.test');await password.fill('a synthetic passphrase');await submit.click();
    await page.getByText(/review what you want to save/).waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('degreesteps-plan-save-intent-v1')),null);
    await page.getByRole('button',{name:'Change email'}).click();
    assert.equal(await email.inputValue(),'typo@example.test');assert.equal(await password.inputValue(),'');
    await email.fill('alex@example.test');await password.fill('private password');
    await page.locator('[data-action=login-mode]').click();
    assert.equal(await password.inputValue(),'');
    await page.getByRole('button',{name:'Forgot password?'}).click();
    assert.equal(await email.inputValue(),'alex@example.test');
    assert.equal(await password.count(),0);
    await submit.click();
    await page.getByText(/open the reset link in this browser/i).waitFor();
    await page.getByRole('button',{name:'Back to sign in'}).click();
    assert.equal(await email.inputValue(),'alex@example.test');
    assert.equal(await password.inputValue(),'');
    assert.equal(await page.locator('.account-google').getAttribute('href'),'/auth/google?returnTo=%2Fcourses.html');
    assert.deepEqual(state.writes.map(w=>w.url),['/api/auth/signup','/api/auth/forgot']);
    assert(!page.url().includes('example.test'));
    assert(!await page.evaluate(()=>JSON.stringify([sessionStorage,localStorage]).includes('@example.test')));
  });
  await test('leaving signup to explore cancels the previous request to save',async()=>{
    const {page,state}=await setup({signedIn:false,hash:'?mode=signup&returnTo=%2Fplan.html'});
    await page.evaluate(()=>sessionStorage.setItem('degreesteps-plan-save-intent-v1','previous'));
    await page.locator('.account-auth-foot a[href="start.html"]').click();
    await page.waitForURL('**/start.html');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('degreesteps-plan-save-intent-v1')),null);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('degreepath-auth-return-v1')),null);
    assert.deepEqual(state.writes,[]);
  });
  await test('Google-only and temporarily unavailable providers have no dead email controls',async()=>{
    for (const providers of [['google'],[]]) {
      const {page,state}=await setup({signedIn:false,providers});
      assert.equal(await page.locator('#account-auth-form,[data-action=signup-mode]').count(),0);
      assert.equal(await page.locator('.account-google').count(),providers.length);
      if(!providers.length){
        state.providers=['email'];
        await page.getByRole('button',{name:'Try again'}).click();
        await page.locator('#account-auth-form').waitFor();
        assert.equal(await page.locator('.account-google').count(),0);
      }
      assert.equal(state.writes.length,0);
    }
  });
  await test('unconfigured accounts show an honest draft path with no pretend login or Google action',async () => {
    const {page,state} = await setup({configured:false,signedIn:false});
    assert.equal(await page.locator('#account-auth-form').count(),0); assert.equal(await page.locator('a[href*="auth/google"]').count(),0);
    assert.match(await page.locator('#account-content').innerText(),/Sign-in is being connected/);
    assert(await page.getByRole('link',{name:'Build my plan',exact:true}).isVisible()); assert.equal(state.writes.length,0);
    assert.match(await page.locator('meta[name="robots"]').getAttribute('content'),/noindex/);
  });
  await test('configured email and Google access leads to an authenticated account without uploading a draft',async () => {
    const {page,state} = await setup({signedIn:false});
    const google = page.getByRole('link',{name:'Continue with Google'}); assert.equal(await google.getAttribute('target'),'_top'); assert.match(await google.getAttribute('href'),/^\/auth\/google\?/);
    await page.locator('[name="email"]').fill('student@example.invalid'); await page.locator('[name="password"]').fill('a strong test password');
    await page.locator('#account-auth-form button[type="submit"]').click(); await page.locator('.account-save-tools > summary').click(); await page.locator('#account-save-form').waitFor();
    assert.deepEqual(state.writes.map(write => write.url),['/api/auth/login']);
  });
  await test('saving a private draft requires the visible consent checkbox before the explicit save',async () => {
    const {page,state} = await setup(), events = saveSignals(page); assert.equal(state.writes.length,0);
    await page.locator('.account-save-tools > summary').click();
    const save = page.locator('#account-save-form button[value="new"]'); await save.click(); assert.equal(state.writes.length,0); assert.deepEqual(events,[]);
    await page.locator('#account-save-form [name="consent"]').check(); await save.click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('degreepath-account-link-v1'))?.planId === 'plan-new');
    await page.waitForLoadState('networkidle');
    assert.deepEqual(events,[{event:'save_requested',context:'workspace'},{event:'account_plan_saved',context:'workspace'},{event:'saved_day',context:'workspace'}]);
    const upload = state.writes.find(write => write.url === '/api/portal/plans'); assert(upload.data.consent); assert.deepEqual(upload.data.state,draft);
    assert.equal(state.writes.filter(write => write.url === '/api/portal/plans').length,1);
  });
  await test('a stale account update offers a new copy and never retries with a forced revision',async () => {
    const {page,state} = await setup({conflict:true,local:{...draft,profile:savedState.profile},hash:'#account-save-form',link:{ownerId:'student-a',planId:'plan-1',revision:2}}), events = saveSignals(page);
    await page.locator('#account-save-form [name="consent"]').check(); await page.locator('#account-save-form button[value="update"]').click();
    await page.getByText('A newer account version exists.',{exact:true}).waitFor();
    assert.equal(await page.locator('#account-save-form button[value="update"]').count(),0);
    assert(await page.locator('#account-save-form button[value="new"]').isVisible());
    const updates = state.writes.filter(write => write.method === 'PUT');
    assert.equal(updates.length,1); assert.equal(updates[0].data.revision,2);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(events,[{event:'save_requested',context:'workspace'},{event:'save_failed',context:'workspace'}]);
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)),KEY),{...draft,profile:savedState.profile});
  });
  await test('opening an older plan preserves the device course collection and private notes',async () => {
    const {page,state} = await setup(); await page.locator('.account-saved > summary').click(); await page.locator('[data-open-plan="plan-1"]:not([data-account-next-step])').click();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)),KEY),draft); assert.equal(state.writes.length,0);
    assert.match(await page.locator('.account-inline-confirm').innerText(),/current courses and private notes stay/);
    await page.locator('[data-confirm-open="plan-1"]').click(); await page.waitForURL('**/portal.html');
    const opened = await page.evaluate(key => JSON.parse(localStorage.getItem(key)),KEY);
    assert.deepEqual(opened.profile,savedState.profile); assert.deepEqual(opened.learning,draft.learning); assert.deepEqual(opened.sheet.notes,draft.sheet.notes);
    assert.equal((await page.evaluate(key => JSON.parse(localStorage.getItem(key)),LINK)).ownerId,'student-a');
  });
  await test('sign-out removes the account marker and keeps the private device copy with clear copy',async () => {
    const {page} = await setup({link:{ownerId:'student-a',planId:'plan-1',revision:2}});
    await page.getByRole('button',{name:'Sign out',exact:true}).click(); await page.locator('#account-auth-form').waitFor();
    assert.equal(await page.evaluate(key => localStorage.getItem(key),LINK),null); assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)),KEY),draft);
    assert.match(await page.locator('#account-status').innerText(),/Your plan on this device is still here/);
  });
  await test('password recovery takes priority over the already authenticated dashboard',async () => {
    const {page,state} = await setup({recovery:true});
    assert.equal(await page.locator('h1').innerText(),'Choose a new password');
    await page.locator('[name="password"]').fill('my replacement password'); await page.locator('#account-auth-form button[type="submit"]').click();
    await page.getByRole('heading',{name:'Welcome back.',exact:true}).waitFor(); assert.equal(state.writes[0].url,'/api/auth/passwordchange');
  });
  const BREACH = 'This password has shown up in a known data breach, so it isn’t safe to use. Please choose a different one.';
  const SHOTS = process.env.PWNED_SHOTS;
  for (const [label,viewport] of [['desktop 1280',{width:1280,height:900}],['mobile 390',{width:390,height:844}]]) {
    await test('a breached password at sign-up is explained under the password field and nothing is lost (' + label + ')',async () => {
      const {page,state} = await setup({signedIn:false,viewport,reject:BREACH});
      await page.getByRole('button',{name:'Create account',exact:true}).click();
      assert.match(await page.locator('#account-password-hint').innerText(),/at least 12 characters/);
      assert.doesNotMatch(await page.locator('#account-password-hint').innerText(),/data breach/,'the hint never promises a breach check that may be off');
      assert.equal(await page.locator('#account-password-error').isVisible(),false);
      await page.locator('[name="email"]').fill('student@example.invalid'); await page.locator('[name="password"]').fill('password1234');
      const submit = page.locator('#account-auth-form button[type="submit"]'); await submit.click();
      await page.locator('#account-password-error:not([hidden])').waitFor();
      assert.equal(await page.locator('#account-password-error').innerText(),BREACH);
      assert.equal(await page.locator('[name="password"]').getAttribute('aria-invalid'),'true');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')),'password','password field is focused');
      assert.equal(await page.locator('[name="password"]').inputValue(),'password1234'); assert.equal(await page.locator('[name="email"]').inputValue(),'student@example.invalid');
      assert.equal(await submit.isEnabled(),true); assert.equal(await submit.innerText(),'Create account');
      assert.equal(await page.locator('#account-error').isVisible(),false); assert.equal(await page.locator('.account-form-error').innerText(),'');
      const gap = await page.evaluate(() => {const i = document.querySelector('[name="password"]').getBoundingClientRect(), e = document.querySelector('#account-password-error').getBoundingClientRect(); return {gap:e.top - i.bottom,visible:e.top >= 0 && e.bottom <= innerHeight,overflow:document.documentElement.scrollWidth - innerWidth};});
      assert(gap.gap >= 0 && gap.gap < 40,'message sits directly under the field: ' + gap.gap); assert(gap.visible,'message is in view without scrolling'); assert(gap.overflow <= 1);
      assert.match(await page.locator('[name="password"]').getAttribute('aria-describedby'),/account-password-error/);
      if (SHOTS) await page.screenshot({path:path.join(SHOTS,'signup-breached-' + viewport.width + '.png')});
      // Editing the password clears the message; a different password then goes through.
      await page.locator('[name="password"]').fill('a much longer fresh passphrase'); assert.equal(await page.locator('#account-password-error').isVisible(),false);
      assert.equal(await page.locator('[name="password"]').getAttribute('aria-invalid'),null);
      state.reject = null; await submit.click(); await page.locator('.account-inbox').getByText(/confirmation link/).waitFor();
      assert.equal(state.writes.filter(write => write.url === '/api/auth/signup').length,2);
    });
  }
  for (const [label,viewport] of [['desktop 1280',{width:1280,height:900}],['mobile 390',{width:390,height:844}]]) {
    await test('a breached reset password keeps the reset form open and usable (' + label + ')',async () => {
      const {page,state} = await setup({recovery:true,viewport,reject:BREACH});
      assert.match(await page.locator('#account-password-hint').innerText(),/at least 12 characters/);
      await page.locator('[name="password"]').fill('password1234'); await page.locator('#account-auth-form button[type="submit"]').click();
      await page.locator('#account-password-error:not([hidden])').waitFor();
      assert.equal(await page.locator('#account-password-error').innerText(),BREACH); assert.equal(await page.locator('h1').innerText(),'Choose a new password');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')),'password'); assert.equal(await page.locator('[name="password"]').inputValue(),'password1234');
      assert.equal(await page.locator('#account-auth-form button[type="submit"]').isEnabled(),true);
      if (SHOTS) await page.screenshot({path:path.join(SHOTS,'reset-breached-' + viewport.width + '.png')});
      state.reject = null; await page.locator('[name="password"]').fill('a much longer fresh passphrase'); await page.locator('#account-auth-form button[type="submit"]').click();
      await page.getByRole('heading',{name:'Welcome back.',exact:true}).waitFor();
    });
  }
  await test('an expired reset link leads straight to requesting a new one, never a dead end',async () => {
    const {page} = await setup({recovery:true,expired:true,signedIn:false,viewport:{width:390,height:844}});
    await page.locator('[name="password"]').fill('a much longer fresh passphrase'); await page.locator('#account-auth-form button[type="submit"]').click();
    await page.getByRole('heading',{name:'Reset your password',exact:true}).waitFor();
    assert.match(await page.locator('#account-status').innerText(),/reset link has expired/); assert(await page.locator('[name="email"]').isVisible());
    assert(await page.getByRole('button',{name:'Send reset link',exact:true}).isEnabled());
  });
  await test('saved titles render as plain text and account controls fit a 320px viewport',async () => {
    const title = '<img src=x onerror="window.accountXSS=true">';
    const {page} = await setup({viewport:{width:320,height:760},title,local:null});
    const heading = page.locator('.account-resume h2');
    assert.equal(await heading.innerText(),title);
    assert(await heading.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.locator('[data-account-next-step]').click();
    await page.locator('[data-confirm-open]').waitFor();
    assert.equal(await page.locator('.account-plan h3').innerText(),title); assert.equal(await page.locator('.account-plan img').count(),0);
    assert(!await page.evaluate(() => window.accountXSS));
    const next = page.locator('[data-account-next-step]');
    assert.equal(await next.innerText(),'Open saved plan');
    assert(await next.evaluate(button => button.scrollWidth <= button.clientWidth + 1),'Continue title fits inside its button');
    const size = await page.evaluate(() => ({
      scroll:document.documentElement.scrollWidth, width:innerWidth,
      overflow:[...document.querySelectorAll('body *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1)
        .map(node => [node.tagName,node.id,node.className,node.getBoundingClientRect().right]).slice(0,5)
    }));
    assert(size.scroll <= size.width + 1,JSON.stringify(size));
  });
  assert.deepEqual(errors,[]); console.log('\n' + passed + ' account UI journeys passed.');
} catch (error) {console.error(error.stack || error); process.exitCode = 1;} finally {await Promise.all(contexts.map(context => context.close().catch(() => {}))); await browser?.close();}})();
