import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// Research round 2 (2026-12-01): every newly recorded transfer policy carries the full provenance standard Jeremy approved.
const file=JSON.parse(fs.readFileSync('content/rankings/transfer-limits/transfer-limits.json','utf8'));
const data=JSON.parse(fs.readFileSync('dist/data/college-rankings.json','utf8'));
const required=['sourceType','edition','accessedOn','sha256','recheckBy','capture','url'];
const researched=['wilmington','post','upper-iowa','south-college','troy','asu','indiana-tech','tiffin','nichols','norwich','capella','uagc','walden-university'];
test('round-2 transfer policies record type, edition, accessed date, capture hash and recheck date',()=>{
  for(const id of researched){
    const entries=file.entries.filter(e=>e.schoolId===id);
    assert(entries.length,id+' has a transfer-limit entry');
    for(const e of entries){
      for(const key of required)assert(e.source[key],id+' '+e.source.id+' records '+key);
      assert.match(e.source.recheckBy,/^\d{4}-\d{2}-\d{2}$/);
      const sidecar=JSON.parse(fs.readFileSync(e.source.capture.replace(/\.txt$/,'.json'),'utf8'));
      assert.equal(sidecar.sha256,e.source.sha256,id+' hash matches the retained capture');
      for(const limit of e.limits)assert(['published','no-separate-limit-published','not-binding-for-plan'].includes(limit.state),id+' '+limit.id+' has a state');
    }
  }
});
test('no researched school is left as Not yet confirmed; schools without an overall cap say so instead of inventing one',()=>{
  for(const id of researched){const s=data.schools.find(x=>x.id===id);assert(s,id);assert.notEqual(s.transferEvidence.state,'reviewed-no-limit',id);assert.notEqual(s.transferEvidence.state,'not-researched',id);}
  for(const id of ['asu','tiffin']){const s=data.schools.find(x=>x.id===id);assert.equal(s.transferEvidence.state,'partial');assert(!s.facts.some(f=>f.dimension==='transfer'),id+' has no invented transfer score');}
});
test('a school with no published overall cap says so on its card instead of “not captured yet”',async()=>{
  const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);
  const Engine=require('./dist/rankings-engine.js'),UI=require('./dist/rankings.js');
  const items=Engine.rank(data,{level:'bachelor'}).items;
  for(const id of ['asu','tiffin']){const html=UI.renderCard(items.find(x=>x.id===id),0,{view:'general'});assert.match(html,/publishes no overall transfer cap/);assert.doesNotMatch(html,/Not yet confirmed<\/dd>/);}
});
