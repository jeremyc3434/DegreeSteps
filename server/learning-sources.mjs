/** Limited source, citation and verbatim-overlap checks. No proprietary plagiarism corpus.
 * Source reachability is never evidence that a claim is accurate or that a supplied excerpt is authentic.
 * All returned strings are untrusted plain data; callers must escape them before HTML rendering.
 */
const learningSourcesApi=(()=>{
  'use strict';
  const MAX_SOURCES=12,MAX_EXCERPT=12000,MAX_EXCERPTS=60000,MAX_CONTENT=100000;
  const MAX_FETCH_BYTES=196608,MAX_FETCH_TEXT=24000,MAX_OVERLAPS=24,SHINGLE=8;
  const RETRIEVAL_HOSTS=new Set([
    'openstax.org','www.openstax.org','arxiv.org','export.arxiv.org','www.gutenberg.org','gutenberg.org',
    'www.britannica.com','www.cdc.gov','www.nih.gov','www.ncbi.nlm.nih.gov','pubmed.ncbi.nlm.nih.gov','pmc.ncbi.nlm.nih.gov',
    'www.nature.com','www.science.org','www.pnas.org','www.sciencedirect.com','www.census.gov','www.bls.gov',
    'www.bea.gov','www.federalreserve.gov','www.sec.gov','www.nist.gov','www.noaa.gov','www.nasa.gov','www.loc.gov',
    'www.archives.gov','www.who.int','www.worldbank.org','www.imf.org','www.oecd.org','www.un.org',
    'www.khanacademy.org','www.saylor.org','learn.saylor.org','www.sophia.org','app.sophia.org','study.com','www.study.com',
    'www.wgu.edu','www.liberty.edu','www.tesu.edu','www.umpi.edu','www.umassglobal.edu','www.south.edu','www.phoenix.edu',
    'www.nber.org','www.pewresearch.org','ourworldindata.org','www.jstor.org','academic.oup.com','journals.sagepub.com',
    'onlinelibrary.wiley.com','link.springer.com','www.tandfonline.com','www.frontiersin.org','www.mdpi.com',
    'doi.org','www.doi.org','en.wikipedia.org'
  ]);
  const SECRET=/(?:^|[-_\[\]])(?:access[-_]?token|refresh[-_]?token|token|key|api[-_]?key|apikey|authorization|password|passwd|secret|session(?:[-_]?id)?|signature|credential|jwt|bearer|auth)(?:$|[-_\[\]])/i;
  const PERSONAL=/^(?:email|student[-_]?id|user[-_]?id|contact[-_]?id|lead[-_]?id|prospect[-_]?id)(?:\[\])?$/i;
  const TRACKING=/^(?:utm_.+|fbclid|gclid|dclid|msclkid|gbraid|wbraid|mc_cid|mc_eid|_ga|_gl)$/i;
  class SourceError extends Error{constructor(message){super(message);this.status=400;this.code='invalid_sources';}}
  const fail=message=>{throw new SourceError(message);};
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const clean=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
  const analysisText=value=>clean(value).normalize('NFKC').replace(/[\p{Cf}\p{Cs}]/gu,'');
  function field(value,label,max,{fallback=''}={}){
    if(value===undefined||value===null)return fallback;
    if(typeof value!=='string')fail(label+' must be text.');
    const result=clean(value);if(result.length>max)fail(label+' is too long.');return result;
  }
  function safeURL(value){
    if(typeof value!=='string'||value.length>2000||/[\s\p{Cc}\p{Cf}\\]/u.test(value))return null;
    try{
      const u=new URL(value),host=u.hostname.toLowerCase().replace(/\.$/,'');
      if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!host.includes('.')||host.startsWith('[')||/^\d/.test(host))return null;
      if(!/^[a-z0-9.-]+$/.test(host)||host.split('.').some(label=>!label||label.length>63||label.startsWith('-')||label.endsWith('-')))return null;
      if(/(?:^|\.)(?:localhost|local|internal|invalid|test|example|onion|home|lan|arpa)$/.test(host))return null;
      if(/(?:^|\.)(?:localhost|localhostlocaldomain|metadata\.google\.internal|metadata\.aws\.internal)$/.test(host))return null;
      const fragment=decodeURIComponent(u.hash);
      for(const part of fragment.split(/[?#&]/)){if(!part.includes('='))continue;const key=part.split('=',1)[0];if(SECRET.test(key)||PERSONAL.test(key)||/^(?:x-amz-|x-goog-)/i.test(key))return null;}
      // Public URLs may select an article with a query. Never keep signed/private-session links.
      for(const [key,val]of [...u.searchParams]){
        if(SECRET.test(key)||PERSONAL.test(key)||/^(?:x-amz-|x-goog-)/i.test(key)||/^Bearer\s/i.test(val)||/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(val))return null;
        if(TRACKING.test(key))u.searchParams.delete(key);
      }
      u.hostname=host;u.searchParams.sort();return u.href;
    }catch{return null;}
  }
  function normalize(sources){
    if(sources===undefined||sources===null)return[];
    if(!Array.isArray(sources)||sources.length>MAX_SOURCES)fail('Use at most '+MAX_SOURCES+' sources.');
    const used=new Set();
    for(const source of sources){
      if(!object(source))fail('Each source must contain a URL or excerpt.');
      if(source.id!==undefined){if(typeof source.id!=='string'||!/^S[1-9]\d?$/i.test(source.id))fail('Source IDs must use S1 through S99.');const id=source.id.toUpperCase();if(used.has(id))fail('Source IDs must be unique.');used.add(id);}
    }
    let excerptTotal=0,nextId=1;
    return sources.map((source,index)=>{
      let id=source.id?.toUpperCase();if(!id){while(used.has('S'+nextId))nextId++;id='S'+nextId++;used.add(id);}
      const urlInput=field(source.url,'Source URL',2000),url=urlInput?safeURL(urlInput):'';
      if(urlInput&&!url)fail('Use a public HTTPS source URL without passwords, private addresses or access tokens.');
      const excerpt=field(source.excerpt,'Source excerpt',MAX_EXCERPT);excerptTotal+=excerpt.length;
      if(excerptTotal>MAX_EXCERPTS)fail('The combined source excerpts are too long.');
      if(!url&&!excerpt)fail('Each source needs a public URL or a source excerpt.');
      const title=field(source.title,'Source title',300,{fallback:''})||'Source '+(index+1);
      return{id,title,url,excerpt};
    });
  }
  function comparableURL(value){const safe=safeURL(value);if(!safe)return null;const u=new URL(safe);u.hash='';return u.href;}
  function htmlText(value){
    return clean(value.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
      .replace(/<\/(?:p|div|li|h[1-6]|section|article|blockquote|tr)\s*>/gi,'\n').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,' ')
      .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g,entity=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[entity])
      .replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,value)=>{const n=value[0].toLowerCase()==='x'?parseInt(value.slice(1),16):parseInt(value,10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';})
      .replace(/[\t ]+/g,' ').replace(/\n[\t ]+/g,'\n').replace(/\n{3,}/g,'\n\n')).slice(0,MAX_FETCH_TEXT);
  }
  async function boundedText(response,signal){
    if(Number(response.headers.get('Content-Length'))>MAX_FETCH_BYTES){await response.body?.cancel();throw Error('oversized');}
    if(!response.body)throw Error('empty');
    const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,result='';
    const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
    try{
      while(true){if(signal.aborted)throw Error('timeout');const part=await reader.read();if(signal.aborted)throw Error('timeout');if(part.done)break;size+=part.value.byteLength;if(size>MAX_FETCH_BYTES)throw Error('oversized');result+=decoder.decode(part.value,{stream:true});}
      result+=decoder.decode();return result;
    }finally{signal.removeEventListener('abort',abort);await reader.cancel().catch(()=>{});reader.releaseLock();}
  }
  async function retrieve(source,env){
    const base={id:source.id,title:source.title,url:source.url,status:'not_checked',reachable:false,evidenceOrigin:source.excerpt?'provided-excerpt':'none',contentExcerpt:source.excerpt,reason:source.url?'This public URL has not been retrieved.':'Only the supplied excerpt was available.'};
    if(!source.url)return{view:{...base,status:'provided'},material:source.excerpt?[{origin:'provided-excerpt',text:source.excerpt}]:[]};
    if(!RETRIEVAL_HOSTS.has(new URL(source.url).hostname))return{view:{...base,reason:'This host is outside the limited public-source retrieval list. Its URL and supplied excerpt remain available.'},material:source.excerpt?[{origin:'provided-excerpt',text:source.excerpt}]:[]};
    const timeout=Math.min(8000,Math.max(250,Number(env.LEARNING_SOURCE_TIMEOUT_MS)||4000)),controller=new AbortController();let timer;
    try{
      const work=(async()=>{
        const fetcher=typeof env.LEARNING_SOURCE_FETCH==='function'?env.LEARNING_SOURCE_FETCH:fetch;
        const response=await fetcher(source.url,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',headers:{Accept:'text/html, text/plain;q=0.9','User-Agent':'DegreeSteps-Source-Check/1.0'},signal:controller.signal});
        if(response.status>=300&&response.status<400){await response.body?.cancel();return{status:'not_checked',reachable:false,reason:'The source redirects. The destination was not followed or verified.'};}
        if(!response.ok){await response.body?.cancel();return{status:'unavailable',reachable:false,reason:'The source could not be read publicly.'};}
        const type=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
        if(!['text/html','text/plain','application/xhtml+xml'].includes(type)){await response.body?.cancel();return{status:'not_checked',reachable:true,reason:'The URL responded, but this file format was not read by the limited source checker.'};}
        const raw=await boundedText(response,controller.signal),text=type==='text/plain'?clean(raw).slice(0,MAX_FETCH_TEXT):htmlText(raw);
        if(text.length<40)return{status:'not_checked',reachable:true,reason:'The URL responded, but too little readable public text was available.'};
        return{status:'retrieved',reachable:true,evidenceOrigin:'retrieved-page',contentExcerpt:text.slice(0,MAX_EXCERPT),reason:'Public page text was retrieved. This does not verify its claims, credibility or a supplied excerpt.',text};
      })();
      const result=await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('timeout'));},timeout);})]);
      const{text,...view}=result;
      return{view:{...base,...view},material:[...(source.excerpt?[{origin:'provided-excerpt',text:source.excerpt}]:[]),...(text?[{origin:'retrieved-page',text}]:[])]};
    }catch{return{view:{...base,status:'unavailable',reason:'The public source could not be read within the size or time limits.'},material:source.excerpt?[{origin:'provided-excerpt',text:source.excerpt}]:[]};}
    finally{clearTimeout(timer);controller.abort();}
  }
  function words(text){return[...text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)].map(m=>({value:m[0].toLowerCase(),start:m.index,end:m.index+m[0].length}));}
  function quoteRanges(content){
    const ranges=[];for(const pattern of [/"[^"\n]{1,20000}"/g,/“[^”]{1,20000}”/g,/^\s*>[^\n]*(?:\n\s*>[^\n]*)*/gm])for(const match of content.matchAll(pattern))ranges.push([match.index,match.index+match[0].length]);return ranges;
  }
  function wordQuoteRegions(draftWords,ranges){
    // A match must not absorb common words beyond a closing quotation mark,
    // or absorb an unquoted prefix into a following quotation. Choose the
    // furthest-ending containing range, so nested quotes within a block quote
    // stay together. This sweep stays bounded even with many short quotes.
    const sorted=ranges.map(([start,end],index)=>({start,end,id:index+1})).sort((a,b)=>a.start-b.start||b.end-a.end);let cursor=0,furthest=null;
    return draftWords.map(word=>{
      while(cursor<sorted.length&&sorted[cursor].start<=word.start){const range=sorted[cursor++];if(!furthest||range.end>furthest.end)furthest=range;}
      return furthest&&word.end<=furthest.end?furthest.id:0;
    });
  }
  function identifierRanges(content){
    // URL words, including descriptive slugs, identify a resource. They are not
    // copied narrative, even when a URL is outside a bibliography.
    return[...content.matchAll(/https?:\/\/[^\s<>"'\]\)]+/gi)].map(match=>[match.index,match.index+match[0].length]);
  }
  function excludedWords(draftWords,ranges){
    const sorted=[...ranges].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),merged=[];
    for(const range of sorted){const last=merged.at(-1);if(last&&range[0]<=last[1])last[1]=Math.max(last[1],range[1]);else merged.push([...range]);}
    let cursor=0;return draftWords.map(word=>{while(cursor<merged.length&&merged[cursor][1]<=word.start)cursor++;const range=merged[cursor];return Boolean(range&&word.start>=range[0]&&word.end<=range[1]);});
  }
  const regexText=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const citationKey=value=>analysisText(value).toLowerCase().replace(/\s*&\s*/g,' and ').replace(/\s+/g,' ').trim();
  function authorLabels(author,kind){
    author=analysisText(author).replace(/[*_]/g,'').trim();if(!author||author.length>160||/[0-9()[\]{}]/.test(author))return[];
    if(!author.includes(','))return /^[\p{L}][\p{L}\p{N}\s&'’.\-]{0,100}$/u.test(author)?[author]:[];
    if(kind==='apa'){
      const names=[],pattern=/([\p{L}][\p{L}'’.\-]*(?:\s+[\p{L}][\p{L}'’.\-]*)*)\s*,\s*(?:[\p{L}]\.\s*){1,4}/gu;
      const leftover=author.replace(pattern,(_match,name)=>{names.push(name.trim());return'';});if(!names.length||names.length>8||!/^[\s,&]*(?:and[\s,&]*)*$/i.test(leftover))return[];
      return names.length===1?[names[0]]:names.length===2?[names[0]+' & '+names[1],names[0]+' and '+names[1]]:[names[0]+' et al.'];
    }
    const single=/^([\p{L}][\p{L}'’.\-]{0,60}),\s*[\p{L}][\p{L}\s'’.\-]{0,80}$/u.exec(author);return single&&!/\band\b|\bet al\b/i.test(author)?[single[1]]:[];
  }
  const APA_PREFIX=/^([\p{L}\p{N}][^?!:\n]{0,160})\.\s*\((n\.d\.|[12]\d{3}[a-z]?)(?:,\s*[\p{L}\p{N}\s-]{1,35})?\)\.\s*/iu;
  const MLA_PREFIX=/^([\p{L}\p{N}][^\n]{0,160}?)\.\s*["“*_]/u;
  const fullTitleKey=value=>analysisText(value).toLowerCase().replace(/\s+/g,' ').trim();
  function apaTitleDeclaration(value){
    const match=/^([^\n]{1,305}?)\s*\((n\.d\.|[12]\d{3}[a-z]?)(?:,\s*[\p{L}\p{N}\s-]{1,35})?\)\.\s*/iu.exec(value.slice(0,365));if(!match)return null;
    let title=match[1].trim();const separator=title.endsWith('.');if(separator)title=title.slice(0,-1).trim();
    const wrapped=/^(?:\*([^*]+)\*|_([^_]+)_|“([^”]+)”|"([^"]+)")$/.exec(title);if(wrapped)title=wrapped.slice(1).find(Boolean).trim();
    if(!separator&&!/[.!?]$/.test(title)||!title||title.length>300||/^[*_“"]|[*_”"]$/.test(title))return null;
    return{kind:'apa-title',label:title,year:match[2].toLowerCase(),titleStart:match[1].indexOf(title),titleEnd:match[1].indexOf(title)+title.length};
  }
  function apaTitleCitation(binding){
    const title=analysisText(binding.label).split(/\s+/).map(regexText).join('\\s+'),year=regexText(binding.year),label='(?:'+title+'|\\*'+title+'\\*|_'+title+'_|“'+title+'”|"'+title+'")',quotedComma='(?:“'+title+',”|"'+title+',")',inner='(?:'+label+'\\s*,|'+quotedComma+')\\s*'+year+'(?:\\s*,\\s*(?:pp?\\.|paras?\\.|chap\\.|section)\\s*[0-9ivxlcdm]+(?:\\s*[-–]\\s*[0-9ivxlcdm]+)?)?';
    return{inner,narrative:label+'\\s*\\(\\s*'+year+'\\s*\\)'};
  }
  function addTitleCitationRanges(content,bindings,ranges,quotedRanges){
    for(const[id,rows]of bindings)for(const binding of rows){
      if(binding.kind!=='apa-title')continue;const pattern=apaTitleCitation(binding),list=ranges.get(id)||[];
      for(const regex of[new RegExp('\\(\\s*'+pattern.inner+'\\s*\\)','giu'),new RegExp('(?<![\\p{L}\\p{N}])'+pattern.narrative,'giu')])for(const match of content.matchAll(regex)){
        const begin=match.index,end=begin+match[0].length;if(quotedRanges.some(([a,b])=>begin>=a&&end<=b))continue;
        // A full no-author title in its established citation is an identifier;
        // the same words outside that exact citation remain compared prose.
        list.push([begin,end]);
      }
      if(list.length)ranges.set(id,list);
    }
  }
  function bibliographyTitles(source){
    const title=analysisText(source.title),titles=[title],suffix=/\s+\|\s+([a-z0-9][a-z0-9-]{0,62})$/i.exec(title);
    if(!suffix)return titles;
    // An HTML title may append its own site's literal name. Recognize only a
    // bare/www two-label host here; unknown public/private suffixes and brand
    // aliases require stronger evidence and remain exact-title-only.
    const host=new URL(source.url).hostname.toLowerCase().replace(/^www\./,''),labels=host.split('.');
    if(labels.length!==2||!['com','org','net','edu','gov','mil','int','app','dev','ai','io','info','biz'].includes(labels[1])||suffix[1].toLowerCase()!==labels[0])return titles;
    const alias=title.slice(0,suffix.index).trim();if(alias)titles.push(alias);return titles;
  }
  function bibliographyEvidence(content,sources,verifiedSourceIds){
    const trusted=new Set(Array.isArray(verifiedSourceIds)?verifiedSourceIds.slice(0,MAX_SOURCES).filter(id=>typeof id==='string'&&/^S[1-9]\d?$/i.test(id)).map(id=>id.toUpperCase()):[]),ranges=new Map(),bindings=new Map(),declarations=new Map(),possible=[];
    if(!trusted.size)return{titleRanges:ranges,citationBindings:bindings};
    const candidates=sources.filter(source=>trusted.has(source.id)&&source.title&&comparableURL(source.url));
    const titlePattern=value=>new RegExp(analysisText(value).split(/\s+/).map(regexText).join('\\s+'),'giu');
    let active=false,start=-1,end=-1,lineCount=0,offset=0,entries=0,metadataIncomplete=false;
    function flush(){
      if(start<0)return;const begin=start,finish=end;start=-1;end=-1;lineCount=0;
      if(entries++>=128){metadataIncomplete=true;return;}
      const block=content.slice(begin,finish),links=identifierRanges(block),apaDeclaration=APA_PREFIX.exec(block.slice(0,300)),mlaDeclaration=MLA_PREFIX.exec(block.slice(0,300)),titleDeclaration=apaTitleDeclaration(block),entryBindings=[];
      // The period before an APA date is also the last personal initial's
      // period: "Netzlaw, S. (2024)" contains one period, not two.
      if(apaDeclaration)for(const label of authorLabels(apaDeclaration[1]+(apaDeclaration[1].includes(',')?'.':''),'apa'))entryBindings.push({kind:'apa',label,year:apaDeclaration[2].toLowerCase()});
      if(mlaDeclaration)for(const label of authorLabels(mlaDeclaration[1],'mla'))entryBindings.push({kind:'mla',label,year:null});
      if(titleDeclaration)entryBindings.push(titleDeclaration);
      if(links.length!==1){if(entryBindings.length)metadataIncomplete=true;return;}
      // The app may append summaries/check metadata after its last reference.
      // Recognize only the entry through its sole URL, never the trailing prose.
      const entry=block.slice(0,links[0][1]);if(entry.length>3000||entry.split('\n').length>6){if(entryBindings.length)metadataIncomplete=true;return;}
      const linkText=entry.slice(links[0][0],links[0][1]).replace(/[.,;:!?]+$/,''),url=comparableURL(linkText);if(!url){if(entryBindings.length)metadataIncomplete=true;return;}
      for(const binding of entryBindings){binding.key=binding.kind+'|'+(binding.kind==='apa-title'?fullTitleKey(binding.label):citationKey(binding.label))+'|'+(binding.year||'');const urls=declarations.get(binding.key)||new Set();urls.add(url);declarations.set(binding.key,urls);}
      for(const source of candidates){
        if(url!==comparableURL(source.url))continue;
        if(!analysisText(source.title))continue;
        for(const title of bibliographyTitles(source))for(const match of entry.matchAll(titlePattern(title))){
          const before=entry.slice(0,match.index),after=entry.slice(match.index+match[0].length);
          // Only the title position of a recognizable APA/MLA entry is exempt.
          // Other prose below a References heading stays in the comparison.
          const apa=/^[\p{L}\p{N}][^?!:\n]{0,160}\.\s*\((?:n\.d\.|[12]\d{3}[a-z]?(?:,\s*[\p{L}\p{N}\s-]{1,35})?)\)\.\s*[*_]?$/iu.test(before)&&/^[*_]?(?:\.[ \t\n]+|[ \t\n]+https?:\/\/)/i.test(after);
          const mla=/(?:(?:^[\p{L}\p{N}][^\n]{0,160}\.\s*)|^)\s*["“*_]$/u.test(before)&&/^\.?["”*_](?:[.,]\s*|\s+)/u.test(after);
          const titleFirst=titleDeclaration&&fullTitleKey(titleDeclaration.label)===fullTitleKey(source.title)&&fullTitleKey(title)===fullTitleKey(source.title)&&match.index===titleDeclaration.titleStart&&match.index+match[0].length===titleDeclaration.titleEnd;
          if(!apa&&!mla&&!titleFirst)continue;
          const list=ranges.get(source.id)||[];list.push([begin+match.index,begin+match.index+match[0].length]);ranges.set(source.id,list);
          for(const binding of entryBindings)if(binding.kind==='apa'?apa:binding.kind==='apa-title'?titleFirst:mla)possible.push({...binding,sourceId:source.id,url});
        }
      }
    }
    for(const line of content.split('\n')){
      const heading=line.trim().replace(/^#{1,6}\s*/,'').replace(/^\*\*|\*\*$/g,'').trim();
      if(/^(?:references|works cited|bibliography)\s*:?[ \t]*$/i.test(heading)){flush();active=true;}
      else if(active&&/^\s*#{1,6}\s+/.test(line)){flush();active=false;}
      else if(active){if(!line.trim())flush();else{if(start<0)start=offset;end=offset+line.length;lineCount++;}}
      offset+=line.length+1;
    }
    flush();
    if(metadataIncomplete)return{titleRanges:ranges,citationBindings:bindings};
    const idsByKey=new Map();for(const binding of possible){const ids=idsByKey.get(binding.key)||new Set();ids.add(binding.sourceId);idsByKey.set(binding.key,ids);}
    const seen=new Set();for(const binding of possible){const key=binding.sourceId+'|'+binding.key+'|'+binding.label.toLowerCase();if(seen.has(key)||declarations.get(binding.key)?.size!==1||idsByKey.get(binding.key)?.size!==1)continue;seen.add(key);const list=bindings.get(binding.sourceId)||[];if(list.length<12){list.push(binding);bindings.set(binding.sourceId,list);}}
    return{titleRanges:ranges,citationBindings:bindings};
  }
  function citations(content){
    const found=new Set();for(const marker of content.matchAll(/\[\s*S\d{1,4}(?:\s*[,;]\s*S\d{1,4})*\s*\]/gi))for(const id of marker[0].match(/S\d{1,4}/gi)||[])found.add(id.toUpperCase());return found;
  }
  function citationNear(content,start,end,id,bindings,quotedRanges){
    const localBefore=content.lastIndexOf('\n\n',start),localAfter=content.indexOf('\n\n',end),localOffset=Math.max(localBefore<0?0:localBefore+2,start-220),localSection=content.slice(localOffset,Math.min(localAfter<0?content.length:localAfter,end+220));
    if(citations(localSection).has(id))return{cited:true,basis:'source-marker'};
    // A long quotation can produce several overlap chunks. Its attribution is
    // outside the containing quotation, not necessarily beside each chunk.
    const containing=quotedRanges.filter(([a,b])=>start>=a&&end<=b).sort((a,b)=>(a[1]-a[0])-(b[1]-b[0]))[0],anchorStart=containing?.[0]??start,anchorEnd=containing?.[1]??end,before=content.lastIndexOf('\n\n',anchorStart),after=content.indexOf('\n\n',anchorEnd),offset=Math.max(before<0?0:before+2,anchorStart-600),section=content.slice(offset,Math.min(after<0?content.length:after,anchorEnd+600));
    const outsideQuote=(from,to)=>!quotedRanges.some(([a,b])=>from>=a&&to<=b);
    const nearby=(from,to)=>to>=anchorStart-220&&from<=anchorEnd+220&&outsideQuote(from,to);
    const parentheses=[...section.matchAll(/\(((?:[^()\n]|\([^()\n]{0,120}\)){1,420})\)/g)].filter(match=>match[0].length<=600&&nearby(offset+match.index,offset+match.index+match[0].length)).slice(0,16);
    for(const binding of bindings.get(id)||[]){
      const author=analysisText(binding.label).split(/\s+/).map(regexText).join('\\s+');
      if(binding.kind==='apa-title'){
        const pattern=apaTitleCitation(binding),citation=new RegExp('^'+pattern.inner+'$','iu');
        if(parentheses.some(match=>[match[1],...match[1].split(';').slice(0,8)].some(part=>citation.test(part.trim()))))return{cited:true,basis:'declared-apa-bibliography'};
        const narrative=new RegExp('(?:^|[^\\p{L}\\p{N}])'+pattern.narrative,'giu');for(const match of section.matchAll(narrative))if(nearby(offset+match.index,offset+match.index+match[0].length))return{cited:true,basis:'declared-apa-bibliography'};
      }else if(binding.kind==='apa'){
        const year=regexText(binding.year),citation=new RegExp('^'+author+'\\s*,\\s*'+year+'(?:\\s*,\\s*(?:pp?\\.|paras?\\.|chap\\.|section)\\s*[0-9ivxlcdm]+(?:\\s*[-–]\\s*[0-9ivxlcdm]+)?)?$','iu');
        if(parentheses.some(match=>match[1].split(';').slice(0,8).some(part=>citation.test(part.trim()))))return{cited:true,basis:'declared-apa-bibliography'};
        const narrative=new RegExp('(?:^|[^\\p{L}\\p{N}])'+author+'\\s*\\(\\s*'+year+'\\s*\\)','giu');
        for(const match of section.matchAll(narrative)){if(nearby(offset+match.index,offset+match.index+match[0].length))return{cited:true,basis:'declared-apa-bibliography'};}
      }else{
        const citation=new RegExp('^'+author+'(?:\\s+[0-9ivxlcdm]+(?:\\s*[-–]\\s*[0-9ivxlcdm]+)?)?$','iu');
        if(parentheses.some(match=>citation.test(match[1].trim())))return{cited:true,basis:'declared-mla-bibliography'};
      }
    }
    return{cited:false,basis:'unresolved'};
  }
  function urlsIn(content){
    const result=new Set();for(const match of content.matchAll(/https?:\/\/[^\s<>"'\]\)]+/gi)){const safe=comparableURL(match[0].replace(/[.,;:!?]+$/,''));if(safe)result.add(safe);}return result;
  }
  function findOverlaps(content,draftWords,materials,sourceId,ranges,quoteRegions,identifierMask,titleRanges,citationBindings){
    const results=[],titleMask=excludedWords(draftWords,titleRanges.get(sourceId)||[]),excluded=draftWords.map((_,index)=>identifierMask[index]||titleMask[index]),excludedCount=new Uint32Array(draftWords.length+1);
    for(let i=0;i<excluded.length;i++)excludedCount[i+1]=excludedCount[i]+(excluded[i]?1:0);
    for(const material of materials){
      const sourceText=analysisText(material.text),sourceWords=words(sourceText),index=new Map();
      for(let j=0;j<=sourceWords.length-SHINGLE;j++){const key=sourceWords.slice(j,j+SHINGLE).map(w=>w.value).join(' ');let at=index.get(key);if(!at){at=[];index.set(key,at);}if(at.length<4)at.push(j);}
      for(let i=0;i<=draftWords.length-SHINGLE;i++){
        if(excludedCount[i+SHINGLE]!==excludedCount[i])continue;
        const region=quoteRegions[i];if(quoteRegions.slice(i,i+SHINGLE).some(value=>value!==region))continue;
        const key=draftWords.slice(i,i+SHINGLE).map(w=>w.value).join(' '),positions=index.get(key);if(!positions)continue;
        let length=SHINGLE;for(const at of positions){let count=SHINGLE;while(count<120&&i+count<draftWords.length&&at+count<sourceWords.length&&!excluded[i+count]&&quoteRegions[i+count]===region&&draftWords[i+count].value===sourceWords[at+count].value)count++;length=Math.max(length,count);}
        const start=draftWords[i].start,end=draftWords[i+length-1].end,quoted=ranges.some(([a,b])=>start>=a&&end<=b),attribution=citationNear(content,start,end,sourceId,citationBindings,ranges),cited=attribution.cited;
        results.push({sourceId,text:content.slice(start,end).slice(0,1000),wordCount:length,quoted,cited,citationBasis:attribution.basis,citationMetadataVerified:false,needsQuotation:!quoted,needsCitation:!cited,needsAttribution:!quoted||!cited,evidenceOrigin:material.origin,note:quoted&&cited?attribution.basis==='source-marker'?'This matching passage is marked as a quotation with a nearby source marker.':'This matching quotation has a nearby citation mapped to its declared bibliography entry. Author, date and locator accuracy are not independently verified.':!quoted?'This wording overlaps a compared source. Review whether it needs quotation marks or a substantive rewrite, with attribution.':'This matching quotation needs a nearby source marker or an established bibliography citation.'});
        i+=length-1;if(results.length>=MAX_OVERLAPS)return results;
      }
    }
    return results;
  }
  async function check({content='',sources=[],fetchSources=false,verifiedSourceIds=[]}={},env={}){
    if(typeof content!=='string'||content.length>MAX_CONTENT)fail('The document is too large for this source check.');
    const normalized=normalize(sources),body=analysisText(content),draftWords=words(body),ranges=quoteRanges(body),quoteRegions=wordQuoteRegions(draftWords,ranges),identifierMask=excludedWords(draftWords,identifierRanges(body)),{titleRanges,citationBindings}=bibliographyEvidence(body,normalized,verifiedSourceIds),known=new Set(normalized.map(s=>s.id)),used=citations(body),urls=urlsIn(body),knownURLs=new Set(normalized.map(s=>comparableURL(s.url)).filter(Boolean));
    addTitleCitationRanges(body,citationBindings,titleRanges,ranges);
    const rows=new Array(normalized.length);let cursor=0;
    async function worker(){while(cursor<normalized.length){const i=cursor++,source=normalized[i];rows[i]=fetchSources===true?await retrieve(source,env):{view:{id:source.id,title:source.title,url:source.url,status:source.excerpt?'provided':'not_checked',reachable:false,evidenceOrigin:source.excerpt?'provided-excerpt':'none',contentExcerpt:source.excerpt,reason:source.excerpt?'Only the supplied excerpt was compared. Its source and authenticity were not independently verified.':'The URL has not been retrieved.'},material:source.excerpt?[{origin:'provided-excerpt',text:source.excerpt}]:[]};}}
    await Promise.all(Array.from({length:Math.min(3,normalized.length)},worker));
    const unique=new Map();let truncated=false;for(const row of rows){const found=findOverlaps(body,draftWords,row.material,row.view.id,ranges,quoteRegions,identifierMask,titleRanges,citationBindings);if(found.length>=MAX_OVERLAPS)truncated=true;for(const overlap of found){const key=overlap.sourceId+'|'+overlap.quoted+'|'+overlap.cited+'|'+overlap.text;if(!unique.has(key))unique.set(key,overlap);if(unique.size>=MAX_OVERLAPS){truncated=true;break;}}if(unique.size>=MAX_OVERLAPS)break;}
    const overlaps=[...unique.values()],checkedSources=rows.map(row=>({...row.view,cited:used.has(row.view.id)||Boolean(comparableURL(row.view.url)&&urls.has(comparableURL(row.view.url)))}));
    const unknownCitations=[...used].filter(id=>!known.has(id)),unknownSourceURLs=[...urls].filter(url=>!knownURLs.has(url)),uncitedSources=body?checkedSources.filter(s=>!s.cited).map(s=>s.id):[];
    const compared=rows.filter(row=>row.material.length).length,retrieved=checkedSources.filter(s=>s.status==='retrieved').length;
    return{
      status:unknownCitations.length||unknownSourceURLs.length||overlaps.some(o=>o.needsAttribution)?'needs-review':'limited-check-complete',
      checkedSources,overlaps,overlapsMayBeTruncated:truncated,unknownCitations,unknownSourceURLs,uncitedSources,
      coverage:'Compared the document with material from '+compared+' supplied sources; retrieved readable public text from '+retrieved+' sources. This is a limited source and citation check, not a comprehensive plagiarism search.',
      claimSupportVerified:false,
      citationMetadataVerified:false,
      limitations:[
        'Only supplied excerpts and successfully retrieved public page text were compared. Unlisted websites, books, paid databases and other students’ submissions were not searched.',
        'A reachable source, a source marker or an absence of overlap does not establish accuracy, originality, academic credibility or support for a claim.',
        'Verbatim matches of eight or more words are flagged for review. Common wording can match; paraphrased copying and semantic similarity may not be detected.',
        'Source markers are checked as [S1] references. Narrow APA/MLA citations may map to declared bibliography entries only when their exact title and URL match a verified source identity. This does not independently verify authors, dates, locators or claim support.',
        'Public retrieval uses an exact host allowlist, bounded text and time limits, and does not follow redirects or access signed-in content.'
      ]
    };
  }
  return{normalize,check};
})();

export function normalizeLearningSources(sources){return learningSourcesApi.normalize(sources);}
export async function checkLearningSources(input,env={}){return learningSourcesApi.check(input,env);}
