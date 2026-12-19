/** Private Social Growth Engine and public UTM attribution. Owner routes stay behind the console guard. */
import {platformCredentialStatus,publishSocialPost,fetchSocialMetrics} from './social-publishers.mjs';

const PLATFORMS=['x','instagram','tiktok','linkedin'];
const PILLARS=['plan_breakdown','transfer_hack','myth_bust','interactive_hook','doctorate_fast_track'];
const STATUSES=['draft','scheduled','publishing','published','failed'];
const EVENTS=['visit','plan_view','email_capture','plan_save','signup','course_help_start'];
const ORIGIN='https://degreesteps.com';
const PATH=/^\/[A-Za-z0-9._~!$&'()*+,;=:@\/-]{0,240}$/;
const TOKEN=/^[A-Za-z0-9._:-]{8,128}$/;
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;
const encoder=new TextEncoder();
const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
const first=(db,sql,...values)=>stmt(db,sql,...values).first();
const all=async(db,sql,...values)=>(await stmt(db,sql,...values).all()).results||[];
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});

function iso(ms){return new Date(ms).toISOString();}
function money(n){return '$'+Math.round(Number(n)||0).toLocaleString('en-US');}
function clip(value,max){const text=String(value||'').replace(/\s+/g,' ').trim();return text.length<=max?text:text.slice(0,max-1).trimEnd()+'…';}

export function buildTrackedUrl({platform,pillar,postId,targetPath,origin=ORIGIN}){
  const path=String(targetPath||'/');
  const url=new URL(path.startsWith('http')?path:origin+(path.startsWith('/')?path:'/'+path));
  url.searchParams.set('utm_source',platform);
  url.searchParams.set('utm_medium','social');
  url.searchParams.set('utm_campaign',pillar);
  url.searchParams.set('utm_content',postId);
  return url.href;
}

