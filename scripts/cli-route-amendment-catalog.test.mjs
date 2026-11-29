import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {cliCourseReview,cliRouteAmendment,applyCLICourseCatalog,validateCLIRouteAmendment,validateCLIRouteAmendmentCaptures,applyCLIRouteAmendmentCatalog} from './cli-course-catalog.mjs';

const root=resolve(import.meta.dirname,'..'),copy=structuredClone,sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const originalPath=resolve(root,'content/catalog/christian-leaders-course-identities-reviewed-2026-11-27.json');
const originalBytes=await readFile(originalPath),catalog=JSON.parse(await readFile(resolve(root,'dist/data/course-catalog.json'),'utf8'));
const require=createRequire(import.meta.url),Library=require('../dist/course-library-engine.js');
await validateCLIRouteAmendmentCaptures();
const joined=input=>applyCLIRouteAmendmentCatalog(applyCLICourseCatalog(input));

test('current route context is separate from original source quantities, dates and university awards',async()=>{
 const input=copy(catalog),bytes=JSON.stringify(input),sourceOnly=applyCLICourseCatalog(input),result=applyCLIRouteAmendmentCatalog(sourceOnly);
 assert.equal(JSON.stringify(input),bytes);assert.deepEqual(joined(result),result);assert.equal(result.checkedAt,catalog.checkedAt);
 const reviewed=result.courses.filter(row=>row.identityReviewId===cliCourseReview.id);assert.equal(reviewed.length,14);
 for(const row of reviewed){
  const before=sourceOnly.courses.find(item=>item.id===row.id);
  for(const field of ['credits','sourceCredits','creditSystem','sourceCreditSystem','sourceUpper','identityId','identityReviewId','identitySourceIds','unitProofSourceIds','checkedAt','prerequisites','prerequisiteStatus','mappedCourseIds','mappingStatus','receivingCode','receivingCredits','mappingEvidence','schoolAcceptance'])assert.deepEqual(row[field],before[field],field+' changed in a provider-route join');
  assert.equal(row.eligibilityStatus,'provider-routes-reviewed-personal-admission-required');assert.equal(row.routeReviewId,cliRouteAmendment.id);assert.equal(row.routeReviewedOn,'2026-11-29');
  assert.equal(row.formalDegreeEnrollmentRequired,false);assert.equal(row.personalAdmissionGuaranteed,false);assert.equal(row.originalSemesterCreditRoute,'les-transfer-only');
  const les=row.academicRoutes.find(route=>route.id==='les-transfer-only'),cds=row.academicRoutes.find(route=>route.id==='cds-institute-verification');
  assert.equal(les.sourceCreditSystem,'semester');assert.equal(les.academicCreditRoute,true);assert.equal(les.requiresLesAdmission,true);assert.equal(les.fullDegreeEnrollmentRequired,false);
  assert.equal(cds.sourceCreditSystem,'institute-units');assert.equal(cds.academicCreditRoute,false);assert.equal(cds.requiresLesAdmission,false);assert.equal(cds.requiresInstituteVerification,true);
  assert.equal(cds.personalReceivingCreditGuaranteed,false);assert.equal(cds.freeCdsStudyAwardsAcademicCredit,false);
 }
 assert.deepEqual(result.courses.filter(row=>row.provider!=='Christian Leaders Institute'),catalog.courses.filter(row=>row.provider!=='Christian Leaders Institute'));
 assert.equal(sha(await readFile(originalPath)),sha(originalBytes),'The original November27review bytes changed.');
});

test('saving a course retains its original three-credit LES identity without creating student or university credit',()=>{
 const row=joined(catalog).courses.find(row=>row.provider==='Christian Leaders Institute'&&row.code==='THE 101');
 const saved=Library.saveCourse(Library.initialize(null),row),record=saved.learning[0];
 assert.equal(record.credits,3);assert.equal(record.creditSystem,'semester');assert.equal(record.status,'saved');assert.deepEqual(record.evaluations,[]);assert.equal(record.completedOn,'');assert.equal(record.receivingCode,undefined);
});

test('unknown CLI offerings and conflicting original units cannot inherit a reviewed academic route',()=>{
 const sourceOnly=applyCLICourseCatalog({courses:[{id:'unknown-cli',provider:'Christian Leaders Institute',code:'THE 999',title:'Unreviewed source',credits:null}],sources:[]});
 const result=applyCLIRouteAmendmentCatalog(sourceOnly);assert.deepEqual(result.courses.find(row=>row.id==='unknown-cli'),sourceOnly.courses.find(row=>row.id==='unknown-cli'));
 const conflicting=copy(sourceOnly);conflicting.courses.find(row=>row.identityReviewId===cliCourseReview.id).sourceCreditSystem='quarter';assert.throws(()=>applyCLIRouteAmendmentCatalog(conflicting),/original source credit or units/);
});

test('route promotions, disguised CDS credits and personal admission guarantees fail closed',()=>{
 for(const mutate of [a=>a.resolvedFacts.freeCdsAccountAloneEstablishesAcademicCredit=true,a=>a.promotionLimits.courseAwardsPromoted=1,a=>a.promotionLimits.nov27IdentityDatesRefreshed=true,a=>a.routes.find(r=>r.id==='cds-institute-verification').collegeCreditRoute=true,a=>a.routes.find(r=>r.id==='cds-institute-verification').requiresLesAdmission=true,a=>a.routes.find(r=>r.id==='les-transfer-only').personalAdmissionGuaranteed=true,a=>a.routes.find(r=>r.id==='les-transfer-only').fullDegreeEnrollmentRequired=true,a=>a.sources[0].url='https://christianleaders.org.attacker.example/route']){
  const changed=copy(cliRouteAmendment);mutate(changed);assert.throws(()=>validateCLIRouteAmendment(changed));
 }
 const changed=copy(cliRouteAmendment);changed.id+='-unvalidated';assert.throws(()=>applyCLIRouteAmendmentCatalog(applyCLICourseCatalog(catalog),changed),/actual provider-route capture hashes/);
});

test('route capture validation detects tampered observation bytes and a changed original review',async t=>{
 const base=await mkdtemp(resolve(tmpdir(),'cli-route-capture-'));t.after(()=>rm(base,{recursive:true,force:true}));
 const paths=[cliRouteAmendment.previousOriginalIdentityReview.path,cliRouteAmendment.retention.manifestPath,...cliRouteAmendment.sources.map(source=>source.nativeReceiptPath)];
 for(const path of paths){await mkdir(dirname(resolve(base,path)),{recursive:true});await writeFile(resolve(base,path),await readFile(resolve(root,path)));}
 await validateCLIRouteAmendmentCaptures(cliRouteAmendment,{base});
 const receipt=resolve(base,cliRouteAmendment.sources[0].nativeReceiptPath);await writeFile(receipt,'{}\n');await assert.rejects(validateCLIRouteAmendmentCaptures(cliRouteAmendment,{base}),/receipt byte count changed|receipt bytes changed/i);
 await writeFile(receipt,await readFile(resolve(root,cliRouteAmendment.sources[0].nativeReceiptPath)));
 await writeFile(resolve(base,cliRouteAmendment.previousOriginalIdentityReview.path),'{}\n');await assert.rejects(validateCLIRouteAmendmentCaptures(cliRouteAmendment,{base}),/original November27course review changed/);
});
