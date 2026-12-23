import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import Planner from '../dist/planner.js';
import Guide from '../dist/guide-engine.js';
import {compileKit} from './pathway-factory/compile.mjs';
import {loadKit} from './pathway-factory/lib.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const json=file=>JSON.parse(read(file));
const {documents}=compileKit(await loadKit('content/pathway-kits/umgc'));
const review=json('content/research-batches/umgc-business-2026-12-13.json');
const baseline=json('dist/data/baseline-index.json').baselines;
const library=json('dist/data/plan-library-index.json').plans;
const publication=json('dist/data/publication-index.json').plans;
const credits=rows=>rows.reduce((sum,row)=>sum+row.credits,0);
const examples=[
  {name:'marketing',core:39,electives:25,study:61,sophia:21,upper:31,capstone:'MRKT 495'},
  {name:'human-resource-management',core:42,electives:22,study:64,sophia:18,upper:28,capstone:'HRMN 495'}
];
for(const expected of examples){
  const slug='bachelor-of-science-in-'+expected.name,route='umgc-'+slug,id='curriculum-'+route;
  const {doc}=documents.find(({doc})=>doc.models.some(m=>m.id===id));
  const model={...doc.models.find(m=>m.id===id),sources:doc.sources};
  const sources=new Map(model.sources.map(s=>[s.id,s]));
  const rows=model.requirements,byCode=code=>rows.find(r=>r.code===code);
  const propose=(providers,allowConditional=false)=>Planner.generate(model,{providers,allowConditional,priority:'transfer',completed:[]});
  test(expected.name+' has one 120-credit UMGC plan, with the 15 overlapping business credits counted once',()=>{
    const published=publication.filter(plan=>plan.modelId===id);
    assert.equal(published.length,1);
    assert.equal(published[0].publicationReady,true);
    const saved=baseline[[id,route,'online'].join('|')];
    assert.equal(saved.researchStatus,'research-ready');
    assert.deepEqual(library[route].start,{outside:79,university:41,total:120});
    assert(library[route].estimate.min>0);
    assert.equal(saved.rows.length,41);
    assert(saved.rows.every(r=>r.status==='planned'));
    assert.equal(credits(saved.rows.filter(r=>r.provider==='University')),41);
    assert.equal(credits(saved.rows.filter(r=>r.provider==='Study.com')),expected.study);
    assert.equal(credits(saved.rows.filter(r=>r.provider==='Sophia')),79-expected.study);
    assert.equal(new Set(rows.map(r=>r.code)).size,41);
    for(const [group,count] of Object.entries({major:27,capstone:3,core:expected.core,'general-education':26,elective:expected.electives})){
      assert.equal(credits(rows.filter(r=>r.category===group)),count);
    }
    for(const code of ['WRTG 112','STAT 200','ECON 201','ECON 203','CIFS 300'])assert.equal(byCode(code).category,'core');
    assert.equal(byCode('IFSM 300'),undefined);
    assert.equal(byCode('PACE 111B').institutionalOnly,true);
    assert.match(byCode('PACE 111B').prerequisiteNotes,/PACE 100/);
    if(expected.core===42)assert.match(byCode('HRMN 300').prerequisiteNotes,/SHRM-CP/);
    assert.equal(model.externalMaxCredits,90);
    assert.equal(model.majorResidencyBasisCredits,30);
  });
  test(expected.name+' uses exact awards with separate provider evidence and verified dates',()=>{
    const record=review.programs.find(p=>p.modelId===id);
    assert.equal(record.placements.length,27);
    const published=rows.flatMap(r=>r.options.filter(o=>o.provider!=='University'&&o.evidence==='published').map(o=>({r,o})));
    assert.equal(published.length,27);
    for(const {r,o} of published){
      const placement=o.degreePlacementEvidence;
      assert.equal(placement.modelId,id);
      assert.equal(placement.requirementId,r.id);
      assert.equal(o.mappingEvidence.modelId,id);
      assert.equal(o.mappingReviewId,record.reviewId);
      assert.equal(o.receivingCode,r.code);
      assert.equal(o.credits,r.credits);
      assert.equal(o.creditSystem,'semester');
      assert.equal(o.sourceCreditSystem,'semester');
      assert.equal(o.sourceCreditVerification.credits,o.sourceCredits);
      assert(o.recommendationStart<=review.reviewedOn&&o.recommendationEnd>=review.reviewedOn);
      const source=sources.get(o.receivingAwardQuote.sourceId);
      assert(o.identitySourceIds.every(key=>sources.has(key)&&key!==source.id));
      const capture=read(source.capture);
      assert.equal(createHash('sha256').update(capture).digest('hex'),source.sha256);
      assert(capture.replace(/\s+/g,' ').includes(o.receivingAwardQuote.text));
      assert(o.receivingAwardQuote.text.includes(r.code));
    }
    const marketing=byCode('MRKT 210').options.find(o=>o.code==='SOPH-0085');
    assert.equal(marketing.sourceUpper,true);
    assert.equal(marketing.upper,false);
    assert.equal(byCode('ACCT 220').id,slug+'-acct-301');
    assert.equal(byCode('FINC 330').id,slug+'-finc-331');
    for(const [newCode,previous] of [['ACCT 220','ACCT 301'],['FINC 330','FINC 331']]){
      const row=byCode(newCode);
      const prior=row.options.find(o=>o.id==='university-'+row.id);
      assert.equal(prior.code,previous,'Original UMGC selections cannot be reassigned to a different course');
    }
    const oldFinance=byCode('FINC 330').options.find(o=>o.code==='SOPH-0033');
    assert.equal(oldFinance.id,'sophia-soph-0033-'+slug+'-finc-331');
    assert.equal(oldFinance.receivingCode,'FINC 331');
    assert.equal(oldFinance.evidence,'conditional');
  });
  test(expected.name+' respects prerequisites and residency with one, both or neither provider',()=>{
    for(const [providers,outside] of [[model.defaultProviders,79],[['Study.com'],expected.study],[['Sophia'],expected.sophia],[[],0]]){
      const plan=propose(providers);
      assert.deepEqual(plan.validation.errors,[]);
      assert.equal(plan.totals.external,outside);
      assert.equal(plan.totals.institutional,120-outside);
      assert.equal(plan.totals.confirmed,0);
      assert.equal(plan.coverage.conditionalExternalCredits,0);
      assert(!plan.sequence.some(s=>s.executionBlocked));
      const home=plan.rows.filter(r=>r.option.provider==='University');
      assert(credits(home.filter(r=>r.upper))>=expected.upper);
      assert(credits(home.filter(r=>r.category==='major'))>=24);
      if(!providers.length){
        const courses=plan.sequence.map(s=>s.code);
        assert.equal(courses[0],'PACE 111B');
        assert.equal(courses.at(-1),expected.capstone);
        const before=(first,second)=>assert(courses.includes(first)&&courses.indexOf(first)<courses.indexOf(second),first+' before '+second);
        before('ACCT 220','ACCT 221');
        before('ACCT 221','FINC 330');
        before('STAT 200','FINC 330');
        before('WRTG 112','WRTG 393');
        if(expected.core===39)for(const num of [314,354,394,411,412,458])before('MRKT 311','MRKT '+num);
        else before('HRMN 300','HRMN 400');
      }
    }
    assert.equal(propose(model.defaultProviders,true).coverage.conditionalExternalCredits,0);
  });
  if(expected.core===42)test('prior evaluated HR electives stay in their original slots without turning into new automatic course matches',()=>{
    const prior=[['arts-and-humanities-two-3-credit-courses-1','SOPH-0027',3],['electives-remainder-of-remaining-general-education-and-elective-courses-1','SOPH-0008',3],['electives-remainder-of-remaining-general-education-and-elective-courses-8','SOPH-0021',1]];
    const learning=prior.map(([slot,code,credits])=>({id:code,provider:'Sophia',code,credits,creditSystem:'semester',status:'earned',evaluations:[{programId:id,requirementId:slug+'-'+slot,optionId:'sophia-'+code.toLowerCase()+'-'+slug+'-'+slot,status:'confirmed'}]}));
    const before=JSON.stringify(learning);
    const matches=Guide.matchInventory(model,learning).completed;
    assert.deepEqual(matches.map(r=>[r.requirementId,r.code,r.status]).sort(),prior.map(([slot,code])=>[slug+'-'+slot,code,'confirmed']).sort());
    assert(matches.every(row=>!row.optionId));
    assert.equal(JSON.stringify(learning),before);
    assert.equal(Guide.matchInventory(model,learning.map(item=>({...item,evaluations:[]}))).completed.length,0);
  });
}
