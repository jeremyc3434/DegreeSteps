import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {resolve} from 'node:path';
import {runReleaseCoreChecks} from './run-release-core-checks.mjs';

const repo='jeremyc3434/DegreeSteps',head='a'.repeat(40),token='synthetic-github-token';
const baseEnv={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:head,GH_TOKEN:token};
const run=()=>({id:101,run_number:10,run_attempt:1,head_sha:head,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',repository:{full_name:repo},head_repository:{full_name:repo},status:'completed',conclusion:'success'});
const job=()=>({name:'core',run_id:101,run_attempt:1,head_sha:head,status:'completed',conclusion:'success',steps:['Check tracked source safety','Build and validate generated sources','Run non-browser core tests'].map(name=>({name,status:'completed',conclusion:'success'}))});

function check({env={},runs=[run()],jobs=[job()],response,exitCode=0,signal=null,spawnError=false}={}){
 const calls={fetch:[],spawn:[],logs:[]};
 const promise=runReleaseCoreChecks({env:{...baseEnv,...env},log:line=>calls.logs.push(line),fetchImpl:async(url,options)=>{
  const parsed=new URL(url);assert.equal(parsed.origin,'https://api.github.com');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert(options.signal instanceof AbortSignal);assert.equal(options.headers.Authorization,'Bearer '+token);
  calls.fetch.push(parsed.pathname+parsed.search);
  if(response)return response(parsed,calls.fetch.length);
  if(parsed.pathname.endsWith('/runs'))return Response.json({total_count:runs.length,workflow_runs:runs});
  assert.equal(parsed.pathname,'/repos/'+repo+'/actions/runs/101/jobs');assert.equal(parsed.search,'?filter=latest&per_page=100');return Response.json({total_count:jobs.length,jobs});
 },spawnImpl:(command,args,options)=>{
  assert.equal(command,process.execPath);assert.deepEqual(args,['scripts/test-core.mjs']);assert.equal(options.cwd,resolve(import.meta.dirname,'..'));assert.equal(options.stdio,'inherit');assert.equal(options.shell,undefined);
  assert.equal(Object.hasOwn(options.env,'GH_TOKEN'),false,'The metadata credential must not reach the full test child.');assert.equal(options.env.PATH,process.env.PATH);
  calls.spawn.push({command,args});const child=new EventEmitter();queueMicrotask(()=>spawnError?child.emit('error',Error('synthetic failure')):child.emit('close',exitCode,signal));return child;
 }});
 return{promise,calls};
}
async function expectFull(options,fetches){const h=check(options);assert.deepEqual(await h.promise,{mode:'full-tests',exitCode:options?.exitCode??0});assert.equal(h.calls.spawn.length,1,'The original full Core command actually runs.');if(fetches!==undefined)assert.equal(h.calls.fetch.length,fetches);assert(!h.calls.logs.join('\n').includes(token));return h;}

for(const flags of [{SCHOOL_INQUIRIES_ENABLED:'1'},{PLAN_REVIEW_ENABLED:'1'},{SCHOOL_INQUIRIES_ENABLED:'1',PLAN_REVIEW_ENABLED:'1'}])test('nondefault built disclosure settings require their own full suite: '+JSON.stringify(flags),async()=>{await expectFull({env:flags},0);});
test('explicit disabled build settings retain exact-main reuse',async()=>{const h=check({env:{SCHOOL_INQUIRIES_ENABLED:'0',PLAN_REVIEW_ENABLED:'0'}});assert.deepEqual(await h.promise,{mode:'reused',exitCode:0});assert.equal(h.calls.spawn.length,0);});

test('only successful exact-main push Core evidence reuses the completed suite',async()=>{
 const h=check();assert.deepEqual(await h.promise,{mode:'reused',exitCode:0});assert.equal(h.calls.spawn.length,0);assert.equal(h.calls.fetch.length,2);
 const summary=JSON.parse(h.calls.logs[0]);assert.equal(summary.headSha,head);assert.equal(summary.runUrl,'https://github.com/'+repo+'/actions/runs/101');assert(!JSON.stringify(h.calls.logs).includes(token));
 assert(h.calls.fetch[0].includes('head_sha='+head));
});

for(const[name,env]of[
 ['local execution',{GITHUB_ACTIONS:undefined}],['no token',{GH_TOKEN:''}],['wrong caller repository',{GITHUB_REPOSITORY:'fork/DegreeSteps'}],['non-main caller',{GITHUB_REF:'refs/heads/feature'}],['pull-request caller',{GITHUB_EVENT_NAME:'pull_request'}],['invalid caller SHA',{GITHUB_SHA:'main'}],
])test(name+' runs the original full suite without any API request',()=>expectFull({env},0));

for(const[name,change]of[
 ['stale SHA',{head_sha:'b'.repeat(40)}],['wrong workflow',{path:'.github/workflows/editorial-browser.yml'}],['wrong branch',{head_branch:'feature'}],['PR evidence',{event:'pull_request'}],['wrong repository',{repository:{full_name:'fork/DegreeSteps'}}],['fork source',{head_repository:{full_name:'fork/DegreeSteps'}}],['missing run identity',{id:null}],
])test(name+' cannot replace the release Core suite',()=>expectFull({runs:[{...run(),...change}]},1));

test('a pending latest eligible run cannot reuse an older successful run or wait for CI',()=>expectFull({runs:[run(),{...run(),id:102,run_number:11,status:'in_progress',conclusion:null}]},1));
for(const[name,change]of[['missing attempt',{run_attempt:undefined}],['missing run number',{run_number:undefined}],['missing repository',{repository:undefined}]])test('malformed newer '+name+' cannot expose an older successful run',()=>expectFull({runs:[run(),{...run(),id:102,run_number:11,conclusion:'failure',...change}]},1));
test('malformed identity types cannot expose an older successful run',()=>expectFull({runs:[run(),{...run(),id:102,run_number:11,head_branch:123,conclusion:'failure'}]},1));
test('duplicate run identities cannot hide a failed attempt behind a pass',()=>expectFull({runs:[run(),{...run(),conclusion:'failure'}]},1));
test('missing eligible evidence runs the full suite',()=>expectFull({runs:[]},1));
test('skipped or neutral evidence runs the full suite',()=>expectFull({runs:[{...run(),conclusion:'skipped'}]},1));

for(const conclusion of['failure','cancelled','timed_out','action_required'])test('latest exact-main '+conclusion+' blocks deployment instead of hiding a failed run',async()=>{
 const h=check({runs:[run(),{...run(),id:102,run_number:11,conclusion}]});await assert.rejects(h.promise,/latest exact-main Core check did not succeed/);assert.equal(h.calls.spawn.length,0);assert.equal(h.calls.fetch.length,1);
 assert(!h.calls.logs.join('\n').includes(token));
});

for(const[name,change]of[
 ['wrong job',{name:'public-pages'}],['stale job SHA',{head_sha:'b'.repeat(40)}],['wrong run ID',{run_id:102}],['stale attempt',{run_attempt:2}],['incomplete job',{status:'in_progress'}],['failed job',{conclusion:'failure'}],['missing Core step',{steps:job().steps.slice(0,2)}],['skipped Core step',{steps:job().steps.map(s=>s.name==='Run non-browser core tests'?{...s,conclusion:'skipped'}:s)}],['failed source check',{steps:job().steps.map((s,i)=>i? s:{...s,conclusion:'failure'})}],['incomplete build',{steps:job().steps.map((s,i)=>i===1?{...s,status:'in_progress'}:s)}],
])test(name+' cannot satisfy successful Core evidence',()=>expectFull({jobs:[{...job(),...change}]},2));
test('ambiguous duplicate Core jobs fall back to the full suite',()=>expectFull({jobs:[job(),job()]},2));
test('mixed Core job attempts cannot hide a failed job',()=>expectFull({jobs:[job(),{...job(),run_attempt:2,conclusion:'failure'}]},2));
for(const conclusion of['success','failure','skipped'])test('duplicate required Core step with '+conclusion+' cannot satisfy evidence',()=>expectFull({jobs:[{...job(),steps:[...job().steps,{name:'Run non-browser core tests',status:'completed',conclusion}]}]},2));

for(const status of[403,429,500])test('GitHub HTTP'+status+' falls back to real full Core execution',()=>expectFull({response:()=>Response.json({error:'synthetic'}, {status})},1));
test('a redirect/network exception never substitutes for Core tests',()=>expectFull({response:()=>{throw Error('synthetic unavailable '+token);}},1));
test('malformed JSON falls back without logging response bodies',()=>expectFull({response:()=>new Response('{synthetic '+token)},1));
test('declared oversized metadata falls back',()=>expectFull({response:()=>new Response('{}',{headers:{'content-length':String(2*1024*1024)}})},1));
test('actual response streaming is bounded independently of content-length',()=>expectFull({response:()=>new Response('x'.repeat(1024*1024+1))},1));
test('unbounded or incomplete run-list metadata cannot skip Core',()=>expectFull({response:()=>Response.json({total_count:101,workflow_runs:[run()]})},1));
test('unavailable job evidence falls back after a valid run',()=>expectFull({response:(_url,n)=>n===1?Response.json({total_count:1,workflow_runs:[run()]}):Response.json({error:'synthetic'},{status:503})},2));
test('the full Core child failure exit code is preserved',()=>expectFull({runs:[],exitCode:7},1));
test('a signalled full suite fails the release',async()=>{const h=check({runs:[],signal:'SIGTERM'});assert.deepEqual(await h.promise,{mode:'full-tests',exitCode:1});assert.equal(h.calls.spawn.length,1);});
test('failure to start the full suite cannot pass the release',async()=>{const h=check({runs:[],spawnError:true});await assert.rejects(h.promise,/Could not start the full Core suite/);assert.equal(h.calls.spawn.length,1);});
test('fallback strips a metadata token present in the actual parent environment',async()=>{
 const prior=process.env.GH_TOKEN;process.env.GH_TOKEN=token;
 try{await expectFull({env:{GH_TOKEN:''}},0);}finally{if(prior===undefined)delete process.env.GH_TOKEN;else process.env.GH_TOKEN=prior;}
});
