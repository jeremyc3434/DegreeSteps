import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {planPaceError} from './portal-postgres.mjs';
const Pace=createRequire(import.meta.url)('../dist/pace-engine.js');

const cases=[undefined,{hoursPerWeek:10},{hoursPerWeek:80,termStart:'2027-01-04',termWeeks:8,goalDate:'2028-05-01',format:'self-paced',updatedAt:1764633600000},
 null,[],{hoursPerWeek:0},{hoursPerWeek:10.5},{hoursPerWeek:10,termStart:'2027-02-29',termWeeks:8},{hoursPerWeek:10,termWeeks:8},{hoursPerWeek:10,termStart:'2027-01-04',termWeeks:53},
 {hoursPerWeek:10,goalDate:'May'},{hoursPerWeek:10,format:'cbe'},{hoursPerWeek:10,updatedAt:-1},{hoursPerWeek:10,note:'x'}];

test('server pace validation agrees with the browser engine',()=>{
 for(const pace of cases){
  let engineError=null;try{Pace.validatePace(pace);}catch(error){engineError=error.message;}
  // validatePace treats null as "no settings"; saved state must omit the key instead.
  if(pace===null){assert.ok(planPaceError(pace));continue;}
  assert.equal(planPaceError(pace),engineError,JSON.stringify(pace));
 }
});
