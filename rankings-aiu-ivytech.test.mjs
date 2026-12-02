/** Coverage gap fill, Phase 2 (2026-12-01): AIU (IPEDS “American InterContinental University System”) and Ivy Tech reach Rankings through quoted school rules. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));

test('AIU is listed with its 2026 catalog transfer maximum and Ivy Tech with its residency rule only',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  const aiu=data.schools.find(s=>s.id==='ipeds-445027'),ivy=data.schools.find(s=>s.id==='ipeds-150987');
  assert.ok(aiu&&ivy);
  assert.deepEqual(aiu.reviewedOfficialDomains.map(d=>d.domain),['aiuniv.edu']);assert.ok(aiu.reviewedOfficialDomains[0].basis.includes('aius.education'));assert.equal(ivy.reviewedOfficialDomains,undefined);
  assert.equal(aiu.transferEvidence.tier,0);assert.ok(aiu.facts.some(f=>defs[f.definitionId].dimension==='transfer'));
  assert.equal(ivy.facts.some(f=>defs[f.definitionId].dimension==='transfer'),false);
  for(const l of ivy.transferEvidence.limits){assert.equal(l.scored,false);assert.equal(l.state,'no-separate-limit-published');}
  for(const s of [aiu,ivy]){assert.equal(s.relevance.providerLeadOnly,false);assert.equal(s.accreditation.status,'reported-active');}
});

test('the only extra official domains are AIU’s catalog site (AIUS consumer guide) and Rio Salado’s district catalog host (Maricopa)',async()=>{
  const src=await readFile(resolve(root,'scripts/build-college-rankings.mjs'),'utf8');
  const m=src.match(/const reviewedSchoolDomains=(\{.*\});/);assert.ok(m);
  const allow=Function(`return ${m[1]}`)();
  assert.deepEqual(Object.keys(allow),['ipeds-445027','ipeds-105668']);assert.deepEqual(allow['ipeds-105668'].domains,['maricopa.edu']);assert.match(allow['ipeds-105668'].basis,/riosalado\.catalog\.maricopa\.edu/);assert.deepEqual(allow['ipeds-445027'].domains,['aiuniv.edu']);
  const e=(await json('content/rankings/transfer-limits/transfer-limits.json')).entries.find(x=>x.schoolId==='ipeds-445027');
  assert.equal(new URL(e.source.url).hostname,'smartcatalogiq.aiuniv.edu');assert.equal(e.source.sourceType,'catalog');
});
