/** University of Phoenix kit: BS in Business grounded in the 2026-2027 online catalog and the Sophia partner table Phoenix links. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-01',ID='curriculum-university-of-phoenix-bs-business',ROUTE='university-of-phoenix-bs-business';
const kit=await loadKit(join(kitsRoot,'university-of-phoenix'));
const {doc}=compileKit(kit);
const model=doc.models.find(m=>m.id===ID);
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const req=id=>model.requirements.find(r=>r.id===id);
const CORE=['com-295','bis-221','mgt-312','mgt-316','acc-290','acc-291','ldr-321t','eth-321','eco-365','eco-372','fin-370','mkt-421','qnt-375','bus-475'];

test('the Phoenix kit verifies and publishes exactly content/curricula/university-of-phoenix.json',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/university-of-phoenix.json'),'utf8'),'stale; run npm run factory:publish');
  assert.deepEqual(doc.models.map(m=>m.id),[ID]);
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('every new source stores URL, edition, checked date, hash, recheck date and a capture holding its quotes',async()=>{
  const ids=['phoenix-catalog-2026-27-bsb','phoenix-catalog-2026-27-transfer-gened-policies','phoenix-catalog-2026-27-online-tuition-fees','phoenix-catalog-2026-27-course-format','phoenix-sophia-partner-table','phoenix-alternative-credit-options','phoenix-tuition-page'];
  for(const id of ids){
    const s=kit.school.sources.find(x=>x.id===id);assert.ok(s,id);
    assert.match(s.url,/^https:\/\/(www\.phoenix\.edu|phoenix\.sophia\.org)\//,id);
    assert.ok(s.edition&&s.checked==='2026-12-01'&&/^[0-9a-f]{64}$/.test(s.documentSha256)&&/^20\d\d-\d\d-\d\d$/.test(s.recheckBy),id);
    const meta=await json(s.capture.replace(/\.txt$/,'.json'));assert.equal(meta.sha256,s.captureSha256,id);
  }
  for(const id of ids.slice(0,4))assert.match(kit.school.sources.find(x=>x.id===id).edition,/Effective July 1, 2026 Through June 30, 2027 With Updates Added: December 1, 2026/);
});

test('catalog structure stays exact: 120 semester credits = 36 gen ed + 42 required course of study + 42 electives, 30 upper-division, 30 at UOPX',()=>{
  assert.equal(model.totalCredits,120);assert.equal(model.creditSystem,'semester');
  const sum=g=>model.requirements.filter(r=>r.group===g).reduce((n,r)=>n+r.credits,0);
  assert.equal(sum('general-education'),36);assert.equal(sum('major'),42);assert.equal(sum('electives'),42);
  assert.equal(model.requirements.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0),30,'the ten 300/400-level required courses give exactly 30 upper-division credits');
  assert.equal(model.institutionMinCredits,30);assert.equal(model.upperMinCredits,30);assert.equal(model.externalMaxCredits,90);
  assert.equal(model.alternativeMaxCredits,undefined,'no separate ACE/alternative-credit limit is published');
  assert.deepEqual(model.requirements.filter(r=>r.institutionalOnly).map(r=>r.id).sort(),['bus-475','gen-201'],'GEN 201 and the non-waivable capstone are UOPX courses');
});

test('outside options are Sophia partner-table rows only, all conditional, and none duplicates a required BSB course',()=>{
  const outside=model.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.ok(outside.length>0&&outside.every(o=>o.provider==='Sophia'));
  assert.ok(outside.every(o=>o.evidence!=='published'),'category rows from a provider-hosted table stay conditional');
  const dup=['SOPH-0059','SOPH-0093','SOPH-0083','SOPH-0010','SOPH-0079','SOPH-0096','SOPH-0076','SOPH-0032','SOPH-0011','SOPH-0012','SOPH-0033','SOPH-0085','SOPH-0091'];
  assert.deepEqual(outside.filter(o=>dup.includes(o.code)).map(o=>o.code),[]);
  for(const id of CORE)assert.ok(!(req(id).options||[]).some(o=>o.provider==='Sophia'),id+' is planned at UOPX');
  assert.ok(!outside.some(o=>['SOPH-0055','SOPH-0080','SOPH-0060'].includes(o.code)),'no math below college algebra, no PE-type wellness course, no 4-credit course');
});

test('Pathway B content areas are covered by the general-education picks',()=>{
  const codes=id=>(req(id).options||[]).filter(o=>o.provider==='Sophia').map(o=>o.code);
  assert.deepEqual(codes('gen-comm-composition'),['SOPH-0015']);
  assert.deepEqual(codes('gen-comm-research-writing'),['SOPH-0030']);
  assert.deepEqual(codes('gen-hum-critical-thinking'),['SOPH-0065']);
  assert.deepEqual(codes('gen-soc-psychology'),['SOPH-0048']);
});

test('take-next order keeps the catalog prerequisites; GEN 201 comes first',()=>{
  assert.deepEqual(req('mgt-312').prerequisites,['com-295']);assert.deepEqual(req('acc-291').prerequisites,['acc-290']);
  assert.deepEqual(req('fin-370').prerequisites,['acc-291']);assert.deepEqual(req('mkt-421').prerequisites,['fin-370']);
  assert.deepEqual(req('ldr-321t').prerequisites,['mgt-312']);
  assert.deepEqual([...req('bus-475').prerequisites].sort(),['eco-365','eco-372','eth-321','fin-370','ldr-321t','mgt-316','mkt-421','qnt-375']);
  assert.ok(req('qnt-375').prerequisites.includes('gen-math-1'),'math proficiency before QNT 375');
  for(const id of ['com-295','bis-221'])assert.ok(req(id).prerequisites.includes('gen-201'),id);
});

test('the default plan has no repeated Sophia course and stays at the confirmation tier with an estimate',async()=>{
  const b=await json('dist/data/baseline-index.json');
  const find=o=>{if(o&&typeof o==='object')for(const [k,v] of Object.entries(o)){if(k===`${ID}|${ROUTE}|online`)return v;const r=find(v);if(r)return r;}};
  const entry=find(b);assert.ok(entry);
  const codes=entry.rows.filter(r=>r.provider==='Sophia').map(r=>r.code);
  assert.equal(new Set(codes).size,codes.length);assert.equal(codes.length,25);
  const rates=await json('dist/data/plan-estimate-rates.json'),rate=rates.entries.find(e=>e.modelIds.includes(ID));
  assert.equal(rate.tuition.rate,426);assert.equal(rate.feesPerUnit,60);assert.deepEqual(rate.catalogs,['2026-2027']);
  const plan=(await json('dist/data/plan-library-index.json')).plans[ROUTE];
  assert.equal(plan.tier,'confirmation');assert.equal(plan.published,false);
  assert.deepEqual(plan.start,{outside:75,university:45,total:120});
  assert.equal(plan.fit.tuitionLabel,'$426 per credit');
  assert.ok(plan.estimate.min>=45*486&&plan.estimate.max>=plan.estimate.min,'UOPX share alone is 45 credits x ($426 + $60)');
});
