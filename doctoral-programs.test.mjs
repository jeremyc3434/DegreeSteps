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
  const top=doc.items.find(s=>s.rank===1);assert(top.doctoralPrograms.length>0,'the top doctorate school has a researched program');assert.deepEqual(doc.items.map(s=>s.name).filter(n=>/South College|Capella|American College of Education/.test(n)).sort(),['American College of Education','Capella University','South College']);
  const grad=engine.rank(rankings,{level:'graduate'});
  assert(grad.items.every(s=>s.levels.includes('graduate')));
  const southGrad=grad.items.find(s=>s.name==='South College');
  if(southGrad&&top.name==='South College')assert.notEqual(southGrad.rating.score,top.rating.score);
});

test('doctoral pages have one primary action, state chips, quotes and visible long-run risk',()=>{
  const g=gate.schools.find(s=>s.unitId===south.unitId);
  const html=renderDoctoralProgram(south,{sources:built.sources,accreditation:g});
  assert.equal((html.match(/class="site-button"/g)||[]).length,1);
  assert.match(html,/<div class="doctoral-actions"><a class="site-button" href="\/rankings\/\?level=doctorate">Compare doctorates<\/a><a class="doctoral-official"[^>]*target="_blank" rel="noopener">Official program page <span aria-hidden="true">↗<\/span>/);assert.doesNotMatch(html,/Open the official program page/);assert.match(html,/Regionally accredited by SACSCOC/);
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

test('Capella FlexPath models flat 12-week billing sessions at the catalog rate, with the school\'s own pace data and a conditional tuition cap',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const dba=by['capella-dba-general-management'],edd=by['capella-edd-educational-leadership'],dnp=by['capella-dnp-flexpath'];
  for(const p of [dba,edd,dnp]){assert.equal(p.facts.session.weeks,12);assert.equal(p.facts.maximumTime.months,84);assert.equal(p.facts.credits.unit,'quarter');assert.equal(p.facts.fees.items[0].amount,175);assert.equal(p.estimate.typicalRange.monthsLow,p.estimate.typicalRange.monthsHigh);}
  assert.deepEqual([dba.facts.tuition.amount,edd.facts.tuition.amount,dnp.facts.tuition.amount],[3625,3625,3705]);
  assert.deepEqual([dba.facts.credits.value,edd.facts.credits.value,dnp.facts.credits.value],[90,64,52]);
  assert.deepEqual(dba.estimate.scenarios.map(s=>[s.months,s.terms,s.total]),[[18,7,26600],[28,10,38000],[42,15,57000]]);
  assert.deepEqual(edd.estimate.scenarios.map(s=>[s.months,s.terms,s.total]),[[20,7,26600],[25,9,34200],[38,14,53200]]);
  assert.deepEqual(dnp.estimate.scenarios.map(s=>[s.months,s.terms,Math.round(s.total)]),[[13,5,19437],[18,7,27197],[25,9,34957]]);
  assert.equal(dba.estimate.scenarios[2].capped.total,47625);assert.equal(edd.estimate.scenarios[1].capped.total,33575);assert.equal(dnp.estimate.scenarios.some(s=>s.capped),false);
  assert.equal(dba.facts.tuition.cap,45000);assert.equal(edd.facts.tuition.cap,32000);assert.equal(dnp.facts.tuition.cap,undefined);
  assert.equal(dba.estimate.fastest.label,'Accelerated pace');assert.equal(dba.transferShare,26.7);
  assert.match(dba.facts.tuition.label,/program page still shows \$3,400/);
});

test('ACE per-credit programs match the school\'s own published totals and use the current catalog volume',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const edd=by['ace-edd-leadership'],dba=by['ace-dba'];
  assert.deepEqual([edd.estimate.typicalRange.totalLow,dba.estimate.typicalRange.totalLow],[24810,21525]);
  assert.deepEqual([edd.facts.maximumTime.months,dba.facts.maximumTime.months],[120,120]);
  assert.deepEqual(edd.estimate.scenarios.map(s=>s.months),[36,60]);assert.deepEqual(dba.estimate.scenarios.map(s=>s.months),[36,51]);
  assert.equal(new Set(edd.estimate.scenarios.map(s=>s.total)).size,1,'per-credit price does not change with pace');
  assert.equal(edd.facts.transfer.state,'not-found');assert.equal(dba.facts.transfer.state,'not-found');
  assert(built.sources.filter(s=>/^ace-cat-/.test(s.id)).every(s=>/Volume 72/.test(s.edition)&&/catoid=94/.test(s.url)));
});

