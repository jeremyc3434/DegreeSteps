/** Coverage gap fill, Phase 2 (2026-12-01): every unmatched provider-directory candidate is either attached to a reviewed identity
 *  (the current provider page links the school's own domain) or carries a reviewed explanation. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const rootDomain=u=>new URL(u).hostname.toLowerCase().split('.').slice(-2).join('.');

test('reviewed identities resolve to regionally accredited listed schools with a quoted, captured provider page',async()=>{
  const reviews=await json('content/rankings/provider-identity-reviews.json'),data=await json('dist/data/college-rankings.json');
  assert.equal(reviews.reviews.length,22);
  const allow={'ipeds-445027':['aiuniv.edu']};
  for(const r of reviews.reviews){
    const s=data.schools.find(x=>x.id===r.schoolId);assert.ok(s,r.candidateName);
    assert.equal(s.accreditation.status,'reported-active',s.name);
    assert.ok(rootDomain(r.linkedSchoolUrl)===rootDomain(s.website)||(allow[s.id]||[]).includes(rootDomain(r.linkedSchoolUrl)),r.candidateName);
    assert.ok((await readFile(resolve(root,r.capture),'utf8')).includes(r.quote),r.candidateName);
    assert.match(r.providerUrl,/^https:\/\/www\.straighterline\.com\/colleges\//);assert.equal(r.recheckBy,'2027-03-01');
    assert.ok(s.directoryResearch?.candidateId,r.candidateName);
  }
  const added=['ipeds-143297','ipeds-175430','ipeds-126669','ipeds-173328','ipeds-150677','ipeds-225876','ipeds-219204','ipeds-194392','ipeds-127945','ipeds-161518','ipeds-164173','ipeds-123651'];
  for(const id of added){const s=data.schools.find(x=>x.id===id);assert.ok(s,id);assert.ok(s.relevance.reasons.some(x=>x.kind==='provider-research-lead'),id);}
});

test('branch-ambiguous domains are never resolved and every other candidate is explained',async()=>{
  const reviews=await json('content/rankings/provider-identity-reviews.json'),data=await json('dist/data/college-rankings.json');
  const mapped=new Set(reviews.reviews.map(r=>r.candidateId));
  for(const e of reviews.explanations){assert.ok(!mapped.has(e.candidateId));assert.ok(e.reason.length>40);}
  const amb=reviews.explanations.filter(e=>e.disposition==='ambiguous-branch').map(e=>e.candidateName).sort();
  assert.deepEqual(amb,['Berkeley College','DeVry University','The Chicago School Of Professional Psychology','University Of The Potomac','West Coast University']);
  const ras=reviews.explanations.find(e=>e.candidateName==='Rasmussen University');assert.equal(ras.disposition,'consolidated');assert.match(ras.sourceUrl,/hlcommission\.org/);
  const cam=reviews.explanations.find(e=>e.candidateName==='Cambridge College Global');assert.equal(cam.disposition,'consolidated');assert.match(cam.sourceUrl,/mass\.edu/);assert.ok(!data.schools.some(x=>x.id==='ipeds-165167'),'a college that no longer awards its own degrees is not listed');
  const c=data.curation;assert.equal(c.researchCandidatesAwaitingIdentity,reviews.explanations.length);
  assert.equal(Object.values(c.researchCandidatesExplained).reduce((a,b)=>a+b,0),reviews.explanations.length);
});
