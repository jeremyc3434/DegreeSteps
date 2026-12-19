/* A deliberate private account save, beside the student's working plan. */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {root.DegreePlanSave = Object.freeze({open:api.open,init:api.init,clearPending:api.clearPending}); api.init();}
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  // "Email me this plan" (workspace only): sends this device's exact draft; see /plan-email.js.
  const emailOption=()=>root.DegreePlanEmail&&root.location?.pathname==='/plan.html'?'<div class="plan-save-or"><span>or email this plan to me</span></div><div class="plan-save-email">'+root.DegreePlanEmail.markup({source:'/plan.html',open:true})+'</div>':'';
  const KEY = 'degreesteps-plan-save-intent-v1', TTL = 60 * 60 * 1000;
  // Every page that changes the one device draft (plan + My courses) offers the same account save.
  const pages = new Set(['/week.html','/plan.html','/portal.html','/courses.html','/compare-plans.html','/credits-worth.html','/degree-audit.html']);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let dialog = null, opener = null, model = null, revision = 0, initialized = false;
  function measure(event) {
    try {root.dispatchEvent(new root.CustomEvent('DegreeSteps:growth',{detail:{event,context:'workspace'}}));} catch {}
  }
  function storage() {try {return root.sessionStorage;} catch {return null;}}
  function safePage(value, origin = 'https://degreesteps.invalid') {
    if (typeof value !== 'string' || value.length > 2048 || value !== value.trim() || /[\\\u0000-\u001f\u007f]/.test(value) || value.startsWith('//')) return null;
    if (/%|(?:^|\/)\.{1,2}(?:\/|$)/.test(value.split(/[?#]/,1)[0])) return null;
    try {
      const url = new URL(value, origin + '/');
      if (url.origin !== new URL(origin).origin || url.username || url.password || !['http:','https:'].includes(url.protocol)) return null;
      if (url.pathname === '/import-courses.html') return '/courses.html';
      return pages.has(url.pathname) ? url.pathname : null;
    } catch {return null;}
  }
  function clearPending() {try {storage()?.removeItem(KEY);} catch {}}
  // consent: the student chose "Create free account" or "sign in" in the save dialog, which names what is saved, so the
  // plan saves right after sign-in without asking twice. Without it the dialog reopens and asks, as before.
  async function draftHash(snapshot) {
    // Only the fingerprint survives navigation. Without Web Crypto the student
    // can still sign in and explicitly review the plan on return.
    try {
      const digest=await root.crypto.subtle.digest('SHA-256',new root.TextEncoder().encode(snapshot));
      return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    } catch {return null;}
  }
  function rememberIntent(path, store = storage(), now = Date.now(), fingerprint = null) {
    const safe = safePage(path);
    if (!safe || !store) return false;
    try {store.setItem(KEY,JSON.stringify({version:1,path:safe,expiresAt:now+TTL,...(fingerprint?{consent:true,fingerprint}:{})})); return true;} catch {return false;}
  }
  function readIntent(store = storage(), now = Date.now()) {
    try {
      const raw = store?.getItem(KEY); if (!raw) return null;
      if (raw.length > 500) throw Error('Invalid save intent.');
      const value = JSON.parse(raw), path = safePage(value?.path);
      if (!value || Object.keys(value).some(key=>!['version','path','expiresAt','consent','fingerprint'].includes(key)) || value.version !== 1 || !path || path !== value.path || !Number.isFinite(value.expiresAt) || value.expiresAt <= now || value.expiresAt > now+TTL || ('consent' in value && value.consent !== true)) throw Error('Expired save intent.');
      const fingerprint=value.consent===true&&typeof value.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(value.fingerprint)?value.fingerprint:null;
      return {version:1,path,expiresAt:value.expiresAt,fingerprint};
    } catch {try {store?.removeItem(KEY);} catch {} return null;}
  }
  function meaningfulDraft(value) {
    if (!value || value.version !== 3 || !value.profile || typeof value.profile !== 'object' || Array.isArray(value.profile) || !Array.isArray(value.learning)) return false;
    return Boolean(value.learning.length || value.sheet?.isExample !== true && (value.selectedPathwayId || value.profile.pathwayId || value.profile.school && value.profile.degree));
  }
  function defaultTitle(draft) {return String(draft?.profile?.degree || (draft?.learning?.length ? 'My courses' : 'My degree plan')).trim().slice(0,120) || 'My degree plan';}
  async function prepareReview(Account) {
    const session = await Account.session(true), draft = Account.deviceDraft();
    if (!meaningfulDraft(draft)) throw Error('Choose a degree plan or save a course first. Your existing work has not changed.');
    const review = {user:session.user || null,draft,snapshot:JSON.stringify(draft),title:defaultTitle(draft),linked:null,updateAllowed:false,conflict:false,metadataUnavailable:false};
    if (review.user) {
      const linked = Account.linkedPlan(review.user);
      if (linked) {
        try {
          const data = await Account.api('/plans/'+encodeURIComponent(linked.planId)), item = data.item;
          if (item) {
            const currentTarget=draft.selectedPathwayId || draft.profile.pathwayId || '', savedTarget=item.state?.selectedPathwayId || item.state?.profile?.pathwayId || '';
            const sameTarget = String(item.school || '') === String(draft.profile.school || '') && String(item.degree || '') === String(draft.profile.degree || '') && currentTarget === savedTarget && JSON.stringify(draft.targetIdentity || null) === JSON.stringify(item.state?.targetIdentity || null);
            review.linked = linked;
            review.conflict = sameTarget && item.revision !== linked.revision;
            review.updateAllowed = sameTarget && !review.conflict;
          }
        } catch {review.metadataUnavailable = true;}
      }
    }
    return review;
  }
  async function guardedUpload(Account, review, {consent=false,update=false} = {}) {
    if (consent !== true) throw Error('Choose to save this private plan before continuing.');
    if (!review?.user?.id || !review.snapshot) throw Error('Sign in before saving your private plan.');
    if (update && !review.updateAllowed) throw Error('Review the saved account copy, or save a new copy.');
    return Account.uploadDraft({title:review.title,consent:true,update,expectedOwnerId:review.user.id,expectedDraft:review.snapshot,expectedLink:update ? review.linked : null});
  }
  function show() {
    if (typeof dialog.showModal === 'function') {if (!dialog.open) dialog.showModal();}
    else dialog.setAttribute('open','');
    dialog.querySelector('h2')?.focus();
  }
  function close() {
    if (model?.saving) return;
    if (model && !model.success) measure('save_dismissed');
    revision++; clearPending(); model = null;
    if (typeof dialog?.close === 'function') dialog.close(); else dialog?.removeAttribute('open');
    if (opener?.isConnected !== false) opener?.focus?.();
  }
  function ensureDialog() {
    if (dialog) return;
    dialog = root.document.createElement('dialog'); dialog.id = 'degree-plan-save-dialog'; dialog.className = 'plan-save-dialog';
    dialog.setAttribute('aria-labelledby','plan-save-title'); root.document.body.append(dialog);
    dialog.addEventListener('cancel',event=>{if(model?.saving)event.preventDefault();else {event.preventDefault();close();}});
    // A native close event is queued. close() already restored focus and the
    // student may have moved to a task or reopened the save dialog by now.
    dialog.addEventListener('close',()=>{
      if (dialog.open || !model || model.saving) return;
      revision++; clearPending(); model=null; opener?.focus?.();
    });
  }
  function hasDegree(draft) {
    return draft.sheet?.isExample!==true && Boolean(draft.selectedPathwayId||draft.profile.pathwayId);
  }
  function courseCount(draft) {
    return draft.learning.length+' course'+(draft.learning.length===1?'':'s');
  }
  function savedNext(draft) {
    if (!hasDegree(draft)) return draft.learning.length
      ? {key:'matches',label:'See degrees that fit my courses',href:'start.html?sort=fit&fit=1'}
      : {key:'degree',label:'Find a degree',href:'start.html'};
    // The worksheet already prioritizes school review, missing information and
    // the next eligible course. Never replace that advice with a guess.
    const next=root.document.getElementById?.('plan-next-action');
    const active=next ? next.dataset?.nextAction==='taking' : draft.learning.some(row=>row?.status==='in-progress');
    if (active || (!next && draft.pace)) return draft.pace
      ? {key:'week',label:'See this week',href:'week.html'}
      : {key:'pace',label:'Set my weekly pace',href:'week.html'};
    return {key:'plan',label:'Review my next step',href:'plan.html#plan-next-action'};
  }
  function followSaved() {
    if (!model?.success) return;
    const action=model.next;
    const unchanged=JSON.stringify(root.DegreeAccount.deviceDraft())===model.review.snapshot;
    close();
    if (!unchanged) {
      // Another tab changed the draft after the receipt. Offer the saved
      // copy, never silently restore it over the newer work.
      root.location.assign('account.html#saved-plans');
      return;
    }
    let target;
    if (action.key==='plan' && root.location.pathname==='/plan.html') {
      target=root.document.querySelector?.('#plan-next-action .primary, .starter-plan-actions [data-starter-action].primary') || root.document.getElementById?.('sheet-grid');
    } else if (action.href==='week.html' && root.location.pathname==='/week.html') {
      target=root.document.querySelector?.('#week-setup:not([hidden]) #week-hours, #week-view:not([hidden]) #week-primary a');
    }
    if (!target || target.closest('[hidden]')) {root.location.assign(action.href);return;}
    target.scrollIntoView({block:'center'});
    target.focus({preventScroll:true});
  }
  function savedBody() {
    const {next,linkWarning}=model;
    return '<p class="plan-save-success" role="status">Saved to your account.</p>'+
      (linkWarning?'<p>This browser could not link this saved plan. Open it from My saved plans.</p>':'')+
      '<div class="plan-save-actions"><button type="button" class="plan-save-primary" data-plan-save-next="'+next.key+'">'+next.label+'</button></div>'+
      '<div class="plan-save-links plan-save-finish"><a href="account.html#saved-plans">My saved plans</a>'+
      '<button type="button" data-plan-save-cancel>Close</button></div>';
  }
  function guestAccess({review,providers,estimateId,fromEmail},cancel){
    const google=providers.includes('google'),email=providers.includes('email');
    const alternative=fromEmail || estimateId?'':emailOption();
    const coursesOnly=!hasDegree(review.draft) && review.draft.learning.length>0;
    const title='<div class="plan-save-target"><strong>'+esc(coursesOnly?courseCount(review.draft):review.title)+'</strong>'+
      (!coursesOnly && review.draft.profile.school?'<span>'+esc(review.draft.profile.school)+'</span>':'')+'</div>';
    if(!google && !email)return title+'<p role="alert">Sign-in is temporarily unavailable. Your work is still here.</p>'+
      '<div class="plan-save-actions"><button type="button" class="plan-save-primary" data-plan-save-retry>Try again</button>'+cancel+'</div>'+alternative;
    const benefit=coursesOnly?'Keep your courses for future degree matches.':'Pick up on any device.';
    return title+'<p>'+benefit+' Continuing saves your plan, including your courses and notes, to your private account.'+
      (estimateId?' Your estimated credits won’t count as completed courses.':'')+'</p>'+
      '<div class="plan-save-actions">'+
      (google?'<button type="button" class="plan-save-primary" data-plan-save-google>Continue with Google</button>':'')+
      (email?'<button type="button" class="'+(google?'plan-save-secondary':'plan-save-primary')+'" data-plan-save-signup>Create free account</button>':'')+'</div>'+
      '<div class="plan-save-links">'+(email?'<button type="button" data-plan-save-signin>Sign in with email</button>':'')+cancel+'</div>'+alternative;
  }
  function render() {
    if (!dialog || !model) return;
    const cancel = '<button type="button" class="plan-save-secondary" data-plan-save-cancel'+(model.saving?' disabled':'')+'>Keep working</button>';
    const coursesOnly = model.review && !hasDegree(model.review.draft) && model.review.draft.learning.length>0;
    let body = '';
    if (model.loading) body = '<p role="status">Opening your plan…</p>' + cancel;
    else if (model.success) body = savedBody();
    else if (!model.review || model.uncertain) body = '<p class="plan-save-error" role="alert">'+esc(model.error || 'Your private save options could not load.')+'</p><div class="plan-save-actions">'+(model.uncertain?'<a href="account.html#saved-plans">Check my saved plans</a>':'')+'<button type="button" class="plan-save-primary" data-plan-save-retry>'+(model.uncertain?'Reload save options':'Try again')+'</button>'+cancel+'</div>';
    else if (!model.review.user) body=guestAccess(model,cancel);
    else {
      const review = model.review, name = review.user.displayName || review.user.alias || 'your signed-in account';
      const target=coursesOnly?'<strong>'+courseCount(review.draft)+'</strong>':
        '<strong>'+esc(review.title)+'</strong>'+(review.draft.profile.school?'<span>'+esc(review.draft.profile.school)+'</span>':'')+
        '<span>'+review.draft.learning.length+' saved course'+(review.draft.learning.length===1?'':'s')+'</span>';
      body = '<p>Private to '+esc(name)+'.</p><div class="plan-save-target">'+target+'</div>'+
        (review.conflict?'<p class="plan-save-note">A newer version is saved in your account. Open it, or save this plan separately.</p>':'')+
        (review.metadataUnavailable?'<p class="plan-save-note">We could not check the latest saved version. Save a separate plan to avoid replacing it.</p>':'')+
        (model.notice?'<p class="plan-save-note" role="status">'+esc(model.notice)+'</p>':'')+
        '<form id="plan-save-form"><label class="plan-save-consent"><input type="checkbox" name="consent" required'+(model.saving?' checked disabled':'')+'><span>Save this private plan, including my courses and notes, to my account.</span></label><p class="plan-save-error" role="alert">'+esc(model.error || '')+'</p><div class="plan-save-actions"><button type="submit" class="plan-save-primary"'+(model.saving?' disabled':'')+'>'+(model.saving?'Saving…':review.updateAllowed?'Save changes':review.conflict?'Save as a new copy':'Save my plan')+'</button>'+cancel+'</div></form><div class="plan-save-links">'+(review.updateAllowed?'<button type="button" data-plan-save-copy'+(model.saving?' disabled':'')+'>Save as a new copy</button>':'')+'<a href="account.html#saved-plans">Review my saved plans</a></div>';
    }
    const heading=model.success ? (coursesOnly?courseCount(model.review.draft):model.review.title) : (coursesOnly?'Save your courses':'Save your plan');
    dialog.innerHTML = '<h2 id="plan-save-title" tabindex="-1">'+esc(heading)+'</h2>'+body;
    dialog.setAttribute('aria-busy',model.saving?'true':'false');
    if(model.review)root.DegreePlanEmail?.bindReview?.(dialog.querySelector('[data-plan-email-form]'),model.review.snapshot);
  }
  async function open(options = {}) {
    if (!root.document || !root.DegreeAccount) return false;
    if (model?.saving) return false;
    if (!safePage(root.location?.pathname,root.location?.origin)) return false;
    if (!dialog?.open) opener = root.document.activeElement;
    ensureDialog(); const request = ++revision;
    const estimateId=options.estimateId;
    model = {loading:true,saving:false,review:null,estimateId}; render(); show();
    try {
      const review = await prepareReview(root.DegreeAccount);
      if (request !== revision || !model) return false;
      let providers=[];
      if(!review.user){
        const status=await root.DegreeAccount.auth('/status').catch(()=>null);
        if(request!==revision||!model)return false;
        if(status?.recovery)throw Error('Finish your password reset in My account, then return to save your plan.');
        if(status?.configured && Array.isArray(status.providers))providers=status.providers;
      }
      if(estimateId){
        if(review.draft.selectedPathwayId!==estimateId||review.draft.sheet?.isExample||
            JSON.stringify(root.DegreeAccount.deviceDraft())!==review.snapshot)throw Error('Your draft changed. Close this dialog and check your current degree before saving.');
      }
      model = {loading:false,saving:false,review,error:'',notice:options.notice || '',fromEmail:options.fromEmail===true,estimateId,providers};render();dialog.querySelector('h2')?.focus();
      if (options.confirmedEmail && review.user) {
        try {root.DegreeGrowth?.milestone?.('signup');} catch {}
      }
      if (options.returning && review.user) measure('save_signin_returned');
      if (!estimateId && options.fingerprint && review.user && !review.conflict && !review.metadataUnavailable) {
        const fingerprint=await draftHash(review.snapshot);
        if(request!==revision||model?.review!==review||model.saving||model.success)return false;
        if(fingerprint!==options.fingerprint){model.notice='Your plan changed during sign-in. Review this version before saving.';render();}
        else if(review.updateAllowed){
          // A guest agreed to save a plan before they could see the linked copy.
          model.notice='This plan is already in your account. Choose whether to update it or save a new copy.';
          render();
        }else await save(null,false,true);
      }
      return true;
    } catch (error) {if(request===revision&&model){measure('save_failed');model.loading=false;model.error=error.message;render();}return false;}
  }
  async function save(form, asCopy=false, remembered=false) {
    if (!model?.review || model.saving) return;
    const consent = remembered === true || form?.querySelector('[name="consent"]')?.checked === true;
    if (!consent) {model.error='Choose to save this private plan before continuing.';render();dialog.querySelector('[name="consent"]')?.focus();return;}
    if (!remembered) measure('save_requested');
    model.saving=true;model.error='';render();
    try {
      const result = await guardedUpload(root.DegreeAccount,model.review,{consent:true,update:!asCopy&&model.review.updateAllowed});
      if (!result?.item?.id || !Number.isInteger(result.item.revision)) throw Error('We could not confirm the saved copy. Review My account before trying again.');
      model.next=savedNext(model.review.draft);
      model.saving=false;model.success=true;model.linkWarning=result.linkSaved===false;clearPending();
      measure('account_plan_saved');
      try { root.DegreeSocialUtm?.track?.('plan_save'); } catch {}
      try {
        if (model.next.key==='plan' && root.DegreeGrowth?.nextStepVariant?.()==='b') model.next.label='What should I do next?';
      } catch {}
      render();dialog.querySelector('h2')?.focus();
    } catch (error) {
      if (!model.success) measure('save_failed');
      model.saving=false;
      if (['account_changed','draft_changed'].includes(error.code)) {await open({notice:error.message,estimateId:model.estimateId});return;}
      if (error.status===401 || error.code==='owner_mismatch') {root.DegreeAccount.invalidate?.();await open({notice:'Sign in again to choose where this plan is saved.',estimateId:model.estimateId});return;}
      if (error.code==='revision_conflict') {model.review.updateAllowed=false;model.review.conflict=true;model.notice='A newer version was saved. Save this plan separately, or open the newer version.';model.error='';}
      else if (!Number.isFinite(error.status) || error.status>=500) {model.uncertain=true;model.error='We could not confirm the account save. Your current plan is still here. Check your saved plans before trying again.';}
      else model.error=error.message || 'Your plan could not be saved. Your current plan is unchanged.';
      render();dialog.querySelector('.plan-save-error')?.focus?.();
    }
  }
  function init() {
    if (initialized || !root.document || !safePage(root.location?.pathname,root.location?.origin)) return;
    initialized=true;
    root.document.addEventListener('click',async event=>{
      const button=event.target?.closest?.('[data-open-plan-save],[data-plan-save-next],[data-plan-save-cancel],[data-plan-save-retry],[data-plan-save-signin],[data-plan-save-signup],[data-plan-save-google],[data-plan-save-copy]');if(!button)return;
      const has=name=>Object.prototype.hasOwnProperty.call(button.dataset || {},name);
      if(has('openPlanSave')){event.preventDefault();open();}
      else if(has('planSaveNext'))followSaved();
      else if(has('planSaveCancel'))close();
      else if(has('planSaveRetry'))open({estimateId:model?.estimateId,fromEmail:model?.fromEmail});
      else if(has('planSaveSignin')||has('planSaveSignup')||has('planSaveGoogle')){
        const path=safePage(root.location.pathname,root.location.origin);if(!path)return;
        const review=model?.review;
        const google=has('planSaveGoogle');
        if(!review||review.user||!model.providers?.includes(google?'google':'email'))return;
        const fingerprint=await draftHash(review.snapshot);
        if(model?.review!==review)return;
        clearPending();
        rememberIntent(path,storage(),Date.now(),fingerprint);
        // Direct Google sign-in skips account.html. Keep its normal safe
        // recovery destination if the student cancels and tries email instead.
        if(google)root.DegreeAccountReturn?.remember(storage(),path);
        measure('save_requested');
        measure('save_auth_started');
        const entry=google?'/auth/google?':'/account.html?'+(has('planSaveSignup')?'mode=signup&':'');
        root.location.assign(entry+'returnTo='+encodeURIComponent(path));
      }else if(has('planSaveCopy'))save(dialog.querySelector('form'),true);
    });
    root.document.addEventListener('submit',event=>{if(event.target?.id!=='plan-save-form')return;event.preventDefault();save(event.target);});
    root.addEventListener?.('storage',event=>{
      if(!dialog?.open||!model?.review||model.saving||model.success||![root.DegreeAccount?.DRAFT_KEY,null].includes(event.key))return;
      if(JSON.stringify(root.DegreeAccount.deviceDraft())!==model.review.snapshot){model.review=null;model.error='Your plan changed in another tab. Reload the save options to review the current version.';render();}
    });
    // Opening an emailed plan, calculator result or homepage match starts a new review.
    // Clear an interrupted save before the portal creates a public worksheet
    // or the planner opens a restored draft, even if the fingerprints match.
    const params=new URLSearchParams(root.location.search);
    if ((root.location.pathname==='/portal.html'&&params.getAll('then').some(mode=>mode==='review'||(params.has('usePlan')&&['reopened','save'].includes(mode))))||
        (root.location.pathname==='/plan.html'&&(params.get('reopened')==='1'||params.has('saveEstimate')))) {clearPending();return;}
    if(pages.has(root.location.pathname)&&params.size===1&&params.get('auth')==='confirmed'){
      // Confirmation links often open a new tab. The URL carries no consent.
      clearPending();
      root.DegreeAccountReturn?.clear(storage());
      root.history?.replaceState(root.history.state,'',root.location.pathname);
      if(meaningfulDraft(root.DegreeAccount?.deviceDraft()))open({confirmedEmail:true,notice:'Review this plan before saving it to your account.'});
      return;
    }
    const pending=readIntent();
    if(pending&&pending.path===safePage(root.location.pathname,root.location.origin)){
      clearPending();
      if(root.DegreeAccountReturn?.read(storage(),root.location.origin)===pending.path)root.DegreeAccountReturn.clear(storage());
      open({fingerprint:pending.fingerprint,returning:true});
    }
  }
  return Object.freeze({KEY,TTL,safePage,rememberIntent,readIntent,meaningfulDraft,prepareReview,guardedUpload,open,init,clearPending});
}));
