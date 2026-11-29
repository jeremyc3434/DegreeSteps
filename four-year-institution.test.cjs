const test = require('node:test');
const assert = require('node:assert/strict');
const Planner = require('./dist/planner.js');
const Sheet = require('./dist/sheet-state.js');
const clone = value => JSON.parse(JSON.stringify(value));
const settings = {priority:'transfer',providers:['Sophia','ASU Universal Learner'],universityRate:300,providerMonths:{Sophia:1}};

function issuer(overrides = {}) {
  return {name:'Arizona State University',type:'four-year',accreditation:'accredited',reviewStatus:'reviewed',sourceIds:['issuer'],...overrides};
}
function fixture({asu = false, count = 40, minimum = 48, residency = 30} = {}) {
  const requirements = Array.from({length:count},(_,i) => ({id:'r'+i,code:'R'+i,title:'Course '+i,credits:3,category:'major',upper:false,options:[
    {id:'u'+i,provider:'University',code:'R'+i,title:'Campus '+i,credits:3,creditSystem:'semester',upper:false,creditOrigin:'institutional',sourceIds:['catalog'],evidence:'published'},
    {id:'s'+i,provider:'Sophia',code:'S'+i,title:'Alternative '+i,receivingCode:'R'+i,credits:3,creditSystem:'semester',sourceCredits:3,sourceCreditSystem:'semester',upper:false,sourceUpper:false,creditOrigin:'alternative',sourceIds:['mapping'],evidence:'published'},
    ...(asu && i < 6 ? [{id:'a'+i,provider:'ASU Universal Learner',code:'A'+i,title:'Institutional '+i,receivingCode:'R'+i,credits:3,creditSystem:'semester',sourceCredits:3,sourceCreditSystem:'semester',upper:false,sourceUpper:false,creditOrigin:'institutional',sourceInstitution:issuer(),sourceIds:['mapping'],evidence:'published'}] : [])
  ]}));
  return {id:'four-year-fixture',school:'Receiving university',title:'Synthetic degree',catalog:'2026',format:'Campus',totalCredits:count*3,creditSystem:'semester',institutionMinCredits:residency,majorMinInstitutionCredits:0,upperMinCredits:0,
    fourYearInstitutionMinCredits:minimum,fourYearInstitutionMinimumIncludesReceivingInstitution:true,
    policyEvidence:{fourYearInstitutionMinCredits:{value:minimum,creditSystem:'semester',sourceIds:['catalog']}},
    sources:[{id:'catalog',kind:'university',url:'https://example.edu/catalog'},{id:'issuer',kind:'university',url:'https://catalog.asu.edu/accreditation'},{id:'mapping',kind:'university',url:'https://example.edu/transfer'}],requirements,unresolved:[]};
}
function noRule(model) {
  const copy = clone(model);
  delete copy.fourYearInstitutionMinCredits;
  return copy;
}
const institutionalOptions = model => model.requirements.flatMap(req => req.options.filter(option => option.provider === 'ASU Universal Learner'));
const providerCredits = (plan,provider) => plan.rows.filter(row => row.option?.provider === provider).reduce((total,row) => total+row.credits,0);
const error = (validation,code) => validation.errors.some(issue => issue.code === code);

test('unflagged models keep the original output and thirty-credit residency behavior', () => {
  const model=noRule(fixture()), withoutMetadata=clone(model);
  delete withoutMetadata.policyEvidence;delete withoutMetadata.fourYearInstitutionMinimumIncludesReceivingInstitution;
  const plan=Planner.generate(model,settings);
  assert.deepEqual(plan,Planner.generate(withoutMetadata,settings));
  assert.equal(plan.totals.institutional,30);assert.equal(plan.totals.external,90);
  assert.equal(Object.hasOwn(plan.totals,'fourYearInstitutional'),false);
  assert.equal(plan.validation.valid,true);
});

test('the optional minimum reserves forty-eight campus credits without qualifying transfer sources', () => {
  const plan=Planner.generate(fixture(),settings);
  assert.equal(plan.totals.institutional,48);assert.equal(plan.totals.external,72);
  assert.equal(plan.totals.fourYearInstitutional,48);assert.equal(plan.validation.valid,true);
  assert.equal(plan.optimization.optimalityProven,true);
});

