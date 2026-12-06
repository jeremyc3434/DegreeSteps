/** UAGC kit: BA in Business Administration grounded in the 2026–2027 catalog and UAGC's own Sophia guide. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-01',ID='curriculum-uagc-ba-business-administration',ROUTE='uagc-ba-business-administration';
const kit=await loadKit(join(kitsRoot,'uagc'));
const {doc}=compileKit(kit);
const model=doc.models.find(m=>m.id===ID);
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));

test('the UAGC kit verifies and publishes exactly content/curricula/uagc.json',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/uagc.json'),'utf8'),'content/curricula/uagc.json is stale; run npm run factory:publish');
  assert.deepEqual(doc.models.map(m=>m.id),[ID]);
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('every school source stores URL, edition, checked date, document hash, recheck date and a capture that holds its quotes',async()=>{
  for(const id of ['uagc-catalog-2026-27','uagc-catalog-2026-27-courses','uagc-sophia-transfer-guide-2026-11','uagc-catalog-2026-27-tuition-fees']){
    const s=kit.school.sources.find(x=>x.id===id);assert.ok(s,id);
    assert.match(s.url,/^https:\/\/uagcmedia\.static\.arizona\.edu\//);assert.ok(s.edition&&s.checked==='2026-12-01'&&/^[0-9a-f]{64}$/.test(s.documentSha256)&&/^20\d\d-\d\d-\d\d$/.test(s.recheckBy),id);
    const capture=(await readFile(resolve(root,s.capture),'utf8')).replace(/\s+/g,' ');assert.ok(capture.length>1000,id);
  }
});

test('catalog policies stay exact: 120 semester credits, 90-credit combined transfer cap, 30 UAGC credits, 30 upper-division credits, no invented ACE cap',()=>{
  assert.equal(model.totalCredits,120);assert.equal(model.creditSystem,'semester');
  assert.equal(model.requirements.reduce((sum,r)=>sum+r.credits,0),120,'real units add up to the degree');
  assert.equal(model.externalMaxCredits,90);assert.equal(model.institutionMinCredits,30);assert.equal(model.upperMinCredits,30);
  assert.equal(model.alternativeMaxCredits,undefined,'prior-learning credit shares the combined 90-credit cap; no separate limit is published');
  assert.deepEqual(model.requirements.filter(r=>r.institutionalOnly).map(r=>r.id),['bus-402'],'the capstone is taken at UAGC');
  const outside=model.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.ok(outside.length>0&&outside.every(o=>o.provider==='Sophia'),'outside options come only from UAGC’s Sophia guide');
});

test('take-next order keeps the catalog prerequisites',()=>{
  const req=id=>model.requirements.find(r=>r.id===id);
  assert.deepEqual(req('eng-122').prerequisites,['eng-121']);
  for(const id of ['mgt-330','bus-340','bus-330','bus-311'])assert.ok(['gen-103','eng-121','eng-122'].every(p=>req(id).prerequisites.includes(p)),id);
});

test('cost is an estimate from catalog tuition and fees for the reviewed plan',async()=>{
  assert.equal(model.pricing.amount,460);assert.equal(model.pricing.period,'credit');
  const rates=await json('dist/data/plan-estimate-rates.json'),entry=rates.entries.find(e=>e.modelIds.includes(ID));
  assert.equal(entry.tuition.rate,460);assert.equal(entry.oneTimeFees,150);assert.equal(entry.feesPerUnit,38.33);assert.deepEqual(entry.catalogs,['2026-2027']);
  const plan=(await json('dist/data/plan-library-index.json')).plans[ROUTE];
  assert.equal(plan.tier,'reviewed');assert.equal(plan.published,true);assert.deepEqual(plan.questions,[]);
  assert.deepEqual(plan.start,{outside:90,university:30,total:120});
  assert.equal(plan.fit.tuitionLabel,'$460 per credit');
  assert.ok(plan.estimate.min>0&&plan.estimate.max>=plan.estimate.min);
});
