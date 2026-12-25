/* Owner-only Growth panel on the management page. Reads the anonymous daily counters from
   /api/admin/growth-summary and shows plain counts for the last 7 and 28 days. No chart library. */
(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeAdminGrowth=api;}(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>Number.isSafeInteger(value)&&value>=0?value:0;
  const format=value=>number(value).toLocaleString('en-US');
  const ACTIVITY=[['landing_view','Landing (public page views)'],['plan_previewed','Plan previewed'],['plan_built','Plan build requests'],['account_plan_saved','Plan saved to account']];
  const DIAGNOSTICS=[
    ['worksheet_ready','Worksheets displayed'],['assessment_unavailable','Estimate load errors'],
    ['assessment_no_match','No matching plan'],['assessment_recovered','Alternatives chosen'],
    ['assessment_exit_form','Estimate form exits'],['assessment_exit_results','Estimate result exits'],
    ['assessment_courses_opened','Course links opened from estimates'],['save_auth_started','Sign-in or signup starts to save'],
    ['save_dismissed','Closed without an account save'],['save_failed','Save errors']
  ];
  const TOOLS=[['assessment_started','Savings estimates started'],['assessment_results','Estimate results shown'],['assessment_plan_selected','Plans selected from estimates'],['email_link_opened','Plan and guide links reopened'],['save_requested','Account saves requested'],['save_signin_returned','Returns after sign-in to save'],['first_task_completed','First tasks completed'],['finder_used','Plan finder used'],['guided_quiz_started','Help me choose quiz opened'],['guided_started','Guided planner started'],['guided_results','Guided planner showed results'],['credits_worth_used','Credits-worth ranking computed'],['transfer_page_view','Transfer course pages viewed']];
  const EDITORIAL=[['editorial_planner_clicked','Planner links clicked'],['editorial_courses_clicked','Course browser links clicked']];
  const HOMESCHOOL=[['landing_view','Homeschool guide page views'],['finder_used','Planner opens from homeschool links'],['plan_built','Plan build requests from homeschool links'],['course_saved','Course finder pages with a candidate save']];
  const PROVIDERS=['Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other'];
  const EMAILS=[['open','Opened in an email app'],['copy','Copied']];
  // Opt-in features (off by default). The table appears only once either has been used in the last 28 days.
  const REQUESTS=[['school_inquiry','School contact requests sent'],['plan_review_request','Plan review requests']];
  const DAY=/^\d{4}-\d{2}-\d{2}$/;
  function shift(day,days){return new Date(Date.parse(day+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);}
  /** Totals for each window. `end` is the report's last UTC day; a window of N days covers end-(N-1)..end. */
  function summarize(data,windows=[7,28]){
    if(!data||!Array.isArray(data.rows)||data.methodology?.privateRecordsIncluded===true||data.methodology?.visitorIdentifiersStored===true||data.methodology?.uniquePeopleMeasured===true||!DAY.test(data.period?.end||''))throw Error('The growth report could not be read.');
    return windows.map(days=>{
      const start=shift(data.period.end,days-1),events=new Map(),details=new Map(),homeschool=new Map(),editorial=new Map();
      for(const row of data.rows){
        if(!row||typeof row.event!=='string'||!DAY.test(row.day||'')||row.day<start||row.day>data.period.end)continue;
        const count=number(row.count);events.set(row.event,(events.get(row.event)||0)+count);
        if(row.detail)details.set(row.event+'|'+row.detail,(details.get(row.event+'|'+row.detail)||0)+count);
        if(row.context==='homeschool')homeschool.set(row.event,(homeschool.get(row.event)||0)+count);
        if(row.context==='article'&&!row.planId&&!row.plan_id&&!row.detail&&EDITORIAL.some(([name])=>name===row.event))editorial.set(row.event,(editorial.get(row.event)||0)+count);
      }
      return{days,start,end:data.period.end,event:name=>events.get(name)||0,detail:(name,value)=>details.get(name+'|'+value)||0,homeschool:name=>homeschool.get(name)||0,editorial:name=>editorial.get(name)||0};
    });
  }
  /** Step-to-step ratio of event counts, as a whole percent. These are counts of actions, not unique people. */
  function percent(count,previous){return previous>0?Math.round(count/previous*100)+'%':'—';}
  function table(caption,head,rows){
    return '<div class="admin-growth-scroll" role="region" tabindex="0" aria-label="'+esc(caption)+'"><table class="admin-growth-table"><caption>'+esc(caption)+'</caption><thead><tr>'+head.map((cell,i)=>'<th scope="col"'+(i?' class="admin-growth-num"':'')+'>'+esc(cell)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr><th scope="row">'+esc(row[0])+'</th>'+row.slice(1).map(cell=>'<td class="admin-growth-num">'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function html(data){
    const [week,month]=summarize(data),head=['','7 days','28 days'],counts=(label,read)=>[label,format(read(week)),format(read(month))];
    const counters=new Set((Array.isArray(data.events)?data.events:data.rows).map(row=>row?.event));
    const available=DIAGNOSTICS.filter(([key])=>counters.has(key)),editorial=EDITORIAL.filter(([key])=>counters.has(key));
    const comparison=items=>items.map(([name,label])=>counts(label,window=>window.event(name)));
    return '<p class="admin-growth-period">'+esc(week.start)+' to '+esc(week.end)+' and '+esc(month.start)+' to '+esc(month.end)+' (UTC).</p>'+
      '<dl class="admin-growth-visits"><div><dt>Public page views, last 7 days</dt><dd>'+format(week.event('landing_view'))+'</dd></div><div><dt>Public page views, last 28 days</dt><dd>'+format(month.event('landing_view'))+'</dd></div></dl>'+
      table('Website and plan activity',head,comparison(ACTIVITY))+
      (available.length?table('Estimate and save details',head,comparison(available)):'')+
      '<p class="admin-growth-note">Build requests record intent. Worksheet displays can include return visits. New counters cover only the time since tracking began. <a href="/owner.html#marketing/activity" target="_top">See where to check first</a></p>'+
      table('Tool use',head,comparison(TOOLS))+
      (editorial.length?table('Article and guide next steps',head,editorial.map(([name,label])=>counts(label,window=>window.editorial(name))))+'<p class="admin-growth-note">Guide and blog content-link clicks, once per destination category per page load. These are not destination loads, started plans, saved courses or attributed conversions. Calculator links stay in the estimate counters. Counts begin with rollout; no article URL or student identity is stored.</p>':'')+
      table('Homeschool dual enrollment',head,HOMESCHOOL.map(([name,label])=>counts(label,window=>window.homeschool(name))))+
      table('Course provider link clicks',head,[...PROVIDERS.map(provider=>counts(provider==='other'?'Other providers':provider,window=>window.detail('provider_click',provider))),counts('All providers',window=>window.event('provider_click'))])+
      table('Emails to schools',head,EMAILS.map(([action,label])=>counts(label,window=>window.detail('school_email',action))))+
      (REQUESTS.some(([name])=>month.event(name)>0)?table('Requests from students',head,REQUESTS.map(([name,label])=>counts(label,window=>window.event(name)))):'')+
      table('Plan and guide requests',head,[counts('Accepted by email provider',window=>window.detail('plan_email_requested','sent')),counts('Link only or send unconfirmed',window=>window.detail('plan_email_requested','saved')),counts('Unsubscribe requests',window=>window.event('plan_email_unsubscribed'))])+
      table('Email plan alerts',head,[counts('Alerts turned on',window=>window.event('alert_subscribed')),counts('Turned off in settings',window=>window.detail('alert_unsubscribed','settings')),counts('Unsubscribed from an email link',window=>window.detail('alert_unsubscribed','link')+window.detail('alert_unsubscribed','one-click'))])+
      '<p class="admin-growth-note">Counts measure actions. They cannot measure conversion rates because actions can come from different people or visits. Browser events respect privacy choices. The server separately records plan and guide requests, alert subscriptions and unsubscribe actions.</p>';
  }
  let revision=0;
  async function load(){
    const doc=root.document,section=doc?.getElementById('admin-growth'),body=doc?.getElementById('admin-growth-body'),status=doc?.getElementById('admin-growth-status');
    if(!section||!body||!status||typeof root.fetch!=='function')return false;
    const request=++revision;section.hidden=false;body.innerHTML='';status.textContent='Loading growth totals…';
    try{
      const response=await root.fetch('/api/admin/growth-summary?days=28',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
      if(request!==revision)return false;
      if(!response.ok){if(response.status===401||response.status===403){section.hidden=true;return false;}throw Error('Growth totals are temporarily unavailable. Try again later.');}
      const data=await response.json();if(request!==revision)return false;
      body.innerHTML=html(data);status.textContent='';return true;
    }catch(error){if(request===revision){body.innerHTML='';status.textContent=error?.message&&/temporarily|could not/.test(error.message)?error.message:'Growth totals are temporarily unavailable. Try again later.';}return false;}
  }
  return Object.freeze({summarize,percent,html,load});
}));

