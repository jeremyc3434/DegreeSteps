import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {runCoverageAudit,coverageAuditMarkdown} from './scripts/coverage-audit.mjs';

test('coverage audit is read-only, offline and reports every check',()=>{
  const before=fs.readFileSync('dist/data/college-rankings.json','utf8');
  const r=runCoverageAudit({asOf:'2026-12-01'});
  assert.equal(r.schemaVersion,1);assert.equal(r.quarter,'2026-Q4');assert.equal(r.publicationAllowed,false);
  for(const k of ['rankingsSchools','kitsNotListed','formatGapSchools','formatGapPrograms','unresolvedDirectoryCandidates','explainedDirectoryCandidates','accreditationHidden','staleSources'])assert.equal(typeof r.summary[k],'number',k);
  assert.ok(r.summary.rankingsSchools>0);
  // Every pathway kit is either on Rankings or states why it is not.
  assert.deepEqual(r.kitsNotListed,[]);
  for(const g of r.formatGaps){assert.ok(g.documentedPrograms>g.formatPlans);assert.match(g.file,/^content\/research\/.+\.json$/);}
  // Reviewed identities and written explanations are never listed as unresolved.
  if(fs.existsSync('content/rankings/provider-identity-reviews.json')){
    const rv=JSON.parse(fs.readFileSync('content/rankings/provider-identity-reviews.json','utf8'));
    const done=new Set([...rv.reviews,...rv.explanations].map(x=>x.candidateId));
    assert.ok(r.unresolvedCandidates.every(c=>!done.has(c.id)));
    assert.equal(r.summary.explainedDirectoryCandidates,r.explainedCandidates.length);
  }
  const md=coverageAuditMarkdown(r);
  assert.match(md,/^# DegreeSteps coverage check 2026-Q4/);
  assert.match(md,/does not publish, edit content, open pull requests or deploy/);
  assert.equal(fs.readFileSync('dist/data/college-rankings.json','utf8'),before);
});

test('stale sources are reported against the as-of date',()=>{
  const later=runCoverageAudit({asOf:'2099-01-01'});
  assert.ok(later.summary.staleSources>0,'sources with recheck-by dates exist');
  assert.ok(later.staleSources.every(s=>s.recheckBy<'2099-01-01'));
  assert.throws(()=>runCoverageAudit({asOf:'12/01/2026'}),/YYYY-MM-DD/);
});

test('quarterly workflow only opens or updates an issue',()=>{
  const wf=fs.readFileSync('.github/workflows/coverage-audit.yml','utf8');
  assert.match(wf,/issues: write/);
  assert.match(wf,/contents: read/);
  assert.doesNotMatch(wf,/pull-requests: write|contents: write|gh pr create|deploy\.yml|wrangler/);
  assert.match(wf,/cron: '\d+ \d+ 1-7 1,4,7,10 \*'/);
});
