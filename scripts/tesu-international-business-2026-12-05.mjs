/** Exact International Business requirement outline. Unknown transfer choices stay empty. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {root,sourceRefs,isMain} from './pathway-factory/lib.mjs';
import {createTESUBusinessBlocks,namedTESUUniversityOption,reviewedTESUBusinessSource,TESU_BUSINESS_CATALOG} from './tesu-business-blocks.mjs';
import {loadTESUBusinessPriceBasis} from './tesu-business-metadata.mjs';
import {manifestMajorRequirements,manifestConstraints,validateProgramManifest} from './pathway-factory/program-manifest.mjs';
import {placementKind} from './tesu-course-placements.mjs';
import {reviewedRows} from './tesu-course-eligibility.mjs';

const copy=structuredClone,unique=items=>[...new Set(items)],read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
export const TESU_IB_DATE='2026-12-05',TESU_IB_SLUG='bs-international-business',TESU_IB_MODEL='curriculum-tesu-bs-international-business';
export const TESU_IB_UNMATCHED_IDS=Object.freeze(['international-business-introduction','international-business-elective-1','international-business-elective-2','international-business-elective-3']);
const reviewPath='content/pathway-kits/tesu/international-business-review-2026-12-05.json';
const programPath='content/pathway-kits/tesu/programs/'+TESU_IB_SLUG+'.json';
const normalize=value=>String(value).replace(/\s+/g,' ').trim();

export async function buildTESUInternationalBusinessOutline(){
 const packet=await read(reviewPath),degreeSource=packet.sources.find(s=>s.id===packet.degreeSourceId);
 assert.equal(packet.checkedOn,TESU_IB_DATE);assert.equal(packet.area.totalCredits,18);assert.equal(packet.area.upperMinimumCredits,12);
 const degree=await reviewedTESUBusinessSource(degreeSource,{reviewedOn:TESU_IB_DATE});
 for(const text of ['-TRSFR REQ. Introduction to International Business 3','-TRSFR REQ. International Business Electives 9'])assert(normalize(degree.body).includes(text),'Preserve the exact transfer-required official rows');
 const blocks=await createTESUBusinessBlocks({slug:TESU_IB_SLUG,title:'B.S. in International Business',degreeSource:degree.source,degreeBody:degree.body,reviewedOn:TESU_IB_DATE,areaUpperCredits:12});
 const {modelFields,policies}=blocks,sources=[degree.source],area=[];
 const gradeIds=copy(modelFields.gradePolicy.sourceIds);
 const unmatched=fact=>({id:fact.id,title:fact.title,credits:fact.credits,category:'major',group:'area-of-study',subgroup:'area-of-study',institutionalOnly:false,transferRequired:true,selectionRequired:true,researchGap:true,sourceIds:[degree.source.id],sourceUrl:degree.source.url,minimumGrade:'C',minimumGradeSourceIds:gradeIds,details:'TESU lists this requirement as “-TRSFR REQ.” and supplies no TESU course code. The full requirement is included; no outside course or receiving-university course is recommended until its exact applicability is reviewed.',quotes:[{sourceId:degree.source.id,text:fact.id===TESU_IB_UNMATCHED_IDS[0]?'-TRSFR REQ. Introduction to International Business 3':'-TRSFR REQ. International Business Electives 9'}],optionRows:[]});
 area.push(unmatched(packet.area.transferRequired[0]));
 for(const [code,title,credits]of packet.area.knownCourses){
  const source=packet.sources.find(s=>s.id===packet.courseSourceIds[code]);assert(source);
  const course=await reviewedTESUBusinessSource(source,{reviewedOn:TESU_IB_DATE});sources.push(course.source);
  assert(normalize(course.body).includes(code+' '+title));assert(/\bCredits\s+3\b/.test(normalize(course.body)));assert(!/\bPrerequisites?\b/.test(course.body),'A newly published formal prerequisite needs a fresh review');
  assert(normalize(degree.body).includes(code+' '+title+' 3'));
  const row={id:code.toLowerCase().replace('-',''),code,title,credits,category:'major',group:'area-of-study',subgroup:'area-of-study',upper:true,institutionalOnly:false,minimumGrade:'C',minimumGradeSourceIds:copy(gradeIds),sourceIds:[degree.source.id,source.id],quotes:[{sourceId:degree.source.id,text:code+' '+title+' 3'}]};
  if(code==='ECO-4900'){row.advisoryNote='The catalog advises six credits in economics or comparable knowledge and experience. This outline already includes ECO-1110 and ECO-1120 in the business core; the advisory is not recast as a separate formal prerequisite.';row.advisorySourceIds=[source.id];}
  row.optionRows=[namedTESUUniversityOption(row)];row.optionRows[0].inline.url=source.url;area.push(row);
 }
 area.push(...packet.area.transferRequired.slice(1).map(unmatched));
 assert.equal(area.length,6);assert.equal(area.reduce((n,r)=>n+r.credits,0),18);assert.equal(area.filter(r=>r.transferRequired).reduce((n,r)=>n+r.credits,0),12);
 assert.deepEqual(area.filter(r=>r.transferRequired).map(r=>r.id),TESU_IB_UNMATCHED_IDS);
 modelFields.existingCreditReview.groups[0].requirementIds=area.map(r=>r.id);
 modelFields.coverageLabel='Full official 120-credit requirements; 12 transfer-required area credits await reviewed course choices.';
 modelFields.policyEvidence.upperMinCredits.scope='At least 12 upper-level area-of-study credits, the three-credit upper-level capstone, and an additional three upper-level business-core or area credits are required. The two named area courses supply six upper credits; at least six additional upper credits must come from the twelve unmatched transfer-required area credits.';
 modelFields.completeExecutablePathway=false;
 modelFields.rulesNotes.push('International Business has 18 area credits: ECO-4900 (3), FIN-3340 (3), Introduction to International Business in transfer (3), and International Business electives in transfer (9). The last 12 credits have no verified course recommendation.','The official 12-upper-credit area minimum remains an aggregate requirement. The six named upper-level area credits leave at least six upper-level credits to find among the twelve unmatched transfer-required credits; an introductory-title course is not assumed lower or upper level.','This is a full-requirement starting outline, not a fully mapped or executable transfer plan. The standard 15-credit TESU residency route, 105-credit derived outside ceiling and distinct 90-credit combined alternative cap remain unchanged.');
 const at=modelFields.curriculumSections.findIndex(section=>section.parentId==='elective');
 modelFields.curriculumSections.splice(at,0,{id:'tesu-'+TESU_IB_SLUG+'-required',title:'International Business Requirements',parentId:'major',requirementIds:area.slice(0,3).map(r=>r.id),sourceId:degree.source.id},{id:'tesu-'+TESU_IB_SLUG+'-electives',title:'International Business Electives',parentId:'major',requirementIds:area.slice(3).map(r=>r.id),sourceId:degree.source.id});
 const requirements=[...blocks.requirements.filter(r=>!r.freeElective),...area,...blocks.requirements.filter(r=>r.freeElective)];
 assert.equal(requirements.length,40);assert.equal(requirements.reduce((n,r)=>n+r.credits,0),120);
 const inherited=await read('content/pathway-kits/tesu/programs/bs-healthcare-management.json'),basis=await loadTESUBusinessPriceBasis();sources.push(basis.tuitionSource);
 modelFields.tuitionComparison={...copy(inherited.modelFields.tuitionComparison),modelId:TESU_IB_MODEL,checkedOn:TESU_IB_DATE,catalogIdentity:copy(modelFields.catalogIdentity)};
 const review={status:'reviewed',reviewer:'DegreeSteps primary-source review',reviewedOn:TESU_IB_DATE,method:'Exact current degree and complete individual course bodies; independently re-proven shared blocks. Four transfer-required slots have no invented course code or recommendation.'};
 const equivalencies=await read('content/pathway-kits/tesu/equivalencies.json');
 const context={...modelFields,school:'Thomas Edison State University',creditSystem:'semester',totalCredits:120,catalog:TESU_BUSINESS_CATALOG,requirements};
 const usedRows=equivalencies.equivalencies.filter(reviewedRows).filter(row=>requirements.some(requirement=>placementKind(context,requirement,row)));
 const placementSources=usedRows.flatMap(row=>[...(row.sourceIds||[]),...(row.extra?.sourceIds||[]),...(row.extra?.eligibilityReview?.sourceIds||[]),...(row.extra?.courseEligibilityResolution?.sourceIds||[])]);
 const program={kind:'pathway-kit-program',version:1,slug:TESU_IB_SLUG,modelId:TESU_IB_MODEL,routeIds:['tesu-'+TESU_IB_SLUG],title:'B.S. in International Business',level:'bachelor',catalog:TESU_BUSINESS_CATALOG,totalCredits:120,modalities:['online'],review,policies,modelFields,modelSourceIds:unique([...blocks.modelSourceIds,...sources.map(s=>s.id),...sourceRefs(requirements).map(ref=>ref.id),...placementSources,degree.source.id,'tesu-liberal-taxonomy-placement-2026-11-26']),requirements};
 const manifest=await read('content/factory-manifests/tesu.json'),template=copy(manifest.programs.find(p=>p.slug==='bs-healthcare-management'));
 const manifestEntry={...template,slug:program.slug,modelId:program.modelId,routeIds:copy(program.routeIds),title:program.title,programPath,outputPath:'content/curricula/tesu-international-business.json',authoringReview:review,stages:['course-placements','business-metadata'],sourceRefs:{degree:copy(modelFields.catalogIdentity),modelSourceIds:copy(program.modelSourceIds)},pricing:{comparison:copy(modelFields.tuitionComparison),rateIds:['tesu-standard-business-expansion-20261205']},context:{fitReviewIds:['tesu-standard-online-undergraduate-scheduled-reviewed-20261205'],requirementReviewIds:['tesu-'+TESU_IB_SLUG+'-requirements-business-expansion-20261205'],requirementsPath:'content/discovery/tesu-program-requirements.json'},curriculum:{majorRequirements:manifestMajorRequirements(program),constraints:manifestConstraints(program),policies:copy(policies)},placementBasis:{kind:'reviewed-business-primary',capture:degree.source.capture,degreeSourceId:degree.source.id,freeElectiveCredits:15},metadataBasis:{degreePath:new URL(degree.source.url).pathname.replace(/^\/en\//,'/').replace(/\/$/,'')}};
 manifestEntry.discovery={field:'business',fields:['business']};delete manifestEntry.authoring;validateProgramManifest({...manifest,programs:[manifestEntry]});
 return{program,manifestEntry,sources};
}

export async function authorTESUInternationalBusiness({check=false}={}){
 const result=await buildTESUInternationalBusinessOutline(),school=await read('content/pathway-kits/tesu/school.json'),manifest=await read('content/factory-manifests/tesu.json');
 for(const source of result.sources){const old=school.sources.find(s=>s.id===source.id);if(old)assert.deepEqual(old,source);else school.sources.push(source);}
 if(!school.programOrder.includes(TESU_IB_SLUG))school.programOrder.push(TESU_IB_SLUG);
 if(!school.publish.documents.some(d=>d.programs.includes(TESU_IB_SLUG)))school.publish.documents.push({path:result.manifestEntry.outputPath,programs:[TESU_IB_SLUG],checkedOn:TESU_IB_DATE,sources:false,routes:[{id:'tesu-'+TESU_IB_SLUG,title:result.program.title,school:school.name,schoolId:school.id,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['career-growth','change-career'],paceModel:'course-term',url:result.manifestEntry.sourceRefs.degree.sourceUrl,sourceId:result.manifestEntry.sourceRefs.degree.sourceId,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:TESU_IB_DATE,notes:['Full official requirements; twelve transfer-required major credits await reviewed matches.']}]});
 const prior=manifest.programs.find(p=>p.slug===TESU_IB_SLUG);if(prior)assert.deepEqual(prior,result.manifestEntry,'The source-bound manifest is immutable under a replay');else manifest.programs.push(result.manifestEntry);
 if(check){const actual=await read(programPath);for(const field of ['slug','modelId','routeIds','title','level','catalog','totalCredits','modalities','review','policies','modelFields'])assert.deepEqual(actual[field],result.program[field],field);for(const row of result.program.requirements){const saved=actual.requirements.find(r=>r.id===row.id);assert(saved);const{optionRows,...academic}=row,{optionRows:_,...savedAcademic}=saved;assert.deepEqual(savedAcademic,academic);if(row.transferRequired)assert.deepEqual(saved.optionRows,[]);}assert.deepEqual(await read('content/pathway-kits/tesu/school.json'),school);assert.deepEqual(await read('content/factory-manifests/tesu.json'),manifest);}
 else for(const [path,value]of [[programPath,result.program],['content/pathway-kits/tesu/school.json',school],['content/factory-manifests/tesu.json',manifest]])await writeFile(resolve(root,path),JSON.stringify(value,null,2)+'\n');
 return{modelId:TESU_IB_MODEL,requirements:40,totalCredits:120,transferRequiredCredits:12,newReceivingAwards:0,publicationPromotion:false,check};
}
if(isMain(import.meta))console.log(JSON.stringify(await authorTESUInternationalBusiness({check:process.argv.includes('--check')})));
