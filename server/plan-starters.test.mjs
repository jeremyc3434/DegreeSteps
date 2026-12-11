import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handlePlanStarters,isPlanStartersPath} from './plan-starters.mjs';
import {readDatabaseSnapshot,restoreSnapshot} from '../scripts/d1-snapshot.mjs';

const origin='https://degreesteps.example';
const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
class D1{
 constructor(){this.sqlite=new DatabaseSync(':memory:');this.sqlite.exec('PRAGMA foreign_keys=ON');for(const entry of journal.entries)this.sqlite.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));this.queries=[];}
 prepare(query){this.queries.push(query);assert.doesNotMatch(query,/\b(?:CREATE|ALTER|DROP)\b/i);const prepared=this.sqlite.prepare(query);return{bind:(...values)=>({query,values,first:async()=>prepared.get(...values)||null,all:async()=>({results:prepared.all(...values)}),run:async()=>({meta:{changes:Number(prepared.run(...values).changes)}})})};}
 async batch(statements){if(this.beforeBatch){const callback=this.beforeBatch;this.beforeBatch=null;callback(statements);}this.sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());this.sqlite.exec('COMMIT');return results;}catch(error){this.sqlite.exec('ROLLBACK');throw error;}}
}
function snapshot(overrides={}){return{kind:'degree-plan-starter',version:1,schoolId:'demo',schoolName:'Demo University',programName:'Business BS',catalogYear:'2026-2027',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:'https://college.example.edu/catalog/business',requirements:[{id:'eng-101',code:'ENG 101',title:'English composition',credits:3,section:'General education'},{id:'math',title:'Mathematics requirement',credits:6,section:'General education'}],policies:{externalMaxCredits:{value:90,status:'published',sourceUrl:'https://college.example.edu/transfer'}},choices:[],...overrides};}
function fixture(t,overrides={}){
 const DB=new D1(),env={DB,PLAN_STARTER_NOW:()=>1795968000000,...overrides};t.after(()=>DB.sqlite.close());
 async function call(path='',{method='GET',user,body,headers={},...extra}={}){const h={...headers};if(user)h['oai-authenticated-user-id']=user;if(method!=='GET'){if(!Object.hasOwn(h,'Origin'))h.Origin=origin;if(!Object.hasOwn(h,'X-Community-Request'))h['X-Community-Request']='1';h['Content-Type']=h['Content-Type']||'application/json';}const response=await handlePlanStarters(new Request(origin+'/api/plan-starters'+path,{method,headers:h,...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)}),...extra}),env,{});return{response,status:response?.status,body:response?await response.json():null};}
 async function create(user='alice',overrides={}){const r=await call('',{method:'POST',user,body:{snapshot:snapshot(),consent:true,alias:'Alice Learner',...overrides}});assert.equal(r.status,201,JSON.stringify(r.body));return r.body.item;}
 return{DB,env,call,create};
}

test('anonymous discovery does not create members, select entire snapshots, or imply academic approval',async t=>{
 const f=fixture(t);assert(isPlanStartersPath('/api/plan-starters'));assert(!isPlanStartersPath('/api/plan-starters-malicious'));
 const list=await f.call();assert.equal(list.status,200);assert.deepEqual(list.body,{items:[],cursor:null});assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,0);assert.match(list.response.headers.get('cache-control'),/no-store/);
 const item=await f.create();assert.equal(item.reviewStatus,'community');assert.equal(item.choiceCount,0);assert.equal(item.openChoiceCount,2);assert.equal(item.outlinedCredits,9);assert.equal(item.unallocatedCredits,111);assert.equal(item.completeRequirements,false);assert.equal(item.snapshot.policies.externalMaxCredits.status,'proposed');
 const publicList=await f.call();const publicItem=publicList.body.items[0];assert.equal(Object.hasOwn(publicItem,'snapshot'),false);assert.deepEqual(publicItem.author,{alias:'Alice Learner',isYou:false});assert(!JSON.stringify(publicItem).includes('alice"'));assert(!f.DB.queries.filter(query=>query.includes('ORDER BY s.created_at')).some(query=>query.includes('snapshot_json')));
});

