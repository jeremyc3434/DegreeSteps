import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrustedDatabase} from '../scripts/d1-snapshot.mjs';
import {readFileSync} from 'node:fs';
import {handleGrowthMetrics,pruneGrowthMetrics,isAutomatedGrowthAgent,isAutomatedGrowthRequest} from './growth-metrics.mjs';

const libraryPlans=Object.keys(JSON.parse(readFileSync(new URL('../dist/data/plan-library-index.json',import.meta.url),'utf8')).plans);

const origin='https://degreesteps.example',plan='liberty-business-residential';let minute=0;
const BROWSER_UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
function fixture(t){
 const sqlite=createTrustedDatabase();t.after(()=>sqlite.close());
 for(const [id,role]of[['owner','owner'],['moderator','moderator'],['member','member']])sqlite.prepare('INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,'Synthetic '+role,role,1,1);
 const DB={prepared:[],bindings:[],prepare(sql){
  DB.prepared.push(sql);const statement=sqlite.prepare(sql);
  return{bind(...values){
   DB.bindings.push(values);
   return{first:async()=>statement.get(...values)||null,all:async()=>({results:statement.all(...values)}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})};
  }};
 }};
 return{sqlite,DB,env:{DB,PORTAL_USER:{id:'owner'},COMMUNITY_ADMIN_EMAIL:'configured@example.com',GROWTH_PLAN_IDS:async()=>new Set(libraryPlans)},now:Date.UTC(2026,10,19)+60000*(++minute)};
}
const request=(path='/api/growth/events',{method='POST',body={event:'landing_view',context:'home'},headers={}}={})=>new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Growth-Request':'1','User-Agent':BROWSER_UA,...headers},...(['GET','HEAD'].includes(method)?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
const count=f=>f.sqlite.prepare('SELECT coalesce(sum(count),0) AS n FROM growth_daily_counts').get().n;
const send=(f,body,options={})=>handleGrowthMetrics(request('/api/growth/events',{body,...options}),f.env,{now:f.now});

test('events aggregate by UTC day, action, coarse page category and known public plan only',async t=>{
 const f=fixture(t);assert.equal((await send(f,{event:'landing_view',context:'home'})).status,204);assert.equal((await send(f,{event:'landing_view',context:'home'})).status,204);
 assert.equal((await send(f,{event:'plan_previewed',context:'degree-plan',planId:plan})).status,204);
 const rows=f.sqlite.prepare('SELECT * FROM growth_daily_counts ORDER BY event').all();assert.equal(rows.length,2);assert.equal(rows[0].count,2);assert.equal(rows[1].plan_id,plan);assert.equal(rows[0].day,'2026-11-19');
 assert.deepEqual(Object.keys(rows[0]),['day','event','context','plan_id','detail','count']);assert(f.DB.prepared.every(sql=>!sql.includes('portal_')&&!sql.includes('template_requests')&&!sql.includes('college_interest')));
});

test('homeschool growth counts are accepted with no cohort-specific plan or event details',async t=>{
 const f=fixture(t);
 for(const event of ['landing_view','finder_used','plan_started','plan_built','course_saved'])assert.equal((await send(f,{event,context:'homeschool'})).status,204);
 for(const attempt of [{event:'plan_built',planId:plan},{event:'course_saved',planId:plan},{event:'provider_click',provider:'Sophia'},{event:'account_plan_saved'}])assert.equal((await send(f,{...attempt,context:'homeschool'})).status,400);
 assert.equal(count(f),5);
 assert(f.sqlite.prepare("SELECT * FROM growth_daily_counts WHERE context='homeschool'").all().every(row=>row.plan_id===''&&row.detail===''));
 assert.throws(()=>f.sqlite.prepare('INSERT INTO growth_daily_counts(day,event,context,plan_id) VALUES(?,?,?,?)').run('2026-11-20','plan_built','homeschool',plan),/CHECK/);
});