test('validator rejects a ninety-Sophia plus thirty-campus ledger under a forty-eight-credit rule', () => {
  const model=fixture(), plan=Planner.generate(noRule(model),settings);
  const validation=Planner.validate(model,plan);
  assert.equal(validation.academicCountsValid,false);
  assert(error(validation,'four_year_institution_minimum'));
  assert.equal(plan.totals.institutional,30);assert.equal(plan.totals.alternative,90);
});

test('eighteen lower-division ASU institutional credits combine with thirty campus credits', () => {
  const plan=Planner.generate(fixture({asu:true}),settings);
  assert.equal(providerCredits(plan,'ASU Universal Learner'),18);
  assert.equal(providerCredits(plan,'Sophia'),72);assert.equal(plan.totals.institutional,30);
  assert.equal(plan.totals.upper,0);assert.equal(plan.totals.fourYearInstitutional,48);
  assert.equal(plan.validation.valid,true);
});

test('university evidence accepts the repository kind marker or its type alias', () => {
  const model=fixture({asu:true});
  for(const source of model.sources){source.type=source.kind;delete source.kind;}
  const plan=Planner.generate(model,settings);
  assert.equal(plan.totals.institutional,30);assert.equal(plan.validation.valid,true);
});

for(const [label,change] of [
  ['two-year issuer despite source and receiving upper levels',option=>{option.sourceInstitution.type='two-year';option.sourceUpper=true;option.upper=true;}],
  ['unknown issuer type',option=>delete option.sourceInstitution.type],
  ['generic institutional origin and provider name',option=>delete option.sourceInstitution],
  ['unreviewed issuer classification',option=>delete option.sourceInstitution.reviewStatus],
  ['unverified accreditation',option=>delete option.sourceInstitution.accreditation],
  ['missing issuer evidence',option=>option.sourceInstitution.sourceIds=['missing']],
  ['unknown original source amount',option=>option.sourceCreditStatus='unknown'],
  ['missing original source amount',option=>delete option.sourceCredits],
  ['receiving award larger than original coursework',option=>option.sourceCredits=2],
  ['missing original source units',option=>delete option.sourceCreditSystem],
  ['source units requiring an unsupported conversion',option=>{option.sourceCreditSystem='quarter';option.sourceCredits=4.5;}],
  ['bundle ceiling larger than original coursework',option=>{option.bundleId='over-award';option.bundleCredits=6;}],
  ['noninstitutional original credit',option=>option.creditOrigin='ace']
]) test(label+' cannot satisfy the floor',()=>{
  const model=fixture({asu:true});institutionalOptions(model).forEach(change);
  const plan=Planner.generate(model,settings);
  assert.equal(plan.totals.institutional,48);assert.equal(plan.totals.fourYearInstitutional,48);
  assert.equal(plan.validation.academicCountsValid,true);
});

test('Sophia cannot become four-year institutional credit through upper levels or issuer labels',()=>{
  const model=fixture();
  model.requirements.forEach(req=>Object.assign(req.options[1],{creditOrigin:'institutional',sourceUpper:true,upper:true,sourceInstitution:issuer()}));
  const plan=Planner.generate(model,settings);
  assert.equal(plan.totals.institutional,48);assert.equal(plan.totals.fourYearInstitutional,48);
});

test('issuer citations must identify university evidence with a usable HTTPS URL',()=>{
  for(const mutate of [source=>source.kind='provider',source=>source.url='http://catalog.asu.edu/accreditation',source=>source.url='https://name:secret@catalog.asu.edu/accreditation']){
    const model=fixture({asu:true});mutate(model.sources.find(source=>source.id==='issuer'));
    const plan=Planner.generate(model,settings);
    assert.equal(plan.totals.institutional,48);assert.equal(plan.validation.academicCountsValid,true);
  }
});

test('invalid or unbound four-year policies fail closed, including at zero search budget',()=>{
  for(const mutate of [
    model=>delete model.policyEvidence,
    model=>model.fourYearInstitutionMinCredits=null,
    model=>model.fourYearInstitutionMinCredits='48',
    model=>model.fourYearInstitutionMinCredits=121,
    model=>model.policyEvidence.fourYearInstitutionMinCredits.value=30,
    model=>model.policyEvidence.fourYearInstitutionMinCredits.creditSystem='quarter',
    model=>model.policyEvidence.fourYearInstitutionMinCredits.sourceIds=['missing'],
    model=>model.sources.find(source=>source.id==='catalog').kind='provider',
    model=>model.fourYearInstitutionMinimumIncludesReceivingInstitution='true',
    model=>model.fourYearInstitutionMinimumIncludesTiffin=false
  ]){
    const model=fixture();mutate(model);
    const plan=Planner.generate(model,{...settings,optimizationNodeBudget:0});
    assert.equal(plan.validation.valid,false);assert.equal(plan.validation.policyChecksComplete,false);
    assert(error(plan.validation,'four_year_institution_policy'));
    assert.equal(plan.optimization.optimalityProven,false);
  }
});

