import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {checkProductionRelease,PRODUCTION_ORIGIN} from './check-production-release.mjs';
import {checkStagingRelease,STAGING_ORIGIN} from './check-staging-release.mjs';
import {STUDENT_RELEASE_ASSETS,OPTIONAL_EDITORIAL_ROUTES} from './student-release-assets.mjs';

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

const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://degreesteps.com/</loc></url></urlset>\n';
const index='<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://degreesteps.com/sitemap-site.xml</loc></sitemap><sitemap><loc>https://degreesteps.com/sitemap-insights.xml</loc></sitemap></sitemapindex>\n';
// Keep this expectation independent of the release checker. All student
// workspaces must reject indexing and caching, even for anonymous visits.
const privateRoutes=['/courses.html','/portal.html','/degree-audit.html','/plan.html','/reopen-plan.html','/start.html','/account.html'];
const responseHeaders=route=>privateRoutes.includes(route)?{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store'}:{'Cache-Control':'public, max-age=60'};
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'production-release-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const bodies=new Map([['/robots.txt','User-agent: *\nAllow: /\nDisallow: /api/\n'],['/','<h1>Reviewed production release</h1>'],['/brand.css','body { color: black; }'],['/data/credit-sources.json','{"sources":[]}'],['/data/program-catalog.json','{"programs":[]}'],['/courses.html','<h1>My courses</h1>'],['/courses.js','document.title="My courses";'],['/data/course-catalog.json','{"courses":[]}'],['/portal.html','<h1>Student portal</h1>'],['/portal.js','document.title="Student portal";'],['/guide-engine.js','const guideVersion=1;'],['/sheet-state.js','const sheetVersion=1;'],['/student-checklist.js','const checklistVersion=1;'],['/journey-engine.js','const journeyVersion=1;'],['/school.js','const schoolVersion=1;'],['/degree-audit.html','<h1>My degree requirements</h1>'],['/degree-audit.js','const requirementsEditorVersion=1;'],['/requirements-baselines.js','const requirementsBaselineVersion=1;'],['/data/requirements-baselines.json','{"baselines":[]}'],['/sheet.js','const sheetDisplayVersion=1;'],...studentReleaseRoutes.map(route=>[route,'release asset: '+route]),['/sitemap.xml',sitemap]]);
 for(const [route,body]of bodies){const file=join(root,route==='/'?'index.html':route.endsWith('/')?route+'index.html':route);await mkdir(join(file,'..'),{recursive:true});await writeFile(file,body);}
 const calls=[],logs=[];
 const fetchImpl=async(url,options)=>{
  assert.equal(new URL(url).origin,'https://degreesteps.com');assert.equal(PRODUCTION_ORIGIN,'https://degreesteps.com');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.body,undefined);assert.deepEqual(Object.keys(options.headers),['Accept-Encoding','User-Agent']);assert.equal(options.headers['User-Agent'],'DegreeSteps-Release-Verification/1.0 (+https://degreesteps.com)');
  const route=new URL(url).pathname;calls.push(route);assert(bodies.has(route),'Only fixed built public-asset routes are requested');return new Response(bodies.get(route),{headers:responseHeaders(route)});
 };
 return{root,bodies,calls,logs,options:{publicRoot:root,fetchImpl,log:entry=>logs.push(entry),attempts:1,retryDelayMs:0}};
}

