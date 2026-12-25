'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('dist/growth-dashboard.js','utf8'),page=fs.readFileSync('dist/growth.html','utf8');
const counters=['assessment_started','assessment_results','assessment_plan_selected','plan_email_requested','email_link_opened','save_requested','save_signin_returned','account_plan_saved'];
function report(rows=[]){
 return {
  period:{start:'2026-12-08',end:'2026-12-14',days:7},methodology:{uniquePeopleMeasured:false,conversionRateMeasured:false,privateRecordsIncluded:false},
  rows,events:counters.map(event=>({event,count:rows.filter(row=>row.event===event).reduce((n,row)=>n+row.count,0)}))
 };
}
async function fixture(data,status=200){
 const nodes={},calls=[];
 const document={getElementById(id){
  assert(page.includes('id="'+id+'"'),'Unknown dashboard element '+id);
  return nodes[id]??={value:id==='growth-days'?'7':'',addEventListener(){}};
 }};
 vm.runInNewContext(script,{document,fetch:async(url,init)=>{calls.push({url,init});return {ok:status===200,status,json:async()=>data};}});
 await new Promise(done=>setImmediate(done));
 assert.deepEqual(calls.map(call=>call.url),['/api/admin/growth-summary?days=7']);
 assert.equal(calls[0].init.cache,'no-store');
 return nodes;
}
const row=(event,context,count)=>({event,context,count,day:'2026-12-12'});
test('activity report shows actionable estimate and save counts without person-level claims',async()=>{
 const data=report([
  row('assessment_started','home',8),row('assessment_started','home',1),
  row('assessment_results','home',2),row('assessment_plan_selected','home',1),
  row('assessment_started','school',4),row('plan_email_requested','article',5),
  row('email_link_opened','workspace',2),row('save_requested','workspace',1),row('save_signin_returned','workspace',1)
 ]);
 const nodes=await fixture(data),html=nodes['growth-conversions'].innerHTML;
 assert.equal(nodes['growth-report'].hidden,false);
 assert.match(html,/Started<\/dt><dd>13</);
 assert.match(html,/Links reopened<\/dt><dd>2</);
 assert.match(html,/Signed-in returns<\/dt><dd>1</);
 assert.match(html,/Confirmed saves<\/dt><dd>0</);
 assert.match(html,/Try saving a plan through sign-in/);
 assert.match(html,/Home<\/th><td>9<\/td><td>2<\/td><td>1</);
 assert.match(html,/Schools<\/th><td>4<\/td><td>0<\/td><td>0</);
 assert.doesNotMatch(html,/%|conversion rate/);
 assert(page.includes('cannot trace individuals or measure conversion rates'));
});
test('owner activity handles empty data, an older API, denied access and unexpected content',async()=>{
 const empty=await fixture(report());
 assert.match(empty['growth-conversions'].innerHTML,/No estimate activity/);
 const older=await fixture({...report(),events:[]});
 assert.match(older['growth-conversions'].innerHTML,/activity is unavailable/);
 for(const status of [401,403,503]){
  const denied=await fixture({},status);
  assert(denied['growth-report'].hidden);
  assert.equal(denied['growth-conversions'],undefined);
 }
 const invalid=await fixture(report([row('assessment_started','<script>alert(1)</script>',5)]));
 assert.doesNotMatch(invalid['growth-conversions'].innerHTML,/script>|alert\(/);
});

const current=[
 'assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form',
 'assessment_exit_results','assessment_courses_opened','save_auth_started','save_dismissed',
 'save_failed','worksheet_ready'
];
function recent(rows=[]){
 const data=report(rows);
 for(const event of current)data.events.push({event,count:rows.filter(r=>r.event===event).reduce((sum,r)=>sum+r.count,0)});
 return data;
}
const panel=async data=>(await fixture(data))['growth-conversions'].innerHTML;
test('recorded failures take priority over voluntary exits, with dated evidence even when saves succeeded',async()=>{
 const data=recent([
  row('assessment_exit_results','home',25),row('save_dismissed','workspace',16),
  row('save_failed','workspace',2),row('assessment_unavailable','article',1),
  {...row('save_failed','workspace',3),day:'2026-12-08'},
  row('save_auth_started','workspace',8),row('save_signin_returned','workspace',10),
  row('worksheet_ready','workspace',41),row('account_plan_saved','workspace',20)
 ]);
 const html=await panel(data);
 assert.match(html,/<h2>Check account saves<\/h2>/);
 assert.match(html,/Save errors · 5/);
 assert.match(html,/Recorded on 2 days. Last seen 2026-12-12 UTC/);
 assert.match(html,/2026-12-08<\/th><td>3<\/td>/);
 assert.match(html,/Worksheets displayed<\/dt><dd>41<\/dd>/);
 assert.match(html,/Sign-in or signup starts<\/dt><dd>8<\/dd>/);
 assert.match(html,/Signed-in returns<\/dt><dd>10<\/dd>/);
 assert.match(html,/Confirmed saves<\/dt><dd>20<\/dd>/);
 assert.match(html,/Closed without an account save<\/dt><dd>16<\/dd>/);
 assert.doesNotMatch(html,/%|conversion rate|lost students|drop.off rate|<td>-\d/);
});
test('a sparse sample gets a manual check and never becomes an inferred funnel',async()=>{
 const single=await panel(recent([
  row('assessment_started','school',1),row('assessment_results','school',1),
  row('assessment_exit_results','school',1),row('assessment_courses_opened','school',2)
 ]));
 assert.match(single,/Review the results screen/);
 assert.match(single,/Result exits · 1<\/strong> · Schools \(1\)/);
 assert.match(single,/Too little history/);
 assert.match(single,/Course links opened<\/dt><dd>2<\/dd>/);
 const independent=await panel(recent([row('assessment_started','home',7),row('save_signin_returned','workspace',8)]));
 assert.match(independent,/No errors, exits or missing matches recorded/);
 assert.doesNotMatch(independent,/growth-priority|%|7 exits|7 lost/);
 const empty=await panel(recent());
 assert.match(empty,/No estimates or account saves were recorded/);
 assert.match(empty,/A zero can mean an older page/);
 assert.doesNotMatch(empty,/growth-priority|%/);
});
test('source counts keep alternatives separate and cannot display untrusted category or raw record data',async()=>{
 const data=recent([
  row('assessment_started','home',7),row('assessment_no_match','school',1),
  row('assessment_no_match','home',3),row('assessment_no_match','home',2),
  row('assessment_recovered','home',5),row('assessment_courses_opened','school',2),
  {...row('assessment_recovered','<script>test</script>',2),detail:'private detail',planId:'private id'},
  row('assessment_recovered','__proto__',1),row('assessment_recovered','constructor',1)
 ]);
 const html=await panel(data);
 assert.match(html,/Review degree coverage/);
 assert.match(html,/No matches · 6<\/strong> · Home \(5\)/);
 assert.match(html,/Home<\/th><td>7<\/td><td>0<\/td><td>0<\/td><td>0<\/td><td>5<\/td><td>5/);
 assert.doesNotMatch(html,/<script|private detail|private id|__proto__|constructor|%/);
 for(const [event,context,title] of [
  ['assessment_unavailable','article','Check the calculator'],
  ['assessment_exit_form','provider','Review the estimate form'],
  ['save_dismissed','workspace','Review the save prompt']
 ])assert((await panel(recent([row(event,context,1)]))).includes('<h2>'+title+'</h2>'),event);
});
test('older counters remain usable without implying newer counters were zero',async()=>{
 const legacy=await panel(report([row('assessment_started','home',3)]));
 assert.match(legacy,/Started<\/dt><dd>3/);
 assert.match(legacy,/lacks some newer counters/);
 assert.doesNotMatch(legacy,/>Save errors<|>Worksheets displayed<|>Alternatives chosen<|>Form exits</);
});
test('private or identified payloads cannot render, and losing access clears the old report',async()=>{
 for(const key of ['uniquePeopleMeasured','privateRecordsIncluded','conversionRateMeasured','visitorIdentifiersStored','cookiesUsed']){
  const data=recent([row('save_failed','workspace',13)]);
  data.methodology[key]=true;
  const nodes=await fixture(data);
  assert(nodes['growth-report'].hidden);
  assert.equal(nodes['growth-conversions'],undefined);
  assert(!nodes['growth-gate'].hidden);
 }
 const nodes={},requests=[];
 let submit;
 const document={getElementById(id){
  return nodes[id]??={value:'7',addEventListener(event,handler){if(event==='submit')submit=handler;}};
 }};
 const fetch=async(url,init)=>{
  requests.push(url);
  assert.equal(init.credentials,'same-origin');
  assert.equal(init.redirect,'error');
  if(requests.length===1)return {ok:true,json:async()=>recent([row('save_failed','workspace',13)])};
  return {ok:false,status:403};
 };
 vm.runInNewContext(script,{document,fetch});
 await new Promise(done=>setImmediate(done));
 assert.match(nodes['growth-conversions'].innerHTML,/Save errors · 13/);
 submit({preventDefault(){}});
 await new Promise(done=>setImmediate(done));
 assert(nodes['growth-report'].hidden);
 assert.equal(nodes['growth-conversions'].innerHTML,'');
 assert.equal(nodes['growth-gate-title'].textContent,'Owner access is required.');
 assert.equal(requests.length,2);
});

test('ordered steps show only matched event shares with valid denominators, and raw returns',async()=>{
 const data=recent();
 for(const [event,count] of Object.entries({entry_day:12,fast_plan:3,entry_to_search:10,search_day:8,search_to_plan:9,saved_day:0,save_to_course:1,return_7d:3,return_30d:1,trial_next_a:10,trial_action_a:4,trial_next_b:12,trial_action_b:3})){
  data.events.push({event,count});
 }
 const html=(await fixture(data))['growth-conversions'].innerHTML;
 assert.match(html,/within 2 minutes<\/dt><dd>3 of 12 \(25%\)/);
 assert.match(html,/Degree results → plan opened<\/dt><dd>9 of 8<\/dd>/);
 assert.match(html,/Day 7<\/dt><dd>3<\/dd>/);
 assert.match(html,/Day 30<\/dt><dd>1<\/dd>/);
 assert.match(html,/Review my next step<\/dt><dd>4 of 10 \(40%\)/);
 assert.match(html,/What should I do next\?<\/dt><dd>3 of 12 \(25%\)/);
 assert.doesNotMatch(html,/NaN|Infinity|112.5%|winner|1 of 0 \(/);
});

test('homepage quiz totals exclude workspace activity and count independent events without a completion rate',async()=>{
 const rows=[
  row('guided_quiz_started','home',5),{...row('guided_quiz_started','home',2),day:'2026-12-08'},
  row('guided_results','home',3),row('guided_quiz_started','workspace',41),row('guided_results','workspace',30),
  row('guided_results','school',12),{...row('guided_results','home',9),day:'2026-12-07'},
  {...row('guided_results','home',1),detail:'student@example.invalid',planId:'private-plan'}
 ];
 const data=recent(rows);
 for(const event of ['guided_quiz_started','guided_results']){
  data.events.push({event,count:rows.filter(r=>r.event===event).reduce((n,r)=>n+r.count,0)});
 }
 data.events.push({event:'entry_day',count:12});
 const html=await panel(data);
 assert.match(html,/Degree results include homepage shortlists/);
 assert.match(html,/Homepage degree quiz/);
 assert.match(html,/Quiz opens<\/dt><dd>7<\/dd>/);
 assert.match(html,/Shortlists shown<\/dt><dd>4<\/dd>/);
 assert.match(html,/Each homepage load can record one open and one shortlist/);
 assert.doesNotMatch(html,/%|4 of 7|student@example|private-plan/);
 data.rows=rows.filter(r=>r.context==='workspace');
 const empty=await panel(data);
 assert.match(empty,/Quiz opens<\/dt><dd>0<\/dd>/);
 assert.match(empty,/Shortlists shown<\/dt><dd>0<\/dd>/);
 assert.doesNotMatch(await panel(recent()),/Homepage degree quiz/);
});

test('editorial click panel shows only valid article counters without changing plan or save counts',async()=>{
 const rows=[
  row('editorial_planner_clicked','article',4),row('editorial_courses_clicked','article',2),
  row('editorial_planner_clicked','workspace',91),row('editorial_courses_clicked','home',82),
  {...row('editorial_planner_clicked','article',50),day:'2026-12-07'},
  {...row('editorial_courses_clicked','article',40),planId:'private-plan'},
  {...row('editorial_courses_clicked','article',30),detail:'private-detail'}
 ];
 const data=recent(rows);
 for(const event of ['editorial_planner_clicked','editorial_courses_clicked'])data.events.push({event,count:999});
 const html=await panel(data);
 assert.match(html,/Article and guide next steps/);
 assert.match(html,/Planner links clicked<\/dt><dd>4<\/dd>/);
 assert.match(html,/Course browser links clicked<\/dt><dd>2<\/dd>/);
 assert.match(html,/not destination loads, started plans or saved courses/);
 assert.match(html,/Calculator links keep their separate estimate counters/);
 assert.doesNotMatch(html,/999|private-plan|private-detail|4 of|%/);
 assert.doesNotMatch(await panel(recent()),/Article and guide next steps/,'an old API must not imply zero new clicks');
 const only={...data,events:data.events.filter(item=>item.event.startsWith('editorial_'))};
 assert.match(await panel(only),/Planner links clicked<\/dt><dd>4<\/dd>/);
});

