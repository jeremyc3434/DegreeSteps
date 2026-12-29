/** GET-only exact-release proof for the fixed production host; never reads account APIs. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {STUDENT_RELEASE_ASSETS} from './student-release-assets.mjs';

export const PRODUCTION_ORIGIN='https://degreesteps.com';
const PUBLIC_ORIGIN='https://degreesteps.com',MAX_LOCAL_BYTES=16*1024*1024;
const required=[['/robots.txt','robots.txt'],['/','index.html'],['/brand.css','brand.css'],['/data/credit-sources.json','data/credit-sources.json'],['/data/program-catalog.json','data/program-catalog.json'],['/courses.html','courses.html'],['/courses.js','courses.js'],['/data/course-catalog.json','data/course-catalog.json'],['/portal.html','portal.html'],['/portal.js','portal.js'],['/guide-engine.js','guide-engine.js'],['/sheet-state.js','sheet-state.js'],['/student-checklist.js','student-checklist.js'],['/journey-engine.js','journey-engine.js'],['/school.js','school.js'],['/degree-audit.html','degree-audit.html'],['/degree-audit.js','degree-audit.js'],['/requirements-baselines.js','requirements-baselines.js'],['/data/requirements-baselines.json','data/requirements-baselines.json'],['/sheet.js','sheet.js'],...STUDENT_RELEASE_ASSETS,['/sitemap.xml','sitemap.xml']];
const optional=[
 '/homeschool/',
 '/high-school/dual-enrollment/',
 '/high-school/homeschool-dual-enrollment/',
 '/high-school/homeschool-dual-enrollment/application-checklist/',
 '/high-school/homeschool-dual-enrollment/course-examples/',
 '/high-school/homeschool-dual-enrollment/first-semester/',
 '/high-school/homeschool-dual-enrollment/florida/',
 '/high-school/homeschool-dual-enrollment/north-carolina/',
 '/high-school/homeschool-dual-enrollment/ohio/',
 '/high-school/homeschool-dual-enrollment/transcript-worksheet/',
 '/blog/maine-90-credit-applied-bachelors-degrees/',
 '/blog/wgu-single-courses-prices-transfer-and-assessments/',
 '/blog/purdue-global-exceltrack-and-professional-studies-subscription-costs/',
 '/blog/umpi-yourpace-vs-umass-global-mypath-business/',
 '/blog/asu-universal-learner-vs-sophia/',
 '/credit-sources/google-certificates/',
 '/credit-sources/wgu-single-courses/',
 '/credit-sources/christian-leaders/',
 '/credit-sources/asu-ulc/',
 '/guides/ace-nccrs-and-accreditation/',
 '/guides/compare-transfer-credit-sources/',
 '/blog/plan-subscriptions-before-paying/',
 '/blog/sophia-study-com-straighterline-which-first/',
 '/guides/transfer-credit-after-enrolling/',
 '/guides/earn-college-credit-in-high-school/',
 '/guides/military-credit-jst-ccaf/',
 '/blog/do-old-college-credits-still-count/'
];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=(code,details={})=>Object.assign(Error(code),{code,...details});
const pause=ms=>new Promise(accept=>setTimeout(accept,ms));

function publicIndexing(route,headers,body){
 const directives=(headers.get('x-robots-tag')||'').toLowerCase();
 if(['/courses.html','/portal.html','/degree-audit.html','/plan.html','/reopen-plan.html','/start.html','/account.html'].includes(route)){
  const tokens=directives.split(',').map(value=>value.trim());
  if(!tokens.includes('noindex')||!tokens.includes('nofollow')||!(headers.get('cache-control')||'').toLowerCase().split(',').map(value=>value.trim()).includes('no-store'))throw fail('production-private-page-headers');
  return;
 }
 if(/\b(?:noindex|nofollow|none)\b/.test(directives))throw fail('production-public-indexing');
 // Thin course pages and school pages without a published plan stay reachable
 // with noindex,follow. Every other public HTML route must remain indexable.
 const allowsNoindexFollow=/^\/transfer\/[^/]+\/[^/]+\/$/.test(route)||/^\/schools\/[^/]+\/$/.test(route)||/^\/careers(?:\/|$)/.test(route)||/^\/high-school\//.test(route)||route==='/programs.html'||/^\/credit-sources\/[^/]+\/$/.test(route);
 if(route==='/'||route.endsWith('/'))for(const meta of body.toString('utf8').match(/<meta\b[^>]*>/gi)||[]){
  const attrs=Object.fromEntries([...meta.matchAll(/([a-z-]+)\s*=\s*["']([^"']*)["']/gi)].map(row=>[row[1].toLowerCase(),row[2].toLowerCase()]));
  if(!['robots','googlebot','bingbot'].includes(attrs.name))continue;
  const content=attrs.content||'';
  if(allowsNoindexFollow&&/\bnoindex\b/.test(content)&&/\bfollow\b/.test(content)&&!/\bnofollow\b/.test(content)&&!/\bnone\b/.test(content))continue;
  if(/\b(?:noindex|nofollow|none)\b/.test(content))throw fail('production-public-indexing');
 }
 if(route==='/robots.txt'&&/^\s*Disallow:\s*\/\s*(?:#.*)?$/im.test(body.toString('utf8')))throw fail('production-robots-block-all');
}
function sitemapIndex(bytes){
 const xml=bytes.toString('utf8'),match=xml.match(/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">([\s\S]*)<\/sitemapindex>\s*$/);
 if(!match)return false;
 const row=/<sitemap>\s*<loc>([^<]+)<\/loc>\s*<\/sitemap>/g,urls=[...match[1].matchAll(row)].map(item=>item[1]);
 if(match[1].replace(row,'').trim()||urls.length<2||urls.length>101||new Set(urls).size!==urls.length||urls[0]!==PUBLIC_ORIGIN+'/sitemap-site.xml')return false;
 return urls.slice(1).every(value=>{
  try{const url=new URL(value);return url.origin===PUBLIC_ORIGIN&&!url.username&&!url.password&&!url.hash&&url.pathname==='/sitemap-insights.xml'&&(!url.search||/^\?cursor=[A-Za-z0-9_-]{1,300}$/.test(url.search))&&url.href===value;}catch{return false;}
 });
}
async function boundedBody(response,limit){
 const declared=Number(response.headers.get('content-length'));
 if(declared>limit)throw fail('response-too-large');
 if(!response.body)throw fail('empty-response');
 const chunks=[];let size=0;
 for await(const chunk of response.body){size+=chunk.byteLength;if(size>limit)throw fail('response-too-large');chunks.push(Buffer.from(chunk));}
 return Buffer.concat(chunks);
}

export async function checkProductionRelease({publicRoot=resolve(import.meta.dirname,'../outputs/cloudflare/public'),fetchImpl=globalThis.fetch,log=()=>{},attempts=3,timeoutMs=10000,retryDelayMs=2000,propagationAttempts=0,propagationDelayMs=5000}={}){
 if(!Number.isInteger(propagationAttempts)||propagationAttempts<0||propagationAttempts>36||!Number.isInteger(propagationDelayMs)||propagationDelayMs<0||propagationDelayMs>10000)throw fail('invalid-check-bounds');
 if(!Number.isInteger(attempts)||attempts<1||attempts>3||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||!Number.isInteger(retryDelayMs)||retryDelayMs<0||retryDelayMs>5000)throw fail('invalid-check-bounds');
 // Complete the local preflight before any hosted request. Optional editorial
 // routes are checked whenever their built assets belong to this release.
 const entries=[];
 for(const [route,file]of [...required,...optional.map(route=>[route,route.slice(1)+'index.html'])]){
  let bytes;try{bytes=await readFile(resolve(publicRoot,file));}catch(error){if(optional.includes(route)&&error.code==='ENOENT')continue;throw fail('built-asset-unavailable',{route});}
  if(!bytes.length||bytes.length>MAX_LOCAL_BYTES)throw fail('built-asset-size',{route});
  if(route==='/robots.txt'&&/^\s*Disallow:\s*\/\s*(?:#.*)?$/im.test(bytes.toString('utf8')))throw fail('production-robots-block-all',{route});
  entries.push({route,bytes});
 }
 async function verify({route,bytes}){
  const expectedSha256=hash(bytes),limit=Math.max(256*1024,bytes.length+64*1024);
  // A freshly deployed Worker version can take a short while to replace the previous one at every edge location,
  // so a byte mismatch gets extra, bounded polling (propagationAttempts x propagationDelayMs) before it fails the
  // release. Other failures keep the ordinary short retry budget, and a release whose bytes never arrive still fails.
  let attempt=0,settling=0;
  for(;;){
   attempt++;
   const controller=new AbortController();let timer,status=null,sha256=null;
   try{
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(fail('request-timeout'));controller.abort();},timeoutMs);});
    const received=(async()=>{
     const response=await fetchImpl(PRODUCTION_ORIGIN+route,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{'Accept-Encoding':'identity','User-Agent':'DegreeSteps-Release-Verification/1.0 (+https://degreesteps.com)'},signal:controller.signal});
     status=response.status;if(status!==200)throw fail('unexpected-status');
     const body=await boundedBody(response,limit);sha256=hash(body);publicIndexing(route,response.headers,body);
     const index=route==='/sitemap.xml'&&!body.equals(bytes)&&sitemapIndex(body);
     if(!body.equals(bytes)&&!index)throw fail('release-bytes-mismatch');
     return {route,status,sha256,expectedSha256,index:!!index};
    })();
    const result=await Promise.race([received,timeout]);log({route,status,sha256,expectedSha256,result:result.index?'sitemap-index':'verified'});return result;
   }catch(error){
    const code=error.code&&/^(?:request-timeout|unexpected-status|production-private-page-headers|production-public-indexing|production-robots-block-all|response-too-large|empty-response|release-bytes-mismatch)$/.test(error.code)?error.code:'request-failed';
    const settle=code==='release-bytes-mismatch'&&settling<propagationAttempts;
    log({route,status,sha256,expectedSha256,result:settle?'release-bytes-pending':code});
    if(settle){settling++;clearTimeout(timer);controller.abort();await pause(propagationDelayMs);continue;}
    if(attempt>=attempts)throw fail(code,{route,status,sha256,expectedSha256});
   }finally{clearTimeout(timer);controller.abort();}
   await pause(retryDelayMs);
  }
 }
 const results=[];
 for(const entry of entries){
  const result=await verify(entry);results.push(result);
  // Owner-published insights can turn the root sitemap into an index. Only this
  // fixed production route is fetched; response-supplied links are never followed.
  if(result.index)results.push(await verify({route:'/sitemap-site.xml',bytes:entry.bytes}));
 }
 return results;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==2)throw fail('unsupported-arguments');await checkProductionRelease({log:entry=>console.log(JSON.stringify(entry)),propagationAttempts:24,propagationDelayMs:5000});}
 catch(error){console.error(JSON.stringify({route:error.route||null,status:error.status??null,sha256:error.sha256||null,result:error.code||'check-failed'}));process.exitCode=1;}
}
