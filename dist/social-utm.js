/* First-party social UTM capture. No PII, no layout shift, non-blocking beacons. */
(function(root){
  'use strict';
  const SESSION='degreesteps-social-utm-v1',LOCAL='degreesteps-social-utm-window-v1',VISIT='degreesteps-social-utm-visit-v1';
  const PLATFORMS=['x','instagram','tiktok','linkedin'],PILLARS=['plan_breakdown','transfer_hack','myth_bust','interactive_hook','doctorate_fast_track'];
  const WEEK=7*86400000;
  const internal=()=>/^\/(?:admin|coverage|growth|owner|plan-starter-review|student-test|ui-demo)\.html$/.test(root.location?.pathname||'');
  function read(store,key){try{const raw=store?.getItem(key);return raw&&raw.length<=1024?JSON.parse(raw):null;}catch{return null;}}
  function write(store,key,value){try{store?.setItem(key,JSON.stringify(value));}catch{}}
  function token(){
    try{const existing=root.sessionStorage?.getItem(SESSION+'-sid');if(existing&&/^[A-Za-z0-9._:-]{8,128}$/.test(existing))return existing;}catch{}
    const value=(root.crypto?.randomUUID?.()||('s'+Date.now().toString(36)+Math.random().toString(36).slice(2))).replace(/[^A-Za-z0-9._:-]/g,'').slice(0,128);
    try{root.sessionStorage?.setItem(SESSION+'-sid',value);}catch{}
    return value;
  }
  function parseLanding(){
    try{
      const params=new URLSearchParams(root.location?.search||'');
      const source=params.get('utm_source'),medium=params.get('utm_medium'),campaign=params.get('utm_campaign'),content=params.get('utm_content');
      if(!PLATFORMS.includes(source)||medium!=='social'||!PILLARS.includes(campaign)||!content||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(content))return null;
      return{utm_source:source,utm_medium:'social',utm_campaign:campaign,utm_content:content,path:root.location.pathname||'/',capturedAt:Date.now()};
    }catch{return null;}
  }
  function stored(){
    const session=read(root.sessionStorage,SESSION);if(session?.utm_source)return session;
    const local=read(root.localStorage,LOCAL);if(local?.utm_source&&Date.now()-Number(local.capturedAt||0)<=WEEK)return local;
    return null;
  }
  function persist(value){write(root.sessionStorage,SESSION,value);write(root.localStorage,LOCAL,value);}
  function send(eventType,path){
    const attr=stored();if(!attr||internal()||!root.fetch)return false;
    const payload={utm_source:attr.utm_source,utm_medium:'social',utm_campaign:attr.utm_campaign,utm_content:attr.utm_content,event_type:eventType,path:path||root.location?.pathname||'/',session:token()};
    try{Promise.resolve(root.fetch('/api/social/attribution',{method:'POST',headers:{'Content-Type':'application/json','X-Social-Request':'1'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',keepalive:true})).catch(()=>{});}catch{}
    return true;
  }
  function capture(){
    if(internal())return stored();
    const landing=parseLanding();if(landing)persist(landing);
    const attr=stored();if(!attr)return null;
    try{
      if(root.sessionStorage?.getItem(VISIT)!==attr.utm_content){
        send('visit',attr.path||root.location.pathname);
        root.sessionStorage?.setItem(VISIT,attr.utm_content);
      }
    }catch{send('visit');}
    const path=root.location?.pathname||'';
    if(/^\/(?:degree-plans|transfer|doctorates)\//.test(path))send('plan_view',path);
    return attr;
  }
  const api=Object.freeze({capture,stored,track:send,attribution:stored});
  root.DegreeSocialUtm=api;
  if(root.document){if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',capture,{once:true});else capture();}
})(typeof globalThis!=='undefined'?globalThis:this);
