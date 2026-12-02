/**
 * Adds UAGC's Bachelor of Arts in Business Administration (research round 2, 2026-12-01).
 * Ledger: UAGC 2026-2027 Academic Catalog (effective July 1, 2026 to June 30, 2027), program pp. 126-127,
 * Global Campus Foundations pp. 68-71, undergraduate transfer and bachelor's policies, course descriptions.
 * Outside options: ONLY rows of UAGC's own Registrar-published "Sophia Learning Transfer Guide" (11.24.26,
 * COM-13484) that name the receiving UAGC course or Foundations area used in this ledger, or "Elective".
 * The guide is school-hosted and outranks the Sophia-hosted UAGC partner page; rows from that page that name
 * the same UAGC course are kept as candidates and marked superseded. Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const kitDir=path.join(root,'content/pathway-kits/uagc');
const read=f=>JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8'));
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const SLUG='ba-business-administration',CAT='uagc-catalog-2026-27',COURSES='uagc-catalog-2026-27-courses',GUIDE='uagc-sophia-transfer-guide-2026-11',TUITION='uagc-catalog-2026-27-tuition-fees',CHECKED='2026-12-01';
const CAT_URL='https://uagcmedia.static.arizona.edu/Catalog/2026-2027_UAGC_Academic_Catalog.pdf';
const GUIDE_URL='https://uagcmedia.static.arizona.edu/Transfer_Guides/Sophia_Learning_Transfer_Guide.pdf';
const EDITION='2026–2027 Academic Catalog, effective July 1, 2026 to June 30, 2027';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources.
const school=read('school.json');
const newSources=[
 {id:CAT,title:'UAGC 2026–2027 Academic Catalog: Global Campus Foundations, undergraduate transfer provisions, bachelor’s degree requirements and the BA in Business Administration',url:CAT_URL,capture:'content/source-captures/95bd9f0f1e5aeb96.txt',kind:'university',roles:['curriculum','policy'],checked:CHECKED,edition:EDITION,documentSha256:'SEE_CAPTURE',recheckBy:'2027-07-01'},
 {id:COURSES,title:'UAGC 2026–2027 Academic Catalog: course descriptions (credits, prerequisites and course numbering)',url:CAT_URL,capture:'content/source-captures/71084cef959a08c2.txt',kind:'university',roles:['curriculum'],checked:CHECKED,edition:EDITION,documentSha256:'SEE_CAPTURE',recheckBy:'2027-07-01'},
 {id:TUITION,title:'UAGC 2026–2027 Academic Catalog: undergraduate tuition and fees, 5-week undergraduate courses, concurrent registration and the 48-credit yearly maximum',url:CAT_URL,capture:'content/source-captures/add8864823785e04.txt',kind:'university',roles:['pricing','policy'],checked:CHECKED,edition:EDITION,documentSha256:'SEE_CAPTURE',recheckBy:'2027-07-01'},
 {id:GUIDE,title:'UAGC Sophia Learning Transfer Guide (Office of the Registrar, 11.24.26, COM-13484)',url:GUIDE_URL,capture:'content/source-captures/4e3e8abe87083054.txt',kind:'university',roles:['transfer-equivalency','policy'],checked:CHECKED,edition:'11.24.26 (COM-13484)',documentSha256:'SEE_CAPTURE',recheckBy:'2027-03-01'}];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||(s.id===GUIDE?'3aa85dc11c5a6e35e4ef9b9af63ae0a5eef22f01c9aa559390743ef5a6796795':null);
 if(!s.documentSha256)delete s.documentSha256;
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const captureOf=id=>{const s=school.sources.find(x=>x.id===id);return s&&norm(fs.readFileSync(path.join(root,s.capture),'utf8'));};
const caps={};const capText=id=>caps[id]??=captureOf(id);
const has=(id,text)=>capText(id).includes(norm(text));
const must=(id,text)=>{if(!has(id,text))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

// 2. Course catalog facts (titles re-checked against the course-description capture).
const courseQuote=(code,title,credits=3)=>{for(const t of [`${code} ${title} ${credits} Credits`,`${code} ${title} ${credits} credits`])if(has(COURSES,t))return {sourceId:COURSES,text:t};throw Error(`Course description not found: ${code} ${title}`);};
const opt=(code,title,{upper=Number(code.match(/\d+/)[0])>=300,credits=3,note}={})=>({code,title,credits,upper,sourceIds:[COURSES],quote:courseQuote(code,title,credits),...(note?{notes:note}:{})});
const optionQuotes=opts=>opts.map(o=>o.quote);
const stripQuote=opts=>opts.map(({quote,...o})=>o);

const QR=['quantitative-reasoning'];
const PROGRESSION=['gen-103','eng-121','eng-122'];
const progressionNote='UAGC progression rule: Information, Research and Inquiry and Written Communication must be complete, with at least 30 credits earned, before 300/400-level courses.';
const progressionQuote=()=>must(CAT,'Once students meet the above requirements and successfully earn at least 30 credits, they will be allowed to take 300 or 400 level courses');
const req=[];
const foundation=(r)=>req.push({category:'general',group:'general-education',upper:false,institutionalOnly:false,...r});
foundation({id:'gen-103',code:'GEN 103',title:'Information Literacy',credits:3,subgroup:'information-research-inquiry',sourceIds:[CAT,COURSES],quotes:[must(CAT,'GEN 103 Information Literacy (3 credits)'),courseQuote('GEN 103','Information Literacy')],notes:'Information, Research, and Inquiry area. UAGC’s Sophia guide lists no Sophia course for this area, so it is planned as a UAGC course.'});
foundation({id:'eng-121',code:'ENG 121',title:'English Composition I',credits:3,subgroup:'written-communication',sourceIds:[CAT,COURSES,GUIDE],quotes:[must(CAT,'ENG 121 Composition I (3 credits)'),courseQuote('ENG 121','English Composition I')],notes:'Written Communication (6 credits): the first course. UAGC’s Sophia guide names this area “Written Communication I”.'});
foundation({id:'eng-122',code:'ENG 122',title:'English Composition II',credits:3,subgroup:'written-communication',sourceIds:[CAT,COURSES,GUIDE],quotes:[must(CAT,'ENG 122 Composition II (3 credits)'),courseQuote('ENG 122','English Composition II')],prerequisites:['eng-121'],prerequisiteSourceIds:[COURSES],prerequisiteNotes:'ENG 121 or equivalent with a grade of C- or better.',notes:'Written Communication (6 credits): the second course. UAGC’s Sophia guide names this area “Written Communication II”.'});
const area=(id,title,subgroup,catQuotes,options,notes)=>foundation({id,title,credits:3,subgroup,areaRequirement:true,sourceIds:[CAT,COURSES,GUIDE],quotes:[...catQuotes.map(t=>must(CAT,t)),...optionQuotes(options)],institutionOptions:stripQuote(options),notes});
area('quantitative-reasoning','Quantitative Reasoning (Global Campus Foundations)','quantitative-reasoning',['Quantitative Reasoning 3 credits','• MAT 205 Quantitative Explorations in Everyday Life (3 credits)','• MAT 222 Intermediate Algebra (3 credits)','• MAT 232 Statistical Literacy (3 credits)','• MAT 233 Statistics and Discrete Mathematics (3 credits)'],
 [opt('MAT 205','Quantitative Explorations in Everyday Life'),opt('MAT 222','Intermediate Algebra'),opt('MAT 232','Statistical Literacy'),opt('MAT 233','Statistics and Discrete Mathematics')],
 'One course in the Quantitative Reasoning area. The program marks BUS 308, MGT 302 and BUS 401 “^ Quantitative Reasoning requirement must be met before taking these courses”, so this area is planned early.');
area('artist-humanist','Artist and Humanist Perspective (Global Campus Foundations)','artist-humanist',['Artist and Humanist Perspective 3 credits','One artist and humanist perspective course, 3 credits, is required.'],
 [opt('INS 200','Ways of Knowing: Interdisciplinary Humanities'),opt('ART 101','Art Appreciation'),opt('ENG 125','Introduction to Literature'),opt('ENG 225','Introduction to Film'),opt('HIS 103','World Civilizations I'),opt('HIS 104','World Civilizations II'),opt('LIB 101','The Art of Being Human'),opt('LIB 102','Human Questions'),opt('PHI 208','Ethics and Moral Reasoning')],
 'One course in the Artist and Humanist Perspective area. Listed UAGC options have no course prerequisite in the catalog.');
area('natural-scientist','Natural Scientist Perspective (Global Campus Foundations)','natural-scientist',['Natural Scientist Perspective 3 credits','• SCI 205 Introduction to Environmental Sustainability (3 credits)'],
 [opt('SCI 205','Introduction to Environmental Sustainability')],
 'One course in the Natural Scientist Perspective area. SCI 205 is the 3-credit UAGC option; SCI 207, HIM 205 and HPR 205 carry 4 credits and are not planned here.');
area('critical-thinking','Interdisciplinary Critical Thinking (Global Campus Foundations)','critical-thinking',['Interdisciplinary Critical Thinking 3 credits','• BUS 114 Principles of Supervision (3 credits)','• PHI 103 Informal Logic (3 credits)','• PSY 101 Introduction to Psychology (3 credits)'],
 [opt('BUS 114','Principles of Supervision'),opt('PHI 103','Informal Logic'),opt('PSY 101','Introduction to Psychology')],
 'One course in the Interdisciplinary Critical Thinking area.');
foundation({id:'pol-202',code:'POL 202',title:'The American Republic: Principles, Ideals, Institutions, and Society',credits:3,subgroup:'civic-institutions',sourceIds:[CAT,COURSES,GUIDE],quotes:[must(CAT,'Interdisciplinary Civic Institutions 3 credits'),courseQuote('POL 202','The American Republic: Principles, Ideals, Institutions, and Society')],notes:'Interdisciplinary Civic Institutions area. UAGC’s catalog lists POL 202; UAGC’s Sophia guide also places a Sophia course in this area.'});

const major=[['MGT 330','Management for Organizations'],['BUS 303','Human Resource Management'],['ECO 203','Principles of Macroeconomics'],['ECO 204','Principles of Microeconomics'],['INF 220','IS Principles'],['ACC 201','Principles of Financial Accounting'],['ACC 202','Principles of Managerial Accounting'],['BUS 340','Business Communications'],['BUS 330','Principles of Marketing'],['BUS 311','Business Law I'],['BUS 308','Statistics for Managers'],['MGT 302','Foundations of Production and Operations Management'],['BUS 357','International Business'],['MGT 435','Organizational Change'],['BUS 401','Principles of Finance'],['BUS 402','Strategic Management and Business Policy']];
const programLine={'INF 220':'*INF 220 IS Principles (3 credits)','ECO 203':'*ECO 203 Principles of Macroeconomics (3 credits)','BUS 340':'*BUS 340 Business Communications (3 credits)','BUS 308':'^BUS 308 Statistics for Managers (3 credits)','MGT 302':'^MGT 302 Foundations of Productions and Operations Management (3 credits) Prerequisites: ACC 206 or ACC 202, BUS 308 and MGT 330.','BUS 401':'^BUS 401 Principles of Finance (3 credits) Prerequisites: ACC 201 or ACC 205 or ACC 208 or ACC 281','BUS 402':'^^BUS 402 Strategic Management and Business Policy (3 credits)'};
const majorNotes={'ECO 203':'Starred course: also satisfies the Social Scientist Perspective area of Global Campus Foundations (the program’s 9 shared credits).','INF 220':'Starred course: also satisfies the Digital Fluency area of Global Campus Foundations. UAGC lists the prerequisite “INF 103, TEC 100, or permission of instructor; or GEN 102 (BABA students only)”; a student taking INF 220 at UAGC without one of these should ask the advisor about permission or add GEN 102 as an elective.','BUS 340':'Starred course: also satisfies the Interdisciplinary Oral Communication area of Global Campus Foundations.','BUS 402':'Capstone. UAGC: “Capstone courses must be taken at the University of Arizona Global Campus” and “This course must be taken last in the program.”'};
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
for(const [code,title] of major){
 const upper=Number(code.match(/\d+/)[0])>=300;
 const r={id:idOf(code),code,title,credits:3,category:code==='BUS 402'?'capstone':'major',group:'major',subgroup:'major',upper,institutionalOnly:code==='BUS 402',sourceIds:[CAT,COURSES],quotes:[must(CAT,programLine[code]||`${code} ${title} (3 credits)`),courseQuote(code,title)]};
 const pre=[];const notes=[];
 if(upper){pre.push(...PROGRESSION);r.minimumCompletedCredits=30;notes.push(progressionNote);r.quotes.push(progressionQuote());}
 if(['BUS 308','MGT 302','BUS 401','BUS 402','BUS 303'].includes(code)){pre.push(...QR);notes.push(code==='BUS 303'?'Course description: “Prerequisite: Fulfillment of Quantitative Reasoning Requirement.”':'“^ Quantitative Reasoning requirement must be met before taking these courses.”');}
 if(code==='MGT 302')pre.push('acc-202','bus-308','mgt-330');
 if(code==='BUS 401')pre.push('acc-201');
 if(code==='BUS 402')pre.push(...major.filter(([c])=>c!=='BUS 402').map(([c])=>idOf(c)));
 if(pre.length){r.prerequisites=[...new Set(pre)];r.prerequisiteSourceIds=[CAT,COURSES];r.prerequisiteNotes=notes.join(' ')||undefined;}
 if(code==='BUS 402')r.prerequisiteNotes=[r.prerequisiteNotes,'Taken last in the program (all other requirements first, including Foundations and electives).'].filter(Boolean).join(' ');
 if(majorNotes[code])r.notes=majorNotes[code];
 if(code==='BUS 402')r.quotes.push(must(CAT,'Capstone courses must be taken at the University of Arizona Global Campus.'),must(CAT,'^^ This course must be taken last in the program.'));
 req.push(r);}

// Electives: 48 credits in any area. Named UAGC courses without listed prerequisites are the baseline choices.
const electiveOptions=[opt('GEN 101','Developing Skills and Strategies for Success',{note:'Required first course unless 30 transferable credits are shown before enrollment; counts as elective credit.'}),opt('CRJ 201','Introduction to Criminal Justice'),opt('SOC 101','Introduction to Sociology'),opt('HIM 105','Medical Terminology'),opt('CPT 200','Fundamentals of Programming Languages'),opt('FIN 215','Personal Financial Management'),opt('HIS 205','United States History I'),opt('POL 201','American National Government'),opt('SPE 103','Oral Communication'),
 opt('PRM 300','Introduction to Project Management'),opt('BUS 362','Introduction to Entrepreneurship'),opt('INT 301','Computer Networking'),opt('MGT 380','Leadership for Organizations',{note:'UAGC lists BUS 119 as a prerequisite only for the BA Business Leadership and BA Organizational Management programs.'}),
 opt('COM 200','Interpersonal Communication'),opt('BUS 117','Introduction to Organizational Dynamics'),opt('BUS 250','Corporate and Social Responsibility'),opt('BUS 317','Introduction to Advertising'),opt('BUS 352','e-Business'),opt('COM 425','Communication in Organizations'),opt('HIS 340','Recent American History')];
req.push({id:'electives',title:'Electives in any academic area',credits:48,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,bucket:true,excludeAlreadyUsed:true,sourceIds:[CAT,COURSES,GUIDE],
 quotes:[must(CAT,'Electives: 48 credits'),must(CAT,'Students must earn a minimum of 30 upper-division credits.'),...optionQuotes(electiveOptions)],
 institutionOptions:stripQuote(electiveOptions),
 notes:'48 elective credits in any area. If upper-division credit from the major falls short of the 30-credit minimum (for example when lower-division Sophia credit is applied to an upper-division course), the remainder must come from upper-division electives. 300/400-level UAGC electives follow the progression rule (GEN 103, ENG 121, ENG 122 and 30 earned credits first).'});
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==120)throw Error('Ledger totals '+total);
const upperTotal=req.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0);if(upperTotal<30)throw Error('Upper-division '+upperTotal);
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');
for(const r of req)for(const p of r.prerequisites||[])if(!req.some(x=>x.id===p))throw Error('Unknown prerequisite '+p);

// 3. Policies and model fields.
const q={
 total:must(CAT,'Total number of credits required: 120 credits'),
 maxTransfer:must(CAT,'A maximum of 90 credits of combined traditional and credit for prior learning credits may be accepted and applied toward the 120 credits required for a Bachelor’s degree.'),
 residency:must(CAT,'At least 30 credits included in the degree must be the University of Arizona Global Campus credits.'),
 pla:must(CAT,'Credits earned through Prior Learning Assessment are not included in the 30-credit calculation.'),
 upper:must(CAT,'Students must earn a minimum of 30 upper-division credits.'),
 upperMajor:must(CAT,'A minimum of 30 credits of upper-division coursework, including 18 credits of upper-division coursework in the chosen major'),
 shared:must(CAT,'*In this program, 9 credits from the major may also satisfy Global Campus Foundations requirements.'),
 gpa:must(CAT,'Minimum cumulative grade point average of 2.00 in all coursework attempted at the University'),
 numbering:must(COURSES,'Upper Division'),
 ld:must(GUIDE,'Lower-division credits will not apply to the upper-division credit requirement.'),
 notGuaranteed:must(GUIDE,'Credit is not guaranteed until official transcripts are reviewed and credit is applied to a student’s official degree requirements.'),
 ace:must(GUIDE,'Before completing additional Sophia Learning courses, students should confirm any ACE recommendation is still active and work with their Academic Advisor to confirm applicability to students’ unique remaining degree requirements.'),
 oneArea:must(GUIDE,'Incoming options that meet more than one area of recommendation can only be applied to one area, unless the option carries sufficient credit for additional area(s).'),
 asterisk:must(GUIDE,'For recommendations marked with an asterisk (*), additional information must be confirmed before credit may be applied.'),
 maxCredit:must(GUIDE,'Semester Credits listed is the maximum number of credits students may receive at UAGC from the incoming option(s).'),
 gen104:must(CAT,'Bachelor students who transfer in with less than 30 transferable credits will be scheduled to take GEN 104 as their 2nd course following GEN 101. GEN 104 will satisfy 3 credits of elective requirements.')};
const mf={
 catalogYear:'2026–2027',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'University of Arizona Global Campus 2026–2027 Academic Catalog',sourceUrl:CAT_URL,checkedOn:CHECKED},
 defaultProviders:['Sophia'],
 institutionMinCredits:30,upperMinCredits:30,majorMinInstitutionCredits:0,
 upperGroupMinimums:[{group:'major',credits:18}],
 policyEvidence:{
  externalMaxCredits:{value:90,creditSystem:'semester',sourceIds:[CAT],quotes:[q.maxTransfer],scope:'Combined traditional transfer and credit for prior learning toward a 120-credit bachelor’s degree.'},
  institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[CAT],quotes:[q.residency,q.pla],scope:'At least 30 UAGC credits; prior learning assessment credit does not count toward them.'},
  upperMinCredits:{value:30,creditSystem:'semester',sourceIds:[CAT,GUIDE],quotes:[q.upper,q.upperMajor,q.ld],scope:'30 upper-division credits, including 18 upper-division credits in the major. Lower-division transfer credit applied to an upper-division UAGC course does not count toward the upper-division minimum.'},
  alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[CAT],quotes:[q.maxTransfer],checkedOn:CHECKED,scope:'Credit for prior learning (which includes ACE-recommended Sophia credit) shares the combined 90-credit bachelor’s maximum; no separate ACE limit is published for this degree.'}},
 pricing:{model:'per-credit',amount:460,period:'credit',currency:'USD',
  fees:[{id:'technology',label:'Technology Fee',amount:115,per:'course',currency:'USD'},{id:'graduation',label:'Graduation fee',amount:150,frequency:'one-time',currency:'USD'}],
  sourceIds:[TUITION],sourceUrl:CAT_URL,checkedOn:CHECKED,
  quotes:[must(TUITION,'100- to 400-level Courses $460.00'),must(TUITION,'Technology Fee (per course)* $115.00'),must(TUITION,'Graduation fee $150.00')],
  notes:['$460 per credit is the catalog’s standard undergraduate tuition for 100- to 400-level courses; a $115 Technology Fee is charged per course, plus a one-time $150 graduation fee.','Military, first responder and other UAGC grants or reduced rates are not applied.'],
  exclusions:['Books and course digital materials (the catalog lists a $125 average per course), lab fees, the background check and transcript fees are not included.','Outside-provider subscriptions are estimated separately.']},
 policySourceIds:[CAT,GUIDE],
 graduationRequirements:[{id:'gpa',title:'Overall GPA',description:'Minimum cumulative GPA of 2.00 in all coursework attempted at UAGC.',sourceIds:[CAT]}],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 120-credit Bachelor of Arts in Business Administration ledger from the UAGC 2026–2027 catalog, with outside options only from UAGC’s own Sophia Learning Transfer Guide (November 24, 2026).',
 curriculumSections:[
  {id:'foundations',title:'Global Campus Foundations Requirements',parentId:'general',requirementIds:['gen-103','eng-121','eng-122','quantitative-reasoning','artist-humanist','natural-scientist','critical-thinking','pol-202'],sourceId:CAT},
  {id:'major',title:'Major Course Requirements',parentId:'major',requirementIds:major.map(([c])=>idOf(c)),sourceId:CAT},
  {id:'electives',title:'Electives',parentId:'elective',requirementIds:['electives'],sourceId:CAT}],
 rulesNotes:[
  'Credit units are semester credits throughout.',
  'Global Campus Foundations total 33 credits; 9 of them (Digital Fluency, Social Scientist Perspective and Oral Communication) are met by the starred major courses INF 220, ECO 203 and BUS 340, so the ledger lists 24 separate Foundations credits.',
  'Outside options come only from UAGC’s Registrar-published Sophia Learning Transfer Guide (11.24.26). A guide row is used only where it names the UAGC course or Foundations area in this ledger, or “Elective”. Rows marked with an asterisk need extra information confirmed before credit is applied.',
  'Rows the guide marks with a cross (†) are lower-division credit applied to an upper-division UAGC course: they satisfy the course but not the 30-credit upper-division minimum, so more upper-division electives may be needed.',
  'GEN 101 is required as the first UAGC course unless 30 transferable credits are shown before enrollment; students with fewer than 30 transfer credits also take GEN 104, which counts as 3 elective credits.',
  'UAGC progression rule: Information, Research and Inquiry and Written Communication must be complete, with at least 30 credits earned, before 300/400-level courses.',
  'Credit is not guaranteed until UAGC reviews official transcripts; students should confirm with their Academic Advisor that each ACE recommendation is still active before taking more Sophia courses.',
  'Cost is an estimate: the catalog’s $460 per-credit undergraduate tuition, the $115 per-course Technology Fee and the $150 graduation fee, before aid. Books and course materials are not included.'],
 unresolved:[],
 policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[CAT],quotes:[q.maxTransfer],checkedOn:CHECKED,message:'UAGC’s catalog sets one combined limit: “A maximum of 90 credits of combined traditional and credit for prior learning credits” toward a bachelor’s degree. No separate limit for ACE-recommended credit is published for this degree, so the plan applies the 90-credit combined limit.'}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:'curriculum-uagc-'+SLUG,routeIds:['uagc-'+SLUG],title:'Bachelor of Arts in Business Administration',level:'bachelor',catalog:'University of Arizona Global Campus 2026–2027 Academic Catalog',totalCredits:120,
 review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:90,creditSystem:'semester',sourceIds:[CAT],quotes:[q.maxTransfer]},oneAwardPerSourceCourse:{value:true,basis:'UAGC’s Sophia guide applies an incoming course to one area of recommendation unless it carries enough credit for more; each Sophia course in this plan awards one requirement.',sourceIds:[GUIDE],quotes:[q.oneArea]}},
 quotes:[must(CAT,'Bachelor of Arts in Business Administration'),q.total,must(CAT,'Global Campus Foundations Requirements: *33 credits'),must(CAT,'Major Course Requirements: *48 credits'),q.shared,q.gpa,q.gen104,q.notGuaranteed,q.ace,q.oneArea,q.asterisk,q.maxCredit,q.numbering],
 modelFields:mf,requirements:req};
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
write(`programs/${SLUG}.json`,program);

// 4. School: route, order, defaults.
school.checkedOn=CHECKED;
school.publish??={path:'content/curricula/uagc.json'};
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.programDefaults??={format:'Online',modalities:['online'],paceModel:'course-term'};
school.routes??=[];
const route={id:'uagc-'+SLUG,title:'Bachelor of Arts in Business Administration',school:'University of Arizona Global Campus',schoolId:'uagc',level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:CAT_URL,sourceId:CAT,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
write('school.json',school);

// 5. Equivalencies from the school-hosted guide.
const guideLines=fs.readFileSync(path.join(root,'content/source-captures/4e3e8abe87083054.txt'),'utf8').split('\n');
function guideQuote(ace,token){const i=guideLines.findIndex(l=>l.includes(ace+' '));if(i<0)throw Error('Guide row not found '+ace);
 let text='';for(let k=i;k<Math.min(i+7,guideLines.length);k++){text=(text+' '+guideLines[k]).trim();if(norm(text).includes(norm(token)))return must(GUIDE,text);}throw Error(`Guide row ${ace} lacks ${token}`);}
const provider=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/sophia.json'),'utf8'));
const providerCourse=code=>provider.courses.find(c=>c.code===code);
// [ace, credits, LD/UD, requirementId, receivingCode|null, receivingTitle, quoteToken, cross, asterisk]
const G=[
 ['SOPH-0015',3,'LD','eng-121',null,'Written Communication I','Written Communication I'],
 ['SOPH-0015',3,'LD','eng-122',null,'Written Communication II','Written Communication II'],
 ['SOPH-0030',3,'LD','eng-122',null,'Written Communication II','Written Communication II'],
 ['SOPH-0049',3,'LD','eng-122',null,'Written Communication II','Written Communication II'],
 ['SOPH-0001',3,'LD','quantitative-reasoning',null,'Quantitative Reasoning','Quantitative Reasoning'],
 ['SOPH-0069',3,'LD','quantitative-reasoning',null,'Quantitative Reasoning','Quantitative Reasoning'],
 ['SOPH-0055',3,'LD','quantitative-reasoning',null,'Quantitative Reasoning','Quantitative Reasoning'],
 ['SOPH-0005',3,'LD','quantitative-reasoning',null,'Quantitative Reasoning','Quantitative Reasoning'],
 ...['SOPH-0006','SOPH-0029','SOPH-0076','SOPH-0022','SOPH-0025','SOPH-0027','SOPH-0020','SOPH-0008'].map(a=>[a,3,'LD','artist-humanist',null,'Artist and Humanist Perspective','Artist and Humanist Perspective']),
 ...['SOPH-0056','SOPH-0016','SOPH-0002','SOPH-0073'].map(a=>[a,3,'LD','natural-scientist',null,'Natural Scientist Perspective','Natural Scientist Perspective',false,true]),
 ['SOPH-0065',3,'LD','critical-thinking',null,'Interdisciplinary Critical Thinking','Interdisciplinary Critical Thinking'],
 ['SOPH-0048',3,'LD','critical-thinking',null,'Interdisciplinary Critical Thinking','Interdisciplinary Critical Thinking'],
 ['SOPH-0071',3,'LD','pol-202',null,'Interdisciplinary Civic Institutions','Interdisciplinary Civic'],
 ['SOPH-0054',3,'LD','mgt-330','MGT 330','Management for Organizations','†',true],
 ['SOPH-0089',3,'LD','bus-303','BUS 303','Human Resources Management','†',true],
 ['SOPH-0012',3,'LD','eco-203','ECO 203','Principles of Macroeconomics','ECO 203 Principles of Macroeconomics'],
 ['SOPH-0011',3,'LD','eco-204','ECO 204','Principles of Microeconomics','ECO 204 Principles of Microeconomics'],
 ['SOPH-0023',3,'LD','inf-220','INF 220','IS Principles','INF 220 IS Principles'],
 ['SOPH-0010',3,'LD','acc-201','ACC 201','Principles of Financial Accounting','ACC 201 Principles of Financial'],
 ['SOPH-0079',3,'LD','acc-202','ACC 202','Principles of Managerial Accounting','ACC 202 Principles of Managerial'],
 ['SOPH-0059',3,'LD','bus-340','BUS 340','Business Communications','†',true],
 ['SOPH-0034',3,'LD','bus-340','BUS 340','Business Communications','†',true],
 ['SOPH-0085',3,'UD','bus-330','BUS 330','Principles of Marketing','BUS 330 Principles of Marketing'],
 ['SOPH-0032',3,'LD','bus-311','BUS 311','Business Law','†',true],
 ['SOPH-0091',3,'UD','bus-308','BUS 308','Statistics for Managers','BUS 308 Statistics for Managers'],
 ['SOPH-0086',3,'UD','mgt-302','MGT 302','Foundations of Production and Operations Management','MGT 302 Foundations of Production and'],
 ['SOPH-0033',3,'LD','bus-401','BUS 401','Principles of Finance','†',true],
 ['SOPH-0044',3,'LD','electives','FIN 215','Personal Financial Management','FIN 215 Personal Financial'],
 ['SOPH-0013',3,'LD','electives','PRM 300','Introduction to Project Management','†',true],
 ['SOPH-0083',3,'UD','electives','BUS 318','Organizational Behavior','BUS 318 Organizational Behavior'],
 ['SOPH-0096',3,'UD','electives','MGT 380','Leadership for Organizations','MGT 380 Leadership for Organizations'],
 ['SOPH-0092',3,'UD','electives','HCA 346','Leadership and Management in Healthcare','HCA 346 Leadership and Management in'],
 ['SOPH-0090',3,'LD','electives','CRJ 201','Introduction to Criminal Justice','CRJ 201 Introduction to Criminal Justice'],
 ['SOPH-0051',3,'LD','electives','SOC 101','Introduction to Sociology','SOC 101 Introduction to Sociology'],
 ['SOPH-0094',3,'LD','electives','HIM 105','Medical Terminology','HIM 105 Medical Terminology'],
 ['SOPH-0058',3,'LD','electives','CPT 200','Fundamentals of Programming Languages','CPT 200 Fundamentals of Programming'],
 ['SOPH-0047',3,'LD','electives','INF 322','Database Management Systems','†',true],
 ['SOPH-0063',3,'LD','electives','HCS 308','Introduction to Nutritional Concepts','†',true],
 ['SOPH-0078',3,'LD','electives','PSY 304','Lifespan Development','†',true],
 ['SOPH-0024',3,'LD','electives','SPE 103','Oral Communication','SPE 103 Oral'],
];
const eq=read('equivalencies.json');
const lib=eq.conditionLibrary??={};
Object.assign(lib,{
 'uagc-official-evaluation':'UAGC: credit is not guaranteed until official transcripts are reviewed and applied to the student’s degree requirements.',
 'uagc-advisor-ace-active':'UAGC asks students to confirm the ACE recommendation is still active and to check applicability with their Academic Advisor before taking more Sophia courses.',
 'uagc-one-area':'UAGC applies an incoming course to only one area of recommendation unless it carries enough credit for more.',
 'uagc-lower-division-upper-course':'Lower-division credit (†) applied to an upper-division UAGC course does not count toward the upper-division credit requirement.',
 'uagc-asterisk-confirm':'UAGC marks this recommendation with an asterisk: additional information must be confirmed before credit is applied.'});
// Remove earlier runs, then mark Sophia-partner-page rows that the school-hosted guide replaces.
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!=='uagc-sophia-guide-review-2026-12-01');
const guideCodes=new Set(G.map(g=>g[0]));
let superseded=0;
for(const r of eq.equivalencies){
 if(r.provider!=='Sophia'||!guideCodes.has(r.code)||r.mappingReviewId!=='sophia-partner-import-uagc')continue;
 if(r.status==='published'){r.status='candidate';superseded++;}
 r.extra={...(r.extra||{}),supersededBy:GUIDE,candidateReason:'superseded-by-school-hosted-guide'};}
const copied=new Set(school.sources.map(s=>s.id));const needSources=new Set();
const rows=[];let skipped=[];
for(const [ace,credits,div,reqId,code,title,token,cross,star] of G){
 const pc=providerCourse(ace);if(!pc){skipped.push(ace);continue;}
 const upper=div==='UD';
 const conds=['uagc-official-evaluation','uagc-advisor-ace-active','uagc-one-area',...(cross?['uagc-lower-division-upper-course']:[]),...(star?['uagc-asterisk-confirm']:[])];
 const quote=guideQuote(ace,token);
 const row={id:`uagc-guide-${ace.toLowerCase()}-${reqId}`,status:'published',provider:'Sophia',code:ace,credits,creditSystem:'semester',sourceIds:[GUIDE],evidence:'published',evidenceType:'official-receiving-school-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:'uagc-sophia-guide-review-2026-12-01',quotes:[quote],scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId:reqId}},
  ...(code?{receivingCode:code}:{}),receivingTitle:title,
  ...(code?{}:{mappingEvidence:{schoolName:school.name,publisher:school.name,provider:'Sophia',providerCourseCode:ace,receivingCategory:title,credits,creditSystem:'semester',sourceIds:[GUIDE],claimOrigin:'receiving-school-published',scope:'UAGC’s Registrar-published Sophia Learning Transfer Guide lists this Global Campus Foundations area as an area of recommendation for the Sophia course.'}}),
  extra:{...(code?{}:{allocationType:'general-category',receivingCategory:title,categoryPlacementReviewed:true,categoryPlacementReviewId:'uagc-sophia-guide-review-2026-12-01',receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
   degreePlacementEvidence:{modelId:'curriculum-uagc-'+SLUG,schoolName:school.name,programName:'Bachelor of Arts in Business Administration',catalogYear:'2026–2027',modality:'online',requirementId:reqId,receivingCategory:title,credits,actualAllocatedCredits:credits,creditSystem:'semester',placementType:'general-category',sourceIds:[CAT,GUIDE],scope:'The 2026–2027 catalog lists this Foundations area for the BA in Business Administration; the guide places the Sophia course in it. One course meets the area.'}}),
   upper,receivingClassification:upper?'Upper division':'Lower division',guideDivision:div,...(cross?{lowerDivisionForUpperCourse:true}:{}),...(star?{additionalInformationRequired:true}:{}),placementBasis:code?`UAGC’s guide names ${code} for this Sophia course.`:`UAGC’s guide lists “${title}” as an area of recommendation for this Sophia course.`}};
 rows.push(row);
 for(const id of pc.identitySourceIds||[])if(!copied.has(id))needSources.add(id);}
eq.equivalencies.push(...rows);
// Provider identity sources referenced by these Sophia courses, copied from the kit that captured them.
if(needSources.size){const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
 for(const id of needSources){let found=null;for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(!fs.existsSync(f))continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id);if(s){found={...s,copiedFor:'uagc-sophia-guide-review-2026-12-01:provider-identity'};break;}}
  const prov=provider.sources?.some(s=>s.id===id);if(found&&!prov){school.sources.push(found);copied.add(id);}}
 write('school.json',school);}
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,upperInLedger:upperTotal,guideRows:rows.length,skippedMissingProviderCourse:skipped,supersededPublished:superseded,copiedIdentitySources:[...needSources]}));
