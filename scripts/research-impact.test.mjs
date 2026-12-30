import test from 'node:test';
import assert from 'node:assert/strict';
import {digest, emptyReview, REPOSITORY} from './research-intake.mjs';
import {buildResearchImpact} from './research-impact.mjs';

const url = 'https://degreesteps.com/guides/credit/';
const other = 'https://degreesteps.com/credit-sources/';
const source = 'https://college.edu/transfer/';
const asOf = '2026-12-25';
function fixture(id, page = url) {
  const review = emptyReview(id);
  Object.assign(review, {
    reviewedOn:'2026-12-12', verifiedOn:'2026-12-11', followUpOn:'2027-01-03',
    status:'ready-for-review', triage:'BOTH',
    evidence:[
      {id:'policy', kind:'university', url:source},
      {id:'unrelated', kind:'provider', url:'https://unrelated.example/'}
    ]
  });
  review.facts.transfer.aceCap = {credits:30, evidenceIds:['policy']};
  review.product = {status:'review-ready', paths:['dist/data/credit-sources.json']};
  Object.assign(review.editorial, {canonicalUrl:page, proposedUrls:[page], status:'review-ready',
    internalLinks:[other], studentUsefulness:'Check which credits count before paying.'});
  return {id, section:'Brief / P1', sourceUrls:[], origins:[], reviewCurrent:true,
    requiresReverification:false, review};
}
function release(row) {
  const {editorial} = row.review;
  editorial.status = 'published';
  editorial.publishedUrls = [editorial.canonicalUrl];
  row.review.release = {environment:'production', commitSha:'a'.repeat(40),
    verifiedOn:'2026-12-13', verifiedUrls:[editorial.canonicalUrl],
    workflowRunUrl:'https://github.com/jeremyc3434/DegreeSteps/actions/runs/42',
    receiptPaths:['content/research-intake/evidence/issue1/test.json']};
  return row;
}
function index(findings) {
  const core = {schemaVersion:1, publicationAllowed:false, repository:REPOSITORY, findings};
  return {...core, revision:digest(core)};
}
const run = (...rows) => buildResearchImpact(index(rows), {asOf});

test('reverse dependencies distinguish scoped facts, candidate sources, targets and internal links', () => {
  const a = fixture('a'), b = fixture('b');
  b.sourceUrls = [source, 'https://college.edu/lead/'];
  const before = structuredClone([b, a]);
  const result = run(b, a);
  assert.deepEqual([b, a], before);
  assert.equal(result.publicationAllowed, false);
  assert.deepEqual(result.dependencies.productPaths, [{target:'dist/data/credit-sources.json', findingIds:['a','b']}]);
  assert.deepEqual(result.dependencies.editorialUrls, [{target:url, findingIds:['a','b']}]);
  assert.deepEqual(result.dependencies.relatedUrls, [{target:other, findingIds:['a','b']}]);
  assert.deepEqual(result.dependencies.sourceUrls, [
    {target:'https://college.edu/lead/', findingIds:['b']}, {target:source, findingIds:['a','b']}
  ]);
  assert.equal(result.editorialBacklog.length, 1);
  assert.equal(result.editorialBacklog[0].action, 'review');
});

test('one shared URL preserves older release, separate pending version and earliest due review', () => {
  const old = release(fixture('old'));
  old.review.followUpOn = asOf;
  old.review.status = 'implemented';
  const next = fixture('new');
  next.review.reviewedOn = '2026-12-24';
  next.review.editorial.proposedUrls.push(other);
  const result = run(next, old);
  const [group] = result.editorialBacklog;
  assert.equal(group.action, 'reverify');
  assert.equal(group.followUpOn, asOf);
  assert.equal(group.publishedReviewDue, true);
  assert.deepEqual(group.recordedProductionUrls, [url]);
  assert.deepEqual(group.pendingUrls, [other, url]);
  assert.equal(result.summary.dueFindings, 1);
  assert.equal(result.findings[0].productionRunUrl, null);
  assert.equal(result.findings[1].productionVerifiedOn, '2026-12-13');
  assert.deepEqual(result.editorialBacklog, run(old, next).editorialBacklog);
});