test('cross-origin requests, unsupported fields and oversized or untyped payloads cannot store visitor data',async t=>{
 const f=fixture(t);
 for(const [body,headers,status]of[
  [{event:'landing_view',context:'home',email:'student@example.com'},{},400],
  [{event:'landing_view',context:'home',url:'https://example.edu?student=private'},{},400],
  [{event:'course_saved',context:'workspace',planId:'private-student-plan'},{},400],
  [{event:'landing_view',context:'home'},{Origin:'https://outside.example'},403],
  [{event:'landing_view',context:'home'},{'X-Growth-Request':'0'},403],
  [{event:'landing_view',context:'home'},{'Sec-Fetch-Site':'cross-site'},403],
  [{event:'landing_view',context:'home'},{'Content-Type':'text/plain'},415],
  ['x'.repeat(1025),{},413],['{',{},400],
  [{event:'made_up',context:'home'},{},400],
  [{event:'landing_view',context:'private@example.com'},{},400]
 ])assert.equal((await send(f,body,{headers})).status,status);
 assert.equal(count(f),0);assert.equal(f.DB.prepared.length,0);
});

test('privacy signals and the deployment disable switch prevent writes, while unavailable measurement never records a partial event',async t=>{
 const f=fixture(t);
 for(const headers of[{DNT:'1'},{'Sec-GPC':'1'}])assert.equal((await send(f,{event:'landing_view',context:'home'},{headers})).status,204);
 assert.equal((await handleGrowthMetrics(request(),{...f.env,GROWTH_METRICS_DISABLED:'1'},{now:f.now})).status,204);assert.equal(count(f),0);
 assert.equal((await handleGrowthMetrics(request(),{},{now:f.now})).status,503);
 assert.equal(await handleGrowthMetrics(new Request(origin+'/api/portal/session'),f.env),null);
 assert.equal((await handleGrowthMetrics(request('/api/growth/events',{method:'GET'}),f.env)).status,405);
});

test('only a verified owner can read aggregate totals; roles supplied by a student or moderator do not authorize access',async t=>{
 const f=fixture(t);await send(f,{event:'account_plan_saved',context:'workspace'});
 for(const [user,status]of[[null,401],[{id:'member',role:'owner'},403],[{id:'moderator'},403],[{id:'bad;DROP TABLE'},401]]){
  const response=await handleGrowthMetrics(request('/api/admin/growth-summary',{method:'GET'}),{...f.env,PORTAL_USER:user},{now:f.now});assert.equal(response.status,status);
 }
 for(const user of[{id:'owner'},{id:'configured',email:'CONFIGURED@EXAMPLE.COM'}]){
  const response=await handleGrowthMetrics(request('/api/admin/growth-summary?days=7',{method:'GET'}),{...f.env,PORTAL_USER:user},{now:f.now}),data=await response.json();assert.equal(response.status,200);assert.equal(data.events.find(e=>e.event==='account_plan_saved').count,1);assert.equal(data.methodology.uniquePeopleMeasured,false);assert.equal(data.methodology.conversionRateMeasured,false);assert.equal(data.methodology.privateRecordsIncluded,false);assert.equal(data.period.days,7);assert.match(response.headers.get('Cache-Control'),/no-store/);assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
 }
 for(const query of['days=0','days=91','days=1.5','email=private'])assert.equal((await handleGrowthMetrics(request('/api/admin/growth-summary?'+query,{method:'GET'}),f.env,{now:f.now})).status,400);
 assert(f.DB.prepared.every(sql=>!sql.includes('portal_')));
});

test('write limits and count ceilings bound anonymous ingestion without storing a rate-limit identity',async t=>{
 const f=fixture(t),event={event:'course_saved',context:'workspace'};
 for(let i=0;i<1205;i++)assert.equal((await send(f,event)).status,204);
 assert.equal(count(f),1200);
 f.sqlite.prepare('UPDATE growth_daily_counts SET count=1000000').run();f.now+=60000;
 assert.equal((await send(f,event)).status,204);assert.equal(count(f),1000000);
 assert(f.DB.bindings.every(values=>values.every(value=>typeof value==='number'||['2026-11-19','course_saved','workspace',''].includes(value))));
});

test('retention pruning removes only old aggregate rows and leaves current activity and account data intact',async t=>{
 const f=fixture(t);await send(f,{event:'plan_started',context:'workspace'});
 f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,count) VALUES('2026-01-01','landing_view','home','',9)").run();
 assert.equal(await pruneGrowthMetrics(f.env,{now:f.now}),true);assert.equal(await pruneGrowthMetrics(f.env,{now:f.now}),false);assert.equal(count(f),1);assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM community_users').get().n,3);
});

