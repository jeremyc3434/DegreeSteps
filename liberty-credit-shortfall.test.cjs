// Synthetic rule-contract fixtures. Production course/route facts require
// their separate retained primary-source review and whole-plan acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const Planner = require('./dist/planner.js');
const View = require('./dist/course-plan-view.js');
const Catalog = require('./dist/program-catalog.js');

function fixture() {
  const sources = [
    {id:'shortfall-policy',kind:'university',url:'https://catalog.liberty.edu/undergraduate/academic-support/academic-information-policies-online-program/',roles:['transfer-credit-shortfall-policy']},
    {id:'filler-course',kind:'university',url:'https://catalog.liberty.edu/undergraduate/courses/inft/',roles:['named-credit-balance-course']},
    {id:'program-electives',kind:'university',url:'https://catalog.liberty.edu/undergraduate/colleges-schools/fixture/',roles:['program-free-elective-range']},
    {id:'native-map',kind:'university',url:'https://www.liberty.edu/online/transfer-evaluation/',roles:['receiving-school-transfer-map']},
    {id:'provider-identity',kind:'provider',url:'https://www.christianleadersinstitute.org/fixture/'},
    {id:'provider-route',kind:'provider',url:'https://www.christianleadersinstitute.org/set-up-degree-payments/',roles:['provider-academic-route']},
    {id:'other-courses',kind:'university',url:'https://catalog.liberty.edu/undergraduate/colleges-schools/fixture/'}
  ];
  const uni = (id,credits) => ({id:'university-'+id,provider:'University',code:id,title:id,credits,sourceCredits:credits,creditSystem:'semester',sourceCreditSystem:'semester',creditOrigin:'institutional',upper:false,evidence:'published',sourceIds:['other-courses']});
  const requirements = [], pins = {};
  for (let i=0;i<38;i++) {
    const id='course-'+i, external={id:'outside-'+i,provider:'Sophia',code:'synthetic-source-'+i,title:'Synthetic outside course '+i,receivingCode:id,credits:3,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',creditOrigin:'alternative',upper:false,evidence:'published',sourceIds:['other-courses']};
    requirements.push({id,code:id,title:id,credits:3,category:i<11?'elective':'major',...(i<11?{freeElective:true}:{}),options:i<26?[external,uni(id,3)]:[uni(id,3)]});
    pins[id]=i<26?external.id:'university-'+id;
  }
  const cli={id:'the101',provider:'Christian Leaders Institute',code:'THE 101',title:'Synthetic THE101 contract',receivingCode:'THEO 104',credits:3,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',sourceCreditStatus:'verified',creditOrigin:'institutional',sourceUpper:false,upper:false,evidence:'published',sourceIds:['native-map','provider-identity'],universityMapRecord:{provider:'Christian Leaders Institute',providerCourseCode:'THE101',receivingCode:'THEO104',credits:4,creditSystem:'semester',sourceIds:['native-map']}};
  Object.assign(cli,{minimumTransferGradeReview:{minimumLetterGrade:'C-',minimumProviderPercent:70,sourceIds:['provider-identity']},minimumTransferGrade:'C-',minScore:70,minimumTransferGradeSourceIds:['shortfall-policy','provider-identity'],minScoreSourceIds:['provider-identity']});cli.sourceIds.push('shortfall-policy');
  cli.sourceIds.push('provider-route');cli.eligibilityReview={eligibleToStart:true,academicRoute:{kind:'les-transfer-only',academicSchool:'Leadership Excellence School',sourceCreditSystem:'semester',academicTranscriptRequired:true,freeCdsStudyAwardsAcademicCredit:false,personalAdmissionGuaranteed:false,sourceIds:['provider-route']}};
  requirements.push({id:'theo',code:'THEO 104',title:'Native four-credit requirement',credits:4,category:'general',options:[cli,uni('theo',4)]});
  requirements.push({id:'other-two',code:'OTHER 102',title:'Other two-credit requirement',credits:2,category:'general',options:[uni('other-two',2)]});
  pins.theo='university-theo';pins['other-two']='university-other-two';
  const filler={...uni('filler',1),code:'INFT 151',title:'Mobile Media Techniques',sourceIds:['filler-course']};
  requirements.push({id:'balance',code:'INFT 151',title:'Additional elective, if needed',credits:0,category:'elective',freeElective:true,institutionalOnly:true,sourceIds:['filler-course'],options:[filler]});
  const model={id:'liberty-shortfall-fixture',school:'Liberty University',title:'Synthetic 120-credit policy contract',format:'Online',level:'bachelor',catalogYear:'2026-2027',catalog:'2026-2027',totalCredits:120,creditSystem:'semester',institutionMinCredits:30,externalMaxCredits:90,alternativeMaxCredits:90,upperMinCredits:0,sources,requirements,degreeCreditBalancePolicy:{enabled:true,kind:'liberty-reviewed-credit-shortfall-v1',reviewedModelId:'liberty-shortfall-fixture',reviewedCatalog:'2026-2027',reviewedFormat:'Online',reviewId:'synthetic-rule-contract',checkedOn:'2026-11-29',creditSystem:'semester',minimumDegreeCredits:120,maxBalanceCredits:1,minimumTransferCreditRatio:2/3,automaticRepeatAllowed:false,repeatabilityEstablished:false,sourceIds:['shortfall-policy'],balanceCourseSourceIds:['filler-course'],freeElectiveSourceIds:['program-electives'],freeElectiveRange:{minimum:27,maximum:36,allocatedBeforeBalance:33},balanceRequirementIds:['balance'],historicalOnlyOptionIds:[],writingIntensiveRequirementIds:[],equivalencies:[{requirementId:'theo',nativeCredits:4,receivingContentCredits:4,awardedCredits:3,sourceCredits:3,sourceCreditSystem:'semester',options:[{optionId:cli.id,provider:cli.provider,code:cli.code,sourceCredits:3,sourceCreditSystem:'semester',sourceIds:['native-map','provider-identity']}]}]}};
  const input={providers:['Sophia','Christian Leaders Institute'],priority:'transfer',optionSelections:pins};
  return {model,input};
}

test('a three-credit transfer fills reviewed content while a named one-credit elective keeps exactly 120 earned credits',()=>{
  const {model,input}=fixture(),before=JSON.stringify(model);
  const native=Planner.generate(model,input),changed=Planner.generate(model,{...input,optionSelections:{...input.optionSelections,theo:'the101'}});
  assert(Planner.creditBalancePolicy(model));
  assert.equal(native.validation.academicCountsValid,true);assert.equal(changed.validation.academicCountsValid,true);
  assert.equal(native.totals.external,78);assert.equal(native.totals.institutional,42);
  assert.equal(changed.totals.external,81);assert.equal(changed.totals.institutional,39);assert.equal(changed.totals.accounted,120);
  const row=changed.rows.find(row=>row.requirementId==='theo'),filler=changed.rows.find(row=>row.requirementId==='balance');
  assert.equal(row.credits,3);assert.equal(row.option.sourceCredits,3);assert.equal(row.nativeRequirementCredits,4);assert.equal(row.option.universityMapRecord.credits,4,'The historical receiving-map quantity stays distinct.');
  assert.equal(filler.credits,1);assert.equal(filler.option.provider,'University');assert.equal(filler.option.code,'INFT 151');assert.equal(filler.creditBalanceDerived,true);
  assert.equal(JSON.stringify(model),before,'Generating a plan does not mutate source facts.');
});

test('the university choice needs no extra credit and the student view hides only the inactive derived row',()=>{
  const {model,input}=fixture(),plan=Planner.generate(model,input),inactive=plan.rows.find(row=>row.requirementId==='balance');
  assert.equal(inactive.credits,0);assert.equal(inactive.option,null);
  assert.equal(View.visibleRows({program:model,plan}).length,model.requirements.length-1);
  assert.equal(Catalog.modelReadiness(model).available,true);
  const changed=Planner.generate(model,{...input,optionSelections:{...input.optionSelections,theo:'the101'}});
  assert.equal(View.visibleRows({program:model,plan:changed}).length,model.requirements.length);
});

test('source quantity, native map, program scope, named filler and free-elective room are required independently',()=>{
  for (const change of [
    m=>{m.requirements.find(r=>r.id==='theo').options[0].credits=4;},
    m=>{m.requirements.find(r=>r.id==='theo').options[0].sourceCredits=2;},
    m=>{m.requirements.find(r=>r.id==='theo').options[0].universityMapRecord.credits=3;},
    m=>{m.degreeCreditBalancePolicy.reviewedModelId='another-program';},
    m=>{m.degreeCreditBalancePolicy.reviewedCatalog='2025-2026';},
    m=>{m.degreeCreditBalancePolicy.reviewedFormat='Residential';},
    m=>{m.sources.find(s=>s.id==='shortfall-policy').roles=[];},
    m=>{m.sources.find(s=>s.id==='filler-course').url='https://example.org/inft/';},
    m=>{m.requirements.find(r=>r.id==='balance').options[0].code='ANY 101';},
    m=>{m.degreeCreditBalancePolicy.freeElectiveRange.maximum=33;},
    m=>{m.requirements[0].options[0].receivingCode='INFT151';},
    m=>{m.degreeCreditBalancePolicy.writingIntensiveRequirementIds=['theo'];},
    m=>{m.generalEducationMinimums=[{credits:36}];},
    m=>{m.requirements.find(r=>r.id==='theo').options[0].eligibilityReview.academicRoute.kind='cds-institute-verification';},
    m=>{m.requirements.find(r=>r.id==='theo').options[0].eligibilityReview.academicRoute.sourceCreditSystem='cds-unit';}
  ]) {
    const {model}=fixture();change(model);assert.equal(Planner.creditBalancePolicy(model),null);
    assert.equal(Catalog.modelReadiness(model).available,false,'An invalid policy does not create an available degree ledger.');
  }
});

test('an exact substitution still respects the outside-credit ceiling and university residency floor',()=>{
  for(const restriction of ['outside','residency']) {
    const {model,input}=fixture();
    if(restriction==='outside')model.externalMaxCredits=78;else model.institutionMinCredits=42;
    const changed=Planner.generate(model,{...input,optionSelections:{...input.optionSelections,theo:'the101'}});
    assert.equal(changed.validation.academicCountsValid,false);
    assert(changed.validation.errors.some(error=>restriction==='outside'?/external|transfer/i.test(error.code):/residency|institution/i.test(error.code)));
  }
});

test('the audit reproduces active or inactive reviewed balance rows without accepting an ordinary empty requirement',async()=>{
  const {buildTransferMaximizationReport}=await import('./scripts/build-transfer-maximization-report.mjs');
  for(const useOutside of [false,true]){
    const {model,input}=fixture(),settings=useOutside?{...input,optionSelections:{...input.optionSelections,theo:'the101'}}:input,plan=Planner.generate(model,settings);
    const rows=plan.rows.map(row=>({requirementId:row.requirementId,optionId:row.option?.id??null,provider:row.option?.provider??null,code:row.option?.code??null,credits:row.credits,status:'planned'}));
    const setup={publication:{asOf:'2026-11-29',plans:[{modelId:model.id,publicationReady:true,routeIds:['fixture-route']}]},registry:{models:[{id:model.id,level:'bachelor'}]},models:[model],baselines:{baselines:{route:{modelId:model.id,pathwayId:'fixture-route',summary:{totalCredits:120,transferCredits:plan.totals.external,universityCredits:plan.totals.institutional},rows}}},nodeBudget:2000,
      // This isolates the audit's baseline/solver contract. Production academic
      // research uses the real quality assessor and independent source review.
      assess:({plan})=>({publication:{ready:plan.validation.academicCountsValid&&!plan.setupIssues.length},findings:[]})};
    const report=buildTransferMaximizationReport(setup);assert.equal(report.summary.auditedModels,1);
    assert.equal(report.programs[0].baseline.outsideCredits,useOutside?81:78);
    if(!useOutside)assert.equal(report.programs[0].search.validatedOutsideCredits,81);
    assert.equal(report.programs[0].search.additionalOutsideCredits,useOutside?0:3);
    if(useOutside){const filler=report.programs[0].rows.find(row=>row.requirementId==='balance');assert.equal(filler.credits,1);assert.equal(filler.nativeRequirementCredits,0);}
    const {assess,...data}=setup,bad=structuredClone(data);bad.assess=assess;const invalid=bad.baselines.baselines.route.rows.find(row=>row.requirementId==='other-two');invalid.optionId=null;invalid.provider=null;invalid.code=null;invalid.credits=0;
    assert.equal(buildTransferMaximizationReport(bad).summary.notAuditableModels,1,'An unrelated missing course is not a derived balance row.');
  }
});

test('a superseded provisional native-weight option stays in source history but cannot be newly selected',()=>{
  const {model,input}=fixture(),req=model.requirements.find(row=>row.id==='theo'),old={...structuredClone(req.options[0]),id:'legacy-native-weight',credits:4,evidence:'conditional'};
  req.options.push(old);model.degreeCreditBalancePolicy.historicalOnlyOptionIds.push(old.id);
  const before=JSON.stringify(old),available=Planner.availableOptions(model,req.id,{...input,allowConditional:true});
  assert(Planner.creditBalancePolicy(model));assert(!available.some(option=>option.id===old.id));assert(available.some(option=>option.id==='the101'));
  const invalid=Planner.generate(model,{...input,allowConditional:true,optionSelections:{...input.optionSelections,theo:old.id}});
  assert(invalid.setupIssues.some(issue=>issue.code==='invalid_selection'&&issue.requirementId==='theo'));
  const saved={requirementId:'theo',optionId:old.id,status:'confirmed',credits:4,creditSystem:'semester',sourceProvider:old.provider},completed=JSON.stringify(saved);
  const retained=Planner.generate(model,{...input,completed:[saved],optionSelections:Object.fromEntries(Object.entries(input.optionSelections).filter(([id])=>id!=='theo'))});
  assert.equal(retained.rows.find(row=>row.requirementId==='theo').status,'confirmed');assert.equal(retained.rows.find(row=>row.requirementId==='theo').option.id,old.id);
  assert.equal(JSON.stringify(old),before);assert.equal(JSON.stringify(saved),completed);
});

test('generation policy reuse never survives a return, failed validation or thrown input',()=>{
  const {model,input}=fixture(),option=model.requirements.find(row=>row.id==='theo').options.find(option=>option.id==='the101');
  assert.equal(Planner.generate(model,input).validation.academicCountsValid,true);
  option.minScore=60;assert.equal(Planner.creditBalancePolicy(model),null);assert.equal(Planner.generate(model,input).validation.academicCountsValid,false);
  option.minScore=70;assert(Planner.creditBalancePolicy(model));assert.equal(Planner.generate(model,input).validation.academicCountsValid,true);
  assert.throws(()=>Planner.generate(model,{get providers(){throw Error('Synthetic throwing input');}}),/Synthetic throwing input/);
  option.sourceCredits=4;assert.equal(Planner.creditBalancePolicy(model),null,'A thrown generation must not retain its previously valid policy.');
  option.sourceCredits=3;assert(Planner.creditBalancePolicy(model));
});
