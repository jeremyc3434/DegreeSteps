import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {digest,REPOSITORY,submissionsFromSnapshot,leadsFromSubmission,emptyReview} from './research-intake.mjs';
import {auditHandoffs, collect, citationIndex, collectResearchPulls, reviewResearchPulls, selectReleaseRuns} from './research-ops.mjs';

const root='https://github.com/'+REPOSITORY;
const sample={repository:REPOSITORY,issue:{number:888,comments:0,user:{login:'tester'},title:'Weekly research intake — 2026-12-25 — verify and implement',body:'## P0\n- [ ] BOTH — new price https://example.edu/fee'},comments:[]};
const original=submissionsFromSnapshot(sample)[0];
const lead=leadsFromSubmission(original)[0];
const row={...lead,reviewCurrent:false,requiresReverification:false,review:emptyReview(lead.id)};
row.review.product.paths=['dist/data/credit-sources.json'];
row.review.editorial.proposedUrls=['https://degreesteps.com/guides/cost/'];
const core={schemaVersion:1,publicationAllowed:false,repository:REPOSITORY,findings:[row]};
const ledger={...core,revision:digest(core)};
const cfg={asOf:'2026-12-25',through:'2026-12-25',days:14,snapshots:[sample]};
test('reports missing Friday but excludes an already indexed submission, with explicit cutoff',()=>{
 const r=auditHandoffs(ledger,cfg);
 assert.deepEqual(r.missingFridayIssueDates,['2026-12-18']);
 assert.deepEqual(r.unindexedRevisions,[]);
 assert.equal(r.publicationAllowed,false);
 const next=auditHandoffs(ledger,{snapshots:[],asOf:'2027-01-01',days:6});
 assert.deepEqual(next.missingFridayIssueDates,[]);
});
test('a new comment identifies candidates for both products and editorial work, without elevating claims',()=>{
 const s=structuredClone(sample);
 s.issue.comments=1;s.comments=[{id:55,user:{login:'tester'},body:'## P0\n- [ ] Check revised tuition https://example.edu/fee'}];
 const r=auditHandoffs(ledger,{...cfg,snapshots:[s]});
 assert.equal(r.unindexedRevisions.length,1);
 assert.equal(r.changedLeads[0].source,root+'/issues/888#issuecomment-55');
 assert.deepEqual(r.changedLeads[0].productPaths,row.review.product.paths);
 assert.deepEqual(r.changedLeads[0].editorialUrls,row.review.editorial.proposedUrls);
 assert.equal(r.changedLeads[0].priority,'P0');
 assert.equal(row.review.status,'inbox');
 s.comments=[];assert.throws(()=>auditHandoffs(ledger,{...cfg,snapshots:[s]}),/count/);
});
test('edited issue and incomplete history are distinct from unchanged work',()=>{
 const s=structuredClone(sample);s.issue.body+=' edited';
 assert.equal(auditHandoffs(ledger,{...cfg,snapshots:[s]}).unindexedRevisions.length,1);
 assert.throws(()=>auditHandoffs(ledger,{...cfg,snapshots:[s,s]}),/Duplicate/);
 assert.throws(()=>auditHandoffs(ledger,{...cfg,through:'2026-12-26'}),/window/);
});
test('staging, wrong-run job, and missing or partial receipt coverage never authorize publication',()=>{
 const run={event:'workflow_dispatch',id:99,head_sha:'a'.repeat(40),head_branch:'main',conclusion:'success',path:'.github/workflows/deploy.yml',html_url:root+'/actions/runs/99'};
 const job={name:'deploy',run_id:99,conclusion:'success',steps:['Production gate','Deploy Worker','Verify the deployed production release'].map(name=>({name,conclusion:'success'}))};
 const check=(j,l=ledger)=>auditHandoffs(l,{...cfg,releases:[{run,jobs:[j]}]}).releaseChecks[0].action;
 assert.equal(check(job),'inspect-for-missing-receipts');
 assert.equal(check({...job,run_id:27}),'inspect-incomplete-or-staging');
 assert.equal(check({...job,steps:job.steps.slice(0,2)}),'inspect-incomplete-or-staging');
 const c=structuredClone(core);c.findings[0].review.release={environment:'production',commitSha:run.head_sha,workflowRunUrl:run.html_url,receiptPaths:['proof']};
 assert.equal(check(job,{...c,revision:digest(c)}),'compare-url-coverage');
});
test('online reads are limited to the configured repo, reject incomplete jobs and never follow redirects',async()=>{
 const paths=[];
 const fetchImpl=async(url,init)=>{
   assert.equal(init.redirect,'error');assert.ok(url.startsWith('https://api.github.com/repos/'+REPOSITORY+'/'));
   paths.push(url);
   if(url.includes('/issues?'))return Response.json([{number:1,title:'Unrelated'}]);
   if(url.includes('/pulls?'))return Response.json([]);
   if(url.includes('/workflows/'))return Response.json({workflow_runs:[{id:10}]});
   return Response.json({total_count:2,jobs:[]});
 };
 await assert.rejects(collect({token:'test',fetchImpl}),/Incomplete job/);
 assert.equal(paths.length,4);
});