test('plan ids are checked against the public plan library index, not a fixed list, and stay optional',async t=>{
 const f=fixture(t);assert(libraryPlans.length>4);
 const later=libraryPlans.find(id=>!['wgu-catalog-ecceaa488637ac83','liberty-business-residential','liberty-criminal-justice-online','liberty-criminal-justice-residential'].includes(id));
 assert.equal((await send(f,{event:'plan_built',context:'degree-plan',planId:later})).status,204);
 assert.equal((await send(f,{event:'plan_built',context:'workspace'})).status,204);
 for(const planId of['unpublished-private-plan','Bad Plan','x'.repeat(129),7])assert.equal((await send(f,{event:'plan_built',context:'workspace',planId})).status,400);
 assert.deepEqual(f.sqlite.prepare("SELECT plan_id AS planId,count FROM growth_daily_counts WHERE event='plan_built' ORDER BY plan_id").all().map(row=>({...row})),[{planId:'',count:1},{planId:later,count:1}]);
 // Without a readable index the event is still counted, without its plan dimension.
 const g=fixture(t);g.env.GROWTH_PLAN_IDS=async()=>{throw Error('index unavailable');};
 assert.equal((await send(g,{event:'plan_previewed',context:'degree-plan',planId:later})).status,204);assert.deepEqual({...g.sqlite.prepare('SELECT plan_id,detail,count FROM growth_daily_counts').get()},{plan_id:'',detail:'',count:1});
});

test('revenue-feature events: school_inquiry carries only action submitted; plan_review_request carries no detail',async t=>{
 const f=fixture(t);
 assert.equal((await send(f,{event:'school_inquiry',context:'workspace',action:'submitted'})).status,204);
 assert.equal((await send(f,{event:'plan_review_request',context:'article'})).status,204);
 for(const body of[{event:'school_inquiry',context:'workspace'},{event:'school_inquiry',context:'workspace',action:'open'},{event:'school_inquiry',context:'workspace',action:'submitted',email:'jane@example.com'},{event:'plan_review_request',context:'article',action:'submitted'},{event:'plan_review_request',context:'article',provider:'Sophia'}])assert.equal((await send(f,body)).status,400,JSON.stringify(body));
 const rows=f.sqlite.prepare('SELECT event,detail,count FROM growth_daily_counts ORDER BY event').all().map(row=>({...row}));
 assert.deepEqual(rows,[{event:'plan_review_request',detail:'',count:1},{event:'school_inquiry',detail:'submitted',count:1}]);
});

test('funnel v2 events accept only their fixed detail: a provider allowlist for clicks and open/copy for school emails',async t=>{
 const f=fixture(t);
 for(const event of['finder_used','guided_started','guided_results','plan_built','credits_worth_used','share_link_copied'])assert.equal((await send(f,{event,context:'workspace'})).status,204,event);
 assert.equal((await send(f,{event:'transfer_page_view',context:'transfer'})).status,204);
 for(const provider of['Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other'])assert.equal((await send(f,{event:'provider_click',context:'degree-plan',provider})).status,204,provider);
 for(const action of['open','copy'])assert.equal((await send(f,{event:'school_email',context:'workspace',action})).status,204);
 for(const body of[
  {event:'provider_click',context:'workspace'},{event:'provider_click',context:'workspace',provider:'sophia'},{event:'provider_click',context:'workspace',provider:'https://sophia.org/?ref=me'},
  {event:'school_email',context:'workspace'},{event:'school_email',context:'workspace',action:'send'},{event:'school_email',context:'workspace',action:'open',provider:'Sophia'},
  {event:'finder_used',context:'workspace',provider:'Sophia'},{event:'guided_started',context:'workspace',action:'open'},{event:'share_link_copied',context:'workspace',url:'https://degreesteps.com/degree-plans/?q=private'}
 ])assert.equal((await send(f,body)).status,400,JSON.stringify(body));
 const providers=f.sqlite.prepare("SELECT detail FROM growth_daily_counts WHERE event='provider_click' ORDER BY detail").all().map(row=>row.detail);assert.equal(providers.length,8);
 const summary=await (await handleGrowthMetrics(request('/api/admin/growth-summary?days=28',{method:'GET'}),f.env,{now:f.now})).json();
 assert.equal(summary.events.length,46+milestones.length);assert.equal(summary.events.find(row=>row.event==='guided_quiz_started')?.count,0,'the dashboard summary lists the quiz counter');assert.deepEqual(summary.events.slice(-5).map(row=>row.event),['alert_subscribed','alert_unsubscribed','plan_email_requested','plan_email_unsubscribed','membership_paid']);assert.equal(summary.events.find(row=>row.event==='provider_click').count,8);assert.equal(summary.events.find(row=>row.event==='school_email').count,2);
 assert(summary.rows.some(row=>row.event==='school_email'&&row.detail==='copy'));assert.deepEqual(summary.dimensions.schoolEmailActions,['open','copy']);assert.equal(summary.dimensions.providers.length,8);
 // The database itself refuses details outside the fixed lists, even if a caller bypasses validation.
 assert.throws(()=>f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-11-19','school_inquiry','workspace','','jane@example.com',1)").run(),/CHECK/);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-11-19','provider_click','home','','student@example.com',1)").run(),/CHECK/);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-11-19','landing_view','home','Private Plan','',1)").run(),/CHECK/);
});

