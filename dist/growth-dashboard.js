(function(){
 'use strict';
 const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const events=['landing_view','plan_previewed','course_saved','plan_started','account_plan_saved','first_task_completed'];
 const labels={landing_view:'Public page views',plan_previewed:'Degree plan previews',course_saved:'Course-save actions',plan_started:'Plan start actions',account_plan_saved:'Private account saves',first_task_completed:'First task completions'};
 const contexts={home:'Home',article:'Guides, rankings and resources',provider:'Credit providers',school:'Schools','degree-plan':'Public degree plans',transfer:'Transfer course pages',workspace:'Student workspace',homeschool:'Homeschool'};
 let revision=0, loaded=false;
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
 const estimates=[
  ['assessment_started','Started'],['assessment_results','Results shown'],['assessment_plan_selected','Plans selected'],
  ['assessment_courses_opened','Course links opened'],['assessment_no_match','No matching plan'],
  ['assessment_recovered','Alternatives chosen'],['assessment_exit_form','Form exits'],
  ['assessment_exit_results','Result exits'],['assessment_unavailable','Load errors']
 ];
 const saves=[
  ['save_requested','Save requests'],['save_auth_started','Sign-in or signup starts'],
  ['save_signin_returned','Signed-in returns'],['account_plan_saved','Confirmed saves'],
  ['save_dismissed','Closed without an account save'],['save_failed','Save errors']
 ];
 const planning=[
  ['worksheet_ready','Worksheets displayed'],['plan_email_requested','Link requests'],['email_link_opened','Links reopened']
 ];
 const editorial=[['editorial_planner_clicked','Planner links clicked'],['editorial_courses_clicked','Course browser links clicked']];
 const diagnostics=[
  ['save_failed','Save errors','Check account saves','Try saving a plan through sign-in and again while already signed in. Confirm it appears in My account after each save.'],
  ['assessment_unavailable','Load errors','Check the calculator','Open the estimate on a phone and make sure the form and reviewed plans load.'],
  ['assessment_exit_form','Form exits','Review the estimate form','Check the form on a phone. Can someone who doesn’t know their credit count get results?'],
  ['assessment_exit_results','Result exits','Review the results screen','Check how easy it is to compare a second plan and find “Build this plan” on a phone.'],
  ['save_dismissed','Save dismissals','Review the save prompt','Some students request an email link instead. Check that both options are clear before sign-in.'],
  ['assessment_no_match','No matches','Review degree coverage','Test common school and format combinations. Check whether the suggested alternatives keep the original subject.']
 ];
 const format=n=>count(n).toLocaleString('en-US');
 function rowsBy(data,key,keys){
  const groups=new Map();
  for(const row of data.rows){
   if(!keys.has(row.event)||!count(row.count)||!Object.hasOwn(contexts,row.context)||row.context==='homeschool'||
     !/^\d{4}-\d{2}-\d{2}$/.test(row.day)||row.day<data.period.start||row.day>data.period.end)continue;
   const group=groups.get(row[key])||{};
   group[row.event]=(group[row.event]||0)+row.count;
   groups.set(row[key],group);
  }
  return [...groups];
 }
 // A signal is a directly observed event. Never subtract independent counters to infer abandonment.
 function recommendation(totals,sources,days){
  const hits=key=>totals.get(key)||0;
  const observed=diagnostics.filter(([key])=>hits(key)>0);
  // Check a reported failure first, even if a voluntary exit happened more often.
  const failures=observed.filter(([key])=>key==='save_failed'||key==='assessment_unavailable');
  const next=(failures.length?failures:observed).sort(([a],[b])=>hits(b)-hits(a))[0];
  if(!next){
   if(hits('save_requested')&&!hits('account_plan_saved'))return '<p class="growth-next">Try saving a plan through sign-in and check for a save confirmation. A request alone can’t tell us whether a save succeeded.</p>';
   if(![...estimates,...saves].some(([key])=>hits(key)))return '<p class="growth-next">No estimates or account saves were recorded in this period. Check back after more activity.</p>';
   return '<p class="growth-next">No errors, exits or missing matches recorded here. Check again after more activity, especially if tracking just started.</p>';
  }
  const [key,label,title,action]=next;
  const dates=days.filter(([,values])=>values[key]).map(([day])=>day).sort();
  const source=sources.filter(([,values])=>values[key]).sort(([,a],[,b])=>b[key]-a[key])[0];
  const where=source?' · '+esc(contexts[source[0]])+' ('+format(source[1][key])+')':'';
  const note=dates.length>1?'Recorded on '+dates.length+' days. Last seen '+esc(dates.at(-1))+' UTC.':'Too little history to establish a pattern.';
  return '<section class="growth-priority"><div><h2>'+title+'</h2><p>'+action+'</p></div>'+
   '<div class="growth-evidence"><strong>'+label+' · '+format(hits(key))+'</strong>'+where+'<p>'+note+'</p></div></section>';
 }
 function activityTable(caption,heading,columns,rows,name){
  const body=rows.map(([id,values])=>'<tr><th scope="row">'+esc(name(id))+'</th>'+columns.map(([key])=>'<td>'+format(values[key])+'</td>').join('')+'</tr>').join('');
  return '<div class="growth-scroll" tabindex="0" role="region" aria-label="'+caption+'"><table><thead><tr><th scope="col">'+heading+'</th>'+
   columns.map(([,label])=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
 }
 function activationReport(totals,data){
  // Both guided counters are also used in the workspace. Only the homepage rows describe this quiz.
  const guided=['guided_quiz_started','guided_results'];
  const home=new Map(rowsBy(data,'context',new Set(guided))).get('home')||{};
  const quiz=guided.every(key=>totals.has(key))?'<section class="growth-card"><h2>Homepage degree quiz</h2><dl>'+
   '<div><dt>Quiz opens</dt><dd>'+format(home.guided_quiz_started)+'</dd></div>'+
   '<div><dt>Shortlists shown</dt><dd>'+format(home.guided_results)+'</dd></div></dl>'+
   '<p>Each homepage load can record one open and one shortlist. These separate counts exclude the student workspace and cannot show how many people finished.</p></section>':'';
  if(!totals.has('entry_day'))return quiz;
  const pair=(label,start,end)=>{
   if(!totals.has(start)||!totals.has(end))return '';
   const first=totals.get(start),second=totals.get(end);
   const share=first>0&&second<=first?' ('+(100*second/first).toLocaleString('en-US',{maximumFractionDigits:1})+'%)':'';
   return '<div><dt>'+esc(label)+'</dt><dd>'+format(second)+' of '+format(first)+share+'</dd></div>';
  };
  return '<section class="growth-card growth-steps"><h2>Which steps lead to the next?</h2>'+
   '<p>Each row starts fresh. We count the second step only if this browser recorded the first earlier that UTC day. Each browser can count once a day per row.</p><dl>'+
   pair('Public visit → plan opened within 2 minutes','entry_day','fast_plan')+
   pair('Public visit → degree results','entry_day','entry_to_search')+
   pair('Degree results → plan opened','search_day','search_to_plan')+
   pair('Plan opened → email signup return','plan_day','plan_to_signup')+
   pair('Email signup return → account save','signup_day','signup_to_save')+
   pair('Account save → next button clicked','saved_day','save_next_clicked')+
   pair('Account save → course action','saved_day','save_to_course')+
   pair('Account save → any planning action','saved_day','save_to_action')+
   '</dl><details class="growth-breakdown"><summary>Return visits and button test</summary>'+
   '<p>Visits exactly 7 and 30 days after the first observed save in a 30-day window. Counts use the return date, so comparing them with today’s saves would be misleading.</p>'+
   '<dl><div><dt>Day 7</dt><dd>'+format(totals.get('return_7d'))+'</dd></div><div><dt>Day 30</dt><dd>'+format(totals.get('return_30d'))+'</dd></div></dl>'+
   '<h3>Which button gets clicked after saving?</h3><dl>'+
   pair('A · Review my next step','trial_next_a','trial_action_a')+
   pair('B · What should I do next?','trial_next_b','trial_action_b')+
   '</dl><p>Clicks out of views for the plan review button only. Wording is randomized daily per browser. A click alone does not tell us whether the next step helped. <a href="/student-test.html" target="_blank" rel="noopener">Open the student test</a></p></details>'+
   '<details class="growth-breakdown"><summary>What counts as a step?</summary>'+
   '<p>Degree results include homepage shortlists, filtered degree searches and matched savings estimates. Plans include returning to a valid worksheet. The two-minute check uses the first public page in the same tab. Email signup returns count a signed-in response or return through the confirmation screen. Existing accounts may also return this way. Google sign-ins are excluded. Some saves have no next button.</p>'+
   '<p>Course actions include choosing, saving or starting a course. Planning also includes setting a pace or completing a first task. Shared browsers, different devices, privacy settings, blocked events and midnight can affect these counts. Shares are hidden if the starting count is missing or smaller.</p></details></section>'+quiz;
 }
 function editorialReport(totals,data){
  const available=editorial.filter(([key])=>totals.has(key));
  if(!available.length)return '';
  const counts=new Map(available.map(([key])=>[key,0]));
  for(const row of data.rows){
   if(!counts.has(row.event)||row.context!=='article'||row.planId||row.plan_id||row.detail||
     !/^\d{4}-\d{2}-\d{2}$/.test(row.day)||row.day<data.period.start||row.day>data.period.end)continue;
   counts.set(row.event,counts.get(row.event)+count(row.count));
  }
  return '<section class="growth-card"><h2>Article and guide next steps</h2><dl>'+
   available.map(([key,label])=>'<div><dt>'+label+'</dt><dd>'+format(counts.get(key))+'</dd></div>').join('')+
   '</dl><p>Content links on guide and blog pages, once per destination category per page load. These count clicks, not destination loads, started plans or saved courses. Calculator links keep their separate estimate counters.</p>'+
   '<p>Counts begin with rollout and respect measurement choices. No article URL, search query or student identity is recorded; these totals cannot attribute a conversion or compare individual articles.</p></section>';
 }
 function conversionReport(data){
  const totals=new Map(data.events.map(item=>[item.event,count(item.count)]));
  const available=items=>items.filter(([key])=>totals.has(key));
  const editorialPanel=editorialReport(totals,data);
  if(!available(estimates).length&&!available(saves).length)return editorialPanel||'<p class="growth-method">Detailed conversion activity is unavailable. Refresh to try again.</p>';
  const group=(title,items,description)=>!available(items).length?'':'<section class="growth-card"><h2>'+title+'</h2><dl>'+
   available(items).map(([key,label])=>'<div'+(totals.get(key)&&(key==='save_failed'||key==='assessment_unavailable')?' class="growth-error"':'')+'><dt>'+label+'</dt><dd>'+format(totals.get(key))+'</dd></div>').join('')+
   '</dl><p>'+description+'</p></section>';
  const sources=rowsBy(data,'context',new Set(available(estimates).map(([key])=>key)))
    .sort(([,a],[,b])=>(b.assessment_started||0)-(a.assessment_started||0));
  const issues=available(diagnostics);
  const days=rowsBy(data,'day',new Set(issues.map(([key])=>key))).sort(([a],[b])=>b.localeCompare(a));
  const missing=[...estimates,...saves,...planning].some(([key])=>!totals.has(key));
  const panels=[
   group('Savings estimates',estimates,'Course links include reviewing courses and matching prior credits. An exit records leaving that screen. A later visit may succeed.'),
   group('Account saves',saves,'Students already signed in can save directly. Errors include problems opening the save screen.'),
   group('Plans and email links',planning,'Plan start actions show intent. A worksheet can also open on a return visit. Link requests can include copyable links. <a href="/owner.html#marketing/email" target="_top">View email signups</a>')
  ].join('');
  return recommendation(totals,sources,days)+activationReport(totals,data)+editorialPanel+
   '<p class="growth-method">'+(missing?'This report lacks some newer counters. Only available actions are shown.':'Newer counts cover only the time since tracking began. A zero can mean an older page did not report the action.')+
   ' One person can trigger several counts.</p>'+
   '<div class="growth-paths">'+panels+'</div>'+
   '<section class="growth-card"><h2>Estimates by page category</h2>'+
   (sources.length?activityTable('Estimate activity by source','Page category',available(estimates),sources,id=>contexts[id]):'<p>No estimate activity was recorded in this period.</p>')+
   (days.length?'<details class="growth-breakdown"><summary>Errors, exits and missing matches by day</summary>'+
   activityTable('Recorded issues by day','Day (UTC)',issues,days,day=>day)+'</details>':'')+'</section>';
 }
 function render(data){
  const method=data?.methodology;
  if(!data||!Array.isArray(data.events)||!Array.isArray(data.rows)||method?.uniquePeopleMeasured!==false||
    method.conversionRateMeasured!==false||method.privateRecordsIncluded!==false||
    method.visitorIdentifiersStored===true||method.cookiesUsed===true||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.period?.start)||!/^\d{4}-\d{2}-\d{2}$/.test(data.period?.end))throw Error('The activity report could not be read.');
  $('growth-totals').innerHTML=events.map(event=>'<article class="growth-total"><h2>'+esc(labels[event])+'</h2><strong>'+count(data.events.find(row=>row.event===event)?.count).toLocaleString('en-US')+'</strong></article>').join('');
  $('growth-conversions').innerHTML=conversionReport(data);
  const daily=new Map(),category=new Map();
  for(const row of data.rows){if(!events.includes(row.event)||!Object.hasOwn(contexts,row.context)||!/^\d{4}-\d{2}-\d{2}$/.test(row.day))continue;const day=daily.get(row.day)||Object.fromEntries(events.map(event=>[event,0]));day[row.event]+=count(row.count);daily.set(row.day,day);category.set(row.context,(category.get(row.context)||0)+count(row.count));}
  $('growth-period').textContent=data.period.start+' through '+data.period.end+' (UTC).';
  $('growth-daily').innerHTML=daily.size?[...daily].sort(([a],[b])=>b.localeCompare(a)).map(([day,counts])=>'<tr><th scope="row">'+esc(day)+'</th>'+events.map(event=>'<td>'+counts[event].toLocaleString('en-US')+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="7">No activity was recorded for these six actions in this date range.</td></tr>';
  $('growth-contexts').innerHTML=Object.entries(contexts).map(([id,label])=>'<tr><th scope="row">'+esc(label)+'</th><td>'+(category.get(id)||0).toLocaleString('en-US')+'</td></tr>').join('');
  loaded=true;
  $('growth-report').hidden=false;$('growth-gate').hidden=true;$('growth-status').textContent='Activity report updated.';
 }
 async function load(){
  const request=++revision;$('growth-status').textContent='Opening aggregate activity…';$('growth-report').hidden=true;$('growth-gate').hidden=true;
  try{const response=await fetch('/api/admin/growth-summary?days='+encodeURIComponent($('growth-days').value),{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});if(request!==revision)return;
   if(!response.ok){const error=new Error(response.status===401?'Sign in to view aggregate activity.':response.status===403?'Only a DegreeSteps owner can open this report.':'Aggregate activity is temporarily unavailable. Try refreshing.');error.status=response.status;throw error;}
   const data=await response.json();if(request!==revision)return;render(data);
  }catch(error){if(request!==revision)return;
   if(loaded){
    for(const id of ['growth-totals','growth-conversions','growth-daily','growth-contexts'])$(id).innerHTML='';
    $('growth-period').textContent='';loaded=false;
   }
   $('growth-gate').hidden=false;$('growth-gate-title').textContent=error.status===401?'Sign in to view activity.':error.status===403?'Owner access is required.':'We could not open activity.';$('growth-gate-copy').textContent=error.message;$('growth-sign-in').hidden=error.status!==401;$('growth-status').textContent='';}
 }
 $('growth-range-form').addEventListener('submit',event=>{event.preventDefault();load();});load();
}());

