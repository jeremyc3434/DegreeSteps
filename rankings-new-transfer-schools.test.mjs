/** Coverage gap fill, Phase 2 (2026-12-01): IWU National & Global, CTU, ASU Online (Digital Immersion), Chamberlain and ERAU Worldwide reach Rankings through quoted school transfer rules. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const EXPECT={'ipeds-488679':{tier:0,scored:true},'ipeds-454227':{tier:0,scored:true},'ipeds-126827':{tier:2,scored:false},'ipeds-426314':{tier:2,scored:false},'ipeds-483124':{tier:2,scored:false}};

test('each school is listed, curated by its own transfer evidence, and tiered conservatively',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  for(const [id,want] of Object.entries(EXPECT)){
    const s=data.schools.find(x=>x.id===id);assert.ok(s,id+' listed');
    assert.equal(s.transferEvidence.tier,want.tier,id);assert.equal(s.relevance.providerLeadOnly,false);
    assert.ok(s.relevance.basis.includes('institutional-policy'),id);
    assert.equal(s.facts.some(f=>defs[f.definitionId].dimension==='transfer'),want.scored,id+' scored transfer fact');
  }
});

test('residency-only rules are never presented as transfer caps',async()=>{
  const data=await json('dist/data/college-rankings.json');
  for(const id of ['ipeds-126827','ipeds-426314','ipeds-483124'])for(const l of data.schools.find(x=>x.id===id).transferEvidence.limits){assert.equal(l.state,'no-separate-limit-published');assert.equal(l.scored,false);}
});

test('CTU keeps the school-stated Fast Track caveat and Chamberlain stays program-scoped',async()=>{
  const limits=(await json('content/rankings/transfer-limits/transfer-limits.json')).entries;
  const ctu=limits.find(e=>e.schoolId==='ipeds-126827');assert.match(ctu.limits[0].basis,/Fast Track program credits are non-transferable/);
  const cap=await readFile(resolve(root,ctu.source.capture),'utf8');assert.ok(cap.includes('Fast Track program credits are non-transferable.'));
  const ch=limits.find(e=>e.schoolId==='ipeds-454227').limits[0];assert.match(ch.label,/RN to BSN/);assert.deepEqual(ch.modalities,['online']);
});