test('production checks exact built bytes on fixed anonymous GET routes, including new content',async t=>{
 const f=await fixture(t);
 for(const [route,body]of [['/blog/asu-universal-learner-vs-sophia/','<h1>ASU versus Sophia</h1>'],['/credit-sources/asu-ulc/','<h1>ASU credit purchase</h1>'],['/guides/ace-nccrs-and-accreditation/','<h1>Accreditation and recommendations</h1>'],['/guides/compare-transfer-credit-sources/','<h1>Compare credit sources</h1>'],['/blog/plan-subscriptions-before-paying/','<h1>Plan subscription costs</h1>'],['/blog/sophia-study-com-straighterline-which-first/','<h1>Choose a course provider</h1>'],['/guides/transfer-credit-after-enrolling/','<h1>Outside courses after enrollment</h1>'],['/guides/earn-college-credit-in-high-school/','<h1>College credit in high school</h1>'],['/guides/military-credit-jst-ccaf/','<h1>Military credit and benefits</h1>'],['/blog/do-old-college-credits-still-count/','<h1>Older college credits</h1>']]){await mkdir(join(f.root,route),{recursive:true});await writeFile(join(f.root,route,'index.html'),body);f.bodies.set(route,body);}
 const results=await checkProductionRelease(f.options);assert.equal(results.length,f.bodies.size);assert.deepEqual(f.calls,[...f.bodies.keys()]);assert(results.every(item=>item.status===200&&item.sha256===item.expectedSha256));assert(!f.calls.some(route=>route.startsWith('/api/')));assert(!JSON.stringify(f.logs).includes('<h1>'));
});
test('staging and production verify the same routes exactly once with every optional page present',async t=>{
 const f=await fixture(t);
 for(const route of OPTIONAL_EDITORIAL_ROUTES){
  assert(!f.bodies.has(route),route+' must not be repeated or also required');
  const body='<h1>'+route+'</h1>';
  await mkdir(join(f.root,route),{recursive:true});
  await writeFile(join(f.root,route,'index.html'),body);
  f.bodies.set(route,body);
 }
 const production=await checkProductionRelease(f.options);
 const staging=await checkStagingRelease({...f.options,fetchImpl:async url=>{
  const {origin,pathname}=new URL(url);
  assert.equal(origin,STAGING_ORIGIN);
  const body=pathname==='/robots.txt'?'User-agent: *\nDisallow: /\n':f.bodies.get(pathname);
  return new Response(body,{headers:{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store'}});
 }});
 for(const rows of [staging,production])assert.deepEqual(rows.map(row=>row.route),[...f.bodies.keys()]);
});
test('requirements editor and baseline assets reject a stale deployed release',async t=>{
 for(const route of ['/degree-audit.html','/degree-audit.js','/requirements-baselines.js','/data/requirements-baselines.json','/sheet.js']){
  const f=await fixture(t);f.bodies.set(route,f.bodies.get(route)+' stale');
  await assert.rejects(checkProductionRelease(f.options),{code:'release-bytes-mismatch',route});assert.equal(f.calls.at(-1),route);
 }
});
test('a dynamic production sitemap verifies only its fixed static shard',async t=>{
 const f=await fixture(t);f.bodies.set('/sitemap.xml',index);f.bodies.set('/sitemap-site.xml',sitemap);
 const results=await checkProductionRelease(f.options);assert.equal(results.find(item=>item.route==='/sitemap.xml').index,true);assert.equal(f.calls.at(-1),'/sitemap-site.xml');
 f.bodies.set('/sitemap.xml',index.replace('https://degreesteps.com/sitemap-insights.xml','https://untrusted.example/sitemap-insights.xml'));await assert.rejects(checkProductionRelease(f.options),{code:'release-bytes-mismatch'});assert(!f.calls.includes('/sitemap-insights.xml'));
});
test('public production routes reject staging headers and robot-blocking HTML',async t=>{
 const f=await fixture(t),fetchImpl=f.options.fetchImpl;
 for(const directive of ['noindex, nofollow','googlebot: noindex','none'])await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async(url,options)=>{const response=await fetchImpl(url,options);response.headers.set('X-Robots-Tag',directive);return response;}}),{code:'production-public-indexing'});
 for(const html of ['<meta name="robots" content="noindex, follow">','<meta content="none" name="googlebot">']){
  f.bodies.set('/',html);await writeFile(join(f.root,'index.html'),html);await assert.rejects(checkProductionRelease(f.options),{code:'production-public-indexing',route:'/'});
 }
});
test('thin transfer course pages and plan-less school pages may use noindex,follow',async t=>{
 const f=await fixture(t);
 const routes=[
  '/transfer/sophia/soph-0015-english-composition-i/',
  '/schools/south-college/',
  '/schools/east-texas-aandm-university/',
  '/schools/american-intercontinental-university/',
  '/schools/antioch-university/'
 ];
 for(const route of routes){
  const html='<meta name="robots" content="noindex,follow"><h1>Reachable</h1>';
  f.bodies.set(route,html);await writeFile(join(f.root,route.slice(1)+'index.html'),html);
 }
 const results=await checkProductionRelease(f.options);
 for(const route of routes)assert(results.some(item=>item.route===route&&item.status===200),route);
});
test('workspace pages including account and degree search require private headers on production',async t=>{
 const f=await fixture(t),fetchImpl=f.options.fetchImpl;
 for(const route of privateRoutes)for(const header of ['X-Robots-Tag','Cache-Control'])await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async(url,options)=>{const response=await fetchImpl(url,options);if(new URL(url).pathname===route)response.headers.delete(header);return response;}}),{code:'production-private-page-headers',route});
});
test('staging robots are rejected remotely and before requests when present in the build',async t=>{
 const f=await fixture(t);f.bodies.set('/robots.txt','User-agent: *\nDisallow: /\n');await assert.rejects(checkProductionRelease(f.options),{code:'production-robots-block-all'});
 await writeFile(join(f.root,'robots.txt'),f.bodies.get('/robots.txt'));f.calls.length=0;await assert.rejects(checkProductionRelease(f.options),{code:'production-robots-block-all'});assert.deepEqual(f.calls,[]);
});
test('wrong release bytes retry finitely and logs omit provider body content',async t=>{
 const f=await fixture(t);f.bodies.set('/','<h1>Stale secret-looking content</h1>');await assert.rejects(checkProductionRelease({...f.options,attempts:3}),{code:'release-bytes-mismatch',route:'/'});assert.equal(f.calls.filter(route=>route==='/').length,3);assert(!JSON.stringify(f.logs).includes('secret-looking'));assert.match(f.logs.at(-1).sha256,/^[a-f0-9]{64}$/);
});
test('redirects, HTTP failures and oversized responses cannot certify production',async t=>{
 const f=await fixture(t);
 for(const status of [302,404,503])await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async()=>new Response('untrusted diagnostic',{status})}),{code:'unexpected-status'});
 await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async()=>new Response('small',{headers:{'Content-Length':'99999999'}})}),{code:'response-too-large'});
 await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(256*1024+1));controller.close();}}))}),{code:'response-too-large'});
});
test('timeouts abort, invalid bounds and missing assets fail before certification',async t=>{
 const f=await fixture(t);let signal;
 await assert.rejects(checkProductionRelease({...f.options,timeoutMs:10,fetchImpl:async(url,options)=>{signal=options.signal;return new Promise(()=>{});}}),{code:'request-timeout'});assert.equal(signal.aborted,true);
 for(const override of [{attempts:4},{timeoutMs:30001},{retryDelayMs:5001}])await assert.rejects(checkProductionRelease({...f.options,...override}),{code:'invalid-check-bounds'});
 for(const route of ['/courses.html','/portal.html','/portal.js','/guide-engine.js','/sheet-state.js','/student-checklist.js','/journey-engine.js','/school.js','/degree-audit.html','/degree-audit.js','/requirements-baselines.js','/data/requirements-baselines.json','/sheet.js']){const missing=await fixture(t);await rm(join(missing.root,route));await assert.rejects(checkProductionRelease(missing.options),{code:'built-asset-unavailable',route});assert.deepEqual(missing.calls,[]);}
});
test('the approved deploy workflow retains production confirmation and runs hosted verification',async()=>{
 const source=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.match(source,/data_migration_verified:[\s\S]*?default: false/);assert.match(source,/name: Production gate\n\s+if: env\.TARGET == 'production'/);assert.match(source,/name: Production configuration check\n\s+if: env\.TARGET == 'production'/);
 assert.match(source,/name: Verify the deployed production release\n\s+if: env\.TARGET == 'production'\n\s+run: node scripts\/check-production-release\.mjs/);assert(source.indexOf('name: Verify the deployed production release')>source.indexOf('name: Deploy Worker'));assert.match(source,/name: Verify the deployed staging release\n\s+if: env\.TARGET == 'staging'/);
});

