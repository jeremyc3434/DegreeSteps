/** ASU kit: five ASU Online bachelor's plans from ASU's 2026-2027 curriculum checksheets, General Studies Gold, the undergraduate degree requirements and ASU's own CLEP/DSST credit tables, plus ASU Universal Learner Courses. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-03',SLUGS=['ba-business-administration','bs-psychology','bs-information-technology','bs-criminology-criminal-justice','bs-health-care-administration-policy'];
const kit=await loadKit(join(kitsRoot,'asu'));
const {doc}=compileKit(kit);
const models=SLUGS.map(slug=>doc.models.find(m=>m.id===`curriculum-asu-${slug}`));
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const norm=t=>String(t||'').normalize('NFKC').replace(/&amp;/g,'&').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

test('the ASU kit verifies and publishes exactly content/curricula/asu-pathway-kit.json',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/asu-pathway-kit.json'),'utf8'),'stale; run scripts/pathway-factory/add-asu-online-bachelors-2026-12-03.mjs and compile');
  assert.deepEqual(SLUGS.map(slug=>`curriculum-asu-${slug}`),models.map(m=>m?.id));
  assert.ok(SLUGS.every(slug=>doc.models.some(m=>m.id===`curriculum-asu-${slug}`)));
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('every ASU source is an asu.edu page with a capture that holds every quote',async()=>{
  const own=kit.school.sources.filter(s=>s.capture&&s.id.startsWith('asu-'));
  assert.ok(own.length>=14);
  const text={};
  for(const s of kit.school.sources.filter(s=>s.capture))text[s.id]=norm(await readFile(resolve(root,s.capture),'utf8'));
  for(const s of own)assert.match(s.url,/^https:\/\/([a-z.]+\.)?asu\.edu\//,s.id);
  let n=0;const walk=o=>{if(Array.isArray(o))o.forEach(walk);else if(o&&typeof o==='object'){if(o.sourceId&&typeof o.text==='string'&&text[o.sourceId]){n++;assert.ok(text[o.sourceId].includes(norm(o.text)),o.sourceId+': '+o.text.slice(0,60));}Object.values(o).forEach(walk);}};
  for(const p of kit.programs)walk(p);walk(kit.equivalencies);
  assert.ok(n>300,'quotes checked: '+n);
});

test('semester credits, 30 resident and 45 upper-division credits, a 60-credit exam cap, HLC cited',()=>{
  for(const model of models){
    assert.equal(model.creditSystem,'semester');assert.equal(model.totalCredits,120);
    assert.equal(model.requirements.reduce((sum,r)=>sum+r.credits,0),120,model.id);
    assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);assert.equal(model.upperMinCredits,45);assert.equal(model.alternativeMaxCredits,60);
    assert.ok(model.requirements.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0)>=45,model.id);
    assert.ok(model.rulesNotes.some(n=>/Sophia/.test(n)),'the missing Sophia/Study.com equivalencies are disclosed');
  }
  assert.ok(kit.programs.every(p=>p.quotes.some(q=>/Higher Learning Commission/.test(q.text))),'each checksheet’s HLC statement is cited');
});

test('outside options come only from ASU’s CLEP and DSST tables; only named-course matches are published and nothing is accepted',()=>{
  for(const model of models){
    const outside=model.requirements.flatMap(r=>(r.options||[]).map(o=>({r,o}))).filter(({o})=>!['University','ASU Universal Learner'].includes(o.provider));
    assert.ok(outside.length>=16,model.id);
    assert.ok(outside.every(({o})=>['CLEP','DSST'].includes(o.provider)));
    assert.ok(outside.every(({o})=>o.upper===false),'exam credit is lower division');
    for(const {r,o} of outside.filter(({o})=>o.evidence==='published'))assert.ok(r.code===o.receivingCode||(r.options||[]).some(u=>u.provider==='University'&&u.code===o.receivingCode),`${o.id} is published only on the ASU course it earns`);
    assert.ok(!JSON.stringify(model).includes('"status":"accepted"'));
    assert.ok(!model.requirements.some(r=>/scientific thinking/i.test(r.title)&&(r.options||[]).some(o=>o.provider==='CLEP')),'CLEP never fills SCIT');
  }
});

test('ASU Universal Learner Courses are ASU’s own courses at $25 + $400, taken before admission; only same-course matches are published',async()=>{
  const index=await json('content/research/asu-ulc-courses-2026-12-03.json'),byCode=new Map(index.courses.map(c=>[c.code.replace(/\s+/g,''),c]));
  const rates=await json('dist/data/plan-estimate-rates.json'),price=rates.providers.find(p=>p.provider==='ASU Universal Learner');
  assert.equal(price.amount,425);assert.match(price.label,/\$25 to enroll plus \$400/);
  for(const model of models){
    assert.ok(model.defaultProviders.includes('ASU Universal Learner'));
    const ulc=model.requirements.flatMap(r=>(r.options||[]).map(o=>({r,o}))).filter(({o})=>o.provider==='ASU Universal Learner');
    assert.ok(ulc.length>=10,model.id);
    for(const {r,o} of ulc){
      const c=byCode.get(o.code);assert.ok(c,o.code);
      assert.equal(o.credits,c.credits);assert.equal(o.credits,r.credits);if(o.receivingCode)assert.equal(o.receivingCode,c.code);else assert.notEqual(o.evidence,'published','open-slot placements are never school-published');
      assert.equal(o.creditOrigin,'institutional');assert.equal(o.cost,425);assert.equal(o.costEvidence.enrollmentFee+o.costEvidence.creditConversionFee,425);
      assert.ok((o.conditions||[]).some(t=>/cannot take ULCs/.test(t)),'before-admission rule shown');
      assert.ok((o.conditions||[]).some(t=>/resident credit/.test(t)&&/Needs school confirmation/.test(t)),'residency needs confirmation');assert.equal(o.countsTowardAlternativeCap,true);assert.match(o.conditions[0],/^Take before you are admitted to ASU.*\$425 per course.*Resident-credit status is unconfirmed/);
      const same=r.code===c.code||(r.options||[]).some(u=>u.provider==='University'&&u.code===c.code);
      if(o.evidence==='published')assert.ok(same,`${o.id} is published only on the same ASU course`);
      else assert.ok((o.conditions||[]).some(t=>/Needs school confirmation/.test(t)),o.id);
      if(/scientific thinking/i.test(r.title)&&!same)assert.match(c.designation,/^SCIT:/);
    }
  }
});

test('the conservative residency case holds: ULC and exam credit together stay within 60, outside credit within 90, and 30 resident credits remain',()=>{
  for(const model of models){
    assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);assert.equal(model.alternativeMaxCredits,60);
    assert.ok(model.rulesNotes.some(t=>/60-credit independent-learning and exam cap/.test(t)));
    assert.ok(model.rulesNotes.some(t=>/Universal Learner/.test(t)&&/not yet admitted/.test(t)&&/\$25/.test(t)&&/\$400/.test(t)));
  }
});

test('cost and pace are estimates from ASU’s fall 2026 online tuition and college fees; every plan is in the finder at the confirmation tier',async()=>{
  const rates=await json('dist/data/plan-estimate-rates.json'),index=(await json('dist/data/plan-library-index.json')).plans;
  const fees={'ba-business-administration':140,'bs-psychology':45,'bs-information-technology':140,'bs-criminology-criminal-justice':67,'bs-health-care-administration-policy':132};
  for(const slug of SLUGS){
    const entry=rates.entries.find(e=>e.modelIds.includes(`curriculum-asu-${slug}`));
    assert.equal(entry.tuition.rate,580);assert.equal(entry.feesPerUnit,fees[slug]);assert.equal(entry.creditSystem,'semester');
    assert.ok(entry.missing.some(m=>/7\.5 weeks/.test(m)));
    const plan=index[`asu-${slug}`];assert.ok(plan,slug);
    assert.equal(plan.tier,'confirmation');assert.equal(plan.published,false);assert.equal(plan.buildable,true);
    assert.equal(plan.start.total,120);assert.ok(plan.start.university>=30);
    assert.equal(plan.fit.tuitionLabel,'$580 per credit');
  }
});