test('authentication, exact origin, trusted identity and privacy structure are enforced before publishing',async t=>{
 const f=fixture(t);assert.equal((await f.call('',{method:'POST',body:{snapshot:snapshot(),consent:true,alias:'Student'}})).status,401);
 for(const headers of[{Origin:'https://attacker.example'},{'X-Community-Request':''},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await f.call('',{method:'POST',user:'alice',headers,body:{snapshot:snapshot(),consent:true,alias:'Student'}})).status,403);
 const secure=fixture(t,{PORTAL_AUTH_REQUIRED:true});assert.equal((await secure.call('',{method:'POST',user:'forged',body:{snapshot:snapshot(),consent:true,alias:'Student'}})).status,401);
 secure.env.PORTAL_USER={id:'trusted-user',email:'private@example.edu'};const actual=await secure.create('forged');assert.equal(actual.author.isYou,true);assert.equal(secure.DB.sqlite.prepare('SELECT user_id FROM community_plan_starters').get().user_id,'trusted-user');assert(!JSON.stringify(actual).includes('private@example.edu'));
 for(const bad of[{...snapshot(),transcript:[]},{...snapshot(),choices:[{requirementId:'eng-101',provider:'Sophia',code:'ENG1',title:'Writing',credits:3,creditSystem:'semester',sourceUrl:'https://provider.example/course',creditOrigin:'alternative',status:'confirmed'}]}])assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:bad,consent:true,alias:'Student'}})).status,400);
 assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true,alias:'Student',role:'owner'}})).status,400);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,0);
});

test('create requires explicit consent and a separate public alias and preserves existing roles',async t=>{
 const f=fixture(t);assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),alias:'Student'}})).status,400);assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true}})).status,409);
 for(const name of['a@b.example','DegreeSteps Planning Guide','DegreeSteps Research','ＤｅｇｒｅｅＳｔｅｐｓ Research','ﬃ'.repeat(14),'<script>'])assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true,alias:name}})).status,400);
 f.DB.sqlite.prepare("INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES('alice','Existing Alias','moderator',1,1)").run();f.DB.sqlite.prepare("UPDATE community_users SET alias='DegreeSteps Research' WHERE id='alice'").run();assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true}})).status,400);const item=await f.create('alice',{alias:'New Alias'});assert.equal(item.author.alias,'New Alias');assert.equal(f.DB.sqlite.prepare("SELECT role FROM community_users WHERE id='alice'").get().role,'moderator');
});

test('private copies publish independent immutable revisions; stale or unauthorized edits cannot insert revisions',async t=>{
 const f=fixture(t),item=await f.create();
 const firstSnapshot=structuredClone(item.snapshot),next=snapshot({programName:'Updated Business BS'});
 assert.equal((await f.call('/'+item.id,{method:'PATCH',user:'bob',body:{snapshot:next,expectedRevision:1,consent:true}})).status,403);
 const update=await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:next,expectedRevision:1,consent:true}});assert.equal(update.status,200,JSON.stringify(update.body));assert.equal(update.body.item.revision,2);
 const stale=await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot({programName:'Lost update'}),expectedRevision:1,consent:true}});assert.equal(stale.status,409);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,2);
 const old=await f.call('/'+item.id+'?revision=1');assert.equal(old.body.item.revision,1);assert.equal(old.body.item.programName,'Business BS');assert.deepEqual(old.body.item.snapshot,firstSnapshot);
 assert.equal((await f.call('/'+item.id)).body.item.programName,'Updated Business BS');
});

test('idempotency keys prevent duplicate shares and remain valid after later edits',async t=>{
 const f=fixture(t),request={snapshot:snapshot(),consent:true,alias:'Alice Learner',requestId:'share-once'};
 const first=await f.call('',{method:'POST',user:'alice',body:request});assert.equal(first.status,201,JSON.stringify(first.body));
 const repeated=await f.call('',{method:'POST',user:'alice',body:request});assert.equal(repeated.status,200);assert.equal(repeated.body.item.id,first.body.item.id);assert.equal(repeated.body.replayed,true);
 assert.equal((await f.call('',{method:'POST',user:'alice',body:{...request,snapshot:snapshot({programName:'Other degree'})}})).status,409);
 const update=await f.call('/'+first.body.item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot({programName:'Revision two'}),consent:true,expectedRevision:1}});assert.equal(update.status,200);
 const afterEdit=await f.call('',{method:'POST',user:'alice',body:request});assert.equal(afterEdit.status,200);assert.equal(afterEdit.body.item.revision,2);
 assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,1);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,2);
});

