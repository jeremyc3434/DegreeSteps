import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {buildDoctoralPrograms,INPUT,OUTPUT} from './scripts/build-doctoral-programs.mjs';
import {renderDoctoralProgram,renderDoctoralHub} from './scripts/doctoral-pages.mjs';
const require=createRequire(import.meta.url),engine=require('./dist/rankings-engine.js');
const input=()=>JSON.parse(fs.readFileSync(new URL('./'+INPUT,import.meta.url)));
const built=buildDoctoralPrograms(),south=built.programs.find(p=>p.id==='south-college-dba');
const rankings=JSON.parse(fs.readFileSync(new URL('./dist/data/college-rankings.json',import.meta.url)));
const gate=JSON.parse(fs.readFileSync(new URL('./dist/data/accreditation-gate.json',import.meta.url)));

test('committed doctoral output matches the evidence file',()=>{assert.equal(fs.readFileSync(new URL('./'+OUTPUT,import.meta.url),'utf8'),JSON.stringify(built,null,1)+'\n');});

test('South College DBA facts come from the 2026-2028 catalog with real units and hashed captures',()=>{
  const f=south.facts;
  assert.deepEqual([f.credits.state,f.credits.value,f.credits.unit],['published',90,'quarter']);
  assert.equal(f.transfer.value,0);assert.equal(f.session.months,6);assert.equal(f.maximumTime.months,54);
  assert.equal(f.tuition.model,'flat-term');assert.equal(f.tuition.amount,7000);assert.equal(f.courses.state,'conflict');
  for(const s of built.sources){assert(s.sha256&&s.accessedOn&&s.recheckBy&&s.edition&&s.url,s.id);assert(fs.existsSync(new URL('./'+s.capture,import.meta.url)),s.capture);}
});

test('South estimates default to a realistic 18-24 months, keep 12 months as fastest and show the continuation risk',()=>{
  const by=Object.fromEntries(south.estimate.scenarios.map(s=>[s.months,s.total]));
  assert.deepEqual(by,{12:15740,18:23435,24:31130,30:38825,54:69605});
  assert.deepEqual(south.estimate.typicalRange,{monthsLow:18,monthsHigh:24,totalLow:23435,totalHigh:31130,basis:'graduate-report',note:south.realisticDefault.note});
  assert.equal(south.estimate.fastest.months,12);assert.equal(south.estimate.extraTerm.cost,7695);assert.equal(south.estimate.longest.total,69605);
});

test('evidence checks reject unquoted facts and realistic ranges outside the published typical time',()=>{
  const bad=input();bad.programs[0].facts.credits.evidence[0].quote='This sentence is not in the catalog.';
  assert.throws(()=>buildDoctoralPrograms(bad),/quote not found/);
  const wide=input();wide.programs[0].realisticDefault.monthsHigh=36;
  assert.throws(()=>buildDoctoralPrograms(wide),/inside the published typical range/);
  const badState=input();badState.programs[0].facts.residency.state='accepted';
  assert.throws(()=>buildDoctoralPrograms(badState));
});

test('every doctoral program is regionally accredited in the gate',()=>{
  const regional=new Set(gate.regionalAccreditors.map(a=>a.code||a));
  for(const p of built.programs){const g=gate.schools.find(s=>s.unitId===p.unitId);assert(g,p.id);assert(g.accreditors.some(a=>regional.has(a.code)),p.id);}
});

test('the doctorate tab is strict and leaves other levels to their own cohorts',()=>{
  const doc=engine.rank(rankings,{level:'doctorate'});
  assert(doc.items.length>0);assert(doc.items.every(s=>s.levels.includes('doctorate')));
  const top=doc.items.find(s=>s.rank===1);assert.equal(top.name,'South College');
  const grad=engine.rank(rankings,{level:'graduate'});
  assert(grad.items.every(s=>s.levels.includes('graduate')));
  const southGrad=grad.items.find(s=>s.name==='South College');
  if(southGrad)assert.notEqual(southGrad.rating.score,top.rating.score);
});

test('doctoral pages have one primary action, state chips, quotes and visible long-run risk',()=>{
  const g=gate.schools.find(s=>s.unitId===south.unitId);
  const html=renderDoctoralProgram(south,{sources:built.sources,accreditation:g});
  assert.equal((html.match(/class="site-button"/g)||[]).length,1);
  assert.match(html,/Open the official program page/);assert.match(html,/Regionally accredited by SACSCOC/);
  assert.match(html,/\$23,435–\$31,130/);assert.match(html,/Fastest documented: 1 year, about \$15,740/);
  assert.match(html,/Each extra 6-month term: about \$7,695/);assert.match(html,/Sources disagree/);assert.match(html,/Recheck by/);
  assert.doesNotMatch(html,/Accepted/);
  const hub=renderDoctoralHub(built);assert.equal((hub.match(/class="site-button"/g)||[]).length,1);assert.match(hub,/\/doctorates\/south-college-dba\//);
});

test('South EdD, DMin, DMSc and Post-Master\'s DNP use catalog-sourced credits, the CBE term rate and the school\'s own typical range',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const edd=by['south-college-edd'],dmin=by['south-college-dmin'],dmsc=by['south-college-dmsc'],dnp=by['south-college-dnp-post-masters'];
  assert.deepEqual([edd.facts.credits.value,edd.facts.credits.unit,edd.facts.maximumTime.months], [90,'quarter',54]);
  assert.equal(edd.facts.courses.state,'conflict');
  assert.deepEqual(edd.estimate.typicalRange.monthsLow,18);assert.equal(edd.estimate.typicalRange.monthsHigh,30);
  assert.equal(edd.estimate.typicalRange.totalLow,23435);assert.equal(edd.estimate.typicalRange.totalHigh,38825);
  assert.equal(edd.estimate.longest.total,69605);
  assert.deepEqual([dmin.facts.credits.value,dmin.facts.credits.unit],[45,'quarter']);
  assert.equal(dmin.facts.maximumTime.state,'not-found');
  assert.equal(dmin.estimate.typicalRange.totalLow,23435);
  assert.deepEqual([dmsc.facts.credits.value,dmsc.facts.courses.value],[50,10]);
  assert.deepEqual([dmsc.estimate.typicalRange.monthsLow,dmsc.estimate.typicalRange.monthsHigh],[18,24]);
  assert.equal(dmsc.estimate.typicalRange.totalHigh,31130);
  assert.equal(dnp.facts.credits.value,60);assert.equal(dnp.facts.typicalTime.state,'conflict');
  assert.equal(dnp.estimate.typicalRange.monthsLow,18);assert.equal(dnp.estimate.typicalRange.monthsHigh,30);
  assert(!dnp.estimate.typicalRange.totalLow.toString().includes('245'),'the $245 nursing fee is not silently added');
  for(const p of [edd,dmin,dmsc,dnp]){assert.equal(p.facts.tuition.amount,7000);assert.equal(p.facts.transfer.value,0);assert.equal(p.facts.session.months,6);}
});
