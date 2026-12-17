/** SNHU kit: five online bachelor's plans from SNHU's 2026-2027 Kuali catalog, its transfer and credit-for-prior-learning policies, and the catalog's own credit-for-prior-learning awards. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-17',SLUGS=['bs-business-administration','ba-psychology','bs-information-technologies','bs-healthcare-administration','bs-criminal-justice'];
const kit=await loadKit(join(kitsRoot,'snhu'));
const {doc,documents}=compileKit(kit);
const models=SLUGS.map(slug=>doc.models.find(m=>m.id===`curriculum-snhu-${slug}`));
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const norm=t=>String(t||'').normalize('NFKC').replace(/&amp;/g,'&').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

test('the SNHU kit verifies and publishes both exact curriculum documents',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.deepEqual(documents.map(document=>document.path),['content/curricula/snhu-pathway-kit.json','content/curricula/snhu-sport-management.json']);
  for(const document of documents)assert.equal(serializePublished(document.doc),await readFile(resolve(root,document.path),'utf8'),document.path+' is stale; publish the SNHU kit');
  assert.ok(models.every(Boolean),'all five bachelor plans compile');
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('every quote is in its stored capture',async()=>{
  const text={};
  for(const s of kit.school.sources.filter(s=>s.capture))text[s.id]=norm(await readFile(resolve(root,s.capture),'utf8'));
  let n=0;const walk=o=>{if(Array.isArray(o))o.forEach(walk);else if(o&&typeof o==='object'){if(o.sourceId&&typeof o.text==='string'&&text[o.sourceId]){n++;assert.ok(text[o.sourceId].includes(norm(o.text)),o.sourceId+': '+o.text.slice(0,60));}Object.values(o).forEach(walk);}};
  for(const p of kit.programs.filter(p=>SLUGS.includes(p.slug)))walk(p);
  assert.ok(n>500,'quotes checked: '+n);
});

test('semester credits, 30 SNHU credits, NECHE accreditation cited, and no future course is accepted',()=>{
  for(const model of models){
    assert.equal(model.creditSystem,'semester');assert.equal(model.totalCredits,120);
    assert.equal(model.requirements.reduce((sum,r)=>sum+r.credits,0),120,model.id);
    assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);
    const outside=model.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
    assert.ok(outside.length>50,model.id);
    assert.ok(outside.every(o=>['published','conditional'].includes(o.evidence)),'only published or needs-confirmation evidence');
    assert.ok(!JSON.stringify(model).includes('"status":"accepted"'),'nothing is marked accepted');
    assert.ok(outside.filter(o=>o.evidence==='published').every(o=>o.receivingCode),'published matches name the exact SNHU course');
  }
  assert.ok(kit.school.sources.some(s=>/accreditation/i.test(s.url)),'SNHU accreditation page is a source');
});

test('SNHU online tuition estimates cover all five reviewed online bachelor plans',async()=>{
  const rates=await json('dist/data/plan-estimate-rates.json'),index=(await json('dist/data/plan-library-index.json')).plans;
  for(const slug of SLUGS){
    const id=`curriculum-snhu-${slug}`,entry=rates.entries.find(e=>e.modelIds.includes(id));
    assert.equal(entry.tuition.rate,354);assert.equal(entry.creditSystem,'semester');
    const plan=index[`snhu-${slug}`];assert.ok(plan,slug);
    const expectedStart={'bs-business-administration':{outside:90,university:30,total:120},'ba-psychology':{outside:84,university:36,total:120},'bs-information-technologies':{outside:75,university:45,total:120},'bs-healthcare-administration':{outside:63,university:57,total:120},'bs-criminal-justice':{outside:72,university:48,total:120}};
    assert.equal(plan.tier,'reviewed');assert.equal(plan.published,true);assert.equal(plan.openItems,0);
    assert.deepEqual(plan.start,expectedStart[slug]);
    assert.equal(plan.start.total,120);assert.ok(plan.start.university>=30);
    assert.equal(plan.fit.tuitionLabel,'$354 per credit');
  }
});
