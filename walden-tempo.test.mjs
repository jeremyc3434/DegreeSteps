/** Walden Tempo Learning® plans (BSBA, BS in Criminal Justice, BS in Early Childhood Studies and BS in Public Health): competency-based, subscription-priced, quarter credits. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit} from './scripts/pathway-factory/compile.mjs';

const kit=await loadKit(join(kitsRoot,'walden-university'));
const {doc}=compileKit(kit);
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const PLANS=[
  {id:'curriculum-walden-university-bs-business-administration-tempo',route:'walden-university-bs-business-administration-tempo',credits:181,walden:['busi-4900'],rate:2900,later:'$3,000'},
  {id:'curriculum-walden-university-bs-criminal-justice-tempo',route:'walden-university-bs-criminal-justice-tempo',credits:180,walden:[],rate:2900,later:'$3,000'},
  // BS ECS: the handbook accepts no transfer credit for EDUC 1101, 3404, 4120, 4121 or 4220, so their Tempo versions stay at Walden.
  {id:'curriculum-walden-university-bs-early-childhood-studies-tempo',route:'walden-university-bs-early-childhood-studies-tempo',credits:180,walden:['educ-1101tl','educ-3404tl','educ-4120tl','educ-4121tl','educ-4220tl'],rate:1650,later:'$1,700'},
  // BS Public Health: only the PUBH 4900 capstone is on the handbook's no-transfer list (HMNT 1001, HMNT 1002 and PUBH 4925 are not in the Tempo ledger).
  {id:'curriculum-walden-university-bs-public-health-tempo',route:'walden-university-bs-public-health-tempo',credits:180,walden:['pubh-4900'],rate:2900,later:'$3,000',upper:55},
];

for(const p of PLANS)test(`${p.route}: real quarter credits, handbook transfer box, Sophia only from Walden's list`,()=>{
  const m=doc.models.find(x=>x.id===p.id);assert.ok(m);
  assert.equal(m.creditSystem,'quarter');assert.equal(m.totalCredits,p.credits);
  assert.equal(m.requirements.reduce((s,r)=>s+r.credits,0),p.credits,'real units add up to the degree');
  assert.equal(m.externalMaxCredits,135);assert.equal(m.institutionMinCredits,45);assert.equal(m.upperMinCredits,p.upper??60);
  assert.deepEqual(m.requirements.filter(r=>r.institutionalOnly).map(r=>r.id).sort(),p.walden);
  assert.equal(m.paceModel,'competency-subscription');assert.equal(m.learningFormat,'Tempo Learning®');
  const outside=m.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.ok(outside.length>=19&&outside.every(o=>o.provider==='Sophia'));
  assert.ok(outside.every(o=>o.upper===false),'Sophia credit never counts toward the 60 upper-level credits');
  assert.ok(outside.every(o=>o.evidence==='conditional'),'Tempo rows stay conditional on Walden and the Tempo coach');
  assert.equal(m.pricing.model,'subscription');assert.equal(m.pricing.amount,p.rate);assert.equal(m.pricing.period,'3 months');
  assert.equal(m.pricing.fees[0].amount,185);
  assert.ok(m.pricing.notes.some(n=>n.includes(p.later)&&/March 1, 2027/.test(n)),'the March 2027 increase is disclosed');
  assert.ok(m.pricing.notes.some(n=>/student’s own scenario/.test(n)),'the number of subscription periods is a scenario, not a predicted pace');
});

test('every Tempo plan stay at the confirmation tier with an estimate and no accepted course',async()=>{
  const plans=(await json('dist/data/plan-library-index.json')).plans;
  for(const p of PLANS){
    const plan=plans[p.route];assert.ok(plan,p.route);
    assert.equal(plan.tier,'confirmation');assert.equal(plan.published,false);assert.equal(plan.buildable,true);
    assert.equal(plan.start.total,p.credits);assert.ok(plan.start.outside<=135);
    assert.equal(plan.fit.tuitionLabel,`$${p.rate.toLocaleString('en-US')} per 3 months`);
    assert.ok(plan.estimate.min>0&&plan.estimate.max>=plan.estimate.min);
    assert.ok(!/accepted/i.test(JSON.stringify(plan.questions)));
  }
});
