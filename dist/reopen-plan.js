/* Opens a plan from a "Email me this plan" link. The token arrives in the URL fragment (never sent to a server
   in logs or a Referer), is exchanged once for the plan, and the fragment is removed from history. */
(function(root){
  'use strict';
  const doc=root.document,DRAFT_KEY='degreepath-guide-v3';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const title=doc.querySelector('[data-reopen-title]'),body=doc.querySelector('[data-reopen-body]');
  const show=(heading,html)=>{title.textContent=heading;body.innerHTML=html;doc.title=heading+' — DegreeSteps';};
  const expired=()=>show('This plan link has expired','<p>Links work for 365 days. Start a new plan, or sign in to open a saved one.</p><div class="ds-reopen-actions"><a class="ds-reopen-primary" href="/start.html">Start a free plan</a><a class="ds-reopen-secondary" href="/account.html?returnTo=%2Fplan.html">Sign in</a></div>');
  let token='';try{token=decodeURIComponent(root.location.hash.slice(1));root.history.replaceState(null,'',root.location.pathname);}catch{}
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){expired();return;}
  const local=()=>{try{return root.localStorage.getItem(DRAFT_KEY);}catch{return null;}};
  function open(snapshot){
    try{root.localStorage.setItem(DRAFT_KEY,JSON.stringify(snapshot));}catch{show('Your browser blocked device storage','<p>Allow site storage for degreesteps.com, then open the link from your email again.</p>');return;}
    root.location.replace('/plan.html?reopened=1');
  }
  root.fetch('/api/plan-email/reopen?token='+encodeURIComponent(token),{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}}).then(async response=>{
    if(!response.ok){expired();return;}
    const data=await response.json();
    if(data.snapshot&&typeof data.snapshot==='object'){
      const current=local(),next=JSON.stringify(data.snapshot);
      let hasWork=false;try{const parsed=JSON.parse(current||'null');hasWork=Boolean(parsed&&(parsed.selectedPathwayId||parsed.learning?.length));}catch{}
      if(!current||current===next||!hasWork){open(data.snapshot);return;}
      show('Open the plan from your email?','<p><strong>'+esc(data.title||'Your DegreeSteps plan')+'</strong></p><p>This replaces the plan saved on this device. Save that plan to a free account first if you want to keep both.</p><div class="ds-reopen-actions"><button type="button" class="ds-reopen-primary" data-reopen-replace>Open emailed plan</button><a class="ds-reopen-secondary" href="/plan.html">Keep my current plan</a></div>');
      body.querySelector('[data-reopen-replace]').addEventListener('click',()=>open(data.snapshot));body.querySelector('[data-reopen-replace]').focus();return;
    }
    if(data.planId){root.location.replace('/portal.html?usePlan='+encodeURIComponent(data.planId));return;}
    if(typeof data.sourcePath==='string'&&/^\/(?:blog|guides|degree-plans)\/[a-z0-9-]+\/$/.test(data.sourcePath)){root.location.replace(data.sourcePath);return;}
    expired();
  }).catch(()=>show('We couldn’t open your plan','<p>Check your connection, then open the link from your email again.</p>'));
}(globalThis));