test('the actual deployment shell explicitly activates or disables free course help without enabling checkout or changing normal deployments',async t=>{
 const source=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.match(source,/course_help_mode:\n\s+description:[^\n]+\n\s+type: choice\n\s+options: \[configured, free-beta, disabled\]\n\s+default: configured/);
 assert.match(source,/COURSE_HELP_MODE: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.course_help_mode \|\| 'configured' \}\}/);
 const section=source.split('      - name: Deploy Worker\n')[1].split('\n      - name:')[0],block=section.match(/\n        run: \|\n([\s\S]*)$/);assert(block,'Execute the real Deploy Worker run block');const script=block[1].split('\n').map(line=>line.replace(/^          /,'')).join('\n');
 const root=await mkdtemp(join(tmpdir(),'course-help-deploy-'));t.after(()=>rm(root,{recursive:true,force:true}));const bin=join(root,'bin');await mkdir(bin);await writeFile(join(bin,'npx'),'#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.CAPTURE_PATH,JSON.stringify(process.argv.slice(2)));\n',{mode:0o755});
 const base={...process.env,PATH:bin+':'+process.env.PATH,WRANGLER_CONFIG:'wrangler.jsonc',LEARNING_ENABLED:'0',LEARNING_PILOT_ENABLED:'0',LEARNING_PAYMENTS_ENABLED:'1',LEARNING_HOMEWORK_EXAMPLES_ENABLED:'',LEARNING_HOMEWORK_CACHE_ENABLED:'',HOMEWORK_EXAMPLES_OVERRIDE:'configured',HOMEWORK_CACHE_OVERRIDE:'configured',SCHOOL_INQUIRIES_ENABLED:'',PLAN_REVIEW_ENABLED:'',EMAIL_ALERTS_ENABLED:'',COACH_ENABLED:'',EMAIL_POSTAL_ADDRESS:'',COACH_DAILY_USD_CAP:'',COACH_MODEL:'',EMAIL_FROM:'',EMAIL_DAILY_CAP:'',LEARNING_DAILY_USD_CAP:'10',LEARNING_ACCOUNT_DAILY_USD_CAP:'4',LEARNING_STRIPE_MODE:'test'};
 for(const[mode,expected]of[['free-beta',['1','1','0']],['disabled',['0','0','0']],['configured',['0','0','1']],['',['0','0','1']]]){
  const capture=join(root,'args-'+(mode||'default')+'.json'),result=spawnSync('bash',['--noprofile','--norc','-e','-c',script],{env:{...base,COURSE_HELP_MODE:mode,CAPTURE_PATH:capture},encoding:'utf8',timeout:5000});assert.equal(result.status,0,result.stderr);const args=JSON.parse(await readFile(capture,'utf8')),flags=[];for(let i=0;i<args.length;i++)if(args[i]==='--var')flags.push(args[++i]);
  for(const[index,name]of['LEARNING_ENABLED','LEARNING_PILOT_ENABLED','LEARNING_PAYMENTS_ENABLED'].entries())assert.deepEqual(flags.filter(value=>value.startsWith(name+':')),[name+':'+expected[index]],mode+' must emit exactly one authoritative value for '+name);
  assert(flags.includes('LEARNING_DAILY_USD_CAP:10'));assert(flags.includes('LEARNING_ACCOUNT_DAILY_USD_CAP:4'));assert.equal(args.filter(value=>value==='deploy').length,1);assert(args.includes('wrangler.jsonc'));
 }
 for(const mode of['unknown','free-beta; echo unexpected']){const capture=join(root,'invalid-'+mode.length+'.json'),result=spawnSync('bash',['--noprofile','--norc','-e','-c',script],{env:{...base,COURSE_HELP_MODE:mode,CAPTURE_PATH:capture},encoding:'utf8',timeout:5000});assert.notEqual(result.status,0);await assert.rejects(readFile(capture),{code:'ENOENT'},'Unknown modes must stop before invoking the CLI');assert(!result.stdout.includes('unexpected\n'));}
});

