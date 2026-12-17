const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const document=require('./content/curricula/liberty-online-expansion.json'),facts=require('./content/curricula/snapshots/liberty/healthcare-administration-online-2026-2027-reviewed.json');
const model=document.models[0],row=(value,code)=>value.requirements.find(req=>req.code===code);
test('reviewed healthcare ledger preserves the published 2026–27 total and a conservative no-overlap allocation',()=>{
 assert.equal(document.models.length,1);assert.equal(model.id,'curriculum-liberty-healthcare-administration-bs-online');assert.equal(model.catalogYear,'2026-2027');assert.equal(model.totalCredits,facts.published.totalCredits);assert.equal(model.requirements.reduce((sum,req)=>sum+req.credits,0),120);
 assert.equal(model.requirements.filter(req=>req.category==='general').reduce((sum,req)=>sum+req.credits,0),42);assert.equal(model.requirements.filter(req=>req.group==='major-foundations').reduce((sum,req)=>sum+req.credits,0),9);assert.equal(model.requirements.filter(req=>req.group==='major-core').reduce((sum,req)=>sum+req.credits,0),57);assert.equal(model.requirements.filter(req=>req.category==='electives').reduce((sum,req)=>sum+req.credits,0),12);
 assert.deepEqual(facts.published.freeElectiveCredits,[12,24]);assert.equal(new Set(model.requirements.map(req=>req.id)).size,model.requirements.length);assert.equal(model.requirements.filter(req=>req.code==='BUSI 201').length,1);assert.equal(model.requirements.filter(req=>req.code==='ECON 213').length,1);
 assert.equal(row(model,'UNIV 104').credits,3);assert.equal(row(model,'UNIV 104').institutionalOnly,undefined);assert.equal(model.univ104Scenario.zeroCreditCaseRequiresIndividualConfirmation,true);assert.equal(row(model,'RLGN 104').credits,4);assert.equal(row(model,'THEO 104').credits,4);assert.equal(model.transferWaiverVariant,undefined);assert.equal(model.completeExecutablePathway,false);
});
test('reviewed healthcare rules use the full 66-credit major basis and the published upper-major grade scope',()=>{
 assert.equal(model.majorInstitutionFraction,.25);assert.equal(model.majorResidencyBasisCredits,66);assert.equal(model.institutionMinCredits,30);assert.equal(model.externalMaxCredits,90);assert.equal(model.upperMinCredits,30);
 for(const code of ['BUSI 201','BUSI 230','BUSI 240','ACCT 211','ACCT 212','ECON 213','MATH 121'])assert.equal(row(model,code).minimumGrade,undefined,code+' has no invented upper-major C restriction');
 for(const code of ['BUSI 302','BUSI 494','HLTH 349','HLTH 485','HLTH 491','INFO 305','INFO 320'])assert.equal(row(model,code).minimumGrade,'C');
 assert.equal(model.requirements.filter(req=>req.category==='major'&&req.upper).reduce((sum,req)=>sum+req.credits,0),48);assert.equal(document.routes[0].parentId,'liberty-catalog-cf514fa45da62116');assert.deepEqual(document.routes[0].modalities,['online']);assert(!document.routes[0].goals.includes('health-professional'));
 const ids=new Set(model.sources.map(source=>source.id));for(const req of model.requirements)assert(req.sourceIds.every(id=>ids.has(id)));assert(model.sources.some(source=>source.url===facts.sourceUrl&&source.checked==='2026-11-16'));assert(model.sources.some(source=>source.checked==='2026-11-10'));
});
test('compiled healthcare plan accounts for every credit and enforces residency with or without the LES route',()=>{
 const Planner=require('./dist/planner.js'),Catalog=require('./dist/program-catalog.js');
 const pack=JSON.parse(fs.readFileSync('./dist/data/curricula/liberty-online-expansion.json')),compiled=pack.models.find(item=>item.id===model.id),registry=require('./dist/data/curriculum-registry.json'),entry=registry.models.find(item=>item.id===model.id);
 assert(entry);Catalog.validateModel(compiled,entry);assert.equal(compiled.requirements.reduce((sum,req)=>sum+req.credits,0),120);assert.equal(compiled.requirements.filter(req=>req.category==='electives').reduce((sum,req)=>sum+req.credits,0),12);assert.equal(compiled.requirements.some(req=>req.researchGap),false);
 const external=compiled.requirements.flatMap(req=>req.options.filter(option=>option.provider!=='University'));assert(external.length>0,'Current receiving-course evidence should supply accelerated choices');assert(external.every(option=>option.evidence==='conditional'||option.evidence==='published'));
 const plan=Planner.generate(compiled,{providers:['Sophia','Study.com','StraighterLine','CLEP'],allowConditional:true,priority:'transfer'});assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.totals.accounted,120);assert(plan.totals.external<=90);assert(plan.totals.institutional>=30);assert(plan.totals.majorInstitutional>=16.5);assert(plan.totals.upper>=30);assert.equal(plan.totals.confirmed,0);
 const reviewed=Planner.generate(compiled,{providers:compiled.defaultProviders,allowConditional:false,priority:'transfer',optionSelections:compiled.reviewedBaselineChoices.optionSelections,optimizationNodeBudget:0});
 const prefix='liberty-cli-placements-2026-12-13-healthcare-administration-bs-online';
 assert.deepEqual([reviewed.totals.external,reviewed.totals.institutional,reviewed.totals.accounted,reviewed.totals.confirmed],[81,39,120,0]);
 assert.equal(reviewed.validation.academicCountsValid,true);
 assert.equal(reviewed.rows.find(r=>r.requirementId==='theo-104').option.id,prefix+'-les-the101');
 const balance=reviewed.rows.find(r=>r.requirementId===prefix+'-balance');
 assert.deepEqual([balance.option.id,balance.option.code,balance.credits],[prefix+'-inft151','INFT 151',1]);
 assert.equal(plan.rows.find(r=>r.requirementId===prefix+'-balance').credits,0);
 const noConditional=Planner.generate(compiled,{providers:['Sophia','Study.com','StraighterLine','CLEP'],allowConditional:false});assert(!noConditional.rows.some(req=>req.option?.evidence==='conditional'));assert.equal(noConditional.totals.confirmed,0);
});