test('Capella and ACE pages show single estimates, billing sessions, the conditional cap and the catalog-vs-page rate conflict',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const dba=by['capella-dba-general-management'],edd=by['ace-edd-leadership'];
  const html=renderDoctoralProgram(dba,{sources:built.sources,accreditation:gate.schools.find(s=>s.unitId===dba.unitId)});
  assert.match(html,/\$38,000<\/p><p class="doctoral-estimate-note">Estimated total at a realistic 28 month pace/);
  assert.match(html,/10 billing sessions/);assert.match(html,/Tuition cap, if you qualify/);assert.match(html,/\$47,625 with cap\*/);
  assert.match(html,/Each extra 12-week billing session: about \$3,800/);assert.match(html,/Regionally accredited by HLC/);assert.equal((html.match(/class="site-button"/g)||[]).length,1);
  const ace=renderDoctoralProgram(edd,{sources:built.sources,accreditation:gate.schools.find(s=>s.unitId===edd.unitId)});
  assert.match(ace,/\$24,810<\/p>/);assert.match(ace,/Regionally accredited by HLC/);assert.doesNotMatch(ace,/Accepted/);
});

test('a tuition cap needs quotes and a billing-session count must be whole',()=>{
  const bad=input();const p=bad.programs.find(x=>x.id==='capella-dba-general-management');delete p.facts.tuition.capEvidence;
  assert.throws(()=>buildDoctoralPrograms(bad),/tuition cap needs/);
  const frac=input();frac.programs.find(x=>x.id==='capella-dba-general-management').paceScenarios[0].sessions=6.5;
  assert.throws(()=>buildDoctoralPrograms(frac),/whole number/);
});

test('batch 2 (Walden, GCU, Purdue Global, Franklin) uses school-published graduate outcomes, per-term fees and no assumed transfer',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const w=by['walden-dba'],gdba=by['gcu-dba'],gedd=by['gcu-edd-organizational-leadership'],pg=by['purdue-global-dba'],fr=by['franklin-dba'];
  // Walden: modeled fastest total matches Walden's own published $54,530; graduate medians are school-reported totals.
  assert.deepEqual(w.estimate.scenarios.map(s=>[s.months,s.total]),[[27,54530],[54,72559],[58,79477]]);
  assert(w.estimate.scenarios.filter(s=>s.graduateReported).every(s=>s.tuition===null&&s.fees===null));
  assert.deepEqual([w.estimate.typicalRange.monthsLow,w.estimate.typicalRange.monthsHigh],[54,58]);
  assert.deepEqual([gdba.estimate.typicalRange.totalLow,gedd.estimate.typicalRange.totalLow],[53160,53796]);
  assert.deepEqual([gdba.estimate.typicalRange.monthsLow,gedd.estimate.typicalRange.monthsLow],[72,78]);
  assert.equal(gdba.estimate.fastest.months,39);assert.equal(gdba.estimate.fastest.total,48230);
  assert.deepEqual(pg.estimate.scenarios.map(s=>[s.months,s.terms,s.total]),[[39,13,48685],[42,14,48980]]);
  assert.deepEqual(fr.estimate.scenarios.map(s=>[s.months,s.terms,s.total]),[[36,9,50780]]);
  // A published "up to" transfer limit is never subtracted unless the data says to; Franklin's two limits stay a conflict.
  assert.equal(gdba.facts.transfer.value,9);assert.equal(gdba.estimate.fastest.tuition,45600);
  assert.equal(fr.facts.transfer.state,'conflict');assert(fr.facts.transfer.evidence.length>=3);
  assert.equal(fr.facts.maximumTime.state,'not-found');
  assert(built.sources.filter(s=>/^(walden|gcu|purdue-global|franklin)-/.test(s.id)).every(s=>/captured 2026-12-02|2026/.test(s.edition)));
  const html=renderDoctoralProgram(w,{sources:built.sources,accreditation:gate.schools.find(s=>s.unitId===w.unitId)});
  assert.match(html,/\$72,559–\$79,477/);assert.match(html,/Regionally accredited by HLC|Regionally accredited by/);
});

