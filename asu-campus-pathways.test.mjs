/** ASU on-campus plans: same five majors as the Online set, official campus locations, fall 2026 all-campus tuition, no WUE for fall 2026 admits, ULC under the conservative cap. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const asOf='2026-12-03';
const SLUGS=['ba-business-administration-campus','bs-psychology-campus','bs-information-technology-campus','bs-criminology-criminal-justice-campus','bs-health-care-administration-policy-campus'];
const CAMPUS={
  'ba-business-administration-campus':'Polytechnic',
  'bs-psychology-campus':'West Valley',
  'bs-information-technology-campus':'Polytechnic',
  'bs-criminology-criminal-justice-campus':'Downtown Phoenix',
  'bs-health-care-administration-policy-campus':'Downtown Phoenix'};
const FEE={
  'ba-business-administration-campus':1774,
  'bs-psychology-campus':679, // category 1 college fee ($0): New College humanities and social sciences
  'bs-information-technology-campus':1774,
  'bs-criminology-criminal-justice-campus':884,
  'bs-health-care-administration-policy-campus':1424};
const kit=await loadKit(join(kitsRoot,'asu'));
const {doc}=compileKit(kit);
const models=SLUGS.map(slug=>doc.models.find(m=>m.id===`curriculum-asu-${slug}`));
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));

test('the ASU kit still verifies after the on-campus programs are added',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/asu-pathway-kit.json'),'utf8'),'stale; run the on-campus generator and compile');
  assert.ok(models.every(Boolean));
  assert.equal(models.length,5);
});

test('on-campus plans use official all-campus nonresident tuition, stay at confirmation, and do not apply WUE',async()=>{
  const rates=await json('dist/data/plan-estimate-rates.json'),index=(await json('dist/data/plan-library-index.json')).plans;
  for(const slug of SLUGS){
    const model=models[SLUGS.indexOf(slug)];
    assert.deepEqual(model.modalities,['campus']);
    assert.equal(model.format,'On campus');
    assert.equal(model.institutionMinCredits,30);
    assert.equal(model.externalMaxCredits,90);
    assert.equal(model.alternativeMaxCredits,60);
    assert.ok(model.rulesNotes.some(t=>/Universal Learner/.test(t)&&/not yet admitted/.test(t)));
    assert.ok(model.rulesNotes.some(t=>/WUE does not apply/.test(t)));
    assert.ok(model.pricing.notes.some(t=>/no longer participates in WUE/.test(t)));
    assert.equal(model.pricing.model,'banded-term');
    assert.equal(model.pricing.termRate,17858);
    assert.equal(model.pricing.partTimeRate,1488);
    const entry=rates.entries.find(e=>e.modelIds.includes(model.id));
    assert.equal(entry.tuition.type,'banded-term');
    assert.equal(entry.tuition.termRate,17858);
    assert.equal(entry.tuition.bandMin,12);
    assert.equal(entry.feesPerTerm,FEE[slug]);
    assert.equal(entry.modality,'campus');
    const plan=index[`${slug.startsWith('ba-')||slug.startsWith('bs-')?'asu-':''}${slug}`]||index[`asu-${slug}`];
    assert.ok(plan,slug);
    assert.equal(plan.tier,'confirmation');
    assert.equal(plan.published,false);
    assert.equal(plan.buildable,true);
    assert.equal(plan.start.total,120);
    assert.ok(plan.start.university>=30);
    assert.ok(plan.start.university+plan.start.outside===120||plan.start.total===120);
    assert.equal(plan.fit.modality,'campus');
    assert.match(plan.fit.tuitionLabel,/17,858/);
    assert.ok((plan.fit.tuitionLabel+plan.fit.billingLabel).length);
  }
});

test('Universal Learner options on the on-campus plans keep the before-admission rule, $425 fee, and conservative cap',async()=>{
  const index=await json('content/research/asu-ulc-courses-2026-12-03.json'),byCode=new Map(index.courses.map(c=>[c.code.replace(/\s+/g,''),c]));
  for(const model of models){
    assert.ok(model.defaultProviders.includes('ASU Universal Learner'));
    const ulc=model.requirements.flatMap(r=>(r.options||[]).map(o=>({r,o}))).filter(({o})=>o.provider==='ASU Universal Learner');
    assert.ok(ulc.length>=10,model.id);
    for(const {o} of ulc){
      const c=byCode.get(o.code);assert.ok(c,o.code);
      assert.equal(o.cost,425);
      assert.equal(o.countsTowardAlternativeCap,true);
      assert.ok((o.conditions||[]).some(t=>/cannot take ULCs/.test(t)));
      assert.ok((o.conditions||[]).some(t=>/resident credit/.test(t)&&/Needs school confirmation/.test(t)));
      if(o.evidence==='published')assert.equal(o.receivingCode,c.code);
      else assert.notEqual(o.evidence,'published');
    }
  }
});

test('each on-campus plan names its official campus and is not marked accepted',async()=>{
  for(const slug of SLUGS){
    const model=models[SLUGS.indexOf(slug)];
    assert.match(model.title,new RegExp(CAMPUS[slug].replace(/ /g,'\\s+')));
    assert.ok(model.pricing.notes.some(t=>t.includes(CAMPUS[slug])),slug);
    assert.ok(model.pricing.notes.some(t=>/not offered at Tempe/.test(t)),slug);
    assert.equal(model.completeExecutablePathway,false);
  }
});