test('Help me choose has two separate counters: the quiz opening and the start of the deeper questions',async t=>{
 const f=fixture(t);
 assert.equal((await send(f,{event:'guided_quiz_started',context:'workspace'})).status,204);
 assert.equal((await send(f,{event:'guided_started',context:'workspace'})).status,204);
 assert.equal((await send(f,{event:'guided_quiz_started',context:'workspace',action:'open'})).status,400,'no detail is accepted');
 const rows=f.sqlite.prepare("SELECT event,sum(count) AS n FROM growth_daily_counts WHERE event IN ('guided_quiz_started','guided_started') GROUP BY event ORDER BY event").all().map(row=>[row.event,Number(row.n)]);
 assert.deepEqual(rows,[['guided_quiz_started',1],['guided_started',1]]);
});

test('migration 0020 keeps every existing counter and only adds the quiz event to the allowed list',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const at=journal.findIndex(entry=>entry.tag==='0020_guided_quiz_event');assert(at>0);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON');
  for(const entry of journal.slice(0,at))db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
  assert.throws(()=>db.prepare("INSERT INTO growth_daily_counts(day,event,context,count) VALUES('2026-11-25','guided_quiz_started','workspace',1)").run(),/CHECK/,'before 0020 the quiz event is rejected');
  const insert=db.prepare('INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,?)');
  insert.run('2026-11-20','guided_started','workspace','','',6);insert.run('2026-11-21','provider_click','degree-plan','liberty-business-residential','Sophia',3);
  const before=db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all();
  db.exec(readFileSync(new URL('../drizzle/0020_guided_quiz_event.sql',import.meta.url),'utf8'));
  assert.deepEqual(db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all(),before,'every existing counter is kept exactly');
  insert.run('2026-11-26','guided_quiz_started','workspace','','',1);
  assert.throws(()=>insert.run('2026-11-26','not_an_event','workspace','','',1),/CHECK/,'the allowed list still rejects anything else');
 }finally{db.close();}
});

test('migration 0027 preserves prior context and detail counts',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const index=journal.findIndex(entry=>entry.tag==='0027_homeschool_growth_context');assert(index>0);
 const db=new DatabaseSync(':memory:');
 const migrate=entry=>db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
 try{
  db.exec('PRAGMA foreign_keys=ON');
  journal.slice(0,index).forEach(migrate);
  const insert=db.prepare('INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,?)');
  insert.run('2026-12-03','provider_click','degree-plan',plan,'Sophia',3);
  insert.run('2026-12-04','alert_unsubscribed','email',plan,'one-click',2);
  assert.throws(()=>insert.run('2026-12-04','finder_used','homeschool','','',1),/CHECK/);
  const before=db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all();
  migrate(journal[index]);
  assert.deepEqual(db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all(),before);
  insert.run('2026-12-05','finder_used','homeschool','','',1);
  insert.run('2026-12-05','course_saved','homeschool','','',1);
  assert.throws(()=>insert.run('2026-12-05','course_saved','homeschool',plan,'',1),/CHECK/);
 }finally{db.close();}
});

