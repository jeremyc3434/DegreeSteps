import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadKit,normalizeText} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import {compileKit,compileProgram} from './pathway-factory/compile.mjs';
const base=resolve(import.meta.dirname,'..');
const json=async path=>JSON.parse(await readFile(resolve(base,path),'utf8'));
const sum=rows=>rows.reduce((total,row)=>total+row.credits,0);

test('Tiffin campus draft is a grounded complete named baseline and remains unpublished',async()=>{
 const kit=await loadKit(resolve(base,'content/pathway-kits/tiffin'));
 const program=kit.programs.find(row=>row.slug==='business-management-bba-campus-2026');
 assert(program);assert.equal(program.review.status,'draft');
 assert.deepEqual(program.modalities,['campus']);assert.equal(program.totalCredits,120);
 assert.equal(program.requirements.length,40);assert.equal(sum(program.requirements),120);
 assert(program.requirements.every(row=>row.code&&row.institutionOptions.length===1&&row.credits===row.institutionOptions[0].credits));
 assert.equal(sum(program.requirements.filter(row=>row.group==='Tiffin Core (DEC)')),36);
 assert.equal(sum(program.requirements.filter(row=>row.group==='Business core')),30);
 assert.equal(sum(program.requirements.filter(row=>row.group==='Business Management major')),30);
 const electives=program.requirements.filter(row=>row.group==='Open Electives/Minor');
 assert.equal(sum(electives),24);
 assert(sum(electives.filter(row=>Number(row.code.match(/\d+/)[0])>=200))>=15);
 assert.equal(program.modelFields.fourYearInstitutionMinCredits,48);
 assert.equal(program.policies.alternativeMaxCredits.value,30);
 assert.equal(program.modelFields.institutionMinCredits,30);
 const verification=await verifyKit(kit,{asOf:'2026-11-29',base});
 assert.deepEqual(verification.errors,[]);
 assert(verification.warnings.some(row=>row.code==='draft'));
 assert.equal(compileKit(kit).doc.models.length,0,'Draft evidence cannot become a published plan');
});

test('Receiving course identity mismatches cannot become Tiffin substitutions or upper awards',async()=>{
 const kit=await loadKit(resolve(base,'content/pathway-kits/tiffin'));
 const program=kit.programs.find(row=>row.slug==='business-management-bba-campus-2026');
 const model=compileProgram(kit,program);
 const digital=model.requirements.find(row=>row.code==='DLA101');
 const organizational=model.requirements.find(row=>row.code==='MGT301');
 assert(digital.options.every(row=>row.provider==='University'),'Older DLT101 Sophia award is not a DLA101 match');
 assert(organizational.options.every(row=>row.provider==='University'),'MGT200 is not MGT301 or an upper-level award');
 assert(model.requirements.find(row=>row.code==='ENG141').options.some(row=>row.provider==='Sophia'));
 assert.equal(model.alternativeMaxCredits,30);
});

test('Historical college awards retain their own quantities and catalog scope',async()=>{
 const receipt=await json('content/pathway-kits/tiffin/research/tiffin-campus-institutional-candidates-2026-11-29.json');
 assert.equal(receipt.receivingAwardsApplied,0);assert.equal(receipt.publicationAllowed,false);
 assert.equal(receipt.rows.length,29);
 assert(receipt.rows.every(row=>row.status==='candidate'&&row.scope.catalogs[0]==='2023–2024'));
 const algebra=receipt.rows.find(row=>row.code==='MATH1530');
 assert.equal(algebra.sourceCredits,4);assert.equal(algebra.credits,4);
 assert.equal(algebra.currentRequirementCredits,3);assert.equal(algebra.awardFitsCurrentRequirement,false);
 assert(algebra.candidateReasons.includes('award-exceeds-current-requirement-credits'));
 assert.equal(receipt.olderDegreePath.catalog,'2020–2021');
 assert.equal(receipt.olderDegreePath.appliesToCurrentModel,false);
 const source=await readFile(resolve(base,receipt.sources[0].capture),'utf8');
 for(const row of receipt.rows)for(const quote of row.quotes)assert(normalizeText(source).includes(normalizeText(quote.text)));
});

test('Catalog course bodies keep placement, standing and permission conditions intact',async()=>{
 const receipt=await json('content/pathway-kits/tiffin/research/tiffin-campus-course-facts-2026-11-29.json');
 assert.equal(receipt.courses.length,40);
 assert(receipt.courses.every(row=>row.quotes.length===1&&row.descriptionCredits===row.plannedCredits));
 assert.equal(receipt.courses.find(row=>row.code==='ACC210').prerequisiteText,null);
 assert.equal(receipt.courses.find(row=>row.code==='ACC228').prerequisiteText,'Prerequisite: ACC210');
 assert.match(receipt.courses.find(row=>row.code==='MGT470').prerequisiteText,/2\.5 cumulative GPA, and permission/);
 assert.match(receipt.courses.find(row=>row.code==='MGT495').prerequisiteText,/Senior standing/);
 assert(receipt.courses.every(row=>row.structuredPrerequisitesReviewed===false));
 const source=normalizeText(await readFile(resolve(base,receipt.capture),'utf8'));
 for(const course of receipt.courses)assert(source.includes(normalizeText(course.quotes[0].text)));
});

test('Waldorf resolved arithmetic and remaining residential source limits stay explicit',async()=>{
 const candidate=await json('content/pathway-kits/waldorf/research/waldorf-campus-candidate-2026-11-29.json');
 assert.equal(candidate.publicationAllowed,false);assert.equal(candidate.personalAwardsCreated,0);
 assert.equal(candidate.degreeMinimumCredits,124);
 assert.equal(sum(candidate.generalEducation.rows),64);
 assert.equal(candidate.businessCore.printedCredits,54);assert.equal(sum(candidate.businessCore.rows),55);
 assert.equal(sum(candidate.managementTrack.rows),15);assert.equal(candidate.rawListedComponentTotal,134);
 assert.equal(candidate.currentCatalogArithmeticResolved,true);assert.equal(candidate.sharedCoreAndMajorCredits,10);assert.equal(candidate.uniqueDegreeCredits,124);
 assert.equal(candidate.policies.upperMinCredits.value,37);
 assert.equal(candidate.policies.internshipAtSchool.credits,8);
 assert(candidate.gaps.some(row=>row.code==='residential-provider-scope'&&row.blocking));
 assert(candidate.gaps.some(row=>row.code==='catalog-core-credit-conflict'&&row.blocking===false&&row.status==='resolved'));
 assert.equal(candidate.campusCost.totalOfListedAnnualComponents,38663);
 assert.equal(candidate.campusCost.oneYearCompletionVerified,false);
 const source=await readFile(resolve(base,candidate.sources[0].capture),'utf8');
 const visit=value=>{if(!value||typeof value!=='object')return;if(Array.isArray(value))return value.forEach(visit);if(value.sourceId===candidate.sources[0].id&&typeof value.text==='string')assert(normalizeText(source).includes(normalizeText(value.text)),value.text);Object.values(value).forEach(visit);};
 visit(candidate);
});
