import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import Planner from './dist/planner.js';
import Guide from './dist/guide-engine.js';
import {compileKit} from './scripts/pathway-factory/compile.mjs';
import {kitsRoot,loadKit,root} from './scripts/pathway-factory/lib.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';

const asOf='2026-12-19', kit=await loadKit(join(kitsRoot,'snhu'));
const {doc}=compileKit(kit).documents.find(item=>item.path==='content/curricula/snhu-pathway-kit.json');
const model={...doc.models.find(entry=>entry.id==='curriculum-snhu-bs-business-administration'),sources:doc.sources};
const route={...doc.routes.find(entry=>entry.id==='snhu-bs-business-administration'),modelId:model.id};
const generate=changes=>Planner.generate(model,{providers:model.defaultProviders,allowConditional:true,priority:'transfer',completed:[],...changes});
const requirement=id=>model.requirements.find(row=>row.id===id);
const plain=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const captured=id=>{
  const source=model.sources.find(item=>item.id===id);
  const body=readFileSync(join(root,source.capture),'utf8');
  assert.equal(createHash('sha256').update(body).digest('hex'),source.captureSha256,id);
  return body;
};
const catalog=id=>JSON.parse(captured('snhu-catalog-fall-2026-'+id));

test('SNHU BS.BAD fills all 120 credits with distinct courses and meets both institutional minimums',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  const rules=plain(catalog('bs-business-administration').rulesRequirements);
  assert.match(rules,/12 credit\(s\) from ACC,.*FIN,.*QSO,/);
  assert.match(rules,/Minimum of 6 credits from courses numbered 300 to 499 Maximum of 6 credits in any one prefix/);
  assert.match(rules,/Free Electives 33 Total Credits/);
  for(const allowConditional of [true,false]){
    const plan=generate({allowConditional});
    assert.deepEqual(plan.validation.errors,[]);
    assert.equal(assessPathwayQuality({model,plan,route,asOf}).publication.ready,true);
    assert.deepEqual([plan.totals.accounted,plan.totals.external,plan.totals.institutional,plan.totals.majorInstitutional],[120,90,30,12]);
    assert.equal(plan.rows.length,40);
    assert(plan.rows.every(row=>row.status==='planned'&&!row.selectionRequired&&row.option.evidence==='published'));
    const receiving=row=>row.option.receivingCode||row.option.code;
    assert.equal(new Set(plan.rows.map(receiving)).size,40);
    const major=plan.rows.filter(row=>row.requirementId.startsWith('major-elective-')).map(receiving);
    assert.deepEqual(major.sort(),['ACC317','FIN250','QSO330','QSO340']);
    assert.equal(plan.sequence.some(step=>step.executionBlocked),false);
  }
});

