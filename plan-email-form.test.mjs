/** Check both renderers and the actual submit handler with synthetic, offline requests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {planEmailMarkup} from './scripts/plan-email-markup.mjs';
import {planEmailInternals} from './server/plan-email.mjs';

const source=readFileSync(new URL('./dist/plan-email.js',import.meta.url),'utf8');
const page={source:'/degree-plans/synthetic/',planId:'synthetic'};
const reopenUrl='https://plans.synthetic.invalid/reopen-plan.html#synthetic';

function client(pageData=page){
  const handlers={},requests=[],responses=[];
  const context={
    document:{readyState:'complete',addEventListener(type,handle){handlers[type]=handle;}},
    URL,location:new URL(pageData.source,'https://plans.synthetic.invalid'),
    async fetch(url,options){
      requests.push({url,body:JSON.parse(options.body)});
      const response=responses.shift();
      return {ok:response.ok,json:async()=>response};
    }
  };
  runInNewContext(source,context);
  const email={value:'student@example.invalid',checkValidity:()=>true,removeAttribute(){}};
  const updates={checked:false};
  const button={textContent:'Send plan link',closest:()=>null};
  const status={querySelector:()=>null,focus(){}};
  const form={
    id:'synthetic',elements:{email,updates,website:{value:''}},
    closest:selector=>selector==='[data-plan-email-form]'?form:{dataset:pageData},
    querySelector:selector=>selector==='.ds-plan-email-status'?status:button,
    querySelectorAll:selector=>selector.includes('.ds-plan-email-send')?[button]:[]
  };
  function submit(){
    handlers.submit({target:form,preventDefault(){}});
    return new Promise(done=>setImmediate(done));
  }
  return {api:context.DegreePlanEmail,submit,requests,responses,email,updates,button,status};
}

test('Public plan forms match, with optional consent before Send and a linked explanation',()=>{
  const {api}=client();
  const html=api.markup(page);
  const id=html.match(/aria-controls="([^"]+)"/)[1];
  assert.equal(html,planEmailMarkup({...page,id}));
  const workspace=api.markup({source:'/plan.html',open:true});
  assert(workspace.includes(planEmailInternals.WORKSPACE_CONSENT_TEXT.split(' Privacy Policy:')[0]));
  for(const form of [html,workspace]){
    const check=form.match(/<input type="checkbox"[^>]+>/)[0];
    assert.doesNotMatch(check,/\b(?:required|checked)\b/);
    assert(form.includes(planEmailInternals.UPDATES_TEXT+' <span class="ds-plan-email-optional">(optional)</span>'));
    assert(form.indexOf(check)<form.indexOf('type="submit"'));
    const description=check.match(/aria-describedby="([^"]+)"/)[1];
    assert(form.includes('id="'+description+'">A new transfer option'));
    assert(form.includes('Unsubscribe anytime.'));
  }
});

test('Submitting the default plan link never implies consent to updates',async()=>{
  const c=client();
  c.responses.push({ok:true,sent:true,reopenUrl});
  const pending=c.submit();
  assert(c.email.disabled&&c.updates.disabled&&c.button.disabled);
  await c.submit();
  await pending;
  assert.equal(c.requests.length,1);
  assert.equal(c.requests[0].url,'/api/plan-email');
  assert.equal(c.requests[0].body.consentVersion,planEmailInternals.CONSENT_VERSION);
  assert.equal(c.requests[0].body.updates,false);
  assert(!Object.hasOwn(c.requests[0].body,'snapshot'));
  assert(c.button.hidden);
  assert.match(c.status.innerHTML,/Check your inbox/);
  assert.doesNotMatch(c.status.innerHTML,/updates|student@example/);
});

test('Retry restores controls and acknowledges a deliberate opt-in even when delivery is unconfirmed',async()=>{
  const c=client();
  c.responses.push({ok:false,error:'Try again.'},{ok:true,sent:false,reopenUrl});
  await c.submit();
  assert.equal(c.status.innerHTML,'Try again.');
  assert(!c.email.disabled&&!c.updates.disabled&&!c.button.disabled&&!c.button.hidden);
  assert.equal(c.button.textContent,'Send plan link');
  c.updates.checked=true;
  await c.submit();
  assert.deepEqual(c.requests.map(request=>request.body.updates),[false,true]);
  assert.match(c.status.innerHTML,/couldn’t confirm email delivery/);
  assert.match(c.status.innerHTML,/requested occasional updates/);
  assert.doesNotMatch(c.status.innerHTML,/student@example/);
});

test('Guide links use guide wording and the matching consent receipt in both renderers',async()=>{
  for(const source of ['/blog/transfer/','/guides/transcripts/']){
    const guide={source,label:'Email me this guide'},c=client(guide);
    const html=c.api.markup(guide),id=html.match(/aria-controls="([^"]+)"/)[1];
    assert.equal(html,planEmailMarkup({...guide,id}));
    assert(html.includes(planEmailInternals.GUIDE_CONSENT_TEXT.split(' Privacy Policy:')[0]));
    assert.match(html,/Send guide link/);
    c.responses.push({ok:true,sent:true,reopenUrl});
    await c.submit();
    assert.equal(c.requests[0].body.consentVersion,planEmailInternals.GUIDE_CONSENT_VERSION);
    assert.equal(c.requests[0].body.updates,false);
    assert.match(c.status.innerHTML,/Your guide link/);
  }
});

test('an estimate uses its own consent receipt and sends no private draft, price or preferences',async()=>{
  const estimate={...page,estimate:'true'},c=client(estimate);
  const html=c.api.markup({...estimate,estimate:true});
  assert.match(html,/data-estimate="true"/);
  assert.match(html,/Email me this estimate/);
  assert(html.includes(planEmailInternals.ESTIMATE_CONSENT_TEXT.split(' Privacy Policy:')[0]));
  assert.doesNotMatch(html.match(/<input type="checkbox"[^>]+>/)[0],/\b(?:required|checked)\b/);
  c.responses.push({ok:true,sent:true,reopenUrl});
  await c.submit();
  assert.deepEqual(c.requests[0].body,{sourcePath:page.source,planId:page.planId,email:'student@example.invalid',
    consentVersion:planEmailInternals.ESTIMATE_CONSENT_VERSION,updates:false,website:''});
  assert.match(c.status.innerHTML,/Your estimate link/);
});