const newEstimates=['assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened'];
const newWorkspace=['worksheet_ready','save_auth_started','save_dismissed','save_failed'];

const milestones=[
    'entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup',
    'signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action',
    'return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b'
];

test('only coarse conversion counters are accepted and included in owner activity',async t=>{
 const f=fixture(t);
 const estimate=['assessment_started','assessment_results','assessment_plan_selected',...newEstimates];
 const save=['account_plan_saved','save_requested','email_link_opened','save_signin_returned',...newWorkspace,...milestones];
 for(const event of [...estimate,...save]){
  assert.equal((await handleGrowthMetrics(request('/api/growth/events',{body:{event,context:'workspace'}}),{...f.env,GROWTH_METRICS_DISABLED:'1'},{now:f.now})).status,204);
  for(const extra of [{planId:plan},{email:'secret@example.invalid'},{action:'copy'},{token:'secret'},{credits:30},{mode:'online'},{detail:'saved'},{provider:'Sophia'},{action:null},{context:'homeschool'},{context:'email'}]){
   assert.equal((await send(f,{event,context:'workspace',...extra})).status,400);
  }
  if(save.includes(event))assert.equal((await send(f,{event,context:'article'})).status,400);
  for(const headers of [{DNT:'1'},{'Sec-GPC':'1'}])assert.equal((await send(f,{event,context:'workspace'},{headers})).status,204);
 }
 assert.equal(count(f),0);
 const sources=['home','degree-plan','article','provider','school','workspace','transfer'];
 for(const event of estimate)for(const context of sources)assert.equal((await send(f,{event,context})).status,204);
 for(const event of save)assert.equal((await send(f,{event,context:'workspace'})).status,204);
 const report=await handleGrowthMetrics(request('/api/admin/growth-summary?days=7',{method:'GET'}),f.env,{now:f.now});
 assert.equal(report.status,200);
 const data=await report.json();
 assert.equal(data.methodology.conversionRateMeasured,false);
 assert.equal(data.methodology.uniquePeopleMeasured,false);
 assert.equal(data.methodology.visitorIdentifiersStored,false);
 assert.match(data.methodology.milestones,/UTC day/);
 assert(data.rows.every(row=>row.planId===''&&row.detail===''));
 for(const event of [...estimate,...save])assert.equal(data.events.find(item=>item.event===event).count,estimate.includes(event)?sources.length:1);
 assert(!f.DB.prepared.some(sql=>/portal_plans|plan_email_requests|business_student_directory/.test(sql)));
});

