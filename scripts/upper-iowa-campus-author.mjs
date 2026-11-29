/** Source-grounded Upper Iowa Fayette BSBA ledger; shared provider identities are reused and missing citations are bound locally. */
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeJSON} from './pathway-factory/lib.mjs';
import {CONNECTED_WEB_FORMAT,validateConnectedWebCapture} from './pathway-factory/connected-web.mjs';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'content/pathway-kits/upper-iowa');
const checked='2026-11-29',catalog='2025–2026 curriculum; 2026 Fayette Express launch';
const ids={program:'upper-iowa-campus-bsba-current',ppe:'upper-iowa-campus-catalog-ppe-2025-26',policy:'upper-iowa-campus-catalog-policies-2025-26',guide:'upper-iowa-campus-niacc90-guide-2026',campus:'upper-iowa-campus-fayette-current',launch:'upper-iowa-campus-express-launch-2026'};
const source=(id,title,url,roles)=>({id,title,url,checked,kind:'university',roles,publisher:'Upper Iowa University'});
const sources=[
 source(ids.program,'Business Administration: current 90-credit and 120-credit pathways','https://uiu.edu/academics/programs/business-administration/',['curriculum','transfer-policy','program-availability']),
 source(ids.ppe,'2025–2026 official catalog: Peacock Professional Experience','https://uiu.edu/wp-content/uploads/000-25-26-Print-Catalog-V1.3-Combined-No-Course-Desc.pdf#pages=25-28,234-239',['general-education','curriculum']),
 source(ids.policy,'2025–2026 official catalog: undergraduate transfer and prior learning','https://uiu.edu/wp-content/uploads/000-25-26-Print-Catalog-V1.3-Combined-No-Course-Desc.pdf#pages=25-28,234-239',['transfer-policy','residency','grade-policy']),
 source(ids.guide,'January 2026 NIACC articulation: 90-credit Business Administration, General Business','https://uiu.edu/wp-content/uploads/NIACC-Business-Transfer-Major-AA-to-90-credit-Bus-Admin-2025-26.pdf',['curriculum','upper-level-policy']),
 source(ids.campus,'Fayette campus identity and published 2026–2027 course schedule','https://uiu.edu/locations/fayette/',['campus-identity','course-availability']),
 source(ids.launch,'Official 90-credit BSBA launch and Fayette Fall 2026 availability','https://uiu.edu/news-events/upper-iowa-university-launches-new-90-credit-bachelors-degree-in-business-administration/',['program-availability','transfer-policy'])
];
const courseSource=code=>'upper-iowa-campus-course-'+code.toLowerCase().replaceAll(' ','-');
const courseUrl=code=>'https://uiu.edu/academics/courses/'+code.toLowerCase().replaceAll(' ','-')+'/';
const electiveReplacements=[
 {previousCode:'ANTH 110',code:'ART 211',title:'Art History I',providerCode:'SOPH-0006'},
 {previousCode:'COMM 107',code:'HIST 110',title:'American History to 1877',providerCode:'SOPH-0022'},
 {previousCode:'COMM 221',code:'HIST 111',title:'American History since 1877',providerCode:'SOPH-0025'},
 {previousCode:'SOC 240',code:'GRAF 112',title:'Introduction to Graphic Design',providerCode:'SOPH-0009'},
 {previousCode:'ART 100',code:'IS 102',title:'Intro Computer Applications and Technology',providerCode:'SOPH-0023'},
 {previousCode:'ENG 125',code:'CJ 224',title:'Introduction to Criminal Justice',providerCode:'SOPH-0090'},
 {previousCode:'MUS 100',code:'EDU 142',title:'Human Growth/Develop/Guidance',providerCode:'SOPH-0078'},
 {previousCode:'PHIL 150',code:'BA 474',title:'Organizational Behavior',providerCode:'SOPH-0083',upper:true,prerequisites:['BA 210']}
];
const providerIdentityPages={
 'SOPH-0006':['Art History I','https://www.sophia.org/online-courses/humanities/art-history-i/'],
 'SOPH-0008':['Approaches to Studying Religions','https://www.sophia.org/online-courses/humanities/approaches-to-studying-religions/'],
 'SOPH-0009':['Visual Communications','https://www.sophia.org/online-courses/english-and-communication/visual-communications/'],
 'SOPH-0020':['Introduction to Ethics','https://www.sophia.org/online-courses/humanities/introduction-to-ethics/'],
 'SOPH-0022':['U.S. History I','https://www.sophia.org/online-courses/social-science/us-history-i/'],
 'SOPH-0023':['Introduction to Information Technology','https://www.sophia.org/online-courses/computer-science-and-it/introduction-to-information-technology/'],
 'SOPH-0025':['U.S. History II','https://www.sophia.org/online-courses/social-science/us-history-ii/'],
 'SOPH-0048':['Introduction to Psychology','https://www.sophia.org/online-courses/social-science/introduction-to-psychology/'],
 'SOPH-0071':['U.S. Government','https://www.sophia.org/online-courses/social-science/us-government/'],
 'SOPH-0078':['Lifespan Development','https://www.sophia.org/online-courses/social-science/lifespan-development/'],
 'SOPH-0083':['Organizational Behavior','https://www.sophia.org/online-courses/business/organizational-behavior/'],
 'SOPH-0090':['Introduction to Criminal Justice','https://www.sophia.org/online-courses/social-science/introduction-to-criminal-justice/']
};
const providerIdentitySource=code=>'upper-iowa-campus-sophia-'+code.toLowerCase()+'-identity';
for(const [code,[title,url]] of Object.entries(providerIdentityPages))sources.push({...source(providerIdentitySource(code),`Sophia ${title}: original provider identity and semester quantity`,url,['provider-identity','current-offering']),kind:'provider',publisher:'Sophia Learning',provider:'Sophia',courseCodes:[code]});
const courses=[
 ['FYS 120','First Year Seminar','general','success',false],
 ['ENG 101','English Composition I','general','written',false],
 ['ENG 102','English Composition II','general','written',false],
 ['COMM 105','Public Speaking','general','oral',false],
 ['REL 120','Introduction to World Religions','general','human-values-cultural-perspectives',false],
 ['MATH 107','College Algebra','general','quantitative-reasoning',false],
 ['ES 161','Introduction to Environmental Science','general','science',false],
 ['PSY 190','General Psychology','general','social-science',false],
 ['PS 100','U.S. Government','general','civics-ethics-citizenship',false],
 ['ART 212','Art History II','general','creative-expression',false],
 ['ECON 160','Principles of Microeconomics','major','business-core',false],
 ['ECON 161','Principles of Macroeconomics','major','business-core',false],
 ['ACCT 201','Accounting Principles I','major','business-core',false],
 ['ACCT 202','Accounting Principles II','major','business-core',false],
 ['MKT 208','Marketing Principles','major','business-core',false],
 ['BA 210','Management Principles','major','business-core',false],
 ['BA 222','Management Information Systems','major','business-core',false],
 ['MATH 220','Elementary Statistics','major','business-core',false],
 ['BA 302','Business Law and Ethics','major','business-core',false],
 ['FIN 341','Corporate Financial Management','major','business-core',false],
 ['BA 356','Quantitative Analysis for Business II','major','business-core',false],
 ['BA 374','Business Communication','major','business-core',false],
 ['BA 460','Strategic Management','major','business-core',false],
 ['BA 361','Human Resources Management','major','bsba-core',false],
 ['BA 370','Entrepreneurship and Small Business Management','major','bsba-core',false],
 ['BA 423','Production and Operations Management','major','bsba-core',false],
 ['BA 352','Risk Management','major','general-business-emphasis',false],
 ['FIN 310','Money and Capital Markets','major','general-business-emphasis',false],
 ['BA 411','Labor Relations and Negotiation','major','general-business-emphasis',false],
 ['FIN 448','Options Futures and Derivatives','major','general-business-emphasis',false]
];
// These are declared prerequisites, not inferred from matching course titles.
const prereqs={
 'ENG 102':['ENG 101'],'ECON 161':['ECON 160'],'ACCT 201':['MATH 107'],'ACCT 202':['ACCT 201'],
 'BA 222':['BA 210'],'MATH 220':['MATH 107'],'FIN 341':['ECON 161','ACCT 202'],
 'BA 356':['MATH 220'],'BA 374':['ENG 102'],'BA 370':['BA 210'],
 'BA 423':['BA 210','MATH 220'],'FIN 310':['ECON 161'],'BA 411':['BA 210','BA 361'],'FIN 448':['FIN 341']
};
const key=code=>code.toLowerCase().replaceAll(' ','-');
for(const [code,title] of courses)sources.push(source(courseSource(code),`${code}: ${title}; credits and prerequisites`,courseUrl(code),['course-identity','prerequisites']));
for(const {code,title} of electiveReplacements)sources.push(source(courseSource(code),`${code}: ${title}; credits and prerequisites`,courseUrl(code),['course-identity','curriculum','prerequisites']));
const captures=new Map();
const captureDir=resolve(root,'content/source-captures/upper-iowa-campus-2026-11-29');
const nativeReviewPath='content/pathway-kits/upper-iowa/reviews/upper-iowa-elective-native-capture-review-2026-11-29.json';
let nativeReview;
for(const name of await readdir(captureDir))if(name.endsWith('.json')){
 const meta=JSON.parse(await readFile(resolve(captureDir,name),'utf8'));
 if(!meta.url||!meta.sha256)continue;
 const capture='content/source-captures/upper-iowa-campus-2026-11-29/'+name.replace(/\.json$/,'.txt');
 const body=await readFile(resolve(root,capture),'utf8');
 assert.equal(createHash('sha256').update(body).digest('hex'),meta.sha256,'The retained source body must match its content hash');
 let binding={capture,sha256:meta.sha256};
 if(meta.captureFormat===CONNECTED_WEB_FORMAT||meta.toolResponseReceipt){
  nativeReview??=JSON.parse(await readFile(resolve(root,nativeReviewPath),'utf8'));
  assert.equal(nativeReview.kind,'upper-iowa-elective-native-capture-review');assert.equal(nativeReview.version,1);assert.equal(nativeReview.reviewedOn,checked);
  const reviewed=nativeReview.sources.filter(entry=>entry.url===meta.url&&entry.capture===capture);
  assert.equal(reviewed.length,1,'The academic review must independently pin each exact native source');
  const pin=reviewed[0];
  assert.equal(pin.sha256,meta.sha256,'The academic review independently pins the native body hash');
  assert.equal(pin.captureFormat,CONNECTED_WEB_FORMAT);assert.equal(meta.status,null,'A native extraction must not claim an origin HTTP status');
  assert.deepEqual(pin.toolResponseReceipt,meta.toolResponseReceipt,'Do not derive trust from an editable capture sidecar');
  assert.equal(pin.citationRef,meta.citationRef);assert.deepEqual(pin.extraction,meta.extraction);
  await validateConnectedWebCapture({...meta,text:body},{base:root});
  binding={...binding,captureFormat:CONNECTED_WEB_FORMAT,toolResponseReceipt:structuredClone(pin.toolResponseReceipt),citationRef:pin.citationRef,extraction:structuredClone(pin.extraction),originHttpStatus:null,rawBodyCaptured:false,nativeCaptureReview:nativeReviewPath};
 }else assert.equal(meta.status,200,'An origin capture must retain its actual successful HTTP response');
 captures.set(meta.url,{binding,body});
}
for(const s of sources)if(captures.has(s.url)){
 const {binding}=captures.get(s.url);Object.assign(s,binding);
 if(binding.captureFormat===CONNECTED_WEB_FORMAT)assert.equal(nativeReview.sources.find(entry=>entry.url===s.url&&entry.capture===s.capture)?.id,s.id,'The academic review pins the exact source identity');
}
for(const {code,title,providerCode,prerequisites=[]} of electiveReplacements){
 for(const id of [courseSource(code),providerIdentitySource(providerCode)])if(!sources.find(s=>s.id===id)?.capture)throw Error('Capture both the university course and original provider identity before authoring '+code+': '+id);
 const own=captures.get(courseUrl(code)).body;
 assert.ok(own.includes(code+' '+title)&&/Credits:\s*3\b/.test(own),code+': the current UIU course must establish its exact identity and three-credit quantity');
 const declaredPrerequisites=own.match(/Prerequisites:([^\n]*(?:\n\n[ \t]*\*[^\n]*)*)/)?.[1].replace(/\s+/g,' ').trim();
 assert.equal(declaredPrerequisites,prerequisites.length?'* BA 210 (Management Principles)':'none',code+': retain the complete declared UIU prerequisite');
 const [providerTitle,providerUrl]=providerIdentityPages[providerCode],original=captures.get(providerUrl).body;
 assert.ok(original.includes(providerTitle)&&/\b3(?:\.0)?\s+semester credits\b/i.test(original),'The original provider page must independently establish its title and three-semester-credit quantity');
}
const school=JSON.parse(await readFile(resolve(dir,'school.json'),'utf8'));
school.checkedOn=checked;
school.sources=school.sources.filter(x=>!x.id.startsWith('upper-iowa-campus-'));
school.sources.push(...sources.filter(s=>s.capture||s.id===ids.launch||Object.keys(providerIdentityPages).some(code=>s.id===providerIdentitySource(code))).map(s=>s.captureFormat===CONNECTED_WEB_FORMAT?{...s,retrieval:'Complete rendered main body observed through the connected native web tool on 2026-11-29; body and actual tool-response receipt independently pinned by the elective source review and reconstructed with the existing connected-web validator. Origin HTTP status is unknown; no raw origin body is claimed.'}:s.kind==='provider'?{...s,retrieval:'Current public provider offering read with native web and captured from an actual HTTP 200 response on 2026-11-29; original semester quantity checked and exact ACE identity cross-checked against the separate UIU partner row.'}:s));
school.programDefaults={format:'Campus',modalities:['campus'],paceModel:'course-term'};
// Both named ledgers remain held drafts. Do not emit an empty public document.
delete school.publish;
school.programOrder=['bsba-general-business-90-fayette','bsba-general-business-120-fayette'];
school.routes=[...(school.routes||[]).filter(x=>x.id!=='upper-iowa-bsba-general-business-90-fayette'),{id:'upper-iowa-bsba-general-business-90-fayette',title:'Business Administration, B.S. — General Business, 90-credit Fayette',school:'Upper Iowa University',schoolId:'upper-iowa',level:'bachelor',modalities:['campus'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:'https://uiu.edu/academics/programs/business-administration/',sourceId:ids.program,degreeCredits:90,creditUnit:'semester',status:'listed',checkedOn:checked}];
if(!school.routes.some(x=>x.id==='upper-iowa-bsba-general-business-120-fayette'))school.routes.push({...school.routes.find(x=>x.id==='upper-iowa-bsba-general-business-90-fayette'),id:'upper-iowa-bsba-general-business-120-fayette',title:'Business Administration, B.S. — General Business, 120-credit Fayette',degreeCredits:120});
school.routes.sort((a,b)=>{
 const rank=id=>id==='upper-iowa-bsba-general-business-90-fayette'?0:id==='upper-iowa-bsba-general-business-120-fayette'?1:2;
 return rank(a.id)-rank(b.id)||a.id.localeCompare(b.id);
});
const requirements=courses.map(([code,title,category,group,institutionalOnly])=>{
 const id=key(code),upper=Number(code.match(/\d+/)?.[0])>=300;
 const own=sources.find(x=>x.id===courseSource(code)),ownCaptured=Boolean(own?.capture);
 const sourceIds=category==='general'?[ids.ppe]:[ids.program,ids.guide];
 if(ownCaptured)sourceIds.push(own.id);
 if(group==='general-business-emphasis')sourceIds.push(ids.guide,ids.campus);
 const quote=category==='general'?{sourceId:ids.ppe,text:`${code} - ${title} 3 Credit(s)`}:{sourceId:ownCaptured?own.id:ids.program,text:code};
 const requirement={id,code,title,credits:3,category,group,upper,institutionalOnly,sourceIds,quotes:[quote],selectionRequired:false};
 if(prereqs[code])Object.assign(requirement,{prerequisites:prereqs[code].map(key),prerequisiteSourceIds:[ownCaptured?own.id:ids.campus]});
 if(code==='MATH 220')requirement.notes='Named baseline choice for the published BA 256 or MATH 220 business-core requirement. MATH 107 supplies the listed mathematics prerequisite.';
 if(['REL 120','MATH 107','ES 161','PSY 190','PS 100','ART 212'].includes(code))requirement.notes='Named baseline choice from this published PPE category. An approved alternative in the same category may replace this course.';
 if(group==='general-business-emphasis')requirement.notes='Named baseline choice for the four-course General Business emphasis: 300–400-level ACCT/BA/ECON/FIN/HSA/MKT/SA/SCM courses, including at least two at the 400 level. Listed in the 2026–2027 Fayette schedule; future scheduling is subject to change.';
 if(['BA 302','BA 374'].includes(code))requirement.notes='The current degree page and January 2026 guide name this course. Fayette’s 2026–2027 schedule instead lists BA 203/BA 274; their equivalency is unresolved. No Sophia award for the differently numbered course is applied here.';
 if(code==='FYS 120')requirement.notes='Three-credit Fayette First Year Seminar retained. The 24-transfer-credit expectation does not establish an automatic waiver, and the NIACC guide’s one-credit figure conflicts with the catalog and course page.';
 if(code==='BA 460')requirement.notes='Senior standing and within nine credit hours of program completion are required. The 2025–2026 classification rule defines senior as 90 earned credits; no published Express exception was located. Enrollment eligibility needs university confirmation before a finish date can be promised.';
 return requirement;
});
const program={kind:'pathway-kit-program',version:1,slug:'bsba-general-business-90-fayette',modelId:'curriculum-upper-iowa-bsba-general-business-90-fayette',routeIds:['upper-iowa-bsba-general-business-90-fayette'],title:'Business Administration, B.S. — General Business, 90-credit Fayette',level:'bachelor',catalog,totalCredits:90,modalities:['campus'],format:'Fayette campus',review:{status:'draft',reviewer:'DegreeSteps source-grounded campus curriculum review',reviewedOn:checked},policies:{transferMaxCredits:{value:60,creditSystem:'semester',sourceIds:[ids.program,ids.launch],basis:'Express 90-credit BSBA only: up to 51 lower-division plus nine upper-division credits; not the traditional 120-credit transfer policy.'}},modelFields:{catalogYear:'2025–2026 / Fayette Fall 2026 Express launch',catalogIdentity:{kind:'reviewed-official-curriculum-with-current-program-confirmation',label:'2025–2026 PPE and January 2026 BSBA guide; current BSBA page checked November 29, 2026',sourceUrl:'https://uiu.edu/academics/programs/business-administration/',checkedOn:checked},defaultProviders:['Sophia'],institutionMinCredits:30,upperMinCredits:30,coverage:'complete',completeExecutablePathway:false,coverageLabel:'Complete 90-credit General Business ledger with named UIU courses; Sophia options remain conditional on the university’s official evaluation.',policySourceIds:[ids.program,ids.policy,ids.guide,ids.launch],policyEvidence:{externalMaxCredits:{value:60,creditSystem:'semester',sourceIds:[ids.program,ids.launch],scope:'90-credit BSBA Express only; 51 lower-division plus nine upper-division.'},institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[ids.policy],scope:'Actual UIU coursework; ACE/NCCRS and exams do not reduce the institutional minimum.'},upperMinCredits:{value:30,creditSystem:'semester',sourceIds:[ids.program,ids.guide],scope:'30 actual upper-division credits; a 300-level receiving course number does not turn a lower-division Sophia award into upper-level credit.'},alternativeMaxCredits:{value:null,status:'not-separately-stated-for-express',sourceIds:[ids.program,ids.policy],scope:'No separate Express ACE/NCCRS cap was found. The 60 total, 51 lower-division and nine upper-division transfer limits remain enforced by the campus strategy.'}},transferPolicy:{minimumGrade:'C-',sourceIds:[ids.policy],notes:['No transfer grade below C- is accepted, including standalone transferred general education.','ACE/NCCRS recommendations establish eligibility for evaluation; they do not establish a particular degree placement.','AA/AS block treatment in the community-college guide is not inherited by Sophia coursework.']},curriculumSections:[{id:'ppe',title:'Peacock Professional Experience',parentId:'general',requirementIds:requirements.filter(x=>x.category==='general').map(x=>x.id),sourceId:ids.ppe},{id:'business-core',title:'Business core — 39 credits',parentId:'major',requirementIds:requirements.filter(x=>x.group==='business-core').map(x=>x.id),sourceId:ids.program},{id:'bsba-core',title:'Business Administration core — 9 credits',parentId:'major',requirementIds:requirements.filter(x=>x.group==='bsba-core').map(x=>x.id),sourceId:ids.program},{id:'general-business-emphasis',title:'General Business emphasis — 12 credits',parentId:'major',requirementIds:requirements.filter(x=>x.group==='general-business-emphasis').map(x=>x.id),sourceId:ids.program}],rulesNotes:['This Express bachelor’s degree requires 90 total credits; the separate traditional BSBA requires 120.','The ten PPE courses and twenty major courses are distinct in this baseline, so no course credits are counted twice.','General Business requires four 300–400-level business courses and at least two at the 400 level. BA 352, FIN 310, BA 411 and FIN 448 are the named baseline choices.','The model retains MATH 107 before MATH 220; published placement-score and transfer-equivalent alternatives remain individual eligibility decisions.','Sophia FIN 341 and BA 361 matches transfer as lower-division credit. Their upper-level contribution is explicitly zero.','No Study.com or StraighterLine options are inferred from partnership marketing.','The 30-UIU-credit graduation floor is not a promise that this particular provider pathway leaves only 30 credits.','A one-year finish is not established: remaining course requirements, senior standing, exact course numbering, prerequisites and the current schedule must all fit.'],unresolved:['The authoritative digital catalog is inaccessible to the source capture, and the current curriculum and Fayette schedule disagree on BA 302/203 and BA 374/274.','Current Fayette-specific confirmation of any major-residency and final-credit residency requirements is still needed.','Institutional per-course graduation minimums, overall and major GPA requirements need current degree-policy confirmation; the transfer C- rule is separately documented.']},requirements};
Object.assign(program.modelFields.policyEvidence,{
 lowerDivisionTransferMaxCredits:{value:51,creditSystem:'semester',sourceIds:[ids.program],scope:'90-credit Express BSBA only.'},
 upperDivisionTransferMaxCredits:{value:9,creditSystem:'semester',sourceIds:[ids.program],scope:'90-credit Express BSBA only; upper level must be established by the accepted award.'}
});
program.modelFields.unresolved.push('BA 460 requires senior standing, but the available Fayette classification policy defines senior as 90 earned credits; no Express-specific adjustment or exception was located.');
program.modelFields.campusFinishStrategy={
 status:'conditional-course-plan',campus:'Fayette, Iowa',sourceIds:[ids.campus,ids.program,ids.guide,courseSource('BA 356'),courseSource('BA 460')],
 outsideCreditsInNamedScenario:45,remainingUniversityCreditsInNamedScenario:45,outsideUpperCreditsInNamedScenario:0,remainingUniversityUpperCreditsInNamedScenario:30,
 admissionPreparation:['Have UIU evaluate the exact Sophia course versions and award lower-division credit for FIN 341 and BA 361.','Complete or establish eligibility for MATH 107 before MATH 220, and complete MATH 220 before the fall session 2 BA 356 offering.','Confirm the BA 302/203 and BA 374/274 numbering differences and BA 460 Express eligibility before committing to a finish date.'],
 publishedSessionAnchors:[{session:1,courses:['FYS 120','MATH 107','BA 352']},{session:2,courses:['COMM 105','BA 356','BA 370','FIN 310']},{session:3,courses:['BA 222','MATH 220']},{session:4,courses:['COMM 105','MATH 220','BA 411','BA 423','FIN 448','BA 460']}],
 schedulingNotes:['These are published 2026–2027 availability anchors, not a registration schedule or future seat guarantee.','BA 356 is listed in fall session 2, while campus MATH 220 is listed in spring sessions 3 and 4. A student who still needs statistics cannot assume the listed campus sequence finishes within one academic year.','The modeled nine lower-division UIU credits in FYS 120, COMM 105 and MATH 107, plus BA 222 and MATH 220, are part of the 45 remaining credits; they are not waived by a provider partnership.','A campus plan can blend UIU online/self-paced courses, as the Fayette page states, but this model does not promise specific online term availability.','BA 302 and BA 374 have no exact entry in the retrieved 2026–2027 Fayette schedule. BA 203 and BA 274 are held as different course codes until UIU establishes their equivalence.','The 30-credit UIU minimum requires a valid 60-credit accepted transfer allocation, including nine actual upper-division transfer credits; it is not the result of this 45-credit Sophia scenario.'],
 oneYearCompletionVerified:false
};
program.modelFields.campusFinishStrategy.schedulingNotes.push('BA 411 and FIN 448 share the published session 4 9:25–10:40 M/T/R/F classroom time. They require different terms or a separately confirmed UIU distance-learning arrangement.');
program.format='Campus';
program.review.status='draft';
program.review.reviewNotes='The complete named 90-credit ledger has been internally checked. It remains a draft and is excluded from factory publication because Express capstone eligibility, current degree policies and the BA 302/203 and BA 374/274 numbering differences are unresolved. A one-year finish is not approved.';
program.modelFields.catalogIdentity.kind='official-curriculum-draft-with-unresolved-degree-policy';
program.modelFields.coverageLabel='Draft complete 90-credit General Business ledger with named UIU courses. Degree policies, Express capstone eligibility and course numbering remain unresolved; Sophia awards are conditional.';
const commonPolicyReview=[
 {field:'currentDegreeCompletionRules',status:'unverified',message:'Current Fayette BSBA institutional per-course graduation minimums, overall and major GPA, major residency and final-credit residency need degree-specific confirmation. The separately documented C- transfer minimum does not resolve those rules.',sourceIds:[ids.policy,ids.program]},
 {field:'requiredCourseNumbering',status:'unresolved',message:'The current BSBA curriculum names BA 302 and BA 374, while the published Fayette schedule names BA 203 and BA 274. Exact equivalence, applicability and level are not established.',sourceIds:[ids.program,ids.campus]}
];
program.modelFields.policyReview=[...commonPolicyReview,{field:'expressCapstoneEligibility',status:'unresolved',message:'BA 460 requires senior standing and within nine credits of completion, while the available Fayette classification defines senior as 90 earned credits. No Express 90-credit exception has been established.',sourceIds:[courseSource('BA 460'),ids.policy,ids.program]},
 {field:'alternativeMaxCredits',status:'unverified',question:'Does the Express BSBA impose an ACE/NCCRS or other alternative-credit limit separate from its 60 total, 51 lower-division and nine upper-division transfer limits?',message:'The current Express policy does not separately state a combined alternative-credit ceiling. Do not inherit the traditional 120-credit degree ceiling.',sourceIds:[ids.program,ids.policy]}];
