import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadKit,normalizeText} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {compileKit,compileProgram} from './pathway-factory/compile.mjs';
const base=resolve(import.meta.dirname,'..');
const read=async path=>JSON.parse(await readFile(resolve(base,path),'utf8'));
const sum=rows=>rows.reduce((total,row)=>total+row.credits,0);

test('Waldorf residential BA counts three approved shared courses once and retains every nonmajor credit',async()=>{
 const kit=await loadKit(resolve(base,'content/pathway-kits/waldorf'));
 const program=kit.programs.find(row=>row.slug==='business-management-ba-residential-2026');
 assert(program);assert.equal(program.totalCredits,124);assert.equal(sum(program.requirements),124);
 assert.equal(program.requirements.length,38);
 assert.equal(new Set(program.requirements.map(row=>row.code)).size,38);
 assert(program.requirements.every(row=>row.code&&row.institutionOptions.length===1&&row.institutionOptions[0].credits===row.credits));
 assert.equal(sum(program.requirements.filter(row=>row.group==='Residential core')),37);
 assert.equal(sum(program.requirements.filter(row=>row.group==='Non-major electives')),17);
 assert.equal(sum(program.requirements.filter(row=>row.group==='Business core')),55);
 assert.equal(sum(program.requirements.filter(row=>row.group==='Management track')),15);
 assert.deepEqual(program.modelFields.overlaps.map(row=>[row.requirementId,row.creditsCountedOnce]),[['mth-101',4],['bus-330',3],['bus-340',3]]);
 assert.equal(program.modelFields.curriculumArithmetic.economicsSocialScienceOverlapUsed,false);
 assert.equal(program.modelFields.curriculumArithmetic.uniqueCredits,124);
 assert.deepEqual((await verifyKit(kit,{base,asOf:'2026-11-29'})).errors,[]);
});

test('Residency, institutional internship, upper division and publication holds remain independent',async()=>{
 const kit=await loadKit(resolve(base,'content/pathway-kits/waldorf'));
 const program=kit.programs[0],model=compileProgram(kit,program);
 assert.deepEqual(program.modalities,['campus']);assert.equal(program.review.status,'draft');
 assert.equal(model.externalMaxCredits,93);assert.equal(model.institutionMinCredits,31);assert.equal(model.upperMinCredits,37);
 const internship=model.requirements.find(row=>row.code==='BUS 495');
 assert.equal(internship.credits,8);assert.equal(internship.institutionalOnly,true);
 assert(model.requirements.every(row=>row.options.every(option=>option.provider==='University')));
 assert.equal(kit.equivalencies.equivalencies.length,0);
 assert.equal(compileKit(kit).doc.models.length,0,'Reconciled curriculum is not a verified outside-credit plan');
});

test('Named course quantities and overlap claims retain primary current-catalog evidence',async()=>{
 const kit=await loadKit(resolve(base,'content/pathway-kits/waldorf'));
 const source=kit.school.sources.find(row=>row.id==='waldorf-campus-catalog-2026-2027');
 const catalog=normalizeText(await readFile(resolve(base,source.capture),'utf8'));
 const program=kit.programs[0];
 for(const overlap of program.modelFields.overlaps)assert(overlap.quotes.some(quote=>quote.sourceId===source.id&&catalog.includes(normalizeText(quote.text))));
 const facts=await read('content/pathway-kits/waldorf/research/waldorf-campus-course-facts-2026-11-29.json');
 assert.equal(facts.courses.length,38);
 for(const course of facts.courses){assert.equal(course.structuredPrerequisitesReviewed,false);assert(catalog.includes(normalizeText(course.quotes[0].text)));}
 const reconciliation=await read('content/pathway-kits/waldorf/research/waldorf-campus-ledger-reconciliation-2026-11-29.json');
 assert.equal(reconciliation.printedCatalogBusinessHeading,54);assert.equal(reconciliation.officialProgramBusinessHeading,55);
 assert.equal(reconciliation.catalogArithmeticResolved,true);assert.equal(reconciliation.receivingAwardsCreated,0);
});

test('Residential framework keeps 2021 scope, bundle quantities and incoming-credit uncertainty',async()=>{
 const receipt=await read('content/pathway-kits/waldorf/research/waldorf-campus-framework-candidates-2026-11-29.json');
 assert.equal(receipt.agreementApprovalDate,'2021-10-27');assert.equal(receipt.agreementCurrentApplicabilityVerified,false);
 assert.equal(receipt.originalCollegeInstitutionIdentified,false);assert.equal(receipt.receivingAwardsApplied,0);
 const accounting=receipt.rows.find(row=>row.mappingType==='course-bundle-not-split');
 assert.deepEqual(accounting.sourceCodes,['AAC142','AAC146']);assert.equal(accounting.sourceCreditsAsPrinted,6);assert.equal(accounting.receivingCreditsAsPrinted,8);
 assert.equal(receipt.rows.find(row=>row.receivingCodes.includes('BUS 410')).incomingUpperDivisionStatus,'unverified');
 assert.equal(receipt.mathSequence.receivingCombinedCreditsAsPrinted,6);
 assert.equal(receipt.mathSequence.currentCatalogCourseCredits['MTH 201']+receipt.mathSequence.currentCatalogCourseCredits['MTH 203'],8);
 assert.equal(receipt.mathSequence.currentPlacementAllowed,false);
 const source=normalizeText(await readFile(resolve(base,receipt.capture),'utf8'));
 for(const row of [...receipt.rows,receipt])for(const quote of row.quotes)assert(source.includes(normalizeText(quote.text)));
});
