/** Coverage gap fill, Phase 2 (2026-12-01): East Texas A&M, TSTC, NAU, Sam Houston State and KU reach Rankings through documented formats. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const FILE='content/research/coverage-gap-new-cbe-schools-2026-12-01.json';
const IDS={'east-texas-a-m-university':['bachelor'],'ipeds-487320':['associate'],'ipeds-105330':['bachelor','graduate'],'ipeds-227881':['bachelor'],'ipeds-155317':['graduate']};

test('format evidence is verbatim in retained official captures with full provenance',async()=>{
  const doc=await json(FILE);
  for(const s of doc.schools){const text={};
    for(const src of s.sources){assert.ok(src.edition&&/^[0-9a-f]{64}$/.test(src.sha256)&&src.recheckBy,src.id);assert.equal((await json(src.capturePath.replace(/\.txt$/,'.json'))).sha256,src.sha256);text[src.id]=norm(await readFile(resolve(root,src.capturePath),'utf8'));for(const q of src.quotes)assert.ok(text[src.id].includes(norm(q)),q);}
    for(const p of s.programs){assert.ok(p.notes.some(n=>/^Format opportunity only/.test(n)));for(const e of p.evidence)assert.ok(text[e.sourceId].includes(norm(e.text)),e.text);}}
});

test('each school is listed with format facts at the documented levels only, and none is mislabeled as provider-only',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  for(const [id,levels] of Object.entries(IDS)){
    const s=data.schools.find(x=>x.id===id);assert.ok(s,id+' listed');
    const lv=new Set(s.facts.map(f=>({...defs[f.definitionId],value:f.value})).filter(f=>f.dimension==='acceleration'&&f.value===100).flatMap(f=>f.levels));
    assert.deepEqual([...lv].sort(),levels.slice().sort(),id);
    assert.notEqual(s.transferEvidence.state,'not-researched',id+' has reviewed school evidence');
    assert.equal(s.relevance.providerLeadOnly,false);
  }
});

test('NAU and TSTC residency rules are shown as rules, not invented transfer caps',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  for(const id of ['ipeds-105330','ipeds-487320']){const s=data.schools.find(x=>x.id===id);
    assert.equal(s.transferEvidence.state,'partial');assert.ok(s.transferEvidence.limits.every(l=>l.state==='no-separate-limit-published'&&!l.scored));
    assert.ok(!s.facts.some(f=>defs[f.definitionId].dimension==='transfer'),id+' has no scored transfer fact');}
});
