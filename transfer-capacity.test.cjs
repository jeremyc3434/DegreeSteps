const test=require('node:test');
const assert=require('node:assert/strict');
const Capacity=require('./dist/transfer-capacity.js');
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(count=40){
 const source={id:'map',kind:'university',url:'https://college.example/transfer-map'};
 const requirements=Array.from({length:count},(_,i)=>({id:'r'+i,code:'R'+i,title:'Requirement '+i,credits:3,category:'general',upper:false,options:[{id:'s'+i,provider:'Sophia',code:'S'+i,receivingCode:'R'+i,title:'Course '+i,credits:3,creditSystem:'semester',creditOrigin:'alternative',upper:false,evidence:'published',sourceIds:['map'],sourceCredits:3,sourceCreditSystem:'semester',sourceCreditStatus:'verified'}]}));
 const program={id:'demo',creditSystem:'semester',totalCredits:count*3,externalMaxCredits:90,institutionMinCredits:30,alternativeMaxCredits:90,upperMinCredits:0,majorMinInstitutionCredits:0,requirements,sources:[source]};
 const row=(i,status='planned',changes={})=>({requirementId:'r'+i,credits:3,status,option:{...clone(requirements[i].options[0]),...changes}});
 return{program,row};
}
test('live budget separates school-accepted, planned and pending credits without using mapped-course coverage',()=>{
 const {program,row}=fixture();const rows=[...Array.from({length:20},(_,i)=>row(i,'confirmed')),...Array.from({length:6},(_,i)=>row(20+i))];
 const result=Capacity.evaluate({program,plan:{rows,coverage:{sourceCeiling:2,unmappedToCeiling:99}}});
 assert.equal(result.acceptedCredits,60);assert.equal(result.plannedCredits,18);assert.equal(result.remainingCapacity,12);
 assert.equal(result.transferLimit,90);assert.equal(result.university.remainingMinimum,30);assert.equal(result.evidence,'planning-capacity-not-an-award');
 const pending=Capacity.evaluate({program,plan:{rows:[...rows,row(26,'reported')]}});assert.equal(pending.reportedCredits,3);assert.equal(pending.remainingCapacity,9);assert.equal(pending.acceptedCredits,60);
});
test('finishing a course is not evidence that the university accepted it',()=>{
 const {program,row}=fixture();const result=Capacity.evaluate({program,plan:{rows:[{...row(0),plannedLearningStatus:'completed',learningStatus:'done'}]}});
 assert.equal(result.acceptedCredits,0);assert.equal(result.plannedCredits,3);assert.equal(result.remainingCapacity,87);
});
test('missing cap or residency stays unknown; private policy scenarios show math without becoming verified facts',()=>{
 const {program}=fixture();delete program.externalMaxCredits;delete program.institutionMinCredits;
 const unknown=Capacity.evaluate({program});assert.equal(unknown.remainingCapacity,null);assert.equal(unknown.verifiedPolicy,false);
 const assumed=Capacity.evaluate({program,input:{policyScenario:{externalMaxCredits:90,institutionMinCredits:30}}});assert.equal(assumed.remainingCapacity,90);assert.equal(assumed.policyBasis,'student-provided');assert.equal(assumed.verifiedPolicy,false);assert.deepEqual(assumed.eligibleOpenRequirementIds,[]);
 assert.equal(Object.hasOwn(program,'externalMaxCredits'),false);
});
test('unknown major or upper rules do not erase known numeric cap headroom or establish degree fit',()=>{
 const {program,row}=fixture();delete program.upperMinCredits;delete program.majorMinInstitutionCredits;program.policyReview=[{field:'majorMinInstitutionCredits',status:'unverified'}];
 const result=Capacity.evaluate({program,plan:{rows:[row(0)]}});assert.equal(result.remainingCapacity,87);assert.equal(result.constraints.major.status,'unknown');assert.equal(result.fitAssessmentComplete,false);assert.deepEqual(result.eligibleOpenRequirementIds,[]);
});
test('explicit unresolved policies override numeric values in either array or keyed review format',()=>{
 const {program}=fixture();program.policyReview={externalMaxCredits:{status:'unverified'}};
 const result=Capacity.evaluate({program});assert.equal(result.remainingCapacity,null);assert.ok(result.unknowns.some(item=>item.field==='externalMaxCredits'));
 program.policyReview={residencyPolicy:{status:'unverified'}};const residency=Capacity.evaluate({program});assert.equal(residency.remainingCapacity,null);assert.ok(residency.unknowns.some(item=>item.field==='residencyPolicy'));
});
test('an exhausted alternative cap prevents another Sophia recommendation while overall transfer room remains',()=>{
 const {program,row}=fixture();program.alternativeMaxCredits=60;const rows=Array.from({length:20},(_,i)=>row(i,'confirmed'));
 const result=Capacity.evaluate({program,plan:{rows}});assert.equal(result.remainingCapacity,30);assert.equal(result.alternative.remaining,0);assert.ok(result.documentedOptionRequirementIds.includes('r20'));assert.ok(!result.eligibleOpenRequirementIds.includes('r20'));
 const disguised=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',{creditOrigin:'institutional',sourceInstitution:{reviewStatus:'reviewed',type:'four-year'}})]}});assert.equal(disguised.alternative.accepted,3);
});
test('multiple distinct courses can fill one requirement block, while over-allocation remains invalid',()=>{
 const {program,row}=fixture();program.requirements[0].credits=6;program.totalCredits=123;delete program.requirements[0].code;
 const first=row(0,'confirmed',{receivingCode:'GEN 101'}),second={...row(0),option:{...row(0).option,id:'second',code:'OTHER',receivingCode:'GEN 102'}};
 const result=Capacity.evaluate({program,plan:{rows:[first,second]}});assert.equal(result.acceptedCredits,3);assert.equal(result.plannedCredits,3);assert.equal(result.remainingCapacity,84);
 const bad=Capacity.evaluate({program,plan:{rows:[first,second,{...second,option:{...second.option,code:'THIRD',receivingCode:'GEN 103'}}]}});assert.equal(bad.remainingCapacity,null);assert.ok(bad.warnings.some(item=>item.code==='credit-quantity-or-units'));
});
test('duplicate sources and provider aliases do not consume the same credits twice or offer a trustworthy budget',()=>{
 const {program,row}=fixture();const duplicate=row(1,'planned',{provider:'Sophia Learning',code:'S0'});
 const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed'),duplicate]}});assert.equal(result.acceptedCredits,3);assert.equal(result.plannedCredits,0);assert.equal(result.remainingCapacity,null);assert.ok(result.warnings.some(item=>item.code==='duplicate-source'));
});
test('different provider course codes sharing an original-course alias cannot create extra credit',()=>{
 const {program,row}=fixture();const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',{code:'FIRST',codeAliases:['SOPH-0099']}),row(1,'planned',{code:'SECOND',codeAliases:['SOPH-0099']})]}});
 assert.equal(result.acceptedCredits,3);assert.equal(result.plannedCredits,0);assert.equal(result.remainingCapacity,null);assert.ok(result.warnings.some(item=>item.code==='duplicate-source'));
});
test('an uncoded real catalog course uses its stable catalog identifier without inventing a provider code',()=>{
 const {program,row}=fixture();const uncoded={code:'',catalogCourseId:'real-catalog-entry'};
 const result=Capacity.evaluate({program,plan:{rows:[row(0,'planned',uncoded)]}});assert.equal(result.plannedCredits,3);assert.equal(result.remainingCapacity,87);
 const duplicate=Capacity.evaluate({program,plan:{rows:[row(0,'planned',uncoded),row(1,'planned',uncoded)]}});assert.equal(duplicate.plannedCredits,3);assert.equal(duplicate.remainingCapacity,null);assert.ok(duplicate.warnings.some(item=>item.code==='duplicate-source'));
});
test('distinct source courses cannot both award the same nonrepeatable receiving-school course',()=>{
 const {program,row}=fixture();const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed'),row(1,'planned',{receivingCode:'R0'})]}});
 assert.equal(result.acceptedCredits,3);assert.equal(result.plannedCredits,0);assert.equal(result.remainingCapacity,null);assert.ok(result.warnings.some(item=>item.code==='duplicate-receiving-course'));
});
test('an explicit six-credit source bundle may allocate two distinct three-credit awards exactly once',()=>{
 const {program,row}=fixture();const common={code:'SIX',sourceCredits:6,bundleId:'six',bundleCredits:6};
 const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',common),row(1,'confirmed',common)]}});assert.equal(result.acceptedCredits,6);assert.equal(result.remainingCapacity,84);assert.ok(!result.warnings.some(item=>item.code==='duplicate-source'));
 const excess=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',common),row(1,'confirmed',common),row(2,'confirmed',common)]}});assert.equal(excess.remainingCapacity,null);assert.equal(excess.acceptedCredits,6);
});
test('unknown source origin reserves against the alternative limit and never proves institutional status',()=>{
 const {program,row}=fixture();const result=Capacity.evaluate({program,plan:{rows:[row(0,'reported',{provider:'Prior learning',creditOrigin:undefined})]}});
 assert.equal(result.reportedCredits,3);assert.equal(result.alternative.reported,3);assert.equal(result.unclassifiedCredits,3);assert.equal(result.fitAssessmentComplete,false);
});
test('real inventory institutional-transfer placements do not become alternative credit merely because four-year proof is absent',()=>{
 const Guide=require('./dist/guide-engine.js'),Planner=require('./dist/planner.js'),{program}=fixture();
 const learning={id:'college-record',provider:'University',institution:'Original College',sourceProgramId:'original-degree',title:'College Writing',code:'ENG100',credits:3,creditSystem:'semester',status:'earned',completedOn:'2020-01-01',evaluations:[{programId:program.id,requirementId:'r0',status:'confirmed'}]};
 const completed=Guide.matchInventory(program,[learning]).completed;assert.equal(completed[0].sourceProvider,'Institutional transfer');
 const plan=Planner.generate(program,{completed,providers:[]});assert.equal(plan.rows[0].option.sourceInstitution,undefined);
 const result=Capacity.evaluate({program,plan});assert.equal(result.acceptedCredits,3);assert.equal(result.alternative.accepted,0);assert.equal(result.unclassifiedCredits,0);assert.equal(result.university.accepted,0);assert.equal(result.constraints.fourYear.assignedCredits,0);
});
test('institutional source type and independently reviewed four-year issuer eligibility remain separate',()=>{
 const {program,row}=fixture();program.fourYearInstitutionMinCredits=48;program.fourYearInstitutionMinimumIncludesReceivingInstitution=true;program.policyEvidence={fourYearInstitutionMinCredits:{value:48,creditSystem:'semester',sourceIds:['map']}};
 for(const source of [{provider:'ASU Universal Learner',creditOrigin:'institutional'},{provider:'Community college',creditOrigin:undefined},{provider:'Four-year college',creditOrigin:undefined}]){
  const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',source)]}});assert.equal(result.acceptedCredits,3);assert.equal(result.alternative.accepted,0);assert.equal(result.constraints.fourYear.assignedCredits,0,'a provider label or original institutional classification does not prove the four-year floor');
 }
 const unknown=Capacity.evaluate({program,plan:{rows:[{...row(0,'confirmed',{provider:'College',creditOrigin:'institutional'}),unknownProvenance:true}]}});assert.equal(unknown.alternative.accepted,3);assert.equal(unknown.unclassifiedCredits,3);
});
test('known alternative provider aliases cannot escape the alternative ceiling through an institutional label',()=>{
 const {program,row}=fixture();
 for(const name of ['sophia learning','studycom','clep','saylor academy','straighterline','UPI Study','university pathways international','Christian Leadership Institute','CLI']){
  const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',{provider:name,creditOrigin:'institutional'})]}});assert.equal(result.alternative.accepted,3,name);
 }
});
test('residency reduces the school ceiling; over-capacity stays visible as a negative number',()=>{
 const {program,row}=fixture();program.institutionMinCredits=48;
 const rows=Array.from({length:25},(_,i)=>row(i,'confirmed'));const result=Capacity.evaluate({program,plan:{rows}});
 assert.equal(result.transferLimit,72);assert.equal(result.remainingCapacity,-3);assert.equal(result.overCapacityCredits,3);assert.ok(result.warnings.some(item=>item.code==='transfer-cap-exceeded'));
});
test('upper and major rules can rule out a specific match without pretending all numeric headroom is usable',()=>{
 const {program}=fixture();program.upperMinCredits=30;program.majorMinInstitutionCredits=18;
 program.requirements.slice(0,10).forEach(req=>{req.upper=true;req.category='major';});
 const result=Capacity.evaluate({program});assert.equal(result.remainingCapacity,90);assert.ok(!result.eligibleOpenRequirementIds.includes('r0'));assert.ok(result.eligibleOpenRequirementIds.includes('r20'));
 program.requirements[20].upperOnly=true;const next=Capacity.evaluate({program});assert.ok(!next.eligibleOpenRequirementIds.includes('r20'));
});
test('university and upper-level credits still to earn decrease only after acceptance, not after planning',()=>{
 const {program,row}=fixture();program.upperMinCredits=3;program.majorMinInstitutionCredits=3;program.requirements[0].category='major';program.requirements[0].upper=true;
 const planned=Capacity.evaluate({program,plan:{rows:[row(0,'planned',{provider:'University',upper:true})]}});
 assert.equal(planned.university.remainingMinimum,30);assert.equal(planned.constraints.major.remainingMinimum,3);assert.equal(planned.constraints.upper.remainingMinimum,3);
 const accepted=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',{provider:'University',upper:true})]}});
 assert.equal(accepted.university.remainingMinimum,27);assert.equal(accepted.constraints.major.remainingMinimum,0);assert.equal(accepted.constraints.upper.remainingMinimum,0);
});
test('a four-year institution rule distinguishes genuine institutional source facts from alternative credit',()=>{
 const {program,row}=fixture();Object.assign(program,{fourYearInstitutionMinCredits:48,fourYearInstitutionMinimumIncludesReceivingInstitution:true,policyEvidence:{fourYearInstitutionMinCredits:{value:48,creditSystem:'semester',sourceIds:['map']}}});
 program.sources.push({id:'issuer',kind:'university',url:'https://catalog.asu.edu/accreditation'});
 const asu={...program.requirements[24].options[0],id:'asu',provider:'ASU Universal Learner',code:'ASU 101',creditOrigin:'institutional',sourceInstitution:{name:'Arizona State University',type:'four-year',reviewStatus:'reviewed',accreditation:'accredited',sourceIds:['issuer']}};
 program.requirements[24].options.push(asu);
 const rows=[...Array.from({length:24},(_,i)=>row(i,'confirmed')),...Array.from({length:10},(_,i)=>row(i+30,'confirmed',{provider:'University'}))];
 const result=Capacity.evaluate({program,plan:{rows}});assert.equal(result.remainingCapacity,18);assert.equal(result.constraints.fourYear.assignedCredits,30);
 assert.ok(result.eligibleOpenRequirementIds.includes('r24'),'the exact ASU institutional option can preserve the four-year floor');assert.ok(!result.eligibleOpenRequirementIds.includes('r25'),'another Sophia course would leave insufficient qualifying university credit');
 delete asu.sourceInstitution.reviewStatus;const noIssuer=Capacity.evaluate({program,plan:{rows}});assert.ok(!noIssuer.eligibleOpenRequirementIds.includes('r24'));
 delete program.policyEvidence;const unbound=Capacity.evaluate({program,plan:{rows}});assert.equal(unbound.constraints.fourYear.status,'unknown');assert.deepEqual(unbound.eligibleOpenRequirementIds,[]);assert.equal(unbound.remainingCapacity,18);
});
test('per-provider caps and transfer windows prevent unsupported additional recommendations',()=>{
 const {program,row}=fixture();program.providerMaxCredits={'Sophia':3};
 const capped=Capacity.evaluate({program,plan:{rows:[row(0)]}});assert.equal(capped.providers.Sophia.remaining,0);assert.deepEqual(capped.eligibleOpenRequirementIds,[]);
 delete program.providerMaxCredits;program.transferTiming={beforeEnrollmentOnly:true};
 const closed=Capacity.evaluate({program,input:{enrolled:true}});assert.equal(closed.remainingCapacity,90);assert.equal(closed.additionalTransferCurrentlyAllowed,false);assert.deepEqual(closed.eligibleOpenRequirementIds,[]);
 const unresolved=Capacity.evaluate({program});assert.equal(unresolved.additionalTransferCurrentlyAllowed,null);assert.deepEqual(unresolved.eligibleOpenRequirementIds,[]);
 const before=Capacity.evaluate({program,input:{enrolled:false}});assert.ok(before.eligibleOpenRequirementIds.length);
});
test('partial degree outlines do not turn their unallocated remainder into eligible elective slots',()=>{
 const {program}=fixture();program.requirements=program.requirements.slice(0,25);
 const result=Capacity.evaluate({program});assert.equal(result.completeRequirementLedger,false);assert.equal(result.unallocatedRequirementCredits,45);assert.equal(result.remainingCapacity,90);assert.ok(result.eligibleOpenRequirementIds.every(id=>program.requirements.some(req=>req.id===id)));
});
test('an unreviewed provider cap and an unknown transfer deadline do not approve additional matches',()=>{
 const {program}=fixture();program.providerMaxCredits={Sophia:{value:30,status:'proposed',sourceUrl:'https://college.example/claim'}};
 const proposed=Capacity.evaluate({program});assert.equal(proposed.providers.Sophia.limit,null);assert.deepEqual(proposed.eligibleOpenRequirementIds,[]);assert.equal(proposed.remainingCapacity,90);
 delete program.providerMaxCredits;program.transferTiming={deadline:'2026-08-01'};
 const unknown=Capacity.evaluate({program});assert.equal(unknown.constraints.timing.status,'needs-date');assert.deepEqual(unknown.eligibleOpenRequirementIds,[]);
 const closed=Capacity.evaluate({program,input:{asOf:'2026-09-01'}});assert.equal(closed.additionalTransferCurrentlyAllowed,false);assert.deepEqual(closed.eligibleOpenRequirementIds,[]);
});
test('invalid units and quantities do not get silently normalized or converted',()=>{
 const {program,row}=fixture();const result=Capacity.evaluate({program,plan:{rows:[row(0,'confirmed',{creditSystem:'quarter'})]}});assert.equal(result.remainingCapacity,null);assert.equal(result.acceptedCredits,0);
});
test('evaluation is deterministic and leaves every program, choice and private input unchanged',()=>{
 const {program,row}=fixture();const value={program,plan:{rows:[row(0)]},input:{enrolled:false}},snapshot=JSON.stringify(value);
 assert.deepEqual(Capacity.evaluate(value),Capacity.evaluate(value));assert.equal(JSON.stringify(value),snapshot);
});

