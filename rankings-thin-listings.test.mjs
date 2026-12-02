/** Coverage gap fill (2026-12-01): big listings that only had provider leads now show quoted transfer limits in real units. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
const want={franklin:[94,124,'semester'],'national-university':[135,180,'quarter'],'ipeds-449889':[90,120,'semester'],'ipeds-155061':[90,120,'semester']};

test('each new limit is verbatim in its retained official capture, with full provenance and real units',async()=>{
  const file=await json('content/rankings/transfer-limits/transfer-limits.json');
  for(const id of [...Object.keys(want),'ipeds-488846']){
    const e=file.entries.find(x=>x.schoolId===id);assert.ok(e,id);
    for(const k of ['sourceType','edition','accessedOn','sha256','recheckBy'])assert.ok(e.source[k],id+' '+k);
    assert.equal((await json(e.source.capture.replace(/\.txt$/,'.json'))).sha256,e.source.sha256,id);
    const text=norm(await readFile(resolve(root,e.source.capture),'utf8'));
    for(const l of e.limits)assert.ok(text.includes(norm(l.quote)),id+': '+l.quote);
    if(want[id]){const [c,t,s]=want[id];assert.deepEqual([e.limits[0].credits,e.limits[0].degreeCredits,e.limits[0].creditSystem],[c,t,s]);}
  }
});

test('University of the People is scored on its standard 50%, not the exception ceiling',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions,s=data.schools.find(x=>x.id==='ipeds-488846');
  const t=s.facts.map(f=>({...defs[f.definitionId],value:f.value})).filter(f=>f.dimension==='transfer');
  assert.deepEqual(t.map(f=>f.value),[50]);assert.match(t[0].label,/by exception/);
});

test('five thin listings are no longer provider-only',async()=>{
  const data=await json('dist/data/college-rankings.json');
  for(const id of [...Object.keys(want),'ipeds-488846'])assert.equal(data.schools.find(x=>x.id===id).transferEvidence.state,'published-limit',id);
});

test('Rio Salado records its catalog residency and prior-learning limits and says no overall transfer cap is published',async()=>{
  const fs=await import('node:fs'),crypto=await import('node:crypto');
  const data=await json('dist/data/college-rankings.json'),s=data.schools.find(x=>x.id==='ipeds-105668');
  assert.equal(s.transferEvidence.state,'partial');
  const ids=s.transferEvidence.limits.map(l=>l.id);assert.deepEqual(ids,['associate-residency','associate-prior-learning-cap']);
  for(const l of s.transferEvidence.limits)assert.equal(l.scored,false,l.id+' is not scored as an overall cap');
  const file=JSON.parse(fs.readFileSync('content/rankings/transfer-limits/transfer-limits.json','utf8')),e=file.entries.find(x=>x.schoolId==='ipeds-105668');
  const text=fs.readFileSync(e.source.capture,'utf8');
  assert.equal(crypto.createHash('sha256').update(text).digest('hex'),e.source.sha256);
  assert.match(e.source.edition,/797e168eb7cfcafdb9d42fe6f282d329cefb530208152890ea13a7c7993b2135/);
  const flat=text.replace(/\s+/g,' ');
  for(const l of e.limits)assert(flat.includes(l.quote),l.id+' quote is in the retained catalog capture');
});
