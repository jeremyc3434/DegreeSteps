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