test('only production receipts covering the exact destination leave the queue', () => {
  const a = release(fixture('a'));
  assert.deepEqual(run(a).editorialBacklog, []);
  a.review.editorial.publishedUrls.push(other);
  assert.equal(run(a).editorialBacklog[0].action, 'check-release');
  assert.deepEqual(run(a).findings[0].pendingUrls, [other]);
  a.review.release.environment = 'staging';
  assert.deepEqual(run(a).findings[0].recordedProductionUrls, []);
  a.review.release = null;
  assert.equal(run(a).editorialBacklog[0].action, 'check-release');
});

test('closed decisions stay closed until their evidence changes, community sources cannot verify', () => {
  const a = release(fixture('a'));
  a.review.status = 'superseded';
  assert.deepEqual(run(a).editorialBacklog, []);
  a.requiresReverification = true;
  a.reviewCurrent = false;
  assert.equal(run(a).editorialBacklog[0].action, 'reverify');
  assert.equal(run(a).findings[0].evidenceState, 'source-changed');
  const b = fixture('b');
  b.review.evidence[0].kind = 'community';
  assert.equal(run(b).findings[0].evidenceState, 'unverified');
  assert.equal(run(b).editorialBacklog[0].action, 'reverify');
  const c = fixture('c');
  c.review = emptyReview(c.id);
  c.reviewCurrent = false;
  assert.equal(run(c).findings[0].evidenceState, 'unverified');
  assert.deepEqual(run(c).editorialBacklog, []);
});

test('priority, stale public guidance and student decisions rank work without traffic estimates', () => {
  const urgent = fixture('urgent', other);
  urgent.section = 'Research brief / P0';
  const stale = release(fixture('stale'));
  stale.review.followUpOn = '2026-12-20';
  const normal = fixture('normal', 'https://degreesteps.com/blog/a/');
  const saved = fixture('saved', 'https://degreesteps.com/blog/z/');
  normal.review.facts.transfer.aceCap = null;
  normal.review.editorial.evidenceIds = ['policy'];
  const queue = run(normal, saved, urgent, stale).editorialBacklog;
  assert.deepEqual(queue.map(row => row.findingIds[0]), ['urgent', 'stale', 'saved', 'normal']);
  assert.deepEqual(queue.map(row => row.rank), [1,2,3,4]);
});

test('refuses invalid dates, changed snapshots and publication-enabled intake', () => {
  const input = index([fixture('a')]);
  assert.throws(() => buildResearchImpact(input, {asOf:'2026-02-30'}), /real YYYY/);
  input.findings[0].review.status = 'implemented';
  assert.throws(() => buildResearchImpact(input, {asOf}), /stale/);
  assert.throws(() => buildResearchImpact({...index([]), publicationAllowed:true}, {asOf}), /Invalid/);
});

test('plan leads reverse-map scoped evidence without reclassifying a release or including unused evidence',()=>{
  const a=release(fixture('a')), b=fixture('b');
  const target='https://degreesteps.com/degree-plans/campus/';
  const match={via:'plan-rate',rateId:'campus',planUrls:[target]};
  const planSources=new Map([[source,[match]],['https://unrelated.example/',[{planUrls:['unused']}]]]);
  const result=buildResearchImpact(index([b,a]),{asOf,planSources});
  assert.deepEqual(result.dependencies.candidatePlanUrls,[{target,findingIds:['a','b']}]);
  assert.deepEqual(result.findings[0].recordedProductionUrls,[url]);
  assert.deepEqual(result.findings[1].recordedProductionUrls,[]);
  assert.equal(result.publicationAllowed,false);
});