test('a release that is still propagating settles once the new bytes arrive, but a release that never arrives still fails',async t=>{
 const f=await fixture(t),fresh=f.bodies.get('/sitemap.xml'),stale=fresh.replace('</urlset>','<!-- previous release --></urlset>');
 let sitemapCalls=0;
 const staleThenFresh=async(url,options)=>{const route=new URL(url).pathname;if(route==='/sitemap.xml'&&++sitemapCalls<=5)return new Response(stale,{headers:responseHeaders(route)});return f.options.fetchImpl(url,options);};
 await assert.rejects(checkProductionRelease({...f.options,fetchImpl:staleThenFresh}),{code:'release-bytes-mismatch',route:'/sitemap.xml'});
 sitemapCalls=0;f.logs.length=0;
 const results=await checkProductionRelease({...f.options,fetchImpl:staleThenFresh,attempts:3,propagationAttempts:8,propagationDelayMs:0});
 assert.equal(results.find(item=>item.route==='/sitemap.xml').sha256,results.find(item=>item.route==='/sitemap.xml').expectedSha256);
 assert.equal(f.logs.filter(entry=>entry.route==='/sitemap.xml'&&entry.result==='release-bytes-pending').length,5);assert(!JSON.stringify(f.logs).includes('previous release'));
 let stubborn=0;await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async(url,options)=>{if(new URL(url).pathname==='/sitemap.xml'){stubborn++;return new Response(stale,{headers:responseHeaders('/sitemap.xml')});}return f.options.fetchImpl(url,options);},attempts:3,propagationAttempts:4,propagationDelayMs:0}),{code:'release-bytes-mismatch',route:'/sitemap.xml'});
 assert.equal(stubborn,5);
 for(const override of [{propagationAttempts:37},{propagationAttempts:-1},{propagationDelayMs:10001}])await assert.rejects(checkProductionRelease({...f.options,...override}),{code:'invalid-check-bounds'});
});
test('only non-mismatch failures keep the short retry budget and the deploy CLI polls for propagation',async t=>{
 const f=await fixture(t);let calls=0;
 await assert.rejects(checkProductionRelease({...f.options,attempts:3,propagationAttempts:10,propagationDelayMs:0,fetchImpl:async()=>{calls++;return new Response('x',{status:503});}}),{code:'unexpected-status'});assert.equal(calls,3);
 const source=await readFile(new URL('./check-production-release.mjs',import.meta.url),'utf8');assert.match(source,/propagationAttempts:24,propagationDelayMs:5000/);
});


