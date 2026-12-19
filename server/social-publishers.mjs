/** Direct platform publishers. Missing Worker secrets fail closed with a clear error. */
const MISSING='Platform credentials not configured in Worker secrets';
const encoder=new TextEncoder();

function envText(env,key){const value=env?.[key];return typeof value==='string'?value.trim():'';}
function missing(){return{ok:false,error:MISSING,code:'credentials_not_configured'};}
function fail(error,code='publish_failed'){return{ok:false,error:String(error||'The platform rejected this post.').slice(0,400),code};}

async function hmacSha1(key,value){
  const cryptoKey=await crypto.subtle.importKey('raw',typeof key==='string'?encoder.encode(key):key,{name:'HMAC',hash:'SHA-1'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',cryptoKey,encoder.encode(value)));
}
function b64(bytes){let text='';for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text);}
function rfc3986(value){return encodeURIComponent(value).replace(/[!'()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase());}

export async function oauth1Header({method,url,consumerKey,consumerSecret,token,tokenSecret,extra={}}){
  const oauth={oauth_consumer_key:consumerKey,oauth_nonce:crypto.randomUUID().replaceAll('-',''),oauth_signature_method:'HMAC-SHA1',oauth_timestamp:String(Math.floor(Date.now()/1000)),oauth_token:token,oauth_version:'1.0',...extra};
  const parsed=new URL(url),params=[...parsed.searchParams.entries(),...Object.entries(oauth)].map(([k,v])=>[rfc3986(k),rfc3986(v)]).sort((a,b)=>a[0]===b[0]?a[1].localeCompare(b[1]):a[0].localeCompare(b[0]));
  const base=[method.toUpperCase(),rfc3986(parsed.origin+parsed.pathname),rfc3986(params.map(([k,v])=>k+'='+v).join('&'))].join('&');
  oauth.oauth_signature=b64(await hmacSha1(rfc3986(consumerSecret)+'&'+rfc3986(tokenSecret),base));
  return 'OAuth '+Object.keys(oauth).sort().map(key=>rfc3986(key)+'="'+rfc3986(oauth[key])+'"').join(', ');
}

async function readJson(response){
  const raw=await response.text();
  if(!raw)return{};
  try{return JSON.parse(raw);}catch{return{raw:raw.slice(0,200)};}
}

export function platformCredentialStatus(env={}){
  const xOauth1=Boolean(envText(env,'SOCIAL_X_API_KEY')&&envText(env,'SOCIAL_X_API_SECRET')&&envText(env,'SOCIAL_X_ACCESS_TOKEN')&&envText(env,'SOCIAL_X_ACCESS_TOKEN_SECRET'));
  const xOauth2=Boolean(envText(env,'SOCIAL_X_USER_TOKEN')||envText(env,'SOCIAL_X_BEARER_TOKEN'));
  return{
    x:{configured:xOauth1||xOauth2,mode:xOauth1?'oauth1':xOauth2?'oauth2':null,secrets:['SOCIAL_X_API_KEY','SOCIAL_X_API_SECRET','SOCIAL_X_ACCESS_TOKEN','SOCIAL_X_ACCESS_TOKEN_SECRET','SOCIAL_X_USER_TOKEN','SOCIAL_X_BEARER_TOKEN']},
    instagram:{configured:Boolean(envText(env,'SOCIAL_IG_ACCESS_TOKEN')&&envText(env,'SOCIAL_IG_USER_ID')),secrets:['SOCIAL_IG_ACCESS_TOKEN','SOCIAL_IG_USER_ID']},
    tiktok:{configured:Boolean(envText(env,'SOCIAL_TIKTOK_ACCESS_TOKEN')),mode:envText(env,'SOCIAL_TIKTOK_POST_MODE')==='direct'?'direct':'draft',secrets:['SOCIAL_TIKTOK_ACCESS_TOKEN','SOCIAL_TIKTOK_POST_MODE']},
    linkedin:{configured:Boolean(envText(env,'SOCIAL_LINKEDIN_ACCESS_TOKEN')&&envText(env,'SOCIAL_LINKEDIN_ORG_URN')),secrets:['SOCIAL_LINKEDIN_ACCESS_TOKEN','SOCIAL_LINKEDIN_ORG_URN']}
  };
}

export function buildPublishRequest(platform,post,env={}){
  const text=(post.body+(post.trackedUrl&&!String(post.body).includes(post.trackedUrl)?'\n\n'+post.trackedUrl:'')).trim();
  if(platform==='x'){
    const status=platformCredentialStatus(env).x;
    if(!status.configured)return{ok:false,...missing()};
    return{ok:true,request:{url:'https://api.x.com/2/tweets',method:'POST',headers:{'Content-Type':'application/json'},body:{text:text.slice(0,280)},auth:status.mode}};
  }
  if(platform==='linkedin'){
    if(!platformCredentialStatus(env).linkedin.configured)return{ok:false,...missing()};
    const author=envText(env,'SOCIAL_LINKEDIN_ORG_URN');
    return{ok:true,request:{url:'https://api.linkedin.com/rest/posts',method:'POST',headers:{'Content-Type':'application/json','X-Restli-Protocol-Version':'2.0.0','LinkedIn-Version':'202411'},body:{author,commentary:text.slice(0,3000),visibility:'PUBLIC',distribution:{feedDistribution:'MAIN_FEED',targetEntities:[],thirdPartyDistributionChannels:[]},lifecycleState:'PUBLISHED',isReshareDisabledByAuthor:false}}};
  }
  if(platform==='instagram'){
    if(!platformCredentialStatus(env).instagram.configured)return{ok:false,...missing()};
    if(!post.mediaUrl)return fail('Instagram publishing needs a public HTTPS image URL.','media_required');
    const user=envText(env,'SOCIAL_IG_USER_ID'),token=envText(env,'SOCIAL_IG_ACCESS_TOKEN');
    return{ok:true,request:{create:{url:'https://graph.facebook.com/v21.0/'+encodeURIComponent(user)+'/media',method:'POST',body:{image_url:post.mediaUrl,caption:text.slice(0,2200),access_token:token}},publish:{url:'https://graph.facebook.com/v21.0/'+encodeURIComponent(user)+'/media_publish',method:'POST'}}};
  }
  if(platform==='tiktok'){
    if(!platformCredentialStatus(env).tiktok.configured)return{ok:false,...missing()};
    const mode=platformCredentialStatus(env).tiktok.mode;
    // Inbox/draft mode uploads to the creator inbox. Direct post needs extra TikTok app approval.
    const path=mode==='direct'?'https://open.tiktokapis.com/v2/post/publish/video/init/':'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
    return{ok:true,mode,request:{url:path,method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8'},body:{post_info:{title:text.slice(0,150),privacy_level:mode==='direct'?'PUBLIC_TO_EVERYONE':'SELF_ONLY',disable_comment:false},source_info:{source:'PULL_FROM_URL',video_url:post.mediaUrl||post.trackedUrl}}}};
  }
  return fail('Choose X, Instagram, TikTok or LinkedIn.','unsupported_platform');
}

async function send(fetcher,url,init){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{return await fetcher(url,{...init,redirect:'manual',signal:controller.signal});}
  finally{clearTimeout(timer);}
}

export async function publishSocialPost(post,env={},fetcher=fetch){
  try{
    const built=buildPublishRequest(post.platform,post,env);
    if(!built.ok)return built;
    if(post.platform==='x'){
      const headers={...built.request.headers};
      if(built.request.auth==='oauth1')headers.Authorization=await oauth1Header({method:'POST',url:built.request.url,consumerKey:envText(env,'SOCIAL_X_API_KEY'),consumerSecret:envText(env,'SOCIAL_X_API_SECRET'),token:envText(env,'SOCIAL_X_ACCESS_TOKEN'),tokenSecret:envText(env,'SOCIAL_X_ACCESS_TOKEN_SECRET')});
      else headers.Authorization='Bearer '+(envText(env,'SOCIAL_X_USER_TOKEN')||envText(env,'SOCIAL_X_BEARER_TOKEN'));
      const response=await send(fetcher,built.request.url,{method:'POST',headers,body:JSON.stringify(built.request.body)});
      const data=await readJson(response);
      if(!response.ok)return fail(data?.detail||data?.title||data?.error||('X returned '+response.status));
      const id=data?.data?.id;if(!id)return fail('X did not return a post id.');
      return{ok:true,externalPostId:String(id),externalPostUrl:'https://x.com/i/web/status/'+id};
    }
    if(post.platform==='linkedin'){
      const response=await send(fetcher,built.request.url,{method:'POST',headers:{...built.request.headers,Authorization:'Bearer '+envText(env,'SOCIAL_LINKEDIN_ACCESS_TOKEN')},body:JSON.stringify(built.request.body)});
      const data=await readJson(response);
      if(!response.ok)return fail(data?.message||('LinkedIn returned '+response.status));
      const id=response.headers.get('x-restli-id')||data?.id||'';
      return{ok:true,externalPostId:String(id||'linkedin-post'),externalPostUrl:id?'https://www.linkedin.com/feed/update/'+encodeURIComponent(id):'https://www.linkedin.com/'};
    }
    if(post.platform==='instagram'){
      const token=envText(env,'SOCIAL_IG_ACCESS_TOKEN');
      const created=await send(fetcher,built.request.create.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(built.request.create.body)});
      const createdBody=await readJson(created);
      if(!created.ok||!createdBody.id)return fail(createdBody?.error?.message||'Instagram could not create a media container.');
      const published=await send(fetcher,built.request.publish.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({creation_id:createdBody.id,access_token:token})});
      const publishedBody=await readJson(published);
      if(!published.ok||!publishedBody.id)return fail(publishedBody?.error?.message||'Instagram could not publish the media container.');
      return{ok:true,externalPostId:String(publishedBody.id),externalPostUrl:'https://www.instagram.com/'};
    }
    if(post.platform==='tiktok'){
      if(!post.mediaUrl)return fail('TikTok publishing needs a public HTTPS video URL. Draft/inbox mode is the default until direct post is approved.','media_required');
      const response=await send(fetcher,built.request.url,{method:'POST',headers:{...built.request.headers,Authorization:'Bearer '+envText(env,'SOCIAL_TIKTOK_ACCESS_TOKEN')},body:JSON.stringify(built.request.body)});
      const data=await readJson(response);
      if(!response.ok||data?.error?.code&&data.error.code!=='ok')return fail(data?.error?.message||('TikTok returned '+response.status));
      const id=data?.data?.publish_id||data?.data?.share_id||'tiktok-draft';
      return{ok:true,externalPostId:String(id),externalPostUrl:'https://www.tiktok.com/',mode:built.mode,note:built.mode==='direct'?'Direct post requested.':'Uploaded to the TikTok inbox/draft. Direct post needs extra TikTok approval.'};
    }
    return fail('Choose a supported platform.','unsupported_platform');
  }catch(error){
    return fail(error?.name==='AbortError'?'The platform request timed out.':(error?.message||'The platform request failed.'));
  }
}

export async function fetchSocialMetrics(post,env={},fetcher=fetch){
  try{
    if(post.platform==='x'){
      if(!platformCredentialStatus(env).x.configured||!post.externalPostId)return{ok:false,error:platformCredentialStatus(env).x.configured?'This post has no platform id yet.':MISSING};
      const token=envText(env,'SOCIAL_X_USER_TOKEN')||envText(env,'SOCIAL_X_BEARER_TOKEN');
      const headers={};
      if(token)headers.Authorization='Bearer '+token;
      else headers.Authorization=await oauth1Header({method:'GET',url:'https://api.x.com/2/tweets/'+encodeURIComponent(post.externalPostId)+'?tweet.fields=public_metrics',consumerKey:envText(env,'SOCIAL_X_API_KEY'),consumerSecret:envText(env,'SOCIAL_X_API_SECRET'),token:envText(env,'SOCIAL_X_ACCESS_TOKEN'),tokenSecret:envText(env,'SOCIAL_X_ACCESS_TOKEN_SECRET')});
      const response=await send(fetcher,'https://api.x.com/2/tweets/'+encodeURIComponent(post.externalPostId)+'?tweet.fields=public_metrics',{method:'GET',headers});
      const data=await readJson(response);if(!response.ok)return fail('X metrics are unavailable.');
      const m=data?.data?.public_metrics||{};
      return{ok:true,metrics:{impressions:Number(m.impression_count||0),likes:Number(m.like_count||0),comments:Number(m.reply_count||0),shares:Number(m.retweet_count||0)+Number(m.quote_count||0),saves:Number(m.bookmark_count||0),clicks:0}};
    }
    if(post.platform==='linkedin'){
      if(!platformCredentialStatus(env).linkedin.configured||!post.externalPostId)return{ok:false,error:platformCredentialStatus(env).linkedin.configured?'This post has no platform id yet.':MISSING};
      const response=await send(fetcher,'https://api.linkedin.com/rest/socialActions/'+encodeURIComponent(post.externalPostId),{method:'GET',headers:{Authorization:'Bearer '+envText(env,'SOCIAL_LINKEDIN_ACCESS_TOKEN'),'X-Restli-Protocol-Version':'2.0.0','LinkedIn-Version':'202411'}});
      const data=await readJson(response);if(!response.ok)return fail('LinkedIn metrics are unavailable.');
      return{ok:true,metrics:{impressions:Number(data?.impressionCount||0),likes:Number(data?.likesSummary?.totalLikes||0),comments:Number(data?.commentsSummary?.totalFirstLevelComments||0),shares:Number(data?.shareCount||0),saves:0,clicks:0}};
    }
    if(post.platform==='instagram'){
      if(!platformCredentialStatus(env).instagram.configured||!post.externalPostId)return{ok:false,error:platformCredentialStatus(env).instagram.configured?'This post has no platform id yet.':MISSING};
      const token=envText(env,'SOCIAL_IG_ACCESS_TOKEN');
      const response=await send(fetcher,'https://graph.facebook.com/v21.0/'+encodeURIComponent(post.externalPostId)+'?fields=like_count,comments_count,insights.metric(impressions,reach,saved)&access_token='+encodeURIComponent(token),{method:'GET'});
      const data=await readJson(response);if(!response.ok)return fail('Instagram metrics are unavailable.');
      const insights=Object.fromEntries((data?.insights?.data||[]).map(row=>[row.name,Number(row.values?.[0]?.value||0)]));
      return{ok:true,metrics:{impressions:insights.impressions||insights.reach||0,likes:Number(data.like_count||0),comments:Number(data.comments_count||0),shares:0,saves:insights.saved||0,clicks:0}};
    }
    return{ok:false,error:post.platform==='tiktok'?'TikTok metrics stay in the TikTok inbox until a later Content Posting sync is configured.':MISSING};
  }catch(error){return fail(error?.message||'Metrics could not be synced.');}
}
