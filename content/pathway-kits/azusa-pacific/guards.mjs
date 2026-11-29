import assert from 'node:assert/strict';
export const checks=[function apuCampusLedger(doc){
 assert.equal(doc.models.length,1);const m=doc.models[0],rs=m.requirements;
 assert.equal(m.id,'curriculum-azusa-pacific-business-management-bs-campus');assert.equal(m.school,'Azusa Pacific University');assert.deepEqual(m.modalities,['campus']);
 assert.equal(m.totalCredits,120);assert.equal(rs.reduce((n,r)=>n+r.credits,0),120);assert.equal(rs.length,40);assert.equal(new Set(rs.map(r=>r.code)).size,40);
 assert.equal(rs.filter(r=>r.category==='major').reduce((n,r)=>n+r.credits,0),60);assert.equal(rs.filter(r=>r.category==='major'&&r.upper).reduce((n,r)=>n+r.credits,0),27);
 assert.equal(m.institutionMinCredits,30);assert.equal(m.majorMinInstitutionCredits,15);assert.equal(m.externalMaxCredits,90);assert.deepEqual(m.transferPolicyReview.lastCreditsRule,{window:24,institutionMinimum:16});
 assert.equal(m.transferPolicyReview.lowerDivisionTwoYearMaxCredits,70);assert.equal(m.completeExecutablePathway,false);assert(m.heldReason.includes('50%'));
 const outside=rs.flatMap(r=>r.options.filter(o=>o.provider!=='University').map(o=>({r,o})));
 assert.equal(outside.length,9);assert.equal(outside.reduce((n,{o})=>n+o.credits,0),27);
 for(const{r,o}of outside){assert.equal(o.provider,'CLEP');assert.equal(o.credits,3);assert.equal(o.receivingCode,r.code);assert(o.sourceIds.includes('apu-campus-clep'));assert(o.identitySourceIds.length);assert.equal(o.sourceCreditSystem,'semester');assert.equal(o.sourceCredits,3);}
 assert(!outside.some(({r})=>r.code==='ACCT 120'));assert(!outside.some(({o})=>['Sophia','Study.com','StraighterLine'].includes(o.provider)));
 for(const r of rs){assert(r.code&&r.title);assert(r.options.some(o=>o.provider==='University'&&o.code===r.code&&o.credits===r.credits));}
 assert.equal(rs.find(r=>r.code==='SPAN 101').credits,3);assert.equal(rs.find(r=>r.code==='SPAN 102').credits,3);
 assert.deepEqual(m.overlaps.map(x=>x.requirementId),['busi-111','econ-250','busi-370']);
}];
