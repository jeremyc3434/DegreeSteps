/** Coverage gap fix (2026-12-01): CSU Global, Empire State, Herzing and Strayer reach Rankings with reviewed identities and quoted transfer limits. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));

test('every pathway kit with a national identity is on Rankings',async()=>{
  const data=await json('dist/data/college-rankings.json');
  for(const id of ['csu-global','empire-state','herzing','strayer']){
    const s=data.schools.find(x=>x.id===id);assert.ok(s,id+' is listed');
    assert.equal(s.relevance.status,'curated-opportunity');
  }
});

test('reviewed branch identities are exact IPEDS units, and the kit brand stays visible as an alias',async()=>{
  const data=await json('dist/data/college-rankings.json'),by=id=>data.schools.find(x=>x.id===id);
  assert.equal(by('strayer').unitid,'459994');assert.ok(by('strayer').aliases.includes('Strayer University'));
  assert.equal(by('herzing').unitid,'240392');assert.ok(by('herzing').aliases.includes('Herzing University'));
  assert.equal(by('empire-state').unitid,'196264');assert.equal(by('csu-global').unitid,'476975');
  assert.equal(data.summary.unassignedStartingPlans,0,'Strayer plans are tied to the Strayer school record');
  assert.equal(by('strayer').actions.startingPlans,8);
});

test('the four new transfer limits are quoted verbatim from the school’s own retained pages, in real units',async()=>{
  const limits=await json('content/rankings/transfer-limits/transfer-limits.json');
  const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
  const want={'csu-global':[90,120,'semester'],'empire-state':[94,124,'semester'],strayer:[126,180,'quarter'],herzing:[90,120,'semester']};
  for(const [id,[credits,total,system]] of Object.entries(want)){
    const e=limits.entries.find(x=>x.schoolId===id);assert.ok(e,id);
    for(const k of ['sourceType','edition','accessedOn','sha256','recheckBy'])assert.ok(e.source[k],id+' '+k);
    const side=await json(e.source.capture.replace(/\.txt$/,'.json'));assert.equal(side.sha256,e.source.sha256);
    const text=norm(await readFile(resolve(root,e.source.capture),'utf8'));
    const l=e.limits[0];assert.equal(l.credits,credits);assert.equal(l.degreeCredits,total);assert.equal(l.creditSystem,system);
    assert.ok(text.includes(norm(l.quote)),id+' quote retained');
  }
  const data=await json('dist/data/college-rankings.json');
  for(const id of Object.keys(want))assert.equal(data.schools.find(x=>x.id===id).transferEvidence.state,'published-limit',id);
});
