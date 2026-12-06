import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadOutlineStarters} from './scripts/pathway-factory/outline-starters.mjs';
import Starter from './dist/plan-starter.js';
import Workspace from './dist/plan-starter-workspace.js';
import Sheet from './dist/sheet-state.js';

const outlines=await loadOutlineStarters(),bySchool=new Map(outlines.map(item=>[item.snapshot.schoolId,item.snapshot]));
const expected=new Map([['azusa-pacific',120],['california-baptist',124],['tiffin',120],['waldorf',124]]);
const rows=snapshot=>snapshot.requirements;
const creditTotal=items=>items.reduce((sum,row)=>sum+row.credits,0);

test('the campus cohort adds complete editable requirement outlines without duplicating an already usable degree',async()=>{
 const publication=JSON.parse(await readFile(new URL('./dist/data/publication-index.json',import.meta.url),'utf8'));
 const usable=new Set([...publication.plans,...publication.confirmationPlans.filter(plan=>plan.buildable===true)].map(plan=>plan.modelId));
 for(const[school,total]of expected){
  const snapshot=bySchool.get(school);assert(snapshot,school+' campus outline');assert.equal(snapshot.totalCredits,total);assert.equal(creditTotal(rows(snapshot)),total);
  assert.equal(snapshot.creditSystem,'semester');assert.equal(snapshot.modality,'campus');assert(!usable.has(snapshot.programId),'Do not create a weaker duplicate of a usable plan');assert.deepEqual(snapshot.choices,[]);
  const entry=Starter.createEntry(snapshot);assert.equal(entry.model.completeExecutablePathway,false);assert.equal(entry.model.auditProvenance.independentlyVerified,false);
  const state=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),{id:outlines.find(item=>item.snapshot===snapshot).id,revision:1,snapshot},{seed:true,catalog:{pathways:[]}}).state;
  assert.equal(creditTotal(Workspace.rowsFor(state,Workspace.entryFor(state))),total);
 }
});

test('APU separates upper-division Bible from mixed-level business electives and retains entry-dependent Core rules',()=>{
 const s=bySchool.get('azusa-pacific');
 assert.equal(rows(s).find(row=>row.title.startsWith('Business management electives')).credits,15);
 assert.equal(rows(s).find(row=>row.title.startsWith('Business management electives')).upperLevel,false);
 assert.equal(rows(s).find(row=>row.title==='Upper-division Bible').upperLevel,true);
 assert.match(s.details,/Visions of the Good Life/);assert.match(s.details,/30/);
 assert(!rows(s).some(row=>['ART 151','HIST 151','SPAN 102','SPAN 101'].includes(row.code)));
 assert.equal(s.policies.externalMaxCredits.value,90);assert.equal(s.policies.institutionMinCredits.value,30);assert.equal(s.policies.majorMinInstitutionCredits.value,15);
});

test('CBU keeps course alternatives, mixed elective levels and the independent residence minimum',()=>{
 const s=bySchool.get('california-baptist'),international=rows(s).find(row=>row.id==='busa3340');assert(international);
 assert.equal(international.code,undefined);assert.equal(international.upperLevel,true);assert.match(international.details,/3340G/);
 const electives=rows(s).find(row=>row.title==='Electives');assert.equal(electives.credits,27);assert.equal(electives.upperLevel,false);
 assert.equal(s.policies.alternativeMaxCredits,undefined);assert.equal(s.policies.externalMaxCredits.value,100);assert.equal(s.policies.institutionMinCredits.value,36);
 const state=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),{id:'seed-cbu-capacity-test',revision:1,snapshot:s},{seed:true,catalog:{pathways:[]}}).state;
 assert.equal(Workspace.capacityFor(state,Workspace.entryFor(state)).remainingCapacity,88,'100 accepted credits cannot override 36 of 124 required at CBU');
});

test('Tiffin and Waldorf retain requirements that prevent a blanket one-year or 90-credit promise',()=>{
 const t=bySchool.get('tiffin'),w=bySchool.get('waldorf');assert.match(t.details,/48.*four-year/);assert.match(t.details,/30 credits/);assert.match(t.details,/15 elective credits/);
 assert.equal(t.policies.fourYearInstitutionMinCredits.value,48);assert.equal(t.policies.fourYearInstitutionMinimumIncludesReceivingInstitution.value,true);
 const state=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),{id:'seed-tiffin-rule-test',revision:1,snapshot:t},{seed:true,catalog:{pathways:[]}}).state;
 const fourYear=Workspace.capacityFor(state,Workspace.entryFor(state)).constraints.fourYear;
 assert.equal(fourYear.minimum,48);assert.equal(fourYear.includesReceiving,true);assert.equal(fourYear.status,'known');assert.equal(fourYear.remainingMinimum,48);
 assert(!rows(t).find(row=>row.id==='mgt470').code);assert.match(rows(t).find(row=>row.id==='mgt470').details,/ACC 470/);
 assert.match(w.details,/55.*54/);assert.match(w.details,/eight-credit internship/);
 const internship=rows(w).find(row=>/internship/i.test(row.title));assert(internship);assert.equal(internship.credits,8);assert.equal(internship.requiredAtUniversity,true);
 assert.equal(w.policies.externalMaxCredits.value,93);assert.equal(w.policies.institutionMinCredits.value,31);
});
