/** Claremont Lincoln and CSU Global kits (2026-12-03): school invariants the plans rely on. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-03';
const load=async name=>{const kit=await loadKit(join(kitsRoot,name));return {kit,doc:compileKit(kit).doc};};
const credits=reqs=>reqs.reduce((sum,r)=>sum+r.credits,0);

test('CLU kit verifies, is published and models 60 credits in, 30 residency and a 90 cap',async()=>{
  const {kit,doc}=await load('claremont-lincoln');
  const result=await verifyKit(kit,{asOf});assert.deepEqual(result.errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/claremont-lincoln.json'),'utf8'));
  const m=doc.models.find(x=>x.id==='curriculum-claremont-lincoln-ba-organizational-leadership-management');
  assert.equal(credits(m.requirements),120);
  assert.equal(m.admissionRequirement.minimumTransferCredits,60);
  assert.equal(m.institutionMinCredits,30);
  assert.equal(m.externalMaxCredits,90);
  const residency=m.requirements.filter(r=>r.institutionalOnly);
  assert.ok(credits(residency)>=30,'residency courses cover 30 credits');
  // CLU courses are never offered by an outside provider in this plan.
  for(const r of m.requirements.filter(r=>r.upper))assert.ok(r.options.every(o=>o.provider==='University'||o.conditions?.length),r.id);
  assert.equal(m.pricing.amount,90);
  const claims=m.completionTimeClaims.map(c=>c.claim).join(' | ');for(const t of ['24 months','13 months','12 months'])assert.match(claims,new RegExp(t));
});

test('CSU Global kit keeps Sophia within the 60-credit non-traditional cap',async()=>{
  const {kit,doc}=await load('csu-global');
  const result=await verifyKit(kit,{asOf});assert.deepEqual(result.errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/csu-global.json'),'utf8'));
  const m=doc.models.find(x=>x.id==='curriculum-csu-global-bs-business-management');
  assert.equal(credits(m.requirements),120);
  const open=m.requirements.filter(r=>r.slot?.kind==='free-elective');
  assert.equal(credits(open),30);
  for(const r of open)assert.ok(r.options.every(o=>o.provider==='University'),r.id);
  const sophiaSlots=m.requirements.filter(r=>r.options.some(o=>o.provider==='Sophia'));
  assert.ok(credits(sophiaSlots)<=60,'Sophia-capable slots stay within the 60-credit non-traditional cap');
});

test('school landing pages for the new schools carry sourced facts and plan links',async()=>{
  const lib=JSON.parse(await readFile(resolve(root,'dist/data/plan-library-index.json'),'utf8')).plans;
  for(const name of ['claremont-lincoln','csu-global','excelsior']){
    const page=JSON.parse(await readFile(resolve(root,'content/school-landing/'+name+'.json'),'utf8'));
    const ids=new Set(page.sources.map(s=>s.id));
    for(const f of [...page.facts,...page.pros,...page.cons])for(const id of f.sourceIds)assert.ok(ids.has(id),name+' '+id);
    for(const s of page.sources)assert.ok(Date.parse(asOf)-Date.parse(s.checkedOn)<=90*864e5,name+' '+s.id+' is fresh');
    const expectedTier=name==='excelsior'?'reviewed':'confirmation';
    for(const item of page.programs.items)assert.equal(lib[item.online]?.tier,expectedTier,item.online);
    if(page.campusPhoto){
      const p=page.campusPhoto,c=p.credit||{};
      assert.ok(p.src&&p.alt&&p.width&&p.height&&c.author&&c.license&&c.sourceUrl&&c.licenseUrl,name+' photo credit');
    }
  }
});