test('every critical student asset is mandatory and has its own exact-byte receipt',async t=>{
 assert.equal(studentReleaseRoutes.length,110);
 assert.deepEqual(STUDENT_RELEASE_ASSETS,studentReleaseRoutes.map(route=>[route,route.slice(1)+(route.endsWith('/')?'index.html':'')]));
 const f=await fixture(t),results=await checkProductionRelease(f.options);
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
  await assert.rejects(checkProductionRelease(missing.options),{code:'built-asset-unavailable',route});assert.deepEqual(missing.calls,[]);
  const stale=await fixture(t);stale.bodies.set(route,stale.bodies.get(route)+' stale');
  await assert.rejects(checkProductionRelease(stale.options),{code:'release-bytes-mismatch',route});assert.equal(stale.calls.at(-1),route);
 }
});
test('each new public student asset remains indexable on production',async t=>{
 for(const route of studentReleaseRoutes.filter(route=>!privateRoutes.includes(route))){
  const f=await fixture(t),fetchImpl=f.options.fetchImpl;
  await assert.rejects(checkProductionRelease({...f.options,fetchImpl:async(url,options)=>{const response=await fetchImpl(url,options);if(new URL(url).pathname===route)response.headers.set('X-Robots-Tag','noindex, nofollow');return response;}}),{code:'production-public-indexing',route});
 }
});
