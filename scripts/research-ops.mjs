/** Read-only handoff audit. No source claims, issue text or approval text are executed.
 * Use --online with a read-only GitHub token, or --input for complete REST snapshots.
 * A successful deployment is a prompt to inspect receipts, never permission to publish.
 */
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {day, fetchSnapshot, isIntakeIssue, leadsFromSubmission, REPOSITORY, submissionsFromSnapshot} from './research-intake.mjs';
import {buildResearchImpact} from './research-impact.mjs';

const prefix='https://github.com/'+REPOSITORY;
const pacific=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const unique=a=>[...new Set(a)].sort();
const shift=(date,offset)=>new Date(Date.parse(day(date)+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const validId=n=>Number.isSafeInteger(n)&&n>0;

// Reader-facing citations can overlap even where the review record lists just one page.
// Preserve query parameters (course identifiers) and drop only the section fragment.
function citation(value){
  try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)return null;url.hash='';return url.href;}catch{return null;}
}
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

export function auditHandoffs(ledger, {snapshots, citations=new Map(), releases=[], asOf=pacific(), through=shift(asOf,-1), days=28}){
  day(asOf);day(through);
  if(through>asOf||!Number.isInteger(days)||days<1||days>366||!Array.isArray(snapshots)||!Array.isArray(releases))throw Error('Invalid audit window or input.');
  const impact=buildResearchImpact(ledger,{asOf});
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
      pending.push({number,url:record.source.url,revision:record.revision,leads:leads.length});
      for(const lead of leads){
        const affected=unique([...(byId.has(lead.id)?[lead.id]:[]),...lead.sourceUrls.flatMap(url=>sources.get(url)??[])]);
        const rows=affected.map(id=>byId.get(id));
        const refs=lead.sourceUrls.flatMap(url=>citations.get(citation(url))??[]);
        changed.push({citationPaths:unique(refs.map(r=>r.file)),citationRoutes:unique(refs.map(r=>r.route)),issue:number,source:record.source.url,finding:lead.id,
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
      action:!complete?'inspect-incomplete-or-staging':linked.length?'compare-url-coverage':'inspect-for-missing-receipts'};
  });
  return {schemaVersion:1,publicationAllowed:false,asOf,through,days,issuesChecked:ids.size,
    missingFridayIssueDates:missingDates,unindexedRevisions:pending,
    changedLeads:changed.sort((a,b)=>(a.priority??'Z').localeCompare(b.priority??'Z')),
    releaseChecks,summary:impact.summary,dueFindingIds:impact.findings.filter(f=>f.due).map(f=>f.id),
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
  const runs=await get('/actions/workflows/deploy.yml/runs?event=workflow_dispatch&branch=main&per_page=10');
  if(!Array.isArray(runs.workflow_runs))throw Error('Missing workflow history.');
  for(const run of runs.workflow_runs){
    if(!validId(run.id))throw Error('Invalid run identifier.');
    const data=await get('/actions/runs/'+run.id+'/jobs?per_page=100');
    if(!Array.isArray(data.jobs)||data.jobs.length!==data.total_count)throw Error('Incomplete job response.');
    releases.push({run,jobs:data.jobs});
  }
  return {snapshots,releases};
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
  console.log(JSON.stringify(auditHandoffs(ledger,{snapshots:data.snapshots,releases:data.releases,citations:await currentCitations(),...opts}),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
}
