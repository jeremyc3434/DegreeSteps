import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkStagingRelease,STAGING_ORIGIN} from './check-staging-release.mjs';
import {STUDENT_RELEASE_ASSETS} from './student-release-assets.mjs';

// Independent expected routes keep an accidentally empty or reduced required list from passing.
const studentReleaseRoutes=[
 '/blog/',
 '/blog/wgu-single-courses-prices-transfer-and-assessments/',
 '/credit-sources/wgu-single-courses/',
 '/blog/umpi-yourpace-vs-umass-global-mypath-business/',
 '/high-school/dual-enrollment/',
 '/credit-sources/google-certificates/',
 '/guides/ace-nccrs-and-accreditation/',
 '/blog/do-old-college-credits-still-count/',
 '/transfer-credit-benchmark/',
 '/data/transfer-credit-benchmark.json',
 '/degree-plans/wgu-cloud-and-network-engineering-b-s-amazon-web-services/',
 '/degree-plans/wgu-marketing/',
 '/degree-plans/liberty-business-residential/',
 '/degree-plans/liberty-criminal-justice-residential/',
 '/degree-plans/liberty-psychology-bs-residential/',
 '/guides/transfer-credit-for-campus-degrees/',
 '/cost-engine.js',
 '/plan-estimate-engine.js',
 '/plan-estimate-view.js',
 '/data/plan-estimate-rates.json',
 '/data/curricula/liberty-residential-expansion.json',
 '/data/liberty-criminal-justice-residential.json',
 '/blog/90-credit-bachelors-programs-nationwide/',
 '/guides/compare-transfer-credit-sources/',
 '/blog/plan-subscriptions-before-paying/',
 '/blog/sophia-study-com-straighterline-which-first/',
 '/credit-sources/',
 '/schools/south-college/',
 '/schools/american-intercontinental-university/',
 '/schools/antioch-university/',
 '/schools/university-of-maine-at-presque-isle/',
 '/degree-plans/umpi-ba-business-accounting/',
 '/degree-plans/umpi-ba-business-leadership/',
 '/degree-plans/umpi-ba-business-marketing/',
 '/degree-plans/umpi-ba-business-project-management/',
 '/degree-plans/umpi-ba-criminal-justice/',
 '/degree-plans/umpi-ba-psychology/',
 '/degree-plans/umpi-maol-yourpace/',
 '/schools/east-texas-aandm-university/',
 '/rankings/',
 '/rankings/campus/',
 '/rankings/military/',
 '/rankings/methodology/',
 '/data/college-rankings.json',
 '/data/rankings-expansion-priorities.json',
 '/data/baseline-index.json',
 '/data/plan-course-index.json',
 '/data/provider-coverage-report.json',
 '/data/research-priorities.json',
 '/data/research-references.json',
 '/data/transfer-maximization-report.json',
 '/data/school-insights.json',
 '/rankings.js',
 '/rankings-engine.js',
 '/rankings.css',
 '/reputation.js',
 '/data/school-reputation.json',
 '/transfer/',
 '/transfer/sophia/soph-0015-english-composition-i/',
 '/plan.html',
 '/plan-design.css',
 '/account-client.js',
 '/program-catalog.js',
 '/plan-save.js',
 '/site.js',
 '/savings-assessment.js',
 '/savings-assessment.css',
 '/savings-assessment-engine.js',
 '/data/savings-assessment.json',
 '/welcome-settings.js',
 '/admin-growth.js',
 '/growth-metrics.js',
 '/growth-dashboard.js',
 '/growth-dashboard.css',
 '/owner-console.js',
 '/privacy/',
 '/account.js',
 '/settings-design.css',
 '/home-steps.css',
 '/home-return.js',
 '/home-return.css',
 '/home-match.js',
 '/home-match.css',
 '/start.html',
 '/start.js',
 '/start.css',
 '/account.html',
 '/app-shell.js',
 '/app-shell.css',
 '/plan-email.js',
 '/plan-email.css',
 '/reopen-plan.html',
 '/reopen-plan.js',
 '/plan-starter.js',
 '/plan-starter-workspace.js',
 '/plan-starter-workspace.css',
 '/plan-starter-discovery.js',
 '/plan-home.js',
 '/plan-progress.js',
 '/course-plan-view.js',
 '/programs.js',
 '/transfer-capacity.js',
 '/data/plan-starters.json',
 '/data/curricula/tesu-international-business.json',
 '/data/curricula/umpi-pathway-kit.json',
 '/data/curricula/wgu-pathway-kit.json',
 '/public-design.css',
 '/my-courses.js',
 '/my-courses.css',
 '/course-library-engine.js',
];