test('a graduate-reported scenario needs a published graduate outcome with that month count',()=>{
  const bad=input();bad.programs.find(x=>x.id==='gcu-dba').paceScenarios.find(s=>s.graduateTotal).months=70;
  assert.throws(()=>buildDoctoralPrograms(bad),/graduate-reported scenario/);
  const worse=input();worse.programs.find(x=>x.id==='gcu-dba').facts.graduateOutcome.items[0].evidence[0].quote='These program graduates paid an average of $1.';
  assert.throws(()=>buildDoctoralPrograms(worse),/quote not found/);
});

test('batch 3 shows no default pace when a school publishes none, and flags Purdue Global’s EdD tuition conflict',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  for(const id of ['walden-edd','liberty-dba','csp-edd']){
    const p=by[id];
    assert.equal(p.estimate.typicalRange,null,id+' must not invent a typical pace');assert.equal(p.facts.typicalTime.state,'not-found',id);assert(!p.realisticDefault,id);
    assert(p.estimate.fastest&&p.estimate.fastest.months>0,id+' keeps its documented fastest pace');
    const html=renderDoctoralProgram(p,{sources:built.sources,accreditation:gate.schools.find(s=>s.unitId===p.unitId)});
    assert.match(html,/No default pace/);assert.match(html,/we do not guess one/);assert.doesNotMatch(html,/Estimated total at a realistic/);
  }
  assert.deepEqual([by['walden-edd'].estimate.fastest.months,by['walden-edd'].estimate.fastest.total],[24,44420],'matches Walden’s published total');
  assert.deepEqual([by['liberty-dba'].estimate.fastest.months,by['liberty-dba'].estimate.fastest.total],[32,40592]);
  const pg=by['purdue-global-edd'];
  assert.equal(pg.facts.transfer.state,'conflict');assert(pg.facts.transfer.evidence.length>=3);assert.equal(pg.facts.continuationFees.state,'conflict');
  assert.deepEqual([pg.estimate.typicalRange.monthsLow,pg.estimate.typicalRange.totalLow],[30,41950]);
  assert.deepEqual([by['trevecca-edd'].estimate.typicalRange.monthsLow,by['trevecca-edd'].estimate.typicalRange.totalLow],[27,46050]);
  const hub=renderDoctoralHub(built);assert.match(hub,/No default pace\. Fastest documented: about \$44,420/);
  // ranking never uses a fastest-case cost as a typical cost
  const school=rankings.schools.find(s=>String(s.unitid)==='232557');
  assert(!school.facts.some(f=>(rankings.factDefinitions[f.definitionId]||f).id?.startsWith?.('doctoral-cost-liberty-dba')),'no doctoral cost fact without a default pace');
});

test('batch 4 keeps UMass Global and Baker as school-designed paces, and tuition-only totals show fees as unknown, never $0',()=>{
  const by=Object.fromEntries(built.programs.map(p=>[p.id,p]));
  const um=by['umass-global-edd-organizational-leadership'],bk=by['baker-dba'];
  assert.deepEqual([um.estimate.typicalRange.monthsLow,um.estimate.typicalRange.totalLow],[24,64980]);
  assert.deepEqual([bk.estimate.typicalRange.monthsLow,bk.estimate.typicalRange.totalLow],[36,39000]);
  for(const id of ['umass-global-edd-organizational-leadership','baker-dba','csp-edd']){
    const p=by[id],sc=p.estimate.scenarios[0];
    assert.equal(sc.fees,null,id);assert.equal(sc.tuitionOnly,true,id);assert.equal(sc.total,sc.tuition,id);
    const html=renderDoctoralProgram(p,{sources:built.sources,accreditation:gate.schools.find(s=>s.unitId===p.unitId)});
    assert.match(html,/Tuition only/);assert.doesNotMatch(html,/<td[^>]*>\$0<\/td>/);
  }
  assert.match(bk.estimate.typicalRange.note,/technology fee/);
});
