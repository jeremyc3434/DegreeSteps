'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Growth=require('./dist/admin-growth.js');
const html=fs.readFileSync('dist/admin.html','utf8'),source=fs.readFileSync('dist/admin-growth.js','utf8');
const row=(day,event,count,detail='')=>({day,event,context:'home',planId:'',detail,count});
const report={period:{start:'2026-10-26',end:'2026-11-22',days:28},rows:[
 row('2026-11-22','landing_view',100),row('2026-11-20','landing_view',60),row('2026-11-01','landing_view',240),
 row('2026-11-22','plan_previewed',40),row('2026-11-02','plan_previewed',60),
 row('2026-11-21','plan_built',10),row('2026-11-03','plan_built',5),
 row('2026-11-21','account_plan_saved',4),
 row('2026-11-22','finder_used',7),row('2026-11-22','guided_started',6),row('2026-11-22','guided_results',5),row('2026-11-10','credits_worth_used',3),row('2026-11-16','transfer_page_view',9),
 row('2026-11-22','provider_click',3,'Sophia'),row('2026-11-01','provider_click',2,'Sophia'),row('2026-11-22','provider_click',1,'other'),
 row('2026-11-22','school_email',2,'open'),row('2026-11-05','school_email',1,'copy'),
 row('2026-10-25','landing_view',999)
]};

test('the panel totals the last 7 and 28 UTC days from one report, ignoring rows outside the window',()=>{
 const [week,month]=Growth.summarize(report);
 assert.equal(week.start,'2026-11-16');assert.equal(month.start,'2026-10-26');
 assert.equal(week.event('landing_view'),160);assert.equal(month.event('landing_view'),400);
 assert.equal(week.event('transfer_page_view'),9);assert.equal(week.event('credits_worth_used'),0);assert.equal(month.event('credits_worth_used'),3);
 assert.equal(week.detail('provider_click','Sophia'),3);assert.equal(month.detail('provider_click','Sophia'),5);assert.equal(month.detail('school_email','copy'),1);
 assert.throws(()=>Growth.summarize({rows:[]}),/could not be read/);
});

test('the panel shows independent action counts without misleading percentages',()=>{
 assert.equal(Growth.percent(10,40),'25%');assert.equal(Growth.percent(3,0),'—');
 const out=Growth.html(report),text=out.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Landing \(public page views\) 160 400/);
 assert.match(text,/Plan previewed 40 100/);
 assert.match(text,/Plan build requests 10 15/);
 assert.match(text,/Plan saved to account 4 4/);
 assert.match(text,/Plan finder used 7 7/);assert.match(text,/Transfer course pages viewed 9 9/);
 assert.match(text,/Sophia 3 5/);assert.match(text,/Other providers 1 1/);assert.match(text,/All providers 4 6/);assert.match(text,/Christian Leaders Institute 0 0/);
 assert.match(text,/Opened in an email app 2 2/);assert.match(text,/Copied 0 1/);
 assert.match(text,/cannot measure conversion rates/);
});

test('homeschool reporting uses fixed-context counts without percent or user attribution',()=>{
 const data={...report,rows:[...report.rows,...[
  row('2026-11-22','landing_view',11),row('2026-11-10','landing_view',8),row('2026-11-22','finder_used',5),row('2026-11-22','plan_built',2),row('2026-11-22','course_saved',3)
 ].map(item=>({...item,context:'homeschool'}))]};
 const text=Growth.html(data).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Homeschool guide page views 11 19 Planner opens from homeschool links 5 5 Plan build requests from homeschool links 2 2 Course finder pages with a candidate save 3 3/);
});

