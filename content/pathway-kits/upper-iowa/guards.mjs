/** Academic checks for source-grounded Fayette BSBA models. */
import assert from 'node:assert/strict';
const outside=r=>(r.options||[]).filter(o=>o.provider!=='University');
function exactExpressLedger(doc){
 for(const m of doc.models){
  assert.ok(['curriculum-upper-iowa-bsba-general-business-90-fayette','curriculum-upper-iowa-bsba-general-business-120-fayette'].includes(m.id));
  const express=m.id.includes('-90-');assert.equal(m.totalCredits,express?90:120);assert.equal(m.creditSystem,'semester');
  assert.deepEqual(m.modalities,['campus']);
  assert.equal(m.requirements.reduce((s,r)=>s+r.credits,0),m.totalCredits);
  assert.equal(m.requirements.filter(r=>r.category==='general').reduce((s,r)=>s+r.credits,0),30);
  assert.equal(m.requirements.filter(r=>r.category==='major').reduce((s,r)=>s+r.credits,0),60);
  assert.equal(new Set(m.requirements.map(r=>r.code)).size,m.requirements.length,'Earned credits count once');
  assert.equal(m.requirements.find(r=>r.code==='FYS 120').credits,3,'Do not inherit the NIACC one-credit FYS error');
  assert.equal(m.externalMaxCredits,express?60:90,'Transfer limits belong to the specific degree version');
  assert.equal(m.policyEvidence.lowerDivisionTransferMaxCredits.value,express?51:78);
  assert.equal(m.policyEvidence.upperDivisionTransferMaxCredits.value,express?9:12);
  assert.equal(m.institutionMinCredits,30);assert.equal(m.upperMinCredits,30);
  const emph=m.requirements.filter(r=>r.group==='general-business-emphasis');
  assert.equal(emph.length,4);assert.equal(emph.filter(r=>Number(r.code.match(/\d+/)[0])>=400).length,2);
 }
}
function receivingEvidenceAndLevels(doc){
 for(const m of doc.models){
  const used=new Set();let external=0,universityUpper=0;
  for(const r of m.requirements){
   const opts=outside(r);
   if(opts.length){
    external+=r.credits;
    for(const o of opts){
     assert.equal(o.provider,'Sophia','A partnership does not create Study.com or StraighterLine equivalencies');
     assert.equal(o.evidence,'conditional');assert.equal(o.evidenceType,'provider-published-equivalency');
     assert.equal(o.receivingCode,r.code,'No differently numbered or title-matched receiving award');
     assert.equal(o.upper,false,'Upper-level status must not be inferred from a Sophia receiving course number');
     assert.equal(o.sourceCreditSystem,'semester');assert.equal(o.credits,r.credits);
     assert.ok(o.sourceIds.includes('upper-iowa-sophia-partner-page'));
     assert.ok(o.identitySourceIds?.length,'The original provider identity is independently cited');
     assert.ok(!used.has(o.code),'A source course is not awarded twice');used.add(o.code);
    }
   }else if(r.upper)universityUpper+=r.credits;
   if(['BA 302','BA 374','MATH 107','MATH 220','COMM 105'].includes(r.code))assert.equal(opts.length,0,'Unestablished aliases/category substitutions stay held');
  }
  const express=m.id.includes('-90-');assert.equal(external,express?45:75);assert.ok(external<=(express?51:78));assert.equal(m.totalCredits-external,45);
  if(!express)for(const [receivingCode,providerCode] of [['ART 211','SOPH-0006'],['HIST 110','SOPH-0022'],['HIST 111','SOPH-0025'],['GRAF 112','SOPH-0009'],['IS 102','SOPH-0023'],['CJ 224','SOPH-0090'],['EDU 142','SOPH-0078'],['BA 474','SOPH-0083']]){
   const requirement=m.requirements.find(row=>row.code===receivingCode);
   assert.equal(requirement?.group,'additional-electives');
   assert.equal(requirement.credits,3);assert.equal(requirement.upper,receivingCode==='BA 474');
   const option=outside(requirement).find(row=>row.code===providerCode);
   assert.ok(option,'The additional elective needs its exact UIU receiving award');assert.equal(option.credits,3);assert.equal(option.upper,false);
   const university=requirement.options.find(row=>row.provider==='University');
   assert.ok(university,'The named university elective remains available');assert.equal(university.upper,receivingCode==='BA 474');
   if(receivingCode==='BA 474'){
    assert.deepEqual(requirement.prerequisites,['ba-210']);
    assert.equal(option.sourceUpper,true,'Original Sophia level and the UIU lower-division award are separate facts');
    assert.ok(option.conditions.some(text=>/lower-division/.test(text)));
   }
  }
  if(!express)assert.equal(m.requirements.filter(row=>row.group==='additional-electives'&&outside(row).length).reduce((sum,row)=>sum+row.credits,0),30);
  assert.equal(universityUpper,30,'The conservative scenario still satisfies the actual upper-level minimum');
 }
}
function unresolvedEligibilityStaysVisible(doc){
 for(const m of doc.models){
  assert.equal(m.completeExecutablePathway,false,'Unknown degree-policy and Express capstone eligibility must not be marked fully verified');
  assert.equal(m.campusFinishStrategy.oneYearCompletionVerified,false);
  if(m.id.includes('-90-'))assert.ok(m.unresolved.some(x=>/senior.*90 earned/i.test(x)));
  assert.equal(m.transferPolicy.minimumGrade,'C-');
  assert.ok(!m.gradePolicy,'Do not turn the transfer minimum into an institutional per-course graduation rule');
  for(const r of m.requirements)assert.equal(r.minimumGrade,undefined,'An institutional minimum needs its own degree-policy evidence');
 }
}
export const checks=[exactExpressLedger,receivingEvidenceAndLevels,unresolvedEligibilityStaysVisible];
