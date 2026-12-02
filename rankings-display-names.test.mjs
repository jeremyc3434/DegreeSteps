import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const Engine=require('./dist/rankings-engine.js');
const UI=require('./dist/rankings.js');
const data=JSON.parse(fs.readFileSync(new URL('./dist/data/college-rankings.json',import.meta.url)));
const catalog=JSON.parse(fs.readFileSync(new URL('./content/rankings/display-names/display-names.json',import.meta.url)));

test('display-name captures keep a verbatim official-site quote and a matching hash',()=>{
  assert.equal(catalog.schemaRevision,'rankings-display-names-v1');
  assert.ok(catalog.entries.length>=4);
  for(const entry of catalog.entries){
    const text=fs.readFileSync(new URL(entry.source.capture,import.meta.url),'utf8');
    assert.equal(createHash('sha256').update(text).digest('hex'),entry.source.sha256);
    assert(text.includes(entry.source.quote));
    assert(text.includes(entry.source.url));
    assert.match(entry.source.url,/^https:\/\//);
  }
});

test('sourced public names appear on cards, keep the IPEDS name as data and a tooltip, and do not change ratings',()=>{
  const ranked=Engine.rank(data,{level:'bachelor'});
  const phoenix=ranked.items.find(s=>s.id==='university-of-phoenix');
  assert.equal(phoenix.name,'University of Phoenix-Arizona');
  assert.equal(phoenix.displayName,'University of Phoenix');
  assert.equal(phoenix.ipedsName,'University of Phoenix-Arizona');
  assert.equal(phoenix.rating.score,85);
  assert.equal(phoenix.rank,1);
  const html=UI.renderCard(phoenix,0,{view:'general'});
  assert.match(html,/>University of Phoenix</);
  assert(!html.includes('>University of Phoenix-Arizona<'));
  assert.match(html,/title="IPEDS directory name: University of Phoenix-Arizona"/);
  for(const entry of catalog.entries){
    const school=data.schools.find(s=>s.id===entry.id);
    assert.equal(school.name,entry.ipedsName);
    assert.equal(school.displayName,entry.displayName);
    const item=Engine.profile(data,entry.id,{level:'bachelor'})||Engine.rank(data,{level:'any'}).items.find(s=>s.id===entry.id)||ranked.items.find(s=>s.id===entry.id);
    const card=UI.renderCard(item||school,0,{view:'general'});
    assert(card.includes('>'+entry.displayName+'<'));
    assert(card.includes('IPEDS directory name: '+entry.ipedsName));
  }
});

test('IPEDS suffixes are not shortened unless the school site uses the shorter public name',()=>{
  const keep={
    asu:'Arizona State University Campus Immersion',
    'ipeds-483124':'Arizona State University Digital Immersion',
    'ipeds-426314':'Embry-Riddle Aeronautical University-Worldwide',
    'ipeds-488679':'Indiana Wesleyan University-National & Global',
    'ipeds-126827':'Colorado Technical University-Colorado Springs',
    uagc:'The University of Arizona Global Campus',
    umgc:'University of Maryland Global Campus',
    'ipeds-459727':'Touro University Worldwide'
  };
  for(const [id,name] of Object.entries(keep)){
    const school=data.schools.find(s=>s.id===id);
    assert.ok(school,id);
    assert.equal(school.name,name);
    assert.equal(school.displayName,undefined);
    const unchanged=catalog.reviewedUnchanged.find(row=>row.id===id);
    assert.ok(unchanged,id);
  }
  assert.ok(Engine.rank(data,{level:'bachelor',query:'University of Phoenix'}).items.some(s=>s.id==='university-of-phoenix'));
  assert.ok(Engine.rank(data,{level:'bachelor',query:'University of Phoenix-Arizona'}).items.some(s=>s.id==='university-of-phoenix'));
});

test('the reported-campus chip states the IPEDS DISTNCED meaning and does not claim a verified teaching campus',()=>{
  const phoenix=Engine.rank(data,{level:'bachelor'}).items.find(s=>s.id==='university-of-phoenix');
  assert.equal(phoenix.campus.status,'reported');
  assert.equal(phoenix.campus.label,'Not all programs fully online (2025)');
  assert.match(phoenix.campus.note,/not all of its programs are offered completely through distance education/i);
  assert(!/Campus study reported/i.test(phoenix.campus.label));
  const html=UI.renderCard(phoenix,0,{view:'general'});
  assert.match(html,/Not all programs fully online \(2025\)/);
  assert(!html.includes('Campus study reported'));
  assert(html.includes(phoenix.campus.note.slice(0,40)));
  const documented=data.schools.find(s=>s.campus.status==='documented');
  if(documented){
    const card=UI.renderCard(Engine.profile(data,documented.id,{level:'bachelor'})||documented,0,{view:'campus'});
    assert.match(card,/>Teaching campus</);
  }
});
