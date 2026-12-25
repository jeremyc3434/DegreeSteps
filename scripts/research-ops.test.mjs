import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,REPOSITORY,submissionsFromSnapshot,leadsFromSubmission,emptyReview} from './research-intake.mjs';
import {auditHandoffs, collect, citationIndex} from './research-ops.mjs';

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
   if(url.includes('/workflows/'))return Response.json({workflow_runs:[{id:10}]});
   return Response.json({total_count:2,jobs:[]});
 };
 await assert.rejects(collect({token:'test',fetchImpl}),/Incomplete job/);
 assert.equal(paths.length,3);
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
