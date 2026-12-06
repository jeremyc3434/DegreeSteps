/** Walden Tempo Learning® plans (BSBA, BS in Criminal Justice, BS in Early Childhood Studies, BS in Public Health and RN-BSN, quarter credits; MBA and MS in Human Resource Management, semester credits): competency-based, subscription-priced. No network. */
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
  // RN-BSN: handbook accepts no transfer credit for NURS 3021 or NURS 4300 (its NURS 3100/4210/4220 entries are not in the Tempo core ledger).
  {id:'curriculum-walden-university-bs-nursing-rn-bsn-tempo',route:'walden-university-bs-nursing-rn-bsn-tempo',credits:180,walden:['nurs-3021','nurs-4300'],rate:3750,later:'$3,850'},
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

test('Tempo accelerated plans publish an all-Walden schedule when their named courses fit once each',async()=>{
  const plans=(await json('dist/data/plan-library-index.json')).plans;
  const quality=(await json('dist/data/pathway-quality-report.json')).programs;
  const reviewed=new Set(['bs-criminal-justice-tempo','bs-early-childhood-studies-tempo','bs-public-health-tempo']);
  for(const p of PLANS){
    const plan=plans[p.route];assert.ok(plan,p.route);
    const ready=reviewed.has(p.route.replace('walden-university-',''));
    assert.equal(plan.tier,ready?'reviewed':'confirmation');assert.equal(plan.published,ready);
    if(!ready)assert.equal(plan.buildable,true);
    assert.equal(plan.start.total,p.credits);assert.ok(plan.start.outside<=135);
    assert.equal(plan.fit.tuitionLabel,`$${p.rate.toLocaleString('en-US')} per 3 months`);
    assert.ok(plan.estimate.min>0&&plan.estimate.max>=plan.estimate.min);
    assert.ok(!/accepted/i.test(JSON.stringify(plan.questions)));
    if(ready){
      const report=quality.find(item=>item.modelId===p.id);
      const {publishedOnlyCandidate,conditionalCandidate}=report.baselineSelection;
      assert.equal(report.acceleration.mechanism,'self-paced');
      assert.equal(report.baselineSelection.selected,'published-only-baseline');
      assert.ok(conditionalCandidate.transferCredits>0);
      assert.equal(plan.start.outside,0);
      assert.equal(publishedOnlyCandidate.universityCredits,p.credits);
      assert.ok(publishedOnlyCandidate.rows.every(row=>row.code&&row.provider==='University'));
      assert.equal(new Set(publishedOnlyCandidate.rows.map(row=>row.code)).size,publishedOnlyCandidate.rows.length);
    }
  }
});

// Graduate Tempo plans are semester-credit, Walden-only ledgers: no Sophia or other outside provider, no incoming award proposed.
const GRAD=[
  {id:'curriculum-walden-university-mba-tempo',route:'walden-university-mba-tempo',rate:3100,later:'$3,100',walden:['wmba-6000a','wmba-6990a'],fee:'$190'},
  {id:'curriculum-walden-university-ms-human-resource-management-tempo',route:'walden-university-ms-human-resource-management-tempo',rate:4000,later:'$4,100',walden:['mhrm-6101','mhrm-6901'],fee:'$190'},
];
for(const p of GRAD)test(`${p.route}: 30 real semester credits, Walden-only, handbook transfer ambiguity disclosed, subscription estimate`,()=>{
  const m=doc.models.find(x=>x.id===p.id);assert.ok(m);
  assert.equal(m.level,'master');assert.equal(m.creditSystem,'semester');assert.equal(m.totalCredits,30);
  assert.equal(m.requirements.length,10);assert.ok(m.requirements.every(r=>r.credits===3&&r.upper!==true));
  assert.equal(m.requirements.reduce((s,r)=>s+r.credits,0),30,'real semester units add up to the degree');
  assert.equal(m.externalMaxCredits,15);assert.equal(m.institutionMinCredits,15);
  assert.deepEqual(m.requirements.filter(r=>r.institutionalOnly).map(r=>r.id).sort(),p.walden);
  const outside=m.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.equal(outside.length,0,'no outside provider credit is proposed for a master’s program');
  assert.equal(m.paceModel,'competency-subscription');assert.equal(m.learningFormat,'Tempo Learning®');
  assert.equal(m.pricing.model,'subscription');assert.equal(m.pricing.amount,p.rate);assert.equal(m.pricing.period,'3 months');assert.equal(m.pricing.fees[0].amount,185);
  assert.ok(m.pricing.notes.some(n=>n.includes(p.later)&&/March 1, 2027/.test(n)&&n.includes('$190')),'the March 2027 increase is disclosed');
  assert.ok(m.pricing.notes.some(n=>/student’s own scenario/.test(n)),'the number of subscription periods is a scenario, not a predicted pace');
  const rules=m.rulesNotes.join(' ');
  assert.match(rules,/25 quarter credits/);assert.match(rules,/15 semester credits/);assert.match(rules,/confirm with Walden/,'the two handbook transfer rows are disclosed, not guessed');
  assert.ok(!/accepted/i.test(rules));
});

test('graduate Tempo plans publish estimates and appear in the plan library without any accepted course',async()=>{
  const plans=(await json('dist/data/plan-library-index.json')).plans;
  for(const p of GRAD){
    const plan=plans[p.route];assert.ok(plan,p.route);
    assert.equal(plan.tier,'confirmation');assert.equal(plan.published,false);assert.equal(plan.start.total,30);assert.equal(plan.start.outside,0);
    assert.equal(plan.fit.creditSystem,'semester');assert.equal(plan.fit.tuitionLabel,`$${p.rate.toLocaleString('en-US')} per 3 months`);
    assert.ok(plan.estimate.min>0&&plan.estimate.max>=plan.estimate.min);
    // The school’s own rows are quoted verbatim (“…is accepted for…”); outside the quotes nothing says a course is accepted.
    assert.ok(!/accept/i.test(plan.questions.map(q=>q.replace(/“[^”]*”/g,'')).join(' ')));
    assert.equal(plan.buildable,true,'the disclosed handbook conflict does not hold the plan back');
    assert.equal(plan.questions.length,3);
    assert.match(plan.questions[0],/Walden’s catalog doesn’t say which one applies to Tempo Learning students\. Confirm with Walden before counting any transfer credit; this estimate assumes no transfer\./);
    assert.match(plan.questions[1],/May 2024 or later \(25 quarter credits\): “Students beginning program in May 2024 or later\./);assert.match(plan.questions[1],/No transfer of credit is accepted for ?: (?:MBAX 4990|MSHR 6101)/);
    assert.match(plan.questions[2],/Before May 2024 \(15 semester credits\): “Students beginning program prior to May 2024/);assert.match(plan.questions[2],/(?:WMBA 6000|MHRM 6100)/);
  }
  const rates=(await json('content/estimates/plan-estimate-rates.json')).entries;
  for(const [id,rate] of [['walden-mba-tempo-2026',3100],['walden-mshrm-tempo-2026',4000]]){const e=rates.find(x=>x.id===id);assert.ok(e&&e.creditSystem==='semester'&&e.degreeUnits===30&&e.tuition.termRate===rate&&e.feesPerTerm===185);}
});
