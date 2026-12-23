import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildPlanStarters} from './build-plan-starters.mjs';
import {validateConnectedWebCapture} from './pathway-factory/connected-web.mjs';
import Workspace from '../dist/plan-starter-workspace.js';
import Sheet from '../dist/sheet-state.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await read(path));
const program=await json('content/pathway-kits/tesu/programs/bsba-marketing.json');
const school=await json('content/pathway-kits/tesu/school.json');
const pack=await buildPlanStarters();
const item=pack.items.find(row=>row.id==='seed-tesu-bsba-marketing');
const {snapshot}=item;
const section=name=>snapshot.requirements.filter(row=>row.section===name);
const sum=rows=>rows.reduce((n,row)=>n+row.credits,0);

test('TESU Marketing accounts for the full catalog and separates required courses from examples',async()=>{
 const catalog=await read(program.modelFields.catalogIdentity.capture);
 assert.equal(snapshot.programId,program.modelId);
 assert.equal(snapshot.sourceUrl,program.modelFields.catalogIdentity.sourceUrl);
 assert.equal(snapshot.modality,'online');
 assert.equal(snapshot.creditSystem,'semester');
 assert.equal(item.outlinedCredits,120);
 assert.equal(item.unallocatedCredits,0);
 assert.match(catalog,/General Education Featured Courses \(45 Credits\)/);
 assert.match(catalog,/College Algebra within Intellectual and Practical Skills/);
 assert.match(catalog,/Professional Business Requirements \(42 Credits\)/);
 assert.match(catalog,/Required Courses \(3 Credits\)\s+MKT-4110 Marketing Research/);
 assert.match(catalog,/Marketing Electives \(15 Credits\)/);
 assert.match(catalog,/IV\. Electives \(15 Credits\)/);
 const general=section('General education'),core=section('Professional business requirements'),major=section('Marketing area of study');
 assert.deepEqual([general,core,major,section('Electives')].map(sum),[45,42,18,15]);
 assert.deepEqual(general.filter(row=>row.code).map(row=>row.code),['SOS-1100']);
 assert.equal(general.find(row=>row.id==='college-algebra').credits,3);
 assert.deepEqual(core.map(row=>row.code),program.requirements.filter(row=>row.group==='business-core').map(row=>row.code));
 assert.deepEqual(major.filter(row=>row.code).map(row=>row.code),['MKT-4110']);
 assert.equal(sum(major.filter(row=>row.upperLevel)),12);
 assert.equal(sum(major.filter(row=>!row.code)),15);
 assert.deepEqual(snapshot.requirements.filter(row=>row.requiredAtUniversity).map(row=>row.code),['SOS-1100','BUS-4210']);
 for(const row of snapshot.requirements.filter(row=>row.code))assert.ok(catalog.includes(row.code+' '+row.title),row.code);
});

test('the standard route assumptions stay scoped and legacy review notes cannot become automatic awards',()=>{
 const evidence=program.modelFields.policyEvidence;
 assert.equal(evidence.institutionMinCredits.value,15);
 assert.equal(evidence.externalMaxCredits.value,snapshot.totalCredits-15);
 assert.equal(evidence.alternativeMaxCredits.value,90);
 assert.equal(evidence.upperMinCredits.value,18);
 assert.match(snapshot.details,/standard nonmilitary.*15 qualifying credits.*up to 105 outside credits, including at most 90 combined/);
 assert.match(snapshot.details,/Military and Edison Accelerate rules differ/);
 assert.match(snapshot.details,/18 upper-level credits, including 12 in Marketing/);
 assert.match(snapshot.details,/C or better.*2\.0 overall GPA/);
 // The older shared policy sources lack raw university responses. Only the
 // requirements have a successful capture under the strict outline gate.
 assert.deepEqual(snapshot.policies,{});
 assert.deepEqual(snapshot.choices,[]);
 assert.equal(item.reviewStatus,'community');
 assert.equal(item.openChoiceCount,24);
 assert(!pack.archivedSeedIds.includes(item.id));
 const catalog={pathways:[]};
 const {entry,state}=Workspace.prepareItem(Sheet.initialize(null,null,catalog),item,{seed:true,catalog});
 assert.equal(entry.model.completeExecutablePathway,false);
 assert.equal(entry.model.auditProvenance.independentlyVerified,false);
 assert(entry.model.requirements.every(row=>row.options.length===0&&row.starterChoices.length===0));
 const rows=Workspace.rowsFor(state,entry);
 assert.equal(sum(rows),120);
 assert(rows.every(row=>row.option===null));
 const capacity=Workspace.capacityFor(state,entry);
 assert.equal(capacity.transferLimit,null);
 assert.equal(capacity.remainingCapacity,null);
 assert.equal(capacity.verifiedPolicy,false);
 assert.equal(capacity.acceptedCredits,0);
 assert.equal(capacity.plannedCredits,0);
 const display=Workspace.capacityHTML({program:entry.model,plan:{rows},state});
 assert.match(display,/<dt>Room under limit<\/dt><dd>Not set<\/dd>/);
 assert.match(display,/Check credit limits/);
});

test('Marketing retains the formal MAR-3060 conflict and stays outside the approved plan index',async()=>{
 const issue=program.modelFields.unresolved.find(row=>row.id==='tesu-marketing-mar3060-formal-prerequisite');
 assert.equal(issue.status,'needs-research');
 const source=school.sources.find(row=>issue.sourceIds.includes(row.id)&&row.id==='tesu-business-course-mkt-4410-20261126');
 const receipt=await json(source.capture.replace(/\.txt$/,'.json'));
 assert.equal(receipt.toolResponseReceipt.sha256,source.toolResponseReceipt.sha256);
 assert.equal(receipt.url,source.url);
 assert.equal(receipt.sha256,source.sha256);
 const {text}=await validateConnectedWebCapture({...receipt,text:await read(source.capture)});
 assert.match(text,/Prerequisite\s+MAR-3060/);
 assert.match(text,/Advisory:.*MKT-3060.*MKT-2010/);
 assert.match(snapshot.details,/MKT-4410.*MAR-3060.*MKT-3060/);
 const electives=section('Marketing area of study').filter(row=>!row.code);
 assert(electives.every(row=>/MKT-4410.*MAR-3060/.test(row.details)));
 assert.match(electives[0].details,/neither substitution is confirmed/);
 const index=await json('dist/data/publication-index.json');
 assert(!index.plans.some(row=>row.modelId===program.modelId&&row.publicationReady===true));
});
