import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {buildAccreditationGate,regionalAccreditors,shownSchools,REGIONAL,OUTPUT} from './scripts/build-accreditation-gate.mjs';
const require=createRequire(import.meta.url),Engine=require('./dist/rankings-engine.js');
const read=async file=>JSON.parse(await readFile(file,'utf8'));

test('every school shown anywhere on DegreeSteps has an active regional institutional accreditor with its source and check date',async()=>{
  const gate=buildAccreditationGate();
  assert.deepEqual(gate.failing,[],JSON.stringify(gate.failing,null,1));
  assert.deepEqual(REGIONAL,['ACCJC','HLC','MSCHE','NECHE','NWCCU','SACSCOC','WSCUC']);
  assert.equal(gate.schools.length,shownSchools().length);
  for(const school of gate.schools){
    assert(Number.isInteger(school.unitId)&&school.unitId>0,school.name);
    assert(school.accreditors.length&&school.accreditors.every(a=>REGIONAL.includes(a.code)&&a.status==='reported-active'&&/^https:\/\/ope\.ed\.gov\/dapip\//.test(a.sourceUrl)),school.name);
    assert.match(school.checkedOn,/^\d{4}-\d{2}-\d{2}$/);assert(['usdoe-dapip-2026-11-30','usdoe-dapip-2026-12-02'].includes(school.sourceId),school.name);
  }
  assert.equal(await readFile(OUTPUT,'utf8'),JSON.stringify(gate,null,1)+'\n','Run node scripts/build-accreditation-gate.mjs');
});

test('national-only, ended, pre-accredited and missing records never pass',()=>{
  const agency=(code,status)=>({code,status,url:'https://ope.ed.gov/dapip/#/institution-profile/1'});
  assert.deepEqual(regionalAccreditors(null),[]);
  assert.deepEqual(regionalAccreditors({regionalInstitutionalAccreditation:{status:'reported-active',agencies:[agency('DEAC','reported-active')]}}),[]);
  assert.deepEqual(regionalAccreditors({regionalInstitutionalAccreditation:{status:'reported-no-active-regional-record',agencies:[agency('HLC','reported-ended')]}}),[]);
  assert.deepEqual(regionalAccreditors({regionalInstitutionalAccreditation:{status:'reported-active',agencies:[agency('WSCUC','reported-not-accredited')]}}),[]);
  assert.deepEqual(regionalAccreditors({regionalInstitutionalAccreditation:{status:'reported-active',agencies:[agency('SACSCOC','reported-active'),agency('SACSCOC','reported-active')]}}).map(a=>a.code),['SACSCOC']);
});

test('Rankings lists only regionally accredited colleges and keeps the hidden ones visible to the owner, not silently dropped',async()=>{
  const data=await read('dist/data/college-rankings.json');
  assert(Engine.validate(data));
  for(const school of data.schools)assert(school.accreditation.agencies.some(a=>REGIONAL.includes(a.code)&&a.status==='reported-active'),school.name);
  const hidden=data.accreditationGate.hidden;assert(Array.isArray(hidden));
  for(const school of hidden){assert(!data.schools.some(s=>s.id===school.id),school.name);assert(school.reason);}
  const broken=structuredClone(data);broken.schools[0].accreditation.agencies=[{code:'DEAC',status:'reported-active'}];
  assert.throws(()=>Engine.validate(broken),/regional institutional accreditor/);
});