const headers={'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store'};
const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://degreesteps.com/</loc></url></urlset>\n';
const index='<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<sitemap><loc>https://degreesteps.com/sitemap-site.xml</loc></sitemap>\n<sitemap><loc>https://degreesteps.com/sitemap-insights.xml</loc></sitemap>\n</sitemapindex>\n';
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'staging-release-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const bodies=new Map([['/robots.txt','User-agent: *\nDisallow: /\n'],['/','<h1>Built release</h1>'],['/brand.css','body { color: black; }'],['/data/credit-sources.json','{"sources":[]}'],['/data/program-catalog.json','{"programs":[]}'],['/courses.html','<h1>Find original courses</h1>'],['/courses.js','document.title="Original course browser";'],['/data/course-catalog.json','{"courses":[]}'],['/portal.html','<h1>Student portal</h1>'],['/portal.js','document.title="Student portal";'],['/guide-engine.js','const guideVersion=1;'],['/sheet-state.js','const sheetVersion=1;'],['/student-checklist.js','const checklistVersion=1;'],['/journey-engine.js','const journeyVersion=1;'],['/school.js','const schoolVersion=1;'],['/degree-audit.html','<h1>My degree requirements</h1>'],['/degree-audit.js','const requirementsEditorVersion=1;'],['/requirements-baselines.js','const requirementsBaselineVersion=1;'],['/data/requirements-baselines.json','{"baselines":[]}'],['/sheet.js','const sheetDisplayVersion=1;'],...studentReleaseRoutes.map(route=>[route,'release asset: '+route]),['/sitemap.xml',sitemap]]);
 for(const[route,body]of bodies){if(route==='/robots.txt')continue;const file=join(root,route==='/'?'index.html':route.endsWith('/')?route+'index.html':route);await mkdir(join(file,'..'),{recursive:true});await writeFile(file,body);}
 const calls=[],logs=[];
 const fetchImpl=async(url,options)=>{
  assert.equal(new URL(url).origin,STAGING_ORIGIN);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
  assert.equal(options.body,undefined);assert.deepEqual(Object.keys(options.headers),['Accept-Encoding']);
  const route=new URL(url).pathname;calls.push(route);assert(bodies.has(route),'Only built allowlisted public routes are requested');return new Response(bodies.get(route),{headers});
 };
 return{root,bodies,calls,logs,options:{publicRoot:root,fetchImpl,log:entry=>logs.push(entry),attempts:1,retryDelayMs:0}};
}

