/* Reopen an emailed plan without replacing newer private student work. New links
   carry their bearer token in the fragment; exchange it in a POST body, never a
   query string, and keep it only in this page's memory while a retry is needed. */
(function(root){
  'use strict';
  const doc=root.document,Account=root.DegreeAccount;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const title=doc.querySelector('[data-reopen-title]'),body=doc.querySelector('[data-reopen-body]');
  const show=(heading,html)=>{title.textContent=heading;body.innerHTML=html;doc.title=heading+' — DegreeSteps';title.focus?.();};
  const keep='<a class="ds-reopen-secondary" href="/plan.html">Keep my current plan</a>';
  const expired=()=>show('This plan link has expired','<p>This link is incomplete or its 365-day lifetime has ended. Start a new plan, or sign in to open a saved one.</p><div class="ds-reopen-actions"><a class="ds-reopen-primary" href="/start.html">Start a free plan</a><a class="ds-reopen-secondary" href="/account.html?returnTo=%2Fplan.html">Sign in</a></div>');
  let token='',received=null,loading=false;
  try{token=decodeURIComponent(root.location.hash.slice(1));root.history.replaceState(root.history.state,'',root.location.pathname);}catch{}
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){expired();return;}
  function recover(error){
    const changed=error?.code==='draft_changed',accountChanged=error?.code==='account_changed';
    show(changed?'Your plan changed in another tab':accountChanged?'Your account changed':'Your current plan is safe',
      '<p>'+esc(error?.message||'We could not read this plan. Your current plan has not changed.')+'</p><div class="ds-reopen-actions"><button type="button" class="ds-reopen-primary" data-reopen-review>Review plans again</button>'+keep+'</div>');
    body.querySelector('[data-reopen-review]').addEventListener('click',reviewReceived);
  }
  function commit(review){
    try{Account.commitExternalDraftRestore(review,{consent:true});root.location.replace('/plan.html?reopened=1');}
    catch(error){recover(error);}
  }
  function reviewReceived(){
    if(!received)return;
    if(!Account?.prepareExternalDraftRestore||!Account?.commitExternalDraftRestore){recover(new Error('The plan tools did not load. Reload this link from your email. Your current plan has not changed.'));return;}
    let review;
    try{review=Account.prepareExternalDraftRestore(received.snapshot);}catch(error){recover(error);return;}
    if(!review.needsConfirmation){commit(review);return;}
    show('Open the plan from your email?',
      '<p><strong>'+esc(received.title||'Your DegreeSteps plan')+'</strong></p><p>Open this degree with your current courses, notes, checklist and saved versions kept. Older course details that differ stay separate for review.</p>'+
      '<label class="ds-plan-email-check"><input type="checkbox" data-reopen-consent><span>These are both my plans. Keep my current courses and notes.</span></label>'+
      '<div class="ds-reopen-actions"><button type="button" class="ds-reopen-primary" data-reopen-replace disabled>Open emailed plan</button>'+keep+'</div>');
    const consent=body.querySelector('[data-reopen-consent]'),button=body.querySelector('[data-reopen-replace]');
    consent.addEventListener('change',()=>{button.disabled=!consent.checked;});
    button.addEventListener('click',()=>{if(consent.checked)commit(review);});
    consent.focus();
  }
  function retry(){
    show('We couldn’t open your plan','<p>The connection or plan service is temporarily unavailable. Your current plan has not changed.</p><div class="ds-reopen-actions"><button type="button" class="ds-reopen-primary" data-reopen-retry>Try again</button>'+keep+'</div>');
    body.querySelector('[data-reopen-retry]').addEventListener('click',load);
  }
  async function load(){
    if(loading)return;loading=true;
    show('Opening your plan…','<p>One moment.</p>');
    try{
      const response=await root.fetch('/api/plan-email/reopen',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json','X-Plan-Email-Request':'1'},body:JSON.stringify({token})});
      if(response.status===404){expired();return;}
      if(!response.ok){retry();return;}
      const data=await response.json();
      if(!data||typeof data!=='object'||Array.isArray(data)){retry();return;}
      if(data.snapshot!==null&&data.snapshot!==undefined){received=data;reviewReceived();return;}
      if(typeof data.planId==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(data.planId)){root.location.replace('/portal.html?usePlan='+encodeURIComponent(data.planId));return;}
      if(typeof data.sourcePath==='string'&&/^\/(?:blog|guides|degree-plans)\/[a-z0-9-]+\/$/.test(data.sourcePath)){root.location.replace(data.sourcePath);return;}
      retry();
    }catch{retry();}
    finally{loading=false;}
  }
  load();
}(globalThis));
