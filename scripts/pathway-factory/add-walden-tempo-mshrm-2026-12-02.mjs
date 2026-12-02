/**
 * Adds Walden University's Tempo Learning® (competency-based, subscription) MS in Human Resource Management (coverage gap fill, 2026-12-02).
 * Ledger: Walden University Catalog 2025-2026 (February 2026) PDF pp. 749-754 (Tempo Learning® Program): nine core competency courses (27 credits) and one capstone (3 credits); 30 total semester credits.
 * Transfer policy: Student Handbook "MS in Human Resource Management" box. Pricing: Handbook Tempo Learning® Tuition and Program Fees pages. This is a
 * master's program: Walden's Sophia/undergraduate lists do not apply and no outside provider credit is proposed; the plan is a Walden-only
 * ledger priced as a flat subscription. The format is an opportunity, not a predicted pace. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='walden-university',kitDir=path.join(root,'content/pathway-kits',ID);
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const SLUG='ms-human-resource-management-tempo',CHECKED='2026-12-02',RECHECK='2027-03-01';
const TCAT='walden-catalog-2025-26-feb-2026-tempo-mshrm',TUIT='walden-handbook-tempo-tuition',FEES='walden-handbook-program-fees',HB='walden-handbook-mshrm-transfer';
const CAT_URL='https://academics.waldenu.edu/ld.php?content_id=84025776';
const CAT_EDITION='Walden University Catalog 2025-2026 (February 2026): “This document reflects the student catalog as of February 24, 2026.” Pages 749-754.';
const HB_EDITION='Walden Student Handbook (web), accessed 2026-12-02';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources (URL, capture, edition, accessed, document hash, recheck-by).
const school=readOr('school.json',null);if(!school)throw Error('Walden kit missing');
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const newSources=[
 src(TCAT,'Walden University Catalog 2025-2026 (February 2026): MS in Human Resource Management, Tempo Learning® Program','ec6e52e1faa41e67',['curriculum','policy'],CAT_EDITION),
 src(HB,'Walden University Student Handbook: MS in Human Resource Management transfer of credit','477866ae73effd31',['policy'],HB_EDITION)];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
for(const id of [TUIT,FEES])if(!school.sources.some(s=>s.id===id))throw Error('Missing existing source '+id);
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};
const q={
 total:must(TCAT,'30 total credits'),core:must(TCAT,'Core Competencies (27 credits)'),capstone:must(TCAT,'Capstone Competencies (3 credits)'),
 cbe:must(TCAT,'Students progress through the Tempo Learning® model by successfully passing competency assessments.'),
 same:must(TCAT,'Students earn the same Walden degree whether they choose the course-based or the'),
 hbSem:must(HB,'Students beginning program prior to May 2024 Eligible for Transfer: 15 semester credits'),hbNo:must(HB,'No transfer of credit is accepted for: MHRM 6100, MHRM 6101, MHRM 6900, MHRM 6901, and MHRM 6902.'),hbNew:must(HB,'Students beginning program in May 2024 or later. Eligible for Transfer: 25 quarter credits'),hbRow1:must(HB,'Students beginning program in May 2024 or later.\nEligible for Transfer: 25 quarter credits\nNo transfer of credit is accepted for: MSHR 6101, MSHR 6901, and MSHR 6902.'),hbRow2:must(HB,'Students beginning program prior to May 2024\nEligible for Transfer: 15 semester credits\nNo transfer of credit is accepted for: MHRM 6100, MHRM 6101, MHRM 6900, MHRM 6901, and MHRM 6902.'),
 subscription:must(TUIT,'Walden\'s Tempo Learning® programs follow a subscription-based pricing format. Students are billed a flat-rate for each 3-month subscription term.'),
 noPerCredit:must(TUIT,'Walden University does not use a cost per credit hour calculation in the Tempo program to determine tuition charges.'),
 feeNow:must(FEES,'Program fee effective before March 1, 2027 $185 per Subscription Period Program Fee'),
 feeLater:must(FEES,'Program fee effective on or after March 1, 2027 $190 per Subscription Period Program Fee')};
q.track1=must(TCAT,'Note: MS in Human Resource Management (Competency Based) is available for Track 1 only.');q.cap6902=must(TCAT,'MHRM 6902 - Capstone: Meeting SHRM Competencies (3 semester credits)');
const rateBlock=must(TUIT,'MS in Human Resource Management For students starting on or after March 2026 Tuition rates effective on or after March 1, 2027 $4,100 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $4,000 per 3-Month Subscription Period');
{const t=capText(TUIT);if(!t.includes(norm('MS in Human Resource Management For students starting on or after March 2026 Tuition rates effective on or after March 1, 2027 $4,100 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $4,000 per 3-Month Subscription Period')))throw Error('rate block missing');}

// 2. Ledger: nine competency courses (3 semester credits each) plus one capstone, quoted exactly as the catalog prints them.
const core=[['MHRM 6101','Foundations of Human Resource Management','MHRM 6101 - Foundations of Human Resource Management* (3 semester credits)'],
 ['MHRM 6201','Individual and Organizational Performance Management','MHRM 6201 - Individual and Organizational Performance Management* (3 semester credits)'],
 ['MHRM 6301','Legal and Regulatory Environment','MHRM 6301 - Legal and Regulatory Environment* (3 semester credits)'],
 ['MHRM 6401','Human Resource Analytics','MHRM 6401 - Human Resource Analytics* (3 semester credits)'],
 ['MHRM 6501','Conflict Management and Negotiation','MHRM 6501 - Conflict Management and Negotiation* (3 semester credits)'],
 ['MHRM 6601','Benefits, Compensation, and Resource Allocation','MHRM 6601 - Benefits, Compensation, and Resource Allocation* (3 semester credits)'],
 ['MHRM 6701','Strategic Positioning and Social Change','MHRM 6701 - Strategic Positioning and Social Change* (3 semester credits)'],
 ['MHRM 6751','Global and Cultural Effectiveness','MHRM 6751 - Global and Cultural Effectiveness* (3 semester credits)'],
 ['MHRM 6801','Organizational Effectiveness and Leadership','MHRM 6801 - Organizational Effectiveness and Leadership* (3 semester credits)'],
 ['MHRM 6901','Capstone: Strategic Human Resource Management','MHRM 6901 - Capstone: Strategic Human Resource Management (3 semester credits)',true]];
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
const req=[];
for(const [code,title,text,cap] of core){
 const noTransfer=/^MHRM (6101|6901|6902)/.test(code);
 req.push({id:idOf(code),code,title,credits:3,category:'major',group:'major',subgroup:cap?'capstone':'core',upper:false,institutionalOnly:noTransfer,sourceIds:noTransfer?[TCAT,HB]:[TCAT],
  quotes:[cap?q.capstone:q.core,must(TCAT,text),q.cbe,...(noTransfer?[q.hbNo]:[])],institutionOptions:[],
  ...(noTransfer?{notes:'Walden’s handbook accepts no transfer or waiver for this course family, so the competency is completed at Walden.'}:{})});}
{const cap=req.find(r=>r.subgroup==='capstone');cap.prerequisites=req.filter(r=>r.id!==cap.id).map(r=>r.id);cap.prerequisiteSourceIds=[TCAT];cap.prerequisiteNotes='Planned last, after the core competencies (the catalog lists it as the capstone).';}
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==30)throw Error('Ledger totals '+total);
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');

// 3. Policies, pricing, pace (opportunity only) and model fields.
const mf={
 catalogYear:'2025-2026',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'Walden University Catalog 2025-2026 (February 2026), Tempo Learning® Curriculum',sourceUrl:CAT_URL,checkedOn:CHECKED},
 defaultProviders:[],
 institutionMinCredits:15,majorMinInstitutionCredits:0,
 policyEvidence:{
  externalMaxCredits:{value:15,creditSystem:'semester',sourceIds:[HB],quotes:[q.hbSem],scope:'Handbook rule conflict: 15 semester credits for students beginning before May 2024, or 25 quarter credits for students beginning in May 2024 or later. Walden’s catalog does not say which applies to Tempo students, so the lower figure is shown. This plan proposes no incoming award and its estimate assumes no transfer.'},
  institutionMinCredits:{value:15,creditSystem:'semester',sourceIds:[HB,TCAT],quotes:[q.hbSem,q.total],basis:'30 required semester credits less no more than 15 transferable semester credits. This arithmetic floor is not a published residency rule.'}},
 pricing:{model:'subscription',amount:4000,currency:'USD',period:'3 months',
  fees:[{id:'program-fee',label:'Program fee',amount:185,per:'subscription period',currency:'USD'}],
  sourceIds:[TUIT,FEES],sourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',checkedOn:CHECKED,quotes:[q.subscription,rateBlock,q.noPerCredit,q.feeNow,q.feeLater],
  notes:['$4,000 per 3-month subscription period is the published Tempo MS in Human Resource Management (students starting on or after March 2026) tuition before March 1, 2027, plus a $185 program fee each subscription period. The handbook lists $4,100 and a $190 fee on or after March 1, 2027.','The number of paid subscription periods is the student’s own scenario input; Walden does not price Tempo per credit.'],
  exclusions:['Books, resources and any other fees not named on the handbook pages are not included.','Scholarships and employer aid are not applied.']},
 paceModel:'competency-subscription',learningFormat:'Tempo Learning®',competencyBased:true,selfPaced:true,
 pacePolicy:{subscriptionMonths:3,sourceIds:[TUIT,TCAT],basis:'Self-paced, competency-based Tempo Learning® progression billed in 3-month subscription periods. This is a format opportunity: Walden publishes no completion time, and the number of subscription periods depends on the student.'},
 paceSourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',
 policySourceIds:[TCAT,HB],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 30-semester-credit Tempo Learning® MS in Human Resource Management ledger from the Walden 2025-2026 catalog (February 2026). Master’s program: no outside provider credit is proposed.',
 curriculumSections:[
  {id:'core',title:'Core Competencies (27 semester credits)',parentId:'major',requirementIds:req.filter(r=>r.subgroup==='core').map(r=>r.id),sourceId:TCAT},
  {id:'capstone-competency',title:'Capstone Competency (3 semester credits)',parentId:'major',requirementIds:req.filter(r=>r.subgroup==='capstone').map(r=>r.id),sourceId:TCAT}],
 rulesNotes:[
  'Credit units are semester credits throughout (the Tempo master’s ledger prints “semester credits”).',
  'Tempo Learning® is competency-based: students progress by passing competency assessments, and the degree is the same Walden degree as the course-based program. The self-paced format is an opportunity, not a predicted completion time.',
  'Walden’s handbook MS in Human Resource Management transfer box lists “15 semester credits” (students who began before May 2024; MHRM codes) and “25 quarter credits” (students beginning in May 2024 or later; MSHR codes). The Tempo ledger uses MHRM codes and semester credits, so the 15-semester-credit row is shown, but the handbook does not say which row governs Tempo students; confirm with Walden.',
  'Disclosed source conflict: Walden’s student handbook gives two transfer rules for the MS in Human Resource Management: 25 quarter credits for students beginning in May 2024 or later, and 15 semester credits for students who began before May 2024, each with different excluded courses. Walden’s catalog does not say which applies to Tempo Learning students. Confirm with Walden before counting any transfer credit. The estimate assumes no transfer.',
  'Master’s program: Walden’s Office of Degree Acceleration Sophia list is an undergraduate list and is not used. This plan proposes no incoming award.',
  'The Tempo master’s in Human Resource Management is available for Track 1 only (catalog note). The capstone is a choice of MHRM 6901 or MHRM 6902 (catalog: “Choose one of the options below”); MHRM 6901 is shown. The handbook box also says this program “currently allows 15 internal credits to Transfer of Credit”, which is not modeled.',
  'Cost is an estimate: $4,000 per 3-month subscription period plus the $185 program fee each period, times the number of periods you enter. Rates rise to $4,100 and $190 on or after March 1, 2027. Students who started before March 2026 pay a different published rate; this estimate is for students starting on or after March 2026. Books and aid are not included.'],
 unresolved:[{kind:'disclosed-source-conflict',topic:'handbook-transfer-rows',status:'disclosed',owner:'DegreeSteps',resolution:'confirm-with-school',estimateAssumesNoTransfer:true,
  message:'Walden’s student handbook gives two transfer rules for the MS in Human Resource Management: 25 quarter credits for students beginning in May 2024 or later, and 15 semester credits for students who began before May 2024, each with different excluded courses. Walden’s catalog does not say which applies to Tempo Learning students. Confirm with Walden before counting any transfer credit. The estimate assumes no transfer.',catalogSourceId:TCAT,sourceIds:[HB,TCAT],
  rows:[{id:'may-2024-or-later',credits:25,creditSystem:'quarter',excludedCourses:["MSHR 6101", "MSHR 6901", "MSHR 6902"],sourceId:HB,quote:q.hbRow1.text},
   {id:'before-may-2024',credits:15,creditSystem:'semester',excludedCourses:["MHRM 6100", "MHRM 6101", "MHRM 6900", "MHRM 6901", "MHRM 6902"],sourceId:HB,quote:q.hbRow2.text}]}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'MS in Human Resource Management (Tempo Learning®)',level:'master',creditSystem:'semester',catalog:'Walden University Catalog 2025-2026 (February 2026)',totalCredits:30,
 review:{status:'reviewed',reviewer:'Grok Bot (coverage gap fill)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:15,creditSystem:'semester',sourceIds:[HB],quotes:[q.hbSem]}},
 quotes:[q.total,q.core,q.capstone,q.same,q.hbSem,q.hbNo,q.hbNew,q.hbRow1,q.hbRow2,q.subscription],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School route.
school.checkedOn=CHECKED;
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'MS in Human Resource Management (Tempo Learning®)',school:'Walden University',schoolId:ID,level:'master',modalities:['online'],field:'business',fields:['business'],goals:['career-growth','change-career'],paceModel:'competency-subscription',learningFormat:'Tempo Learning®',url:CAT_URL,sourceId:TCAT,degreeUnits:30,degreeCredits:30,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
write('school.json',school);
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total}));
