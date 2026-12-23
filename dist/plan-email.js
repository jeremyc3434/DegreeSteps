/* "Email me this plan": a secondary, inline form on public plan pages, guides and the Save plan dialog.
   Sends the address, the page, the public plan id and (in the workspace only) the exact local draft to /api/plan-email.
   Also forwards /plan.html?reopen=<token> links to the reopen page before the workspace starts. */
(function(root){
  'use strict';
  const doc=root.document;if(!doc||root.DegreePlanEmail)return;
  const CONSENT_VERSION='plan-email-v1',DRAFT_KEY='degreepath-guide-v3';
  const reviews=new WeakMap();
  function bindReview(formNode,snapshot){
    if(formNode&&typeof snapshot==='string')reviews.set(formNode,snapshot);
  }
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Reopen links: leave the workspace before it reads this device's draft. The token moves to the fragment,
  // which is never sent to a server or in a Referer header.
  try{
    const url=new URL(root.location.href),token=url.searchParams.get('reopen');
    if(url.pathname==='/plan.html'&&token){root.location.replace('/reopen-plan.html#'+encodeURIComponent(token));return;}
  }catch{}
  const isGuide=source=>/^\/(?:blog|guides)\//.test(source);
  let count=0;
  /** The form markup. Server-rendered pages use the same structure from scripts/plan-email-markup.mjs. */
  function markup({source,planId='',estimate=false,label=estimate?'Email me this estimate':'Email me this plan',open=false}){
    const id='plan-email-'+(++count)+'-'+Math.random().toString(36).slice(2,7);
    return '<div class="ds-plan-email" data-plan-email'+(estimate?' data-estimate="true"':'')+' data-source="'+esc(source)+'" data-plan-id="'+esc(planId)+'">'+
      (open?'':'<button type="button" class="ds-plan-email-toggle" data-plan-email-toggle aria-expanded="false" aria-controls="'+id+'">'+esc(label)+'</button>')+
      form(id,open,source==='/plan.html',isGuide(source),estimate)+'</div>';
  }
  function form(id,open,workspace,guide,estimate){
    return '<form class="ds-plan-email-form" id="'+id+'" data-plan-email-form novalidate'+(open?'':' hidden')+'><label class="ds-plan-email-label" for="'+id+'-email">Your email</label>'+
      '<div class="ds-plan-email-row"><input id="'+id+'-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" aria-describedby="'+id+'-note"></div>'+
      '<p class="ds-plan-email-note" id="'+id+'-note">'+(estimate?'We’ll email this estimate and a private link to reopen it. Your answers stay in this window.':workspace?'Anyone with the link can open this copy, including your courses and private notes. Check your email address before sending.':guide?'We’ll email a private link to reopen this guide.':'We’ll email this plan and a private link to reopen it.')+' <a href="/privacy/#plan-email">Privacy Policy</a></p>'+
      '<label class="ds-plan-email-check"><input type="checkbox" name="updates" autocomplete="off" aria-labelledby="'+id+'-updates" aria-describedby="'+id+'-example">'+
      '<span><span id="'+id+'-updates">Send me occasional updates when transfer rules or prices change. <span class="ds-plan-email-optional">(optional)</span></span>'+
      '<span class="ds-plan-email-example" id="'+id+'-example">A new transfer option could let you take a class for less. Unsubscribe anytime.</span></span></label>'+
      '<div class="ds-plan-email-hp"><label for="'+id+'-website">Leave this field empty</label><input id="'+id+'-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'+
      '<button type="submit" class="ds-plan-email-send">Send '+(estimate?'estimate':guide?'guide link':'plan link')+'</button>'+
      '<div class="ds-plan-email-status" role="status" tabindex="-1" aria-live="polite"></div></form>';
  }
  function readDraft(){try{const value=JSON.parse(root.localStorage.getItem(root.DegreeAccount?.DRAFT_KEY||DRAFT_KEY)||'null');return value&&typeof value==='object'?value:null;}catch{return null;}}
  function show(status,html,kind){status.className='ds-plan-email-status'+(kind?' is-'+kind:'');status.innerHTML=html;}
  async function submit(formNode){
    const box=formNode.closest('[data-plan-email]'),status=formNode.querySelector('.ds-plan-email-status'),input=formNode.elements.email,button=formNode.querySelector('.ds-plan-email-send');
    if(button.disabled||button.closest('[hidden]'))return;
    const address=String(input.value||'').trim();
    if(!address||!input.checkValidity()){input.setAttribute('aria-invalid','true');show(status,'Enter an email address like name@example.com.','error');input.focus();return;}
    input.removeAttribute('aria-invalid');
    const estimate=box?.dataset.estimate==='true';
    const source=box?.dataset.source||'',payload={email:address,sourcePath:source,updates:formNode.elements.updates.checked,consentVersion:estimate?'plan-email-estimate-v1':isGuide(source)?'plan-email-guide-v1':CONSENT_VERSION,website:formNode.elements.website.value};
    if(box?.dataset.planId)payload.planId=box.dataset.planId;
    if(!estimate&&source==='/plan.html'){
      const draft=readDraft();
      if(!draft||reviews.get(formNode)!==JSON.stringify(draft)){
        show(status,'Your plan changed. Close this window and choose Save plan again to review it before sending.','error');return;
      }
      payload.consentVersion='plan-email-workspace-v2';
      payload.snapshot=draft;
      if(typeof draft.selectedPathwayId==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(draft.selectedPathwayId))payload.planId=draft.selectedPathwayId;
    }
    const sendLabel=button.textContent;
    input.disabled=formNode.elements.updates.disabled=button.disabled=true;button.textContent='Sending…';show(status,'','');
    try{
      const response=await root.fetch('/api/plan-email',{method:'POST',credentials:estimate?'omit':'same-origin',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-Plan-Email-Request':'1'},body:JSON.stringify(payload)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.ok){show(status,esc(data.error||'Email is temporarily unavailable. Please try again.'),'error');return;}
      const link=data.reopenUrl?'<div class="ds-plan-email-link"><label for="'+formNode.id+'-link">Your '+(estimate?'estimate':isGuide(source)?'guide':'plan')+' link</label><div class="ds-plan-email-row"><input id="'+formNode.id+'-link" type="text" readonly value="'+esc(data.reopenUrl)+'"><button type="button" class="ds-plan-email-copy" data-plan-email-copy>Copy link</button></div></div>':'';
      const updates=payload.updates&&data.reopenUrl?'<span>You also requested occasional updates.</span>':'';
      formNode.querySelectorAll('.ds-plan-email-label,.ds-plan-email-row,.ds-plan-email-check,.ds-plan-email-note,.ds-plan-email-send').forEach(node=>{node.hidden=true;});
      show(status,(data.sent?'<strong>Sent.</strong> Check your inbox for the link.':'<strong>Copy your private link.</strong> We couldn’t confirm email delivery. Keep this link to reopen your copy for 365 days.')+updates+link,'success');
      if(estimate&&data.reopenUrl)box.dispatchEvent?.(new root.CustomEvent('DegreeSteps:estimateLink',{bubbles:true}));
      try{root.DegreeSocialUtm?.track?.('email_capture');}catch{}
      (status.querySelector('input')||status).focus?.();
    }catch{show(status,'Email is temporarily unavailable. Please try again.','error');}
    finally{input.disabled=formNode.elements.updates.disabled=button.disabled=false;button.textContent=sendLabel;}
  }
  function openPlanEmailFold(){
    const fold=doc.querySelector('#email-this-plan details');
    if(fold)fold.open=true;
  }
  doc.addEventListener('click',event=>{
    if(event.target?.closest?.('a[href="#email-this-plan"]'))openPlanEmailFold();
    const toggle=event.target?.closest?.('[data-plan-email-toggle]');
    if(toggle){const panel=doc.getElementById(toggle.getAttribute('aria-controls'));if(!panel)return;const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));panel.hidden=!open;if(open)panel.querySelector('input[type=email]')?.focus();return;}
    const copy=event.target?.closest?.('[data-plan-email-copy]');
    if(copy){
      const field=copy.closest('.ds-plan-email-link')?.querySelector('input');if(!field)return;
      field.focus();field.select();
      const done=()=>{copy.textContent='Copied';};
      const fallback=()=>{
        try{if(doc.execCommand('copy')){done();return;}}catch{}
        copy.textContent='Copy the selected link manually';
      };
      try{if(root.navigator?.clipboard?.writeText)root.navigator.clipboard.writeText(field.value).then(done,fallback);else fallback();}catch{fallback();}
    }
  });
  doc.addEventListener('submit',event=>{const formNode=event.target?.closest?.('[data-plan-email-form]');if(!formNode)return;event.preventDefault();submit(formNode);});
  // After a reopened plan loads: one slim, dismissible invitation to save it to a free account. Fixed, so nothing shifts.
  function reopenedBanner(){
    try{const url=new URL(root.location.href);if(url.pathname!=='/plan.html'||url.searchParams.get('reopened')!=='1')return;url.searchParams.delete('reopened');root.history.replaceState(root.history.state,'',url.pathname+url.search+url.hash);}catch{return;}
    const bar=doc.createElement('aside');bar.className='ds-plan-email-banner';bar.setAttribute('aria-label','Plan reopened');
    bar.innerHTML='<p>Plan reopened. Keep it on every device for free.</p><button type="button" class="ds-plan-email-banner-cta">Save to my account</button><button type="button" class="ds-plan-email-banner-close" aria-label="Dismiss">×</button>';
    bar.querySelector('.ds-plan-email-banner-cta').addEventListener('click',async()=>{
      // Review the exact reopened draft first, including any merged notes.
      // The save dialog binds the next sign-in to that reviewed version.
      if(await root.DegreePlanSave?.open?.({fromEmail:true}))bar.remove();
      else if(!root.DegreePlanSave)bar.querySelector('p').textContent='Reload the page and choose Save plan to try again.';
    });
    bar.querySelector('.ds-plan-email-banner-close').addEventListener('click',()=>bar.remove());doc.body.appendChild(bar);
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',()=>{reopenedBanner();if(root.location.hash==='#email-this-plan')openPlanEmailFold();},{once:true});else{reopenedBanner();if(root.location.hash==='#email-this-plan')openPlanEmailFold();}
  root.DegreePlanEmail=Object.freeze({markup,bindReview,CONSENT_VERSION});
}(typeof globalThis!=='undefined'?globalThis:this));
