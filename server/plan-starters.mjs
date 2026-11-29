import PlanStarter from '../dist/plan-starter.js';

/** Public, versioned starting outlines. Publishing never awards academic review. */
const PREFIX='/api/plan-starters',MAX_BYTES=131072,WINDOW=3600000;
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
const GUIDE=/^ds-guide-/;
class Problem extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new Problem(status,message);};
const sql=(db,text,...values)=>db.prepare(text).bind(...values);
const one=(db,text,...values)=>sql(db,text,...values).first();
const all=async(db,text,...values)=>(await sql(db,text,...values).all()).results||[];
const changed=result=>Number(result?.meta?.changes??result?.changes??0);
const timestamp=env=>typeof env.PLAN_STARTER_NOW==='function'?env.PLAN_STARTER_NOW():Date.now();
const uuid=()=>crypto.randomUUID();
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie, Authorization, oai-authenticated-user-id'}});
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
function only(value,keys){if(!object(value)||Object.keys(value).some(key=>!keys.includes(key)))fail(400,'The request contains unsupported fields.');}
function string(value,label,max=120){if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u001f\u007f]/.test(value))fail(400,'Check '+label+'.');return value.trim();}
function identifier(value){if(typeof value!=='string'||!ID.test(value))fail(400,'Invalid starting-plan ID.');return value;}
function revision(value){if(!Number.isSafeInteger(value)||value<1)fail(400,'Include the current starting-plan revision.');return value;}
function actor(request,env){
 let id;if(env.PORTAL_USER!==undefined)id=env.PORTAL_USER?.id;
 else if(env.PORTAL_AUTH_REQUIRED===true||env.PORTAL_AUTH_REQUIRED==='true')return null;
 else id=request.headers.get('oai-authenticated-user-id');
 if(id===undefined||id===null||id==='')return null;
 if(typeof id!=='string'||id.length>256||id.trim()!==id||/[\u0000-\u001f\u007f]/.test(id)||GUIDE.test(id))fail(401,'Sign in with your student account.');return{id};
}
function protect(request){if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-Community-Request')!=='1')fail(403,'Use the DegreeSteps sharing form.');const site=request.headers.get('sec-fetch-site');if(site&&!['same-origin','none'].includes(site))fail(403,'Cross-origin publishing is not allowed.');}
async function payload(request){
 if((request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'Send application/json.');
 if(Number(request.headers.get('content-length'))>MAX_BYTES)fail(413,'Keep the shared outline under 128 KB.');
 const reader=request.body?.getReader();if(!reader)fail(400,'Include the sharing details.');let size=0,text='';const decoder=new TextDecoder();
 while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_BYTES){await reader.cancel();fail(413,'Keep the shared outline under 128 KB.');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();
 try{const value=JSON.parse(text);if(!object(value))fail(400,'Include sharing details as an object.');return value;}catch(error){if(error instanceof Problem)throw error;fail(400,'The sharing details are not valid JSON.');}
}
function publicSnapshot(value){try{return PlanStarter.normalize(value,{publicSubmission:true});}catch(error){fail(400,error.message||'Check the degree outline.');}}
function alias(value){const result=string(value,'your public display name',40).normalize('NFKC').replace(/\s+/g,' ');if((Array.from(result).length<2||Array.from(result).length>40)||/[@<>]|https?:|[\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(result)||(/^DegreeSteps .* Guide$/i.test(result)||result.toLowerCase().replace(/\s+/g,' ')==='degreesteps research'))fail(400,'Use a public display name without contact details.');return result;}
async function profile(db,user,requested,stamp){
 if(!user)fail(401,'Sign in to share a starting plan.');let record=await one(db,'SELECT id,alias,role FROM community_users WHERE id=?',user.id);
 const name=requested===undefined?(record?.alias?alias(record.alias):null):alias(requested);
 if(!name||name==='Community member')fail(409,'Choose a public display name before sharing.');
 if(!record){await sql(db,"INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,?,'member',?,?) ON CONFLICT(id) DO NOTHING",user.id,name,stamp,stamp).run();record=await one(db,'SELECT id,alias,role FROM community_users WHERE id=?',user.id);}
 if(requested!==undefined&&record.alias!==name){await rate(db,user,'profile',12,stamp);await sql(db,'UPDATE community_users SET alias=?,updated_at=? WHERE id=?',name,stamp,user.id).run();record={...record,alias:name};}
 return record;
}
async function rate(db,user,action,maximum,stamp){const bucket=Math.floor(stamp/WINDOW)*WINDOW,result=await sql(db,`INSERT INTO community_rate_limits(user_id,action,window_start,count) VALUES(?,?,?,1) ON CONFLICT(user_id,action) DO UPDATE SET count=CASE WHEN window_start=excluded.window_start THEN count+1 ELSE 1 END,window_start=excluded.window_start WHERE community_rate_limits.window_start!=excluded.window_start OR community_rate_limits.count<?`,user.id,action,bucket,maximum).run();if(!changed(result))fail(429,'Too many changes. Try again after the hourly limit resets.');}
const canonical=value=>Array.isArray(value)?value.map(canonical):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
async function digest(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))))),byte=>byte.toString(16).padStart(2,'0')).join('');}
function meta(row,user){return{id:row.id,revision:Number(row.revision),schoolId:row.school_id,schoolName:row.school_name,programName:row.program_name,level:row.level,modality:row.modality,catalogYear:row.catalog_year,creditSystem:row.credit_system,totalCredits:Number(row.total_milli/1000),outlinedCredits:Number(row.outlined_milli/1000),unallocatedCredits:Math.max(0,Math.round((row.total_milli/1000-row.outlined_milli/1000)*1000)/1000),requirementCount:Number(row.requirement_count),choiceCount:Number(row.choice_count),openChoiceCount:Number(row.open_choice_count),completeRequirements:Math.abs(row.total_milli/1000-row.outlined_milli/1000)<0.001,author:{alias:row.alias,isYou:row.user_id===user?.id},createdAt:row.created_at,updatedAt:row.updated_at,...(row.parent_json?{parent:JSON.parse(row.parent_json)}:{}),community:true,reviewStatus:'community',hidden:row.hidden_at!==null,hiddenReason:row.hidden_reason||null};}
function detail(row,user,snapshot=row.snapshot_json){const parsed=JSON.parse(snapshot);return{...meta(row,user),snapshot:PlanStarter.normalize(parsed,{publicSubmission:true})};}
function columns(snapshot){return[snapshot.schoolId,snapshot.schoolName,snapshot.programName,snapshot.level,snapshot.modality,snapshot.catalogYear,snapshot.creditSystem,Math.round(snapshot.totalCredits*1000),Math.round(snapshot.requirements.reduce((sum,row)=>sum+row.credits,0)*1000),snapshot.requirements.length,snapshot.choices.length,snapshot.requirements.filter(requirement=>snapshot.choices.filter(choice=>choice.requirementId===requirement.id).reduce((sum,choice)=>sum+choice.credits,0)<requirement.credits-0.001).length];}
function pagination(url){const limit=Number(url.searchParams.get('limit')||20);if(!Number.isInteger(limit)||limit<1||limit>50)fail(400,'Choose 1-50 starting plans per page.');const cursor=url.searchParams.get('cursor');let before=null;if(cursor){try{if(cursor.length>400)throw Error();before=JSON.parse(atob(cursor.replace(/-/g,'+').replace(/_/g,'/')));if(!Array.isArray(before)||before.length!==2||!Number.isSafeInteger(before[0])||before[0]<0||typeof before[1]!=='string'||!ID.test(before[1]))throw Error();}catch{fail(400,'Invalid starting-plan page.');}}return{limit,before};}
function paged(rows,limit,map){const values=rows.slice(0,limit),last=values.at(-1);return{items:values.map(map),cursor:rows.length>limit&&last?btoa(JSON.stringify([last.created_at,last.id])).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):null};}
async function parentRecord(value,env){
 if(value===undefined||value===null)return null;only(value,['id','revision']);const id=identifier(value.id),rev=revision(value.revision);
 const row=await one(env.DB,'SELECT r.starter_id FROM community_plan_starter_revisions r JOIN community_plan_starters s ON s.id=r.starter_id WHERE s.id=? AND r.revision=? AND s.hidden_at IS NULL',id,rev);if(row)return{id,revision:rev,kind:'community'};
 const seeds=typeof env.PLAN_STARTER_SEEDS==='function'?await env.PLAN_STARTER_SEEDS():env.PLAN_STARTER_SEEDS;
 const seed=(Array.isArray(seeds)?seeds:Array.isArray(seeds?.items)?seeds.items:[]).find(seed=>seed.id===id&&seed.revision===rev);
 if(seed){try{PlanStarter.normalize(seed.snapshot);return{id,revision:rev,kind:'seed'};}catch{}}
 fail(400,'The original starting-plan revision is unavailable.');
}
async function selected(db,id){return one(db,'SELECT s.*,u.alias FROM community_plan_starters s JOIN community_users u ON u.id=s.user_id WHERE s.id=?',id);}
async function dispatch(request,env){
 const url=new URL(request.url),path=url.pathname.slice(PREFIX.length).replace(/\/$/,'')||'/',db=env.DB;if(!db)fail(503,'Community starting plans are temporarily unavailable.');const user=actor(request,env),stamp=timestamp(env);
 if(request.method==='GET'&&path==='/'){
  const {limit,before}=pagination(url),where=['s.hidden_at IS NULL'],values=[];
  if(url.searchParams.has('school')){const school=string(url.searchParams.get('school'),'school',120);where.push('(s.school_id=? OR s.school_name=? COLLATE NOCASE)');values.push(school,school);}
  for(const[key,column]of[['modality','s.modality'],['catalog','s.catalog_year'],['level','s.level']])if(url.searchParams.has(key)){where.push(column+'=?');values.push(string(url.searchParams.get(key),key,120));}
  if(url.searchParams.has('q')){const term=string(url.searchParams.get('q'),'search',120).replace(/[\\%_]/g,'\\$&');where.push("(s.school_name LIKE ? ESCAPE '\\' OR s.program_name LIKE ? ESCAPE '\\')");values.push('%'+term+'%','%'+term+'%');}
  if(url.searchParams.get('mine')==='1'){if(!user)fail(401,'Sign in to view your shared plans.');where.push('s.user_id=?');values.push(user.id);}
  if(before){where.push('(s.created_at<? OR(s.created_at=? AND s.id<?))');values.push(before[0],before[0],before[1]);}
  const rows=await all(db,'SELECT s.id,s.user_id,s.revision,s.school_id,s.school_name,s.program_name,s.level,s.modality,s.catalog_year,s.credit_system,s.total_milli,s.outlined_milli,s.requirement_count,s.choice_count,s.open_choice_count,s.parent_json,s.created_at,s.updated_at,s.hidden_at,s.hidden_reason,u.alias FROM community_plan_starters s JOIN community_users u ON u.id=s.user_id WHERE '+where.join(' AND ')+' ORDER BY s.created_at DESC,s.id DESC LIMIT ?',...values,limit+1);return json(paged(rows,limit,row=>meta(row,user)));
 }
 if(request.method==='POST'&&path==='/'){
  protect(request);if(!user)fail(401,'Sign in to share a starting plan.');const body=await payload(request);only(body,['snapshot','consent','alias','parent','requestId']);if(body.consent!==true)fail(400,'Preview the public outline and confirm that you want to share it.');const snapshot=publicSnapshot(body.snapshot),requestId=body.requestId===undefined?null:identifier(body.requestId);
  const previous=requestId?await one(db,'SELECT s.*,u.alias FROM community_plan_starters s JOIN community_users u ON u.id=s.user_id WHERE s.user_id=? AND s.request_id=?',user.id,requestId):null;
  if(previous){const parent=previous.parent_json?JSON.parse(previous.parent_json):null;let matches=!parent&&(body.parent===undefined||body.parent===null);if(parent&&body.parent){only(body.parent,['id','revision']);matches=identifier(body.parent.id)===parent.id&&revision(body.parent.revision)===parent.revision;}if(!matches||previous.request_hash!==await digest({snapshot,parent}))fail(409,'That sharing request was already used for a different outline.');if(previous.hidden_at!==null)fail(409,'That starting plan was withdrawn.');return json({item:detail(previous,user),replayed:true});}
  const parent=await parentRecord(body.parent,env),hash=await digest({snapshot,parent});
  await profile(db,user,body.alias,stamp);await rate(db,user,'publish',12,stamp);const id='starter-'+uuid(),token=uuid(),serialized=JSON.stringify(snapshot);
  const results=await db.batch([sql(db,`INSERT INTO community_plan_starters(id,user_id,revision,snapshot_json,school_id,school_name,program_name,level,modality,catalog_year,credit_system,total_milli,outlined_milli,requirement_count,choice_count,open_choice_count,parent_json,request_id,request_hash,change_token,created_at,updated_at) VALUES(?,?,1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,id,user.id,serialized,...columns(snapshot),parent?JSON.stringify(parent):null,requestId,hash,token,stamp,stamp),sql(db,'INSERT INTO community_plan_starter_revisions(starter_id,revision,snapshot_json,created_at) SELECT id,revision,snapshot_json,? FROM community_plan_starters WHERE id=? AND change_token=?',stamp,id,token)]);
  if(!changed(results[0])){const existing=requestId?await one(db,'SELECT s.*,u.alias FROM community_plan_starters s JOIN community_users u ON u.id=s.user_id WHERE s.user_id=? AND s.request_id=?',user.id,requestId):null;if(!existing||existing.request_hash!==hash||existing.hidden_at!==null)fail(409,'The sharing request changed. Review the current outline before trying again.');return json({item:detail(existing,user),replayed:true});}
  return json({item:detail(await selected(db,id),user)},201);
 }
 if(request.method==='GET'&&path==='/moderation'){
  if(!user)fail(401,'Sign in to review community reports.');const record=await one(db,'SELECT role FROM community_users WHERE id=?',user.id);if(!['owner','moderator'].includes(record?.role))fail(403,'Moderator access is required.');
  const status=url.searchParams.get('status')||'reports';if(!['reports','hidden'].includes(status))fail(400,'Choose reported or hidden starting plans.');const{limit,before}=pagination(url),where=[status==='hidden'?'s.hidden_at IS NOT NULL':"r.status='open'"],values=[];
  if(before){const prefix=status==='hidden'?'s':'r';where.push('('+prefix+'.created_at<? OR('+prefix+'.created_at=? AND '+prefix+'.id<?))');values.push(before[0],before[0],before[1]);}
  if(status==='hidden'){
   const rows=await all(db,'SELECT s.*,u.alias FROM community_plan_starters s JOIN community_users u ON u.id=s.user_id WHERE '+where.join(' AND ')+' ORDER BY s.created_at DESC,s.id DESC LIMIT ?',...values,limit+1);return json(paged(rows,limit,row=>meta(row,user)));
  }
  const rows=await all(db,'SELECT r.*,reporter.alias AS reporter_alias,s.school_name,s.program_name,s.revision,s.hidden_at,s.hidden_reason FROM community_plan_starter_reports r JOIN community_users reporter ON reporter.id=r.user_id JOIN community_plan_starters s ON s.id=r.starter_id WHERE '+where.join(' AND ')+' ORDER BY r.created_at DESC,r.id DESC LIMIT ?',...values,limit+1);
  return json(paged(rows,limit,row=>({id:row.id,starterId:row.starter_id,reason:row.reason,status:row.status,author:{alias:row.reporter_alias},createdAt:row.created_at,updatedAt:row.updated_at,starter:{id:row.starter_id,schoolName:row.school_name,programName:row.program_name,revision:row.revision,hidden:row.hidden_at!==null,hiddenReason:row.hidden_reason||null}})));
 }

 const match=path.match(/^\/([A-Za-z0-9_-]+)(?:\/(reports|moderation))?$/);if(!match)fail(404,'Starting-plan endpoint not found.');const id=identifier(match[1]),action=match[2],row=await selected(db,id);if(!row)fail(404,'Starting plan not found.');
 if(request.method==='GET'&&!action){
  if(row.hidden_at!==null&&row.user_id!==user?.id){const reviewer=user?await one(db,'SELECT role FROM community_users WHERE id=?',user.id):null;if(!['owner','moderator'].includes(reviewer?.role))fail(404,'Starting plan not found.');}const requested=url.searchParams.has('revision')?revision(Number(url.searchParams.get('revision'))):row.revision;const saved=await one(db,'SELECT snapshot_json,created_at FROM community_plan_starter_revisions WHERE starter_id=? AND revision=?',id,requested);if(!saved)fail(404,'That starting-plan revision is unavailable.');const snapshot=publicSnapshot(JSON.parse(saved.snapshot_json)),versionRow={...row,revision:requested,snapshot_json:saved.snapshot_json,updated_at:saved.created_at,...Object.fromEntries(['school_id','school_name','program_name','level','modality','catalog_year','credit_system','total_milli','outlined_milli','requirement_count','choice_count','open_choice_count'].map((key,index)=>[key,columns(snapshot)[index]]))};return json({item:detail(versionRow,user)});
 }
 protect(request);if(!user)fail(401,'Sign in to change a shared starting plan.');const body=await payload(request);
 if(request.method==='POST'&&action==='reports'){
  if(row.hidden_at!==null)fail(404,'Starting plan not found.');only(body,['reason']);const reason=string(body.reason,'the report reason',1000);if(reason.length<3)fail(400,'Explain the issue in at least three characters.');await sql(db,"INSERT INTO community_users(id,alias,role,created_at,updated_at) VALUES(?,'Community member','member',?,?) ON CONFLICT(id) DO NOTHING",user.id,stamp,stamp).run();await rate(db,user,'report',15,stamp);await sql(db,"INSERT INTO community_plan_starter_reports(id,starter_id,user_id,reason,status,created_at,updated_at) VALUES(?,?,?,?,'open',?,?) ON CONFLICT(starter_id,user_id) DO UPDATE SET reason=excluded.reason,status='open',updated_at=excluded.updated_at,reviewed_at=NULL,reviewed_by=NULL",uuid(),id,user.id,reason,stamp,stamp).run();return json({reported:true},201);
 }
 if(request.method==='PATCH'&&action==='moderation'){
  only(body,['hidden','reason','expectedRevision']);if(typeof body.hidden!=='boolean')fail(400,'Choose whether to hide this starting plan.');const note=string(body.reason,'the moderation reason',1000),record=await one(db,'SELECT role FROM community_users WHERE id=?',user.id);if(!['owner','moderator'].includes(record?.role))fail(403,'Moderator access is required.');if(row.hidden_reason==='author')fail(409,'The author withdrew this plan. It must stay private.');const expected=body.expectedRevision===undefined?row.revision:revision(body.expectedRevision);await rate(db,user,'moderation',120,stamp);const token=uuid();const results=await db.batch([sql(db,"UPDATE community_plan_starters SET hidden_at=?,hidden_reason=?,change_token=? WHERE id=? AND revision=? AND (hidden_reason IS NULL OR hidden_reason='moderation')",body.hidden?stamp:null,body.hidden?'moderation':null,token,id,expected),sql(db,"INSERT INTO community_plan_starter_reports(id,starter_id,user_id,reason,status,created_at,updated_at,reviewed_at,reviewed_by) SELECT ?,id,?,?,'reviewed',?,?,?,? FROM community_plan_starters WHERE id=? AND change_token=? ON CONFLICT(starter_id,user_id) DO UPDATE SET reason=excluded.reason,status='reviewed',updated_at=excluded.updated_at,reviewed_at=excluded.reviewed_at,reviewed_by=excluded.reviewed_by",uuid(),user.id,note,stamp,stamp,stamp,user.id,id,token),sql(db,"UPDATE community_plan_starter_reports SET status='reviewed',reviewed_at=?,reviewed_by=? WHERE starter_id=? AND status='open' AND EXISTS(SELECT 1 FROM community_plan_starters WHERE id=? AND change_token=?)",stamp,user.id,id,id,token)]);if(!changed(results[0]))fail(409,'A newer revision was shared. Inspect it before changing visibility.');return json({moderated:true,hidden:body.hidden});
 }
 if(action)fail(404,'Starting-plan endpoint not found.');if(row.user_id!==user.id)fail(403,'Only the author can change this starting plan.');
 if(request.method==='DELETE'){
  only(body,['expectedRevision']);const expected=revision(body.expectedRevision);await rate(db,user,'publish',12,stamp);const result=await sql(db,"UPDATE community_plan_starters SET hidden_at=?,hidden_reason='author',updated_at=? WHERE id=? AND user_id=? AND revision=?",stamp,stamp,id,user.id,expected).run();if(!changed(result))fail(409,'The starting plan changed or was already withdrawn. Reload before trying again.');return json({hidden:true,id,revision:expected});
 }
 if(request.method==='PATCH'){
  only(body,['snapshot','expectedRevision','consent']);if(body.consent!==true)fail(400,'Confirm the public revision before sharing it.');const expected=revision(body.expectedRevision);if(row.hidden_at!==null)fail(409,'This starting plan is withdrawn.');const snapshot=publicSnapshot(body.snapshot);await profile(db,user,undefined,stamp);await rate(db,user,'publish',12,stamp);const token=uuid(),serialized=JSON.stringify(snapshot);
  const results=await db.batch([sql(db,'UPDATE community_plan_starters SET revision=revision+1,snapshot_json=?,school_id=?,school_name=?,program_name=?,level=?,modality=?,catalog_year=?,credit_system=?,total_milli=?,outlined_milli=?,requirement_count=?,choice_count=?,open_choice_count=?,change_token=?,updated_at=? WHERE id=? AND user_id=? AND revision=? AND hidden_at IS NULL',serialized,...columns(snapshot),token,stamp,id,user.id,expected),sql(db,'INSERT INTO community_plan_starter_revisions(starter_id,revision,snapshot_json,created_at) SELECT id,revision,snapshot_json,? FROM community_plan_starters WHERE id=? AND change_token=?',stamp,id,token)]);if(!changed(results[0]))fail(409,'Someone saved a newer revision. Reload before sharing your changes.');return json({item:detail(await selected(db,id),user)});
 }
 fail(405,'This starting-plan action is not supported.');
}
export function isPlanStartersPath(path){return path===PREFIX||path.startsWith(PREFIX+'/');}
export async function handlePlanStarters(request,env,ctx={}){try{if(!isPlanStartersPath(new URL(request.url).pathname))return null;return await dispatch(request,env);}catch(error){if(error instanceof Problem)return json({error:error.message},error.status);console.error('Plan starter API unavailable.');return json({error:'Community starting plans are temporarily unavailable. Your private plan is unchanged.'},503);}}
