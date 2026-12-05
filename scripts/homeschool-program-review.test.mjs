import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadHomeschoolStateOptions,renderHomeschoolStateDirectory,renderHomeschoolStateTemplates} from './homeschool-state-options.mjs';
import {buildAccreditationGate,regionalAccreditors,shownSchools} from './build-accreditation-gate.mjs';

const states=await loadHomeschoolStateOptions();
const program=(state,name)=>states.find(row=>row.state===state).programs.find(row=>row.heading.includes(name));

test('the researched replacement retains all 50 states and 101 usable directory choices',()=>{
  assert.equal(states.length,50);
  assert.equal(states.reduce((sum,state)=>sum+state.programs.length,0),101);
  for(const state of states)assert.equal(state.programs.length,state.state==='MI'?3:2,state.state);
  const directory=renderHomeschoolStateDirectory(states,'/high-school/homeschool-dual-enrollment/');
  const templates=renderHomeschoolStateTemplates(states,'/high-school/homeschool-dual-enrollment/');
  assert.equal((directory.match(/class="hs-state-option"/g)||[]).length,101);
  assert.equal((templates.match(/class="hs-state-option"/g)||[]).length,101);
  assert.doesNotMatch(directory,/Montana Bible College|montanabiblecollege\.edu/);
  for(const row of [program('MT','Flathead'),program('IN','Vincennes'),program('DE','Wilmington'),program('KY','Eastern Kentucky')]){
    assert(directory.includes(row.summary),row.heading+' conditions are available without JavaScript');
    assert(templates.includes(row.summary),row.heading+' conditions remain in the selected-state result');
    assert.equal(row.reviewedOn,'2026-12-05');
  }
});

test('Montana funding is limited to eligible students and receiving colleges still decide placement',()=>{
  const row=program('MT','Flathead');
  assert.equal(row.institutionName,'Flathead Valley Community College');
  assert.equal(row.action.url,'https://www.fvcc.edu/academics/running-start');
  assert.equal(row.source.url,'https://nwccu.org/institutional-directory/flathead-valley-community-college/');
  assert.match(row.summary,/Eligible homeschool juniors and seniors/);
  assert.match(row.summary,/Montana students receive the first six credits tuition-free/);
  assert.match(row.summary,/50% of in-district tuition/);
  assert.match(row.summary,/Books and course fees may cost extra/);
  assert.match(row.summary,/college transcript/);
  assert.match(row.summary,/Confirm how each course meets your homeschool and intended degree requirements/);
  assert.doesNotMatch(row.summary,/guaranteed|seamless|all courses free/i);
});

test('declared homeschool colleges go through the existing exact-identity accreditation gate',()=>{
  const identities=new Map([
    ['Flathead Valley Community College',{id:180197,code:'NWCCU'}],
    ['Vincennes University',{id:152637,code:'HLC'}],
    ['Wilmington University',{id:131113,code:'MSCHE'}],
    ['Eastern Kentucky University',{id:156620,code:'SACSCOC'}]
  ]);
  const gate=buildAccreditationGate();
  for(const [name,expected] of identities){
    assert(shownSchools().some(row=>row.name===name&&row.surfaces.includes('homeschool-directory')),name);
    assert(!gate.failing.some(row=>row.name===name),name);
    const row=gate.schools.find(row=>row.name===name);
    assert.equal(row.unitId,expected.id,name);
    assert(row.surfaces.includes('homeschool-directory'),name);
    assert(row.accreditors.some(agency=>agency.code===expected.code&&agency.status==='reported-active'),name);
    assert.equal(row.checkedOn,'2026-11-30','Adding a directory review must not redate existing accreditation evidence');
  }
  assert.deepEqual(regionalAccreditors({regionalInstitutionalAccreditation:{status:'reported-active',agencies:[{code:'ABHE',status:'reported-active'}]}}),[]);
});

test('conflicting admissions policies and college-only credit remain visible before applying',()=>{
  const vincennes=program('IN','Vincennes');
  assert.match(vincennes.summary,/grades 9–12/);
  assert.match(vincennes.summary,/FAQ says students must reach sophomore standing before classes/);
  assert.match(vincennes.summary,/Ninth-grade applicants should confirm eligibility before enrolling/);
  const wilmington=program('DE','Wilmington');
  assert.match(wilmington.summary,/age 16 or older/);
  assert.match(wilmington.summary,/one course per semester/);
  assert.match(wilmington.summary,/college credit only/);
  assert.match(wilmington.summary,/separate from high school graduation requirements/);
  assert.match(wilmington.summary,/homeschool diploma issuer decides separately/);
  assert.match(wilmington.summary,/differing published GPA requirements/);
  assert.match(wilmington.summary,/\$50 per credit plus semester fees and materials/);
});

test('the ASU nationwide flag cites ULC eligibility while course-based prices keep their scope',async()=>{
  const content=JSON.parse(await readFile(new URL('../content/high-school-dual-enrollment.json',import.meta.url),'utf8'));
  const asu=content.collegeTranscriptPrograms.find(row=>row.name==='Arizona State University Universal Learner Courses');
  assert.equal(asu.homeschool.nationwideSource.url,'https://ulc.asu.edu/how-it-works/international-learners/');
  assert.match(asu.priceNote,/\$425 per course/);
  assert.match(asu.priceNote,/3-credit course/);
  assert.match(asu.homeschool.applicationUrl,/how-homeschool-students-can-do-dual-enrollment-online-with-asu-universal-learner-courses/);
  assert.equal(content.collegeTranscriptPrograms.filter(row=>row.homeschool?.nationwideSource).length,4);
});

test('EKU keeps optional materials separate from tuition and discloses conflicting fee amounts',()=>{
  const eku=program('KY','Eastern Kentucky');
  assert.match(eku.summary,/Tuition is \$99 per credit/);
  assert.match(eku.summary,/BookSmart is optional for dual-credit students/);
  assert.match(eku.summary,/program page lists \$27 per credit/);
  assert.match(eku.summary,/2026–27 catalog lists \$26/);
  assert.match(eku.summary,/Confirm the current fee or opt-out process before paying/);
  assert.match(eku.summary,/Scholarships may cover eligible tuition; other costs may remain/);
  assert.equal(eku.otherSource.url,'https://www.eku.edu/in/guides/booksmart/');
});