test('recheck companion articles, provider and school without collapsing distinct course query strings',()=>{
 const refs=[{url:'https://example.edu/fee#cost'}];
 const citations=citationIndex({articles:[
   {type:'article',slug:'companion',sources:refs},
   {type:'guide',slug:'cost',sources:refs},
   {type:'guide',slug:'other',sources:[{url:'https://example.edu/fee?course=other'}]}
 ],providers:[{id:'source',evidence:refs}],schools:[{file:'content/school-landing/sample.json',data:{slug:'school',sources:refs}}]});
 const s=structuredClone(sample);s.issue.body+=' revised';
 const r=auditHandoffs(ledger,{...cfg,snapshots:[s],citations});
 assert.deepEqual(r.changedLeads[0].citationRoutes,['blog/companion','credit-sources/source','guides/cost','schools/school'].map(slug=>'https://degreesteps.com/'+slug+'/'));
 assert.equal(r.changedLeads[0].citationPaths.length,3);
});

const head='a'.repeat(40);
test('surface a failed weekly source check even when it never created a PR',async()=>{
 const run={id:121,html_url:root+'/actions/runs/121',event:'schedule',path:'.github/workflows/factory-freshness.yml',
   head_branch:'main',head_sha:head,created_at:'2026-12-22T06:48:22Z',status:'completed',conclusion:'failure'};
 const data=await collect({token:'test',fetchImpl:async url=>{
   if(url.includes('/issues?')||url.includes('/pulls?'))return Response.json([]);
   if(url.includes('/workflows/deploy.yml/'))return Response.json({workflow_runs:[]});
   assert(url.endsWith('/workflows/factory-freshness.yml/runs?event=schedule&branch=main&per_page=5'));
   return Response.json({workflow_runs:[run]});
 }});
 const report=auditHandoffs(ledger,{...cfg,...data});
 assert.equal(report.sourceChecks.action,'inspect-failure');
 const dir=await mkdtemp(join(tmpdir(),'research-ops-'));
 try{
   const input=join(dir,'snapshot.json');
   await writeFile(input,JSON.stringify({...data,asOf:'2040-01-01',publicationAllowed:true}));
   const output=JSON.parse(execFileSync(process.execPath,[join(import.meta.dirname,'research-ops.mjs'),
     '--input',input,'--as-of',cfg.asOf,'--through',cfg.through],{encoding:'utf8',maxBuffer:4*1024*1024}));
   assert.deepEqual(output.sourceChecks,report.sourceChecks);
   assert.equal(output.publicationAllowed,false);
   assert.equal(output.asOf,cfg.asOf);
 }finally{await rm(dir,{recursive:true,force:true});}
 assert.equal(report.sourceChecks.expectedSince,'2026-12-21');
 assert.deepEqual(report.sourceChecks.recent,[{sha:head,run:run.html_url,startedOn:'2026-12-21',result:'needs-attention'}]);
 assert.deepEqual(report.openResearchPulls,[]);
 assert.deepEqual(report.releaseChecks,[]);
 assert.equal(report.publicationAllowed,false);
 const audit=freshnessRuns=>auditHandoffs(ledger,{...cfg,freshnessRuns}).sourceChecks;
 assert.equal(audit(undefined),null);
 assert.equal(audit([]).action,'locate-run');
 assert.equal(audit([{...run,created_at:'2026-12-21T06:30:00Z'}]).missing,true,'Sunday Pacific');
 assert.equal(audit([{...run,status:'queued',conclusion:null}]).action,'monitor-run');
 assert.equal(audit([{...run,conclusion:'success'}]).action,'review-report');
 assert.throws(()=>audit([{...run,event:'pull_request'}]),/scheduled source check/);
 assert.throws(()=>audit([{...run,html_url:root+'/actions/runs/122'}]),/scheduled source check/);
});
const openPull={number:91,state:'open',html_url:root+'/pull/91',head:{sha:head,ref:'fix'},base:{ref:'main',sha:'b'.repeat(40)},
  title:'Review #291',updated_at:'2026-12-19T02:00:00Z',draft:true,changed_files:2};
