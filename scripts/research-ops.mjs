/** Read-only handoff audit. No source claims, issue text or approval text are executed.
 * Use --online with a read-only GitHub token, or --input for complete REST snapshots.
 * A successful deployment is a prompt to inspect receipts, never permission to publish.
 */
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {day, fetchSnapshot, isIntakeIssue, leadsFromSubmission, REPOSITORY, submissionsFromSnapshot} from './research-intake.mjs';
import {citation, currentPlanSources, planReviewLeads} from './research-plan-dependencies.mjs';
import {buildResearchImpact} from './research-impact.mjs';

const prefix='https://github.com/'+REPOSITORY;
const pacificDate=value=>day(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value)));
const pacific=()=>pacificDate(Date.now());
const unique=a=>[...new Set(a)].sort();
const shift=(date,offset)=>new Date(Date.parse(day(date)+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const validId=n=>Number.isSafeInteger(n)&&n>0;

// Reader-facing citations can overlap even where the review record lists just one page.
// Preserve query parameters (course identifiers) and drop only the section fragment.
export function citationIndex({articles,providers,schools}){
  const index=new Map();
  const list=value=>Array.isArray(value)?value:[];
  function add(refs,slug,section,file){
    if(typeof slug!=='string'||!/^[a-z0-9-]+$/.test(slug))return;
    const route='https://degreesteps.com/'+section+'/'+slug+'/';
    for(const ref of refs){
      const key=citation(typeof ref==='string'?ref:ref?.url);if(!key)continue;
      if(!index.has(key))index.set(key,[]);
      index.get(key).push({file,route});
    }
  }
  for(const a of articles)if(['guide','article'].includes(a.type))
    add(list(a.sources),a.slug,a.type==='guide'?'guides':'blog','content/public-content.json');
  for(const p of providers)add([p.url,...list(p.evidence)],p.id,'credit-sources','dist/data/credit-sources.json');
  for(const {file,data} of schools)add([data.officialUrl,...list(data.sources)],data.slug,'schools',file);
  return index;
}

async function currentCitations(){
  const read=async file=>JSON.parse(await readFile(new URL('../'+file,import.meta.url),'utf8'));
  const articles=(await read('content/public-content.json')).articles;
  const providers=(await read('dist/data/credit-sources.json')).sources;
  const schools=[];
  for(const name of (await readdir(new URL('../content/school-landing/',import.meta.url))).sort()){
    if(!/^[a-z0-9-]+\.json$/i.test(name))continue;
    const file='content/school-landing/'+name;
    schools.push({file,data:await read(file)});
  }
  return citationIndex({articles,providers,schools});
}

// Only parse complete, newly added review files. Missing or truncated patches
// need inspection. Never follow links in patches or treat PR text as proof.
const addedReview=file=>file.status==='added'&&/^content\/research-intake\/reviews\/[a-f0-9]{64}\.json$/.test(file.filename);
function pendingReceipts(files){
  const refs=new Map();
  let incomplete=0;
  for(const file of files.filter(addedReview)){
    const [header,...lines]=String(file.patch||'').split('\n');
    const count=/^@@ -0,0 \+1,(\d+) @@$/.exec(header)?.[1];
    if(Number(count)!==lines.length||lines.some(l=>!l.startsWith('+'))){incomplete++;continue;}
    let review;
    try{review=JSON.parse(lines.map(l=>l.slice(1)).join('\n'));}catch{incomplete++;continue;}
    if(review?.kind!=='research-review'){incomplete++;continue;}
    const r=review.release;
    if(!r&&review.editorial?.status!=='published')continue;
    if(typeof r?.workflowRunUrl!=='string'||typeof r.commitSha!=='string'){incomplete++;continue;}
    const id=Number(r.workflowRunUrl.split('/').at(-1));
    if(!validId(id)||r.workflowRunUrl!==prefix+'/actions/runs/'+id||r.environment!=='production'||
       !/^[a-f0-9]{40}$/.test(r.commitSha)||!Array.isArray(r.receiptPaths)||!r.receiptPaths.length){incomplete++;continue;}
    refs.set(id+'@'+r.commitSha,{run:r.workflowRunUrl,sha:r.commitSha});
  }
  return {references:[...refs.values()],incomplete};
}

const mentionsRun=(refs,run)=>refs.some(ref=>ref.run===run.html_url&&ref.sha===run.head_sha);
export function selectReleaseRuns(runs,pulls){
  const refs=pulls.flatMap(({files})=>pendingReceipts(files).references);
  const older=runs.slice(10).filter(run=>mentionsRun(refs,run));
  return [...runs.slice(0,10),...older.slice(0,10)];
}

// An open PR can contain a revision missing from main. File names and references
// are review leads only. Never run head code, read patches into prompts, mark
// revisions processed or infer publication from a branch.
export async function collectResearchPulls(get,issueNumbers){
  const pulls=[],seen=new Set();
  for(let page=1;page<=10;page++){
    const batch=await get('/pulls?state=open&base=main&per_page=100&page='+page);
    if(!Array.isArray(batch))throw Error('Invalid open PR page.');
    for(const pull of batch){
      const number=pull.number,sha=pull.head?.sha;
      if(!validId(number)||seen.has(number)||!/^[a-f0-9]{40}$/.test(sha)||pull.base?.ref!=='main'||pull.state!=='open')throw Error('Open PR list changed or invalid.');
      seen.add(number);
      const refs=[...(String(pull.title)+'\n'+String(pull.body)).matchAll(/(?:#|github\.com\/jeremyc3434\/DegreeSteps\/issues\/)(\d+)\b/gi)]
        .map(m=>Number(m[1])).filter(n=>n===291||issueNumbers.has(n));
      if(!refs.length&&!/research|intake|record-release|receipt/i.test(pull.head.ref+' '+pull.title))continue;
      const files=[];
      for(let i=1;i<=30;i++){
        const chunk=await get('/pulls/'+number+'/files?per_page=100&page='+i);
        if(!Array.isArray(chunk))throw Error('Invalid PR file page.');
        files.push(...chunk.map(f=>({filename:f.filename,status:f.status,...(addedReview(f)?{patch:f.patch}:{})})));
        if(chunk.length<100)break;
      }
      const results=await get('/actions/runs?event=pull_request&head_sha='+sha+'&per_page=100');
      const current=await get('/pulls/'+number);
      if(current.head?.sha!==sha||current.base?.sha!==pull.base.sha||current.state!=='open'||
         current.changed_files!==files.length||new Set(files.map(f=>f.filename)).size!==files.length)
        throw Error('Incomplete or changed research PR #'+number+'. Retry the audit.');
      if(!Array.isArray(results.workflow_runs)||results.workflow_runs.length!==results.total_count)
        throw Error('Incomplete head checks for PR #'+number+'.');
      pulls.push({pull:current,files,runs:results.workflow_runs});
    }
    if(batch.length<100)return pulls;
  }
  throw Error('Open PR history truncated.');
}

export function reviewResearchPulls(pulls,asOf){
  if(pulls===undefined)return null; // Offline snapshots may not include PR evidence.
  if(!Array.isArray(pulls))throw Error('Invalid research PR input.');
  const seen=new Set();
  return pulls.map(({pull,files,runs})=>{
    const number=pull.number,sha=pull.head?.sha;
    if(!validId(number)||seen.has(number)||pull.html_url!==prefix+'/pull/'+number||pull.state!=='open'||
       pull.base?.ref!=='main'||!/^[a-f0-9]{40}$/.test(sha)||!Array.isArray(files)||!Array.isArray(runs))
      throw Error('Unexpected research PR identity.');
    seen.add(number);
    const updatedOn=pacificDate(pull.updated_at);
    const revisions=[],evidenceIssues=[];
    for(const file of files){
      if(!['added','modified','renamed'].includes(file.status))continue;
      const match=/^content\/research-intake\/submissions\/([a-f0-9]{64})\.json$/.exec(file.filename);
      if(match)revisions.push(match[1]);
      const receipt=/^content\/research-intake\/evidence\/issue([1-9]\d*)\/[a-f0-9]{64}\.json$/.exec(file.filename);
      if(receipt&&validId(Number(receipt[1])))evidenceIssues.push(Number(receipt[1]));
    }
    const checks=[];
    for(const run of runs){
      if(run.head_sha!==sha||run.event!=='pull_request'||!run.pull_requests?.some(p=>p.number===number))continue;
      if(!validId(run.id)||run.html_url!==prefix+'/actions/runs/'+run.id)throw Error('Unexpected PR check URL.');
      checks.push({run:run.html_url,result:run.status!=='completed'?'pending':run.conclusion==='success'?'passed':'needs-attention'});
    }
    const action=checks.some(c=>c.result==='needs-attention')?'inspect-checks':
      !checks.length?'locate-checks':checks.some(c=>c.result==='pending')?'monitor-checks':
      pull.draft?'inspect-draft':'review-pr';
    return {number,url:pull.html_url,sha,draft:pull.draft===true,updatedOn,inactiveWeek:updatedOn<=shift(asOf,-7),
      submissionRevisions:unique(revisions),evidenceIssues:unique(evidenceIssues),receipts:pendingReceipts(files),checks,action};
  }).sort((a,b)=>a.number-b.number);
}

// A scheduled check can fail before there is a PR to discover. Track its
// evidence independently. A successful run still requires human review.
export function reviewFreshness(runs,through){
  if(runs===undefined)return null;
  if(!Array.isArray(runs))throw Error('Missing source check history.');
  const monday=shift(through,-((new Date(through+'T00:00:00Z').getUTCDay()+6)%7));
  const recent=runs.map(r=>{
    if(!validId(r?.id)||r.html_url!==prefix+'/actions/runs/'+r.id||
       r.path!=='.github/workflows/factory-freshness.yml'||r.event!=='schedule'||
       r.head_branch!=='main'||!/^[a-f0-9]{40}$/.test(r.head_sha)||
       !Number.isFinite(Date.parse(r.created_at)))throw Error('Invalid scheduled source check.');
    return {run:r.html_url,sha:r.head_sha,startedOn:pacificDate(r.created_at),
      result:r.status!=='completed'?'pending':r.conclusion==='success'?'passed':'needs-attention'};
  });
  const latest=recent[0];
  const missing=!latest||latest.startedOn<monday;
  return {expectedSince:monday,missing,recent,action:missing?'locate-run':
    latest.result==='pending'?'monitor-run':latest.result==='passed'?'review-report':'inspect-failure'};
}

export function auditHandoffs(ledger, {snapshots, pulls, freshnessRuns, citations=new Map(), planSources=new Map(), releases=[], asOf=pacific(), through=shift(asOf,-1), days=28}){
  day(asOf);day(through);
  if(through>asOf||!Number.isInteger(days)||days<1||days>366||!Array.isArray(snapshots)||!Array.isArray(releases))throw Error('Invalid audit window or input.');
  const impact=buildResearchImpact(ledger,{asOf,planSources});
  const openResearchPulls=reviewResearchPulls(pulls,asOf);
  const ids=new Set(), dated=new Set(), pending=[], missingDates=[], changed=[];
  const known=new Set(ledger.findings.flatMap(f=>f.origins.map(o=>o.submissionKey+'@'+o.revision)));
  const sources=new Map(impact.dependencies.sourceUrls.map(row=>[row.target,row.findingIds]));
  const byId=new Map(impact.findings.map(f=>[f.id,f]));
  for(const snapshot of snapshots){
    const records=submissionsFromSnapshot(snapshot);
    const number=snapshot.issue.number;
    if(ids.has(number))throw Error('Duplicate issue snapshot.');
    ids.add(number);
    const date=/^Weekly research intake\s*[—:-]\s*(\d{4}-\d{2}-\d{2})\b/i.exec(snapshot.issue.title)?.[1];
    if(date && records[0].content.body.trim()){
      try{dated.add(day(date));}catch{/* Malformed issue title cannot cover a date. */}
    }
    for(const record of records){
      if(known.has(record.submissionKey+'@'+record.revision))continue;
      const leads=leadsFromSubmission(record);
      if(!leads.length)continue;
      pending.push({number,url:record.source.url,revision:record.revision,leads:leads.length,
        candidatePRs:openResearchPulls?.filter(p=>p.submissionRevisions.includes(record.revision)).map(p=>p.number)??null});
      for(const lead of leads){
        const affected=unique([...(byId.has(lead.id)?[lead.id]:[]),...lead.sourceUrls.flatMap(url=>sources.get(url)??[])]);
        const rows=affected.map(id=>byId.get(id));
        const refs=lead.sourceUrls.flatMap(url=>citations.get(citation(url))??[]);
        changed.push({planLeads:planReviewLeads(lead.sourceUrls,planSources),
          citationPaths:unique(refs.map(r=>r.file)),citationRoutes:unique(refs.map(r=>r.route)),issue:number,source:record.source.url,finding:lead.id,
          priority:lead.section.match(/\bP[012]\b/i)?.[0]?.toUpperCase()??null,
          reviewCandidates:affected,productPaths:unique(rows.flatMap(r=>r.productPaths)),
          editorialUrls:unique(rows.flatMap(r=>r.editorialUrls))});
      }
    }
  }
  for(let i=days-1;i>=0;i--){
    const d=shift(through,-i);
    if(new Date(d+'T00:00:00Z').getUTCDay()===5&&!dated.has(d))missingDates.push(d);
  }
  const releaseChecks=releases.map(({run,jobs})=>{
    if(!validId(run?.id)||!Array.isArray(jobs)||!/^([a-f0-9]{40})$/.test(run.head_sha)||
       run.html_url!==prefix+'/actions/runs/'+run.id||run.path!=='.github/workflows/deploy.yml')throw Error('Unexpected release identity.');
    const complete=run.event==='workflow_dispatch'&&run.head_branch==='main'&&run.conclusion==='success'&&
      jobs.some(j=>j.run_id===run.id&&j.conclusion==='success'&&j.name==='deploy'&&
        ['Production gate','Deploy Worker','Verify the deployed production release'].every(name=>
          j.steps?.some(s=>s.name===name&&s.conclusion==='success')));
    const linked=ledger.findings.filter(f=>f.review.release?.commitSha===run.head_sha&&
      f.review.release?.workflowRunUrl===run.html_url&&f.review.release?.environment==='production'&&
      f.review.release?.receiptPaths?.length).map(f=>f.id);
    return {run:run.html_url,sha:run.head_sha,recordedFindingIds:linked,
      candidatePRs:openResearchPulls?.filter(p=>mentionsRun(p.receipts.references,run)).map(p=>p.number)??null,
      action:!complete?'inspect-incomplete-or-staging':linked.length?'compare-url-coverage':'inspect-for-missing-receipts'};
  });
  const uncheckedReceiptRuns=openResearchPulls?.flatMap(p=>p.receipts.references
    .filter(ref=>!releases.some(({run})=>mentionsRun([ref],run)))
    .map(ref=>({number:p.number,...ref})))??null;
  return {schemaVersion:1,publicationAllowed:false,asOf,through,days,issuesChecked:ids.size,uncheckedReceiptRuns,
    sourceChecks:reviewFreshness(freshnessRuns,through),
    missingFridayIssueDates:missingDates,unindexedRevisions:pending,openResearchPulls,
    changedLeads:changed.sort((a,b)=>(a.priority??'Z').localeCompare(b.priority??'Z')),
    releaseChecks,summary:impact.summary,dueFindingIds:impact.findings.filter(f=>f.due).map(f=>f.id),
    duePlanReviews:impact.findings.filter(f=>f.due&&f.planLeads.length)
      .map(({id,followUpOn,planLeads})=>({finding:id,followUpOn,planLeads})),
    editorialQueue:impact.editorialBacklog.map(({rank,action,key,findingIds})=>({rank,action,key,findingIds}))};
}

// Bound pagination and fail explicitly on partial reads. Only fixed endpoints in this repo.
export async function collect({token=process.env.GITHUB_TOKEN||process.env.GH_TOKEN,fetchImpl=fetch}={}){
  if(!token)throw Error('Use --input or provide read-only GitHub access.');
  async function get(path){
    const r=await fetchImpl('https://api.github.com/repos/'+REPOSITORY+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('Research audit read failed (HTTP '+r.status+').');
    let n=0;const chunks=[];
    for await(const part of r.body){
      n+=part.byteLength;if(n>8*1024*1024)throw Error('Response exceeds eight MiB.');
      chunks.push(Buffer.from(part));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  const snapshots=[],releases=[];
  for(let page=1;page<=20;page++){
    const batch=await get('/issues?state=all&per_page=100&page='+page);
    if(!Array.isArray(batch))throw Error('Invalid issue page.');
    for(const item of batch.filter(isIntakeIssue)){
      if(snapshots.length>=150)throw Error('Intake limit reached. Narrow the audit using complete offline snapshots.');
      snapshots.push(await fetchSnapshot(item.number,{token,fetchImpl}));
    }
    if(batch.length<100)break;
    if(page===20)throw Error('Issue history truncated. Refusing partial audit.');
  }
  const runs=await get('/actions/workflows/deploy.yml/runs?event=workflow_dispatch&branch=main&per_page=100');
  if(!Array.isArray(runs.workflow_runs))throw Error('Missing workflow history.');
  const pulls=await collectResearchPulls(get,new Set(snapshots.map(s=>s.issue.number)));
  for(const run of selectReleaseRuns(runs.workflow_runs,pulls)){
    if(!validId(run.id))throw Error('Invalid run identifier.');
    const data=await get('/actions/runs/'+run.id+'/jobs?per_page=100');
    if(!Array.isArray(data.jobs)||data.jobs.length!==data.total_count)throw Error('Incomplete job response.');
    releases.push({run,jobs:data.jobs});
  }
  const {workflow_runs:freshnessRuns}=await get('/actions/workflows/factory-freshness.yml/runs?event=schedule&branch=main&per_page=5');
  if(!Array.isArray(freshnessRuns))throw Error('Missing source check history.');
  return {snapshots,releases,pulls,freshnessRuns};
}

async function main(args){
  const opts={};let online=false,input;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--as-of')opts.asOf=day(args[++i]);
    else if(args[i]==='--through')opts.through=day(args[++i]);
    else if(args[i]==='--online')online=true;
    else if(args[i]==='--input')input=args[++i];
    else throw Error('Unknown research audit argument.');
  }
  if(online===Boolean(input))throw Error('Choose --online or --input FILE.');
  const data=online?await collect():JSON.parse(await readFile(input,'utf8'));
  const ledger=JSON.parse(await readFile(new URL('../content/research-intake/findings.json',import.meta.url),'utf8'));
  console.log(JSON.stringify(auditHandoffs(ledger,{snapshots:data.snapshots,releases:data.releases,pulls:data.pulls,
    freshnessRuns:data.freshnessRuns,citations:await currentCitations(),planSources:await currentPlanSources(),...opts}),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
}
