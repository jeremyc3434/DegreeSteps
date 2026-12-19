/* Account controls never upload a private device draft without an explicit action. */
(function () {
  'use strict';
  const Account = window.DegreeAccount, $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const params = new URLSearchParams(location.search), Return = window.DegreeAccountReturn;
  let returnStorage = null; try {returnStorage = window.sessionStorage;} catch { /* Sign-in works when session storage is blocked. */ }
  const returnPath = Return?.resolve(location.search,returnStorage,location.origin) || '/account.html';
  function forgetSaveConsent(){
    try{returnStorage?.removeItem('degreesteps-plan-save-intent-v1');}catch{}
  }
  // Keep the return destination on a cancelled sign-in, never permission to upload.
  if(params.has('authError')||params.get('mode')==='recovery'||returnPath==='/account.html')forgetSaveConsent();
  const savedDestination = Return?.isSavedDestination?.(returnPath) === true;
  let user = null, items = [], authStatus = {configured:false,providers:[]}, mode = params.get('mode') === 'recovery' ? 'recovery' : params.get('mode') === 'signup' ? 'signup' : 'login', pending = null, conflictId = null;
  let saveReview = null;
  let actionPending = false, migration = null, migrationNotice = '', accountUnavailable = false, verifiedIdentity = null;
  let ownerEntry = {userId:null,checked:false,authorized:false}, ownerEntrySequence = 0;
  async function checkOwnerEntry(identity) {
    const id = identity?.id;
    if (!id) {ownerEntrySequence++; ownerEntry = {userId:null,checked:false,authorized:false}; return;}
    if (ownerEntry.userId !== id) {ownerEntrySequence++; ownerEntry = {userId:id,checked:false,authorized:false};}
    if (ownerEntry.checked || typeof window.fetch !== 'function') return;
    ownerEntry.checked = true;
    const sequence = ++ownerEntrySequence;
    try {
      const response = await window.fetch('/api/owner/session',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
      const data = response.ok ? await response.json() : null;
      if (sequence !== ownerEntrySequence || user?.id !== id) return;
      ownerEntry.authorized = response.ok && data?.authorized === true && data?.owner?.id === id;
    } catch {if (sequence !== ownerEntrySequence || user?.id !== id) return; ownerEntry.authorized = false;}
    const link = $('account-owner-console-link');
    if (link) link.hidden = !ownerEntry.authorized;
    const entry = $('account-owner-console-entry'); if (entry) entry.hidden = !ownerEntry.authorized;
  }
  function ownerConsoleLink() {return '<a id="account-owner-console-link" class="portal-secondary" href="/owner.html"'+(ownerEntry.userId===user?.id&&ownerEntry.authorized?'':' hidden')+'>Owner console →</a>';}
  function migrationItems() {return Array.isArray(migration?.items) ? migration.items : [];}
  async function loadMigration({keepNotice = false} = {}) {
    migration = null; if (!keepNotice) migrationNotice = '';
    try {migration = await Account.api('/migration');}
    catch (cause) {
      if (![404,501].includes(cause.status)) migrationNotice = 'We could not check your older saved plans. Your device draft is safe. Try again below.';
    }
  }
  const button = (action,label,secondary = false) => '<button type="button" class="portal-' + (secondary ? 'secondary' : 'primary') + '" data-action="' + action + '">' + esc(label) + '</button>';
  const field = (name,label,value = '',attributes = '') => '<label class="portal-field"><span>' + esc(label) + '</span><input name="' + name + '" value="' + esc(value) + '" ' + attributes + '></label>';
  function notice(message) {$('account-status').textContent = message;}
  function error(message) {$('account-error').hidden = !message; $('account-error').textContent = message || '';}
  function clearPasswordError(form) {
    const input = form?.querySelector?.('[name="password"]'), target = form?.querySelector?.('#account-password-error');
    if (target) {target.textContent = ''; target.hidden = true;}
    input?.removeAttribute?.('aria-invalid');
  }
  // A rejected password is explained right under the password field. The typed
  // values stay in place, the field takes focus and the form stays usable.
  function passwordError(form,message) {
    const input = form?.querySelector?.('[name="password"]'), target = form?.querySelector?.('#account-password-error');
    if (!input || !target) {formError(form,message); return;}
    target.textContent = message; target.hidden = false; input.setAttribute('aria-invalid','true'); input.focus();
  }
  function formError(form,message) {const target = form?.querySelector('.account-form-error'); if (target) target.textContent = message; else error(message);}
  function storageDraft() {return Account.deviceDraft();}
  function date(value) {const d = new Date(typeof value === 'number' && value < 1e12 ? value * 1000 : value); return Number.isNaN(d.valueOf()) ? 'Date unavailable' : d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
  function savedGuideLink(){
    const back=new URL(returnPath,location.origin);
    if(back.pathname==='/saved.html')return '<a href="/high-school/dual-enrollment/">Browse the high school guide</a>';
    back.searchParams.delete('save');
    return '<a href="'+esc(back.pathname+back.search+back.hash)+'">Return to the guide</a>';
  }
  function recoveryBody() {
    if(savedDestination)return '<div class="account-shell account-auth account-recovery"><h1>We couldn’t open Saved.</h1><p class="account-lede">Try again in a moment.</p><div class="account-recovery-actions">'+button('retry-account','Try again')+button('signout','Sign out',true)+savedGuideLink()+'</div></div>';
    const hasDraft = Boolean(storageDraft());
    const explanation = verifiedIdentity ? 'You’re signed in, but we couldn’t load your saved plans. Try again, or sign out and sign back in.' : 'Try again to load your saved plans, or sign out and sign back in.';
    return '<div class="account-shell account-auth account-recovery"><h1>We couldn’t load your saved plans.</h1><p class="account-lede">' + explanation + '</p><div class="account-recovery-actions">' + button('retry-account','Try again') + button('signout','Sign out',true) + '<a class="account-text-button" href="' + (hasDraft ? 'plan.html' : 'portal.html') + '">' + (hasDraft ? 'Open my plan' : 'Build my plan') + ' →</a></div><p class="account-meta">' + (hasDraft ? 'This does not change the plan on this device.' : 'Your saved plans have not been changed.') + '</p></div>';
  }
  async function recoverAccount() {
    if (mode === 'recovery' && authStatus.recovery) {accountUnavailable = false; error(''); notice(''); render(); return;}
    verifiedIdentity = user;
    if (!verifiedIdentity) {
      try {
        const identity = await Account.auth('/session');
        if (identity && Object.prototype.hasOwnProperty.call(identity,'user')) {
          verifiedIdentity = identity.user;
          if (!identity.user) {user = null; items = []; accountUnavailable = false; error(''); render(); notice(savedDestination ? 'Sign in to open Saved.' : 'Sign in to open your saved plans.'); return;}
        }
      } catch { /* Recovery controls remain usable when either service is unavailable. */ }
    }
    accountUnavailable = true; pending = null; error(''); notice(''); render();
  }
  // The only destination used for navigation is the validated return path.
  // Keep addresses in this tab's form only, never in a URL or browser storage.
  const destination = returnPath.split(/[?#]/,1)[0];
  const savePages = new Set(['/plan.html','/courses.html','/portal.html','/degree-audit.html','/compare-plans.html','/credits-worth.html','/week.html']);
  function authTask(signup) {
    if (savedDestination) return destination === '/saved.html'
      ? ['Open your saved items','Your bookmarks and notes are private.']
      : ['Save to your portal','Return to this guide section to save it and add a note.'];
    const tasks = {
      '/learn.html':['Open your course workspace.','Sign in to work on assignments, study your courses and return to your saved work.'],
      '/assignment.html':['Continue your assignment','You’ll go straight back to your work.'],
      '/request-plan.html':['Build your degree plan','You’ll return to your degree request.'],
      '/help.html':['Get help with your plan','You’ll return to your private support requests.'],
      '/community.html':['Join the conversation','You’ll return to the community where you left off.'],
      '/school.html':['Continue to your school','You choose what to share with an advisor.'],
      '/plan.html':['Save your plan.','Save your plan to your free account so you can come back to it on any device.'],
      '/courses.html':['Save your courses','You’ll return to My courses after signing in.'],
      '/week.html':['Save your plan','You’ll return to your week after signing in.'],
      '/compare-plans.html':['Keep your plan','You’ll return to your degree comparison.'],
      '/credits-worth.html':['Save your plan','You’ll return to the credit calculator.'],
      '/degree-audit.html':['Save your plan','You’ll return to your degree audit.'],
      '/portal.html':['Save your plan','Pick up where you left off on any device.']
    };
    return tasks[destination] || (signup
      ? ['Create a free account','Next, find a degree or bring in your courses.']
      : ['Welcome back.','Sign in to pick up where you left off.']);
  }
  const authLink=(action,label)=>'<button type="button" class="account-auth-link" data-action="'+action+'">'+label+'</button>';
  function emailStep(reset,address) {
    const next = reset ? 'If you have an account, open the reset link in this browser to choose a new password.'
      : 'Open the confirmation link in this browser.' + (savePages.has(destination)
        ? ' Then review what you want to save.' : destination==='/account.html'
        ? ' You can then choose a degree or add courses.' : ' You’ll return to where you left off.');
    return '<div class="account-shell account-auth account-entry account-inbox">'+
      '<div class="account-envelope" aria-hidden="true">'+accountIcon('mail')+'</div>'+
      '<h1>Check your email</h1><p class="account-address">'+esc(address)+'</p>'+
      '<p class="account-lede">'+next+'</p>'+
      (reset ? button('login-mode','Back to sign in') : button('check-confirmation','I’ve confirmed my email'))+
      '<p class="account-form-error" id="account-inbox-status" role="status"></p>'+
      '<div class="account-auth-foot">'+authLink(reset?'forgot-mode':'signup-mode','Change email')+
      (reset?'':authLink('login-mode','Sign in instead'))+'</div></div>';
  }
  function authBody() {
    const recovery = mode === 'recovery' && authStatus.recovery;
    const forgot = mode === 'forgot', signup = mode === 'signup';
    const providers = authStatus.configured && Array.isArray(authStatus.providers) ? authStatus.providers : [];
    const emailEnabled = providers.includes('email'), googleEnabled = providers.includes('google');
    const browse = savedDestination ? savedGuideLink() : '<a href="start.html">Explore degrees</a>'+
      (destination==='/account.html'&&!signup?'<a href="portal.html?view=preferences">My preferences</a>':'');
    if (!recovery && !emailEnabled && !googleEnabled) {
      const setup = !authStatus.configured && !savedDestination;
      return '<div class="account-shell account-auth account-entry"><h1>'+(savedDestination?'Saved items':setup?'Sign-in is being connected':'Can’t sign in right now')+'</h1>'+
        '<p class="account-lede">'+(setup?'You can still choose a degree and start planning.':'Sign-in is temporarily unavailable. Please try again.')+'</p>'+
        (setup?'<a class="portal-primary" href="portal.html">Build my plan</a>':button('retry-account','Try again'))+
        '<div class="account-auth-foot">'+browse+'</div></div>';
    }
    const [title,subtitle] = recovery ? ['Choose a new password','You’ll sign in with it afterward.']
      : forgot ? ['Reset your password','Enter your account email to request a reset link.'] : authTask(signup);
    const switchMode = !forgot && !recovery && emailEnabled ? '<div class="account-switch">'+
      (signup ? 'Already a member? '+authLink('login-mode','Sign in') : 'New here? '+authLink('signup-mode','Create account'))+'</div>' : '';
    const google = googleEnabled && !forgot && !recovery
      ? '<a class="portal-secondary account-google" href="/auth/google?returnTo='+esc(encodeURIComponent(returnPath))+'" target="_top">Continue with Google</a>'+
        (emailEnabled?'<div class="account-divider">or use email</div>':'') : '';
    const newPassword = signup || recovery;
    const password = forgot ? '' : '<div class="account-password-wrap">'+
      field('password',recovery?'New password':'Password','','type="password" autocomplete="'+(newPassword?'new-password':'current-password')+'" minlength="'+(newPassword?'12':'1')+'" maxlength="128" aria-describedby="account-password-error'+(newPassword?' account-password-hint':'')+'" required')+
      '<button type="button" data-action="toggle-password" aria-label="Show password">Show</button></div>'+
      '<p class="account-field-error" id="account-password-error" role="alert" hidden></p>'+
      (newPassword ? '<p class="account-meta" id="account-password-hint">Use at least 12 characters.</p>' : authLink('forgot-mode','Forgot password?'));
    const emailForm = emailEnabled || recovery ? '<form id="account-auth-form">'+
      (recovery?'':field('email','Email address','','type="email" autocomplete="email" maxlength="254" required'))+
      password+'<p class="account-form-error" role="alert"></p><button class="portal-primary" type="submit">'+
      (recovery?'Save new password':forgot?'Send reset link':signup?'Create account':'Sign in')+'</button></form>' : '';
    const footer = forgot || recovery ? authLink('login-mode','Back to sign in') : browse+'<a href="privacy/">Privacy</a>';
    return '<div class="account-shell account-auth account-entry"><h1>'+title+'</h1><p class="account-lede">'+subtitle+'</p>'+
      switchMode+google+emailForm+'<div class="account-auth-foot">'+footer+'</div></div>';
  }
  function showEmailStep(reset,address) {
    // Keep a fresh form submission from creating a second upload in the original
    // tab if the link is opened in another tab. The destination is retained.
    forgetSaveConsent();
    Account.invalidate();
    notice('');
    $('account-content').innerHTML = emailStep(reset,address);
    focusHeading();
  }
  function focusHeading() {
    const heading=$('account-content').querySelector('h1');
    heading?.setAttribute('tabindex','-1');
    heading?.focus();
  }
  function confirmHTML(kind,item) {
    if (pending?.kind !== kind || pending.id !== item.id) return '';
    if (kind === 'open') return '<div class="account-inline-confirm"><p>Open this degree and its plan settings. Your current courses and private notes stay with you. If an older course record differs, we keep your current version and save the older details for review.</p><div class="portal-actions">' + button('backup','Download backup',true) + '<button type="button" class="portal-primary" data-confirm-open="' + esc(item.id) + '">Open this saved plan</button>' + button('cancel','Cancel',true) + '</div></div>';
    return '<div class="account-inline-confirm"><p>Delete this saved account copy? The draft on this device will stay where it is.</p><div class="portal-actions"><button type="button" class="portal-secondary account-danger" data-confirm-delete="' + esc(item.id) + '">Delete saved copy</button>' + button('cancel','Keep it',true) + '</div></div>';
  }
  function planList() {
    const linked = saveReview?.expectedLink;
    return '<ul class="account-plan-list">' + items.map(item => '<li class="account-plan">' + (linked?.planId === item.id ? '<span class="account-current">Current plan</span>' : '') + '<h3>' + esc(item.title) + '</h3><p>' + esc([item.degree,item.school].filter(Boolean).join(' · ')) + '</p><p>Updated ' + esc(date(item.updatedAt)) + '</p><div class="portal-actions"><button type="button" class="portal-secondary" data-open-plan="' + esc(item.id) + '">Open plan</button><button type="button" class="portal-secondary" data-download-plan="' + esc(item.id) + '">Download</button><button type="button" class="account-text-button account-danger" data-delete-plan="' + esc(item.id) + '">Delete</button></div>' + confirmHTML('open',item) + confirmHTML('delete',item) + '</li>').join('') + '</ul>';
  }
  function measureSave(event) {
    try {window.dispatchEvent(new CustomEvent('DegreeSteps:growth',{detail:{event,context:'workspace'}}));} catch { /* Optional measurement cannot block a save. */ }
  }
  function uploadForm(state,saved,conflict) {
    const title = saved?.title || state.profile.degree || (state.learning.length ? 'My courses' : 'My degree plan');
    return '<p>' + esc(state.profile.degree || title) + (state.profile.school ? '<br>' + esc(state.profile.school) : '') + '</p><form id="account-save-form">' + field('title','Plan name',title,'maxlength="160" minlength="3" required') + '<label class="account-consent"><input name="consent" type="checkbox" required><span>Save my plan, including my courses and notes, to my account.</span></label><p class="account-form-error" role="alert"></p>' + (conflict ? '<div class="portal-notice warning"><strong>A newer account version exists.</strong><p>Open it before updating, or save this device draft as a new copy. We haven’t overwritten either version.</p></div>' : '') + '<div class="portal-actions">' + (saved && !conflict ? '<button class="portal-primary" type="submit" name="intent" value="update">Save changes</button>' : '') + '<button class="' + (saved && !conflict ? 'portal-secondary' : 'portal-primary') + '" type="submit" name="intent" value="new">' + (saved ? 'Save as a separate plan' : 'Save plan') + '</button></div></form><div class="portal-links"><button type="button" data-action="backup">Download backup</button></div>';
  }
  function migrationPanel() {
    const older = migrationItems(), available = migration?.available === true && typeof migration.manifest === 'string';
    const needsRecovery = migration?.status === 'conflict';
    if (!available && !needsRecovery && !migrationNotice) return '';
    const count = older.length, countLabel = count === 1 ? '1 saved plan' : count + ' saved plans';
    return '<section class="account-panel" id="account-migration"><h2>Bring your saved plans with you</h2><p>' + esc(available ? 'We found ' + countLabel + ' from your earlier account. Move them here to keep using them with your current account.' : 'Your earlier saved plans need another check before they can be moved. You can keep a private backup while we resolve this.') + '</p>' + (migrationNotice ? '<p class="portal-notice warning" role="status">' + esc(migrationNotice) + '</p>' : '') + (older.length ? '<details><summary>See ' + countLabel + '</summary><ul>' + older.map(item => '<li>' + esc(item.title || item.degree || 'Saved degree plan') + (item.school ? ' · ' + esc(item.school) : '') + '</li>').join('') + '</ul></details>' : '') + (available ? '<form id="account-migration-form"><label class="account-consent"><input name="consent" type="checkbox" required><span>I want to move these previously saved plans into my current account.</span></label><p class="account-form-error" role="alert"></p><button class="portal-primary" type="submit">Move my saved plans</button></form>' : '') + '<div class="portal-links">' + (migration ? '<button type="button" data-action="migration-backup">Download older plans backup</button>' : '') + '<button type="button" data-action="migration-refresh">Check saved plans again</button></div><p class="account-meta">Moving account copies does not change your courses, notes, or working draft on this device.</p></section>';
  }
  function restoreReview() {
    const state = storageDraft(), review = state?.accountRestoreReview;
    const courses = Array.isArray(review?.courses) ? review.courses : [], notes = Array.isArray(review?.notes) ? review.notes : [];
    if (!courses.length && !notes.length) return '';
    const facts = record => [record?.provider,record?.code,typeof record?.credits === 'number' ? record.credits + ' ' + (record.creditSystem || 'source') + ' credits' : 'Credits need checking',({earned:'Finished','in-progress':'Taking now',planned:'Planned',saved:'Considering'})[record?.status] || record?.status].filter(Boolean).join(' · ');
    return '<section class="account-panel" id="account-restore-review"><h2>Your current courses are safe</h2><p>These older details differed from your course collection. We kept them here for reference; they do not add credits or change school approvals.</p><a class="portal-primary" href="portal.html">Continue to my plan</a><details><summary>Review ' + (courses.length + notes.length) + ' saved differences</summary>' + courses.map(entry => {
      const current = state.learning.find(record => record.id === entry.currentRecordId), saved = entry.savedRecord;
      return '<div class="account-plan"><h3>' + esc(saved?.title || 'Older course record') + '</h3><p><strong>Kept in My courses:</strong> ' + esc(current ? facts(current) : 'Your current course records were kept separately.') + '</p><p><strong>Older saved details:</strong> ' + esc(facts(saved)) + '</p></div>';
    }).join('') + notes.map(entry => '<div class="account-plan"><h3>Private note · ' + esc((entry.path || []).join(' / ')) + '</h3><p><strong>Current note:</strong> ' + esc(entry.currentNote) + '</p><p><strong>Older saved note:</strong> ' + esc(entry.savedNote) + '</p></div>').join('') + '</details><p class="account-meta">You can download a private backup containing these details.</p></section>';
  }
  function recentPlan() {
    const linked = Account.linkedPlan(user);
    return items.find(item => item.id === linked?.planId) || [...items].sort((a,b) =>
      (Number(new Date(b.updatedAt))||0) - (Number(new Date(a.updatedAt))||0))[0];
  }
  // A worksheet can be created without going through the recommendations quiz.
  // Ignore sample worksheets and empty drafts left by a visit to the planner.
  function hasWorksheet(draft) {
    return Boolean(draft && !draft.sheet?.isExample && (draft.selectedPathwayId || draft.profile?.pathwayId));
  }
  function accountIcon(kind) {
    const paths = {
      mail:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
      search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
      courses:'<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h5"/>',
      quiz:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/>',
      next:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
      plan:'<path d="m2 9 10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7"/>'
    };
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[kind]+'</svg>';
  }
  function startChoices() {
    const option=(icon,href,name,description)=>'<a class="account-choice" href="'+href+'">'+accountIcon(icon)+'<span><strong>'+name+'</strong><span>'+description+'</span></span>'+accountIcon('next')+'</a>';
    return '<section class="account-launch" aria-labelledby="degree-search-title">'+
      '<form class="account-degree-search" action="start.html" method="get" role="search" aria-labelledby="degree-search-title">'+
        '<h2 id="degree-search-title"><label for="account-degree">What do you want to study?</label></h2>'+
        '<div class="account-query">'+accountIcon('search')+'<input id="account-degree" name="q" type="search" maxlength="80" placeholder="School or subject" enterkeyhint="search" autocomplete="off">'+
        '<button type="submit" class="portal-primary" data-account-next-step>Show my options</button></div>'+
      '</form><div class="account-choices">'+
        option('courses','import-courses.html?from=degrees','Use my courses','Upload a transcript or spreadsheet.')+
        option('quiz','start.html?step=quiz','Help me choose','Answer 5 quick questions.')+
      '</div></section>';
  }
  // Only fetch public curriculum data for a real worksheet. The draft stays here.
  async function planData(name) {
    const response=await fetch('data/'+name+'.json');
    if(!response.ok)throw Error('Plan data unavailable');
    return response.json();
  }
  async function estimateSummary(draft) {
    const {state,program,plan}=draft, view=window.DegreePlanEstimateView;
    const settings={...state.scenarios?.[program.id],...state.savings?.[program.id]};
    const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
    const range=({min,max},format=String)=>format(min)+(max===min?'':'–'+format(max));
    const [estimate,savings]=await Promise.all([
      view.hasPersonalAssumptions(settings)?null:planData('plan-estimate-rates').then(rates=>window.DegreePlanEstimate.calculate({program,plan,rates})).catch(()=>null),
      planData('cost-comparisons').then(data=>window.DegreeSavings.calculate(state,draft,data)).catch(()=>null)
    ]);
    const lines=[];
    if(view.available(estimate)&&estimate.status==='planning-range'){
      const {outsideMonths,universityTerms,termLabel,universityTermMonths}=estimate.timing;
      const unit=universityTermMonths===6?'six-month term':termLabel==='semester'?'semester':termLabel==='trimester'?'trimester':'term';
      const pace=[outsideMonths.max?range(outsideMonths)+' months of outside study':'',
        universityTerms.max?range(universityTerms)+' '+unit+(universityTerms.max===1?'':'s')+' at school':''].filter(Boolean);
      lines.push('<strong>'+range(estimate.costs.knownRange,money)+'</strong> in known remaining charges before aid.');
      if(pace.length)lines.push('Estimated pace · '+pace.join(' and ')+'.');
    }
    const difference=savings?.projected?.netDifference;
    if(savings?.available&&!savings.unmappedCredits&&Number.isFinite(difference)&&difference!==0){
      const basis=savings.rateBasis==='your-quote'?'your quote':savings.entryId==='tesu-standard'?'out-of-state tuition':'published tuition';
      lines.push('Separate comparison · <strong>'+money(Math.abs(difference))+(difference>0?' less':' more')+'</strong> than taking the full degree at school if transfers are approved. Uses '+basis+' and a '+money(savings.projected.outsideBudget)+' outside course budget, before aid and school fees.');
    }
    if(!lines.length)return '';
    return '<details class="account-estimates"><summary>Cost and time estimates</summary><p>'+lines.join('</p><p>')+'</p><a href="plan.html?task=cost-time">See rates and assumptions</a></details>';
  }
  async function showOverview(node,review) {
    const current=()=>node.isConnected&&review===saveReview&&user?.id===review.expectedOwnerId&&JSON.stringify(storageDraft())===review.expectedDraft;
    const value=JSON.parse(review.expectedDraft), Catalog=window.DegreeProgramCatalog;
    // These are the worksheet's existing engines, loaded in dependency order.
    await import('./provider-registry.js');
    await Promise.all([import('./guide-engine.js'),import('./course-plan-view.js'),import('./cost-engine.js'),import('./plan-estimate-view.js')]);
    await Promise.all([import('./sheet-state.js'),import('./savings-engine.js'),import('./plan-estimate-engine.js')]);
    await import('./journey-engine.js');
    await Promise.all([import('./student-checklist.js'),import('./plan-home.js')]);
    const Journey=window.DegreeJourney;
    let catalog=await Catalog.load(await planData('pathways'));
    catalog=window.AuditCurriculum.attach(Catalog.attachSourceCurricula(catalog,value),value);
    const initial=Journey.initialize(value,null,catalog);
    const route=catalog.pathways.find(item=>item.id===(value.selectedPathwayId||value.profile?.pathwayId));
    if(!route?.modelId||initial.selectedPathwayId!==route.id||!current())return;
    const models=[...Catalog.sourceModels(value),...window.AuditCurriculum.models(value)];
    if(!models.some(model=>model.id===route.modelId))models.push(...await Catalog.modelsForRoutes([route],{includeLegacy:false}));
    const draft=Journey.buildDraft(initial,catalog,models);
    if(!draft.program||!draft.plan||draft.pathway?.id!==route.id||draft.targetReviewNeeded)return;
    const ledger=window.DegreeCoursePlanView.progress(draft);
    const unit={semester:'credits',quarter:'quarter credits','competency-unit':'competency units'}[draft.program.creditSystem];
    if(!unit||!ledger.valid||!current())return;
    const {completedCredits,totalCredits,completedPercent,inProgressCredits,pendingReviewCredits}=ledger;
    const notes=[pendingReviewCredits?pendingReviewCredits+' awaiting school review':'',inProgressCredits?inProgressCredits+' in progress':''].filter(Boolean);
    node.innerHTML='<div class="account-ledger"><strong>'+completedCredits+' of '+totalCredits+' '+unit+' finished</strong><span>'+Math.floor(completedPercent*10)/10+'%</span></div>'+
      '<progress aria-label="Finished '+unit+'" max="'+totalCredits+'" value="'+completedCredits+'"></progress>'+
      (notes.length?'<p>'+notes.join(' · ')+'</p>':'');
    node.hidden=false;
    const actions=node.nextElementSibling;
    const [index,options]=await Promise.all([planData('plan-library-index'),planData('option-review')]);
    if(!current()||options.schemaVersion!==1||!options.models)return;
    window.DegreeOptionReview=options.models;
    const entry=index.plans?.[route.id];
    const next=window.DegreePlanHome.nextWin(draft.state,draft,{programRequirements:entry?.fit?.programRequirements});
    const primary=actions.querySelector('[data-account-next-step]');
    // Never change the destination of a focused control or restart setup for a student with a worksheet.
    if(primary&&primary!==document.activeElement&&/^(?:plan|courses|import-courses|portal)\.html[?#]/.test(next?.href)&&next.id!=='goal'){
      node.insertAdjacentHTML('beforeend','<h3>'+esc(next.title)+'</h3><p>'+esc(next.detail)+'</p>');
      // The worksheet's next-action button opens and focuses the correct checklist task.
      // Linking to the closed checklist directly would bypass that handler.
      const checklist=next.href==='plan.html#sheet-task-panel';
      primary.href=checklist?'plan.html#plan-next-action':next.href;
      primary.textContent=checklist?'Review my next step':next.label;
      primary.insertAdjacentHTML('afterend','<a href="plan.html">Full plan</a>');
    }
    // Outside course estimates assume the transfer window is still open.
    if(!entry?.estimate||next?.id==='transfer-cutoff'||
       (draft.program.pacePolicy?.transferBeforeInitialTerm && window.DegreePlanHome.enrollmentAt(draft.state,draft)!==false))return;
    const estimates=await estimateSummary(draft);
    if(estimates&&current())actions.insertAdjacentHTML('afterend',estimates);
  }
  function nextAction(draft, recent) {
    const worksheet=hasWorksheet(draft), courses=draft?.learning?.length || 0;
    const personalized=draft?.journey?.profileCompleted || draft?.journey?.intakeCompleted;
    let title, description, action;
    if (worksheet) {
      title=draft.profile.degree || 'My degree plan';
      description=draft.profile.school;
      action='<a class="portal-primary" data-account-next-step href="plan.html">Continue my plan</a>';
    } else if (recent && (!personalized || !courses)) {
      title=recent.title || recent.degree || 'My saved plan';
      description=[recent.school,'Saved '+date(recent.updatedAt)].filter(Boolean).join(' · ');
      action='<button type="button" class="portal-primary" data-account-next-step data-open-plan="'+esc(recent.id)+'">Open saved plan</button>';
    } else if (courses) {
      title='Find a degree that fits your courses';
      description=courses+' course'+(courses===1?'':'s')+' in My courses';
      action='<a class="portal-primary" data-account-next-step href="start.html?sort=fit&amp;fit=1">See matching degrees</a>';
    } else if (personalized) {
      title='Your degree options';
      description='Pick up where you left off.';
      action='<a class="portal-primary" data-account-next-step href="portal.html">Continue planning</a>';
    } else return startChoices();
    return '<section class="account-launch account-resume">'+
      '<div class="account-plan-heading">'+accountIcon(worksheet||recent?'plan':courses?'courses':'quiz')+
      '<div><h2>'+esc(title)+'</h2>'+(description?'<p>'+esc(description)+'</p>':'')+'</div></div>'+
      (worksheet?'<div id="account-plan-overview" hidden></div>':'')+
      '<div class="account-next-step portal-actions">'+action+
      (worksheet?'<a href="week.html">This week</a>':'<a href="start.html">Browse degrees</a>')+'</div></section>';
  }
  function savePanel(draft) {
    const link=Account.linkedPlan(user);
    const saved=items.find(item=>item.id===link?.planId);
    // A link may survive a degree switch. Never offer to update a different degree.
    const samePlan=saved && (saved.school||'')===(draft.profile.school||'') && (saved.degree||'')===(draft.profile.degree||'');
    const conflict=samePlan && (saved.id===conflictId || saved.revision!==link.revision);
    const heading=conflict?'Review changes':samePlan?'Save changes':draft.learning.length&&!hasWorksheet(draft)&&!draft.profile.degree?'Save my courses':'Save my plan';
    saveReview={expectedOwnerId:user.id,expectedDraft:JSON.stringify(draft),conflict,expectedLink:samePlan&&!conflict?link:null};
    return '<details class="account-tools account-save-tools"'+(conflict||location.hash==='#account-save-form'?' open':'')+'>'+
      '<summary>'+heading+'<span id="account-save-state"></span></summary>'+
      '<div class="account-tool-body">'+uploadForm(draft,samePlan?saved:null,conflict)+'</div></details>';
  }
  function dashboard() {
    // An edited profile can deliberately retain the neutral "Student" name.
    // Prefer that saved choice over the provider name as well.
    const editedProfile = Number.isFinite(user.createdAt) && Number.isFinite(user.updatedAt) && user.updatedAt > user.createdAt;
    const savedName = typeof user.alias === 'string' && (user.alias !== 'Student' || editedProfile) ? user.alias : '';
    const displayName = savedName || (typeof user.displayName === 'string' ? user.displayName : '');
    const draft=storageDraft(), recent=recentPlan();
    const greeting = displayName ? 'Hello, ' + esc(displayName) + (/[.!?…]$/.test(displayName) ? '' : '.') : (recent||hasWorksheet(draft)||draft?.learning.length?'Welcome back.':'Welcome to DegreeSteps.');
    const canSave=draft && (draft.learning.length || hasWorksheet(draft) || (!draft.sheet?.isExample && draft.profile?.school && draft.profile?.degree));
    const manageData=pending?.kind==='clear-device'||pending?.kind==='delete-data';
    const deleteData = pending?.kind === 'delete-data' ? '<form id="account-delete-data-form" class="account-inline-confirm"><p>This permanently removes your saved plans, saved guide links and notes, course workspaces, assignments, uploaded course text and private portal nickname. Your sign-in account, public community posts, purchase and usage records, and the degree draft on this device remain.</p>' + field('confirmation','Type DELETE MY PORTAL DATA','','autocomplete="off" required') + '<p class="account-form-error" role="alert"></p><div class="portal-actions"><button class="portal-secondary account-danger" type="submit">Delete my saved portal data</button>' + button('cancel','Cancel',true) + '</div></form>' : '';
    const clearDevice = pending?.kind === 'clear-device' ? '<div class="account-inline-confirm"><p>This removes the current draft from this browser. Your saved account plans stay in your account. Download a backup first if you need one.</p><div class="portal-actions">' + button('backup','Download backup',true) + button('confirm-clear-device','Remove device draft',true) + button('cancel','Cancel',true) + '</div></div>' : '';
    const saveControls=canSave?savePanel(draft):'';
    const savedPlans=items.length?'<details id="saved-plans" class="account-tools account-saved"'+(pending?.kind==='open'||pending?.kind==='delete'?' open':'')+'>'+
      '<summary>My saved plans <span>'+items.length+'</span></summary>'+planList()+'</details>':'';
    return '<div class="account-shell account-home">'+
      '<div class="account-heading-row"><div><h1>'+greeting+'</h1></div>'+button('signout','Sign out',true)+'</div>'+
      nextAction(draft,recent)+
      '<div id="account-owner-console-entry" class="portal-actions account-owner-entry"'+(ownerEntry.userId===user?.id&&ownerEntry.authorized?'':' hidden')+'>'+ownerConsoleLink()+'</div>'+
      migrationPanel()+restoreReview()+
      saveControls+savedPlans+
      '<section class="account-panel" id="account-alerts" hidden></section><section class="account-panel" id="planning-tips" hidden></section>'+
      '<details class="account-tools account-profile"'+(manageData?' open':'')+'><summary>Profile and settings</summary>'+
      '<div class="account-tool-body"><a href="portal.html?view=preferences">My preferences</a>'+
      '<form id="account-profile-form">' + field('alias','What should we call you?',savedName,'placeholder="'+esc(displayName || 'Your name')+'" minlength="2" maxlength="60" autocomplete="nickname" required') + '<p class="account-form-error" role="alert"></p><button type="submit" class="portal-secondary">Save name</button></form><p class="account-meta">'+(!savedName && displayName ? 'Using your sign-in profile name. You can choose a different name here.' : 'This is your private portal name.')+' Your public community name is managed separately.</p><details class="account-settings"><summary>Privacy and saved data</summary><p class="account-meta">Signing out leaves your work on this device. On a shared device, back it up before removing it.</p><div class="portal-links"><button type="button" data-action="clear-device">Remove draft from this device</button><button type="button" class="account-danger" data-action="delete-data">Delete my saved portal data</button></div>' + clearDevice + deleteData + '</details></div></details></div>';
  }
  function revealSaveForm(){
    const form=$('account-save-form');
    if(!form)return;
    const panel=form.closest('details');
    if(panel)panel.open=true;
    form.scrollIntoView({block:'center'});
    form.querySelector('input')?.focus({preventScroll:true});
  }
  function revealAccountSection(){
    if(!user||pending)return;
    if(location.hash==='#account-save-form')revealSaveForm();
    const saved=$('saved-plans');
    if(location.hash==='#saved-plans'&&saved){
      saved.open=true;
      saved.scrollIntoView({block:'start'});
      saved.querySelector('summary')?.focus({preventScroll:true});
    }
  }
  window.addEventListener?.('hashchange',revealAccountSection);
  function render(focus = false) {
    saveReview=null;
    $('account-content').innerHTML = accountUnavailable ? recoveryBody() : mode === 'recovery' && authStatus.recovery ? authBody() : user ? dashboard() : authBody();
    if (pending?.kind === 'clear-device' || pending?.kind === 'delete-data') $('account-content').querySelector('.account-settings').open = true;
    // Email plan alerts list (plan-alerts.js). Renders nothing unless the site enables alerts.
    if (user && window.DegreePlanAlerts && $('account-alerts')) void window.DegreePlanAlerts.mountSettings($('account-alerts'));
    if (user && window.DegreeWelcome && $('planning-tips')) void window.DegreeWelcome.mount($('planning-tips'),items,recentPlan()?.id);
    if (focus) focusHeading();
    if (pending?.kind === 'open') requestAnimationFrame(()=>{const confirm=$('account-content').querySelector('[data-confirm-open]');confirm?.scrollIntoView?.({block:'center'});confirm?.focus?.({preventScroll:true});});
    if (pending?.kind==='delete') requestAnimationFrame(()=>{const confirm=$('account-content').querySelector('[data-confirm-delete]');confirm?.focus?.();});
    if(user&&['#account-save-form','#saved-plans'].includes(location.hash)&&!pending)requestAnimationFrame(revealAccountSection);
    const badge=$('account-save-state'),review=saveReview;
    const overview=$('account-plan-overview');
    if(overview&&review&&!review.conflict&&!pending)void showOverview(overview,review).catch(()=>{ /* Keep the direct worksheet link when public data is unavailable. */ });
    if (badge && review && !review.conflict && typeof Account.saveState==='function') {
      Account.saveState(user).then(state=>{
        if(saveReview!==review || !badge.isConnected)return;
        badge.textContent=review.expectedLink?state.label:'Not saved to your account';
        if(review.expectedLink&&state.kind==='saved')badge.parentElement.firstChild.textContent='Save options';
      }).catch(()=>{});
    }
  }
  function trackSignup(){
    try {window.DegreeGrowth?.milestone?.('signup');} catch { /* Analytics must never interrupt sign-in. */ }
    try {window.DegreeSocialUtm?.track?.('signup');} catch { /* Attribution must never interrupt sign-in. */ }
  }
  async function load({continueToRequested = false,confirmingEmail = false,confirmedCallback = false} = {}) {
    user = null; verifiedIdentity = null;
    const results = await Promise.allSettled([Account.auth('/status'),Account.session(true)]);
    if (results[0].status === 'fulfilled') authStatus = results[0].value;
    else if (results[1].status === 'rejected') throw results[0].reason;
    if (results[1].status === 'rejected') throw results[1].reason;
    user = results[1].value.user;
    if(confirmingEmail && !user)return false;
    if(user&&(confirmingEmail||confirmedCallback))trackSignup();
    verifiedIdentity = user;
    if (continueToRequested && user && mode !== 'recovery' && returnPath !== '/account.html') {
      Return?.clear(returnStorage);
      // Match the email callback when a second tab finished the sign-in.
      // This marker can only request an unchecked review, never a write.
      location.assign(confirmingEmail && savePages.has(destination) ? destination+'?auth=confirmed' : returnPath);
      return true;
    }
    if (user) {
      const results = await Promise.all([Account.api('/plans'),loadMigration()]);
      items = Array.isArray(results[0].items) ? results[0].items : [];
    } else {items = []; migration = null; migrationNotice = '';}
    accountUnavailable = false; render();
    void checkOwnerEntry(user);
  }
  function download(state,name) {
    if (!state) throw new Error('There is no device draft to download yet.');
    const blob = new Blob([JSON.stringify(state,null,2)],{type:'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name || 'degreesteps-private-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
    notice('Private backup downloaded. Keep it somewhere only you can access.');
  }
  async function run(action) {
    if (actionPending) return;
    actionPending = true; error('');
    try {await action();} catch (e) {if (['storage_unavailable','storage_not_configured'].includes(e.code)) await recoverAccount(); else error(e.message);} finally {actionPending = false;}
  }
  document.addEventListener('click',event => {
    const b = event.target.closest('button');
    if (!b) {
      // Leaving for another page cancels this save. Google must retain it.
      const link=event.target.closest('a[href]');
      if(!user && link && !link.classList.contains('account-google')){
        forgetSaveConsent(); Return?.clear(returnStorage);
      }
      return;
    }
    if (b.dataset.action) {
      const action = b.dataset.action;
      if (['login-mode','signup-mode','forgot-mode'].includes(action)) {
        if (actionPending) return;
        const email=$('account-auth-form')?.elements?.email?.value ?? $('account-content').querySelector('.account-address')?.textContent;
        mode=action.split('-')[0]; error(''); notice(''); render(true);
        const input=$('account-auth-form')?.elements?.email;
        if(input && email){input.value=email; input.focus();}
      } else if (action === 'toggle-password') {
        const input=b.form.elements.password, visible=input.type==='text';
        input.type=visible?'password':'text';
        b.textContent=visible?'Show':'Hide';
        b.setAttribute('aria-label',b.textContent+' password');
      } else if (action === 'check-confirmation') run(async () => {
        // A click is not proof of confirmation. Check the server session again.
        b.disabled=true;
        try {
          if (await load({continueToRequested:true,confirmingEmail:true})) return;
          if(user)focusHeading();
          else $('account-inbox-status').textContent='Open the email link in this browser first, or sign in below.';
        } finally {b.disabled=false;}
      });
      else if (action === 'backup') {try {download(storageDraft());} catch(e) {error(e.message);}}
      else if (action === 'cancel') {pending = null; render();}
      else if (action === 'retry-account') run(async () => {notice('Loading your saved plans…'); try {await load(); notice('');} catch {await recoverAccount();}});
      else if (action === 'migration-refresh') run(async () => {migrationNotice = ''; await loadMigration(); render();});
      else if (action === 'migration-backup') run(async () => {const backup = await Account.api('/migration/backup'); download(backup,'degreesteps-older-saved-plans.json');});
      else if (action === 'clear-device' || action === 'delete-data') {pending = {kind:action}; render();}
      else if (action === 'confirm-clear-device') {
        try {localStorage.removeItem(Account.DRAFT_KEY); localStorage.removeItem('degreepath-pathway-v2'); localStorage.removeItem('degreesteps-profile-draft-v1'); try {window.sessionStorage?.removeItem('degreesteps-plan-save-intent-v1');} catch {} Account.clearLink(); pending = null; render(); notice('The draft was removed from this device. Your saved account plans are unchanged.');} catch (e) {error('Device storage is unavailable. Close this browser profile to protect its local data.');}
      } else if (action === 'signout') run(async () => {
        try {await Account.signOut();}
        catch {throw new Error('We couldn’t sign you out. Try again.');}
        user = null; verifiedIdentity = null; items = []; pending = null; conflictId=null; migration = null; migrationNotice = ''; accountUnavailable = false; mode = 'login'; authStatus.recovery = false;
        render(); notice(storageDraft() ? 'Signed out. Your plan on this device is still here.' : 'You’re signed out.');
      });
    } else if (b.dataset.openPlan) {pending = {kind:'open',id:b.dataset.openPlan}; render();}
    else if (b.dataset.deletePlan) {pending = {kind:'delete',id:b.dataset.deletePlan}; render();}
    else if (b.dataset.confirmOpen) run(async () => {const result = await Account.openPlan(b.dataset.confirmOpen); conflictId=null; if (result.restore.conflicts) {pending = null; await load(); notice('Your plan is open. Your current courses and notes were kept; older differences are available below.'); $('account-restore-review')?.scrollIntoView({block:'start'});} else {
      const restored=storageDraft();
      const coursesOnly=restored?.learning?.length&&!restored.profile?.school&&!restored.profile?.degree;
      location.assign(hasWorksheet(restored)?'plan.html':coursesOnly?'start.html?sort=fit&fit=1':'portal.html');
    }});
    else if (b.dataset.confirmDelete) run(async () => {
      const item = items.find(value => value.id === b.dataset.confirmDelete); if (!item) throw new Error('Reload the saved-plan list and try again.');
      await Account.api('/plans/' + encodeURIComponent(item.id),{method:'DELETE',body:{revision:item.revision}});
      if (Account.linkedPlan(user)?.planId === item.id) Account.clearLink(); pending = null; await load(); notice('Saved account copy deleted. Your device draft is unchanged.');
    });
    else if (b.dataset.downloadPlan) run(async () => {const result = await Account.api('/plans/' + encodeURIComponent(b.dataset.downloadPlan)); download(result.item.state,'degreesteps-saved-plan.json');});
  });
  document.addEventListener('input',event => {if (event.target?.name === 'password' && event.target.form?.id === 'account-auth-form') clearPasswordError(event.target.form);});
  document.addEventListener('submit',event => {
    const form = event.target; if (!form.id?.startsWith('account-')) return;
    event.preventDefault(); if (actionPending) return; error(''); clearPasswordError(form);
    const data = new FormData(form), submitter = event.submitter, originalText = submitter?.textContent;
    const recoveryAttempt = form.id === 'account-auth-form' && mode === 'recovery' && authStatus.recovery;
    actionPending = true; if (submitter) {submitter.disabled = true; submitter.textContent = 'Working…';}
    (async () => {
      try {
        if (form.id === 'account-auth-form') {
          const recovery = mode === 'recovery' && authStatus.recovery;
          const endpoint = recovery ? '/passwordchange' : mode === 'forgot' ? '/forgot' : mode === 'signup' ? '/signup' : '/login';
          const result = await Account.auth(endpoint,{method:'POST',body:{...(data.has('email') ? {email:data.get('email')} : {}),...(data.has('password') ? {password:data.get('password')} : {}),...(!recovery ? {returnTo:returnPath} : {})}});
          if(endpoint==='/signup'&&result.needsConfirmation===false&&result.user?.id)trackSignup();
          if(result.needsConfirmation || mode==='forgot'){
            form.reset();
            showEmailStep(mode==='forgot',data.get('email'));
            return;
          }
          if (recovery) {mode = 'login'; authStatus.recovery = false;}
          Account.invalidate();
          try {
            if (await load({continueToRequested:!recovery})) {form.reset(); return;}
            notice(recovery ? 'Password updated. Sign in with your new password.' : '');
            focusHeading();
          } catch {await recoverAccount();}
          form.reset();
        } else if (form.id === 'account-migration-form') {
          if (!data.has('consent')) throw new Error('Confirm that you want to move your previously saved plans.');
          if (migration?.available !== true || typeof migration.manifest !== 'string') throw new Error('Check your older saved plans again before moving them.');
          const result = await Account.api('/migration',{method:'POST',body:{consent:true,manifest:migration.manifest,revisions:migrationItems().map(item => ({id:item.id,revision:item.revision}))}});
          migrationNotice = ''; await load();
          notice(result.alreadyMigrated ? 'These saved plans have already been moved. Your device draft is unchanged.' : 'Moved ' + (Number.isInteger(result.imported) ? result.imported : migrationItems().length) + ' saved plan' + (result.imported === 1 ? '' : 's') + '. Your device draft is unchanged.');
        } else if (form.id === 'account-save-form') {
          const consent = data.has('consent');
          if (consent) measureSave('save_requested');
          try {
            if(!saveReview)throw Error('Refresh the page to review your current plan.');
            const {expectedOwnerId,expectedDraft,expectedLink}=saveReview;
            const update=submitter?.value==='update';
            if(update && !expectedLink)throw Error('Review your current plan before saving changes.');
            const result = await Account.uploadDraft({title:data.get('title'),consent,update,expectedOwnerId,expectedDraft,...(update?{expectedLink}:{})});
            if (!result?.item?.id || !Number.isInteger(result.item.revision)) throw Error('We could not confirm the save. Check your saved plans before trying again.');
            if (consent) measureSave('account_plan_saved');
          } catch (cause) {
            if (consent) measureSave('save_failed');
            throw cause;
          }
          // A dashboard refresh failure cannot undo an acknowledged save.
          conflictId = null; await load(); notice('Private plan saved to your account. Your school’s review status has not changed.');
        } else if (form.id === 'account-profile-form') {await Account.api('/profile',{method:'PATCH',body:{alias:data.get('alias')}}); await load(); notice('Your private portal name was updated.');}
        else if (form.id === 'account-delete-data-form') {
          await Account.api('/profile',{method:'DELETE',body:{confirmation:data.get('confirmation')}}); Account.clearLink(); pending = null; await load(); notice('Your saved portal data was deleted. Your sign-in identity and device draft were not deleted.');
        }
      } catch (e) {
        if (['storage_unavailable','storage_not_configured'].includes(e.code)) await recoverAccount();
        else if (form.id === 'account-migration-form' && e.status === 409) {
          migrationNotice = 'Your saved plans changed while we were moving them. Nothing on this device was changed. Review the latest list and keep a backup before trying again.';
          await loadMigration({keepNotice:true}); render(); notice('The move was paused so we can keep every saved plan safe.');
        } else if (form.id === 'account-save-form' && ['draft_changed','account_changed'].includes(e.code)) {
          conflictId=null; pending=null;
          try {await load();notice('Your plan or account changed. Review it before saving again.');} catch {await recoverAccount();}
        } else if (e.status === 409 && form.id === 'account-save-form') {conflictId=saveReview?.expectedLink?.planId||null; render(); notice('This account plan changed on another device. Save a new copy or open the latest version.');}
        else if (form.id === 'account-auth-form' && e.field === 'password') passwordError(form,e.message);
        else if (form.id === 'account-auth-form' && recoveryAttempt && e.status === 401) {mode = 'forgot'; authStatus.recovery = false; error(''); render(true); notice('That reset link has expired. Enter your email and we’ll send a new one.');}
        else formError(form,e.message);
      } finally {actionPending = false; if (submitter?.isConnected) {submitter.disabled = false; submitter.textContent = originalText;}}
    })();
  });
  (async () => {
    try {
      if (await load({continueToRequested:!params.has('authError'),confirmedCallback:params.get('auth')==='confirmed'&&!params.has('authError')})) return;
      const callbackError = {expired:'That sign-in link has expired. Request a new one and open it in this browser.',cancelled:'Sign-in was cancelled. You can try again when you’re ready.',unavailable:'Sign-in could not be completed. Please try again.'}[params.get('authError')];
      if (callbackError) error(callbackError);
      if (params.get('auth') === 'confirmed' && !user) notice('Sign in to continue.');
      if (params.get('mode') === 'recovery' && !authStatus.recovery) {mode = 'forgot'; render(); notice('Request a new reset link and open it in this browser.');}
      if (params.has('authError') || params.has('auth') || params.has('mode')) history.replaceState(null,'',location.pathname + (returnPath !== '/account.html' ? '?returnTo=' + encodeURIComponent(returnPath) : '') + (location.hash==='#saved-plans'?'#saved-plans':''));
    } catch {await recoverAccount();}
  })();
}());