test('receiving-school inclusion supports the legacy alias and an explicit external-only floor',()=>{
  const legacy=fixture();delete legacy.fourYearInstitutionMinimumIncludesReceivingInstitution;
  legacy.fourYearInstitutionMinimumIncludesTiffin=true;
  assert.equal(Planner.generate(legacy,settings).totals.institutional,48);
  const externalOnly=fixture({asu:true,minimum:18});externalOnly.fourYearInstitutionMinimumIncludesReceivingInstitution=false;
  const plan=Planner.generate(externalOnly,settings);
  assert.equal(plan.totals.fourYearInstitutional,18);assert.equal(plan.totals.institutional,30);
  assert.equal(plan.validation.valid,true);
});

test('qualifying ASU credits cannot fill in a missing receiving-school policy decision',()=>{
  const model=fixture({asu:true,minimum:18});
  delete model.fourYearInstitutionMinimumIncludesReceivingInstitution;
  const proposed=Planner.generate(noRule(model),settings);
  const validation=Planner.validate(model,proposed);
  assert.equal(validation.valid,false);assert.equal(validation.policyChecksComplete,false);
  assert(error(validation,'four_year_institution_policy'));
  for(const optimizationNodeBudget of [0,1,12000]){
    const plan=Planner.generate(model,{...settings,optimizationNodeBudget});
    assert.equal(plan.validation.valid,false);assert.equal(plan.validation.policyChecksComplete,false);
    assert(error(plan.validation,'four_year_institution_policy'));
  }
});

test('manual college labels and unknown prior records never establish original issuer eligibility',()=>{
  const model=fixture(), completed=model.requirements.slice(0,30).map(req=>({requirementId:req.id,status:'confirmed',sourceProvider:'Four-year college',code:'OLD-'+req.id}));
  const plan=Planner.generate(model,{...settings,completed});
  assert.equal(plan.totals.institutional,30);assert.equal(plan.totals.fourYearInstitutional,30);
  assert(error(plan.validation,'four_year_institution_minimum'));
});

test('a source course cannot satisfy multiple four-year allocations without a reviewed bundle',()=>{
  const model=fixture({asu:true});institutionalOptions(model).forEach(option=>option.code='SAME-ASU-SOURCE');
  const plan=Planner.generate(model,settings);
  assert.equal(providerCredits(plan,'ASU Universal Learner'),3);
  assert.equal(plan.totals.institutional,45);assert.equal(plan.totals.fourYearInstitutional,48);
  assert.equal(plan.validation.academicCountsValid,true);
});

test('issuer metadata is cloned and canonical validation rejects altered or forged classifications',()=>{
  const model=fixture({asu:true}), plan=Planner.generate(model,settings);
  const row=plan.rows.find(row=>row.option?.provider==='ASU Universal Learner');
  row.option.sourceInstitution.type='two-year';row.option.sourceInstitution.sourceIds.push('forged');
  assert.equal(institutionalOptions(model)[0].sourceInstitution.type,'four-year');
  assert.deepEqual(institutionalOptions(model)[0].sourceInstitution.sourceIds,['issuer']);
  assert(error(Planner.validate(model,plan),'mapping_tampered'));
  const menuOption=Planner.availableOptions(model,'r0',settings).find(option=>option.provider==='ASU Universal Learner');
  menuOption.sourceInstitution.type='two-year';
  assert.equal(institutionalOptions(model)[0].sourceInstitution.type,'four-year');
  const other=fixture(), forged=Planner.generate(noRule(other),settings);
  forged.rows.filter(row=>row.option?.provider==='Sophia').forEach(row=>row.option.sourceInstitution=issuer());
  const validation=Planner.validate(other,forged);
  assert(error(validation,'mapping_tampered'));assert(error(validation,'four_year_institution_minimum'));
});

