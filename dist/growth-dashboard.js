(function(){
 'use strict';
 const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const events=['landing_view','plan_previewed','course_saved','plan_started','account_plan_saved','first_task_completed'];
 const labels={landing_view:'Public page views',plan_previewed:'Degree plan previews',course_saved:'Course-save actions',plan_started:'Plans started',account_plan_saved:'Private account saves',first_task_completed:'First task completions'};
 const contexts={home:'Home',article:'Guides, rankings and resources',provider:'Credit providers',school:'Schools','degree-plan':'Public degree plans',transfer:'Transfer course pages',workspace:'Student workspace',homeschool:'Homeschool'};
 let revision=0;
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
 const assessments=['assessment_started','assessment_results','assessment_plan_selected'];
 const handoff=['email_link_opened','save_requested','save_signin_returned'];
 function conversionReport(data){
  const totals=new Map(data.events.map(item=>[item.event,count(item.count)]));
  if(![...assessments,...handoff].every(key=>totals.has(key)))return '<p class="growth-method">Detailed conversion activity is unavailable. Refresh to try again.</p>';
  const total=key=>totals.get(key)||0;
  const group=(title,items,description)=>'<section class="growth-card"><h2>'+title+'</h2><dl>'+
    items.map(([key,label])=>'<div><dt>'+label+'</dt><dd>'+total(key).toLocaleString('en-US')+'</dd></div>').join('')+
    '</dl><p>'+description+'</p></section>';
  const panels=[
   group('Savings estimates',[
    ['assessment_started','Started'],['assessment_results','Results shown'],['assessment_plan_selected','Plans selected']
   ],'A selection records a click. The “Plans started” total above counts worksheets that opened.'),
   group('Plan and guide links',[
    ['plan_email_requested','Link requests'],['email_link_opened','Links reopened']
   ],'Students can open a copied link or use the email. Some links were requested before this period. <a href="/owner.html#marketing/email" target="_top">View email signups</a>'),
   group('Account saves',[
    ['save_requested','Save requests'],['save_signin_returned','Signed-in returns'],['account_plan_saved','Confirmed saves']
   ],'People already signed in can save directly. A return from sign-in can still require review.')
  ].join('');
  const sources=new Map();
  for(const {event,context,count:value} of data.rows){
   if(!assessments.includes(event)||!Object.hasOwn(contexts,context)||context==='homeschool')continue;
   if(!sources.has(context))sources.set(context,Object.fromEntries(assessments.map(key=>[key,0])));
   sources.get(context)[event]+=count(value);
  }
  const rows=[...sources].sort((a,b)=>b[1].assessment_started-a[1].assessment_started)
   .map(([source,values])=>'<tr><th scope="row">'+esc(contexts[source])+'</th>'+assessments.map(key=>'<td>'+values[key].toLocaleString('en-US')+'</td>').join('')+'</tr>').join('');
  // No cross-page identity. Use only observable activity to suggest a manual check.
  const next=total('save_requested')&&!total('account_plan_saved')
   ?'Try saving a plan through sign-in and check for a save confirmation.'
   :total('assessment_started')&&!total('assessment_results')
    ?'Try the estimate on a phone and check that the results load.'
    :total('assessment_results')&&!total('assessment_plan_selected')
     ?'Check whether each estimate makes it easy to open a matching plan.'
     :'Compare equal date ranges and test the path from estimate to saved plan before drawing conclusions.';
  return '<div class="growth-paths">'+panels+'</div><section class="growth-card"><h2>Where estimates start</h2>'+
    (rows?'<div class="growth-scroll" tabindex="0" role="region" aria-label="Estimate activity by source"><table><thead><tr><th scope="col">Page category</th><th scope="col">Started</th><th scope="col">Results shown</th><th scope="col">Plans selected</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p>No estimate activity was recorded in this period.</p>')+
    '<p class="growth-next"><strong>What to check</strong> '+next+'</p><p>These steps can happen independently. Tracking for some steps began recently. Testing on public pages can also add activity.</p></section>';
 }
 function render(data){
  if(!data||!Array.isArray(data.events)||!Array.isArray(data.rows)||data.methodology?.uniquePeopleMeasured!==false||data.methodology?.conversionRateMeasured!==false||data.methodology?.privateRecordsIncluded!==false)throw Error('The activity report could not be read.');
  $('growth-totals').innerHTML=events.map(event=>'<article class="growth-total"><h2>'+esc(labels[event])+'</h2><strong>'+count(data.events.find(row=>row.event===event)?.count).toLocaleString('en-US')+'</strong></article>').join('');
  $('growth-conversions').innerHTML=conversionReport(data);
  const daily=new Map(),category=new Map();
  for(const row of data.rows){if(!events.includes(row.event)||!Object.hasOwn(contexts,row.context)||!/^\d{4}-\d{2}-\d{2}$/.test(row.day))continue;const day=daily.get(row.day)||Object.fromEntries(events.map(event=>[event,0]));day[row.event]+=count(row.count);daily.set(row.day,day);category.set(row.context,(category.get(row.context)||0)+count(row.count));}
  $('growth-period').textContent=data.period.start+' through '+data.period.end+' (UTC).';
  $('growth-daily').innerHTML=daily.size?[...daily].sort(([a],[b])=>b.localeCompare(a)).map(([day,counts])=>'<tr><th scope="row">'+esc(day)+'</th>'+events.map(event=>'<td>'+counts[event].toLocaleString('en-US')+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="7">No activity was recorded for these six actions in this date range.</td></tr>';
  $('growth-contexts').innerHTML=Object.entries(contexts).map(([id,label])=>'<tr><th scope="row">'+esc(label)+'</th><td>'+(category.get(id)||0).toLocaleString('en-US')+'</td></tr>').join('');
  $('growth-report').hidden=false;$('growth-gate').hidden=true;$('growth-status').textContent='Activity report updated.';
 }
 async function load(){
  const request=++revision;$('growth-status').textContent='Opening aggregate activity…';$('growth-report').hidden=true;$('growth-gate').hidden=true;
  try{const response=await fetch('/api/admin/growth-summary?days='+encodeURIComponent($('growth-days').value),{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});if(request!==revision)return;
   if(!response.ok){const error=new Error(response.status===401?'Sign in to view aggregate activity.':response.status===403?'Only a DegreeSteps owner can open this report.':'Aggregate activity is temporarily unavailable. Try refreshing.');error.status=response.status;throw error;}
   const data=await response.json();if(request!==revision)return;render(data);
  }catch(error){if(request!==revision)return;$('growth-gate').hidden=false;$('growth-gate-title').textContent=error.status===401?'Sign in to view activity.':error.status===403?'Owner access is required.':'We could not open activity.';$('growth-gate-copy').textContent=error.message;$('growth-sign-in').hidden=error.status!==401;$('growth-status').textContent='';}
 }
 $('growth-range-form').addEventListener('submit',event=>{event.preventDefault();load();});load();
}());
