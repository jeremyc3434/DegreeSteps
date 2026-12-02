import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {applyReviewedLinks,verifyLinks,LINKS_FILE} from './scripts/accreditation-links.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const read=async file=>JSON.parse(await readFile(path.join(root,file),'utf8'));

test('Antioch University (IPEDS 245892) is not hidden: HLC lists it as accredited, and the ended record belonged to the Antioch University Midwest location',async()=>{
  const raw=await read('content/rankings/accreditation/accreditation.json');
  const before=raw.records.find(r=>r.unitId===245892).regionalInstitutionalAccreditation;
  assert.equal(before.status,'reported-no-active-regional-record','the automatic DAPIP join still sees only the ended location record');
  assert.equal(before.agencies[0].locationName,'Antioch University Midwest');
  const rankings=await read('dist/data/college-rankings.json'),gate=await read('dist/data/accreditation-gate.json');
  const antioch=rankings.schools.find(s=>s.unitid===245892||s.unitid==='245892');
  assert(antioch,'Antioch University is listed in Rankings');
  const hlc=antioch.accreditation.agencies[0];
  assert.equal(hlc.code,'HLC');assert.equal(hlc.status,'reported-active');assert.equal(hlc.matchBasis,'reviewed-accreditor-link');
  assert.equal(hlc.accreditorDirectoryUrl,'https://www.hlcommission.org/institution/1527/');
  assert(antioch.accreditation.agencies.some(a=>a.status==='reported-ended'&&a.locationName==='Antioch University Midwest'),'the ended location record stays visible for audit');
  assert(!gate.rankingsHidden.some(h=>h.unitid==='245892'||h.unitid===245892));
  assert(gate.schools.some(s=>s.unitId===245892&&s.accreditors.some(a=>a.code==='HLC'&&a.status==='reported-active')));
});

test('Pacific College of Health and Science Chicago (IPEDS 442842) passes through the WSCUC directory listing of its Chicago location',async()=>{
  const rankings=await read('dist/data/college-rankings.json');
  const pacific=rankings.schools.find(s=>String(s.unitid)==='442842');
  assert(pacific);assert.equal(pacific.accreditation.agencies[0].code,'WSCUC');assert.equal(pacific.accreditation.agencies[0].status,'reported-active');
});

test('every reviewed link quotes the accreditor directory verbatim from a hashed capture, and only regional agencies can be linked',async()=>{
  const links=await read(LINKS_FILE);
  assert(verifyLinks(root,links));
  for(const link of links.links){assert(link.identityBasis&&link.problem&&link.dapip.dapipId);assert(link.evidence.some(e=>links.sources.find(s=>s.id===e.sourceId)?.capture));}
  const bad=structuredClone(links);bad.links[0].evidence[0].quotes=['Current status: Withdrawn'];
  assert.throws(()=>verifyLinks(root,bad),/quote not in capture/);
  const national=structuredClone(links);national.links[0].agency='DEAC';
  assert.throws(()=>verifyLinks(root,national),/regional agency/);
  const tampered=structuredClone(links);tampered.sources.find(s=>s.capture).sha256='0'.repeat(64);
  assert.throws(()=>verifyLinks(root,tampered),/hash/);
});

test('national-only schools stay hidden and keep their reason',async()=>{
  const rankings=await read('dist/data/college-rankings.json');
  const hidden=rankings.accreditationGate.hidden.map(h=>h.name);
  for(const name of ['Abraham Lincoln University','Newlane University','University of Arkansas Grantham','Texas Health and Science University','Boise Bible College'])assert(hidden.includes(name),name);
  assert.equal(hidden.length,12);
  const unchanged=applyReviewedLinks({records:[],sources:[]},{sources:[],links:[]},root);assert.deepEqual(unchanged.records,[]);
});