test('sheet progress rejects forged issuer metadata instead of saving it as reviewed progress',()=>{
  const model=fixture({asu:true}), req=model.requirements[0], option=req.options.find(option=>option.provider==='ASU Universal Learner');
  const forged=clone(option);forged.sourceInstitution.type='two-year';
  assert.throws(()=>Sheet.recordProgress({learning:[]},model,req,forged,'in-progress'),/issuing institution/);
  assert.equal(Sheet.recordProgress({learning:[]},model,req,option,'in-progress').learning.length,1);
});

test('saved issuer metadata remains valid when JSON object keys return in a different order',()=>{
  const model=fixture({asu:true}),req=model.requirements[0],option=req.options.find(option=>option.provider==='ASU Universal Learner');
  const restored=clone(option);restored.sourceInstitution=Object.fromEntries(Object.entries(restored.sourceInstitution).reverse());
  const next=Sheet.recordProgress({learning:[]},model,req,restored,'in-progress');
  assert.equal(next.learning.length,1);
  const plan=Planner.generate(model,settings),row=plan.rows.find(row=>row.option?.provider==='ASU Universal Learner');
  assert(row);row.option.sourceInstitution=Object.fromEntries(Object.entries(row.option.sourceInstitution).reverse());
  assert.equal(Planner.validate(model,plan).valid,true);
});

test('node-budget fallback preserves the floor or reports the pinned conflict',()=>{
  for(const asu of [false,true])for(const optimizationNodeBudget of [0,1]){
    const plan=Planner.generate(fixture({asu}),{...settings,optimizationNodeBudget});
    assert.equal(plan.validation.academicCountsValid,true);assert(plan.totals.fourYearInstitutional>=48);
    assert.equal(plan.optimization.optimalityProven,false);
    assert(plan.optimization.statesVisited<=optimizationNodeBudget);
  }
  const model=fixture(), optionSelections=Object.fromEntries(model.requirements.map((req,i)=>[req.id,(i<30?'s':'u')+i]));
  const invalid=Planner.generate(model,{...settings,optionSelections,optimizationNodeBudget:0});
  assert(error(invalid.validation,'four_year_institution_minimum'));
  assert.equal(invalid.validation.academicCountsValid,false);assert.equal(invalid.totals.institutional,30);
});

test('four-year search state coexists with upper-group constraints and mixed qualifying menus',()=>{
  const model=fixture({asu:true,count:6,minimum:9,residency:3});
  model.upperMinCredits=3;model.upperGroupMinimums=[{group:'advanced',credits:3}];
  model.requirements[0].subgroup='advanced';
  model.requirements[0].options.forEach(option=>option.upper=option.provider==='University');
  // Receiving upper-level credit must stay at the campus, while two distinct
  // lower-level ASU courses can satisfy the rest of the independent source floor.
  const plan=Planner.generate(model,{...settings,optimizationNodeBudget:100000});
  assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.totals.institutional,3);
  assert.equal(plan.rows[0].option.provider,'University');assert(plan.totals.fourYearInstitutional>=9);
  assert.equal(plan.optimization.optimalityProven,true);
});

test('a scarce qualifying source produces the independent exhaustive transfer optimum',()=>{
  const model=fixture({asu:true,count:4,minimum:9,residency:3});
  model.requirements.slice(1).forEach(req=>req.options=req.options.filter(option=>option.provider!=='ASU Universal Learner'));
  // Independently enumerate the four tiny menus. Classification here follows
  // fixture construction, not the Planner classifier or its pruning state.
  let bestExternal=-1;
  function enumerate(index,university,asu,external){
    if(index===model.requirements.length){
      if(university>=3 && university+asu>=9)bestExternal=Math.max(bestExternal,external);
      return;
    }
    enumerate(index+1,university+3,asu,external);
    enumerate(index+1,university,asu,external+3);
    if(index===0)enumerate(index+1,university,asu+3,external+3);
  }
  enumerate(0,0,0,0);assert.equal(bestExternal,6);
  const plan=Planner.generate(model,{...settings,optimizationNodeBudget:100000});
  assert.equal(plan.totals.external,bestExternal);assert.equal(plan.totals.institutional,6);
  assert.equal(providerCredits(plan,'ASU Universal Learner'),3);
  assert.equal(plan.totals.fourYearInstitutional,9);assert.equal(plan.optimization.optimalityProven,true);
  assert.equal(plan.validation.academicCountsValid,true);
});
