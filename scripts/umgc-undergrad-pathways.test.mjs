import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import Planner from '../dist/planner.js';
import {compileKit} from './pathway-factory/compile.mjs';
import {loadKit} from './pathway-factory/lib.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const json=file=>JSON.parse(read(file));
const {documents}=compileKit(await loadKit('content/pathway-kits/umgc'));
const review=json('content/research-batches/umgc-undergrad-2026-12-17.json');
const baseline=json('dist/data/baseline-index.json').baselines;
const library=json('dist/data/plan-library-index.json').plans;
const publication=json('dist/data/publication-index.json').plans;
const credits=rows=>rows.reduce((sum,row)=>sum+row.credits,0);

const examples=[
  {
    name:'accounting',
    pace:'PACE 111B',
    capstone:'ACCT 496',
    outside:79,
    study:64,
    sophia:18,
    majorBasis:36,
    umgcMajorMin:27,
    umgcUpperMin:31,
    categories:{major:33,capstone:3,core:36,'general-education':26,elective:22},
    placements:27,
    prereqPairs:[['ACCT 220','ACCT 221'],['ACCT 221','ACCT 310'],['ACCT 310','ACCT 311'],['ACCT 311','ACCT 496'],['WRTG 112','WRTG 393']],
  },
  {
    name:'psychology',
    pace:'PACE 111S',
    capstone:'PSYC 495',
    outside:88,
    study:70,
    sophia:21,
    majorBasis:33,
    umgcMajorMin:27,
    umgcUpperMin:25,
    categories:{major:30,capstone:3,core:3,'general-education':38,elective:46},
    placements:30,
    prereqPairs:[['PSYC 100','PSYC 300'],['STAT 200','PSYC 300'],['PSYC 300','PSYC 495'],['WRTG 112','WRTG 393']],
  },
  {
    name:'criminal-justice',
    pace:'PACE 111P',
    capstone:'CCJS 495',
    outside:85,
    study:70,
    sophia:18,
    majorBasis:33,
    umgcMajorMin:30,
    umgcUpperMin:28,
    categories:{major:30,capstone:3,'general-education':41,elective:46},
    placements:29,
    prereqPairs:[['CCJS 100','CCJS 230'],['CCJS 230','CCJS 495'],['CCJS 340','CCJS 495'],['WRTG 112','WRTG 393']],
  },
  {
    name:'health-services-management',
    pace:'PACE 111S',
    capstone:'HMGT 495',
    outside:73,
    study:55,
    sophia:21,
    majorBasis:33,
    umgcMajorMin:33,
    umgcUpperMin:37,
    categories:{major:30,capstone:3,core:42,'general-education':26,elective:19},
    placements:25,
    prereqPairs:[['HMGT 300','HMGT 307'],['STAT 200','HMGT 307'],['HMGT 307','HMGT 320'],['HMGT 320','HMGT 495'],['WRTG 112','WRTG 393']],
  },
];

for(const expected of examples){
  const slug='bachelor-of-science-in-'+expected.name,route='umgc-'+slug,id='curriculum-'+route;
  const {doc}=documents.find(({doc})=>doc.models.some(m=>m.id===id));
  const model={...doc.models.find(m=>m.id===id),sources:doc.sources};
  const sources=new Map(model.sources.map(s=>[s.id,s]));
  const rows=model.requirements,byCode=code=>rows.find(r=>r.code===code);
  const propose=(providers,allowConditional=false)=>Planner.generate(model,{providers,allowConditional,priority:'transfer',completed:[]});

  test(expected.name+' publishes one 120-credit UMGC plan with exact credit splits and categories',()=>{
    const published=publication.filter(plan=>plan.modelId===id);
    assert.equal(published.length,1);
    assert.equal(published[0].publicationReady,true);
    const saved=baseline[[id,route,'online'].join('|')];
    assert.equal(saved.researchStatus,'research-ready');
    assert.deepEqual(library[route].start,{outside:expected.outside,university:120-expected.outside,total:120});
    assert(library[route].estimate.min>0);
    assert.equal(saved.rows.length,41);
    assert(saved.rows.every(r=>r.status==='planned'));
    assert.equal(credits(saved.rows.filter(r=>r.provider==='University')),120-expected.outside);
    assert.equal(credits(saved.rows.filter(r=>r.provider==='Study.com')),expected.study);
    assert.equal(credits(saved.rows.filter(r=>r.provider==='Sophia')),expected.outside-expected.study);
    assert.equal(new Set(rows.map(r=>r.code)).size,41);
    for(const [group,count] of Object.entries(expected.categories)){
      assert.equal(credits(rows.filter(r=>r.category===group)),count,expected.name+' '+group);
    }
    assert.equal(byCode(expected.pace).institutionalOnly,true);
    assert.match(byCode(expected.pace).prerequisiteNotes,/PACE 100/);
    assert.equal(model.externalMaxCredits,90);
    assert.equal(model.majorResidencyBasisCredits,expected.majorBasis);
  });

  test(expected.name+' uses exact awards with verified captures, separate provider evidence and active dates',()=>{
    const record=review.programs.find(p=>p.modelId===id);
    assert.equal(record.placements.length,expected.placements);
    const published=rows.flatMap(r=>r.options.filter(o=>o.provider!=='University'&&o.evidence==='published').map(o=>({r,o})));
    assert.equal(published.length,expected.placements);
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
    if(expected.name==='health-services-management'){
      assert.equal(byCode('ACCT 220').id,slug+'-acct-301');
      assert.equal(byCode('FINC 330').id,slug+'-finc-331');
      for(const [newCode,previous] of [['ACCT 220','ACCT 301'],['FINC 330','FINC 331']]){
        const row=byCode(newCode);
        const prior=row.options.find(o=>o.id==='university-'+row.id);
        assert.equal(prior.code,previous,'Original UMGC selections stay intact');
      }
    }
  });

  test(expected.name+' respects prerequisites and residency with one, both or neither provider',()=>{
    for(const [providers,outside] of [[model.defaultProviders,expected.outside],[['Study.com'],expected.study],[['Sophia'],expected.sophia],[[],0]]){
      const plan=propose(providers);
      assert.deepEqual(plan.validation.errors,[]);
      assert.equal(plan.totals.external,outside);
      assert.equal(plan.totals.institutional,120-outside);
      assert.equal(plan.totals.confirmed,0);
      assert.equal(plan.coverage.conditionalExternalCredits,0);
      assert(!plan.sequence.some(s=>s.executionBlocked));
      const home=plan.rows.filter(r=>r.option.provider==='University');
      assert(credits(home.filter(r=>r.upper))>=expected.umgcUpperMin);
      assert(credits(home.filter(r=>r.category==='major'||r.category==='capstone'))>=expected.umgcMajorMin);
      if(!providers.length){
        const courses=plan.sequence.map(s=>s.code);
        assert.equal(courses[0],expected.pace);
        assert.equal(courses.at(-1),expected.capstone);
        for(const [first,second] of expected.prereqPairs){
          assert(courses.includes(first)&&courses.indexOf(first)<courses.indexOf(second),expected.name+': '+first+' before '+second);
        }
      }
    }
    assert.equal(propose(model.defaultProviders,true).coverage.conditionalExternalCredits,0);
  });
}