const workflow={id:112,html_url:root+'/actions/runs/112',event:'pull_request',head_sha:head,pull_requests:[{number:91}],status:'completed',conclusion:'success'};
const files=[{status:'added',filename:'content/research-intake/submissions/'+original.revision+'.json'},
 {status:'added',filename:'content/research-intake/evidence/issue888/'+'c'.repeat(64)+'.json'}];
test('open PRs point to exact source revisions without marking them indexed or published',()=>{
 const blank={...core,findings:[]};
 const missing={...blank,revision:digest(blank)};
 const pulls=[{pull:openPull,files,runs:[workflow]}];
 const audit=auditHandoffs(missing,{...cfg,pulls});
 assert.deepEqual(audit.unindexedRevisions[0].candidatePRs,[91]);
 assert.equal(audit.changedLeads.length,1);
 assert.equal(audit.publicationAllowed,false);
 assert.equal(audit.openResearchPulls[0].inactiveWeek,true,'Pacific day is Dec 18');
 assert.deepEqual(audit.openResearchPulls[0].evidenceIssues,[888]);
 assert.equal(audit.openResearchPulls[0].action,'inspect-draft');
 assert.equal(audit.openResearchPulls[0].sha,head);
 assert(!JSON.stringify(audit.openResearchPulls).includes(openPull.title));
 const s=structuredClone(sample);s.issue.body+=' Edit.';
 const changed=auditHandoffs(missing,{...cfg,pulls,snapshots:[s]});
 assert.deepEqual(changed.unindexedRevisions[0].candidatePRs,[]);
 const removed=structuredClone(pulls);removed[0].files[0].status='removed';
 assert.deepEqual(auditHandoffs(missing,{...cfg,pulls:removed}).unindexedRevisions[0].candidatePRs,[]);
 assert.equal(auditHandoffs(missing,cfg).unindexedRevisions[0].candidatePRs,null);
 assert.equal(auditHandoffs(ledger,cfg).openResearchPulls,null);
});
test('only exact head checks for the same pull request are listed, including failures',()=>{
 const check=(runs,pull=openPull)=>reviewResearchPulls([{pull,files,runs}],cfg.asOf)[0];
 assert.equal(check([{...workflow,head_sha:'b'.repeat(40)},{...workflow,pull_requests:[{number:92}]},{...workflow,event:'push'}]).action,'locate-checks');
 assert.equal(check([{...workflow,status:'queued'}]).action,'monitor-checks');
 assert.equal(check([{...workflow,conclusion:'failure'}]).action,'inspect-checks');
 assert.equal(check([workflow],{...openPull,draft:false}).action,'review-pr');
 assert.throws(()=>check([{...workflow,html_url:'https://example.edu'}]),/check URL/);
 assert.throws(()=>check([],{...openPull,html_url:root+'/pull/92'}),/identity/);
});
test('online PR audit uses a fixed repo, ignores unrelated work and detects partial or moving heads',async()=>{
 const fixture=async(current=openPull,results={total_count:1,workflow_runs:[workflow]})=>{
  const responses=new Map([
   ['/pulls?state=open&base=main&per_page=100&page=1',[{...openPull,number:90,title:'Other'},openPull]],
   ['/pulls/91/files?per_page=100&page=1',files],
   ['/actions/runs?event=pull_request&head_sha='+head+'&per_page=100',results],
   ['/pulls/91',current]
  ]);
  return collectResearchPulls(async path=>{assert(responses.has(path),path);return responses.get(path);},new Set([888]));
 };
 assert.equal((await fixture()).length,1);
 await assert.rejects(fixture({...openPull,head:{sha:'c'.repeat(40)}}),/changed research PR/);
 await assert.rejects(fixture({...openPull,changed_files:3}),/Incomplete/);
 await assert.rejects(fixture(openPull,{total_count:1,workflow_runs:[]}),/Incomplete head checks/);
});

