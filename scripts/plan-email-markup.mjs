/** Server-rendered "Email me this plan" form. Same structure as DegreePlanEmail.markup in dist/plan-email.js. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function planEmailMarkup({id,source,planId='',label='Email me this plan',className=''}){
  if(!/^[a-z0-9-]{1,80}$/.test(id))throw Error('Plan email form ids are lowercase words.');
  const guide=/^\/(?:blog|guides)\//.test(source);
  return '<div class="ds-plan-email'+(className?' '+esc(className):'')+'" data-plan-email data-source="'+esc(source)+'" data-plan-id="'+esc(planId)+'">'+
    '<button type="button" class="ds-plan-email-toggle" data-plan-email-toggle aria-expanded="false" aria-controls="'+id+'">'+esc(label)+'</button>'+
    '<form class="ds-plan-email-form" id="'+id+'" data-plan-email-form novalidate hidden><label class="ds-plan-email-label" for="'+id+'-email">Your email</label>'+
    '<div class="ds-plan-email-row"><input id="'+id+'-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" aria-describedby="'+id+'-note"></div>'+
    '<p class="ds-plan-email-note" id="'+id+'-note">'+(guide?'We’ll email a private link to reopen this guide.':'We’ll email this plan and a private link to reopen it.')+' <a href="/privacy/#plan-email">Privacy Policy</a></p>'+
    '<label class="ds-plan-email-check"><input type="checkbox" name="updates" autocomplete="off" aria-labelledby="'+id+'-updates" aria-describedby="'+id+'-example">'+
    '<span><span id="'+id+'-updates">Send me occasional updates when transfer rules or prices change. <span class="ds-plan-email-optional">(optional)</span></span>'+
    '<span class="ds-plan-email-example" id="'+id+'-example">A new transfer option could let you take a class for less. Unsubscribe anytime.</span></span></label>'+
    '<div class="ds-plan-email-hp"><label for="'+id+'-website">Leave this field empty</label><input id="'+id+'-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'+
    '<button type="submit" class="ds-plan-email-send">Send '+(guide?'guide':'plan')+' link</button>'+
    '<div class="ds-plan-email-status" role="status" tabindex="-1" aria-live="polite"></div></form></div>';
}