await mkdir(resolve(dir,'programs'),{recursive:true});
await writeFile(resolve(dir,'school.json'),JSON.stringify(school,null,2)+'\n');
await writeFile(resolve(dir,'programs',program.slug+'.json'),JSON.stringify(program,null,2)+'\n');
// Normalize one exact named row that the generic importer held only because the
// partner table writes "Art 212" rather than its usual all-capitals course code.
const equivalencies=JSON.parse(await readFile(resolve(dir,'equivalencies.json'),'utf8'));
const sharedSophia=JSON.parse(await readFile(resolve(dir,'../providers/sophia.json'),'utf8'));
equivalencies.conditionLibrary={...equivalencies.conditionLibrary,
 'upper-iowa-campus-transfer-minimum-grade':'Transfer grades below C- are not accepted, including standalone general education. Provider pass/fail credit remains subject to UIU evaluation.',
 'upper-iowa-campus-sophia-lower-division':'UIU’s Sophia partner table states that this match transfers as lower-division credit; it contributes no upper-division credits despite the receiving course number.'
};
const art=equivalencies.equivalencies.find(x=>x.code==='SOPH-0029');
if(art){art.status='published';art.receivingCode='ART 212';art.receivingTitle='Art History II';art.mappingReviewId='upper-iowa-campus-named-row-review-2026-11-29';art.extra={...art.extra,upper:false};delete art.extra.candidateReason;}
for(const row of equivalencies.equivalencies){
 const identity=sources.find(s=>s.id===providerIdentitySource(row.code));
 const isNewElective=electiveReplacements.some(choice=>choice.providerCode===row.code);
 const original=sharedSophia.courses.find(course=>course.code===row.code);
 if(identity){
  const sourceUpper=isNewElective?original?.sourceUpper:false;
  row.identity={...row.identity,identitySourceIds:isNewElective?[...new Set([...(original?.identitySourceIds||[]),...(row.identity?.identitySourceIds||[]),identity.id])]:[identity.id],sourceCreditStatus:'verified',sourceCreditVerification:{credits:3,creditSystem:'semester',sourceIds:[identity.id]},sourceCreditBasis:'Original Sophia course title and three-semester-credit quantity from its current provider course page; exact ACE identity matched to the provider’s UIU partner row. The receiving UIU award remains separately grounded in that partner table.',aceId:row.code,...(sourceUpper===undefined?{}:{sourceUpper}),identityReviewId:isNewElective?'upper-iowa-elective-native-capture-review-2026-11-29':'upper-iowa-campus-provider-identities-2026-11-29',identityCheckedOn:checked};
  if(isNewElective&&sourceUpper===undefined)delete row.identity.sourceUpper;
 }
 if(requirements.some(r=>r.code===row.receivingCode)){
  row.extra={...row.extra,upper:false};
  row.conditionIds=[...new Set([...(row.conditionIds||[]),'upper-iowa-campus-transfer-minimum-grade',...(['FIN 341','BA 361'].includes(row.receivingCode)?['upper-iowa-campus-sophia-lower-division']:[])])];
  row.conditionSourceIds=[...new Set([...(row.conditionSourceIds||[]),ids.policy])];
 }
 if(['PHIL 202','SOC 110',...electiveReplacements.map(choice=>choice.code)].includes(row.receivingCode)){
  row.extra={...row.extra,upper:false};
  row.conditionIds=[...new Set([...(row.conditionIds||[]),'upper-iowa-campus-transfer-minimum-grade',...(row.receivingCode==='BA 474'?['upper-iowa-campus-sophia-lower-division']:[])])];
  row.conditionSourceIds=[...new Set([...(row.conditionSourceIds||[]),ids.policy])];
 }
}
await writeJSON(resolve(dir,'equivalencies.json'),equivalencies,['equivalencies']);
const conventionalPath=resolve(dir,'programs/bsba-general-business-120-fayette.json');
const conventional=JSON.parse(await readFile(conventionalPath,'utf8'));
for(const {previousCode,code,title,providerCode,upper=false,prerequisites=[]} of electiveReplacements){
 const index=conventional.requirements.findIndex(row=>row.code===previousCode||row.code===code);
 if(index<0)throw Error('Missing elective replacement slot for '+code);
 const evidence=sources.find(s=>s.id===courseSource(code));
 const identity=sources.find(s=>s.id===providerIdentitySource(providerCode));
 if(!evidence?.capture||!identity?.capture)throw Error('Capture both the university course and original provider identity before authoring '+code);
 conventional.requirements[index]={id:'elective-'+key(code),code,title,credits:3,category:'elective',group:'additional-electives',upper,institutionalOnly:false,sourceIds:[evidence.id,'upper-iowa-campus-dmacc120-guide-2026'],quotes:[{sourceId:evidence.id,text:code+' '+title},{sourceId:evidence.id,text:'Credits: 3'}],institutionOptions:[{code,title,credits:3,upper,sourceIds:[evidence.id]}],selectionRequired:false,notes:'Named three-credit elective from the current UIU course page, distinct from every PPE and major course in this baseline. The exact UIU-specific Sophia receiving match is conditional and contributes no upper-division credit. This choice fills the 120-credit elective balance; it does not add a PPE category requirement.',...(prerequisites.length?{prerequisites:prerequisites.map(key),prerequisiteSourceIds:[evidence.id]}:{})};
}
conventional.modelFields.curriculumSections.find(section=>section.id==='additional-electives').requirementIds=conventional.requirements.filter(row=>row.group==='additional-electives').map(row=>row.id);
Object.assign(conventional.modelFields.campusFinishStrategy,{outsideCreditsInNamedScenario:75,remainingUniversityCreditsInNamedScenario:45,outsideUpperCreditsInNamedScenario:0,remainingUniversityUpperCreditsInNamedScenario:30});
conventional.modelFields.campusFinishStrategy.admissionPreparation=conventional.modelFields.campusFinishStrategy.admissionPreparation.map(note=>
 note.startsWith('Have UIU evaluate the exact Sophia course versions')?'Have UIU evaluate the exact Sophia course versions, including all ten named elective matches, and award lower-division credit for FIN 341, BA 361 and BA 474.':note);
