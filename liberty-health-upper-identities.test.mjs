import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {applyLibertyHealthUpperIdentities,validateLibertyHealthUpperReview,readLibertyHealthUpperReview} from './scripts/liberty-health-upper-identities.mjs';
const require=createRequire(import.meta.url),Guide=require('./dist/guide-engine.js');
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const review={version:1,id:'synthetic-health-evidence',modelId:'curriculum-liberty-healthcare-administration-bs-online',school:'Liberty University',catalogYear:'2026-2027',format:'Online',creditSystem:'semester',checkedOn:'2026-11-18',sources:[{id:'ace',kind:'ace',aceId:'SDCM-0173',aceVersion:4,reviewedFacts:{providerCourseCode:'Health 301',sourceCredits:3,sourceCreditSystem:'semester',sourceLevel:'upper-division-baccalaureate',minimumPassingScore:70,recommendationStart:'2024-05-01',recommendationEnd:'2027-05-31'},url:'https://www.acenet.edu/National-Guide/Pages/Course.aspx?cid=synthetic',checked:'2026-11-18',sha256:'a'.repeat(64)},{id:'provider',url:'https://study.com/academy/course/synthetic-health.html',checked:'2026-11-18',sha256:'b'.repeat(64)},{id:'guide',url:'https://www.liberty.edu/online/synthetic-guide.pdf',checked:'2026-11-18',sha256:'c'.repeat(64)}],courses:[{provider:'Study.com',code:'SDCM-0173',providerCourseCode:'Health 301',title:'Synthetic healthcare course',receivingCode:'BUSI 302',receivingCredits:3,sourceCredits:3,sourceCreditSystem:'semester',sourceUpper:true,aceVersion:4,recommendationStart:'2024-05-01',recommendationEnd:'2027-05-31',minScore:70,aceSourceId:'ace',providerSourceId:'provider',providerCourseUrl:'https://study.com/academy/course/synthetic-health.html',guideSourceId:'guide',guidePage:2,guideExtract:'Synthetic SDCM-0173 Health 301 BUSI 302 3 credits'}]};
 const model={id:review.modelId,school:review.school,title:'Synthetic scoped healthcare model',level:'bachelor',format:'Online',catalogYear:'2026-2027',creditSystem:'semester',totalCredits:120,institutionMinCredits:30,majorMinInstitutionCredits:18,majorResidencyBasisCredits:66,majorInstitutionFraction:.25,upperMinCredits:30,sources:[{id:'curriculum',url:'https://catalog.liberty.edu/synthetic-healthcare/'}],requirements:[{id:'health-law',code:'BUSI 302',title:'Legal and Ethical Issues in Healthcare',credits:3,category:'major',minimumGrade:'C',sourceIds:['curriculum'],options:[{id:'university-law',provider:'University',code:'BUSI 302',title:'Legal and Ethical Issues in Healthcare',credits:3,evidence:'published',sourceIds:['curriculum']}]},{id:'other',code:'OTHER 199',title:'Synthetic remaining requirements',credits:117,category:'general',sourceIds:['curriculum'],options:[]}]};
 return {review,model};
}
test('independent healthcare identities add exact named choices without altering totals, grades or residency',()=>{
 const {review,model}=fixture(),before=copy(model),result=applyLibertyHealthUpperIdentities(model,review),option=result.requirements[0].options.find(option=>option.provider==='Study.com');
 assert.deepEqual(model,before);assert.equal(result.totalCredits,120);assert.equal(result.institutionMinCredits,30);assert.equal(result.majorMinInstitutionCredits,18);assert.equal(result.requirements[0].minimumGrade,'C');assert.equal(option.sourceCredits,3);assert.equal(option.credits,3);assert.equal(option.recommendationStart,'2024-05-01');assert.equal(option.recommendationEnd,'2027-05-31');assert.deepEqual(option.recommendationPeriodSourceIds,['ace']);assert.equal(option.eligibilityReview.eligibleToStart,true);assert.equal(option.evidence,'published');assert.equal(result.healthUpperIdentityReview.personalAwardsCreated,0);
 assert.deepEqual(applyLibertyHealthUpperIdentities(result,review),result);
});
test('healthcare reviews cannot cross program, format, catalog, named requirement or course quantity',()=>{
 const {review,model}=fixture();assert.equal(applyLibertyHealthUpperIdentities({...model,id:'another-degree'},review).id,'another-degree');
 for(const change of [{format:'Residential'},{catalogYear:'2025-2026'},{school:'Other University'}])assert.throws(()=>applyLibertyHealthUpperIdentities({...copy(model),...change},review));
 for(const mutate of [m=>m.requirements[0].institutionalOnly=true,m=>m.requirements[0].credits=4,m=>m.requirements[0].code='BUSI 3XX']){const bad=copy(model);mutate(bad);assert.throws(()=>applyLibertyHealthUpperIdentities(bad,review));}
 for(const mutate of [r=>r.courses[0].recommendationEnd='2023-12-31',r=>r.courses[0].sourceCreditSystem='quarter',r=>r.courses[0].aceVersion=3,r=>r.sources[0].reviewedFacts.recommendationEnd='2029-12-31',r=>r.courses[0].guideExtract='Generic award',r=>r.sources[0].url='https://www.acenet.edu.attacker.example/course']){const bad=copy(review);mutate(bad);assert.throws(()=>validateLibertyHealthUpperReview(bad));}
});
test('actual GuideEngine respects source recommendation dates while preserving an exact confirmed school award',()=>{
 const {review,model}=fixture(),scoped=applyLibertyHealthUpperIdentities(model,review),option=scoped.requirements[0].options.find(option=>option.provider==='Study.com');
 const record={id:'original-health',provider:'Study.com',code:'SDCM-0173',title:'Original healthcare credit',credits:3,creditSystem:'semester',status:'earned',grade:'C',score:70,completedOn:'2025-01-01',evaluations:[]};
 assert.equal(Guide.matchInventory(scoped,[record]).completed[0].status,'reported');
 for(const completedOn of ['2024-04-30','2027-06-01'])assert.equal(Guide.matchInventory(scoped,[{...record,completedOn}]).completed.length,0);
 assert.equal(Guide.matchInventory(scoped,[{...record,completedOn:'2023-01-01',evaluations:[{programId:scoped.id,requirementId:'health-law',optionId:option.id,status:'confirmed',credits:3,upper:true}]}]).completed[0].status,'confirmed');
 assert.equal(Guide.matchInventory(scoped,[{...record,score:69}]).completed.length,0);assert.equal(Guide.matchInventory(scoped,[{...record,grade:'D'}]).completed.length,0);
});
test('the real healthcare baseline gains twelve sourced upper-level outside credits without awarding student credit',async()=>{
 const review=await readLibertyHealthUpperReview(),Planner=require('./dist/planner.js'),current=JSON.parse(readFileSync(new URL('./dist/data/curricula/liberty-online-expansion.json',import.meta.url),'utf8')).models.find(model=>model.id===review.modelId),before=copy(current);
 for(const row of before.requirements)if(review.courses.some(course=>course.receivingCode===row.code))row.options=row.options.filter(option=>!(option.provider==='Study.com'&&review.courses.some(course=>course.code===option.code)));
 const after=applyLibertyHealthUpperIdentities(before,review),settings={providers:['Sophia','Study.com','StraighterLine','CLEP'],allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:12000},old=Planner.generate(before,settings),plan=Planner.generate(after,settings);
 assert.equal(review.courses.length,4);assert.equal(old.validation.academicCountsValid,true);assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.totals.external,old.totals.external+12);assert(plan.totals.external>=60);assert.equal(plan.totals.accounted,120);assert.equal(plan.totals.confirmed,0);assert.equal(plan.totals.reported,0);
 const balanceId='liberty-cli-placements-2026-12-13-healthcare-administration-bs-online-balance';
 assert.deepEqual(plan.rows.filter(row=>!row.option?.code).map(row=>[row.requirementId,row.credits]),[[balanceId,0]],'The one-credit balance stays inactive when CLI is disabled.');
 assert(plan.rows.every(row=>!row.selectionRequired));
 assert.equal(plan.rows.find(row=>row.requirementId==='theo-104').option.provider,'University');
 assert(plan.totals.institutional>=after.institutionMinCredits);assert(plan.totals.majorInstitutional>=after.majorInstitutionFraction*after.majorResidencyBasisCredits);assert.equal(plan.costs.costComplete,false);
 for(const course of review.courses){const row=plan.rows.find(row=>row.code===course.receivingCode);assert.equal(row.option.code,course.code);assert.equal(row.option.sourceCredits,3);assert.equal(row.option.evidence,'published');assert.equal(row.option.recommendationStart,course.recommendationStart);assert.equal(row.option.recommendationEnd,course.recommendationEnd);}
 const first=review.courses[0],requirement=after.requirements.find(row=>row.code===first.receivingCode),option=requirement.options.find(option=>option.code===first.code),outside=new Date(Date.parse(first.recommendationEnd)+86400000).toISOString().slice(0,10),original={id:'real-health-record',provider:'Study.com',code:first.code,title:first.title,credits:3,creditSystem:'semester',status:'earned',grade:'C',score:70,completedOn:outside,evaluations:[]};
 assert.equal(Guide.matchInventory(after,[original]).completed.length,0,'A newly reviewed real course cannot auto-place a later completion outside its ACE window');
 assert.equal(Guide.matchInventory(after,[{...original,evaluations:[{programId:after.id,requirementId:requirement.id,optionId:option.id,status:'confirmed',credits:3,upper:true}]}]).completed[0].status,'confirmed','An exact official school evaluation can preserve its individually accepted version');
 assert.equal(review.heldCourses[0].code,'SDCM-0208','Generic receiving title ambiguity remains held');
});