test('BS.BAD Study.com additions connect the exact ACE version to a Kuali award and an applicable catalog slot',()=>{
  const commons=plain(catalog('general-education').rulesRequirements);
  assert.match(commons,/\(ECCE\)[^(]*.*COM212 - Public Speaking.*\(EHPS\).*LIT318 - World Literature.*\(ESMF\).*\(ESPE\).*PSY108 - Introduction to Psychology.*Exploration Electives 6 credit\(s\) from the following type of course\(s\): EETH, ECCE, EHPS, ESMF, ESPE/);
  assert.match(plain(catalog('business-core').rulesRequirements),/BUS210 - Managing and Leading in Business/);
  const us=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC'});
  for(const [id,code,destination] of [['bus210','SDCM-0027','BUS210'],['gen-ecce','SDCM-0055','COM212'],['gen-ehps','SDCM-0237','LIT318']]){
    const option=requirement(id).options.find(o=>o.code===code);
    const {mappingEvidence:award,degreePlacementEvidence:placement}=option;
    assert.deepEqual([award.modelId,award.programName,placement.modelId,placement.requirementId,placement.catalogYear,placement.modality],[model.id,model.title,model.id,id,'2026-2027','online']);
    assert.deepEqual([award.receivingCode,placement.receivingCode,option.receivingCode],[destination,destination,destination]);
    assert.deepEqual([option.sourceCredits,option.sourceCreditSystem,option.credits,option.creditSystem],[3,'semester',3,'semester']);
    assert.equal(option.eligibilityReview.individualApproval,false);
    const kuali=JSON.parse(captured(award.sourceIds[0]));
    assert.equal(kuali.groupFilter2.name,'Study.com');
    assert.equal(kuali.title,option.title);
    assert(plain(kuali.rulesAchievementCriteria).includes(destination+' - '+option.receivingTitle+' (3)'));
    const ace=plain(captured(option.identitySourceIds[0]));
    assert(ace.includes('ACE ID: '+code+' Version: '+option.courseVersion+" Organization's ID: "+option.providerCourseCode));
    assert(ace.includes('Minimum Passing Score: 70 ACE Credit Recommendation Period: '+us(option.recommendationStart)+' - '+us(option.recommendationEnd)));
    assert.match(ace,/Level Credits \(SH\) Subject (Lower|Upper)-Division Baccalaureate 3 /);
    assert(option.recommendationStart<=asOf&&option.recommendationEnd>=asOf);
    const row=kit.equivalencies.equivalencies.find(e=>e.mappingReviewId===option.mappingReviewId&&e.code===code);
    const expectedPrograms=code==='SDCM-0027'?['bs-business-administration','ba-psychology','bs-information-technologies','bs-healthcare-administration','bs-criminal-justice','bs-accounting','bs-finance','bs-marketing','bs-human-resource-management','bs-operations-management','ba-communication']:['bs-business-administration','ba-psychology','bs-information-technologies','bs-healthcare-administration','bs-criminal-justice','bs-accounting','bs-finance','bs-marketing','bs-human-resource-management','bs-operations-management','bs-cybersecurity','bs-computer-science','bs-data-analytics','ba-communication','ba-english','ba-human-services','ba-sociology','ba-history','bs-health-sciences'];
    const expectedCatalogs=code==='SDCM-0027'?[model.catalog,'SNHU University Catalog - Fall 2026 (BA.PSY)','SNHU University Catalog - Fall 2026 (BS.ITE)','SNHU University Catalog - Fall 2026 (BS.HAD)','SNHU University Catalog - Fall 2026 (BS.CJ)','SNHU University Catalog - Fall 2026 (BS.ACC)','SNHU University Catalog - Fall 2026 (BS.FIN)','SNHU University Catalog - Fall 2026 (BS.MAR)','SNHU University Catalog - Fall 2026 (BS.HRM)','SNHU University Catalog - Fall 2026 (BS.OM)','SNHU University Catalog - Fall 2026 (BA.COM)']:[model.catalog,'SNHU University Catalog - Fall 2026 (BA.PSY)','SNHU University Catalog - Fall 2026 (BS.ITE)','SNHU University Catalog - Fall 2026 (BS.HAD)','SNHU University Catalog - Fall 2026 (BS.CJ)','SNHU University Catalog - Fall 2026 (BS.ACC)','SNHU University Catalog - Fall 2026 (BS.FIN)','SNHU University Catalog - Fall 2026 (BS.MAR)','SNHU University Catalog - Fall 2026 (BS.HRM)','SNHU University Catalog - Fall 2026 (BS.OM)','SNHU University Catalog - Fall 2026 (BS.CYB)','SNHU University Catalog - Fall 2026 (BS.CS)','SNHU University Catalog - Fall 2026 (BS.DAT)','SNHU University Catalog - Fall 2026 (BA.COM)','SNHU University Catalog - Fall 2026 (BA.ENG)','SNHU University Catalog - Fall 2026 (BA.HSE)','SNHU University Catalog - Fall 2026 (BA.SOC)','SNHU University Catalog - Fall 2026 (BA.HIS)','SNHU University Catalog - Fall 2026 (BS.HSC)'];
    assert.deepEqual(row.scope,{programs:expectedPrograms,catalogs:expectedCatalogs,levels:['bachelor'],modalities:['online']});
  }
});

test('only individually reviewed named CPL choices qualify for BS.BAD elective placements',()=>{
  const reviewed={
    'gen-exploration-elective-2':'CLEP-0020=PSY108 SOPH-0048=PSY108 OOSL-0027=PSY108 SDCM-0017=PSY108 UPIS-0006=PSY108',
    'major-elective-1':'SOPH-0013=QSO340',
    'major-elective-2':'',
    'major-elective-3':'SDCM-0086=QSO330',
    'major-elective-4':'SOPH-0044=FIN250 OOSL-0036=FIN250 SDCM-0059=FIN250',
    'free-elective-1':'SOPH-0029=FAS202',
    'free-elective-2':'SOPH-0034=ENG220 SDCM-0052=ENG220',
    'free-elective-3':'SDCM-0058=COM343 UPIS-0012=IT100',
    'free-elective-4':'SOPH-0006=FAS201 UPIS-0024=CYB200',
    'free-elective-5':'SDCM-0196=IT202',
    'free-elective-6':'SOPH-0009=GRA205',
    'free-elective-7':'SOPH-0016=ENV101 OOSL-0055=ENV101',
    'free-elective-8':'SOPH-0022=HIS113 SOPH-0065=PHL111 SDCM-0212=DAD220',
    'free-elective-9':'SOPH-0023=IT200',
    'free-elective-10':'SOPH-0078=PSY211',
    'free-elective-11':'SOPH-0025=HIS114'
  };
  for(const [id,pairs] of Object.entries(reviewed)){
    const eligible=requirement(id).options.filter(option=>option.provider!=='University'&&option.evidence==='published');
    assert.equal(eligible.map(o=>o.code+'='+o.receivingCode).join(' '),pairs,id);
    for(const option of eligible){
      const placement=option.degreePlacementEvidence;
      assert.deepEqual([placement.modelId,placement.requirementId,placement.receivingCode,placement.credits,placement.creditSystem],[model.id,id,option.receivingCode,3,'semester']);
      assert(placement.sourceIds.includes(option.sourceIds[0]));
      const criteria=plain(JSON.parse(captured(option.sourceIds[0])).rulesAchievementCriteria);
      assert(criteria.includes('3 credit(s)')&&criteria.includes(option.receivingCode+' - '+option.receivingTitle+' (3)'),criteria);
    }
  }
  const overlap=requirement('major-elective-2').options.find(o=>o.code==='SOPH-0086');
  assert.equal(overlap.evidence,'conditional');
  assert(overlap.conditions.some(note=>note.includes('QSO300')&&note.includes('QSO321')));
  assert.match(plain(JSON.parse(captured(overlap.sourceIds[0])).rulesAchievementCriteria),/If you already have credit for QSO-321, you cannot receive credit/);
});

test('all online fallbacks are available without outside providers and student records keep their original IDs',()=>{
  const university=generate({providers:[]});
  assert.deepEqual(university.validation.errors,[]);
  assert.equal(university.totals.institutional,120);
  assert.equal(new Set(university.rows.map(row=>row.option.code)).size,40);
  for(const row of university.rows){
    const source=model.sources.find(item=>item.id.endsWith('-course-'+row.option.code.toLowerCase()));
    const course=JSON.parse(captured(source.id));
    assert.deepEqual([course.__catalogCourseId,course.offering.online,course.credits.value],[row.option.code,true,'3']);
  }
  const completed=[
    {requirementId:'free-elective-1',optionId:'sophia-soph-0090-free-elective-1',status:'reported'},
    {requirementId:'gen-exploration-elective-2',optionId:'study-com-sdcm-0017-gen-exploration-elective-2',status:'confirmed'}
  ];
  const personal=generate({completed});
  for(const record of completed){
    const row=personal.rows.find(item=>item.requirementId===record.requirementId);
    assert.deepEqual([row.option.id,row.status],[record.optionId,record.status]);
  }
  assert.deepEqual([personal.totals.reported,personal.totals.confirmed],[3,3]);
});

test('Sophia Operations Management cannot add a duplicate elective to the required QSO321',()=>{
  const requirementId='major-elective-2', optionId='sophia-soph-0086-major-elective-2';
  const settings={providers:['Sophia'],allowConditional:true};
  const options=Planner.availableOptions(model,requirementId,settings);
  assert(!options.some(o=>o.id===optionId));
  const saved={optionSelections:{[requirementId]:optionId}};
  const repaired=generate(saved);
  assert.equal(saved.optionSelections[requirementId],optionId);
  assert(repaired.validation.errors.some(issue=>issue.code==='invalid_selection'&&issue.message.includes('QSO321')));
  assert(repaired.rows.every(row=>row.option.id!==optionId&&row.option.evidence==='published'));
  for(const status of ['confirmed','reported']){
    const history={requirementId,optionId,status};
    const completed=[history,{requirementId:'qso321',optionId:'study-com-sdcm-0050-qso321',status:'confirmed'}];
    const before=structuredClone(completed);
    const plan=generate({completed});
    assert.deepEqual(completed,before);
    assert(plan.rows.some(row=>row.requirementId===requirementId&&row.option.id===optionId&&row.status===status));
    assert.equal(plan.validation.academicCountsValid,false);
    assert(plan.validation.errors.some(issue=>issue.code==='excluded_course_credit'&&issue.requirementId===requirementId));
    assert.deepEqual([plan.totals.accounted,plan.totals.external,plan.totals.institutional,plan.totals.majorInstitutional],[117,87,30,12]);
    assert(plan.rows.every(row=>row.status!=='planned'||row.option.evidence==='published'));
    assert.equal(plan.totals.confirmed,3);
    assert.equal(plan.coverage.mappedExternalCredits,plan.totals.external);
  }
  const prior={requirementId,sourceProvider:'Sophia',code:'BUSI2030',status:'confirmed'};
  for(const code of ['BUSI2030','QSO-300']){
    const plan=generate({completed:[{...prior,code}]});
    assert(plan.validation.errors.some(issue=>issue.code==='excluded_course_credit'));
    assert.deepEqual([plan.totals.accounted,plan.totals.external,plan.totals.institutional,plan.totals.majorInstitutional],[117,87,30,12]);
  }
  const unrelated=generate({completed:[{...prior,sourceProvider:'Four-year college'}]});
  assert(!unrelated.validation.errors.some(issue=>issue.code==='excluded_course_credit'));
});

test('the SNHU overlap needs its original award and exact business core, with no TESU policy reuse',()=>{
  const plan=generate();
  for(const mutate of [
    program=>{program.courseCreditExclusions[0].codes[1]='QSO330';},
    program=>{program.courseCreditExclusions[0].sourceIds.reverse();},
    program=>{program.courseCreditExclusions[0].provider='Study.com';},
    program=>{program.school='Thomas Edison State University';},
    program=>{program.sources.find(item=>item.id===program.courseCreditExclusions[0].sourceIds[0]).url='https://snhu.kuali.co/';}
  ]){
    const changed=structuredClone(model);
    mutate(changed);
    assert(Planner.validate(changed,plan).errors.some(error=>error.code==='credit_exclusion_policy'));
  }
});

test('matching never auto-applies Sophia Operations Management to BS.BAD but preserves explicit student evaluations',()=>{
  const record={id:'ops',provider:'Sophia',code:'SOPH-0086',title:'Operations Management',status:'earned',credits:3,creditSystem:'semester'};
  assert.deepEqual(Guide.matchInventory(model,[record]).completed,[]);
  assert.deepEqual(Guide.matchCollection(model,[{...record,status:'planned'}]).placements,[]);
  const evaluation={programId:model.id,requirementId:'major-elective-2',optionId:'sophia-soph-0086-major-elective-2',status:'confirmed'};
  const evaluated={...record,evaluations:[evaluation]},before=structuredClone(evaluated);
  const placed=Guide.matchInventory(model,[evaluated]).completed;
  assert.deepEqual(evaluated,before);
  assert.equal(placed.length,1);
  assert.deepEqual([placed[0].optionId,placed[0].status],[evaluation.optionId,evaluation.status]);
});