test('staging proof compares built bytes with fixed anonymous GETs and includes present editorial assets',async t=>{
 const f=await fixture(t);
 for(const [route,body]of [['/blog/asu-universal-learner-vs-sophia/','<h1>ASU Universal Learner versus Sophia</h1>'],['/credit-sources/google-certificates/','<h1>A reviewed certificate source</h1>'],['/credit-sources/christian-leaders/','<h1>CLI academic credit requires an eligible transcript route</h1>'],['/credit-sources/asu-ulc/','<h1>ASU credit purchase and eligibility</h1>'],['/guides/transfer-credit-after-enrolling/','<h1>Outside courses after enrollment</h1>'],['/guides/earn-college-credit-in-high-school/','<h1>College credit in high school</h1>'],['/guides/military-credit-jst-ccaf/','<h1>Military credit and benefits</h1>'],['/blog/do-old-college-credits-still-count/','<h1>Older college credits</h1>']]){await mkdir(join(f.root,route),{recursive:true});await writeFile(join(f.root,route,'index.html'),body);f.bodies.set(route,body);}
 const results=await checkStagingRelease(f.options);assert.equal(results.length,f.bodies.size);assert.deepEqual(f.calls,[...f.bodies.keys()]);
 assert(results.every(item=>item.sha256===item.expectedSha256&&item.status===200));assert.equal(f.logs.length,f.bodies.size);
 assert(!JSON.stringify(f.logs).includes('<h1>'));assert(!f.calls.some(path=>path.startsWith('/api/')));
});
test('requirements editor and baseline assets must match the deployed release and retain staging privacy',async t=>{
 for(const route of ['/degree-audit.html','/degree-audit.js','/requirements-baselines.js','/data/requirements-baselines.json','/sheet.js']){
  const stale=await fixture(t);stale.bodies.set(route,stale.bodies.get(route)+' stale');
  await assert.rejects(checkStagingRelease(stale.options),{code:'release-bytes-mismatch',route});assert.equal(stale.calls.at(-1),route);
  const privacy=await fixture(t),fetchImpl=privacy.options.fetchImpl;
  await assert.rejects(checkStagingRelease({...privacy.options,fetchImpl:async(url,options)=>{const response=await fetchImpl(url,options);if(new URL(url).pathname===route)response.headers.delete('X-Robots-Tag');return response;}}),{code:'staging-privacy-headers',route});
 }
});
test('a dynamic sitemap index verifies the fixed static shard without following returned URLs',async t=>{
 const f=await fixture(t);f.bodies.set('/sitemap.xml',index);f.bodies.set('/sitemap-site.xml',sitemap);
 const result=await checkStagingRelease(f.options);assert.equal(result.find(item=>item.route==='/sitemap.xml').index,true);assert.equal(f.calls.at(-1),'/sitemap-site.xml');
 f.bodies.set('/sitemap.xml',index.replace('https://degreesteps.com/sitemap-insights.xml','https://untrusted.example/sitemap-insights.xml'));
 await assert.rejects(checkStagingRelease(f.options),{code:'release-bytes-mismatch'});assert(!f.calls.includes('/sitemap-insights.xml'));
 f.bodies.set('/sitemap.xml',index);f.bodies.set('/sitemap-site.xml',sitemap.replace('degreesteps.com','stale.example'));
 await assert.rejects(checkStagingRelease(f.options),{code:'release-bytes-mismatch',route:'/sitemap-site.xml'});
});
test('a stale release retries within the bound and reports only route, status and hashes',async t=>{
 const f=await fixture(t);f.bodies.set('/','<h1>Old release with private-looking source content</h1>');
 await assert.rejects(checkStagingRelease({...f.options,attempts:3}),{code:'release-bytes-mismatch',route:'/'});
 assert.equal(f.calls.filter(path=>path==='/').length,3);assert.equal(f.calls.includes('/brand.css'),false);
 assert(!JSON.stringify(f.logs).includes('private-looking'));assert.match(f.logs.at(-1).sha256,/^[a-f0-9]{64}$/);
});
test('a newly propagated release succeeds on a bounded retry',async t=>{
 const f=await fixture(t),fetchImpl=f.options.fetchImpl;let rootCalls=0;
 const result=await checkStagingRelease({...f.options,attempts:2,fetchImpl:async(url,options)=>{if(new URL(url).pathname==='/'&&rootCalls++===0)return new Response('stale',{headers});return fetchImpl(url,options);}});
 assert.equal(rootCalls,2);assert.equal(result.length,f.bodies.size);
});
test('response bounds grow with a legitimate multi-megabyte built catalog',async t=>{
 const f=await fixture(t),body=JSON.stringify({programs:[],notes:'a'.repeat(4*1024*1024)});
 await writeFile(join(f.root,'data/program-catalog.json'),body);f.bodies.set('/data/program-catalog.json',body);
 const results=await checkStagingRelease(f.options);assert.equal(results.find(item=>item.route==='/data/program-catalog.json').sha256,results.find(item=>item.route==='/data/program-catalog.json').expectedSha256);
});
test('robots must disallow every crawler and every route must retain staging privacy headers',async t=>{
 const f=await fixture(t),fetchImpl=f.options.fetchImpl;
 f.bodies.set('/robots.txt','User-agent: *\nAllow: /\n');await assert.rejects(checkStagingRelease(f.options),{code:'robots-disallow-all'});
 f.bodies.set('/robots.txt','User-agent: *\nDisallow: /\n');
 for(const changed of [{'X-Robots-Tag':'noindex','Cache-Control':'no-store'},{'X-Robots-Tag':'nofollow','Cache-Control':'no-store'},{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'public, max-age=60'}]){
  await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async(url,options)=>{await fetchImpl(url,options);return new Response(f.bodies.get(new URL(url).pathname),{headers:changed});}}),{code:'staging-privacy-headers'});
 }
});
test('HTTP failures, redirects and oversized streamed bodies cannot pass as a release',async t=>{
 const f=await fixture(t);
 for(const status of [302,404,503])await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async()=>new Response('untrusted diagnostic',{status,headers})}),{code:'unexpected-status'});
 await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async()=>new Response('small',{headers:{...headers,'Content-Length':'9999999'}})}),{code:'response-too-large'});
 await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(256*1024+1));controller.close();}}),{headers})}),{code:'response-too-large'});
 assert(!JSON.stringify(f.logs).includes('untrusted diagnostic'));
});
test('the deadline aborts a stalled request and provider diagnostics are not logged',async t=>{
 const f=await fixture(t);let signal;
 await assert.rejects(checkStagingRelease({...f.options,timeoutMs:10,fetchImpl:async(url,options)=>{signal=options.signal;return new Promise(()=>{});}}),{code:'request-timeout'});assert.equal(signal.aborted,true);
 await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async()=>{throw Error('secret provider diagnostic');}}),{code:'request-failed'});assert(!JSON.stringify(f.logs).includes('secret provider'));
});
test('a missing mandatory build artifact fails before any network request',async t=>{
 for(const route of ['/data/program-catalog.json','/courses.html','/courses.js','/data/course-catalog.json','/portal.html','/portal.js','/guide-engine.js','/sheet-state.js','/student-checklist.js','/journey-engine.js','/school.js','/degree-audit.html','/degree-audit.js','/requirements-baselines.js','/data/requirements-baselines.json','/sheet.js']){const f=await fixture(t);await rm(join(f.root,route));await assert.rejects(checkStagingRelease(f.options),{code:'built-asset-unavailable',route});assert.deepEqual(f.calls,[]);}
});
test('a staging release that is still propagating settles once the new bytes arrive',async t=>{
 const f=await fixture(t);let seen=0;
 const staleThenFresh=async(url,options)=>{if(new URL(url).pathname==='/brand.css'&&++seen<=3)return new Response('body { color: red; }',{headers});return f.options.fetchImpl(url,options);};
 await assert.rejects(checkStagingRelease({...f.options,fetchImpl:staleThenFresh}),{code:'release-bytes-mismatch',route:'/brand.css'});
 seen=0;const results=await checkStagingRelease({...f.options,fetchImpl:staleThenFresh,attempts:2,propagationAttempts:6,propagationDelayMs:0});
 assert(results.every(item=>item.sha256===item.expectedSha256||item.index));assert.equal(f.logs.filter(entry=>entry.result==='release-bytes-pending').length,3);
 for(const override of [{propagationAttempts:37},{propagationDelayMs:10001}])await assert.rejects(checkStagingRelease({...f.options,...override}),{code:'invalid-check-bounds'});
});