test('a competing revision between read and commit cannot publish a phantom revision',async t=>{
 const f=fixture(t),item=await f.create();
 f.DB.beforeBatch=()=>{
  f.DB.sqlite.prepare("UPDATE community_plan_starters SET revision=2,change_token='another-editor',updated_at=2 WHERE id=?").run(item.id);
  f.DB.sqlite.prepare('INSERT INTO community_plan_starter_revisions(starter_id,revision,snapshot_json,created_at) VALUES(?,2,?,2)').run(item.id,JSON.stringify(item.snapshot));
 };
 const raced=await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot({programName:'Would overwrite another revision'}),expectedRevision:1,consent:true}});
 assert.equal(raced.status,409);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,2);assert.equal((await f.call('/'+item.id)).body.item.snapshot.programName,'Business BS');
});

test('concurrent retries with the same creation key return the first committed public outline',async t=>{
 const f=fixture(t);
 f.DB.beforeBatch=statements=>{
  const values=[...statements[0].values];values[0]='starter-competing-request';
  f.DB.sqlite.prepare(statements[0].query).run(...values);
  f.DB.sqlite.prepare('INSERT INTO community_plan_starter_revisions(starter_id,revision,snapshot_json,created_at) VALUES(?,1,?,1)').run(values[0],values[2]);
 };
 const result=await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true,alias:'Alice Learner',requestId:'concurrent-key'}});
 assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.replayed,true);assert.equal(result.body.item.id,'starter-competing-request');assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starters').get().n,1);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,1);
});

test('fork attribution resolves exact public revisions or trusted editorial seeds only',async t=>{
 const f=fixture(t),parent=await f.create();const child=await f.create('bob',{alias:'Bob Learner',parent:{id:parent.id,revision:1}});assert.deepEqual(child.parent,{id:parent.id,revision:1,kind:'community'});
 f.env.PLAN_STARTER_SEEDS=[{id:'campus-seed',revision:3,snapshot:snapshot()}];const seeded=await f.create('carol',{alias:'Carol Learner',parent:{id:'campus-seed',revision:3}});assert.deepEqual(seeded.parent,{id:'campus-seed',revision:3,kind:'seed'});
 for(const p of[{id:'unknown-parent',revision:1},{id:'campus-seed',revision:2},{id:parent.id,revision:99}])assert.equal((await f.call('',{method:'POST',user:'alice',body:{snapshot:snapshot(),consent:true,parent:p}})).status,400);
});

test('an idempotent fork retry remains valid after its original source is withdrawn',async t=>{
 const f=fixture(t),parent=await f.create(),body={snapshot:snapshot(),consent:true,alias:'Bob Learner',parent:{id:parent.id,revision:1},requestId:'fork-once'};
 const created=await f.call('',{method:'POST',user:'bob',body});assert.equal(created.status,201);assert.equal((await f.call('/'+parent.id,{method:'DELETE',user:'alice',body:{expectedRevision:1}})).status,200);
 const repeated=await f.call('',{method:'POST',user:'bob',body});assert.equal(repeated.status,200);assert.equal(repeated.body.item.id,created.body.item.id);assert.equal(repeated.body.replayed,true);
 assert.equal((await f.call('',{method:'POST',user:'bob',body:{...body,requestId:'new-fork'}})).status,400,'A new fork cannot use a withdrawn public source');
});

test('list filters and cursor pagination are stable and search treats SQL wildcard characters literally',async t=>{
 const f=fixture(t);for(let i=0;i<3;i++)await f.create('alice',{snapshot:snapshot({programName:i===0?'Business100%':'Business'+i})});
 const page=await f.call('?limit=2&school=demo&modality=campus&catalog=2026-2027');assert.equal(page.body.items.length,2);assert.ok(page.body.cursor);
 const next=await f.call('?limit=2&cursor='+encodeURIComponent(page.body.cursor));assert.equal(next.body.items.length,1);assert.ok(!page.body.items.some(a=>a.id===next.body.items[0].id));
 assert.equal((await f.call('?q=100%25')).body.items.length,1);assert.equal((await f.call('?q=Business&school=demo%20university&level=bachelor')).body.items.length,3);assert.equal((await f.call('?school=Demo%20University&level=master')).body.items.length,0);assert.equal((await f.call('?modality=online')).body.items.length,0);assert.equal((await f.call('?mine=1')).status,401);assert.equal((await f.call('?mine=1',{user:'bob'})).body.items.length,0);
 for(const q of['?limit=51','?limit=-1','?cursor=not-json'])assert.equal((await f.call(q)).status,400);
});

