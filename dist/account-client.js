/* Private account transport. Authentication cookies stay HttpOnly on the server. */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DegreeAccount = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const DRAFT_KEY = 'degreepath-guide-v3', LINK_KEY = 'degreepath-account-link-v1';
  let cachedSession, receiptSequence=0;
  function read(name) {try {return JSON.parse(root.localStorage.getItem(name));} catch {return null;}}
  function clearLink() {receiptSequence++;try {root.localStorage.removeItem(LINK_KEY);} catch { /* inaccessible storage is reported by the calling action */ }}
  function validDraft(state) {return Boolean(state && state.version === 3 && state.profile && typeof state.profile === 'object' && !Array.isArray(state.profile) && Array.isArray(state.learning));}
  async function request(path, options = {}) {
    if (!/^\/api\/(?:portal|auth)\/[A-Za-z0-9_/?=&.-]+$/.test(path)) throw new Error('Choose a valid account action.');
    const method = options.method || 'GET', headers = {'Accept':'application/json'};
    if (method !== 'GET') {headers['Content-Type'] = 'application/json'; headers['X-Portal-Request'] = '1';}
    if (path === '/api/portal/saved-items' && options.expectedOwnerId) headers['X-Portal-Owner'] = options.expectedOwnerId;
    const response = await root.fetch(path, {method, credentials:'same-origin', cache:'no-store', redirect:'error', headers, ...(method !== 'GET' ? {body:JSON.stringify(options.body || {})} : {})});
    let body; try {body = await response.json();} catch {body = {};}
    if (!response.ok) {
      const error = new Error(typeof body.error === 'string' ? body.error : typeof body.message === 'string' ? body.message : 'That account action could not be completed. Please try again.');
      error.status = response.status; error.code = body.code; if (typeof body.field === 'string') error.field = body.field; throw error;
    }
    return body;
  }
  const api = (path, options) => request('/api/portal' + path, options);
  const auth = (path, options) => request('/api/auth' + path, options);
  async function session(refresh = false) {
    if (!refresh && cachedSession) return cachedSession;
    const value = await api('/session');
    cachedSession = value;
    const link = read(LINK_KEY);
    if (value.user && link && link.ownerId !== value.user.id) clearLink();
    return value;
  }
  function invalidate() {cachedSession = undefined;}
  function deviceDraft() {const state = read(DRAFT_KEY); return validDraft(state) ? state : null;}
  function linkedPlan(user) {const link = read(LINK_KEY); return user && link?.ownerId === user.id && typeof link.planId === 'string' && Number.isInteger(link.revision) ? link : null;}
  function stateText(state) {
    const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key,ordered(value[key])])) : value;
    return JSON.stringify(ordered(state));
  }
  async function stateDigest(state) {
    if (!validDraft(state) || !root.crypto?.subtle || !root.TextEncoder) return null;
    try {return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new root.TextEncoder().encode(stateText(state)))),byte => byte.toString(16).padStart(2,'0')).join('');} catch {return null;}
  }
  async function setLink(user, item, receiptId) {
    if (!user?.id || !item?.id || !Number.isInteger(item.revision)) throw new Error('The saved plan could not be linked to this account.');
    // This receipt describes the last acknowledged save. It is a UI hint,
    // never authorization, and contains no duplicate course records or notes.
    const savedHash = await stateDigest(item.state);
    if(receiptId!==receiptSequence||cachedSession?.user?.id!==user.id)throw new Error('Your account or plan changed. Open your saved plans to continue.');
    root.localStorage.setItem(LINK_KEY, JSON.stringify({ownerId:user.id,planId:item.id,revision:item.revision,...(savedHash?{savedHash}:{})}));
  }
  async function saveState(user) {
    const draft = deviceDraft(), link = linkedPlan(user);
    if (!user) return {kind:'signed-out',label:'Sign in to save',action:'Save plan'};
    if (!link) return {kind:'unsaved',label:'Not saved to your account',action:'Save plan'};
    const hash = await stateDigest(draft);
    const current=linkedPlan(user);
    if (hash && current?.planId===link.planId&&current.revision===link.revision&&current.savedHash===link.savedHash&&stateText(deviceDraft())===stateText(draft)&&/^[a-f0-9]{64}$/.test(link.savedHash || '') && hash === link.savedHash) return {kind:'saved',label:'Saved to your account',action:'Save plan'};
    return {kind:'changed',label:'Changes to save',action:'Save changes'};
  }
  function savedEvent() {
    try {if(root.CustomEvent&&root.dispatchEvent)root.dispatchEvent(new root.CustomEvent('degreepath:plan-saved'));} catch {}
  }
  async function uploadDraft({title, consent, update = false, expectedOwnerId, expectedDraft, expectedLink} = {}) {
    if (consent !== true) throw new Error('Confirm that you want to save this private device draft to your account.');
    const current = await session(true), user = current.user;
    if (!user) {const cause = new Error('Sign in before saving a plan to your account.'); cause.status = 401; cause.code = 'sign_in_required'; throw cause;}
    if (expectedOwnerId !== undefined && user.id !== expectedOwnerId) {
      const cause = new Error('Your signed-in account changed. Review where this private plan will be saved.'); cause.code = 'account_changed'; throw cause;
    }
    const state = deviceDraft(); if (!state) throw new Error('Build a draft before saving it to your account.');
    if (expectedDraft !== undefined && JSON.stringify(state) !== expectedDraft) {
      const cause = new Error('Your device plan changed. Review the updated plan before saving it.'); cause.code = 'draft_changed'; throw cause;
    }
    const link = update ? linkedPlan(user) : null;
    if (update && expectedLink && (link?.planId !== expectedLink.planId || link?.revision !== expectedLink.revision)) {
      const cause = new Error('Your linked plan changed. Review the saved copy before updating it.'); cause.code = 'draft_changed'; throw cause;
    }
    if (update && !link) throw new Error('Open a saved plan from this account before updating it.');
    const receiptId=++receiptSequence;
    const result = await api(link ? '/plans/' + encodeURIComponent(link.planId) : '/plans', {method:link ? 'PUT' : 'POST', body:{title,state,...(link ? {revision:link.revision} : {consent:true})}});
    if (!result.item?.id || !Number.isInteger(result.item.revision)) throw new Error('The account did not return a valid saved-plan receipt. Check your account copies before trying again.');
    try {await setLink(user,result.item,receiptId);} catch {savedEvent();return {...result,linkSaved:false};}
    savedEvent();
    return result;
  }
  const clone = value => JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const normalized = value => String(value ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const provider = value => ({sophialearning:'sophia',sophiaorg:'sophia',collegelevelexaminationprogram:'clep',jointservicestranscript:'jst',communitycollegeoftheairforce:'ccaf'}[normalized(value)] || normalized(value));
  const factFields = ['provider','code','title','credits','creditSystem','status','completedOn','institution','sourceProgramId'];
  const sameFacts = (a,b) => factFields.every(key => String(a[key] ?? '') === String(b[key] ?? ''));
  function sameCourse(a,b) {
    if (a.catalogCourseId && a.catalogCourseId === b.catalogCourseId) return true;
    if (!provider(a.provider) || provider(a.provider) !== provider(b.provider)) return false;
    if (provider(a.provider) === 'university' && (!normalized(a.institution) || normalized(a.institution) !== normalized(b.institution) || a.sourceProgramId !== b.sourceProgramId)) return false;
    return Boolean(a.code && b.code && normalized(a.code) === normalized(b.code));
  }
  function draftStorageForRestore() {
    let raw; try {raw = root.localStorage.getItem(DRAFT_KEY);} catch {throw new Error('Device storage is unavailable. Your current courses have not been replaced.');}
    if (raw === null) return {raw,state:null};
    let state; try {state = JSON.parse(raw);} catch {throw new Error('Your device draft could not be read. It has not been replaced. Download or recover a backup before opening another plan.');}
    if (!validDraft(state)) throw new Error('Your device draft needs recovery before opening another plan. It has not been replaced.');
    return {raw,state};
  }
  function storedDraftForRestore() {return draftStorageForRestore().state;}
  function restoreVersions(state) {
    const values=state?.whatIf?.snapshots;
    if(values===undefined)return [];
    if(!Array.isArray(values)||values.length>20)throw new Error('Saved plan versions need recovery. Your device plan has not been replaced.');
    for(const value of values)if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.id!=='string'||!value.id)throw new Error('A saved plan version could not be read. Your device plan has not been replaced.');
    return values;
  }
  function curriculumTools() {return root.DegreeProgramCatalog||(typeof require==='function'?require('./program-catalog.js'):null);}
  function sourceCurriculaForRestore(saved,local) {
    if(![saved,local].some(value=>value&&Object.prototype.hasOwnProperty.call(value,'sourceCurricula')))return null;
    const catalog=curriculumTools();
    if(!catalog?.validateDiscovery||!catalog?.rememberDiscovery)throw new Error('Refresh this page before opening a plan with catalog imports. Your device plan has not been replaced.');
    const byModel=new Map(),byRoute=new Map(),entries=[];
    // Local-first ordering preserves the existing immutable observation. Never
    // silently substitute another route/model that happens to share its ID.
    for(const state of [local,saved]){
      if(!state||state.sourceCurricula===undefined)continue;
      if(!Array.isArray(state.sourceCurricula))throw new Error('Catalog imports need recovery. Your device plan has not been replaced.');
      for(const raw of state.sourceCurricula){
        const entry=catalog.validateDiscovery(raw),model=byModel.get(entry.model.id),route=byRoute.get(entry.route.id);
        if(model&&stateText(model)!==stateText(entry)||route&&stateText(route)!==stateText(entry))throw new Error('Two catalog imports share a model or route ID with different requirements or sources. Your device plan has not been replaced.');
        if(model||route)continue;
        byModel.set(entry.model.id,entry);byRoute.set(entry.route.id,entry);entries.push(entry);
      }
    }
    return{catalog,entries};
  }
  function keepSourceCurricula(state,imports) {
    if(!imports)return state;
    // The existing writer enforces five imports, 300 KB of import material and
    // the 480 KB whole-workspace limit without dropping an existing import.
    let checked={...state,sourceCurricula:[]};
    for(const entry of imports.entries)checked=imports.catalog.rememberDiscovery(checked,entry);
    state.sourceCurricula=checked.sourceCurricula;
    return state;
  }
  function mergePlan(saved,local,planId) {
    const next = clone(saved),sourceImports=sourceCurriculaForRestore(saved,local);
    const hasPrivate=value=>value&&(Object.prototype.hasOwnProperty.call(value,'auditDrafts')||Object.prototype.hasOwnProperty.call(value,'customCurricula'));
    const audit=hasPrivate(saved)||hasPrivate(local)?root.AuditCurriculum||(typeof require==='function'?require('./audit-curriculum.js'):null):null;
    if((hasPrivate(saved)||hasPrivate(local))&&!audit?.validatePrivateWork)throw new Error('Refresh your account page before opening a plan with private requirements. Your device plan has not been replaced.');
    if(audit){audit.validatePrivateWork(saved);if(local)audit.validatePrivateWork(local);}
    restoreVersions(saved);restoreVersions(local);
    if (!local) return {state:keepSourceCurricula(next,sourceImports),conflicts:0};
    if(stateText(saved)===stateText(local))return {state:keepSourceCurricula(next,sourceImports),conflicts:0};
    // A degree target is a view over the student's shared source records. A
    // historical snapshot never changes newer source facts or revives an old
    // school approval on a record that is already present on this device.
    const learning = clone(local.learning), usedIds = new Set(learning.map(record => record.id));
    const unique = values => [...new Map(values.map(value => [JSON.stringify(value),value])).values()];
    const review = {courses:unique([...list(saved.accountRestoreReview?.courses),...list(local.accountRestoreReview?.courses)].map(clone)),notes:unique([...list(saved.accountRestoreReview?.notes),...list(local.accountRestoreReview?.notes)].map(clone))};
    let conflicts = 0;
    const archive = (current,snapshot,index) => {
      const item = {id:planId + '-course-' + index,planId,currentRecordId:current.id,savedRecord:clone(snapshot)};
      if (!review.courses.some(entry => entry.currentRecordId === current.id && JSON.stringify(entry.savedRecord) === JSON.stringify(snapshot))) review.courses.push(item);
      conflicts++;
    };
    saved.learning.forEach((record,index) => {
      const sameId = learning.find(current => current.id && current.id === record.id);
      const matches = learning.filter(current => sameCourse(current,record) && !(current.completedOn && record.completedOn && current.completedOn !== record.completedOn && current.id !== record.id));
      const current = sameId && (sameCourse(sameId,record) || !sameId.provider || !record.provider) ? sameId : matches.length === 1 ? matches[0] : null;
      if (current) {
        if (!sameFacts(current,record)) archive(current,record,index);
        return;
      }
      if (matches.length > 1) {archive({id:null},record,index); return;}
      const restored = clone(record);
      if (!restored.id || usedIds.has(restored.id)) {
        const base = 'restored-' + planId.replace(/[^A-Za-z0-9_-]/g,'').slice(0,50) + '-' + index;
        let suffix = 0; restored.id = base;
        while (usedIds.has(restored.id)) restored.id = base + '-' + (++suffix);
      }
      usedIds.add(restored.id); learning.push(restored);
    });
    const mergeNotes = (previous,current,path=[]) => {
      const result = clone(object(previous));
      for (const [key,value] of Object.entries(object(current))) {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          Object.defineProperty(result,key,{value:mergeNotes(result[key],value,[...path,key]),writable:true,enumerable:true,configurable:true});
        } else {
          if (Object.prototype.hasOwnProperty.call(result,key) && JSON.stringify(result[key]) !== JSON.stringify(value)) {
            const note = {planId,path:[...path,key],savedNote:clone(result[key]),currentNote:clone(value)};
            if (!review.notes.some(entry => JSON.stringify(entry) === JSON.stringify(note))) review.notes.push(note);
            conflicts++;
          }
          Object.defineProperty(result,key,{value:clone(value),writable:true,enumerable:true,configurable:true});
        }
      }
      return result;
    };
    next.learning = learning;
    next.sheet = {...object(saved.sheet),notes:mergeNotes(object(saved.sheet).notes,object(local.sheet).notes)};
    // Open-slot course choices: keep both sides per degree; this device's choice for the same slot wins.
    const slotChoices = {};
    for (const source of [object(saved.sheet).slotChoices,object(local.sheet).slotChoices]) for (const [programId,choices] of Object.entries(object(source))) if (choices && typeof choices === 'object' && !Array.isArray(choices)) Object.defineProperty(slotChoices,programId,{value:{...object(slotChoices[programId]),...clone(choices)},writable:true,enumerable:true,configurable:true});
    if (Object.keys(slotChoices).length) next.sheet.slotChoices = slotChoices; else delete next.sheet.slotChoices;
    // Retain working settings and notes for other degrees while opening the
    // saved target's settings. No course evaluation is copied between targets.
    const activeTargets = new Set([saved.selectedPathwayId,saved.profile?.pathwayId].filter(Boolean));
    const perProgram = key => {
      const previous = object(saved[key]), current = object(local[key]), merged = {...previous,...current};
      for (const id of activeTargets) if (Object.prototype.hasOwnProperty.call(previous,id)) Object.defineProperty(merged,id,{value:clone(previous[id]),enumerable:true,writable:true,configurable:true});
      return merged;
    };
    next.scenarios = perProgram('scenarios');
    next.savings = perProgram('savings');
    if(audit){
      const drafts=new Map([...list(saved.auditDrafts?.drafts),...list(local.auditDrafts?.drafts)].map(draft=>[draft.key,clone(draft)]));
      if(saved.auditDrafts||local.auditDrafts)next.auditDrafts={version:1,drafts:[...drafts.values()]};
      const imports=new Map();
      for(const entry of [...list(saved.customCurricula),...list(local.customCurricula)]){
        const old=imports.get(entry.route.id);
        if(old&&JSON.stringify(old)!==JSON.stringify(entry))throw new Error('Two private audits share an ID with different requirements. Your device plan has not been replaced. Keep a backup before importing a new version.');
        imports.set(entry.route.id,clone(entry));
      }
      if(saved.customCurricula||local.customCurricula)next.customCurricula=[...imports.values()];
    }
    // Saved comparisons are private work even when neither plan has an imported audit.
    const snapshots=new Map();
    for(const value of [saved,local])for(const snapshot of restoreVersions(value))snapshots.set(snapshot.id,clone(snapshot));
    if(snapshots.size>20)throw new Error('These plans have too many saved versions to combine. Your device plan has not been replaced.');
    if(snapshots.size)next.whatIf={...object(next.whatIf),snapshots:[...snapshots.values()]};
    // Checklists are current student work, shared across degree views. Keep
    // every local collection when opening an older account snapshot; the
    // local copy of a collection also preserves intentional task deletions.
    if (Object.prototype.hasOwnProperty.call(local,'checklist')) {
      const current=local.checklist, previous=saved.checklist;
      const valid=value=>value&&value.version===1&&value.plans&&typeof value.plans==='object'&&!Array.isArray(value.plans);
      if (!valid(current)||previous!==undefined&&!valid(previous)) throw new Error('A saved checklist needs recovery. Your device plan has not been replaced.');
      const plans={...clone(previous?.plans||{}),...clone(current.plans)};
      if (Object.keys(plans).length>100) throw new Error('These plans have too many checklist collections to combine. Your device plan has not been replaced.');
      next.checklist={version:1,plans};
    }
    next.accountRestoreReview = review;
    if (learning.some(record => record.status === 'earned')) next.profile.hasPrior = 'some';
    if (JSON.stringify(learning) !== JSON.stringify(saved.learning)) {
      next.journey = {...object(next.journey),planReviewed:false,schoolContacted:false};
    }
    if(audit)audit.validatePrivateWork(next);
    return {state:keepSourceCurricula(next,sourceImports),conflicts};
  }
  // Emailed work has no authenticated owner. Prepare a local-only review, then
  // require deliberate consent before importing it. Never create a cloud link
  // or reuse an earlier sign-in/save intention for the received private state.
  const externalRestores=new WeakMap(),SAVE_INTENT_KEY='degreesteps-plan-save-intent-v1';
  function restoreProblem(message,code) {const error=new Error(message);error.code=code;return error;}
  function validateExternalDraft(state) {
    if(!validDraft(state)||state.learning.length>2000||state.learning.some(value=>!value||typeof value!=='object'||Array.isArray(value)))throw restoreProblem('This emailed plan could not be read. Your current plan has not changed.','invalid_restore');
    if(Object.prototype.hasOwnProperty.call(state,'checklist')){
      const value=state.checklist;
      if(!value||value.version!==1||!value.plans||typeof value.plans!=='object'||Array.isArray(value.plans)||Object.keys(value.plans).length>100)throw restoreProblem('This plan has a checklist that needs recovery. Your current plan has not changed.','invalid_restore');
    }
    restoreVersions(state);
    const text=JSON.stringify(state),size=root.TextEncoder?new root.TextEncoder().encode(text).byteLength:encodeURIComponent(text).replace(/%[0-9A-F]{2}/g,'x').length;
    if(size>480000)throw restoreProblem('These plans are too large to combine safely. Keep a backup before opening another plan. Your current plan has not changed.','restore_too_large');
  }
  function rememberOutgoingDegree(local,saved) {
    if(!local||local.sheet?.isExample)return local;
    const id=local.selectedPathwayId||local.profile.pathwayId||(local.profile.school&&local.profile.degree?'custom-target':null);
    if(!id)return local;
    const catalog=curriculumTools();
    if(!catalog?.targetIdentity||!catalog?.planHistoryId||!catalog?.rememberPlan)throw restoreProblem('Refresh this page before opening another degree. Your current plan has not changed.','restore_tools_unavailable');
    const routeFor=state=>{
      const selected=state.selectedPathwayId||state.profile.pathwayId||(state.profile.school&&state.profile.degree?'custom-target':undefined);
      return list(state.sourceCurricula).find(value=>value?.route?.id===selected)?.route||list(state.customCurricula).find(value=>value?.route?.id===selected)?.route||{id:selected};
    };
    const previous={pathway:routeFor(local)},identity=catalog.targetIdentity(local,previous),nextIdentity=catalog.targetIdentity(saved,{pathway:routeFor(saved)});
    if(!identity||nextIdentity&&stateText(identity.route)===stateText(nextIdentity.route))return local;
    const historyId=catalog.planHistoryId(local,previous),versions=restoreVersions(local);
    if(versions.length>=20&&!versions.some(value=>value.id===historyId))throw restoreProblem('Your saved versions are full. Keep a private backup or remove an old version in Compare plans before opening another degree. Your current plan has not changed.','restore_history_full');
    return catalog.rememberPlan(local,previous);
  }
  function prepareExternalDraftRestore(snapshot) {
    validateExternalDraft(snapshot);
    const saved=clone(snapshot),stored=draftStorageForRestore();
    if(stored.state)validateExternalDraft(stored.state);
    let link;try {link=root.localStorage.getItem(LINK_KEY);} catch {throw restoreProblem('Device storage is unavailable. Your current plan has not changed.','storage_unavailable');}
    const merged=mergePlan(saved,rememberOutgoingDegree(stored.state,saved),'emailed-plan');
    validateExternalDraft(merged.state);
    const review=Object.freeze({needsConfirmation:stored.state!==null&&stateText(saved)!==stateText(stored.state),coursesPreserved:stored.state?.learning.length||0,conflicts:merged.conflicts});
    externalRestores.set(review,{raw:stored.raw,link,sequence:receiptSequence,state:merged.state});
    return review;
  }
  function commitExternalDraftRestore(review,{consent=false}={}) {
    const prepared=externalRestores.get(review);
    if(!prepared)throw restoreProblem('Review the emailed plan again before opening it. Your current plan has not changed.','invalid_restore');
    if(consent!==true)throw restoreProblem('Confirm that these plans are yours before combining private courses and notes.','restore_consent_required');
    let current,link;
    try {current=root.localStorage.getItem(DRAFT_KEY);link=root.localStorage.getItem(LINK_KEY);} catch {throw restoreProblem('Device storage is unavailable. Your current plan has not changed.','storage_unavailable');}
    if(current!==prepared.raw)throw restoreProblem('Your plan changed in another tab. Review the latest version before opening this email. Your current plan has not changed.','draft_changed');
    if(link!==prepared.link||receiptSequence!==prepared.sequence)throw restoreProblem('Your account changed. Review the plans again before opening this email. Your current plan has not changed.','account_changed');
    let previousIntent;
    try {
      previousIntent=root.sessionStorage?.getItem?.(SAVE_INTENT_KEY);
      // Removing receipt/intent metadata first cannot discard student work. If
      // storage later refuses the atomic draft write, the original draft stays.
      root.sessionStorage?.removeItem(SAVE_INTENT_KEY);
      root.localStorage.removeItem(LINK_KEY);
      root.localStorage.setItem(DRAFT_KEY,JSON.stringify(prepared.state));
    } catch {
      // A failed atomic draft write may have removed UI metadata first. Restore
      // only our own removals while the original draft/account context remains
      // unchanged; never resurrect a receipt after another tab changed work.
      try{
        const currentLink=root.localStorage.getItem(LINK_KEY);
        if(root.localStorage.getItem(DRAFT_KEY)===prepared.raw&&receiptSequence===prepared.sequence&&(currentLink===null||currentLink===prepared.link)){
          if(currentLink===null&&prepared.link!==null)root.localStorage.setItem(LINK_KEY,prepared.link);
          if(previousIntent!==undefined&&previousIntent!==null&&root.sessionStorage?.getItem?.(SAVE_INTENT_KEY)===null)root.sessionStorage.setItem?.(SAVE_INTENT_KEY,previousIntent);
        }
      }catch{}
      throw restoreProblem('Your browser could not save the emailed plan. Your current plan has not changed. Check site storage and try again.','storage_unavailable');
    }
    receiptSequence++;invalidate();externalRestores.delete(review);
    return {conflicts:review.conflicts,coursesPreserved:review.coursesPreserved};
  }
  async function openPlan(id) {
    const current = await session(true); if (!current.user) throw new Error('Sign in to open your saved plan.');
    const receiptId=++receiptSequence;
    const result = await api('/plans/' + encodeURIComponent(id));
    if (!validDraft(result.item?.state)) throw new Error('This saved plan is not compatible with the current planner. Download a copy before changing it.');
    if (!result.item.id || !Number.isInteger(result.item.revision)) throw new Error('This saved plan is missing its version information. Your device draft has not been changed.');
    const local = storedDraftForRestore(), merged = mergePlan(result.item.state,local,result.item.id);
    if(receiptId!==receiptSequence||cachedSession?.user?.id!==current.user.id)throw new Error('Your account or plan changed. Open your saved plans to continue.');
    // setItem is atomic: a quota failure leaves the original device draft intact.
    root.localStorage.setItem(DRAFT_KEY,JSON.stringify(merged.state));
    await setLink(current.user,result.item,receiptId);
    return {...result,restore:{conflicts:merged.conflicts,coursesPreserved:local?.learning.length || 0}};
  }
  async function signOut() {const result = await auth('/logout',{method:'POST'}); clearLink(); try {root.sessionStorage?.removeItem('degreesteps-plan-save-intent-v1');} catch {} invalidate(); return result;}
  return Object.freeze({DRAFT_KEY,LINK_KEY,api,auth,session,invalidate,deviceDraft,linkedPlan,clearLink,uploadDraft,openPlan,signOut,saveState,prepareExternalDraftRestore,commitExternalDraftRestore});
}));