test('every critical student asset is mandatory and has its own exact-byte receipt',async t=>{
 assert.equal(studentReleaseRoutes.length,110);
 assert.deepEqual(STUDENT_RELEASE_ASSETS,studentReleaseRoutes.map(route=>[route,route.slice(1)+(route.endsWith('/')?'index.html':'')]));
 const f=await fixture(t),results=await checkStagingRelease(f.options);
 for(const route of studentReleaseRoutes){
  const receipt=results.filter(item=>item.route===route);assert.equal(receipt.length,1,route+' must be verified exactly once');
  assert.equal(receipt[0].status,200);assert.match(receipt[0].expectedSha256,/^[a-f0-9]{64}$/);assert.equal(receipt[0].sha256,receipt[0].expectedSha256);
  assert.equal(f.logs.filter(item=>item.route===route&&item.result==='verified').length,1);
 }
});
test('each critical student artifact fails closed when absent locally or stale on the host',async t=>{
 for(const route of studentReleaseRoutes){
  const missing=await fixture(t),file=route.endsWith('/')?route+'index.html':route;
  await rm(join(missing.root,file));
  await assert.rejects(checkStagingRelease(missing.options),{code:'built-asset-unavailable',route});assert.deepEqual(missing.calls,[]);
  const stale=await fixture(t);stale.bodies.set(route,stale.bodies.get(route)+' stale');
  await assert.rejects(checkStagingRelease(stale.options),{code:'release-bytes-mismatch',route});assert.equal(stale.calls.at(-1),route);
 }
});
test('each new student asset retains staging privacy protections',async t=>{
 for(const route of studentReleaseRoutes){
  const f=await fixture(t),fetchImpl=f.options.fetchImpl;
  await assert.rejects(checkStagingRelease({...f.options,fetchImpl:async(url,options)=>{const response=await fetchImpl(url,options);if(new URL(url).pathname===route)response.headers.delete('X-Robots-Tag');return response;}}),{code:'staging-privacy-headers',route});
 }
});