test('migration 0030 preserves historical growth and constrains anonymous conversion dimensions',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const index=journal.findIndex(entry=>entry.tag==='0030_growth_conversion_events');assert(index>0);
 const db=new DatabaseSync(':memory:');
 const migrate=entry=>db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
 try{
  db.exec('PRAGMA foreign_keys=ON');
  journal.slice(0,index).forEach(migrate);
  const insert=db.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-12-12',?,?,?,?,?)");
  insert.run('plan_email_requested','degree-plan',plan,'sent',9);
  insert.run('plan_built','homeschool','','',2);
  insert.run('alert_unsubscribed','email',plan,'one-click',4);
  assert.throws(()=>insert.run('assessment_started','article','','',1),/CHECK/);
  const before=db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all();
  migrate(journal[index]);
  assert.deepEqual(db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all(),before);
  insert.run('assessment_started','article','','',1);
  insert.run('save_requested','workspace','','',1);
  for(const invalid of [['assessment_started','article',plan,''],['assessment_results','article','','saved'],['assessment_results','homeschool','',''],['assessment_plan_selected','email','',''],['save_requested','workspace',plan,''],['save_signin_returned','home','',''],['email_link_opened','workspace','','open']]){
   assert.throws(()=>insert.run(...invalid,1),/CHECK/);
  }
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('migration 0032 preserves historical activity and limits diagnostic rows to anonymous counts',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const index=journal.findIndex(entry=>entry.tag==='0032_conversion_diagnostics');assert.equal(index,32);
 const db=new DatabaseSync(':memory:');
 const migrate=entry=>db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
 try{
  db.exec('PRAGMA foreign_keys=ON');
  journal.slice(0,index).forEach(migrate);
  const insert=db.prepare('INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,?)');
  const first='2026-12-12',second='2026-12-13';
  for(const row of [
   [first,'provider_click','school',plan,'Sophia',1000000],
   [first,'plan_email_requested','degree-plan',plan,'sent',9],
   [first,'plan_built','homeschool','','',2],
   [second,'alert_unsubscribed','email',plan,'one-click',4],
   [first,'assessment_results','home','','',15],
   [second,'assessment_results','home','','',8],
   [second,'assessment_results','article','','',12],
   [second,'save_signin_returned','workspace','','',2]
  ])insert.run(...row);
  const history=()=>db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event,context,plan_id,detail').all();
  const before=history();
  for(const event of [...newEstimates,...newWorkspace])assert.throws(()=>insert.run(second,event,'workspace','','',1),/CHECK/);
  db.exec('BEGIN');
  migrate(journal[index]);
  db.exec('COMMIT');
  assert.deepEqual(history(),before);
  for(const event of [...newEstimates,...newWorkspace]){
   const context=newWorkspace.includes(event)?'workspace':'article';
   for(const [source,planId,detail] of [[context,plan,''],[context,'','saved'],['email','',''],['homeschool','','']]){
    assert.throws(()=>insert.run(second,event,source,planId,detail,1),/CHECK/);
   }
   if(newWorkspace.includes(event))assert.throws(()=>insert.run(second,event,'home','','',1),/CHECK/);
   insert.run(second,event,context,'','',1);
  }
  assert.equal(history().length,before.length+10);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('migration 0033 preserves anonymous history and restricts milestone counts to the workspace',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const index=journal.findIndex(entry=>entry.tag==='0033_activation_milestones');assert.equal(index,33);
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const migrate=entry=>db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
 db.exec('PRAGMA foreign_keys=ON');
 journal.slice(0,index).forEach(migrate);
 const insert=db.prepare("INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES('2026-12-16',?,?,?,?,?)");
 insert.run('provider_click','school',plan,'Sophia',1000000);
 insert.run('plan_built','homeschool','','',17);
 insert.run('assessment_recovered','home','','',4);
 insert.run('save_signin_returned','workspace','','',3);
 insert.run('account_plan_saved','workspace',plan,'',11);
 const history=()=>db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event,context,plan_id,detail').all();
 const before=history();
 for(const event of milestones)assert.throws(()=>insert.run(event,'workspace','','',1),/CHECK/);
 db.exec('BEGIN');migrate(journal[index]);db.exec('COMMIT');
 assert.deepEqual(history(),before);
 for(const event of milestones){
  for(const dimensions of [['workspace',plan,'',1],['workspace','','open',1],['article','','',1],['homeschool','','',1],['email','','',1],['workspace','','',1000001]]){
   assert.throws(()=>insert.run(event,...dimensions),/CHECK/);
  }
  insert.run(event,'workspace','','',1);
 }
 assert.equal(history().length,before.length+milestones.length);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

const AI_CRAWLERS=[
 'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)',
 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +https://www.anthropic.com)',
 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; https://zhanzhang.toutiao.com/)',
 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_1) AppleWebKit/600.2.5 (KHTML, like Gecko) Version/8.0.2 Safari/600.2.5 (Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)',
 'Mozilla/5.0 (compatible; KeenableBot/1.0; +https://keenable.com/bot)'
];
const SEARCH_CRAWLERS=[
 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/W.X.Y.Z Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
 'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)',
 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
 'Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)'
];
const AUTOMATED_CLIENTS=[
 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36',
 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Playwright/1.49.0',
 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Puppeteer',
 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Chrome-Lighthouse',
 'curl/8.5.0',
 'Wget/1.21.4',
 'python-requests/2.32.3',
 'Go-http-client/1.1',
 'node-fetch/1.0 (+https://github.com/bitinn/node-fetch)',
 'undici',
 'DegreeSteps-Release-Verification/1.0 (+https://degreesteps.com)'
];
const HUMAN_BROWSERS=[
 BROWSER_UA,
 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36',
 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0.0;]',
 'Mozilla/5.0 (Linux; Android 13; CUBOT_NOTE_20) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.51 Safari/537.36',
 'Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80.0.3987.87 Safari/537.36 SE 2.X MetaSr 1.0'
];

test('bot filtering recognizes AI crawlers, search crawlers, headless tools and scripted clients without blocking real browsers',()=>{
 for(const ua of [...AI_CRAWLERS,...SEARCH_CRAWLERS,...AUTOMATED_CLIENTS,'','   ',null,undefined])assert.equal(isAutomatedGrowthAgent(ua),true,String(ua));
 for(const ua of HUMAN_BROWSERS)assert.equal(isAutomatedGrowthAgent(ua),false,ua);
 const human=new Request(origin+'/api/growth/events',{headers:{'User-Agent':BROWSER_UA}});
 assert.equal(isAutomatedGrowthRequest(human),false);
 const missing=new Request(origin+'/api/growth/events');
 assert.equal(isAutomatedGrowthRequest(missing),true);
 const verified=new Request(origin+'/api/growth/events',{headers:{'User-Agent':BROWSER_UA}});
 verified.cf={botManagement:{verifiedBot:true}};
 assert.equal(isAutomatedGrowthRequest(verified),true);
 const unverified=new Request(origin+'/api/growth/events',{headers:{'User-Agent':BROWSER_UA}});
 unverified.cf={botManagement:{verifiedBot:false,score:99}};
 assert.equal(isAutomatedGrowthRequest(unverified),false);
});

test('the growth counter ignores bots, crawlers, missing User-Agent and verified Cloudflare bots with a normal 204 and no D1 write',async t=>{
 const f=fixture(t);
 const post=(headers={},cf)=>{
  const req=request('/api/growth/events',{headers});
  if(cf)req.cf=cf;
  return handleGrowthMetrics(req,f.env,{now:f.now});
 };
 for(const ua of [...AI_CRAWLERS,...SEARCH_CRAWLERS,...AUTOMATED_CLIENTS]){
  const response=await post({'User-Agent':ua});
  assert.equal(response.status,204,ua);assert.equal(await response.text(),'');
 }
 const omitted=new Request(origin+'/api/growth/events',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Growth-Request':'1'},body:JSON.stringify({event:'landing_view',context:'home'})});
 assert.equal((await handleGrowthMetrics(omitted,f.env,{now:f.now})).status,204);
 assert.equal((await post({'User-Agent':''})).status,204);
 assert.equal((await post({'User-Agent':BROWSER_UA},{botManagement:{verifiedBot:true}})).status,204);
 assert.equal((await post({'User-Agent':BROWSER_UA},{botManagement:{verifiedBot:true}})).status,204);
 assert.equal(count(f),0);assert.equal(f.DB.prepared.length,0);
 for(const ua of HUMAN_BROWSERS)assert.equal((await post({'User-Agent':ua})).status,204,ua);
 assert.equal(count(f),HUMAN_BROWSERS.length);
 assert.equal((await post({'User-Agent':BROWSER_UA},{botManagement:{verifiedBot:false}})).status,204);
 assert.equal(count(f),HUMAN_BROWSERS.length+1);
 const sibling=await handleGrowthMetrics(request('/api/growth/events',{body:{event:'plan_started',context:'workspace'},headers:{'User-Agent':'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'}}),f.env,{now:f.now});
 assert.equal(sibling.status,204);assert.equal(count(f),HUMAN_BROWSERS.length+1);
 const summary=await (await handleGrowthMetrics(request('/api/admin/growth-summary?days=7',{method:'GET'}),f.env,{now:f.now})).json();
 assert.match(summary.methodology.limits,/bots, AI crawlers, missing User-Agent/);
});

const editorialEvents=['editorial_planner_clicked','editorial_courses_clicked'];
test('editorial navigation events store only a category, use existing owner reports and reject private dimensions',async t=>{
 const f=fixture(t);
 for(const event of editorialEvents){
  assert.equal((await send(f,{event,context:'article'})).status,204);
  for(const context of ['home','workspace','school','homeschool','degree-plan'])assert.equal((await send(f,{event,context})).status,400);
  for(const extra of [{planId:plan},{planId:''},{provider:'Sophia'},{action:'open'},{url:'/private'},{source:'/blog/synthetic/'},{email:'synthetic@example.invalid'}])assert.equal((await send(f,{event,context:'article',...extra})).status,400);
 }
 const rows=f.sqlite.prepare('SELECT * FROM growth_daily_counts ORDER BY event').all();
 assert.equal(rows.length,2);assert(rows.every(row=>row.context==='article'&&row.plan_id===''&&row.detail===''&&row.count===1));
 const response=await handleGrowthMetrics(request('/api/admin/growth-summary?days=7',{method:'GET'}),f.env,{now:f.now}),summary=await response.json();
 assert.equal(response.status,200);
 for(const event of editorialEvents)assert.equal(summary.events.find(item=>item.event===event).count,1);
 assert.equal(summary.methodology.uniquePeopleMeasured,false);assert.equal(summary.methodology.conversionRateMeasured,false);
 assert(f.DB.prepared.every(sql=>sql.includes('growth_daily_counts')||sql.includes('community_users')));
});
test('editorial navigation events keep browser privacy, bot, origin and disable guards',async t=>{
 const f=fixture(t),body={event:'editorial_planner_clicked',context:'article'};
 for(const headers of [{DNT:'1'},{'Sec-GPC':'1'},{'User-Agent':'Googlebot/2.1'},{'User-Agent':''}])assert.equal((await send(f,body,{headers})).status,204);
 assert.equal((await handleGrowthMetrics(request('/api/growth/events',{body}),{...f.env,GROWTH_METRICS_DISABLED:'1'},{now:f.now})).status,204);
 assert.equal((await send(f,body,{headers:{Origin:'https://outside.example'}})).status,403);
 assert.equal(count(f),0);assert.equal(f.DB.prepared.length,0);
});
test('migration 0039 preserves every historical bucket and enforces dimension-free article clicks in SQL',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {D1_SNAPSHOT_SCHEMA}=await import('../db/d1-snapshot-registry.mjs');
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries;
 const at=journal.findIndex(entry=>entry.tag==='0039_editorial_next_step_events');assert(at>0);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON');
  for(const entry of journal.slice(0,at))db.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
  const insert=()=>db.prepare('INSERT INTO growth_daily_counts(day,event,context,plan_id,detail,count) VALUES(?,?,?,?,?,?)');
  for(const values of [
   ['2026-11-20','provider_click','degree-plan',plan,'Sophia',17],
   ['2026-11-21','plan_started','workspace','','',1000000],
   ['2026-11-22','plan_built','homeschool','','',3],
   ['2026-11-23','alert_unsubscribed','email',plan,'one-click',9],
   ['2026-11-24','membership_paid','membership','','',2],
   ['2026-11-25','account_plan_saved','workspace','','',6]
  ])insert().run(...values);
  const before=db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all();
  const otherSchema=()=>db.prepare("SELECT type,name,sql FROM sqlite_master WHERE tbl_name<>'growth_daily_counts' ORDER BY type,name").all();
  const unchanged=otherSchema();
  assert.throws(()=>insert().run('2026-11-26',editorialEvents[0],'article','','',1),/CHECK/);
  db.exec(readFileSync(new URL('../drizzle/0039_editorial_next_step_events.sql',import.meta.url),'utf8'));
  assert.deepEqual(db.prepare('SELECT * FROM growth_daily_counts ORDER BY day,event').all(),before);
  assert.deepEqual(otherSchema(),unchanged,'no unrelated table, index or trigger changes');
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  for(const event of editorialEvents){
   insert().run('2026-11-27',event,'article','','',1);
   for(const context of ['home','workspace','homeschool'])assert.throws(()=>insert().run('2026-11-27',event,context,'','',1),/CHECK/);
   assert.throws(()=>insert().run('2026-11-27',event,'article',plan,'',1),/CHECK/);
   assert.throws(()=>insert().run('2026-11-27',event,'article','','Sophia',1),/CHECK/);
  }
  const actual=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='growth_daily_counts'").get().sql;
  assert.equal(D1_SNAPSHOT_SCHEMA.find(item=>item.name==='growth_daily_counts'&&item.type==='table').sql,actual,'operator registry stays in parity with the migration');
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
 }finally{db.close();}
});

