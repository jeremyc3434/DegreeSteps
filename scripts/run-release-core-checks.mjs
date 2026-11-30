/** Reuse an exact-main successful Core run, otherwise run the original full suite. */
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const repo='jeremyc3434/DegreeSteps', root=resolve(import.meta.dirname,'..');
const requiredSteps=['Check tracked source safety','Build and validate generated sources','Run non-browser core tests'];
class KnownCoreFailure extends Error {}
const positive=value=>Number.isSafeInteger(value)&&value>0;

export async function runReleaseCoreChecks({env=process.env,fetchImpl=globalThis.fetch,spawnImpl=spawn,log=console.log}={}){
 const head=env.GITHUB_SHA;
 const trusted=env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==='refs/heads/main'&&
  ['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)&&/^[a-f0-9]{40}$/.test(head||'')&&env.GH_TOKEN&&
  env.SCHOOL_INQUIRIES_ENABLED!=='1'&&env.PLAN_REVIEW_ENABLED!=='1';
 let reused=null;
 if(trusted)try{
  async function api(path){
   const response=await fetchImpl('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'DegreeSteps-Release-Core-Checks/1.0'}});
   if(!response.ok||Number(response.headers.get('content-length')||0)>1024*1024)throw Error('Core metadata unavailable');
   let size=0;const chunks=[];
   for await(const chunk of response.body||[]){size+=chunk.byteLength;if(size>1024*1024)throw Error('Core metadata exceeds bound');chunks.push(Buffer.from(chunk));}
   return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  const listed=await api('/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha='+head+'&per_page=100');
  if(!Array.isArray(listed.workflow_runs)||listed.workflow_runs.length>100||listed.total_count!==listed.workflow_runs.length)throw Error('Invalid Core run metadata');
  // Malformed newer records must not disappear and expose an older successful run.
  if(listed.workflow_runs.some(run=>!positive(run?.id)||!positive(run.run_number)||!positive(run.run_attempt)||typeof run.head_sha!=='string'||!/^[a-f0-9]{40}$/.test(run.head_sha)||!['head_branch','event','path','status'].every(key=>typeof run[key]==='string'&&run[key])||typeof run.repository?.full_name!=='string'||!run.repository.full_name||typeof run.head_repository?.full_name!=='string'||!run.head_repository.full_name)||new Set(listed.workflow_runs.map(run=>run.id)).size!==listed.workflow_runs.length||new Set(listed.workflow_runs.map(run=>run.run_number)).size!==listed.workflow_runs.length)throw Error('Invalid Core run identity');
  const runs=listed.workflow_runs.filter(run=>run.head_sha===head&&run.head_branch==='main'&&run.event==='push'&&run.path==='.github/workflows/ci.yml'&&run.repository.full_name===repo&&run.head_repository.full_name===repo).sort((a,b)=>b.run_number-a.run_number||b.id-a.id);
  const run=runs[0];
  if(run?.status==='completed'&&['failure','cancelled','timed_out','action_required','startup_failure','stale'].includes(run.conclusion)){
   log(JSON.stringify({suite:'release-core',mode:'blocked',runUrl:'https://github.com/'+repo+'/actions/runs/'+run.id,headSha:head}));
   throw new KnownCoreFailure('The latest exact-main Core check did not succeed.');
  }
  if(run?.status==='completed'&&run.conclusion==='success'){
   const result=await api('/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
   if(!Array.isArray(result.jobs)||result.jobs.length>100||result.total_count!==result.jobs.length)throw Error('Invalid Core job metadata');
   const jobs=result.jobs.filter(job=>job.name==='core');
   const job=jobs.length===1?jobs[0]:null;
   if(job?.run_id===run.id&&job.head_sha===head&&job.run_attempt===run.run_attempt&&job.status==='completed'&&job.conclusion==='success'&&requiredSteps.every(name=>{const steps=job.steps?.filter(step=>step.name===name);return steps?.length===1&&steps[0].status==='completed'&&steps[0].conclusion==='success';}))reused=run;
  }
 }catch(error){if(error instanceof KnownCoreFailure)throw error;/* Missing/invalid/unavailable evidence never skips the full suite. */}
 if(reused){log(JSON.stringify({suite:'release-core',mode:'reused',runUrl:'https://github.com/'+repo+'/actions/runs/'+reused.id,headSha:head}));return{mode:'reused',exitCode:0};}
 log(JSON.stringify({suite:'release-core',mode:'full-tests'}));
 const exitCode=await new Promise((accept,reject)=>{
  const childEnv={...process.env};delete childEnv.GH_TOKEN;
  const child=spawnImpl(process.execPath,['scripts/test-core.mjs'],{cwd:root,stdio:'inherit',env:childEnv});
  child.once('error',()=>reject(Error('Could not start the full Core suite.')));
  child.once('close',(code,signal)=>accept(!signal&&Number.isInteger(code)?code:1));
 });
 return{mode:'full-tests',exitCode};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{process.exitCode=(await runReleaseCoreChecks()).exitCode;}catch{console.error('Release Core verification failed; deployment must stop.');process.exitCode=1;}
}