test('choice summaries count open requirements, not raw course rows',async t=>{
 const f=fixture(t),choice=(code,credits)=>({requirementId:'math',provider:'Provider',code,title:code,credits,creditSystem:'semester',sourceUrl:'https://provider.example.edu/'+code,creditOrigin:'alternative',status:'proposed'});
 const item=await f.create('alice',{snapshot:snapshot({choices:[choice('MATH1',3),choice('MATH2',3)]})});assert.equal(item.choiceCount,2);assert.equal(item.openChoiceCount,1);
});

test('withdrawal hides every public revision and a student cannot restore moderator-hidden content',async t=>{
 const f=fixture(t),item=await f.create();assert.equal((await f.call('/'+item.id,{method:'DELETE',user:'bob',body:{expectedRevision:1}})).status,403);assert.equal((await f.call('/'+item.id,{method:'DELETE',user:'alice',body:{expectedRevision:2}})).status,409);
 assert.equal((await f.call('/'+item.id,{method:'DELETE',user:'alice',body:{expectedRevision:1}})).status,200);assert.equal((await f.call('/'+item.id)).status,404);assert.equal((await f.call('/'+item.id+'?revision=1')).status,404);assert.equal((await f.call()).body.items.length,0);
 assert.equal((await f.call('/'+item.id,{user:'alice'})).body.item.hidden,true);assert.equal((await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot(),expectedRevision:1,consent:true}})).status,409);
});

test('an author withdrawal cannot be reversed by moderation, including withdrawal while already moderator-hidden',async t=>{
 const f=fixture(t),item=await f.create();f.DB.sqlite.prepare("INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES('mod','Moderator','moderator',1,1)").run();
 assert.equal((await f.call('/'+item.id+'/moderation',{method:'PATCH',user:'mod',body:{hidden:true,reason:'Reviewing a reported requirement.',expectedRevision:1}})).status,200);
 assert.equal((await f.call('/'+item.id,{method:'DELETE',user:'alice',body:{expectedRevision:1}})).status,200);assert.equal((await f.call('/'+item.id,{user:'mod'})).body.item.hiddenReason,'author');
 for(const hidden of[false,true])assert.equal((await f.call('/'+item.id+'/moderation',{method:'PATCH',user:'mod',body:{hidden,reason:'A moderator must not reverse consent.',expectedRevision:1}})).status,409);
 assert.equal((await f.call('/'+item.id)).status,404);
});

test('a reserved alias inherited from another profile flow cannot publish a new revision',async t=>{
 const f=fixture(t),item=await f.create();f.DB.sqlite.prepare("UPDATE community_users SET alias='DegreeSteps Research' WHERE id='alice'").run();
 assert.equal((await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot(),expectedRevision:1,consent:true}})).status,400);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,1);
 assert.equal((await f.call('/'+item.id,{method:'DELETE',user:'alice',body:{expectedRevision:1}})).status,200,'Withdrawing personal content remains available');
});

test('reports and moderation reuse private member roles and never grant academic verification',async t=>{
 const f=fixture(t),item=await f.create();f.DB.sqlite.prepare("INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES('bob','Bob Learner','member',1,1),('mod','Moderator','moderator',1,1)").run();
 const report=await f.call('/'+item.id+'/reports',{method:'POST',user:'bob',body:{reason:'This degree has outdated requirements.'}});assert.equal(report.status,201,JSON.stringify(report.body));
 assert.equal((await f.call('/moderation')).status,401);assert.equal((await f.call('/moderation',{user:'bob'})).status,403);const queue=await f.call('/moderation',{user:'mod'});assert.equal(queue.body.items.length,1);assert(!JSON.stringify(queue.body).includes('user_id'));
 const hidden=await f.call('/'+item.id+'/moderation',{method:'PATCH',user:'mod',body:{hidden:true,reason:'Review the outdated requirements.'}});assert.equal(hidden.status,200);assert.equal((await f.call('/'+item.id)).status,404);assert.equal((await f.call('/moderation',{user:'mod'})).body.items.length,0);
 assert.equal((await f.call('/'+item.id,{user:'bob'})).status,404);assert.equal((await f.call('/'+item.id,{user:'mod'})).body.item.hidden,true);assert.equal((await f.call('/moderation?status=hidden',{user:'mod'})).body.items.length,1);assert.equal((await f.call('/moderation?status=invalid',{user:'mod'})).status,400);
 const restored=await f.call('/'+item.id+'/moderation',{method:'PATCH',user:'mod',body:{hidden:false,reason:'Corrected evidence can be reviewed separately.'}});assert.equal(restored.status,200);assert.equal((await f.call('/'+item.id)).body.item.reviewStatus,'community');
});

