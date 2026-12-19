/* DegreeSteps owner workspace. The server independently authorizes every action. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), list = value => Array.isArray(value) ? value : [];
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const human = value => String(value || '').replace(/[_-]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const paths = {home:'M3 10.5 12 3l9 7.5M5 9v12h5v-7h4v7h5V9',students:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',degrees:'m2 8 10-5 10 5-10 5L2 8Zm4 2v7c3 3 9 3 12 0v-7M22 8v8',community:'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6A8.4 8.4 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z',marketing:'M3 11h4l11-5v14L7 15H3v-4Zm4 4 2 6h4l-2-4M21 9v8',partners:'m3 8 4-4 5 2 5-2 4 4-2 9-7 4-7-4-2-9Zm5 3 4-3 5 4-4 5-5-6Z',operations:'m12 3 2.5 5 5.5.8-4 4 .9 5.6L12 16l-4.9 2.4.9-5.6-4-4L9.5 8 12 3Z',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6 2 3 3 .5 3 1-1 3 2 2.5-2 2.5 1 3-3 1-3 .5-2 3-2-3-3-.5-3-1 1-3L3 12l2-2.5-1-3 3-1 3-.5 2-3Z'};
  const sections = {
    home:{label:'Home',title:'A clear view of what needs you.',description:'Your operating picture, with the next decisions in one place.',tabs:[['today','Today'],['tasks','Tasks']]},
    students:{label:'Students & support',title:'Help students keep moving.',description:'Find accounts, respond to support requests, and follow up on consented enquiries.',tabs:[['directory','Students'],['support','Support'],['leads','Follow-up']]},
    degrees:{label:'Degrees & courses',title:'Make more degree paths dependable.',description:'Review academic coverage, course evidence, new research, and verified college access.',tabs:[['coverage','Academic coverage'],['research','Degree research'],['starting-plans','Starting plans'],['colleges','College access']]},
    community:{label:'Community',title:'Build a community students can trust.',description:'Review reported content and transfer outcomes, and maintain useful starter guides.',tabs:[['moderation','Moderation'],['starters','Starter guides']]},
    marketing:{label:'Marketing & content',title:'Help the right students find DegreeSteps.',description:'Publish useful resources, prepare campaign drafts, and track real search and site activity.',tabs:[['articles','Articles'],['email','Email signups'],['faqs','FAQs'],['campaigns','Campaign drafts'],['seo','Search Console'],['activity','Site activity']]},
    partners:{label:'Partners & revenue',title:'Keep relationships and revenue clear.',description:'Manage partner conversations, reviewed student offers, and a manual financial ledger.',tabs:[['partners','Partners'],['offers','Student offers'],['finance','Finance']]},
    operations:{label:'AI & operations',title:'Know what is connected and running.',description:'Manage research connections and inspect operational checks without guessing at activity.',tabs:[['status','System status'],['learning','Course help'],['ai','AI connection'],['audit','Activity log']]},
    settings:{label:'Settings & security',title:'One owner. Clear access.',description:'Manage secure connections and review the owner boundary and account protections.',tabs:[['connections','Connections'],['security','Security']]}
  };
  const resources = {
    tasks:{title:'Tasks',singular:'task',path:'/api/owner/tasks',description:'Internal work with a clear next step, priority, and due date.',statuses:['todo','doing','waiting','done'],fields:[['title','Task','text',true],['description','Details','textarea'],['status','Status',['todo','doing','waiting','done']],['priority','Priority',['low','normal','high']],['dueOn','Due date','date']]},
    support:{title:'Support requests',singular:'support request',path:'/api/owner/support',description:'Replies are saved to the student’s help page. No email is sent by these controls.',statuses:['open','in-progress','waiting','resolved'],fields:[['subject','Subject','text',true],['category','Category',['account','plan','course','bug','other']],['body','Request details','textarea',true]]},
    partners:{title:'Partners',singular:'partner',path:'/api/owner/partners',description:'A private relationship list. Adding a contact does not send a message.',statuses:['prospect','contacted','discussing','active','paused'],fields:[['name','Organization name','text',true],['kind','Organization type',['college','provider','other']],['website','Official website','url'],['contactName','Contact name','text'],['contactEmail','Contact email','email'],['stage','Relationship stage',['prospect','contacted','discussing','active','paused']],['notes','Notes','textarea']]},
    leads:{title:'Student follow-up',singular:'follow-up',path:'/api/owner/leads',description:'Only live, consented student requests can be added. Follow-up status never sends or shares a request automatically.',statuses:['new','reviewing','qualified','shared','closed'],fields:[]},
    finance:{title:'Manual ledger',singular:'financial entry',path:'/api/owner/finance',description:'Manual records only. Revenue, expenses, and invoices stay separate; these are not automatic payments or recurring revenue.',statuses:['pending','confirmed','void'],fields:[['kind','Entry type',['revenue','expense','invoice']],['amount','Amount','decimal',true],['currency','Currency',['USD','EUR','GBP','CAD','AUD']],['status','Record status',['pending','confirmed','void']],['occurredOn','Record date','date',true],['counterparty','Organization or person','text'],['description','Description','textarea',true],['periodStart','Period starts (optional)','date'],['periodEnd','Period ends (optional)','date']]}
  };
  let authorized = false, owner = null, section = 'home', tab = 'today', generation = 0, busy = false, dirty = false, pendingLeave = null, focusBeforeDialog = null;
  let activeResource = null, resourceItems = [], resourceOptions = {}, resourceCursor = null, selectedItem = null, starterReplies = [], contentItems = [], contentType = '', contentVersions = [], seo = null, connections = [];
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const button = (action,label,secondary=false,attrs='') => '<button type="button" class="owner-button'+(secondary?' owner-secondary':'')+'" data-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
  const tag = (value,tone) => '<span class="owner-tag"'+(tone?' data-tone="'+tone+'"':'')+'>'+esc(human(value||'Unknown'))+'</span>';
  const safeURL = value => {try{const u=new URL(value,location.origin);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return'';}};
  function date(value) {if(!value)return'Not recorded';const d=new Date(value);return Number.isNaN(d.valueOf())?'Not recorded':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
  function notice(message,error=false) {const node=$(error?'owner-error':'owner-notice');node.textContent=message||'';node.hidden=!message;}
  function clearNotices() {notice('');notice('',true);}
  async function api(path,{method='GET',body}={}) {
    if(path!=='/api/owner/session'&&!authorized)throw Error('Owner access must be verified first.');
    const billingSummary=method==='GET'&&path==='/api/learning/billing/owner-summary';
    if(!billingSummary&&!/^\/api\/(?:owner|community|admin)\/[A-Za-z0-9_/?=&.%:+-]+$/.test(path))throw Error('Invalid management action.');
    const headers={Accept:'application/json'};if(method!=='GET'){headers['Content-Type']='application/json';headers['X-Portal-Request']='1';headers['X-Owner-Request']='1';headers['X-Community-Request']='1';}
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers,...(method!=='GET'?{body:JSON.stringify(body||{})}:{})});
    let data;try{data=await response.json();}catch{data={};}
    if(!response.ok){const error=Error(typeof data.error==='string'?data.error:'This management action could not be completed.');error.status=response.status;error.code=data.code;throw error;}return data;
  }
  function field(name,label,value='',type='text',required=false,hint='') {
    let control;
    if(Array.isArray(type))control='<select name="'+name+'">'+type.map(option=>{const [v,l]=Array.isArray(option)?option:[option,human(option)];return'<option value="'+esc(v)+'"'+(String(value)===String(v)?' selected':'')+'>'+esc(l)+'</option>';}).join('')+'</select>';
    else if(type==='textarea')control='<textarea name="'+name+'" rows="5" maxlength="30000"'+(required?' required':'')+'>'+esc(value)+'</textarea>';
    else control='<input name="'+name+'" type="'+(type==='decimal'?'text':type)+'" value="'+esc(value)+'"'+(type==='decimal'?' inputmode="decimal" pattern="[0-9]+(?:\\.[0-9]{1,2})?"':'')+(required?' required':'')+' maxlength="'+(type==='password'?'4096':'2000')+'"'+(type==='password'?' autocomplete="off" autocapitalize="none" spellcheck="false"':'')+'>';
    return'<label class="owner-field'+(type==='textarea'?' owner-wide':'')+'"><span>'+esc(label)+(required?' *':'')+'</span>'+control+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
  }
  function table(headings,rows,empty='No records to show yet.') {return rows.length?'<div class="owner-table-wrap"><table class="owner-table"><thead><tr>'+headings.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<div class="owner-empty">'+esc(empty)+'</div>';}
  function dialog(html,title) {const wasOpen=$('owner-dialog').open;if(!wasOpen)focusBeforeDialog=document.activeElement;$('owner-dialog-body').innerHTML='<h2 id="owner-dialog-title">'+esc(title)+'</h2>'+html;dirty=false;if(!wasOpen)$('owner-dialog').showModal();else $('owner-dialog-close').focus({preventScroll:true});}
  function closeDialog() {dirty=false;$('owner-dialog').close();if(focusBeforeDialog?.isConnected)focusBeforeDialog.focus();else $('owner-main').focus({preventScroll:true});}
  function guard(action) {if(!dirty)return action();pendingLeave=action;$('owner-discard').showModal();}
  function menu(open) {const wasOpen=document.body.classList.contains('owner-menu-open');document.body.classList.toggle('owner-menu-open',open);$('owner-menu').setAttribute('aria-expanded',String(open));$('owner-mobile-backdrop').hidden=!open;if(open)requestAnimationFrame(()=>{$('owner-navigation').querySelector('[aria-current="page"]')?.focus({preventScroll:true});});else if(wasOpen)$('owner-menu').focus({preventScroll:true});}
  function navigation() {$('owner-navigation').innerHTML=Object.entries(sections).map(([id,s])=>'<button type="button" class="owner-nav-button" data-section="'+id+'"'+(id===section?' aria-current="page"':'')+'>'+icon(id)+'<span>'+s.label+'</span></button>').join('');}
  function selectRoute(nextSection,nextTab,write=true) {
    section=sections[nextSection]?nextSection:'home';const s=sections[section];tab=s.tabs.some(t=>t[0]===nextTab)?nextTab:s.tabs[0][0];
    const fromMobileMenu=document.body.classList.contains('owner-menu-open');if(write)history.replaceState(null,'','#'+section+'/'+tab);navigation();menu(false);clearNotices();
    $('owner-breadcrumb').textContent=s.label;$('owner-heading').innerHTML='<header class="owner-section-heading"><div><h1>'+esc(s.title)+'</h1><p>'+esc(s.description)+'</p></div></header>';
    if(section==='home'&&tab==='today')$('owner-heading').firstElementChild.insertAdjacentHTML('beforeend','<button type="button" class="owner-button owner-secondary" data-go="marketing/email">View email signups</button>');
    if(section==='marketing'&&tab==='email')$('owner-heading').innerHTML='<header class="owner-section-heading"><div><h1>Email signups</h1><p>Track plan and guide requests, optional updates and new accounts.</p></div></header>';
    $('owner-tabs').hidden=s.tabs.length<2;$('owner-tabs').innerHTML=s.tabs.map(([id,label])=>'<button type="button" data-tab="'+id+'"'+(tab===id?' aria-current="page"':'')+'>'+label+'</button>').join('');loadView();if(fromMobileMenu)$('owner-main').focus({preventScroll:true});
  }
  function routeFromHash() {const [s,t]=location.hash.replace(/^#/,'').split('/');selectRoute(s||'home',t,false);}
  function frame(pane) {
    const sources={'starting-plans':'/plan-starter-review.html?ownerEmbed=1',coverage:'/coverage.html?ownerEmbed=1',research:'/admin.html?ownerEmbed=1',colleges:'/admin.html?ownerEmbed=1',ai:'/admin.html?ownerEmbed=1',activity:'/growth.html?ownerEmbed=1'};
    if(!sources[pane])throw Error('This workspace is not available.');
    $('owner-view').innerHTML='<div class="owner-embed-wrap"><iframe id="owner-embedded-workspace" class="owner-embed" src="'+sources[pane]+'" title="'+esc({'starting-plans':'Community starting plan review',coverage:'Academic coverage',research:'Degree research',colleges:'College verification and memberships',ai:'AI connection',activity:'Anonymous site activity'}[pane])+'" loading="eager"></iframe></div>';
    const iframe=$('owner-embedded-workspace');iframe.addEventListener('load',()=>{try{const doc=iframe.contentDocument;doc.body.classList.add('owner-console-embedded');doc.body.dataset.ownerPane=pane;const css=doc.createElement('link');css.rel='stylesheet';css.href='/owner-console-embed.css';doc.head.append(css);doc.addEventListener('click',event=>{const link=event.target.closest('a');if(!link)return;const href=link.getAttribute('href')||'';if(/^(?:\/)?(?:admin|coverage|growth)\.html(?:[?#]|$)/.test(href)){event.preventDefault();selectRoute(href.includes('growth')?'marketing':'degrees',href.includes('growth')?'activity':href.includes('coverage')?'coverage':'research');}});}catch{notice('This workspace could not be embedded. Refresh your owner session and try again.',true);}});
  }
  async function loadView() {
    const stamp=++generation;activeResource=null;selectedItem=null;$('owner-view').innerHTML='<div class="owner-loading" role="status">Opening '+esc(sections[section].tabs.find(t=>t[0]===tab)?.[1]||'workspace')+'…</div>';
    try{
      if(section==='home'&&tab==='today')return await home(stamp);
      if(section==='home'&&tab==='tasks')return await resource('tasks',stamp);
      if(section==='students'&&tab==='directory')return await students(stamp);
      if(section==='students'&&['support','leads'].includes(tab))return await resource(tab,stamp);
      if(section==='degrees')return frame(tab);
      if(section==='community'&&tab==='moderation')return await moderation(stamp);
      if(section==='community'&&tab==='starters')return await content('starters',stamp);
      if(section==='marketing'&&['articles','faqs','campaigns'].includes(tab))return await content(tab,stamp);
      if(section==='marketing'&&tab==='email')return await emailSignups(stamp);
      if(section==='marketing'&&tab==='seo')return await searchConsole(stamp);
      if(section==='marketing'&&tab==='activity')return frame('activity');
      if(section==='partners'&&['partners','finance'].includes(tab))return await resource(tab,stamp);
      if(section==='partners'&&tab==='offers')return await content('offers',stamp);
      if(section==='operations'&&tab==='learning')return await learningUsageView(stamp);
      if(section==='operations'&&tab==='ai')return frame('ai');
      if(section==='operations')return await operations(stamp,tab==='audit');
      if(section==='settings'&&tab==='connections')return await connectionView(stamp);
      if(section==='settings')return await security(stamp);
    }catch(error){if(stamp!==generation)return;$('owner-view').innerHTML='<section class="owner-panel"><h2>This view needs another try.</h2><p>'+esc(error.message)+'</p>'+button('refresh','Try again',true)+'</section>';notice(error.message,true);}
  }
  const attentionTarget = id => /support|ticket/.test(id)?['students','support']:/lead|inquir/.test(id)?['students','leads']:/report|community|evidence/.test(id)?['community','moderation']:/research|degree|coverage/.test(id)?['degrees','coverage']:/task/.test(id)?['home','tasks']:/content|article/.test(id)?['marketing','articles']:['operations','status'];
  async function home(stamp) {
    const data=await api('/api/owner/overview');if(stamp!==generation)return;
    const metrics=list(data.metrics),attention=list(data.attention),sources=list(data.sources);
    $('owner-view').innerHTML='<div class="owner-cards">'+metrics.map(m=>'<article class="owner-metric"><span class="owner-metric-label">'+esc(m.label)+'</span><strong>'+esc(m.availability==='available'&&typeof m.value==='number'&&Number.isFinite(m.value)?m.value.toLocaleString():'Not available')+'</strong><small>'+esc(m.source||'Source not connected')+'</small><small>'+esc(m.description||'')+'</small></article>').join('')+'</div><div class="owner-split"><section class="owner-panel"><div class="owner-panel-head"><div><h2>Today’s queue</h2><p>The next decisions from your connected operating data.</p></div>'+button('new-task','Add task',true)+'</div><div class="owner-queue">'+(attention.length?attention.map(item=>{const [s,t]=attentionTarget(item.id||'');return'<article class="owner-queue-item"><div><h3>'+esc(item.title)+'</h3><p>'+esc(typeof item.count==='number'?item.count+' waiting':'Needs a review')+'</p></div><button type="button" class="owner-button owner-secondary" data-go="'+s+'/'+t+'">Review</button></article>';}).join(''):'<div class="owner-empty"><h3>No attention items were returned.</h3><p>Open Tasks to plan your next work, or refresh your connected data.</p></div>')+'</div></section><aside class="owner-panel"><h2>Connected sources</h2><p class="owner-subtle">Counts identify their source. Missing services stay unknown.</p>'+sources.map(s=>'<div class="owner-activity"><p><strong>'+esc(s.label)+'</strong> '+tag(s.status)+'</p><small>'+esc(s.description||'')+'</small></div>').join('')+'<div class="owner-actions"><button type="button" class="owner-button owner-secondary" data-go="settings/connections">Manage connections</button></div><p class="owner-subtle">Updated '+esc(date(data.generatedAt))+'</p></aside></div>';
  }
  const emailWindows=[7,30,90,365];
  let emailDays=30;
  async function emailSignups(stamp) {
    const data=await api('/api/owner/email?days='+emailDays);
    if(stamp!==generation)return;
    const {audience,directory,period,accounts,days}=data;
    if(days!==emailDays||!audience||!directory||!period)throw Error('Email totals are unavailable. Refresh to try again.');
    const linked=directory.status==='available';
    const num=value=>Number.isSafeInteger(value)&&value>=0?value.toLocaleString():'Unavailable';
    const utc=value=>new Date(value).toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
    const metric=(title,value,note)=>`<article class="owner-metric"><span class="owner-metric-label">${title}</span><strong>${num(value)}</strong><small>${note}</small></article>`;
    const row=(title,value)=>`<div><dt>${title}</dt><dd>${num(value)}</dd></div>`;
    const status={
      'not-connected':'Connect the account directory to count registered addresses and measure later signups.',
      'needs-sync':'Sync the directory to compare email requests with account signups.',
      'unavailable':'The account directory is unavailable. Check the connection and refresh.'
    };
    const showAccounts=linked&&accounts;
    const eligible=showAccounts&&!directory.newerRequests?accounts.joinedAfter+accounts.unmatched:0;
    const advice=!period.requests
      ? (days<365?'No requests in this period. Try a longer date range or check the request form on a degree page.':'No requests in this period. Check the request form on a degree page.')
      : period.saved
        ? 'Check the email setup. Some requests only produced a link or have no confirmed send.'
        : period.unique<10?'A few requests can shift the results. Give this group time to grow before comparing sources.'
        : 'Review the email form at each step. Explain what updates include and keep the choice optional.';
    $('owner-view').innerHTML=`<div class="owner-email">
      <h2>Audience on file</h2>
      ${data.ownerExcluded?'<p class="owner-subtle">Excludes your signed-in address. Only students who chose updates can receive them.</p>':'<p class="owner-notice owner-warning">Your own address may be included in these counts.</p>'}
      <div class="owner-cards">
        ${metric('Unique across forms and accounts',linked?audience.unique:null,linked?num(audience.overlap)+' shared by forms and accounts, counted once.':'Requires a complete account sync.')}
        ${metric('Unique form addresses',audience.formAddresses,'Estimate, plan and guide links, alerts, reviews and school inquiries.')}
        ${metric('Active update subscribers',audience.subscribers,num(audience.planAddresses)+' distinct addresses requested an estimate, plan or guide.')}
        ${metric('Registered addresses',linked?audience.registered:null,linked?'Directory synced '+esc(date(directory.syncedAt))+'.':'Account totals unavailable.')}
      </div>
      <section class="owner-panel">
        <div class="owner-panel-head">
          <div><h2>Estimate, plan and guide requests</h2><p>${utc(data.startAt)} – ${utc(data.generatedAt)} UTC</p></div>
          <label class="owner-field"><select id="owner-email-days" aria-label="Request period">
            ${emailWindows.map(n=>`<option value="${n}"${days===n?' selected':''}>Last ${n} days</option>`).join('')}
          </select></label>
        </div>
        <div class="owner-email-columns">
          <div><h3>People and permissions</h3>
            <dl>${row('Distinct addresses',period.unique)}${row('Chose updates on these requests',period.activeFromRequests)}${row('Currently opted in',period.subscribers)}${row('Addresses requesting unsubscribe',period.unsubscribed)}</dl>
            <p class="owner-subtle">Opt-ins count active choices only. Current subscribers may have signed up earlier. Unsubscribe requests can come from older links or people who never subscribed.</p>
          </div>
          <div><h3>Requests including repeats</h3>
            <dl>${row('Total requests',period.requests)}${row('Accepted by email provider',period.sent)}${row('Link only or send unconfirmed',period.saved)}</dl>
            <p class="owner-subtle">Provider acceptance does not confirm inbox delivery.</p>
          </div>
        </div>
        <p class="owner-email-tip"><strong>Next step</strong> ${advice}</p>
        ${period.requests?`<h3>Where requests started</h3>
          <div class="owner-email-sources">${list(data.sources).map(source=>`
            <section><h4>${esc(source.label)}</h4><dl>
              ${row('Addresses',source.unique)}${row('Chose updates here',source.activeFromRequests)}${row('Requests',source.requests)}${row('Accepted',source.sent)}${row('Link only or unconfirmed',source.saved)}
            </dl></section>`).join('')}</div>
          <p class="owner-subtle">An address can appear under more than one source. Each source counts active opt-ins from its own forms in this period.</p>`:''}
      </section>
      <section class="owner-panel">
        <h2>Accounts after a request</h2>
        ${showAccounts?`
          ${directory.newerRequests?'<p class="owner-email-tip">Some requests are newer than the directory. Sync it again before comparing signups.</p>':''}
          ${eligible?`<p><strong>${num(accounts.joinedAfter)} of ${num(eligible)}</strong> addresses without a prior account registered later.</p>`:''}
          <dl class="owner-email-accounts">${row('Already had an account',accounts.existing)}${row('Registered later',accounts.joinedAfter)}${row('No match at last sync',accounts.unmatched)}${accounts.unknownDate?row('Unknown signup date',accounts.unknownDate):''}</dl>
          <p class="owner-subtle">Compared the first request per address in these ${days} days with the directory synced ${esc(date(directory.syncedAt))}. Later signups can have other causes.</p>
        `:`<p class="owner-subtle">${esc(status[directory.status]||'Account matching is unavailable.')}</p>`}
        ${directory.status==='not-connected'||directory.status==='unavailable'
          ?'<button type="button" class="owner-button owner-secondary" data-go="settings/connections">Check connections</button>'
          :'<button type="button" class="owner-button owner-secondary" data-go="students/directory">Open account directory</button>'}
      </section>
    </div>`;
  }
  function trialPaymentPanel(data,count) {
    const summary=data.trialToPayment||{};
    const {mode,trialAccounts,firstPaymentAccounts,refundedFirstPaymentAccounts}=summary;
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    const checkout=data.paymentsEnabled===true;
    let body='<p>Trial and payment data are unavailable.</p>';
    if(valid(trialAccounts)&&mode==='disabled'&&!checkout){
      body=`<p><strong>${count(trialAccounts)}</strong> ${trialAccounts===1?'account':'accounts'} used free Course help. Checkout is disabled, so payment counts are unavailable.</p>`;
    }else if(checkout&&['live','test'].includes(mode)&&[trialAccounts,firstPaymentAccounts,refundedFirstPaymentAccounts].every(valid)
      &&refundedFirstPaymentAccounts<=firstPaymentAccounts&&firstPaymentAccounts<=trialAccounts){
      const label=mode==='live'?'Live payments':'Test payments only';
      body=`${tag(label)}
        <dl class="owner-definition-list">
          <dt>Accounts that used free Course help</dt><dd>${count(trialAccounts)}</dd>
          <dt>First one-time payment recorded afterward</dt><dd>${count(firstPaymentAccounts)}</dd>
          <dt>Of those, first payments refunded or disputed</dt><dd>${count(refundedFirstPaymentAccounts)}</dd>
        </dl>
        <p class="owner-subtle">Each account counts once after its first successful free request. Excludes prior buyers in this mode, uncertain payment timing and subscriptions. Uses receipt times, which may lag checkout. Refunds include partial refunds.</p>`;
    }
    return `<section class="owner-panel" aria-labelledby="owner-trial-title"><h2 id="owner-trial-title">Free trial to first payment · All time</h2>${body}</section>`;
  }
  async function learningUsageView(stamp) {
    const data=await api('/api/learning/billing/owner-summary');if(stamp!==generation)return;
    const usage=data.usage||{},sales=data.sales||{},limits=data.limits||{};
    const count=value=>Number.isSafeInteger(value)&&value>=0?value.toLocaleString():'Not available';
    const dollars=value=>Number.isSafeInteger(value)&&value>=0?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:value<1000000?4:2}).format(value/1000000):'Not available';
    const minor=value=>Number.isSafeInteger(value)&&value>=0?formatMoney(value,sales.currency||'USD'):'Not available';
    const metric=(label,value,note)=>'<article class="owner-metric"><span class="owner-metric-label">'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>';
    const day=typeof data.day==='string'?data.day:'UTC day unavailable';
    const cache=data.cacheSummary,cacheGroups=list(cache?.groups).slice(0,50),feedback=cache?.feedback||{};
    const reasons={wrong_answer:'Incorrect answer',unclear_steps:'Steps need clarification',missed_question:'Missed the question',source_issue:'Source concern',unnatural_style:'Writing feels unnatural',other:'Other feedback'};
    const timing=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.round(value).toLocaleString()+' ms':'Not measured';
    const cacheRows=cacheGroups.map(group=>'<tr><td>'+esc(group.workflow||'Unspecified')+'<br><small>'+esc(group.model||'Unknown model')+'</small></td><td>'+esc(group.promptVersion||'Unversioned')+'<br><small>'+esc(group.cacheMode||'off')+' · '+esc(group.cacheStatus||'unknown')+'</small></td><td>'+esc(count(group.cacheWriteTokens))+'</td><td>'+esc(count(group.cacheReadTokens))+'</td><td>'+esc(count(group.inputTokens))+'</td><td>'+esc(count(group.outputTokens))+'</td><td>'+esc(timing(group.providerDurationMs?.average))+'</td><td>'+esc(count(group.feedback?.helpful))+' / '+esc(count(group.feedback?.notHelpful))+'</td></tr>').join('');
    const cachePanel='<section class="owner-panel"><div class="owner-panel-head"><div><h2>Homework prompt caching</h2><p>Provider-reported usage by workflow, model and guidance version. Cache reads and writes are separate from uncached input.</p></div><a class="owner-button owner-secondary" href="https://github.com/jeremyc3434/DegreeSteps/tree/main/server/prompts" target="_blank" rel="noopener noreferrer">Review shared guidance</a></div>'+(cache?'<div class="owner-table-wrap"><table class="owner-table"><thead><tr><th>Workflow / model</th><th>Version / setting</th><th>Written tokens</th><th>Read tokens</th><th>Uncached input</th><th>Output</th><th>Provider duration</th><th>Helpful / not helpful</th></tr></thead><tbody>'+ (cacheRows||'<tr><td colspan="8">No course-help usage recorded for this period.</td></tr>')+'</tbody></table></div><p class="owner-subtle">First-token latency is not measured for these non-streamed requests. A verified prefix does not by itself establish a cache hit; the read counter is the evidence.</p><h3>Feedback to review</h3><p>'+esc(count(feedback.helpful))+' helpful · '+esc(count(feedback.notHelpful))+' not helpful</p><dl class="owner-definition-list">'+Object.entries(reasons).map(([key,label])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(count(feedback.reasons?.[key]))+'</dd></div>').join('')+'</dl><p class="owner-subtle">Use these themes to choose a synthetic evaluation case. Review changes to the shared guidance before publishing a new version. Private questions and coursework are not shown here.</p>':'<p>Cache telemetry is not available on this deployment yet.</p>')+'</section>';
    $('owner-view').innerHTML='<section class="owner-panel"><div class="owner-panel-head"><div><h2>Course help</h2><p>Usage for '+esc(day)+'. Payment totals are separate from AI costs.</p></div><a class="owner-button owner-secondary" href="/learn.html">Open student workspace</a></div><div class="owner-actions">'+tag(data.pilotEnabled===true?'Pilot enabled':'Pilot not enabled')+tag(data.paymentsEnabled===true?'Checkout enabled':'Checkout not enabled')+'</div></section>'+trialPaymentPanel(data,count)+'<div class="owner-cards">'+metric('Confirmed AI cost',dollars(usage.confirmedCostMicroUsd),'Recorded model and search usage today')+metric('Unconfirmed usage held',dollars(usage.estimatedCostMicroUsd),'Conservative estimates awaiting reconciliation')+metric('Completed runs',count(usage.completedRuns),'Successful course-help requests today')+metric('Failed runs',count(usage.failedRuns),'Requests needing recovery today')+metric('Active runs',count(usage.inFlightRuns),'Server reservations still in progress')+metric('Paid orders',count(sales.paidOrders),'All-time orders across live and test modes')+metric('Gross payments',minor(sales.grossAmountMinor),'Live and test totals before fees and refunds')+metric('Refunds',minor(sales.refundedAmountMinor),'Live and test refunds and disputes')+'</div><div class="owner-split"><section class="owner-panel"><h2>Spending controls</h2><dl class="owner-definition-list"><dt>Site daily limit</dt><dd>'+esc(dollars(limits.dailyMicroUsdCap))+'</dd><dt>Account daily limit</dt><dd>'+esc(dollars(limits.accountDailyMicroUsdCap))+'</dd><dt>Uncached input tokens today</dt><dd>'+esc(count(usage.inputTokens))+'</dd><dt>Output tokens today</dt><dd>'+esc(count(usage.outputTokens))+'</dd><dt>Web searches today</dt><dd>'+esc(count(usage.searches))+'</dd><dt>Unreconciled requests</dt><dd>'+esc(count(usage.unreconciledRuns))+'</dd></dl></section><section class="owner-panel"><h2>What these numbers show</h2><p>Successful requests do not establish grades, course completion or student learning. Gross payments are not profit. Provider costs, processing fees, refunds and support must be included when evaluating margins.</p><p>These summaries exclude private syllabus text, assignment prompts and generated coursework.</p><p><a href="/privacy/#course-workspace">Course workspace privacy</a></p></section></div>';
    $('owner-view').innerHTML+=cachePanel;
  }
  async function resource(name,stamp,query={}) {
    const config=resources[name],params=new URLSearchParams({limit:'25',...query}),data=await api(config.path+'?'+params);
    if(stamp!==generation)return;activeResource=name;resourceItems=list(data.items);resourceOptions=data.options||{};resourceCursor=data.nextCursor||null;
    const rows=resourceItems.map(item=>{
      const main=item.title||item.subject||item.name||item.counterparty||human(item.sourceKind)||'Record';
      const secondary=name==='finance'?formatMoney(item.amountMinor,item.currency)+' · '+human(item.kind):name==='partners'?item.website||item.contactEmail||'':name==='support'?human(item.category):name==='leads'?item.sourceLabel||item.sourceId||'':item.description||'';
      return'<tr><td><strong>'+esc(main)+'</strong><small>'+esc(secondary)+'</small></td><td>'+tag(item.status||item.stage)+'</td><td>'+esc(name==='tasks'?item.dueOn||'No due date':name==='support'?human(item.priority):date(item.updatedAt||item.createdAt))+'</td><td><button type="button" class="owner-button owner-secondary" data-edit-resource="'+esc(item.id)+'">'+(name==='support'?'Open request':'View & edit')+'</button></td></tr>';
    });
    const financeTotals=name==='finance'?Object.entries(data.summary?.currencies||{}).map(([currency,totals])=>'<section class="owner-panel"><h2>Manual ledger · '+esc(currency)+'</h2><div class="owner-cards">'+[['Confirmed revenue',totals.confirmedRevenueMinor],['Confirmed expenses',totals.confirmedExpenseMinor],['Pending invoices',totals.pendingInvoiceMinor],['Manually paid invoices',totals.confirmedInvoiceMinor]].map(([label,value])=>'<article class="owner-metric"><span class="owner-metric-label">'+label+'</span><strong>'+esc(Number.isInteger(value)?formatMoney(value,currency):'Not recorded')+'</strong><small>Source: manually recorded ledger entries. Invoices are separate from cash revenue.</small></article>').join('')+'</div></section>').join(''):'';
    $('owner-view').innerHTML=financeTotals+'<section class="owner-panel"><div class="owner-panel-head"><div><h2>'+esc(config.title)+'</h2><p>'+esc(config.description)+'</p></div>'+button('new-record','Add '+config.singular,false)+'</div><form id="owner-filter-form" class="owner-filterbar"><label class="owner-field"><span>Find a '+esc(config.singular)+'</span><input type="search" name="q" value="'+esc(query.q||'')+'" maxlength="100" placeholder="Search records"></label>'+field('status','Status',query.status||'',[['','All statuses'],...config.statuses])+'<button type="submit" class="owner-button owner-secondary">Apply</button></form>'+table([name==='finance'?'Financial entry':human(config.singular),'Status',name==='tasks'?'Due':name==='support'?'Priority':'Updated','Action'],rows,'No '+config.title.toLowerCase()+' match this view.')+(resourceCursor?'<div class="owner-actions">'+button('resource-more','Next page',true)+'</div>':'')+'</section>';
  }
  function formatMoney(amount,currency='USD') {if(!Number.isInteger(amount))return'Amount unavailable';try{return new Intl.NumberFormat(undefined,{style:'currency',currency}).format(amount/100);}catch{return String(amount)+' minor units '+currency;}}
  function moneyToMinor(value) {const match=/^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).trim());if(!match)throw Error('Enter an amount with no more than two decimal places.');const n=Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'));if(!Number.isSafeInteger(n))throw Error('That amount is too large.');return n;}
  async function editResource(id) {
    const name=activeResource||'tasks',config=resources[name];let item=null,messages=[];
    if(id){const data=await api(config.path+'/'+encodeURIComponent(id));item=data.item;messages=list(data.messages||item?.messages);}
    selectedItem=item;const defaults={status:name==='tasks'?'todo':name==='finance'?'pending':'open',priority:'normal',stage:'prospect',kind:name==='finance'?'revenue':'other',currency:'USD',occurredOn:new Date().toISOString().slice(0,10)},values={...defaults,...item};
    let fields=config.fields;
    if(name==='support'&&item)fields=[['status','Status',config.statuses],['priority','Priority',['low','normal','high']]];
    if(name==='leads'&&!item&&!list(resourceOptions.sources).length){dialog('<p>There are no new consented student requests to add to follow-up right now. Current requests already in follow-up remain available in the list.</p>'+button('close-dialog','Close',true),'No new requests to add');return;}
    if(name==='leads')fields=item?[['status','Follow-up status',config.statuses],['notes','Private follow-up notes','textarea']]:[['sourceKind','Request type',[['school-inquiry','School information request'],['plan-review','Plan review request'],['college-interest','College interest']]],['sourceId','Saved source request ID','text',true]];
    let sourcePicker='';
    if(name==='leads'&&!item&&list(resourceOptions.sources).length){fields=[];sourcePicker='<label class="owner-field owner-wide"><span>Choose a consented student request</span><select id="owner-lead-source" required><option value="">Choose a request</option>'+resourceOptions.sources.map((s,i)=>'<option value="'+i+'">'+esc(s.label||s.sourceId)+'</option>').join('')+'</select></label><input name="sourceKind" type="hidden"><input name="sourceId" type="hidden">';}
    const controls=fields.map(([key,label,type,required])=>field(key,label,key==='amount'&&item?(item.amountMinor/100).toFixed(2):values[key]??'',type,required)).join('');
    const leadContext=name==='leads'&&item?'<section class="owner-readonly"><h3>Original student request</h3>'+(item.request?'<dl class="owner-definition-list">'+[['Name',item.request.name],['Email',item.request.email],['Phone',item.request.phone],['School',item.request.school],['Interest',item.request.planTitle],['Permission',item.request.consentText]].filter(([,v])=>v).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'<p>The original request is no longer available. Contact details are hidden.</p>')+'</section>':'';
    const conversation=name==='support'&&item?'<section><h3>'+esc(item.subject)+'</h3><p class="owner-inline-detail">'+esc(item.body||'')+'</p>'+messages.map(m=>'<article class="owner-activity"><p>'+tag(m.visibility||'student')+' <strong>'+esc(m.authorLabel||m.authorRole||'Message')+'</strong></p><p class="owner-inline-detail">'+esc(m.body)+'</p><small>'+esc(date(m.createdAt))+'</small></article>').join('')+'</section>':'';
    dialog(leadContext+conversation+'<form id="owner-record-form" data-resource="'+name+'"'+(item?' data-record-id="'+esc(item.id)+'"':'')+'><div class="owner-form-grid">'+sourcePicker+controls+'</div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button type="submit" class="owner-button">Save '+esc(config.singular)+'</button>'+button('close-dialog','Cancel',true)+'</div></form>'+(name==='support'&&item?'<hr class="owner-divider"><h3>Reply or add an internal note</h3><p class="owner-subtle">Student replies appear in their help page. These controls do not send email.</p><form id="owner-support-message-form"><div class="owner-form-grid">'+field('visibility','Message visibility','student',[['student','Visible to the student'],['internal','Owner note only']])+field('body','Message','','textarea',true)+'</div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button class="owner-button" type="submit">Save message</button></div></form>':''),item?'Manage '+config.singular:'Add '+config.singular);
  }
  async function students(stamp,query={}) {
    const data=await api('/api/owner/students?'+new URLSearchParams({page:'1',perPage:'25',...query}));if(stamp!==generation)return;
    const available=data.availability==='available';
    $('owner-view').innerHTML='<section class="owner-panel"><div class="owner-panel-head"><div><h2>Student accounts</h2><p>Actual authentication accounts, without private course records or plan contents.</p></div>'+button('sync-students','Sync account directory',true)+'</div>'+(available?'': '<div class="owner-notice owner-warning">'+esc(data.message||'Connect the account directory before names and account totals can be shown.')+' <button class="owner-button owner-secondary" type="button" data-go="settings/connections">Open connections</button></div>')+'<form id="owner-student-search" class="owner-filterbar">'+field('query','Find an account',query.query||'','search')+'<button type="submit" class="owner-button owner-secondary">Search</button></form>'+table(['Account','Email','Last sign-in','Action'],list(data.items).map(item=>'<tr><td><strong>'+esc(item.email||'Email unavailable')+'</strong><small>Joined '+esc(date(item.createdAt))+'</small></td><td>'+tag(item.emailConfirmed?'confirmed':'not confirmed',item.emailConfirmed?'green':'amber')+'</td><td>'+esc(date(item.lastSignInAt))+'</td><td><button class="owner-button owner-secondary" type="button" data-student-id="'+esc(item.id)+'">View account</button></td></tr>'),'No account rows were returned for this view.')+'<p class="owner-subtle">'+(typeof data.total==='number'?esc(data.total)+' accounts in the synced directory. ':'Total accounts are not available. ')+esc(data.directory?.syncedAt?'Directory synced '+date(data.directory.syncedAt):'Directory has not been synced.')+'</p>'+(data.hasMore?'<div class="owner-actions"><button class="owner-button owner-secondary" type="button" data-student-page="'+(Number(data.page||1)+1)+'">Next page</button></div>':'')+'</section>';
  }
  async function moderation(stamp) {
    const results=await Promise.allSettled([api('/api/community/moderation/reports?status=open&limit=20'),api('/api/community/moderation/evidence?limit=20'),api('/api/community/moderation/credit-posts?limit=20')]);if(stamp!==generation)return;
    const reports=results[0].status==='fulfilled'?list(results[0].value.items):null,evidence=results[1].status==='fulfilled'?list(results[1].value.items):null,creditPosts=results[2].status==='fulfilled'?list(results[2].value.items):null;
    $('owner-view').innerHTML='<div class="owner-split"><section class="owner-panel"><h2>Reported community content</h2><p class="owner-subtle">Review the reported text and reason before deciding whether to remove content.</p><div class="owner-queue">'+(reports?reports.slice(0,5).map(item=>'<article class="owner-queue-item"><div><h3>'+esc(item.reason)+'</h3><p>'+esc(item.target?.body||'Reported content is no longer available.')+'</p></div></article>').join('')||'<div class="owner-empty">No open reports were returned.</div>':'<div class="owner-notice owner-warning">The report queue could not be loaded. Retry before making moderation decisions.</div>')+'</div>'+button('moderate-reports','Open content review queue')+'</section><section class="owner-panel"><h2>Transfer outcome evidence</h2><p class="owner-subtle">A community badge requires reviewed evidence, not popularity. Reviewing a report does not approve a student’s individual transfer.</p>'+(evidence?'<p>'+esc(evidence.length)+' reports returned on this page.</p>':'<div class="owner-notice owner-warning">The evidence queue could not be loaded.</div>')+button('moderate-outcomes','Review school outcomes',true)+'</section><section class="owner-panel"><h2>Credit posting reports</h2><p class="owner-subtle">Student posting reports stay separate from official transfer listings. A flagged report is hidden from public counts until review.</p>'+(creditPosts?'<p>'+esc(creditPosts.length)+' flagged reports returned on this page.</p>':'<div class="owner-notice owner-warning">The posting-report queue could not be loaded.</div>')+button('moderate-credit-posts','Review posting reports',true)+'</section></div>';
  }
  async function operations(stamp,audit=false) {
    const data=await api(audit?'/api/owner/activity':'/api/owner/operations');if(stamp!==generation)return;
    $('owner-view').innerHTML=audit?'<section class="owner-panel"><h2>Owner activity</h2><p class="owner-subtle">Recorded management actions. This is not a student browsing history.</p>'+table(['Action','Target','Recorded'],list(data.items).map(item=>'<tr><td><strong>'+esc(human(item.action))+'</strong><small>'+esc(typeof item.details==='string'?item.details:'')+'</small></td><td>'+esc(human(item.targetType))+'<small>'+esc(item.targetId||'')+'</small></td><td>'+esc(date(item.createdAt))+'</td></tr>'),'No owner activity was returned.')+'</section>':'<section class="owner-panel"><h2>Operational checks</h2><p class="owner-subtle">Statuses come from the connected services and configuration checks.</p>'+table(['Service','Status','Details'],list(data.checks).map(check=>'<tr><td><strong>'+esc(check.label)+'</strong></td><td>'+tag(check.status)+'</td><td>'+esc(check.description||'')+(check.value!==undefined?'<small>'+esc(check.value)+'</small>':'')+'</td></tr>'),'No checks were returned.')+'<p class="owner-subtle">Checked '+esc(date(data.generatedAt))+'</p></section>';
  }
  async function security(stamp) {
    const data=await api('/api/owner/settings');if(stamp!==generation)return;
    $('owner-view').innerHTML='<div class="owner-split"><section class="owner-panel"><h2>Owner access</h2><dl class="owner-definition-list"><div><dt>Authorized owner</dt><dd>'+esc(data.owner?.email||owner.email)+'</dd></div><div><dt>Owner boundary</dt><dd>'+esc(data.security?.singleOwner===true&&data.security?.pinned===true?'One pinned, server-verified owner':'Access configuration needs review')+'</dd></div><div><dt>Authorization</dt><dd>Checked again by the server for every management request.</dd></div><div><dt>Private student plans</dt><dd>Not included in the account directory.</dd></div></dl></section><aside class="owner-panel"><h2>Security habits</h2><p class="owner-subtle">Use a protected owner account, keep provider keys in server-managed connections, and avoid placing private student records in content or campaign drafts.</p><div class="owner-help-links"><a href="/account.html">Open my account ↗</a><a href="/privacy/" target="_blank" rel="noopener">Review the public privacy information ↗</a></div></aside></div>';
  }
  async function connectionView(stamp) {
    const data=await api('/api/owner/connections');if(stamp!==generation)return;connections=list(data.items);
    $('owner-view').innerHTML='<section class="owner-panel"><h2>Connected services</h2><p class="owner-subtle">Saved keys are handled on the server. This console never displays a saved secret.</p>'+table(['Connection','Status','Source','Action'],connections.map(c=>'<tr><td><strong>'+esc(c.label)+'</strong><small>'+esc(c.description||'')+'</small></td><td>'+tag(c.configured?'configured':'not configured',c.configured?'blue':'amber')+'</td><td>'+esc(human(c.source||'none'))+'</td><td>'+(c.id==='supabase-admin'?'<button type="button" class="owner-button owner-secondary" data-connection-id="supabase-admin">Manage connection</button>':c.id?.includes('claude')||c.id?.includes('anthropic')?'<button type="button" class="owner-button owner-secondary" data-go="operations/ai">Manage AI</button>':esc(c.configured?'Configured in hosting':'Server configuration needed'))+'</td></tr>'),'No connection status was returned.')+'</section>';
  }
  function connectionDialog() {
    const c=connections.find(item=>item.id==='supabase-admin');if(!c)throw Error('Refresh connections before changing this key.');
    selectedItem=c;dialog('<p class="owner-subtle">Connect the server-side account directory to inspect real account records. This does not change student sign-in or expose private plans.</p>'+(!c.storageReady?'<div class="owner-notice owner-warning">Encrypted key storage is not ready. The hosting configuration must be completed before a key can be saved here.</div>':'')+(c.canConnect&&c.storageReady?'<form id="owner-directory-key-form" autocomplete="off"><div class="owner-form-grid">'+field('apiKey','Supabase server-side admin key','','password',true,'The key is encrypted on the server and is never shown again.')+'</div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button type="submit" class="owner-button">Save and test connection</button></div></form>':'')+(c.configured?'<div class="owner-actions">'+button('test-directory-key','Test saved connection',true)+button('disconnect-directory-key','Disconnect saved connection',true)+'</div>':'')+'<p class="owner-subtle">Last verified '+esc(date(c.verifiedAt))+'</p>','Account directory connection');
  }
  function contentLabel(type) {return{articles:'Article',faqs:'FAQ',campaigns:'Campaign draft',offers:'Student offer',starters:'Starter guide'}[type];}
  async function content(type,stamp) {
    const data=await api('/api/owner/content/'+type+'?limit=30');if(stamp!==generation)return;contentType=type;contentItems=list(data.items||data.starters);resourceCursor=data.cursor||null;
    $('owner-view').innerHTML='<section class="owner-panel"><div class="owner-panel-head"><div><h2>'+esc({articles:'Useful student articles',faqs:'Frequently asked questions',campaigns:'Campaign drafts',offers:'Reviewed student offers',starters:'Community starter guides'}[type])+'</h2><p>'+esc(type==='campaigns'?'Prepare and review messages here. No campaign is sent by this workspace.':type==='offers'?'An offer must be sourced, current, and reviewed before it is published.':type==='starters'?'Update curated starter details and the trusted DegreeSteps guide label.':'Save a draft, preview it, review the exact version, then publish.')+'</p></div>'+(type!=='starters'?button('new-content','Add '+contentLabel(type).toLowerCase()):'')+'</div>'+table(['Content','Status','Updated','Action'],contentItems.map(item=>{const c=item.content||item;return'<tr><td><strong>'+esc(c.title||c.question||c.name||c.offer?.title||'Starter guide')+'</strong><small>'+esc(c.description||c.summary||c.offer?.provider||'')+'</small></td><td>'+tag(item.status||'curated')+(item.hasUnpublishedChanges?'<small>Unpublished changes</small>':'')+'</td><td>'+esc(date(item.updatedAt||c.checkedOn))+'</td><td><button type="button" class="owner-button owner-secondary" data-content-id="'+esc(item.id)+'">Edit & review</button></td></tr>';}),'No '+contentLabel(type).toLowerCase()+' records were returned.')+'</section>';
  }
  const sourceText = sources => list(sources).map(s=>[s.url,s.title,s.checkedOn||''].join(' | ')).join('\n');
  function parseSources(value) {return String(value||'').split('\n').map(line=>line.trim()).filter(Boolean).map(line=>{const [url,title,checkedOn]=line.split('|').map(s=>s.trim());if(!safeURL(url))throw Error('Each source needs a complete http or https URL.');return{url,title:title||url,...(checkedOn?{checkedOn}:{})};});}
  const blockText = blocks => list(blocks).map(b=>b.type==='heading'?'## '+b.text:b.type==='list'?list(b.items).map(i=>'- '+i).join('\n'):b.text||'').join('\n\n');
  function parseBlocks(value) {return String(value||'').split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean).map(text=>/^##\s/.test(text)?{type:'heading',level:2,text:text.replace(/^##\s+/,'')}:text.split('\n').every(line=>/^-\s/.test(line))?{type:'list',items:text.split('\n').map(line=>line.replace(/^-\s+/,''))}:{type:'paragraph',text});}
  async function contentDialog(id) {
    let item=null;starterReplies=[];contentVersions=[];if(id){const data=await api('/api/owner/content/'+contentType+'/'+encodeURIComponent(id));item=data.item||data.starter;starterReplies=list(data.replies);contentVersions=list(data.versions);}
    selectedItem=item;const c=item?.content||item||{};let fields='';
    if(contentType==='articles')fields=field('title','Article title',c.title,'text',true)+field('slug','URL slug',c.slug,'text',true)+field('description','Search description',c.description,'textarea',true)+field('body','Article text',blockText(c.blocks),'textarea',true,'Separate paragraphs with a blank line. Use ## for a section heading and - for a list item.')+field('sources','Sources',sourceText(c.sources),'textarea',false,'One per line: https://source.example | Source title | YYYY-MM-DD');
    if(contentType==='faqs')fields=field('question','Question',c.question,'text',true)+field('slug','URL slug',c.slug,'text',true)+field('category','Topic',c.category||'Planning','text',true)+field('answer','Answer',c.answer,'textarea',true)+field('sources','Sources',sourceText(c.sources),'textarea',false,'One per line: URL | Source title | YYYY-MM-DD');
    if(contentType==='campaigns')fields=field('name','Internal campaign name',c.name,'text',true)+field('subject','Email subject',c.subject,'text',true)+field('preheader','Preview line',c.preheader,'text')+field('body','Message draft',c.body,'textarea',true)+field('ctaLabel','Action label',c.ctaLabel,'text',true)+field('ctaUrl','Action URL',c.ctaUrl,'url',true)+'<div class="owner-readonly owner-wide">Audience: opted-in students. Channel: email draft. This workspace does not send messages.</div>';
    if(contentType==='offers'){const offer=c.offer||{};fields=field('provider','Credit provider',offer.provider||'Study.com',[['Study.com','Study.com']])+field('offerId','Offer ID',offer.id,'text',true)+field('title','Offer title',offer.title,'text',true)+field('summary','Plain-language summary',offer.summary,'textarea',true)+field('offerUrl','Provider offer URL',offer.offerUrl,'url',true)+field('sourceUrl','Official source URL',offer.sourceUrl,'url',true)+field('checkedOn','Date checked',offer.checkedOn||new Date().toISOString().slice(0,10),'date',true)+field('reviewUntil','Review again by',offer.reviewUntil,'date',true)+field('code','Offer code (if published)',offer.code||'','text')+field('notes','Eligibility and pricing notes',offer.notes||'','textarea');}
    if(contentType==='starters')fields=field('title','Guide title',c.title,'text',true)+field('body','Example guide',c.body||'','textarea',true,'Start with “Example situation:” or “Example student situation:” so students can distinguish this guide from an actual student’s record.')+field('url','Related source URL',c.url||'','url')+'<div class="owner-readonly owner-wide">'+tag('Trusted DegreeSteps guide','blue')+'<p>The reserved guide identity is preserved. This label does not verify individual transfer awards.</p></div>';
    const lifecycle=item&&contentType!=='starters'?'<hr class="owner-divider"><div class="owner-actions">'+button('preview-content','Preview this saved version',true)+button('review-content','Mark saved version reviewed',true)+(contentType!=='campaigns'?button('publish-content','Publish reviewed version'):'')+button('archive-content','Archive',true)+'</div><p class="owner-subtle">Save edits first. Publishing requires review of that exact saved version. '+(item.status==='published'?'The last published version stays live while you edit.':'')+'</p>'+(contentVersions.length?'<details><summary>Saved version history</summary><ul>'+contentVersions.map(version=>'<li>Revision '+esc(version.revision)+' · '+esc(human(version.action))+' · '+esc(date(version.createdAt))+'</li>').join('')+'</ul></details>':''):contentType==='starters'&&item?'<hr class="owner-divider"><div class="owner-actions">'+button('archive-content','Archive guide',true)+'</div>':'';
    dialog('<form id="owner-content-form"><div class="owner-form-grid">'+fields+'</div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button type="submit" class="owner-button">Save '+(contentType==='starters'?'guide':'draft')+'</button>'+button('close-dialog','Cancel',true)+'</div></form>'+lifecycle+(contentType==='starters'?starterReplies.map(reply=>'<hr class="owner-divider"><h3>Guide reply</h3><form class="owner-starter-reply-form" data-comment-id="'+esc(reply.id)+'" data-revision="'+esc(reply.revision)+'"><div class="owner-form-grid">'+field('body','Reply text',reply.body,'textarea',true)+'</div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button class="owner-button owner-secondary" type="submit">Save guide reply</button></div></form>').join(''):'') ,(id?'Edit ':'Add ')+contentLabel(contentType).toLowerCase());
  }
  async function searchConsole(stamp) {
    const data=await api('/api/owner/search-console');if(stamp!==generation)return;seo=data;const v=data.verification||{},s=data.summary;
    const metric=(label,value)=>'<article class="owner-metric"><span class="owner-metric-label">'+label+'</span><strong>'+esc(value??'Not imported')+'</strong><small>Source: imported Google Search Console Date report</small></article>';
    $('owner-view').innerHTML='<div class="owner-notice">Search data is imported from your Google Search Console exports. The Google API is not connected. DNS checks show whether a TXT record is published; they do not prove Google ownership verification.</div><div class="owner-cards">'+metric('Clicks',s?.clicks)+metric('Impressions',s?.impressions)+metric('Click-through rate',typeof s?.ctr==='number'?(s.ctr*100).toFixed(2)+'%':null)+metric('Approx. average position',typeof s?.position==='number'?s.position.toFixed(1):null)+'</div>'+(s?'<p class="owner-subtle">Source: '+esc(s.fileName||'Google Date export')+' · '+esc(s.period?.startDate)+' to '+esc(s.period?.endDate)+' · '+esc(s.searchType||'web')+' · '+esc(s.completePeriod?'Complete imported date range':'Imported rows only; this is not a complete traffic total')+(s.filters?' · Filters: '+esc(s.filters):'')+'</p>':'')+'<div class="owner-split"><section class="owner-panel"><h2>Google ownership and sitemap</h2><p class="owner-subtle">Property: '+esc(data.property?.domain||'degreesteps.com')+'. '+esc(v.googleOwnershipReported?'Ownership is marked complete in your account checklist. DNS publication and sitemap submission are recorded separately.':'Use the verification token supplied by Google and complete ownership verification in Google Search Console.')+'</p><form id="owner-seo-settings-form"><div class="owner-form-grid">'+field('verificationToken','Google site verification token',v.verificationToken||'','text')+'</div><label class="owner-checkbox"><input type="checkbox" name="googleOwnershipReported"'+(v.googleOwnershipReported?' checked':'')+'><span>I completed ownership verification in Google Search Console (self-reported).</span></label><label class="owner-checkbox"><input type="checkbox" name="sitemapSubmittedReported"'+(v.sitemapSubmittedReported?' checked':'')+'><span>I submitted the sitemap in Google Search Console (self-reported).</span></label><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button class="owner-button" type="submit">Save checklist</button>'+button('check-dns','Check published DNS',true)+'</div></form><p class="owner-subtle">DNS status: '+esc(human(v.dnsStatus||'unchecked'))+' · Checked '+esc(date(v.dnsCheckedAt))+'</p><div class="owner-help-links"><a href="https://search.google.com/search-console" target="_blank" rel="noopener">Open Google Search Console ↗</a>'+(safeURL(data.property?.sitemapUrl)?'<a href="'+esc(safeURL(data.property.sitemapUrl))+'" target="_blank" rel="noopener">Open site sitemap ↗</a>':'')+'</div></section><section class="owner-panel"><h2>Import a search report</h2><p class="owner-subtle">Export a CSV from Google Search Console. A Date report supplies headline totals; query, page, country, and device exports stay separate.</p><form id="owner-seo-import-form"><div class="owner-form-grid">'+field('startDate','Period starts','','date',true)+field('endDate','Period ends','','date',true)+field('exportedOn','Export date',new Date().toISOString().slice(0,10),'date',true)+field('searchType','Search type','web',['web','image','video','news','discover','google-news'])+field('filters','Report filters (optional)','','text')+'<label class="owner-field owner-wide"><span>Google export CSV *</span><input type="file" name="csvFile" accept=".csv,text/csv" required><small>Up to 2 MiB and 5,000 rows. Upload one CSV, not a ZIP.</small></label></div><p class="owner-form-error" role="alert"></p><div class="owner-actions"><button class="owner-button" type="submit">Import report</button></div></form></section></div><section class="owner-panel"><h2>Imported reports</h2>'+table(['Report','Scope','Period','Imported','Action'],list(data.imports).map(i=>'<tr><td><strong>'+esc(i.fileName)+'</strong><small>'+esc(i.rowCount)+' rows</small></td><td>'+esc(human(i.dimension))+'<small>'+esc(i.searchType)+'</small></td><td>'+esc(i.period?.startDate)+' to '+esc(i.period?.endDate)+'</td><td>'+esc(date(i.importedAt))+'</td><td><button class="owner-button owner-secondary" type="button" data-search-report="'+esc(i.id)+'">View rows</button></td></tr>'),'No Google reports have been imported.')+'</section>';
  }
  function formMessage(form,message) {let node=form?.querySelector('.owner-form-error');if(node)node.textContent=message;else notice(message,true);}
  async function perform(action) {if(busy)return;busy=true;try{await action();}catch(error){if($('owner-dialog').open)formMessage($('owner-dialog-body'),error.message);else notice(error.message,true);}finally{busy=false;}}
  document.addEventListener('input',event=>{if(event.target.closest('#owner-dialog form')||event.target.closest('#owner-seo-settings-form'))dirty=true;});
  document.addEventListener('change',async event=>{
    if(event.target.id!=='owner-email-days'||section!=='marketing'||tab!=='email')return;
    const days=Number(event.target.value);
    if(!emailWindows.includes(days))return;
    emailDays=days;
    const stamp=generation+1;
    await loadView();
    if(stamp===generation)$('owner-email-days')?.focus({preventScroll:true});
  });
  document.addEventListener('change',event=>{if(event.target.id==='owner-lead-source'){const source=resourceOptions.sources?.[Number(event.target.value)],form=$('owner-record-form');if(source&&form){form.elements.sourceKind.value=source.sourceKind;form.elements.sourceId.value=source.sourceId;dirty=true;}}});
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.id==='owner-menu')return menu(!document.body.classList.contains('owner-menu-open'));
    if(b.id==='owner-mobile-backdrop')return menu(false);
    if(b.id==='owner-discard-stay'){$('owner-discard').close();pendingLeave=null;return;}
    if(b.id==='owner-discard-leave'){$('owner-discard').close();dirty=false;const action=pendingLeave;pendingLeave=null;action?.();return;}
    if(b.id==='owner-dialog-close'){event.preventDefault();return guard(closeDialog);}
    if(b.dataset.section)return guard(()=>{if($('owner-dialog').open)closeDialog();selectRoute(b.dataset.section);});
    if(b.dataset.tab)return guard(()=>selectRoute(section,b.dataset.tab));
    if(b.dataset.go){const[s,t]=b.dataset.go.split('/');return guard(()=>selectRoute(s,t));}
    if(b.dataset.editResource)return perform(()=>editResource(b.dataset.editResource));
    if(b.dataset.contentId)return perform(()=>contentDialog(b.dataset.contentId));
    if(b.dataset.studentId)return perform(async()=>{const data=await api('/api/owner/students/'+encodeURIComponent(b.dataset.studentId)),item=data.item||data.student||{};dialog('<dl class="owner-definition-list">'+[['Email',item.email],['Joined',date(item.createdAt)],['Last sign-in',date(item.lastSignInAt)],['Email confirmed',item.emailConfirmed?'Yes':'No'],['Account source',item.source||'Supabase Auth']].map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v||'Not available')+'</dd></div>').join('')+'</dl><p class="owner-subtle">Private plans, course records, and transcript contents are not included in this directory view.</p>','Student account');});
    if(b.dataset.studentPage)return perform(()=>students(generation,{page:b.dataset.studentPage,query:$('owner-student-search')?.elements.query.value||''}));
    if(b.dataset.searchReport)return perform(async()=>{const data=await api('/api/owner/search-console/imports/'+encodeURIComponent(b.dataset.searchReport));dialog('<p class="owner-subtle">'+esc(human(data.import?.dimension))+' report · '+esc(data.import?.period?.startDate)+' to '+esc(data.import?.period?.endDate)+'. Rows are kept in their original report dimension.</p>'+table(['Row','Clicks','Impressions','Reported CTR','Position'],list(data.rows).slice(0,200).map(row=>'<tr><td>'+esc(row.value)+'</td><td>'+esc(row.clicks??'Unknown')+'</td><td>'+esc(row.impressions??'Unknown')+'</td><td>'+esc(typeof row.reportedCtr==='number'?(row.reportedCtr*100).toFixed(2)+'%':'Unknown')+'</td><td>'+esc(row.position??'Unknown')+'</td></tr>'),'No rows were returned.')+(list(data.rows).length>200?'<p class="owner-subtle">Showing the first 200 rows of this imported report.</p>':''),'Imported search report');});
    if(b.dataset.connectionId)return connectionDialog();
    const action=b.dataset.action|| (b.id==='owner-refresh'?'refresh':'');if(!action)return;
    if(action==='close-dialog')return guard(closeDialog);
    if(action==='new-task'){activeResource='tasks';return editResource();}
    if(action==='new-record')return editResource();
    if(action==='new-content')return contentDialog();
    if(action==='back-content-editor')return perform(()=>contentDialog(selectedItem?.id));
    if(action==='moderate-reports')return window.DegreeCommunity.openModeration();
    if(action==='moderate-outcomes')return window.DegreeEvidence.moderate();
    if(action==='moderate-credit-posts')return window.DegreeCreditPost.moderate();
    perform(async()=>{
      if(action==='refresh')return guard(loadView);
      if(action==='resource-more')return resource(activeResource,generation,{cursor:resourceCursor});
      if(action==='sync-students'){const data=await api('/api/owner/students/sync',{method:'POST',body:{}});await students(generation);notice(data.complete?'Account directory synced.':'The next page of accounts is ready to sync. Choose Sync again to continue.');}
      if(action==='check-dns'){await api('/api/owner/search-console/check-dns',{method:'POST',body:{}});await searchConsole(generation);notice('DNS check completed. Google ownership still needs to be verified in Search Console.');}
      if(action==='disconnect-directory-key'){dialog('<p>Disconnect the saved account-directory key? Student sign-in and saved degree plans are unchanged.</p><div class="owner-actions">'+button('confirm-disconnect-directory-key','Disconnect directory key')+button('close-dialog','Keep connection',true)+'</div>','Disconnect account directory');return;}
      if(['test-directory-key','confirm-disconnect-directory-key'].includes(action)){await api('/api/owner/connections/supabase-admin'+(action==='test-directory-key'?'/test':''),{method:action==='test-directory-key'?'POST':'DELETE',body:{revision:selectedItem.revision}});closeDialog();await connectionView(generation);notice('Account directory connection updated.');}
      if(['preview-content','review-content','publish-content','archive-content'].includes(action)){
        if(dirty)throw Error('Save the edits in this form before reviewing or publishing the saved version.');if(!selectedItem)throw Error('Save a draft first.');
        const operation=action.split('-')[0],payload={expectedRevision:selectedItem.revision,...(operation==='review'?{note:'Reviewed in the owner console.'}:{})},data=await api('/api/owner/content/'+contentType+'/'+encodeURIComponent(selectedItem.id)+'/'+operation,{method:'POST',body:payload});
        if(operation==='preview'){const html=data.html;dialog('<p class="owner-subtle">Preview of saved revision '+esc(data.revision)+'. Nothing has been published by opening this preview.</p><iframe id="owner-content-preview" class="owner-preview" sandbox="" title="Saved content preview"></iframe><div class="owner-actions">'+button('back-content-editor','Back to saved editor',true)+'</div>','Preview '+contentLabel(contentType).toLowerCase());$('owner-content-preview').srcdoc=typeof html==='string'?html:'<p>No preview was returned.</p>';}
        else{closeDialog();await content(contentType,generation);notice(operation==='publish'?'The reviewed version is published.':operation==='review'?'The saved version is marked reviewed.':'The content was archived.');}
      }
    });
  });
  document.addEventListener('submit',event=>{
    const form=event.target;if(!(form.id.startsWith('owner-')||form.classList.contains('owner-starter-reply-form'))||form.method==='dialog')return;event.preventDefault();if(busy)return;
    const values=new FormData(form),buttonNode=event.submitter;busy=true;if(buttonNode)buttonNode.disabled=true;
    (async()=>{try{
      if(form.id==='owner-filter-form')return await resource(activeResource,generation,Object.fromEntries([...values].filter(([,v])=>v)));
      if(form.id==='owner-student-search')return await students(generation,{query:values.get('query')||''});
      if(form.id==='owner-record-form'){
        const name=form.dataset.resource,config=resources[name],body=Object.fromEntries(values);if(selectedItem)body.revision=selectedItem.revision;
        if(name==='finance'){body.amountMinor=moneyToMinor(body.amount);delete body.amount;}
        await api(config.path+(selectedItem?'/'+encodeURIComponent(selectedItem.id):''),{method:selectedItem?'PATCH':'POST',body});dirty=false;closeDialog();await loadView();notice(human(config.singular)+' saved.');
      }
      if(form.id==='owner-support-message-form'){await api('/api/owner/support/'+encodeURIComponent(selectedItem.id)+'/messages',{method:'POST',body:{revision:selectedItem.revision,body:values.get('body'),visibility:values.get('visibility')}});dirty=false;await editResource(selectedItem.id);notice('Message saved. No email was sent.');}
      if(form.id==='owner-directory-key-form'){
        let key=form.elements.apiKey.value;form.elements.apiKey.value='';let pending;try{pending=api('/api/owner/connections/supabase-admin',{method:'PUT',body:{revision:selectedItem.revision,apiKey:key}});}finally{key='';}await pending;dirty=false;closeDialog();await connectionView(generation);notice('The encrypted account-directory connection was saved and tested.');
      }
      if(form.id==='owner-content-form'){
        let c;
        if(contentType==='articles')c={title:values.get('title'),slug:values.get('slug'),description:values.get('description'),blocks:parseBlocks(values.get('body')),sources:parseSources(values.get('sources'))};
        if(contentType==='faqs')c={question:values.get('question'),slug:values.get('slug'),category:values.get('category'),answer:values.get('answer'),sources:parseSources(values.get('sources'))};
        if(contentType==='campaigns')c={name:values.get('name'),subject:values.get('subject'),preheader:values.get('preheader'),body:values.get('body'),ctaLabel:values.get('ctaLabel'),ctaUrl:values.get('ctaUrl'),audience:'opted-in-students',channel:'email'};
        if(contentType==='offers'){const old=selectedItem?.content?.offer||{};c={offer:{...old,id:values.get('offerId'),provider:values.get('provider'),status:old.status||'advertised',authority:old.authority||'provider-public',title:values.get('title'),summary:values.get('summary'),offerUrl:values.get('offerUrl'),sourceUrl:values.get('sourceUrl'),checkedOn:values.get('checkedOn'),reviewUntil:values.get('reviewUntil'),code:values.get('code')||null,startsAt:old.startsAt||null,expiresAt:old.expiresAt||null,productIds:old.productIds||['college-saver'],terms:old.terms||{complete:false,discountPercent:null,discountPeriods:null,billingPeriod:'month',customerTypes:null,countries:null,schools:null,stackable:null,renewalPrice:null,currency:'USD',feesVerified:false},notes:values.get('notes')}};}
        if(contentType==='starters')c={title:values.get('title'),body:values.get('body'),url:values.get('url')||null};
        const path='/api/owner/content/'+contentType+(selectedItem?'/'+encodeURIComponent(selectedItem.id):''),result=await api(path,{method:selectedItem?'PATCH':'POST',body:contentType==='starters'?{expectedRevision:selectedItem.revision,...c}:selectedItem?{expectedRevision:selectedItem.revision,content:c}:{content:c}});dirty=false;closeDialog();await content(contentType,generation);notice(contentLabel(contentType)+' saved.');
      }
      if(form.classList.contains('owner-starter-reply-form')){await api('/api/owner/content/starters/'+encodeURIComponent(selectedItem.id)+'/comments/'+encodeURIComponent(form.dataset.commentId),{method:'PATCH',body:{expectedRevision:Number(form.dataset.revision),body:values.get('body')}});dirty=false;notice('Trusted guide reply saved.');closeDialog();await content('starters',generation);}
      if(form.id==='owner-seo-settings-form'){await api('/api/owner/search-console/settings',{method:'POST',body:{revision:seo.verification.revision,verificationToken:values.get('verificationToken')||'',googleOwnershipReported:values.has('googleOwnershipReported'),sitemapSubmittedReported:values.has('sitemapSubmittedReported')}});dirty=false;await searchConsole(generation);notice('Search Console checklist saved. Self-reported steps remain labelled.');}
      if(form.id==='owner-seo-import-form'){const file=values.get('csvFile');if(!file||file.size>2097152)throw Error('Choose a CSV smaller than 2 MiB.');const csv=await file.text();await api('/api/owner/search-console/imports',{method:'POST',body:{fileName:file.name,csv,period:{startDate:values.get('startDate'),endDate:values.get('endDate')},exportedOn:values.get('exportedOn'),searchType:values.get('searchType'),filters:values.get('filters')||''}});dirty=false;await searchConsole(generation);notice('Search report imported. Different report dimensions are kept separate.');}
    }catch(error){formMessage(form,error.message+(error.status===409?' Refresh the latest record before trying again.':''));}finally{busy=false;if(buttonNode?.isConnected)buttonNode.disabled=false;}})();
  });
  $('owner-dialog').addEventListener('cancel',event=>{if(dirty){event.preventDefault();guard(closeDialog);}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')menu(false);});
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  window.addEventListener('pagehide',()=>{document.querySelectorAll('input[type="password"]').forEach(input=>input.value='');});
  window.addEventListener('hashchange',()=>guard(routeFromHash));
  async function boot() {
    try{const data=await api('/api/owner/session');if(data.authorized!==true||!data.owner?.id)throw Object.assign(Error('Owner verification was not returned.'),{status:403});authorized=true;owner=data.owner;$('owner-gate').hidden=true;$('owner-workspace').hidden=false;$('owner-identity').textContent=owner.email||'Verified owner';routeFromHash();}
    catch(error){authorized=false;$('owner-workspace').hidden=true;$('owner-gate').hidden=false;$('owner-gate-title').textContent=error.status===401?'Sign in to your owner workspace.':error.status===403?'This workspace is for the DegreeSteps owner.':'We could not verify owner access.';$('owner-gate-copy').textContent=error.status===403?'Your account does not have access to this console. Student and college workspaces remain available.':error.message;$('owner-gate-actions').innerHTML=(error.status===401?'<a class="owner-button" href="/account.html?returnTo=%2Fowner.html">Sign in</a>':button('retry-owner','Check access again',true))+'<a class="owner-button owner-secondary" href="/portal.html">Open student workspace</a>';}
  }
  document.addEventListener('click',event=>{if(event.target.closest('[data-action="retry-owner"]'))boot();});
  boot();
}());