async function sha256(value){
  const hash=await crypto.subtle.digest('SHA-256',encoder.encode(value));
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function catalog(env){
  if(typeof env.SOCIAL_PUBLIC_DATA==='function')return env.SOCIAL_PUBLIC_DATA();
  if(env.SOCIAL_PUBLIC_DATA&&typeof env.SOCIAL_PUBLIC_DATA==='object')return env.SOCIAL_PUBLIC_DATA;
  return{plans:[],doctoral:[],transfers:[]};
}

function publishedPlans(data){
  return (data?.plans||[]).filter(plan=>plan&&plan.page&&plan.school&&plan.title&&Number(plan.total)>0&&Number(plan.outside)>=0);
}

export function generateSocialBatch(data,{now=Date.now(),platforms=PLATFORMS}={}){
  const plans=publishedPlans(data);
  if(!plans.length)throw Object.assign(Error('Published degree-plan data is unavailable, so posts cannot be generated.'),{status:503});
  const doctoral=(data?.doctoral||[]).filter(item=>item?.id&&item?.school&&item?.title);
  const transfers=(data?.transfers||[]).filter(item=>item?.path&&item?.title);
  const ranked=[...plans].sort((a,b)=>(b.savings?.min||0)-(a.savings?.min||0)||a.school.localeCompare(b.school));
  const items=[];
  const day=86400000;
  for(let i=0;i<7;i++){
    const platform=platforms[i%platforms.length];
    const pillar=PILLARS[i%PILLARS.length];
    const plan=ranked[i%ranked.length];
    const id='sp-'+iso(now).slice(0,10).replaceAll('-','')+'-'+platform+'-'+pillar.slice(0,8)+'-'+String(i+1);
    let title='',body='',targetPath=plan.page;
    if(pillar==='plan_breakdown'){
      title=clip(plan.school+' '+plan.title+' credit split',120);
      body=plan.school+' '+plan.title+': '+plan.total+' credits, with '+plan.outside+' outside the university and '+plan.university+' at the university. Open the researched plan before you pay for a course.';
    }else if(pillar==='transfer_hack'){
      const transfer=transfers[i%Math.max(transfers.length,1)];
      title=clip((transfer?.title||plan.title)+' transfer check',120);
      if(transfer){targetPath=transfer.path;body=transfer.title+' is listed on DegreeSteps with the receiving-school notes students actually need. Confirm the match on the course page before you enroll.';}
      else body=plan.school+' lists '+plan.outside+' outside credits on this researched path. Check the exact plan page before you treat a provider course as transferable.';
    }else if(pillar==='myth_bust'){
      title='A transfer limit is not a personal evaluation';
      body='Myth: a published transfer maximum means every outside course will post. Reality: '+plan.school+' still evaluates the exact '+plan.title+' path. This plan currently shows '+plan.outside+' outside credits and '+plan.university+' university credits.';
    }else if(pillar==='interactive_hook'){
      title='Would this credit split change your next course?';
      body='Quick check: '+plan.school+' '+plan.title+' is '+plan.outside+' outside / '+plan.university+' university credits out of '+plan.total+'. If that split is new to you, open the plan and compare it with the courses you already have.';
    }else{
      const doc=doctoral[i%Math.max(doctoral.length,1)];
      if(doc){
        targetPath='/doctorates/'+doc.id+'/';
        const months=doc.estimate?.fastest?.months||doc.estimate?.typicalRange?.monthsLow;
        title=clip(doc.school+' '+doc.title+' timeline',120);
        body=doc.school+' '+doc.title+(months?': a documented fast pace is '+months+' months.':'')+' Read the catalog-backed doctorate page before you treat a faster finish as guaranteed.';
      }else{
        body=plan.school+' '+plan.title+' is a researched undergraduate path, not a doctorate shortcut. Open the plan for the published credit split.';
      }
    }
    if(plan.savings?.min>0&&pillar==='plan_breakdown')body+=' Published planning savings on this path start around '+money(plan.savings.min)+'.';
    body=clip(body, platform==='x'?240:900);
    const scheduled=new Date(now+(i+1)*day);scheduled.setUTCHours(15,0,0,0);
    items.push({id,platform,pillar,title,body,mediaUrl:null,targetPath,utmCampaign:pillar,utmContent:id,trackedUrl:buildTrackedUrl({platform,pillar,postId:id,targetPath}),status:'draft',scheduledFor:scheduled.toISOString()});
  }
  return items;
}

async function ensureAccounts(db,now){
  for(const platform of PLATFORMS){
    await stmt(db,'INSERT INTO social_accounts(id,platform,handle,display_name,profile_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(platform) DO NOTHING','acct-'+platform,platform,'degreesteps','DegreeSteps',null,'disconnected',now,now).run();
  }
}

function accountView(row,creds){
  const configured=creds[row.platform]?.configured===true;
  return{id:row.id,platform:row.platform,handle:row.handle,displayName:row.display_name,profileUrl:row.profile_url,status:configured?(row.status==='disconnected'?'connected':row.status):'disconnected',credentialsConfigured:configured,credentialMode:creds[row.platform]?.mode||null,secrets:creds[row.platform]?.secrets||[],lastPublishedAt:row.last_published_at,lastSyncedAt:row.last_synced_at,lastError:row.last_error,updatedAt:row.updated_at};
}
function postView(row){
  return{id:row.id,platform:row.platform,pillar:row.pillar,title:row.title,body:row.body,mediaUrl:row.media_url,targetPath:row.target_path,utmCampaign:row.utm_campaign,utmContent:row.utm_content,trackedUrl:row.tracked_url,status:row.status,scheduledFor:row.scheduled_for,publishedAt:row.published_at,externalPostId:row.external_post_id,externalPostUrl:row.external_post_url,lastError:row.last_error,createdAt:row.created_at,updatedAt:row.updated_at};
}

async function latestMetrics(db,postId){
  return first(db,'SELECT * FROM social_post_metrics WHERE post_id=? ORDER BY captured_at DESC,id DESC LIMIT 1',postId);
}

export async function socialDashboard(ctx,env){
  const now=ctx.now,creds=platformCredentialStatus(env);
  await ensureAccounts(ctx.db,now);
  const accounts=(await all(ctx.db,'SELECT * FROM social_accounts ORDER BY platform')).map(row=>accountView(row,creds));
  const posts=await all(ctx.db,'SELECT * FROM social_posts ORDER BY COALESCE(scheduled_for,\'\'), created_at DESC, id DESC LIMIT 200');
  const published7=await first(ctx.db,"SELECT COUNT(*) AS n FROM social_posts WHERE status='published' AND published_at>=?",now-7*86400000);
  const published30=await first(ctx.db,"SELECT COUNT(*) AS n FROM social_posts WHERE status='published' AND published_at>=?",now-30*86400000);
  const metricRows=await all(ctx.db,'SELECT m.* FROM social_post_metrics m INNER JOIN (SELECT post_id, MAX(captured_at) AS captured_at FROM social_post_metrics GROUP BY post_id) latest ON latest.post_id=m.post_id AND latest.captured_at=m.captured_at');
  const impressions=metricRows.reduce((sum,row)=>sum+Number(row.impressions||0),0);
  const engagements=metricRows.reduce((sum,row)=>sum+Number(row.likes||0)+Number(row.comments||0)+Number(row.shares||0)+Number(row.saves||0),0);
  const visits=await first(ctx.db,"SELECT COUNT(*) AS n FROM social_utm_events WHERE event_type='visit'");
  const conversions=await first(ctx.db,"SELECT COUNT(*) AS n FROM social_utm_events WHERE event_type IN ('email_capture','signup','plan_save')");
  const topPillar=await first(ctx.db,"SELECT utm_campaign AS id, COUNT(*) AS n FROM social_utm_events WHERE event_type='visit' GROUP BY utm_campaign ORDER BY n DESC, utm_campaign LIMIT 1");
  const topPlatform=await first(ctx.db,"SELECT utm_source AS id, COUNT(*) AS n FROM social_utm_events WHERE event_type='visit' GROUP BY utm_source ORDER BY n DESC, utm_source LIMIT 1");
  const funnel=await all(ctx.db,'SELECT utm_source, utm_campaign, utm_content, event_type, COUNT(*) AS n FROM social_utm_events GROUP BY utm_source, utm_campaign, utm_content, event_type');
  const byPost={};
  for(const row of funnel){const key=row.utm_content;byPost[key]??={utmContent:key,platform:row.utm_source,pillar:row.utm_campaign,visit:0,plan_view:0,email_capture:0,plan_save:0,signup:0,course_help_start:0};byPost[key][row.event_type]=Number(row.n);}
  const insights=[];
  for(const post of posts){
    const metrics=await latestMetrics(ctx.db,post.id);
    const f=byPost[post.id]||{visit:0,email_capture:0,signup:0,plan_save:0,course_help_start:0};
    const converted=(f.email_capture||0)+(f.signup||0)+(f.plan_save||0);
    insights.push({id:post.id,title:post.title,platform:post.platform,pillar:post.pillar,status:post.status,impressions:metrics?.impressions||0,engagements:(metrics?.likes||0)+(metrics?.comments||0)+(metrics?.shares||0)+(metrics?.saves||0),visits:f.visit||0,signups:(f.signup||0)+(f.email_capture||0),saves:f.plan_save||0,courseHelp:f.course_help_start||0,conversionRate:f.visit?converted/f.visit:0,trackedUrl:post.tracked_url});
  }
  const pillarMap={};
  for(const row of insights){pillarMap[row.pillar]??={pillar:row.pillar,impressions:0,engagements:0,visits:0,signups:0,saves:0};const item=pillarMap[row.pillar];item.impressions+=row.impressions;item.engagements+=row.engagements;item.visits+=row.visits;item.signups+=row.signups;item.saves+=row.saves;}
  return{generatedAt:now,kpis:{published7d:Number(published7?.n||0),published30d:Number(published30?.n||0),impressions,engagements,utmVisits:Number(visits?.n||0),utmConversions:Number(conversions?.n||0),topPillar:topPillar?.id||null,topPlatform:topPlatform?.id||null},accounts,posts:posts.map(postView),insights,pillars:Object.values(pillarMap),credentials:creds};
}

function readPostInput(ctx,body,{partial=false}={}){
  const keys=['platform','pillar','title','body','mediaUrl','targetPath','status','scheduledFor'];
  if(!object(body)||Object.keys(body).some(key=>!keys.includes(key)&&key!=='expectedUpdatedAt'))ctx.fail(400,'Use the supported social post fields.');
  const value={};
  if(!partial||body.platform!==undefined){if(!PLATFORMS.includes(body.platform))ctx.fail(400,'Choose X, Instagram, TikTok or LinkedIn.');value.platform=body.platform;}
  if(!partial||body.pillar!==undefined){if(!PILLARS.includes(body.pillar))ctx.fail(400,'Choose a supported content pillar.');value.pillar=body.pillar;}
  if(!partial||body.title!==undefined){if(typeof body.title!=='string'||body.title.trim().length<1||body.title.trim().length>120)ctx.fail(400,'Enter a short internal title.');value.title=body.title.trim();}
  if(!partial||body.body!==undefined){if(typeof body.body!=='string'||body.body.trim().length<1||body.body.trim().length>3000)ctx.fail(400,'Enter the post copy.');value.body=body.body.trim();}
  if(body.mediaUrl!==undefined){if(body.mediaUrl===null||body.mediaUrl==='')value.mediaUrl=null;else{try{const url=new URL(body.mediaUrl);if(url.protocol!=='https:')throw Error();value.mediaUrl=url.href;}catch{ctx.fail(400,'Use a public HTTPS media URL.');}}}
  if(!partial||body.targetPath!==undefined){if(typeof body.targetPath!=='string'||!PATH.test(body.targetPath)||body.targetPath.includes('//'))ctx.fail(400,'Use a DegreeSteps path such as /degree-plans/snhu-ba-psychology/.');value.targetPath=body.targetPath;}
  if(body.status!==undefined){if(!['draft','scheduled'].includes(body.status))ctx.fail(400,'Save a draft or schedule the post.');value.status=body.status;}
  if(body.scheduledFor!==undefined){if(body.scheduledFor===null||body.scheduledFor==='')value.scheduledFor=null;else{const stamp=Date.parse(body.scheduledFor);if(!Number.isFinite(stamp))ctx.fail(400,'Use an ISO UTC schedule time.');value.scheduledFor=new Date(stamp).toISOString();}}
  return value;
}

async function publishOne(ctx,env,row){
  await stmt(ctx.db,"UPDATE social_posts SET status='publishing',updated_at=? WHERE id=?",ctx.now,row.id).run();
  const result=await publishSocialPost(postView(row),env,env.SOCIAL_FETCH||fetch);
  if(!result.ok){
    await stmt(ctx.db,"UPDATE social_posts SET status='failed',last_error=?,updated_at=? WHERE id=?",result.error,ctx.now,row.id).run();
    await stmt(ctx.db,'UPDATE social_accounts SET status=?,last_error=?,updated_at=? WHERE platform=?',result.code==='credentials_not_configured'?'disconnected':'error',result.error,ctx.now,row.platform).run();
    return{ok:false,error:result.error,item:postView(await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',row.id))};
  }
  await stmt(ctx.db,"UPDATE social_posts SET status='published',published_at=?,external_post_id=?,external_post_url=?,last_error=NULL,updated_at=? WHERE id=?",ctx.now,result.externalPostId,result.externalPostUrl,ctx.now,row.id).run();
  await stmt(ctx.db,"UPDATE social_accounts SET status='connected',last_published_at=?,last_error=NULL,updated_at=? WHERE platform=?",ctx.now,ctx.now,row.platform).run();
  return{ok:true,item:postView(await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',row.id)),note:result.note||null};
}

export async function runDueSocialPosts(env={}, {now=Date.now(),limit=8}={}){
  if(!env?.DB)return{ran:0,published:0,failed:0};
  const due=await all(env.DB,"SELECT * FROM social_posts WHERE status='scheduled' AND scheduled_for IS NOT NULL AND scheduled_for<=? ORDER BY scheduled_for,id LIMIT ?",iso(now),limit);
  const ctx={db:env.DB,now};
  let published=0,failed=0;
  for(const row of due){const result=await publishOne(ctx,env,row);if(result.ok)published++;else failed++;}
  return{ran:due.length,published,failed};
}

export async function handleOwnerSocial(request,env,ctx){
  const url=ctx.url||new URL(request.url);
  if(url.pathname!=='/api/owner/social'&&!url.pathname.startsWith('/api/owner/social/'))return null;
  if(ctx.ownerAuthorized!==true||!ctx.user?.id)ctx.fail(403,'Sign in as the verified owner.');
  if(!ctx.db)ctx.fail(503,'The business console database is not connected.');
  const path=url.pathname.replace(/^\/api\/owner\/social\/?/,'').split('/').filter(Boolean),method=request.method;
  try{
    if(!path.length&&method==='GET')return ctx.json(await socialDashboard(ctx,env));
    if(path[0]==='accounts'&&path.length===1&&method==='GET'){await ensureAccounts(ctx.db,ctx.now);return ctx.json({items:(await all(ctx.db,'SELECT * FROM social_accounts ORDER BY platform')).map(row=>accountView(row,platformCredentialStatus(env)))});}
    if(path[0]==='accounts'&&path.length===2&&method==='PATCH'){
      if(!PLATFORMS.includes(path[1]))ctx.fail(404,'Platform not found.');
      const body=await ctx.readJson(request,4096);if(!object(body)||Object.keys(body).some(key=>!['handle','displayName','profileUrl'].includes(key)))ctx.fail(400,'Update the handle, display name or profile URL.');
      await ensureAccounts(ctx.db,ctx.now);
      const current=await first(ctx.db,'SELECT * FROM social_accounts WHERE platform=?',path[1]);
      const handle=typeof body.handle==='string'?body.handle.trim():current.handle,display=typeof body.displayName==='string'?body.displayName.trim():current.display_name;
      let profile=current.profile_url;if(body.profileUrl!==undefined){if(!body.profileUrl)profile=null;else{try{const parsed=new URL(body.profileUrl);if(parsed.protocol!=='https:')throw Error();profile=parsed.href;}catch{ctx.fail(400,'Use a public HTTPS profile URL.');}}}
      if(handle.length<1||handle.length>80||display.length<1||display.length>120)ctx.fail(400,'Enter a valid handle and display name.');
      await stmt(ctx.db,'UPDATE social_accounts SET handle=?,display_name=?,profile_url=?,updated_at=? WHERE platform=?',handle,display,profile,ctx.now,path[1]).run();
      await ctx.audit('social.account','social-account',path[1],{handle}).run();
      return ctx.json({item:accountView(await first(ctx.db,'SELECT * FROM social_accounts WHERE platform=?',path[1]),platformCredentialStatus(env))});
    }
    if(path[0]==='posts'&&path.length===1&&method==='GET'){
      const platform=url.searchParams.get('platform'),status=url.searchParams.get('status'),pillar=url.searchParams.get('pillar');
      const clauses=[],values=[];
      if(platform){if(!PLATFORMS.includes(platform))ctx.fail(400,'Choose a supported platform.');clauses.push('platform=?');values.push(platform);}
      if(status){if(!STATUSES.includes(status))ctx.fail(400,'Choose a supported status.');clauses.push('status=?');values.push(status);}
      if(pillar){if(!PILLARS.includes(pillar))ctx.fail(400,'Choose a supported pillar.');clauses.push('pillar=?');values.push(pillar);}
      const rows=await all(ctx.db,'SELECT * FROM social_posts'+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY created_at DESC,id DESC LIMIT 200',...values);
      return ctx.json({items:rows.map(postView)});
    }
    if(path[0]==='posts'&&path.length===1&&method==='POST'){
      const body=await ctx.readJson(request,16000),value=readPostInput(ctx,body),id=crypto.randomUUID(),now=ctx.now;
      const tracked=buildTrackedUrl({platform:value.platform,pillar:value.pillar,postId:id,targetPath:value.targetPath});
      const status=value.status==='scheduled'||value.scheduledFor?'scheduled':'draft';
      if(status==='scheduled'&&!value.scheduledFor)ctx.fail(400,'Choose a schedule time.');
      await stmt(ctx.db,'INSERT INTO social_posts(id,platform,pillar,title,body,media_url,target_path,utm_campaign,utm_content,tracked_url,status,scheduled_for,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,value.platform,value.pillar,value.title,value.body,value.mediaUrl||null,value.targetPath,value.pillar,id,tracked,status,value.scheduledFor||null,now,now).run();
      await ctx.audit('social.post.create','social-post',id,{platform:value.platform,pillar:value.pillar}).run();
      return ctx.json({item:postView(await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',id))},201);
    }
    if(path[0]==='posts'&&path.length===2&&ID.test(path[1])){
      const row=await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',path[1]);if(!row)ctx.fail(404,'Post not found.');
      if(method==='GET')return ctx.json({item:postView(row),metrics:await latestMetrics(ctx.db,row.id)});
      if(method==='PATCH'){
        if(['publishing','published'].includes(row.status))ctx.fail(409,'Published posts cannot be rewritten.');
        const body=await ctx.readJson(request,16000),value=readPostInput(ctx,body,{partial:true});
        const next={platform:value.platform||row.platform,pillar:value.pillar||row.pillar,title:value.title||row.title,body:value.body||row.body,mediaUrl:value.mediaUrl===undefined?row.media_url:value.mediaUrl,targetPath:value.targetPath||row.target_path,status:value.status||row.status,scheduledFor:value.scheduledFor===undefined?row.scheduled_for:value.scheduledFor};
        if(next.status==='scheduled'&&!next.scheduledFor)ctx.fail(400,'Choose a schedule time.');
        const tracked=buildTrackedUrl({platform:next.platform,pillar:next.pillar,postId:row.id,targetPath:next.targetPath});
        await stmt(ctx.db,'UPDATE social_posts SET platform=?,pillar=?,title=?,body=?,media_url=?,target_path=?,utm_campaign=?,utm_content=?,tracked_url=?,status=?,scheduled_for=?,updated_at=? WHERE id=?',next.platform,next.pillar,next.title,next.body,next.mediaUrl,next.targetPath,next.pillar,row.id,tracked,next.status==='failed'?'draft':next.status,next.scheduledFor,ctx.now,row.id).run();
        await ctx.audit('social.post.edit','social-post',row.id,{status:next.status}).run();
        return ctx.json({item:postView(await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',row.id))});
      }
      if(method==='DELETE'){
        if(row.status==='published')ctx.fail(409,'Published posts stay in the archive.');
        await stmt(ctx.db,'DELETE FROM social_post_metrics WHERE post_id=?',row.id).run();
        await stmt(ctx.db,'DELETE FROM social_posts WHERE id=?',row.id).run();
        await ctx.audit('social.post.delete','social-post',row.id,{}).run();
        return ctx.json({deleted:true,id:row.id});
      }
    }
    if(path[0]==='posts'&&path.length===3&&path[2]==='publish'&&method==='POST'){
      const row=await first(ctx.db,'SELECT * FROM social_posts WHERE id=?',path[1]);if(!row)ctx.fail(404,'Post not found.');
      if(row.status==='published')ctx.fail(409,'This post is already published.');
      const result=await publishOne(ctx,env,row);
      await ctx.audit('social.post.publish','social-post',row.id,{ok:result.ok}).run();
      return ctx.json(result,result.ok?200:409);
    }
    if(path[0]==='generate-batch'&&method==='POST'){
      const body=await ctx.readJson(request,2048);if(!object(body)||Object.keys(body).some(key=>!['platforms'].includes(key)))ctx.fail(400,'Generate a 7-day batch from published DegreeSteps plans.');
      const items=generateSocialBatch(await catalog(env),{now:ctx.now,platforms:Array.isArray(body.platforms)&&body.platforms.every(item=>PLATFORMS.includes(item))?body.platforms:PLATFORMS});
      for(const item of items){
        await stmt(ctx.db,'INSERT INTO social_posts(id,platform,pillar,title,body,media_url,target_path,utm_campaign,utm_content,tracked_url,status,scheduled_for,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',item.id,item.platform,item.pillar,item.title,item.body,item.mediaUrl,item.targetPath,item.utmCampaign,item.utmContent,item.trackedUrl,'draft',item.scheduledFor,ctx.now,ctx.now).run();
      }
      await ctx.audit('social.generate','social-batch','week',{count:items.length}).run();
      return ctx.json({items:(await all(ctx.db,'SELECT * FROM social_posts WHERE id IN ('+items.map(()=>'?').join(',')+')',...items.map(item=>item.id))).map(postView),grounded:true});
    }
    if(path[0]==='run-due'&&method==='POST'){
      await ctx.readJson(request,1024);
      const result=await runDueSocialPosts(env,{now:ctx.now});
      await ctx.audit('social.run_due','social-queue','due',result).run();
      return ctx.json(result);
    }
    if(path[0]==='sync-metrics'&&method==='POST'){
      await ctx.readJson(request,1024);
      const posts=await all(ctx.db,"SELECT * FROM social_posts WHERE status='published' AND external_post_id IS NOT NULL ORDER BY published_at DESC LIMIT 20");
      const items=[];
      for(const row of posts){
        const result=await fetchSocialMetrics(postView(row),env,env.SOCIAL_FETCH||fetch);
        if(result.ok){
          await stmt(ctx.db,'INSERT INTO social_post_metrics(id,post_id,captured_at,impressions,likes,comments,shares,saves,clicks,source) VALUES(?,?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),row.id,ctx.now,result.metrics.impressions,result.metrics.likes,result.metrics.comments,result.metrics.shares,result.metrics.saves,result.metrics.clicks,'api').run();
          items.push({id:row.id,ok:true,metrics:result.metrics});
        }else items.push({id:row.id,ok:false,error:result.error});
      }
      await stmt(ctx.db,'UPDATE social_accounts SET last_synced_at=?,updated_at=?',ctx.now,ctx.now).run();
      await ctx.audit('social.sync_metrics','social-metrics','latest',{count:items.length}).run();
      return ctx.json({items});
    }
    if(path[0]==='insights'&&method==='GET')return ctx.json(await socialDashboard(ctx,env));
    ctx.fail(404,'Social action not found.');
  }catch(error){
    if(error?.status)throw error;
    if(/no such table: social_/i.test(error?.message||''))ctx.fail(503,'Apply the social growth migration on this database before opening Social.');
    throw error;
  }
}

async function readPublicJson(request){
  const origin=new URL(request.url).origin;
  if(request.headers.get('Origin')!==origin||request.headers.get('X-Social-Request')!=='1'||request.headers.get('Sec-Fetch-Site')==='cross-site')return{error:json({error:'Use DegreeSteps on this site.'},403)};
  if((request.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return{error:json({error:'Send application/json.'},415)};
  const raw=await request.text();if(raw.length>1024)return{error:json({error:'The event is too large.'},413)};
  let value;try{value=JSON.parse(raw);}catch{return{error:json({error:'Send valid JSON.'},400)};}
  return{value};
}

export async function handleSocialAttribution(request,env={}){
  if(new URL(request.url).pathname!=='/api/social/attribution')return null;
  if(request.method!=='POST')return json({error:'Use POST to record a social visit.'},405);
  if(!env.DB)return json({error:'Attribution is temporarily unavailable.'},503);
  try{
    const parsed=await readPublicJson(request);if(parsed.error)return parsed.error;
    const body=parsed.value;
    if(!object(body)||Object.keys(body).some(key=>!['utm_source','utm_medium','utm_campaign','utm_content','event_type','path','session'].includes(key)))return json({error:'Send a supported attribution event.'},400);
    if(!PLATFORMS.includes(body.utm_source)||body.utm_medium!=='social'||!PILLARS.includes(body.utm_campaign)||typeof body.utm_content!=='string'||!ID.test(body.utm_content)||!EVENTS.includes(body.event_type)||typeof body.path!=='string'||!PATH.test(body.path)||typeof body.session!=='string'||!TOKEN.test(body.session))return json({error:'Send a supported attribution event.'},400);
    const sessionHash=await sha256('degreesteps-social-v1|'+body.session);
    if(body.event_type==='visit'){
      const existing=await first(env.DB,"SELECT id FROM social_utm_events WHERE session_hash=? AND event_type='visit' AND utm_content=? LIMIT 1",sessionHash,body.utm_content);
      if(existing)return json({ok:true,recorded:false});
    }
    await stmt(env.DB,'INSERT INTO social_utm_events(id,utm_source,utm_medium,utm_campaign,utm_content,event_type,path,session_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),body.utm_source,body.utm_medium,body.utm_campaign,body.utm_content,body.event_type,body.path,sessionHash,Date.now()).run();
    return json({ok:true,recorded:true});
  }catch(error){
    if(/no such table: social_/i.test(error?.message||''))return json({ok:false,recorded:false},503);
    return json({error:'Attribution is temporarily unavailable.'},503);
  }
}

export function funnelRollup(events){
  const counts={visit:0,plan_view:0,email_capture:0,plan_save:0,signup:0,course_help_start:0};
  for(const event of events||[])if(counts[event.event_type]!==undefined)counts[event.event_type]++;
  const converted=counts.email_capture+counts.signup+counts.plan_save;
  return{...counts,conversionRate:counts.visit?converted/counts.visit:0};
}