test('moderation of an obsolete revision cannot hide a newer plan or close its open reports',async t=>{
 const f=fixture(t),item=await f.create();f.DB.sqlite.prepare("INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES('mod','Moderator','moderator',1,1)").run();
 assert.equal((await f.call('/'+item.id+'/reports',{method:'POST',user:'new-reporter',body:{reason:'Check this requirement.'}})).status,201,'Private reports do not require publishing a public alias');
 assert.equal((await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:snapshot({programName:'Updated version'}),expectedRevision:1,consent:true}})).status,200);
 const stale=await f.call('/'+item.id+'/moderation',{method:'PATCH',user:'mod',body:{hidden:true,reason:'Reviewed the earlier version.',expectedRevision:1}});assert.equal(stale.status,409);assert.equal((await f.call('/'+item.id)).body.item.hidden,false);assert.equal(f.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM community_plan_starter_reports WHERE status='open'").get().n,1);
});

test('database failures expose no stored payload, SQL text or identity in responses or logs',async t=>{
 const f=fixture(t),logs=[],original=console.error;console.error=(...args)=>logs.push(args.join(' '));
 try{f.env.DB={prepare(){throw Error('PRIVATE STUDENT alice@example.edu SELECT snapshot_json');}};const result=await f.call();assert.equal(result.status,503);assert(!JSON.stringify(result.body).includes('PRIVATE STUDENT'));assert(!logs.join(' ').includes('alice@example.edu'));assert(!logs.join(' ').includes('SELECT'));}finally{console.error=original;}
});

test('oversized and malformed bodies do not create public or private records; migration preserves existing members',async t=>{
 const f=fixture(t);assert.equal((await f.call('',{method:'POST',user:'alice',headers:{'Content-Type':'text/plain'},body:'{}'})).status,415);assert.equal((await f.call('',{method:'POST',user:'alice',body:'{bad'})).status,400);
 assert.equal((await f.call('',{method:'POST',user:'alice',body:' '.repeat(131073)})).status,413);assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,0);
 await f.create();f.DB.sqlite.exec(readFileSync(new URL('../drizzle/0024_community_plan_starters.sql',import.meta.url),'utf8'));assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM community_users').get().n,1);assert.equal(f.DB.sqlite.prepare('PRAGMA foreign_key_check').all().length,0);
});

test('operator backup restores fractional credit snapshots, public revisions and original authors without dropping tables',async t=>{
 const f=fixture(t),source=snapshot({totalCredits:120.5,requirements:[{id:'course',title:'Fractional requirement',credits:3.5,section:'Major'}]});
 const item=await f.create('alice',{snapshot:source});assert.equal(item.totalCredits,120.5);assert.equal(item.outlinedCredits,3.5);assert.equal(item.unallocatedCredits,117);
 const update=await f.call('/'+item.id,{method:'PATCH',user:'alice',body:{snapshot:{...source,programName:'Updated fractional outline'},consent:true,expectedRevision:1}});assert.equal(update.status,200);
 const exported=readDatabaseSnapshot(f.DB.sqlite,{sourceOrigin:origin}),restored=restoreSnapshot(exported);t.after(()=>restored.database.close());
 assert.equal(restored.report.tableCount,71);assert.equal(restored.report.foreignKeyViolations,0);assert.equal(restored.database.prepare('SELECT COUNT(*) AS n FROM community_plan_starter_revisions').get().n,2);
 assert.equal(JSON.parse(restored.database.prepare('SELECT snapshot_json FROM community_plan_starter_revisions WHERE starter_id=? AND revision=1').get(item.id).snapshot_json).requirements[0].credits,3.5);
 assert.equal(restored.database.prepare('SELECT total_milli FROM community_plan_starters WHERE id=?').get(item.id).total_milli,120500);assert.equal(restored.database.prepare("SELECT alias FROM community_users WHERE id='alice'").get().alias,'Alice Learner');
});