conventional.modelFields.rulesNotes=conventional.modelFields.rulesNotes.map(note=>note.startsWith('Sophia FIN 341 and BA 361 matches')?'Sophia FIN 341, BA 361 and BA 474 matches transfer as lower-division credit. Their upper-level contribution is explicitly zero; the original provider level remains a separate source fact.':note);
conventional.modelFields.campusFinishStrategy.schedulingNotes=conventional.modelFields.campusFinishStrategy.schedulingNotes.map(note=>
 note.startsWith('The named scenario contains ')?'The named scenario contains 75 conditional Sophia credits and 45 remaining UIU credits, including 30 actual upper-division UIU credits. The elective choices complete the 120-credit balance and are not additional degree requirements.':
 note.startsWith('The baseline elective scenario ')?'The baseline elective scenario uses ten exact UIU-specific Sophia matches for ART 211, HIST 110, HIST 111, PHIL 202, GRAF 112, IS 102, CJ 224, EDU 142, BA 474 and SOC 110. BA 474 requires BA 210, already in the business core, and its Sophia award transfers as lower-division credit. No generic elective award or differently numbered course is substituted.':
 note.startsWith('The 30-credit UIU minimum is ')?'The 30-credit UIU minimum is a university floor. It is not the result of this 75-credit Sophia scenario.':note);
