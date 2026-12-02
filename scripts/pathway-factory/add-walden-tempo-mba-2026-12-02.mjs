/**
 * Adds Walden University's Tempo Learning® (competency-based, subscription) Master of Business Administration (MBA) (coverage gap fill, 2026-12-02).
 * Ledger: Walden University Catalog 2025-2026 (February 2026) PDF pp. 739-742 (Tempo Learning® Program): nine core competency courses (27 credits) and one capstone (3 credits); WMBA 4990 Business Essentials carries 0 credits and is not a plan row; 30 total semester credits.
 * Transfer policy: Student Handbook "Master of Business Administration (MBA)" box. Pricing: Handbook Tempo Learning® Tuition and Program Fees pages. This is a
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
const SLUG='mba-tempo',CHECKED='2026-12-02',RECHECK='2027-03-01';
const TCAT='walden-catalog-2025-26-feb-2026-tempo-mba',TUIT='walden-handbook-tempo-tuition',FEES='walden-handbook-program-fees',HB='walden-handbook-mba-transfer';
const CAT_URL='https://academics.waldenu.edu/ld.php?content_id=84025776';
const CAT_EDITION='Walden University Catalog 2025-2026 (February 2026): “This document reflects the student catalog as of February 24, 2026.” Pages 739-742.';
const HB_EDITION='Walden Student Handbook (web), accessed 2026-12-02';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources (URL, capture, edition, accessed, document hash, recheck-by).
const school=readOr('school.json',null);if(!school)throw Error('Walden kit missing');
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const newSources=[
 src(TCAT,'Walden University Catalog 2025-2026 (February 2026): Master of Business Administration (MBA), Tempo Learning® Program','66d74b80b5a4e1eb',['curriculum','policy'],CAT_EDITION),
 src(HB,'Walden University Student Handbook: Master of Business Administration (MBA) transfer of credit','e945a75460c1de0f',['policy'],HB_EDITION)];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
for(const id of [TUIT,FEES])if(!school.sources.some(s=>s.id===id))throw Error('Missing existing source '+id);
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};
const q={
 total:must(TCAT,'30 total semester credits'),core:must(TCAT,'Core competencies (27 semester credits)'),capstone:must(TCAT,'Capstone Competency (3 semester credits)'),
 cbe:must(TCAT,'Students progress through the Tempo Learning® model by successfully passing competency assessments.'),
 same:must(TCAT,'Students earn the same Walden degree whether they choose the course-based or the competency based modality.'),
 hbSem:must(HB,'Students beginning program prior to May 2024 Eligible for Transfer : 15 semester credits'),hbNo:must(HB,'No waiver or transfer of credit accepted for : WMBA 6000 or WMBA 6990.'),hbNew:must(HB,'Students beginning program in May 2024 or later. Eligible for Transfer : 25 quarter credits'),hbRow1:must(HB,'Students beginning program in May 2024 or later.\nEligible for Transfer : 25 quarter credits\nNo transfer of credit is accepted for : MBAX 4990, MBAX 6000, or MBAX 6990.'),hbRow2:must(HB,'Students beginning program prior to May 2024\nEligible for Transfer : 15 semester credits\nNo waiver or transfer of credit accepted for : WMBA 6000 or WMBA 6990.'),
 subscription:must(TUIT,'Walden\'s Tempo Learning® programs follow a subscription-based pricing format. Students are billed a flat-rate for each 3-month subscription term.'),
 noPerCredit:must(TUIT,'Walden University does not use a cost per credit hour calculation in the Tempo program to determine tuition charges.'),
 feeNow:must(FEES,'Program fee effective before March 1, 2027 $185 per Subscription Period Program Fee'),
 feeLater:must(FEES,'Program fee effective on or after March 1, 2027 $190 per Subscription Period Program Fee')};
q.essentials=must(TCAT,'WMBA 4990 - Business Essentials (0 semester credits)');
const rateBlock=must(TUIT,'Master of Business Administration Tuition rates effective on or after March 1, 2027 $3,100 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $3,100 per 3-Month Subscription Period');
{const t=capText(TUIT);if(!t.includes(norm('Master of Business Administration Tuition rates effective on or after March 1, 2027 $3,100 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $3,100 per 3-Month Subscription Period')))throw Error('rate block missing');}

// 2. Ledger: nine competency courses (3 semester credits each) plus one capstone, quoted exactly as the catalog prints them.
const core=[['WMBA 6000A','Dynamic Leadership','WMBA 6000A - Dynamic Leadership (3 semester credits)'],
 ['WMBA 6010A','Managing People and Promoting Collaboration','WMBA 6010A - Managing People and Promoting Collaboration (3 semester credits)'],
 ['WMBA 6020A','Fostering a Culture of Innovation','WMBA 6020A - Fostering a Culture of Innovation (3 semester credits)'],
 ['WMBA 6030A','Managing Business Information Systems','WMBA 6030A - Managing Business Information Systems (3 semester credits)'],
 ['WMBA 6695','Communication for Leaders and Managers','WMBA 6695 - Communication for Leaders and Managers* (3 semester credits)'],
 ['WMBA 6040A','Improving Business Performance','WMBA 6040A - Improving Business Performance* (3 semester credits)'],
 ['WMBA 6050A','Accounting for Management Decision Making','WMBA 6050A - Accounting for Management Decision Making (3 semester credits)'],
 ['WMBA 6060A','Marketing for Competitiveness','WMBA 6060A - Marketing for Competitiveness (3 semester credits)'],
 ['WMBA 6070A','Managerial Finance','WMBA 6070A - Managerial Finance (3 semester credits)'],
 ['WMBA 6990A','Capstone: Sustainable Business Practices and Strategies','WMBA 6990A - Capstone: Sustainable Business Practices and Strategies (3 semester credits)',true]];
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
const req=[];
for(const [code,title,text,cap] of core){
 const noTransfer=/^WMBA (6000|6990)/.test(code);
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
 pricing:{model:'subscription',amount:3100,currency:'USD',period:'3 months',
  fees:[{id:'program-fee',label:'Program fee',amount:185,per:'subscription period',currency:'USD'}],
  sourceIds:[TUIT,FEES],sourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',checkedOn:CHECKED,quotes:[q.subscription,rateBlock,q.noPerCredit,q.feeNow,q.feeLater],
  notes:['$3,100 per 3-month subscription period is the published Tempo Master of Business Administration tuition before March 1, 2027, plus a $185 program fee each subscription period. The handbook lists $3,100 and a $190 fee on or after March 1, 2027.','The number of paid subscription periods is the student’s own scenario input; Walden does not price Tempo per credit.'],
  exclusions:['Books, resources and any other fees not named on the handbook pages are not included.','Scholarships and employer aid are not applied.']},
 paceModel:'competency-subscription',learningFormat:'Tempo Learning®',competencyBased:true,selfPaced:true,
 pacePolicy:{subscriptionMonths:3,sourceIds:[TUIT,TCAT],basis:'Self-paced, competency-based Tempo Learning® progression billed in 3-month subscription periods. This is a format opportunity: Walden publishes no completion time, and the number of subscription periods depends on the student.'},
 paceSourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',
 policySourceIds:[TCAT,HB],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 30-semester-credit Tempo Learning® Master of Business Administration (MBA) ledger from the Walden 2025-2026 catalog (February 2026). Master’s program: no outside provider credit is proposed.',
 curriculumSections:[
  {id:'core',title:'Core Competencies (27 semester credits)',parentId:'major',requirementIds:req.filter(r=>r.subgroup==='core').map(r=>r.id),sourceId:TCAT},
  {id:'capstone-competency',title:'Capstone Competency (3 semester credits)',parentId:'major',requirementIds:req.filter(r=>r.subgroup==='capstone').map(r=>r.id),sourceId:TCAT}],
 rulesNotes:[
  'Credit units are semester credits throughout (the Tempo master’s ledger prints “semester credits”).',
  'Tempo Learning® is competency-based: students progress by passing competency assessments, and the degree is the same Walden degree as the course-based program. The self-paced format is an opportunity, not a predicted completion time.',
  'Walden’s handbook MBA transfer box lists “15 semester credits” (students who began before May 2024; no waiver or transfer for WMBA 6000 or WMBA 6990) and “25 quarter credits” (students beginning in May 2024 or later; MBAX codes). The Tempo ledger uses WMBA codes and semester credits, so the 15-semester-credit row is shown, but the handbook does not say which row governs Tempo students; confirm with Walden.',
  'Disclosed source conflict: Walden’s student handbook gives two transfer rules for the MBA: 25 quarter credits for students beginning in May 2024 or later, and 15 semester credits for students who began before May 2024, each with different excluded courses. Walden’s catalog does not say which applies to Tempo Learning students. Confirm with Walden before counting any transfer credit. The estimate assumes no transfer.',
  'Master’s program: Walden’s Office of Degree Acceleration Sophia list is an undergraduate list and is not used. This plan proposes no incoming award.',
  'WMBA 4990 Business Essentials carries 0 semester credits and is not a separate plan row (catalog: “WMBA 4990 - Business Essentials (0 semester credits)”).',
  'Cost is an estimate: $3,100 per 3-month subscription period plus the $185 program fee each period, times the number of periods you enter. The handbook lists the same $3,100 on or after March 1, 2027; the program fee rises to $190. Books and aid are not included.'],
 unresolved:[{kind:'disclosed-source-conflict',topic:'handbook-transfer-rows',status:'disclosed',owner:'DegreeSteps',resolution:'confirm-with-school',estimateAssumesNoTransfer:true,
  message:'Walden’s student handbook gives two transfer rules for the MBA: 25 quarter credits for students beginning in May 2024 or later, and 15 semester credits for students who began before May 2024, each with different excluded courses. Walden’s catalog does not say which applies to Tempo Learning students. Confirm with Walden before counting any transfer credit. The estimate assumes no transfer.',catalogSourceId:TCAT,sourceIds:[HB,TCAT],
  rows:[{id:'may-2024-or-later',credits:25,creditSystem:'quarter',excludedCourses:["MBAX 4990", "MBAX 6000", "MBAX 6990"],sourceId:HB,quote:q.hbRow1.text},
   {id:'before-may-2024',credits:15,creditSystem:'semester',excludedCourses:["WMBA 6000", "WMBA 6990"],sourceId:HB,quote:q.hbRow2.text}]}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'Master of Business Administration (MBA) (Tempo Learning®)',level:'master',creditSystem:'semester',catalog:'Walden University Catalog 2025-2026 (February 2026)',totalCredits:30,
 review:{status:'reviewed',reviewer:'Grok Bot (coverage gap fill)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:15,creditSystem:'semester',sourceIds:[HB],quotes:[q.hbSem]}},
 quotes:[q.total,q.core,q.capstone,q.same,q.hbSem,q.hbNo,q.hbNew,q.hbRow1,q.hbRow2,q.subscription],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School route.
school.checkedOn=CHECKED;
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'Master of Business Administration (MBA) (Tempo Learning®)',school:'Walden University',schoolId:ID,level:'master',modalities:['online'],field:'business',fields:['business'],goals:['career-growth','change-career'],paceModel:'competency-subscription',learningFormat:'Tempo Learning®',url:CAT_URL,sourceId:TCAT,degreeUnits:30,degreeCredits:30,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
write('school.json',school);
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total}));
