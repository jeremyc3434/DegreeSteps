/** Server-rendered "Email me this plan" form. Same structure as DegreePlanEmail.markup in dist/plan-email.js. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function planEmailMarkup({id,source,planId='',label='Email me this plan',className=''}){
  if(!/^[a-z0-9-]{1,80}$/.test(id))throw Error('Plan email form ids are lowercase words.');
  return '<div class="ds-plan-email'+(className?' '+esc(className):'')+'" data-plan-email data-source="'+esc(source)+'" data-plan-id="'+esc(planId)+'">'+
    '<button type="button" class="ds-plan-email-toggle" data-plan-email-toggle aria-expanded="false" aria-controls="'+id+'">'+esc(label)+'</button>'+
    '<form class="ds-plan-email-form" id="'+id+'" data-plan-email-form novalidate hidden><label class="ds-plan-email-label" for="'+id+'-email">Your email</label>'+
    '<div class="ds-plan-email-row"><input id="'+id+'-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" aria-describedby="'+id+'-note"><button type="submit" class="ds-plan-email-send">Send</button></div>'+
    '<label class="ds-plan-email-check"><input type="checkbox" name="updates"><span>Send me occasional updates when transfer rules or prices change</span></label>'+
    '<div class="ds-plan-email-hp"><label for="'+id+'-website">Leave this field empty</label><input id="'+id+'-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'+
    '<p class="ds-plan-email-note" id="'+id+'-note">We’ll email this plan and a private link to reopen it. <a href="/privacy/#plan-email">Privacy Policy</a></p>'+
    '<div class="ds-plan-email-status" role="status" aria-live="polite"></div></form></div>';
}
