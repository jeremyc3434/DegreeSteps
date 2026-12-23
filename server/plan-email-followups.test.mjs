/** Plan-email follow-ups: enqueue only new degree-plan leads, send each step once, honor signed
 *  unsubscribe, and skip staging or a missing Resend key. Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTrustedDatabase} from '../scripts/d1-snapshot.mjs';
import {handlePlanEmail} from './plan-email.mjs';
import {enqueuePlanEmailFollowups,runPlanEmailFollowups,handlePlanEmailFollowups,planEmailFollowupInternals} from './plan-email-followups.mjs';

const origin='https://plans.synthetic.invalid',DAY=86400000,now=Date.UTC(2026,11,10,12);
const migration=readFileSync(new URL('../drizzle/0037_plan_email_followups.sql',import.meta.url),'utf8');

function fixture(t,{resend=true,staging=false,allowSend=false}={}){
  const sqlite=createTrustedDatabase();t.after(()=>sqlite.close());
  sqlite.prepare('INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,?,?,?,?)').run('owner-1','Synthetic owner','owner',1,1);
  const DB={prepare(sql){const statement=sqlite.prepare(sql);return{bind(...values){return{first:async()=>statement.get(...values)||null,all:async()=>({results:statement.all(...values)}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})};}};}};
  const sent=[];
  const env={DB,LEADS_HASH_SALT:'synthetic-plan-email-salt-01',PORTAL_USER:{id:'owner-1'},EMAIL_SITE_ORIGIN:origin,
    PLAN_EMAIL_DATA:async()=>({
      planTitle:id=>id==='wgu-business-management'?'WGU Business Management transfer plan':id==='umpi-yourpace-business'?'UMPI YourPace Business transfer plan':id==='liberty-business-residential'?'Liberty residential business transfer plan':'',
      pageTitle:()=>'',
      pageFor:id=>['wgu-business-management','umpi-yourpace-business','liberty-business-residential'].includes(id)?'/degree-plans/'+id+'/':'',
      followUpFor:async id=>{
        if(id==='wgu-business-management')return{planSlug:id,schoolSlug:'western-governors-university',page:'/degree-plans/'+id+'/',cutoff:'Finish remaining outside courses and send transcripts before WGU evaluates transfer credit for term 1. Official transcripts are due by day 5 of the month before start.',firstCourse:'Introduction to Communication',title:'WGU Business Management transfer plan'};
        if(id==='umpi-yourpace-business')return{planSlug:id,schoolSlug:'university-of-maine-at-presque-isle',page:'/degree-plans/'+id+'/',cutoff:'Send remaining alternative-credit transcripts before the UMPI session cutoff.',firstCourse:'College Writing',title:'UMPI YourPace Business transfer plan'};
        if(id==='liberty-business-residential')return{planSlug:id,schoolSlug:'liberty-university',page:'/degree-plans/'+id+'/',cutoff:'',firstCourse:'BUSI 101',title:'Liberty residential business transfer plan'};
        return null;
      }
    }),
    ...(resend?{RESEND_API_KEY:'re_synthetic_not_a_key',EMAIL_POSTAL_ADDRESS:'1 Synthetic Way, Testville',EMAIL_FETCH:async(url,init)=>{sent.push({url,init,body:JSON.parse(init.body)});return new Response(JSON.stringify({id:'email-'+sent.length}),{status:200,headers:{'Content-Type':'application/json'}});}}:{}),
    ...(staging?{PLAN_EMAIL_FOLLOWUPS_STAGING:true}:{}),
    ...(allowSend?{PLAN_EMAIL_FOLLOWUPS_ALLOW_SEND:'1'}:{})
  };
  return{sqlite,env,sent,followups:()=>sqlite.prepare('SELECT * FROM plan_email_followups ORDER BY step,email').all(),requests:()=>sqlite.prepare('SELECT * FROM plan_email_requests ORDER BY created_at').all()};
}
const post=(body,ip='203.0.113.7')=>new Request(origin+'/api/plan-email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Plan-Email-Request':'1','Sec-Fetch-Site':'same-origin','CF-Connecting-IP':ip},body:JSON.stringify(body)});
const planBody=(extra={})=>({email:'student@example.com',sourcePath:'/degree-plans/wgu-business-management/',planId:'wgu-business-management',consentVersion:'plan-email-v1',...extra});

test('migration 0037 is idempotent and does not seed or rewrite historical leads',t=>{
  assert.match(migration,/CREATE TABLE IF NOT EXISTS `plan_email_followups`/);
  assert.match(migration,/CREATE UNIQUE INDEX IF NOT EXISTS `plan_email_followups_once`/);
  assert.doesNotMatch(migration,/INSERT INTO/);
  const f=fixture(t);
  f.sqlite.exec(migration);
  const columns=f.sqlite.prepare("PRAGMA table_info('plan_email_followups')").all().map(c=>c.name);
  assert.deepEqual(columns,['id','request_id','email','plan_slug','school_slug','step','scheduled_at','status','resend_message_id','sent_at','error_message','created_at','updated_at']);
});

test('new degree-plan emails enqueue day3 and day7 without touching historical rows',async t=>{
  const f=fixture(t);
  f.sqlite.prepare('INSERT INTO plan_email_requests(id,email,source_path,plan_id,plan_title,plan_snapshot_json,reopen_token_hash,unsubscribe_token_hash,consent_version,consent_text,updates_opt_in,send_status,send_error,created_at,unsubscribed_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,?)')
    .run('historical-lead-01','old@example.com','/degree-plans/wgu-business-management/','wgu-business-management','WGU Business Management transfer plan',null,'a'.repeat(64),'b'.repeat(64),'plan-email-v1','DegreeSteps will email this plan and a private link to reopen it. Privacy Policy: https://degreesteps.com/privacy/',0,'sent','',now-30*DAY,now+300*DAY);
  const response=await handlePlanEmail(post(planBody()),f.env,{now});
  assert.equal(response.status,200);
  const rows=f.followups();
  assert.equal(rows.length,2);
  assert.deepEqual(rows.map(row=>row.step).sort(),['day3','day7']);
  assert.equal(rows.every(row=>row.email==='student@example.com'&&row.plan_slug==='wgu-business-management'&&row.status==='pending'),true);
  assert.equal(rows.find(row=>row.step==='day3').scheduled_at,now+3*DAY);
  assert.equal(rows.find(row=>row.step==='day7').scheduled_at,now+7*DAY);
  assert.equal(f.sqlite.prepare("SELECT count(*) n FROM plan_email_followups WHERE email='old@example.com'").get().n,0);
  const again=await enqueuePlanEmailFollowups(f.env,{id:f.requests().find(row=>row.email==='student@example.com').id,email:'student@example.com',planId:'wgu-business-management',sourcePath:'/degree-plans/wgu-business-management/'},now);
  assert.equal(again.enqueued,0);
  assert.equal(f.followups().length,2);
});

test('guide emails do not enqueue follow-ups',async t=>{
  const f=fixture(t);
  f.env.PLAN_EMAIL_DATA=async()=>({planTitle:()=>'',pageTitle:async()=>'Synthetic guide title',followUpFor:async()=>null});
  const response=await handlePlanEmail(post({email:'guide@example.com',sourcePath:'/blog/synthetic-guide/',consentVersion:'plan-email-guide-v1'}),f.env,{now});
  assert.equal(response.status,200);
  assert.equal(f.followups().length,0);
});

test('cron sends each due step once, includes published cutoffs, and List-Unsubscribe headers',async t=>{
  const f=fixture(t);
  await handlePlanEmail(post(planBody()),f.env,{now});
  await handlePlanEmail(post(planBody({email:'umpi@example.com',sourcePath:'/degree-plans/umpi-yourpace-business/',planId:'umpi-yourpace-business'}),'198.51.100.8'),f.env,{now:now+1});
  await handlePlanEmail(post(planBody({email:'liberty@example.com',sourcePath:'/degree-plans/liberty-business-residential/',planId:'liberty-business-residential'}),'198.51.100.9'),f.env,{now:now+2});
  const first=f.sent.length;
  let result=await runPlanEmailFollowups(f.env,now+3*DAY+2);
  assert.equal(result.sent,3);
  const day3=f.sent.slice(first);
  const wgu=day3.find(item=>item.body.to[0]==='student@example.com').body;
  const umpi=day3.find(item=>item.body.to[0]==='umpi@example.com').body;
  const liberty=day3.find(item=>item.body.to[0]==='liberty@example.com').body;
  assert.match(wgu.subject,/Start the first course/);
  assert.match(wgu.text,/day 5 of the month before start/);
  assert.match(wgu.html,/Open my plan/);
  assert.match(umpi.text,/UMPI session cutoff/);
  assert.doesNotMatch(liberty.text+liberty.html,/cutoff|day 5|UMPI session/);
  assert.match(wgu.headers['List-Unsubscribe'],/^<https:\/\/plans\.synthetic\.invalid\/api\/plan-email\/follow-up\/unsubscribe\?token=/);
  assert.equal(wgu.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
  const second=await runPlanEmailFollowups(f.env,now+3*DAY+2);
  assert.equal(second.sent,0);
  assert.equal(f.followups().filter(row=>row.step==='day3'&&row.status==='sent').length,3);
  result=await runPlanEmailFollowups(f.env,now+7*DAY+2);
  assert.equal(result.sent,3);
  const day7=f.sent.at(-1).body;
  assert.match(day7.subject,/Check progress/);
  assert.match(day7.text,/credit-matcher/);
  assert.match(day7.text,/reply to this email/);
  const third=await runPlanEmailFollowups(f.env,now+7*DAY+2);
  assert.equal(third.sent,0);
});

test('signed unsubscribe tokens verify, and GET/POST cancel pending steps',async t=>{
  const f=fixture(t);
  await handlePlanEmail(post(planBody()),f.env,{now});
  const token=await planEmailFollowupInternals.signUnsubscribe(f.env,'student@example.com');
  assert.equal(await planEmailFollowupInternals.readUnsubscribe(f.env,token),'student@example.com');
  assert.equal(await planEmailFollowupInternals.readUnsubscribe(f.env,token.slice(0,-1)+'0'),'');
  assert.equal(await planEmailFollowupInternals.readUnsubscribe(f.env,'not-a-token'),'');
  const path='/api/plan-email/follow-up/unsubscribe?token='+encodeURIComponent(token);
  const confirm=await handlePlanEmailFollowups(new Request(origin+path),f.env,{now});
  assert.equal(confirm.status,200);
  const copy=await confirm.text();
  assert.match(copy,/<form method="post"/);
  assert.equal(f.followups().every(row=>row.status==='pending'),true,'GET changes nothing');
  const one=await handlePlanEmailFollowups(new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'}),f.env,{now:now+10});
  assert.equal(one.status,200);assert.equal(await one.text(),'Unsubscribed');
  assert.equal(f.followups().every(row=>row.status==='unsubscribed'),true);
  const later=await runPlanEmailFollowups(f.env,now+7*DAY);
  assert.equal(later.sent,0);
  const posted=await handlePlanEmailFollowups(new Request(origin+path,{method:'POST'}),f.env,{now:now+20});
  assert.equal(posted.status,200);assert.match(await posted.text(),/unsubscribed/);
});

test('staging and a missing Resend key skip sending and leave due rows pending',async t=>{
  const staging=fixture(t,{staging:true});
  await handlePlanEmail(post(planBody()),staging.env,{now});
  const before=staging.sent.length;
  const skipped=await runPlanEmailFollowups(staging.env,now+3*DAY);
  assert.equal(skipped.deferred,1);assert.equal(staging.sent.length,before);
  assert.equal(staging.followups().every(row=>row.status==='pending'),true);
  const missing=fixture(t,{resend:false});
  await handlePlanEmail(post(planBody()),missing.env,{now});
  const none=await runPlanEmailFollowups(missing.env,now+3*DAY);
  assert.equal(none.deferred,1);
  assert.equal(missing.followups().every(row=>row.status==='pending'),true);
  const allowed=fixture(t,{staging:true,allowSend:true});
  await handlePlanEmail(post(planBody()),allowed.env,{now});
  const sent=await runPlanEmailFollowups(allowed.env,now+3*DAY);
  assert.equal(sent.sent,1);
});

test('owner follow-up summary is read-only and hides from non-owners',async t=>{
  const f=fixture(t);
  await handlePlanEmail(post(planBody()),f.env,{now});
  const owner=await handlePlanEmailFollowups(new Request(origin+'/api/admin/plan-email-followups'),f.env,{now});
  assert.equal(owner.status,200);
  assert.deepEqual((await owner.json()).counts,{pending:2,sent:0,skipped:0,failed:0,unsubscribed:0});
  const denied=await handlePlanEmailFollowups(new Request(origin+'/api/admin/plan-email-followups'),{...f.env,PORTAL_USER:{id:'member-1'}},{now});
  assert.equal(denied.status,403);
});

test('follow-up copy omits a cutoff when published data has none',()=>{
  const mail=planEmailFollowupInternals.message({step:'day3',title:'Liberty residential business transfer plan',planUrl:origin+'/degree-plans/liberty-business-residential/',matcherUrl:origin+'/credit-matcher/',cutoff:'',unsubscribeUrl:origin+'/unsub',postal:'',firstCourse:'BUSI 101'});
  assert.match(mail.text,/start BUSI 101/);
  assert.doesNotMatch(mail.text,/cutoff|day 5|UMPI/);
  const wgu=planEmailFollowupInternals.message({step:'day3',title:'WGU Business Management transfer plan',planUrl:origin+'/degree-plans/wgu-business-management/',matcherUrl:origin+'/credit-matcher/',cutoff:'Finish remaining outside courses and send transcripts before WGU evaluates transfer credit for term 1. Official transcripts are due by day 5 of the month before start.',unsubscribeUrl:origin+'/unsub',postal:'',firstCourse:''});
  assert.match(wgu.text,/day 5 of the month before start/);
});
