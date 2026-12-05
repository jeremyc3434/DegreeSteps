/** Closed admissions must not become a current acceleration opportunity. Offline, retained official evidence only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {isCurrentRankingProgram,rankingProgramAvailabilityNotice} from './scripts/build-college-rankings.mjs';
import {validateConnectedWebCapture} from './scripts/pathway-factory/connected-web.mjs';
const require=createRequire(import.meta.url),engine=require('./dist/rankings-engine.js'),UI=require('./dist/rankings.js');
const json=file=>JSON.parse(fs.readFileSync(new URL(file,import.meta.url),'utf8'));
const data=json('./dist/data/college-rankings.json');
const school=data.schools.find(s=>s.id==='ipeds-105330');
const research=json('./content/research/coverage-gap-new-cbe-schools-2026-12-01.json').schools.find(s=>s.id===school.id);
const facts=school.facts.map(f=>({...data.factDefinitions[f.definitionId],value:f.value}));

test('explicit inactive admissions states cannot generate current opportunities; academic review states stay separate',()=>{
  for(const status of ['upcoming','approval-pending','planned','pending-approval','not-yet-available','inactive','closed','discontinued','archived','historical','suspended','teach-out','teachout','closed-to-new-students','closed-to-new-applicants','not-accepting-applications','stale-not-in-current-catalog',' TEACH_OUT ']){
    assert.equal(isCurrentRankingProgram({status}),false,status);
    assert.equal(isCurrentRankingProgram({status:'available',availability:{status}}),false,'availability: '+status);
  }
  for(const status of [undefined,'available','active','held','review-needed'])assert.equal(isCurrentRankingProgram({status}),true,'Do not confuse admissions availability with transfer-map review: '+status);
});

test('the builder exports the inactive state that actually excluded a program, with its official source',()=>{
  const program={id:'closed-example',title:'Historical program',level:'master',modalities:['online'],status:'available',availability:{status:'closed',note:'Closed to new applicants.',checkedOn:'2026-12-05',sourceIds:['catalog']}};
  const sources=[{id:'catalog',kind:'official'}];
  const notice=rankingProgramAvailabilityNotice(program,sources);
  assert.equal(notice.status,'closed');
  assert.deepEqual(notice.levels,['graduate']);
  assert.deepEqual(rankingProgramAvailabilityNotice({...program,level:'doctorate'},sources).levels,['doctorate'],'A closed doctorate must not appear in the master’s cohort');
  assert.deepEqual(notice.sourceIds,['catalog']);
  assert.throws(()=>rankingProgramAvailabilityNotice(program,[]),/official source-bound/);
  assert.throws(()=>rankingProgramAvailabilityNotice(program,[{id:'catalog',kind:'provider'}]),/official source-bound/);
  assert.equal(rankingProgramAvailabilityNotice({...program,status:'available',availability:{...program.availability,status:'available'}},sources),null);
});

test('NAU stays listed with its independent evidence while closed PL formats and derivative scope are removed',()=>{
  assert.ok(school);
  assert.equal(school.relevance.providerLeadOnly,false);
  const ids=new Set(facts.map(f=>f.id));
  for(const id of ['format-nau-personalized-learning-undergraduate','format-nau-personalized-learning-graduate','flex-bachelor-online'])assert.ok(!ids.has(id),id);
  assert.ok(ids.has('published-annual-tuition'));
  assert.ok(ids.has('flex-graduate-online'),'Independent historical NCES graduate-online reporting remains');
  const plSources=new Set(research.sources.map(s=>s.id));
  for(const scope of school.programScopes)assert.ok(!scope.sourceIds.some(id=>plSources.has(id)),'No PL-only program scope');
  for(const reason of school.relevance.reasons)assert.ok(reason.kind!=='accelerated-format'||!reason.sourceIds.some(id=>plSources.has(id)),'Closed PL does not establish format relevance');
  assert.ok(school.relevance.reasons.some(r=>r.kind==='institutional-policy'));
  assert.equal(school.transferEvidence.state,'partial');
  assert.ok(school.transferEvidence.limits.every(l=>l.state==='no-separate-limit-published'&&!l.scored),'Residency stays a residency rule, not an invented transfer cap');
  for(const level of ['bachelor','graduate']){
    const profile=engine.profile(data,school.id,{level,modality:'online'});
    assert.equal(profile.rating.components.find(c=>c.id==='acceleration').score,null);
    if(level==='bachelor')assert.equal(profile.selectedFormatStatus,'institution-wide-options');
  }
});

test('availability notices use independently retained catalog quotes and hashes, not an operational tuition page',async()=>{
  assert.equal(school.programAvailabilityNotices.length,2);
  const normalize=s=>s.normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
  for(const program of research.programs){
    assert.equal(isCurrentRankingProgram(program),false);
    assert.equal(program.availability.checkedOn,'2026-12-05');
    assert.ok(program.historicalEvidence.length,'Original price evidence remains historical');
    for(const id of program.availability.sourceIds){
      const src=research.sources.find(s=>s.id===id);
      assert.ok(src&&new URL(src.url).hostname==='catalog.nau.edu',id);
      const text=fs.readFileSync(new URL(src.capturePath,import.meta.url),'utf8');
      assert.equal(crypto.createHash('sha256').update(text).digest('hex'),src.sha256);
      const sidecar=json('./'+src.capturePath.replace(/\.txt$/,'.json'));
      assert.equal(sidecar.sha256,src.sha256);
      assert.deepEqual(sidecar.toolResponseReceipt,src.toolResponseReceipt,'The source review pins the actual native receipt independently of its sidecar');
      await validateConnectedWebCapture({...sidecar,text},{base:import.meta.dirname});
      for(const quote of src.quotes)assert.ok(normalize(text).includes(normalize(quote)),quote);
    }
  }
  const historical=research.sources.find(s=>s.id==='nau-personalized-learning-processes-2026-12');
  assert.equal(historical.checkedOn,'2026-12-01');
  assert.equal(historical.sha256,'911091eb7e2b685beb0bb8d8e52eac2cbac0a54c9602d015daca1bfb60779bc4');
  assert.equal(research.programs.find(p=>p.level==='master').availability.teachOutEndsOn,'2027-05-31');
});

test('rating disclosures explain the closed programs only in their matching cohort and link the exact catalogs',()=>{
  for(const level of ['bachelor','graduate']){
    const profile=engine.profile(data,school.id,{level,modality:'online'});
    const html=UI.renderEvidence(profile,data,'general');
    assert.match(html,/Program availability/);
    assert.match(html,/Excluded from current format ratings/);
    assert.match(html,/catalog\.nau\.edu/);
    assert.match(html,/Checked 2026-12-05/);
    assert.doesNotMatch(html,/A documented self-paced or competency format is available in this cohort/);
    assert.match(html,level==='bachelor'?/after summer 2024/i:/May 31, 2027/);
    assert.doesNotMatch(UI.renderProgramAvailability({...profile,rating:{scope:{level,modality:'campus'}}}),/Program availability/,'An online closure must not imply campus closure');
  }
  const profile=engine.profile(data,school.id,{level:'bachelor',modality:'online'});
  const changed=structuredClone(profile);changed.programAvailabilityNotices[0].note='<script>bad()</script>';
  assert.doesNotMatch(UI.renderProgramAvailability(changed),/<script>/);
  const broken=structuredClone(data);broken.schools.find(s=>s.id===school.id).programAvailabilityNotices[0].sourceIds=['nonexistent'];
  assert.throws(()=>engine.validate(broken),/availability notices/);
});
