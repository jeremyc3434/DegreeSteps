const test=require('node:test');
const assert=require('node:assert/strict');
const Planner=require('./dist/planner.js');
const Catalog=require('./dist/program-catalog.js');
function fixture(){
 const requirements=Array.from({length:6},(_,i)=>({id:'course-'+i,code:'C'+i,title:'Course '+i,credits:2,category:'general',options:[{id:'u'+i,provider:'University',code:'C'+i,title:'Course '+i,credits:2,creditSystem:'competency-unit',evidence:'published',sourceIds:['catalog']},{id:'s'+i,provider:'Sophia',code:'S'+i,receivingCode:'C'+i,title:'Outside course '+i,credits:2,creditSystem:'competency-unit',sourceCredits:3,sourceCreditSystem:'semester',creditOrigin:'alternative',evidence:'published',sourceIds:['map']}]}));
 requirements.push({id:'capstone',code:'CAP',title:'Capstone',credits:4,category:'major',institutionalOnly:true,options:[{id:'cap',provider:'University',code:'CAP',title:'Capstone',credits:4,creditSystem:'competency-unit',evidence:'published',sourceIds:['catalog']}]});
 return {id:'residency-test',school:'Example',title:'Competency degree',totalCredits:16,creditSystem:'competency-unit',externalMaxCredits:12,alternativeMaxCredits:12,requirements,sources:[{id:'catalog',url:'https://example.edu/catalog'},{id:'map',url:'https://example.edu/maps'}],residencyPolicy:{type:'institution-fraction-with-capstone-exclusion',fraction:0.25,capstoneRequirementIds:['capstone'],capstoneCredits:4,sourceIds:['catalog'],interpretationStatus:'exact-floor-unresolved',conservativeSufficientCondition:{minimumNonCapstoneInstitutionCUs:4,basisCredits:16}}};
}
test('optimizer keeps the conservative noncapstone minimum without inventing a published floor',()=>{
 const model=fixture(),plan=Planner.generate(model,{providers:['Sophia'],priority:'transfer'});
 assert.equal(Planner.institutionResidencyMinimum(model),8);
 assert.equal(plan.validation.academicCountsValid,true);
 assert.equal(plan.totals.external,8);
 assert.equal(plan.totals.institutional,8);
 assert.equal(plan.coverage.publishedInstitutionMinimum,null);
 assert.equal(plan.coverage.conservativeInstitutionMinimum,8);
 assert.equal(plan.rows.find(row=>row.requirementId==='capstone').option.provider,'University');
 assert.equal(plan.rows.find(row=>row.option.provider==='Sophia').option.sourceCredits,3);
 assert.equal(plan.coverage.sourceCeiling,12);
});
test('an altered ledger cannot count excluded capstone units toward noncapstone residency',()=>{
 const model=fixture(),plan=Planner.generate(model,{providers:['Sophia']});
 const row=plan.rows.find(row=>row.option.provider==='University'&&row.requirementId!=='capstone');
 row.option=model.requirements.find(req=>req.id===row.requirementId).options[1];
 assert(Planner.validate(model,plan).errors.some(error=>error.code==='institution_residency'));
});
test('incomplete or weakened capstone calculations fail closed',()=>{
 for(const mutate of [m=>m.residencyPolicy.sourceIds=['missing'],m=>m.residencyPolicy.capstoneRequirementIds=['missing'],m=>m.residencyPolicy.capstoneCredits=3,m=>m.residencyPolicy.conservativeSufficientCondition.minimumNonCapstoneInstitutionCUs=3,m=>m.requirements.at(-1).institutionalOnly=false,m=>m.residencyPolicy.capstoneRequirementIds.push('capstone'),m=>m.creditSystem='semester',m=>m.residencyPolicy.creditSystem='semester']){
  const model=fixture();mutate(model);assert.equal(Planner.institutionResidencyMinimum(model),null);
  assert(Planner.generate(model,{providers:['Sophia'],optimizationNodeBudget:0}).validation.errors.some(error=>error.code==='institution_residency_policy'));
 }
});
test('existing absolute institutional minima retain their behavior',()=>{
 const model=fixture();delete model.residencyPolicy;model.institutionMinCredits=6;
 assert.equal(Planner.institutionResidencyMinimum(model),6);
 assert.equal(Planner.generate(model,{providers:['Sophia']}).totals.institutional,6);
});
test('a verified additional-capstone rule constrains the outside ceiling without inventing a literal published minimum',()=>{
 const model=fixture();model.residencyPolicy.interpretationStatus='verified-additional-capstone';model.residencyPolicy.calculatedMinimumInstitutionCUs=8;
 const plan=Planner.generate(model,{providers:['Sophia'],priority:'transfer'});
 assert.equal(plan.coverage.sourceCeiling,8);assert.equal(plan.coverage.publishedInstitutionMinimum,null);assert.equal(plan.coverage.derivedInstitutionMinimum,8);assert.equal(plan.coverage.conservativeInstitutionMinimum,undefined);assert(!plan.coverage.residencyCalculationBasis.includes('unresolved'));
 model.residencyPolicy.calculatedMinimumInstitutionCUs=4;assert.equal(Planner.institutionResidencyMinimum(model),null);assert(Planner.generate(model,{providers:['Sophia'],optimizationNodeBudget:0}).validation.errors.some(error=>error.code==='institution_residency_policy'));
});