test('a pending review matches both commit and workflow, never a PR body or a partial patch',()=>{
 const runs=Array.from({length:50},(_,i)=>({id:500-i,html_url:root+'/actions/runs/'+(500-i),head_sha:'d'.repeat(40)}));
 const old={...runs[48],event:'workflow_dispatch',head_branch:'main',conclusion:'success',path:'.github/workflows/deploy.yml'};
 const job={name:'deploy',run_id:old.id,conclusion:'success',steps:['Production gate','Deploy Worker','Verify the deployed production release'].map(name=>({name,conclusion:'success'}))};
 const review=run=>{
  const release={environment:'production',workflowRunUrl:run.html_url,commitSha:run.head_sha,receiptPaths:['fixture']};
  const lines=JSON.stringify({kind:'research-review',release},null,2).split('\n');
  return {status:'added',filename:'content/research-intake/reviews/'+String(run.id).padStart(64,'0')+'.json',
    patch:'@@ -0,0 +1,'+lines.length+' @@\n+'+lines.join('\n+')};
 };
 const entry={pull:{...openPull,body:'[run]('+runs[15].html_url+')'},files:[review(old),review(runs[0])],runs:[]};
 assert.deepEqual(selectReleaseRuns(runs,[entry]),[...runs.slice(0,10),runs[48]]);
 assert.equal(selectReleaseRuns(runs,[{...entry,files:[review({...old,head_sha:head})]}]).length,10);
 const result=auditHandoffs(ledger,{...cfg,releases:[{run:old,jobs:[job]}],pulls:[entry]});
 assert.deepEqual(result.releaseChecks[0].candidatePRs,[91]);
 assert.deepEqual(result.releaseChecks[0].recordedFindingIds,[]);
 assert.equal(result.releaseChecks[0].action,'inspect-for-missing-receipts');
 assert.deepEqual(result.uncheckedReceiptRuns,[{number:91,run:runs[0].html_url,sha:runs[0].head_sha}]);
 assert.equal(result.publicationAllowed,false);
 const partial={...entry,files:[{...review(old),patch:'@@ -0,0 +1,8 @@\n+{}'}]};
 assert.equal(reviewResearchPulls([partial],cfg.asOf)[0].receipts.incomplete,1);
 assert.equal(selectReleaseRuns(runs,[partial]).length,10);
 const invalid={...entry,files:[review({...old,html_url:{toString:null}}),review({...old,head_sha:[old.head_sha]})]};
 assert.equal(reviewResearchPulls([invalid],cfg.asOf)[0].receipts.incomplete,2);
 assert.equal(selectReleaseRuns(runs,[invalid]).length,10);
 assert.equal(selectReleaseRuns(runs,[{...entry,files:runs.map(review)}]).length,20);
});

test('the same source flags new and overdue plan reviews without changing the ledger or release history',()=>{
 const fixture=structuredClone(core);
 fixture.findings[0].review.followUpOn=cfg.asOf;
 const current={...fixture,revision:digest(fixture)};
 const before=structuredClone(current);
 const s=structuredClone(sample);
 s.issue.comments=1;
 s.comments=[{id:55,user:{login:'tester'},body:'- [ ] Updated fee https://example.edu/fee#campus'}];
 const match={via:'plan-rate',rateId:'campus',planUrls:['https://degreesteps.com/degree-plans/campus/']};
 const planSources=new Map([['https://example.edu/fee',[match]]]);
 const report=auditHandoffs(current,{...cfg,planSources,snapshots:[s]});
 assert.deepEqual(report.changedLeads[0].planLeads,[match]);
 assert.deepEqual(report.duePlanReviews,[{finding:lead.id,followUpOn:cfg.asOf,planLeads:[match]}]);
 assert.equal(report.summary.candidatePlans,1);
 assert.deepEqual(report.releaseChecks,[]);
 assert.deepEqual(current,before);
 assert.deepEqual(auditHandoffs(current,{...cfg,planSources,asOf:'2026-12-24',through:'2026-12-24'}).duePlanReviews,[]);
});
