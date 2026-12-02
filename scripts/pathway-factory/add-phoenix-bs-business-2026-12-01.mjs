/**
 * Adds University of Phoenix's Bachelor of Science in Business (BSB), online (research round 2, 2026-12-01).
 * Ledger: University of Phoenix Online Academic Catalog, Volume 60 (effective July 1, 2026 through June 30, 2027,
 * with updates added December 1, 2026): BSB program pages (PDF pp. 183-185), transfer, Phoenix Success Series,
 * proficiency, Mathematics General Education and General Education category policies (pp. 121-122, 148-151),
 * online tuition and resource fees (pp. 471, 475) and the course format statement (p. 22).
 * Outside options: ONLY rows of the Sophia partner table at phoenix.sophia.org, which University of Phoenix's own
 * alternative-credit page links as "See courses" for Sophia. The table assigns each Sophia course a University of
 * Phoenix "Education Category", not a course, so every row stays conditional and the plan is at the confirmation tier.
 * Conservative choices:
 *  - The 14 required-course-of-study courses (42 credits) and GEN 201 are planned at UOPX (45 credits). Sophia
 *    courses whose titles match a required BSB course (e.g. Financial Accounting, Microeconomics, Business
 *    Communication) are not used anywhere, because UOPX does not accept transfer credit that duplicates a UOPX
 *    course applying to the program.
 *  - General-education picks also satisfy the Pathway B content areas (composition and research writing,
 *    critical thinking, psychology, science), because Sophia credit may not count toward Pathway A placement.
 *  - No math course below college algebra; 1-, 2- and 4-credit Sophia courses are not used.
 * Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='university-of-phoenix',kitDir=path.join(root,'content/pathway-kits',ID);
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const SLUG='bs-business',CHECKED='2026-12-01',RECHECK='2027-03-01';
const BSB='phoenix-catalog-2026-27-bsb',POL='phoenix-catalog-2026-27-transfer-gened-policies',FEES='phoenix-catalog-2026-27-online-tuition-fees',FORMAT='phoenix-catalog-2026-27-course-format',
 SOPHIA='phoenix-sophia-partner-table',ALT='phoenix-alternative-credit-options',TUIT='phoenix-tuition-page';
const PDF='https://www.phoenix.edu/content/dam/edu/degrees/doc/academic-catalog/online.pdf';
const EDITION='University of Phoenix Online Academic Catalog, Volume 60: “Effective July 1, 2026 Through June 30, 2027 With Updates Added: December 1, 2026”';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources: URL, capture, edition, accessed date, document/page hash, recheck date.
const school=readOr('school.json',{kind:'pathway-kit-school',version:1,id:ID,name:'University of Phoenix',creditSystem:'semester',checkedOn:CHECKED,sources:[]});
const src=(id,title,capture,roles,edition,extra={})=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK,...extra});
const newSources=[
 src(BSB,'University of Phoenix Online Academic Catalog 2026-2027: Bachelor of Science in Business (BSB) program requirements, general education, residency and waivers','7035231b97fcd5bd',['curriculum','policy'],EDITION),
 src(POL,'University of Phoenix Online Academic Catalog 2026-2027: Acceptable Transfer Credit, Evaluation of Transfer Credit, Phoenix Success Series, University Proficiency, Mathematics General Education and General Education categories','daec15460956a4b0',['policy','curriculum'],EDITION),
 src(FEES,'University of Phoenix Online Academic Catalog 2026-2027: online tuition rates and resource fees (Locked In Pricing Guarantee)','c5cc111f4c9459cf',['pricing'],EDITION),
 src(FORMAT,'University of Phoenix Online Academic Catalog 2026-2027: online course format (one five- or six-week course at a time)','e87bed9221d912fd',['policy'],EDITION),
 src(SOPHIA,'Sophia partner page for University of Phoenix: Sophia courses and their University of Phoenix Education Category','ba76ea16ca1337ee',['transfer-equivalency'],'phoenix.sophia.org partner page (web, undated), accessed 2026-12-01',{kind:'provider',publisher:'Sophia Learning',evidenceType:'provider-published-equivalency',scope:'Provider-hosted table for University of Phoenix, linked from University of Phoenix’s alternative-credit page; University of Phoenix decides transfer credit when it evaluates the Sophia transcript.'}),
 src(ALT,'University of Phoenix: Alternative credit options (pre-evaluated partner courses; links Sophia’s course list)','67d2927d1aa6bcb5',['policy'],'phoenix.edu page (web, undated), accessed 2026-12-01'),
 src(TUIT,'University of Phoenix: Tuition cost per course (students enrolling on or after November 2, 2026)','902ab59d098f1635',['pricing'],'phoenix.edu tuition page (web), accessed 2026-12-01')];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;s.captureSha256=meta.sha256;
 if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

const q={
 total:must(BSB,'Completion of a minimum of 120 credits that include the following distribution:'),
 genTotal:must(BSB,'General Education: 36 credits'),electives:must(BSB,'Electives: 42 credits'),core:must(BSB,'Required Course of Study: 42 credits'),
 upper:must(BSB,'A minimum of 30 upper division credits.'),gpa:must(BSB,'A minimum grade point average (GPA) of 2.0.'),
 genAreas:must(BSB,'A minimum of 36 of the 120 credits must be in the general educa- tion areas approved by the University.'),
 means:must(BSB,'With the exception of GEN 201, general education and elective course requirements may be satisfied using any of the following means:'),
 meansTransfer:must(BSB,'Activities that are acceptable in transfer to the University'),
 gen201First:must(BSB,'Students placed in Pathway A or Pathway B are required to successfully complete GEN 201 prior to proceeding into additional coursework in their programs.'),
 pssAfter:must(BSB,'Following GEN 201, Pathway B students must complete the requirements outlined in the Phoenix Success Series policy.'),
 residency:must(BSB,'The University requires that a minimum of 30 credits from a combination of required course of study,'),
 residency2:must(BSB,'elective courses must be completed at UOPX.'),
 waiveMax:must(BSB,'Students in this program may waive a maximum of 12 credits from the required course of study.'),
 noWaive:must(BSB,'The following course(s) may not be waived: BUS 475'),
 waiveComparable:must(BSB,'The activity must be comparable in content and semester academic credits to the University course it is replacing'),
 pathwayA:must(BSB,'Provide documentation of 39 or more transferrable credits from a college or university with approved institutional accreditation through official transcripts'),
 pathwayRecord:must(BSB,'Have 39 or more successfully completed credits on their University of Phoenix student record, including transferrable credits previously evaluated by UOPX and credits successfully completed at UOPX'),
 pathwayB:must(BSB,'Applicants who meet any of the following criteria will be placed in Pathway A; all other applicants will be placed in Pathway B.'),
 modify:must(BSB,'The University reserves the right to modify the required course of study.'),
 ace:must(POL,'Credit recommendations from the American Council on Educa- tion (ACE)'),
 unofficial:must(POL,'Unof- ficial evaluations are not binding and are subject to change.'),
 semester:must(POL,'Acceptable transfer credits will be transferred as semester credit hours.'),
 level:must(POL,'Credit is transferred based on the course level (i.e., lower division, upper division, graduate, doctoral) used by the issuing'),
 dupUopx:must(POL,'Transfer courses that duplicate UOPX courses already apply- ing to the program'),
 dupTransfer:must(POL,'Transfer courses that duplicate other transfer credit already applying to the program'),
 georgia:must(POL,'Undergraduate students cannot have more than 75% of their program requirements met by transfer credit'),
 pe:must(POL,'A maximum of four physical education credits may be trans- ferred.'),
 pssWho:must(POL,'Pathway B students must satisfy the Phoenix Success Series (PSS) categories below. PSS credits count toward general education and elective requirements.'),
 pssWhen:must(POL,'must be met within the first six courses of the program and before starting any required course of study courses.'),
 pathwayAComp:must(POL,'Pathway A students must complete three credits of College Composition.'),
 gen201All:must(POL,'Pathway A and Pathway B students must complete GEN/201 before proceeding into any other course in their program.'),
 profAce:must(POL,'other sources of transfer credit recommended by the American Council on Education (ACE),'),
 profCriteria:must(POL,'is worth at least two semester credits • counts toward general education requirements'),
 mathPaths:must(POL,'students may satisfy the Mathematics general education requirement for their program with any combination of UOPX or transfer courses that are applicable to the math pathways listed above, and that do not duplicate, or regress from, courses previ- ously completed.'),
 mathFloor:must(POL,'nor does it include mathematics foundation courses below the level of college algebra.'),
 liberalArts:must(POL,'Students will pursue additional breadth in the Liberal Arts by selecting courses from any of the categories listed above.'),
 physBio:must(POL,'All students must complete a minimum of three credits in the physical/biological sciences as part of the Sci- ence/Technology requirement.'),
 sophiaCheck:must(SOPHIA,'Before taking any courses, work with an academic counselor from your school to discuss your options.'),
 sophiaTranscript:must(SOPHIA,'University of Phoenix will evaluate your courses to determine how credits may transfer to your program.'),
 sophiaNoAgreement:must(SOPHIA,'The courses below do not currently transfer to University of Phoenix under an established agreement.'),
 altPartners:must(ALT,'We have pre-evaluated courses from a number of online partners. If you have successfully completed eligible courses with any of our following partners, we can transfer college credit for prior learning to us.'),
 altApply:must(ALT,'Make sure that the specific courses that you wish to transfer apply to your degree.'),
 tuition:must(FEES,'Bachelor’s Degree Programs (except Competency-Based $426.00'),
 fee:must(FEES,'Undergraduate† $180.00'),
 locked:must(FEES,'Beginning November 2, 2026, all new students will be charged the same tuition rates and resource fees in effect for their enrolled'),
 tuitPage:must(TUIT,'The tuition rates and resource fees shown below are applicable to students enrolling on or after November 2, 2026.'),
 perCourse:must(TUIT,'$1,458 / course'),
 format:must(FORMAT,'typically take one five-week or six-week course at a time')};

// 2. Requirements (semester credits). GEN 201 and the required course of study are UOPX courses.
const req=[];
const course=(code,title,pre)=>must(BSB,pre?`${title} Prerequisite(s): ${pre}`:title);
const gen=r=>req.push({category:'general',group:'general-education',upper:false,institutionalOnly:false,credits:3,...r});
gen({id:'gen-201',code:'GEN 201',title:'Foundations for University Success',subgroup:'additional-liberal-arts',institutionalOnly:true,sourceIds:[BSB,POL],
 quotes:[must(BSB,'Additional Liberal Arts, 6 credits Must include: GEN 201'),q.means,q.gen201First,q.gen201All,must(POL,'Foundations for University Success 3 GEN 201')],
 notes:'Required at UOPX (the only general-education course that cannot be met in transfer) and taken first: no other UOPX course in the program starts before it.'});
const uopx=(code,title,{star=false}={})=>({code,title,credits:3,upper:false,sourceIds:[POL]});
const area=(id,title,subgroup,quotes,options,notes)=>gen({id,title,subgroup,areaRequirement:true,sourceIds:[BSB,POL,SOPHIA],quotes,...(options.length?{institutionOptions:options}:{}),notes});
const commQ=must(BSB,'Communication Arts, 6 credits Pathway A must include: 3 credits of college composition Pathway B must include: 6 credits of college-level research and writing');
const mathQ=must(BSB,'Mathematics, 6 credits Coursework must be in an acceptable area of Mathematics, as described in the University\'s Mathematics General Education policy.');
const sciQ=must(BSB,'Science and Technology, 6 credits Must include: 3 credits of physical or biological science Pathway B must include: 3 credits of science');
const humQ=must(BSB,'Humanities, 6 credits Pathway B must include: 3 credits of critical thinking');
const socQ=must(BSB,'Social Science, 6 credits Pathway B must include: 3 credits of psychology');
const pssRow=(code,title,area)=>must(POL,`${area}`);
area('gen-comm-composition','Communication Arts: college composition','communication-arts',[commQ,q.pathwayAComp,must(POL,'ENG 110')],[uopx('ENG 110','English Composition I')],
 'Communication Arts (6 credits) must include 3 credits of college composition (Pathway A). This plan uses Sophia English Composition I.');
area('gen-comm-research-writing','Communication Arts: college-level research and writing','communication-arts',[commQ,q.pssWho,must(POL,'College-Level Writing & College- 6 ENG 110')],[uopx('ENG 210','English Composition II')],
 'The second Communication Arts course. Sophia English Composition II is chosen so the 6 credits of college-level research and writing required of Pathway B students are also covered.');
area('gen-math-1','Mathematics (college algebra pathway)','mathematics',[mathQ,q.mathPaths,q.mathFloor,q.profAce,q.profCriteria],[],
 'Mathematics (6 credits) uses the catalog’s math pathways (quantitative reasoning, statistics, college algebra, calculus). This course also meets the University math proficiency requirement, which QNT 375 lists as its prerequisite, when it is an ACE-recommended general-education course of at least two semester credits.');
area('gen-math-2','Mathematics (statistics pathway)','mathematics',[mathQ,q.mathPaths],[],
 'The second Mathematics course; Sophia Introduction to Statistics is in a different math pathway from college algebra, so it does not duplicate or regress from it.');
area('gen-science-phys-bio','Science and Technology: physical or biological science','science-technology',[sciQ,q.physBio,must(POL,'Science 3 SCI 163T')],[uopx('SCI 163T','Elements of Health and Wellness')],
 'Science and Technology (6 credits) must include 3 credits of physical or biological science, which also meets the Pathway B science content area. Sophia’s Health, Fitness, and Wellness is not used (UOPX transfers at most four physical education credits).');
area('gen-science-technology','Science and Technology (second course)','science-technology',[sciQ],[],
 'The second Science and Technology course, from Sophia rows University of Phoenix places in Science/Technology.');
area('gen-hum-critical-thinking','Humanities: critical thinking','humanities',[humQ,must(POL,'Critical Thinking 3 HUM 115')],[uopx('HUM 115','Critical Thinking in Everyday Life')],
 'Humanities (6 credits); Sophia Critical Thinking is chosen so the Pathway B critical-thinking content area is also covered.');
area('gen-humanities','Humanities (second course)','humanities',[humQ],[],'The second Humanities course.');
area('gen-soc-psychology','Social Science: psychology','social-science',[socQ,must(POL,'Psychology 3 PSY 110')],[uopx('PSY 110','Psychology of Learning')],
 'Social Science (6 credits); Sophia Introduction to Psychology is chosen so the Pathway B psychology content area is also covered.');
area('gen-social-science','Social Science (second course)','social-science',[socQ,q.dupUopx],[],
 'The second Social Science course. Sophia Microeconomics and Macroeconomics are not used because they duplicate ECO 365 and ECO 372 in the required course of study.');
area('gen-additional-liberal-arts','Additional Liberal Arts (with GEN 201)','additional-liberal-arts',[must(BSB,'Additional Liberal Arts, 6 credits Must include: GEN 201'),q.liberalArts],[],
 'Additional Liberal Arts (6 credits) includes GEN 201; the other 3 credits may come from any general-education category (catalog: “selecting courses from any of the categories listed above”). Sophia Communication Arts rows are used here.');
const genTotal=req.reduce((n,r)=>n+r.credits,0);if(genTotal!==36)throw Error('Gen ed totals '+genTotal);

// Required course of study (42). Prerequisites are the catalog's; the first two also wait for GEN 201 and the Pathway B content areas.
const pss=['gen-201','gen-comm-composition','gen-comm-research-writing','gen-hum-critical-thinking','gen-soc-psychology','gen-science-phys-bio'];
const CORE=[['COM 295','Business Communications',null],['BIS 221','Introduction to Computer Applications and Systems',null],
 ['MGT 312','Organizational Behavior for Managers','COM 295'],['MGT 316','Managing with a Global Mindset','COM 295'],
 ['ACC 290','Principles of Accounting I','BIS 221'],['ACC 291','Principles of Accounting II','ACC 290'],
 ['LDR 321T','Modern Leadership','MGT 312'],['ETH 321','Ethical and Legal Topics in Business','COM 295'],
 ['ECO 365','Principles of Microeconomics','BIS 221'],['ECO 372','Principles of Macroeconomics','BIS 221'],
 ['FIN 370','Finance for Business','ACC 291'],['MKT 421','Marketing','FIN 370'],
 ['QNT 375','Business Data Analytics','Math Proficiency'],
 ['BUS 475','Integrated Business Topics','MKT 421, ECO 365, ECO 372, ETH 321, MGT 316, QNT 375, LDR 321T, FIN 370']];
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
for(const [code,title,pre] of CORE){
 const upper=Number(code.match(/\d+/)[0])>=300;
 const prereq=pre==='Math Proficiency'?['gen-201','gen-math-1']:pre?pre.split(', ').map(idOf):pss;
 req.push({id:idOf(code),code,title,credits:3,category:'major',group:'major',subgroup:code==='BUS 475'?'capstone':'required-course-of-study',upper,institutionalOnly:code==='BUS 475',
  sourceIds:[BSB],quotes:[q.core,course(code,title,pre),...(code==='BUS 475'?[q.noWaive]:[])],prerequisites:prereq,prerequisiteSourceIds:[BSB,POL],
  prerequisiteNotes:pre==='Math Proficiency'?'Catalog prerequisite: Math Proficiency. The University Proficiency policy accepts an ACE-recommended transfer course of at least two semester credits that counts toward general education, so the plan schedules it after the first Mathematics course.'
   :pre?`Catalog prerequisite(s): ${pre}.`:'No course prerequisite is listed; GEN 201 comes first, and Pathway B students must meet the Phoenix Success Series content areas before any required course of study course.',
  notes:code==='BUS 475'?'Capstone, taken at UOPX: the catalog says BUS 475 may not be waived.':'Planned at UOPX. Up to 12 credits of the required course of study can be waived with comparable prior credit; this plan does not assume any waiver.'});}

// Electives (42): fourteen 3-credit choices from Sophia rows that do not duplicate a BSB course.
const electiveSlots=14;
for(let i=1;i<=electiveSlots;i++)req.push({id:`electives-${i}`,title:`Elective in any area · course ${i} of ${electiveSlots}`,credits:3,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'electives',sourceIds:[BSB,SOPHIA],
 quotes:[q.electives,q.means,q.meansTransfer],notes:'Electives (42 credits) can be met with UOPX courses or credit acceptable in transfer. Outside options here are Sophia rows University of Phoenix places in Interdisciplinary/Elective (or Communication Arts), excluding Sophia courses that duplicate a required BSB course.'});
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==120)throw Error('Ledger totals '+total);
const upperTotal=req.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0);if(upperTotal!==30)throw Error('Upper totals '+upperTotal);
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');
for(const r of req)for(const p of r.prerequisites||[])if(!req.some(x=>x.id===p))throw Error('Unknown prerequisite '+p);

// 3. Policies, pricing and model fields.
const mf={
 catalogYear:'2026-2027',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'University of Phoenix Online Academic Catalog 2026-2027 (Volume 60, updates added December 1, 2026)',sourceUrl:PDF,checkedOn:CHECKED},
 defaultProviders:['Sophia'],
 institutionMinCredits:30,upperMinCredits:30,majorMinInstitutionCredits:0,
 policyEvidence:{
  externalMaxCredits:{value:90,creditSystem:'semester',derived:true,sourceIds:[BSB,POL],quotes:[q.residency,q.residency2,q.georgia],scope:'No separate transfer maximum is published for the BSB; the 30-credit UOPX residency leaves at most 90 of 120 credits in transfer. Georgia residents: at most 75% of program requirements by transfer credit.'},
  institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[BSB],quotes:[q.residency,q.residency2],scope:'At least 30 credits completed at UOPX.'},
  upperMinCredits:{value:30,creditSystem:'semester',sourceIds:[BSB,POL],quotes:[q.upper,q.level],scope:'30 upper-division credits. Sophia credit transfers at the level Sophia assigns (lower division here), so the ten 300- and 400-level required courses at UOPX provide them.'},
  alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[POL,BSB],quotes:[q.ace,q.residency],checkedOn:CHECKED,scope:'ACE credit recommendations are an accepted transfer credit type; the catalog publishes no separate limit for ACE or alternative credit beyond the 30-credit residency (and the Georgia 75% rule).'}},
 pricing:{model:'per-credit',amount:426,period:'credit',currency:'USD',
  fees:[{id:'resource-fee',label:'Undergraduate resource fee',amount:180,per:'course',currency:'USD'}],
  sourceIds:[FEES,TUIT],sourceUrl:PDF,checkedOn:CHECKED,quotes:[q.tuition,q.fee,q.locked,q.tuitPage,q.perCourse],
  notes:['$426 per credit is the standard bachelor’s tuition for students enrolling on or after November 2, 2026, locked for the enrolled program; a $180 resource fee is charged per undergraduate course ($1,458 per 3-credit course).','Military, alumni, transfer and other reduced rates, grants and scholarships are not applied.'],
  exclusions:['Additional textbooks for the few courses not covered by the resource fee are not included.','Outside-provider subscriptions are estimated separately.']},
 policySourceIds:[BSB,POL,ALT],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 120-credit Bachelor of Science in Business ledger from the University of Phoenix 2026-2027 online catalog, with outside options only from the Sophia partner table University of Phoenix links.',
 curriculumSections:[
  {id:'general-education',title:'General Education Requirements (36 credits)',parentId:'general',requirementIds:req.filter(r=>r.group==='general-education').map(r=>r.id),sourceId:BSB},
  {id:'required-course-of-study',title:'Required Course of Study (42 credits)',parentId:'major',requirementIds:CORE.map(([c])=>idOf(c)),sourceId:BSB},
  {id:'electives',title:'Electives (42 credits)',parentId:'elective',requirementIds:req.filter(r=>r.group==='electives').map(r=>r.id),sourceId:BSB}],
 rulesNotes:[
  'Credits are semester credits; UOPX transfers acceptable credit as semester credit hours.',
  'Outside options come only from the Sophia partner table for University of Phoenix (phoenix.sophia.org), which University of Phoenix’s alternative-credit page links. The table gives a University of Phoenix Education Category for each Sophia course, not a course match, so every Sophia row needs confirmation by University of Phoenix.',
  'University of Phoenix asks students to talk with an Academic Counselor before taking Sophia courses; unofficial evaluations are not binding.',
  'Sophia courses that duplicate a required BSB course (Business Communication, Computer Applications, Organizational Behavior, Financial and Managerial Accounting, Principles of Leadership, Business Ethics, Business Law, Microeconomics, Macroeconomics, Principles of Finance, Principles of Marketing, Business Data Analytics) are not used: UOPX does not accept transfer credit that duplicates a UOPX course applying to the program.',
  'Pathway placement: Pathway A needs 39+ transferable credits from an accredited college or university, an associate degree, or 39+ credits on the UOPX record. Sophia credit may not count toward placement before it is evaluated, so the general-education picks also cover the Pathway B Phoenix Success Series content areas (composition and research writing, critical thinking, psychology, science). Ask an Academic Counselor which pathway applies.',
  'GEN 201 is taken at UOPX first. Up to 12 credits of the required course of study may be waived with comparable prior credit (not BUS 475); this plan assumes no waivers.',
  'Georgia residents can meet at most 75% of program requirements with transfer credit (not modeled).',
  'Cost is an estimate: $426 per credit plus the $180 per-course resource fee for students enrolling on or after November 2, 2026, before any reduced rate or aid. Courses run five weeks, typically one at a time.'],
 unresolved:[],
 policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[POL,BSB],quotes:[q.ace,q.residency],checkedOn:CHECKED,message:'University of Phoenix accepts ACE credit recommendations and publishes no separate alternative-credit limit for the BSB; the 30-credit UOPX residency caps transfer at 90 of 120 credits.'}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'Bachelor of Science in Business',level:'bachelor',catalog:'University of Phoenix Online Academic Catalog 2026-2027 (Volume 60)',totalCredits:120,
 review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:90,creditSystem:'semester',derived:true,sourceIds:[BSB],quotes:[q.residency,q.residency2]},oneAwardPerSourceCourse:{value:true,basis:'UOPX does not accept transfer courses that duplicate other transfer credit already applying to the program, so each Sophia course in this plan awards one requirement; a course listed under a general-education area and an elective is used for only one of them.',sourceIds:[POL],quotes:[q.dupTransfer]}},
 quotes:[q.total,q.genTotal,q.electives,q.core,q.upper,q.gpa,q.genAreas,q.modify,q.waiveMax,q.pathwayB,q.pathwayA,q.pathwayRecord,q.pssWho,q.pssWhen,q.semester,q.dupUopx,q.dupTransfer,q.unofficial,q.sophiaCheck,q.sophiaTranscript,q.altPartners,q.altApply,q.format],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School: route, order, defaults.
school.checkedOn=CHECKED;
school.publish??={path:`content/curricula/${ID}.json`};
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.programDefaults??={format:'Online',modalities:['online'],paceModel:'course-term'};
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'Bachelor of Science in Business',school:'University of Phoenix',schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:PDF+'#page=183',sourceId:BSB,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}

// 5. Equivalencies: Sophia partner-table rows (category placements), one requirement per Sophia course.
const provider=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/sophia.json'),'utf8'));
const pc=ace=>provider.courses.find(c=>c.code===ace);
// [Sophia title on the table, ace, UOPX Education Category, requirementId(s)]
const G=[
 ['English Composition I','SOPH-0015','Communication Arts','gen-comm-composition'],
 ['English Composition II','SOPH-0030','Communication Arts','gen-comm-research-writing'],
 ['College Algebra','SOPH-0001','Mathematics','gen-math-1'],['Precalculus','SOPH-0069','Mathematics','gen-math-1'],
 ['Introduction to Statistics','SOPH-0005','Mathematics','gen-math-2'],
 ...['Environmental Science:SOPH-0016','Human Biology:SOPH-0002','Introduction to Chemistry:SOPH-0056','Introduction to Physics:SOPH-0095','Introduction to Nutrition:SOPH-0063','Anatomy and Physiology I:SOPH-0073','Microbiology:SOPH-0074'].map(s=>[...s.split(':'),'Physical/Biological Science','gen-science-phys-bio']),
 ...['Introduction to Information Technology:SOPH-0023','Introduction to Java Programming:SOPH-0062','Introduction to Networking:SOPH-0068','Introduction to Python Programming:SOPH-0058','Introduction to Relational Databases:SOPH-0047','Introduction to Web Development:SOPH-0043'].map(s=>[...s.split(':'),'Science/Technology','gen-science-technology']),
 ['Critical Thinking','SOPH-0065','Humanities','gen-hum-critical-thinking'],
 ...['Ancient Greek Philosophers:SOPH-0027','Approaches to Studying Religions:SOPH-0008','Art History I:SOPH-0006','Art History II:SOPH-0029','Introduction to Ethics:SOPH-0020'].map(s=>[...s.split(':'),'Humanities','gen-humanities']),
 ['Introduction to Psychology','SOPH-0048','Social Science','gen-soc-psychology'],
 ...['Introduction to Sociology:SOPH-0051','U.S. Government:SOPH-0071','U.S. History I:SOPH-0022','U.S. History II:SOPH-0025','Criminology:SOPH-0084','Introduction to Criminal Justice:SOPH-0090','Lifespan Development:SOPH-0078','Social Psychology:SOPH-0101'].map(s=>[...s.split(':'),'Social Science','gen-social-science']),
 ...['Public Speaking:SOPH-0024','Spanish I:SOPH-0057','Spanish II:SOPH-0064','French I:SOPH-0077'].map(s=>[...s.split(':'),'Communication Arts','gen-additional-liberal-arts']),
 ...['Career Readiness:SOPH-0066','Conflict Resolution:SOPH-0007','Healthcare Management:SOPH-0092','Human Resource Management:SOPH-0089','Introduction to Business:SOPH-0014','Introduction to Education:SOPH-0098','Medical Terminology:SOPH-0094','Operations Management:SOPH-0086','Personal Finance:SOPH-0044','Principles of Management:SOPH-0054','Project Management:SOPH-0013','Public and Community Health:SOPH-0087','Visual Communications:SOPH-0009'].map(s=>[...s.split(':'),'Interdisciplinary/Elective','electives']),
 ...['Workplace Communication:SOPH-0034','Workplace Writing I:SOPH-0050','Workplace Writing II:SOPH-0049'].map(s=>[...s.split(':'),'Communication Arts','electives']),
 // Second placements: general-education-category Sophia courses not used for a general-education slot can be electives.
 ...['Introduction to Sociology:SOPH-0051:Social Science','U.S. Government:SOPH-0071:Social Science','U.S. History I:SOPH-0022:Social Science','U.S. History II:SOPH-0025:Social Science','Lifespan Development:SOPH-0078:Social Science','Criminology:SOPH-0084:Social Science','Introduction to Criminal Justice:SOPH-0090:Social Science',
   'Art History I:SOPH-0006:Humanities','Art History II:SOPH-0029:Humanities','Approaches to Studying Religions:SOPH-0008:Humanities','Introduction to Ethics:SOPH-0020:Humanities',
   'Environmental Science:SOPH-0016:Physical/Biological Science','Human Biology:SOPH-0002:Physical/Biological Science','Introduction to Nutrition:SOPH-0063:Physical/Biological Science','Introduction to Chemistry:SOPH-0056:Physical/Biological Science',
   'Introduction to Information Technology:SOPH-0023:Science/Technology','Introduction to Relational Databases:SOPH-0047:Science/Technology','Introduction to Web Development:SOPH-0043:Science/Technology','Introduction to Java Programming:SOPH-0062:Science/Technology'].map(s=>[...s.split(':'),'electives'])];
const eq=readOr('equivalencies.json',{kind:'pathway-kit-equivalencies',version:1,school:ID,equivalencies:[]});
const lib=eq.conditionLibrary??={};
Object.assign(lib,{
 'phoenix-sophia-partner-category':'Sophia’s partner page for University of Phoenix (linked from University of Phoenix’s alternative-credit page) lists this University of Phoenix Education Category for the Sophia course. University of Phoenix decides how the credit applies when it evaluates the Sophia transcript.',
 'phoenix-counselor-first':'University of Phoenix asks students to work with their Academic Counselor on which Sophia courses are approved for them before enrolling.',
 'phoenix-pathway-b-content':'Chosen to also meet a Pathway B (Phoenix Success Series) content area; confirm with University of Phoenix that this Sophia course satisfies it.',
 'phoenix-liberal-arts-any-category':'Placed in Additional Liberal Arts, which the catalog says can be met by courses from any general-education category; confirm the placement with University of Phoenix.',
 'phoenix-elective-placement':'Placed as elective credit; the Sophia table lists the course’s category, not an elective placement for this program. A Sophia course counts once: if it is used for a general-education requirement it is not also an elective.'});
const REVIEW='phoenix-sophia-partner-review-2026-12-01';
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
const rows=[],skipped=[],copied=new Set(school.sources.map(s=>s.id)),needSources=new Set();let elecTurn=0;
const pathwayB=new Set(['gen-comm-research-writing','gen-hum-critical-thinking','gen-soc-psychology','gen-science-phys-bio']);
for(const [title,ace,cat,reqId] of G){
 const c=pc(ace);if(!c||c.sourceCredits!==3){skipped.push(ace);continue;}
 const quote=must(SOPHIA,`${title} ${cat} ${ace} 3`);
 const target=reqId==='electives'?`electives-${(elecTurn++%electiveSlots)+1}`:reqId;
 const r=req.find(x=>x.id===target);if(!r)throw Error('No requirement '+target);
 const conds=['phoenix-sophia-partner-category','phoenix-counselor-first',...(pathwayB.has(target)?['phoenix-pathway-b-content']:[]),...(target==='gen-additional-liberal-arts'?['phoenix-liberal-arts-any-category']:[]),...(reqId==='electives'?['phoenix-elective-placement']:[])];
 rows.push({id:`phoenix-sophia-${ace.toLowerCase()}-${target}`,status:'published',provider:'Sophia',code:ace,credits:3,creditSystem:'semester',sourceIds:[SOPHIA,ALT],evidence:'conditional',evidenceType:'provider-published-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[quote,q.altPartners],scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId:target}},
  receivingTitle:`${cat} (University of Phoenix Education Category)`,
  mappingEvidence:{schoolName:school.name,publisher:'Sophia Learning',provider:'Sophia',providerCourseCode:ace,receivingCategory:cat,credits:3,creditSystem:'semester',sourceIds:[SOPHIA,ALT],claimOrigin:'provider-published',scope:'Sophia’s partner table for University of Phoenix lists this Education Category; University of Phoenix’s alternative-credit page links the table. Not a University of Phoenix course match.'},
  extra:{allocationType:reqId==='electives'?'elective':'general-category',receivingCategory:cat,partnerColumn:'University of Phoenix Course Education Category',
   degreePlacementEvidence:{modelId:program.modelId,schoolName:school.name,programName:'Bachelor of Science in Business',catalogYear:'2026-2027',modality:'online',requirementId:target,receivingCategory:cat,credits:3,actualAllocatedCredits:3,creditSystem:'semester',placementType:reqId==='electives'?'elective':'general-category',sourceIds:[BSB,POL,SOPHIA],scope:'The 2026-2027 BSB requirements name these general-education areas and allow general-education and elective requirements to be met with credit acceptable in transfer; the Sophia table gives the category. A Sophia course is used for one requirement only.'},
   upper:false,receivingClassification:'Lower division (as counted in this plan)',placementBasis:`The Sophia partner table lists “${cat}” as the University of Phoenix Education Category for ${title}.`}});
 for(const id of c.identitySourceIds||[])if(!copied.has(id))needSources.add(id);}
eq.equivalencies.push(...rows);
for(const r of req.filter(x=>x.selectionRequired||x.areaRequirement))if(!rows.some(w=>w.placements[SLUG].requirementId===r.id)&&!(r.institutionOptions||[]).length)throw Error('No option for '+r.id);
if(needSources.size){const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
 for(const id of needSources){let found=null;for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(!fs.existsSync(f))continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id);if(s){found={...s,copiedFor:REVIEW+':provider-identity'};break;}}
  const prov=provider.sources?.some(s=>s.id===id);if(found&&!prov){school.sources.push(found);copied.add(id);}}}
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,upper:upperTotal,rows:rows.length,skippedMissingProviderCourse:skipped,copiedIdentitySources:[...needSources]}));

// 6. Estimate rate entry (per-credit tuition plus the per-course resource fee spread over 3 credits).
{const f=path.join(root,'content/estimates/plan-estimate-rates.json');const rates=JSON.parse(fs.readFileSync(f,'utf8'));
 const fm=JSON.parse(fs.readFileSync(path.join(root,'content/source-captures/c5cc111f4c9459cf.json'),'utf8'));
 const source={id:'phoenix-catalog-2026-27-online-tuition-fees',title:'University of Phoenix Online Academic Catalog 2026-2027: online tuition rates and resource fees; online course format',url:PDF+'#pages=471,475',checkedOn:CHECKED,capture:'content/source-captures/c5cc111f4c9459cf.txt',sha256:fm.sha256,edition:EDITION,documentSha256:fm.documentSha256,recheckBy:RECHECK,
  quotes:[q.tuition.text,q.fee.text,q.locked.text,q.format.text]};
 const entry={id:'phoenix-online-2026-27-bsb',modelIds:[program.modelId],school:'University of Phoenix',modality:'online',creditSystem:'semester',degreeUnits:120,catalogs:['2026-2027'],
  tuition:{type:'per-credit',rate:426},feesPerUnit:60,feesPerTerm:0,oneTimeFees:0,
  feeBreakdown:[{label:'Undergraduate resource fee ($180 per 3-credit course)',amount:60,frequency:'per-unit'}],
  pace:{min:3,max:3,defaultMin:3,defaultMax:3},termLabel:'5-week course',termMonths:1.15384615,sourceIds:[source.id],
  missing:['Uses the standard $426 per-credit bachelor’s tuition for students enrolling on or after November 2, 2026. Military, alumni, transfer and other reduced rates, grants and scholarships are not applied.',
   'The $180 per-course undergraduate resource fee is spread as $60 per credit (UOPX courses in this plan are 3 credits).',
   'Additional textbooks for the few courses the resource fee does not cover are not included.',
   'UOPX courses run five weeks (some six), typically one at a time, modeled as one 3-credit course every five weeks.']};
 const si=rates.sources.findIndex(s=>s.id===source.id);if(si>=0)rates.sources[si]=source;else rates.sources.push(source);
 // Keep the reviewed Phoenix graduate entries last: scripts/phoenix-graduate-metadata.mjs re-appends them and checks the bytes.
 rates.entries=rates.entries.filter(r=>r.id!==entry.id);const gi=rates.entries.findIndex(r=>/^phoenix-.*-graduate-/.test(r.id));if(gi>=0)rates.entries.splice(gi,0,entry);else rates.entries.push(entry);
 fs.writeFileSync(f,JSON.stringify(rates,null,2)+'\n');}