function aiEngineeringFixture(){
 const model=fixture(),scope={programId:244,programCode:'BSAIE',catalogYear:'202607'};
 const handbook={id:'wgu-undergraduate-residency-policy-23797-20260918',kind:'university',url:'https://cm.wgu.edu/t5/WGU-Student-Policy-Handbook/2-1-11-Residency-Requirements-and-Credentialing/ta-p/23797'};
 const guide={id:'source-guide',kind:'university',scope,capture:'content/source-captures/guide.txt',url:'https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=244'};
 const catalog={id:'source-capstone',kind:'university',scope,capture:'content/source-captures/catalog.txt',sha256:'a'.repeat(64),url:'https://www.wgu.edu/content/dam/wgu-65-assets/western-governors/documents/institutional-catalog/2026/catalog.pdf'};
 const core=model.requirements[0];core.credits=118;core.options[0].credits=118;core.options.pop();
 const capstone=model.requirements.at(-1);
 Object.assign(capstone,{id:'bsaie-applied-ai-engineering',code:'E090',title:'Applied AI Engineering',category:'capstone',credits:3,institutionalOnly:false,sourceIds:[guide.id,catalog.id]});
 Object.assign(capstone.options[0],{code:'E090',title:capstone.title,credits:3,sourceIds:[catalog.id]});
 Object.assign(model,{id:'curriculum-wgu-bs-ai-engineering-reviewed',school:'Western Governors University',level:'bachelor',catalog:'202607',totalCredits:121,
  curriculumReview:{programId:244,programCode:'BSAIE',catalog:'202607'},requirements:[core,capstone],sources:[...model.sources,handbook,guide,catalog]});
 Object.assign(model.residencyPolicy,{creditScope:'active-program',creditSystem:'competency-unit',capstoneTreatment:'complete-at-wgu-in-this-plan',
  capstoneRequirementIds:[capstone.id],capstoneCredits:3,sourceIds:[handbook.id,guide.id,catalog.id],interpretationStatus:'verified-additional-capstone',
  calculatedMinimumInstitutionCUs:33.25,conservativeSufficientCondition:{minimumNonCapstoneInstitutionCUs:30.25,basisCredits:121}});
 return {model,capstone};
}

test('the exact AI Engineering baseline plans E090 at WGU and holds personal outside capstone credit for residency confirmation',()=>{
 const {model,capstone}=aiEngineeringFixture();
 assert.deepEqual(Catalog.validateModel(model,{id:model.id,school:model.school}),model);
 const plan=Planner.generate(model,{providers:[]});
 assert.equal(plan.readiness,'review-ready');
 assert.equal(Planner.institutionResidencyMinimum(model),33.25);
 assert.equal(plan.rows.find(row=>row.requirementId===capstone.id).placementReason,'reserved-university');
 const withTransfer=Planner.generate(model,{completed:[{requirementId:capstone.id,status:'confirmed',sourceProvider:'Community college',code:'AIE400'}]});
 assert.equal(withTransfer.totals.external,3);
 assert.equal(withTransfer.validation.academicCountsValid,true);
 assert.equal(withTransfer.validation.policyChecksComplete,false);
 assert(withTransfer.validation.errors.some(issue=>issue.code==='institution_residency_policy'&&issue.owner==='student'&&issue.requirementId===capstone.id));
 assert(!withTransfer.validation.errors.some(issue=>issue.code==='institution_only'));
});

test('the scoped AI Engineering capstone treatment cannot apply without the exact degree, sources and WGU row',()=>{
 for(const mutate of [
  model=>model.id='another-model',
  model=>model.catalog='202702',
  model=>model.curriculumReview.programId=270,
  model=>model.residencyPolicy.sourceIds.pop(),
  model=>model.sources.find(source=>source.id==='source-guide').scope={...model.curriculumReview,programId:270},
  model=>model.requirements.at(-1).sourceIds.pop(),
  model=>{const options=model.requirements.at(-1).options;options.push({...options[0],id:'outside-e090',provider:'Sophia',code:'SOPH-1000'});},
  model=>model.residencyPolicy.calculatedMinimumInstitutionCUs=30.25
 ]){
  const {model}=aiEngineeringFixture();mutate(model);
  assert.equal(Planner.institutionResidencyMinimum(model),null);
  assert.throws(()=>Catalog.validateModel(model,{id:model.id,school:model.school}),/exact reviewed capstone plan/);
 }
});