test('the panel is accessible tables, owner-only, and uses no chart library or third-party request',async()=>{
 const out=Growth.html(report);
 assert.equal((out.match(/<caption>/g)||[]).length,7);assert(out.includes('<th scope="col"'));assert(out.includes('<th scope="row">'));assert(!/<canvas|<svg|chart\.js|d3/i.test(out));
 assert.match(html,/<section id="admin-growth"[^>]*\bhidden\b/);assert.match(html,/<script src="admin-growth\.js" defer><\/script>/);
 assert(!/https?:\/\//.test(source.replace(/^\/\*[\s\S]*?\*\//,'')),'No external requests');
 // Owner access is decided by the server: 401/403 keeps the panel hidden, other failures explain themselves.
 for(const [status,hidden] of [[403,true],[401,true],[503,false],[200,false]]){
  const nodes={'admin-growth':{hidden:true},'admin-growth-body':{innerHTML:''},'admin-growth-status':{textContent:''}},requests=[];
  const sandbox={document:{getElementById:id=>nodes[id]},fetch:async(url,options)=>{requests.push([url,options]);return{ok:status===200,status,json:async()=>report};}};
  sandbox.globalThis=sandbox;vm.createContext(sandbox);vm.runInContext(source,sandbox);
  await sandbox.DegreeAdminGrowth.load();
  assert.equal(nodes['admin-growth'].hidden,hidden,String(status));assert.deepEqual(requests.map(([url])=>url),['/api/admin/growth-summary?days=28']);assert.equal(requests[0][1].credentials,'same-origin');
  if(status===200)assert.match(nodes['admin-growth-body'].innerHTML,/Website and plan activity/);if(status===503)assert.match(nodes['admin-growth-status'].textContent,/temporarily unavailable/);
 }
});

test('opt-in request counts appear only once school contact requests or Plan review requests have been used',()=>{
 assert.doesNotMatch(Growth.html(report),/Requests from students/);
 const used={...report,rows:[...report.rows,row('2026-11-22','school_inquiry',2,'submitted'),row('2026-11-01','plan_review_request',3)]};
 const text=Growth.html(used).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/School contact requests sent 2 2/);assert.match(text,/Plan review requests 0 3/);
});

test('estimate and save counters are actions rather than individual conversion rates',()=>{
 const data={...report,rows:[...report.rows,row('2026-11-20','assessment_started',3),row('2026-11-08','assessment_results',2),row('2026-11-20','save_requested',1)]};
 const text=Growth.html(data).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Savings estimates started 3 3 Estimate results shown 0 2/);
 assert.match(text,/Account saves requested 1 1/);
 assert.doesNotMatch(text,/%|exceed|worksheet opened from a plan/);
});

test('recent diagnostics distinguish plan intent from actual display and expose only supported events',()=>{
 const missing=Growth.html(report);
 assert.doesNotMatch(missing,/Estimate and save details/);
 const data={...report,events:['assessment_unavailable','assessment_no_match','assessment_recovered','worksheet_ready','save_failed'].map(event=>({event})),
 rows:[...report.rows,row('2026-11-21','assessment_no_match',3),row('2026-11-22','assessment_recovered',2),
  row('2026-11-02','worksheet_ready',19),row('2026-11-20','save_failed',2),
  {...row('2026-11-22','<img src=x>',4),planId:'private plan',context:'<svg>'}]};
 const text=Growth.html(data).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Worksheets displayed 0 19/);
 assert.match(text,/No matching plan 3 3 Alternatives chosen 2 2 Save errors 2 2/);
 assert.match(text,/Estimate load errors 0 0/);
 assert.doesNotMatch(text,/Save closed|%/);
 assert.doesNotMatch(Growth.html(data),/private plan|<img|<svg/);
 assert.match(Growth.html(data),/href="\/owner.html#marketing\/activity"/);
 assert.throws(()=>Growth.html({...data,methodology:{privateRecordsIncluded:true}}),/could not be read/);
});

test('editorial navigation has a separate context-limited panel with explicit click semantics',()=>{
 const data={...report,rows:[...report.rows,
  {...row('2026-11-22','editorial_planner_clicked',4),context:'article'},
  {...row('2026-11-10','editorial_courses_clicked',2),context:'article'},
  {...row('2026-11-22','editorial_planner_clicked',90),context:'workspace'},
  {...row('2026-11-22','editorial_courses_clicked',80),context:'article',planId:'private-plan'},
  {...row('2026-11-22','editorial_courses_clicked',70),context:'article',detail:'private-detail'}
 ]};
 const text=Growth.html(data).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Article and guide next steps/);
 assert.match(text,/Planner links clicked 4 4 Course browser links clicked 0 2/);
 assert.match(text,/not destination loads, started plans, saved courses or attributed conversions/);
 assert.doesNotMatch(text,/private-plan|private-detail/);
 assert.doesNotMatch(Growth.html(report),/Article and guide next steps/);
});