function reviewedLiberty(university=false){
 const Planner=require('./dist/planner.js'),review=require('./content/research-batches/liberty-cli-shortfall-reviewed-2026-11-29.json');
 const target=review.targets.find(row=>row.modelId==='curriculum-liberty-psychology-bs-online');
 const program=clone(require('./dist/data/curricula/liberty.json').models.find(row=>row.id===target.modelId));
 const selections=clone(program.reviewedBaselineChoices.optionSelections);
 if(university)selections[target.requirementId]=program.requirements.find(row=>row.id===target.requirementId).options.find(option=>option.provider==='University').id;
 const input={providers:[...new Set(program.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),allowConditional:false,priority:'transfer',completed:[],optionSelections:selections,optimizationNodeBudget:0};
 const plan=Planner.generate(program,input);
 assert.equal(Planner.creditBalancePolicy(program)?.kind,'liberty-reviewed-credit-shortfall-v1');
 assert.equal(plan.validation.academicCountsValid,true);
 return{program,plan,input,target};
}

test('the actual reviewed Liberty three-plus-one plan shows nine credits of room without awarding planned courses',()=>{
 const value=reviewedLiberty(),snapshot=JSON.stringify(value),result=Capacity.evaluate(value);
 assert.deepEqual([result.transferLimit,result.university.minimum,result.plannedCredits,result.remainingCapacity],[90,30,81,9]);
 assert.equal(result.university.planned,39);assert.equal(result.acceptedCredits,0);assert.equal(result.reportedCredits,0);assert.equal(result.university.remainingMinimum,30);
 assert.equal(result.providers['Christian Leaders Institute'].planned,3);assert.equal(result.alternative.planned,81,'The balance exception does not reclassify original source types.');
 assert.equal(result.constraints.fourYear.assignedCredits,0,'A source label does not establish four-year issuer eligibility.');
 assert.equal(result.completeRequirementLedger,true);assert.equal(result.unallocatedRequirementCredits,0);assert.equal(result.verifiedPolicy,true);
 assert(!result.eligibleOpenRequirementIds.includes(value.target.balance.requirementId));assert.deepEqual(result.warnings,[]);
 const html=require('./dist/plan-starter-workspace.js').capacityHTML(value);
 assert.match(html,/<dt>Room under limit<\/dt><dd>9 credits<\/dd>/);assert.doesNotMatch(html,/<dt>Room under limit<\/dt><dd>Not set/);
 assert.equal(JSON.stringify(value),snapshot,'Capacity projection leaves the native four-credit map, actual three-credit source and one-credit balance unchanged.');
});

test('the actual Liberty university choice retains twelve credits of room with only its reviewed balance row inactive',()=>{
 const value=reviewedLiberty(true),balance=value.plan.rows.find(row=>row.requirementId===value.target.balance.requirementId),result=Capacity.evaluate(value);
 assert.equal(balance.credits,0);assert.equal(balance.option,null);
 assert.deepEqual([result.transferLimit,result.plannedCredits,result.university.planned,result.remainingCapacity],[90,78,42,12]);
 assert.equal(result.acceptedCredits,0);assert.equal(result.completeRequirementLedger,true);assert.deepEqual(result.warnings,[]);
});

test('a reviewed balance projection rechecks source identity, complete rows and actual quantities instead of trusting a saved validation flag',()=>{
 const original=reviewedLiberty();
 for(const change of [
  value=>{value.plan.programId='another-degree';},
  value=>{value.plan.rows.pop();},
  value=>{value.plan.rows.push(clone(value.plan.rows[0]));},
  value=>{const row=value.plan.rows.find(row=>row.requirementId===value.target.balance.requirementId);row.credits=2;row.option.credits=2;},
  value=>{value.plan.rows.find(row=>row.requirementId===value.target.balance.requirementId).option.code='ANY 101';},
  value=>{value.plan.rows.find(row=>row.requirementId===value.target.requirementId).option.sourceCredits=4;},
  value=>{value.plan.rows.find(row=>row.requirementId===value.target.requirementId).sourceIds=[];},
  value=>{value.plan.rows.find(row=>row.credits===3&&row.requirementId!==value.target.requirementId).option.sourceIds=[];}
 ]){
  const value=clone(original);change(value);assert.equal(value.plan.validation.academicCountsValid,true,'The stale caller flag is deliberately retained.');
  const result=Capacity.evaluate(value);assert.equal(result.remainingCapacity,null);assert.equal(result.fitAssessmentComplete,false);assert.deepEqual(result.eligibleOpenRequirementIds,[]);
  assert(result.unknowns.some(row=>row.field==='degreeCreditBalancePolicy'));
 }
});

test('unknown or changed balance evidence cannot authorize zero-native-credit exceptions',()=>{
 for(const university of [false,true])for(const change of [
  value=>{value.program.degreeCreditBalancePolicy.kind='unreviewed-balance';},
  value=>{value.program.degreeCreditBalancePolicy.maxBalanceCredits=2;},
  value=>{value.program.sources.find(source=>source.id===value.program.degreeCreditBalancePolicy.sourceIds[0]).url='https://example.org/policy';}
 ]){
  const value=reviewedLiberty(university);change(value);const result=Capacity.evaluate(value);
  assert.equal(result.remainingCapacity,null);assert.equal(result.fitAssessmentComplete,false);assert.deepEqual(result.eligibleOpenRequirementIds,[]);
 }
 const {program,row}=fixture();program.requirements[0].credits=0;
 const forged={...row(0),credits:1,creditBalanceDerived:true,nativeRequirementCredits:0,option:{...row(0).option,provider:'University',credits:1}};
 const result=Capacity.evaluate({program,plan:{rows:[forged]}});
 assert.equal(result.remainingCapacity,null);assert(result.warnings.some(row=>row.code==='credit-quantity-or-units'));
});

test('the transfer-room numbers carry the plan\'s own unit: CUs for competency-unit plans, credits otherwise',()=>{
 const value=reviewedLiberty(),html=require('./dist/plan-starter-workspace.js').capacityHTML(value);
 assert.match(html,/<dt>Planned outside<\/dt><dd>81 credits<\/dd>/);assert.match(html,/<dt>Confirmed by the school<\/dt><dd>0 credits<\/dd>/);
 assert.doesNotMatch(html,/Courses planned/);assert.doesNotMatch(html,/<dd>\d+(?:\.\d+)?<\/dd>/,'no bare number');
 const cu=require('./dist/plan-starter-workspace.js').capacityHTML({...value,program:{...value.program,creditSystem:'competency-unit'}});
 assert.match(cu,/<dt>Planned outside<\/dt><dd>\d+(?:\.\d+)? CUs<\/dd>/);assert.match(cu,/<dt>Overall transfer limit<\/dt><dd>90 CUs<\/dd>/);assert.doesNotMatch(cu,/<dd>\d+(?:\.\d+)? credits<\/dd>/);
});
