import assert from 'node:assert/strict';
export const checks=[function cbuCampusLedger(doc){
 assert.equal(doc.models.length,1);const m=doc.models[0],rs=m.requirements;
 assert.equal(m.id,'curriculum-california-baptist-business-administration-management-bs-campus');assert.equal(m.school,'California Baptist University');assert.deepEqual(m.modalities,['campus']);
 assert.equal(m.totalCredits,124);assert.equal(rs.reduce((n,r)=>n+r.credits,0),124);assert.equal(rs.length,42);assert.equal(new Set(rs.map(r=>r.code)).size,42);
 assert.equal(rs.filter(r=>r.category==='major').reduce((n,r)=>n+r.credits,0),60);assert.equal(rs.filter(r=>r.category==='major'&&r.upper).reduce((n,r)=>n+r.credits,0),39);
 assert.equal(rs.filter(r=>r.group==='management-concentration').reduce((n,r)=>n+r.credits,0),12);
 assert.equal(rs.filter(r=>r.category==='general').reduce((n,r)=>n+r.credits,0),37);assert.equal(rs.filter(r=>r.category==='electives').reduce((n,r)=>n+r.credits,0),27);
 assert.equal(m.institutionMinCredits,36);assert.equal(m.transferPolicyReview.minimumUpperDivisionInstitutionalCredits,30);assert.equal(m.upperMinCredits,39);assert.equal(m.externalMaxCredits,100);assert.equal(m.alternativeMaxCredits,30);
 assert.equal(m.transferPolicyReview.lowerDivisionMaxCredits,90);assert.equal(m.transferPolicyReview.upperDivisionTransferMaxCredits,30);assert.equal(m.completeExecutablePathway,false);assert(m.heldReason.includes('50%'));
 assert.equal(rs.flatMap(r=>r.options).filter(o=>o.provider!=='University').length,0,'No receiving award is created while its current CBU table is unresolved');
 for(const r of rs){assert(r.code&&r.title);assert(r.options.some(o=>o.provider==='University'&&o.code===r.code&&o.credits===r.credits));}
 assert.deepEqual(m.overlaps.map(x=>x.requirementId),['busa2180','csys2700']);
 assert.equal(m.totalCredits-m.institutionMinCredits,88,'A nominal100-credit acceptance cap cannot imply a24-credit CBU finish');
}];
