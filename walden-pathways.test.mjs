/** Walden kit: BS in Business Administration (course-based) from the Feb 2026 catalog, the Student Handbook and Walden's own Sophia list. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-02',ID='curriculum-walden-university-bs-business-administration',ROUTE='walden-university-bs-business-administration';
const kit=await loadKit(join(kitsRoot,'walden-university'));
const {doc}=compileKit(kit);
const model=doc.models.find(m=>m.id===ID);
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

test('the Walden kit verifies and publishes exactly content/curricula/walden-university.json',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/walden-university.json'),'utf8'),'stale; run the Walden add script and npm run factory:publish');
  assert.deepEqual(doc.models.map(m=>m.id),[ID,`${ID}-tempo`,'curriculum-walden-university-bs-criminal-justice-tempo','curriculum-walden-university-bs-early-childhood-studies-tempo','curriculum-walden-university-bs-public-health-tempo','curriculum-walden-university-bs-nursing-rn-bsn-tempo','curriculum-walden-university-mba-tempo','curriculum-walden-university-ms-human-resource-management-tempo'],'course-based BSBA plus the five undergraduate and two graduate Tempo Learning® plans');
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('every Walden source stores URL, edition, checked date, document hash, recheck date, and its capture holds every quote',async()=>{
  const own=kit.school.sources.filter(s=>s.capture);
  assert.ok(own.length>=9);
  const text={};
  for(const s of own){
    assert.match(s.url,/^https:\/\/(academics\.waldenu\.edu|academicguides\.waldenu\.edu|www\.waldenu\.edu|lgapi-us\.libapps\.com)\//,s.id);
    assert.ok(s.edition&&/^2026-12-0[12]$/.test(s.checked)&&/^[0-9a-f]{64}$/.test(s.documentSha256)&&/^20\d\d-\d\d-\d\d$/.test(s.recheckBy),s.id);
    text[s.id]=norm(await readFile(resolve(root,s.capture),'utf8'));
  }
  let n=0;const walk=o=>{if(Array.isArray(o))o.forEach(walk);else if(o&&typeof o==='object'){if(o.sourceId&&typeof o.text==='string'&&text[o.sourceId]){n++;assert.ok(text[o.sourceId].includes(norm(o.text)),o.sourceId+': '+o.text.slice(0,60));}Object.values(o).forEach(walk);}};
  for(const p of kit.programs)walk(p);walk(kit.equivalencies);
  assert.ok(n>150,'quotes checked: '+n);
});

test('handbook and catalog policies stay exact in quarter credits',()=>{
  assert.equal(model.creditSystem,'quarter');assert.equal(model.totalCredits,181);
  assert.equal(model.requirements.reduce((sum,r)=>sum+r.credits,0),181,'real units add up to the degree');
  assert.equal(model.externalMaxCredits,135);assert.equal(model.institutionMinCredits,45);assert.equal(model.upperMinCredits,60);
  assert.deepEqual(model.requirements.filter(r=>r.institutionalOnly).map(r=>r.id).sort(),['busi-4925','hmnt-1001'],'HMNT 1001 and the capstone are taken at Walden');
  const outside=model.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.ok(outside.length>0&&outside.every(o=>o.provider==='Sophia'),'outside options come only from Walden’s own Sophia list');
  assert.ok(outside.every(o=>o.upper===false),'Sophia credit never counts toward the 60 upper-level credits');
  const upperPlaced=model.requirements.filter(r=>r.upper).flatMap(r=>(r.options||[]).filter(o=>o.provider==='Sophia'));
  assert.ok(upperPlaced.length>0&&upperPlaced.every(o=>o.evidence==='conditional'),'rows placed on 3000-level courses are conditional');
  assert.ok(model.requirements.filter(r=>!r.upper).flatMap(r=>(r.options||[]).filter(o=>o.provider==='Sophia')).every(o=>o.evidence==='published'),'every other row is a published school-list match');
});

test('take-next keeps the capstone last',()=>{
  const cap=model.requirements.find(r=>r.id==='busi-4925');
  assert.equal(cap.prerequisites.length,model.requirements.length-1);
});

test('cost is an estimate from the published course-based tuition; quarter units are labeled; the plan stays at the confirmation tier',async()=>{
  assert.equal(model.pricing.amount,360);assert.equal(model.pricing.period,'quarter credit');
  const rates=await json('dist/data/plan-estimate-rates.json'),entry=rates.entries.find(e=>e.modelIds.includes(ID));
  assert.equal(entry.tuition.rate,360);assert.equal(entry.feesPerTerm,185);assert.equal(entry.creditSystem,'quarter');
  assert.ok(entry.missing.some(m=>/3\/1\/2027/.test(m)),'the higher March 2027 rate is disclosed');
  const plan=(await json('dist/data/plan-library-index.json')).plans[ROUTE];
  assert.equal(plan.tier,'confirmation');assert.equal(plan.published,false);assert.equal(plan.buildable,true);
  assert.deepEqual(plan.questions,['Ask the school to confirm 3 proposed course matches for this exact program before paying for them.'],'Sophia rows on 3000-level Walden courses stay explicit: Walden has not published whether they count as upper level');
  assert.deepEqual(plan.start,{outside:105,university:76,total:181});
  assert.equal(plan.fit.tuitionLabel,'$360 per quarter credit');
  assert.ok(plan.estimate.min>27360&&plan.estimate.max>=plan.estimate.min);
});