conventional.format='Campus';
conventional.review.status='draft';
conventional.review.reviewNotes='The complete named 120-credit ledger and elective balance have been internally checked against the March 2026 official guide. It remains a draft and is excluded from factory publication pending current degree-policy confirmation and resolution of BA 302/203 and BA 374/274. The published schedule has prerequisite and classroom-time conflicts; a one-year finish is not approved.';
conventional.modelFields.catalogIdentity.kind='official-curriculum-draft-with-unresolved-degree-policy';
conventional.modelFields.coverageLabel='Draft complete 120-credit General Business ledger with named UIU courses. Current degree policies and course numbering remain unresolved; Sophia awards are conditional.';
conventional.modelFields.policyReview=structuredClone(commonPolicyReview);
for(const s of conventional.sources||[])if(captures.has(s.url)){
 Object.assign(s,captures.get(s.url).binding);
 s.retrieval='Official six-page PDF read with native web and captured from an actual HTTP 200 response on 2026-11-29; the named business curriculum, Additional Electives and 120-credit total were checked against the preserved text.';
}
await writeFile(conventionalPath,JSON.stringify(conventional,null,2)+'\n');
console.log(JSON.stringify({modelId:program.modelId,requirements:requirements.length,credits:requirements.reduce((a,x)=>a+x.credits,0),status:program.review.status}));
