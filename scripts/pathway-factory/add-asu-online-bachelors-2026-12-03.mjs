/**
 * Adds five Arizona State University (ASU Online) bachelor's programs (research round 2, 2026-12-03):
 * Business (Business Administration) BA, Psychology BS, Information Technology BS, Criminology and Criminal Justice BS,
 * Health Care Administration and Policy BS. ASU Online links each program to the ASU degree search record with these
 * plan codes (BABUSBABA, ASPGSBS, TSIFTBS, PPCRIMJBS, NHHCDBS).
 * Ledger: the 2026-2027 curriculum checksheets on degrees.apps.asu.edu, plus the ASU Academic Catalog's General Studies
 * Gold requirements (catalog.asu.edu/ug_gsr), undergraduate graduation requirements (catalog.asu.edu/undergraduatereq),
 * transfer credit policy (catalog.asu.edu/transfer), credit by examination tables (catalog.asu.edu/credit_exam) and the
 * Fall 2026 non-resident ASU Online undergraduate tuition and fee schedule. Pace comes from the ASU Online program pages
 * (7.5-week classes). Accreditation: each checksheet states ASU's programs are accredited by the Higher Learning Commission.
 * Outside options: ONLY the CLEP and DSST credit tables ASU publishes. An exam whose ASU course equivalent is a course the
 * program names is a school-published match; an exam awarded as elective or department-elective credit, or used under a
 * category rule, is marked as needing ASU's confirmation. ASU publishes no Sophia, Study.com, StraighterLine or similar
 * course equivalencies, so none are used.
 * ASU Universal Learner Courses (ULC): ASU's own courses for learners not yet admitted, from the captured course pages
 * (content/research/asu-ulc-courses-2026-12-03.json) and the ULC FAQ ($25 + $400 per course). Same-course matches are
 * published; General Studies and elective placements need ASU's confirmation. ULC credit is counted as outside credit.
 * General Studies Gold: the checksheets list a course's Gold designation next to it, and ASU says one course can meet
 * university, college and major requirements at once. Gold areas that the named required courses do not already carry
 * are added as their own requirements; the rest of the 120 credits are university electives, with enough upper-division
 * electives to reach 45 upper-division credits.
 * Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='asu',kitDir=path.join(root,'content/pathway-kits',ID);
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const CHECKED='2026-12-03',RECHECK='2027-03-03',REVIEW='asu-credit-exam-review-2026-12-03',ULC_REVIEW='asu-universal-learner-review-2026-12-03';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources.
const school=readOr('school.json',{kind:'pathway-kit-school',version:1,id:ID,name:'Arizona State University',creditSystem:'semester',checkedOn:CHECKED,sources:[]});
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const S={babus:'asu-checksheet-2026-babusbaba',psych:'asu-checksheet-2026-aspgsbs',it:'asu-checksheet-2026-tsiftbs',ccj:'asu-checksheet-2026-ppcrimjbs',hcap:'asu-checksheet-2026-nhhcdbs',
 gold:'asu-catalog-general-studies-gold',ugreq:'asu-catalog-undergraduate-requirements',transfer:'asu-catalog-transfer-credit',exam:'asu-catalog-credit-by-exam',fees:'asu-fall-2026-online-nonresident-tuition',
 obabus:'asu-online-page-babusbaba',opsych:'asu-online-page-aspgsbs',oit:'asu-online-page-tsiftbs',occj:'asu-online-page-ppcrimjbs',ohcap:'asu-online-page-nhhcdbs'};
const CS='ASU degree search curriculum checksheet, catalog year 2026-2027, accessed 2026-12-03',CAT='ASU Academic Catalog page (web), accessed 2026-12-03',OL='ASU Online program page (web), accessed 2026-12-03';
const newSources=[
 src(S.babus,'ASU 2026-2027 curriculum checksheet: Business (Business Administration), BA (BABUSBABA)','887eae7fb69a67cc',['curriculum','accreditation'],CS),
 src(S.psych,'ASU 2026-2027 curriculum checksheet: Psychology, BS (ASPGSBS, New College)','2931c87cd1a2045a',['curriculum','accreditation'],CS),
 src(S.it,'ASU 2026-2027 curriculum checksheet: Information Technology, BS (TSIFTBS)','d3edb77ef95750d2',['curriculum','accreditation'],CS),
 src(S.ccj,'ASU 2026-2027 curriculum checksheet: Criminology and Criminal Justice, BS (PPCRIMJBS)','1db6d69b5f74bee3',['curriculum','accreditation'],CS),
 src(S.hcap,'ASU 2026-2027 curriculum checksheet: Health Care Administration and Policy, BS (NHHCDBS)','3496a81398874338',['curriculum','accreditation'],CS),
 src(S.gold,'ASU Academic Catalog: General Studies requirements (General Studies Gold)','1c00721a3bea269e',['curriculum','policy'],CAT),
 src(S.ugreq,'ASU Academic Catalog: Undergraduate degree requirements (120 credits, 45 upper-division, resident credit, credit by examination limit)','a74cb1b31b59f1a1',['policy'],CAT),
 src(S.transfer,'ASU Academic Catalog: Transfer credit','9a8dbeed36c2e694',['policy'],CAT),
 src(S.exam,'ASU Academic Catalog: Credit by examination (CLEP and DSST credit tables)','f42f82cfb91b5879',['policy','transfer-equivalency'],CAT),
 src(S.fees,'ASU Academic Catalog: Fall 2026 non-resident undergraduate online degree program tuition and fees','e88d866f936d5fe3',['pricing'],CAT),
 src(S.obabus,'ASU Online: Bachelor of Arts in Business – Business Administration','8c31946138d40993',['program-page'],OL),
 src(S.opsych,'ASU Online: Bachelor of Science in Psychology','f039acafa0cf2cb3',['program-page'],OL),
 src(S.oit,'ASU Online: Bachelor of Science in Information Technology','c01e04eb3a691153',['program-page'],OL),
 src(S.occj,'ASU Online: Bachelor of Science in Criminology and Criminal Justice','ca5e8f11da5c7ee1',['program-page'],OL),
 src(S.ohcap,'ASU Online: Bachelor of Science in Health Care Administration and Policy','aecf381d0923fd55',['program-page'],OL)];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;s.captureSha256=meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const MISSES=[];const must=(id,text)=>{if(!capText(id).includes(norm(text))){if(process.env.SOFT){MISSES.push(id+' :: '+text);}else throw Error(`Quote not in ${id}: ${text}`);}return {sourceId:id,text};};
process.on('exit',()=>{if(MISSES.length)console.error('MISSES\n'+MISSES.join('\n'));});
const q={
 grad:must(S.ugreq,'Students must have completed a minimum of 120 credit hours to graduate with a baccalaureate degree; at least 45 credit hours must be in upper-division courses.'),
 examMax:must(S.ugreq,'No more than 60 credit hours earned in independent learning courses or earned by comprehensive examination (including Advanced Placement, College-Level Examination Program, DANTES Subject Standardized Test, Cambridge International exam and International Baccalaureate exams) are accepted for credit toward the baccalaureate degree.'),
 resident:must(S.ugreq,'Every candidate for an undergraduate degree is required to earn a minimum of 30 credit hours in resident credit courses at ASU.'),
 residentClep:must(S.ugreq,'Credit earned through independent learning, Advanced Placement testing, the College-Level Examination Program or an International Baccalaureate exam is excluded when calculating ASU resident hours.'),
 applic:must(S.transfer,'The applicability of a specific transfer course toward an ASU degree program depends on the requirements of the department, division, college or school in which the student is enrolled at ASU.'),
 college:must(S.transfer,'The ASU college of a student\'s major determines how transfer courses fulfill the degree requirements of the ASU major.'),
 goldTotal:must(S.gold,'All students enrolled in a baccalaureate or associate degree program must successfully complete a minimum of 35 credit hours of approved general studies courses.'),
 goldClep:must(S.gold,'Credits earned through College-Level Examination Program may be applied to General Studies Gold requirements, with the exception of Scientific Thinking in Natural Sciences.'),
 concurrent:must(S.gold,'A well-planned program should enable a student to concurrently satisfy requirements at the university, college or school levels, and within their major.'),
 fyc:must(S.gold,'students must complete, per university graduation requirements , ENG 101 and ENG 102, or ENG 105 with a grade of "C" (2.00) or higher'),
 clepTable:must(S.exam,'Students who have taken a College-Level Examination of the College Entrance Examination Board may receive university credit.'),
 clepScore:must(S.exam,'a student must receive a score of 50 (computer-based testing scale) or higher.'),
 clepDup:must(S.exam,'CLEP examination credit is not given if it duplicates credit previously earned by the student at the university or accepted by the university for work done elsewhere.'),
 clepScit:must(S.exam,'or the General Studies Gold requirement for Scientific Thinking in the Natural Sciences (SCIT).'),
 dec:must(S.exam,'A DEC course is not directly equivalent to a current ASU course but could be used to fulfill graduation requirements.'),
 dsst:must(S.exam,'Credit is awarded for score results equal to or above the American Council on Education\'s recommended score if the subject examination is applicable to a program of study at ASU, or credit may be assigned as elective.'),
 tuition:must(S.fees,'Non-Resident Online Undergraduate Tuition $580 $1,160'),noCap:must(S.fees,'Online tuition for non-resident students is billed per credit hour with no cap.'),
 sif:must(S.fees,'Student-initiated Fee (7) 48 48 48 48 48 48 78 78'),atf:must(S.fees,'Advanced Technology Fee (8) 50 50 50 50 50 50 100 100'),
 feeYear:must(S.fees,'represent tuition and fees as currently approved for the 2026-2027 academic year.')};
const GOLD={HUAD:'Humanities, Arts and Design (six credit hours - two courses)',SOBE:'Social and Behavioral Sciences (three credit hours)',SCIT:'Scientific Thinking in Natural Sciences (eight credit hours - two courses)',
 QTRS:'Quantitative Reasoning (three credit hours)',MATH:'Mathematics (three credit hours)',AMIT:'American Institutions (three credit hours)',CIVI:'Governance and Civic Engagement (three credit hours)',
 GCSI:'Global Communities, Societies and Individuals (three credit hours)',SUST:'Sustainability (three credit hours)'};
const GOLD_NAMES={HUAD:'Humanities, Arts and Design',SOBE:'Social and Behavioral Sciences',SCIT:'Scientific Thinking in Natural Sciences',AMIT:'American Institutions',CIVI:'Governance and Civic Engagement',GCSI:'Global Communities, Societies and Individuals',SUST:'Sustainability'};

// 2. Programs. Requirements are built from checksheet rows; designations are the ones the checksheet prints.
const upperOf=code=>Number((code.match(/\d{3}/)||['0'])[0])>=300;
const idOf=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// Designations the checksheets print for courses an ASU exam award can equal (used only for rule placements).
const DESIG={'PSY 101':'SOBE','SOC 101':'SOBE','ECN 211':'SOBE','ECN 212':'SOBE','MAT 117':'MATH','MAT 114':'MATH'};
function programBuilder(p){
 const req=[],SRC=p.src,qs=t=>must(SRC,t);
 const course=(group,code,title,o={})=>{const alts=[[code,title],...(o.alts||[])];
  const r={id:o.id||idOf(code),title:alts.length>1?alts.map(([c,t])=>`${c} ${t}`).join(' or '):`${title}`,credits:o.credits||3,category:o.category||'major',group,subgroup:group,upper:alts.every(([c])=>upperOf(c)),institutionalOnly:false,
   sourceIds:[SRC],quotes:[...(o.head?[qs(o.head)]:[]),...(o.skipAuto?[]:alts.map(([c,t])=>qs(`${c} ${t}`))),...(o.quotes||[]).map(qs)],
   institutionOptions:alts.map(([c,t])=>({code:c,title:t,credits:o.credits||3,upper:upperOf(c),sourceIds:[SRC]})),
   notes:o.notes||(alts.length>1?'The checksheet lists these as alternatives.':'Required course.'),...(o.desig?{generalStudies:o.desig}:{})};
  if(alts.length===1)r.code=code;if(o.accepts)r.accepts=o.accepts;req.push(r);return r;};
 const block=(group,id,title,credits,o={})=>{const piece=o.piece||3,n=Math.ceil(credits/piece),out=[];
  for(let i=1;i<=n;i++){const cr=i<n?piece:credits-piece*(n-1);
   const r={_label:title,id:n>1?`${id}-${i}`:id,title:n>1?`${title} · ${i} of ${n}`:title,credits:cr,category:o.category||'major',group,subgroup:o.subgroup||group,upper:Boolean(o.upper),institutionalOnly:false,selectionRequired:true,allocationOf:id,areaRequirement:true,
    sourceIds:[...new Set([SRC,...(o.sources||[])])],quotes:[...(o.quotes||[]).map(x=>typeof x==='string'?qs(x):x)],notes:o.notes||'',...(o.options?{institutionOptions:o.options.map(([c,t])=>({code:c,title:t,credits:cr,upper:upperOf(c),sourceIds:[o.optionSource||SRC]})).filter(c=>!r_upperMismatch(o.upper,c))}:{})};
   if(o.options){r.selectionRequired=false;delete r.allocationOf;delete r.areaRequirement;}
   if(o.accepts)r.accepts=o.accepts;req.push(r);out.push(r);}return out;};
 const r_upperMismatch=(upper,c)=>upper&&!c.upper;
 p.build({course,block,qs});
 // FYC (6) and the first-year seminar are on every checksheet.
 for(const [area,credits] of Object.entries(p.goldGaps)){
  block('general-studies',`gs-${area.toLowerCase()}`,`General Studies Gold: ${GOLD_NAMES[area]} (${area})`,credits,{category:'general',piece:area==='SCIT'?4:3,sources:[S.gold],quotes:[must(S.gold,GOLD[area]),q.goldTotal,q.concurrent,...(area==='SCIT'?[q.goldClep]:[])],
   accepts:code=>DESIG[code]===area&&area!=='SCIT',notes:`General Studies Gold requires ${GOLD[area].replace(/^[^(]+\(/,'').replace(/\)$/,'')} of ${area}; none of this program’s named required courses carries ${area} on the checksheet, so it is planned separately. A course can count here and toward another requirement at the same time when it carries the designation.`+(area==='SCIT'?' CLEP credit cannot be used for SCIT.':'')});}
 const sum=()=>req.reduce((n,r)=>n+r.credits,0),upperSum=()=>req.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0);
 const electives=120-sum();if(electives<0)throw Error(p.slug+' over 120: '+sum());
 const upperNeed=Math.max(0,45-upperSum());
 const n=Math.ceil(electives/3);
 for(let i=1;i<=n;i++){const cr=i<n?3:electives-3*(n-1),upper=i<=Math.ceil(upperNeed/3);
  req.push({_label:upper?'Upper-division university elective':'University elective',freeElective:true,id:`university-elective-${i}`,title:`University elective${upper?' (upper division)':''} · ${i} of ${n}`,credits:cr,category:'electives',group:'university-electives',subgroup:'university-electives',upper,institutionalOnly:false,selectionRequired:true,allocationOf:'university-electives',
   sourceIds:[SRC,S.ugreq],quotes:[q.grad],notes:upper?'Upper-division elective: the named upper-division requirements do not reach the 45 upper-division credits ASU requires.':'Elective credit to reach 120 credits.'});}
 if(sum()!==120)throw Error(p.slug+' totals '+sum());if(upperSum()<45)throw Error(p.slug+' upper '+upperSum());
 if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate id in '+p.slug);
 return req;
}
const FYC=({course},src)=>{course('first-year-composition','ENG 101','First-Year Composition',{id:'eng-101',category:'general',alts:[['ENG 105','Advanced First-Year Composition'],['ENG 107','First-Year Composition']],head:'First-Year Composition',
  notes:'First-year composition: ENG 101 and ENG 102, or ENG 105 alone, or ENG 107 and ENG 108.'});
 course('first-year-composition','ENG 102','First-Year Composition',{id:'eng-102',category:'general',alts:[['ENG 108','First-Year Composition']],notes:'Second first-year composition course (not needed after ENG 105).'});};

const PROGRAMS=[
 {slug:'ba-business-administration',key:'babus',src:S.babus,page:S.obabus,plan:'BABUSBABA',title:'Bachelor of Arts in Business (Business Administration)',checksheetTitle:'Business (Business Administration), BA',college:'W. P. Carey School of Business',field:'business',fields:['business'],feeTier:5,feePerCredit:140,
  goldGaps:{HUAD:6,SCIT:8,AMIT:3,SUST:3},
  sections:[['career-navigation','Career Navigation (1 credit)'],['business-core','Business Core (18 credits)'],['upper-division-business','International business, major, track and capstone courses (21 credits)'],['business-skills','Business Skills Courses (24 credits)'],['other-business','Other Business Courses (16 credits)'],['first-year-composition','First-Year Composition (6 credits)']],
  build({course,block,qs}){
   block('career-navigation','wpc-career-navigation','Career Navigation: WPC 148, WPC 248 or WPC 347, WPC 348 and WPC 448 (0.25 credit each)',1,{quotes:['Career Navigation','WPC 148 First-Year Introduction to Career Development 0.25 credit hours','WPC 348 Junior Networking Foundations','WPC 448 Senior Career Transition Management','New transfer students will take WPC 347.'],
    notes:'Four 0.25-credit W. P. Carey career courses (1 credit in all), taken at ASU. New transfer students take WPC 347 instead of WPC 248.'});
   course('business-core','FIN 300','Fundamentals of Finance',{alts:[['FIN 303','Honors Finance']],head:'Business Core'});
   course('business-core','LES 305','Business Law and Ethics for Managers');
   course('business-core','MGT 300','Principles of Management and Leadership',{alts:[['MGT 303','Honors Organizational Strategies, Leadership, and Behavior']]});
   course('business-core','MKT 300','Marketing and Business Performance',{alts:[['MKT 303','Honors Marketing Theory and Practice']]});
   course('business-core','SCM 300','Global Supply Operations',{alts:[['SCM 303','Honors Global Supply Operations']]});
   course('business-core','WPC 300','Problem Solving and Actionable Analytics',{notes:'Required course; carries the Quantitative Reasoning (QTRS) designation.'});
   block('upper-division-business','international-business-course','International Business Course (GCSI)',3,{upper:true,quotes:['International Business Course','AGB 302 International Management and Agribusiness','MGT 302 Principles of International Business'],
    options:[['AGB 302','International Management and Agribusiness'],['ECN 306','Survey of International Economics'],['MGT 302','Principles of International Business'],['MKT 425','Global Marketing Management'],['SCM 463','Global Supply Chain Management']],notes:'One international business course; each listed choice carries the Global Communities, Societies and Individuals (GCSI) designation.'});
   course('upper-division-business','BUS 384','Business Operations and Planning',{head:'Major Courses'});
   course('upper-division-business','MGT 411','Leading Organizations');
   block('upper-division-business','business-administration-track','Business Administration track course (Business Administration, Healthy Lifestyles Coaching or Human Resources track)',9,{upper:true,quotes:['Business Administration Track Course','Students choose three courses from one track: Business Administration, Healthy Lifestyles Coaching, or Human Resources.'],
    notes:'Three upper-division courses from one track (Business Administration, Healthy Lifestyles Coaching or Human Resources).'});
   course('upper-division-business','WPC 470','Business Leadership Capstone',{head:'Business Capstone',quotes:['All upper-division Business Core classes (including International Business course) must be completed before enrolling in WPC 470.'],notes:'Capstone; all upper-division Business Core classes come first.'});
   course('business-skills','ACC 231','Uses of Accounting Information I',{alts:[['ACC 261','Honors Fundamentals of Financial Accounting']],head:'Business Skills Courses'});
   course('business-skills','ACC 241','Uses of Accounting Information II',{alts:[['ACC 271','Honors Fundamentals of Managerial Accounting']]});
   course('business-skills','CIS 105','Computer Applications and Information Technology');
   course('business-skills','ECN 211','Macroeconomic Principles',{notes:'Required course; carries the Social and Behavioral Sciences (SOBE) designation.'});
   course('business-skills','ECN 212','Microeconomic Principles');
   course('business-skills','ECN 221','Business Statistics');
   course('business-skills','MAT 117','College Algebra',{id:'business-math-1',alts:[['MAT 210','Brief Calculus']],head:'Business Skill - Math Courses',quotes:['Students must complete two math courses. Students either complete MAT 117 and MAT 210 OR MAT 210 and MAT 211 or a quantitative course.'],
    notes:'First of two math courses: MAT 117 (MAT 117 track) or MAT 210 (MAT 210 track).'});
   course('business-skills','MAT 210','Brief Calculus',{id:'business-math-2',alts:[['MAT 211','Mathematics for Business Analysis'],['ACO 100','All About Data: Design, Query, and Visualization'],['EDS 223','Design Thinking'],['EDT 180','Technology Literacy: Problem Solving using Digital Technology Applications']],
    notes:'Second math course: MAT 210 after MAT 117, or a quantitative course (MAT 211, ACO 100, EDS 223, EDT 180) after MAT 210.'});
   course('other-business','COM 259','Communication in Business and the Professions',{head:'Other Business Courses'});
   course('other-business','ENG 302','Business Writing');
   block('other-business','psy-elective','PSY elective with the Social and Behavioral Sciences (SOBE) designation',3,{quotes:['PSY Elective AND Social and Behavioral Sciences (SOBE)'],accepts:c=>c.startsWith('PSY ')&&DESIG[c]==='SOBE',notes:'Any PSY course that carries SOBE.'});
   block('other-business','soc-elective','SOC elective with the Social and Behavioral Sciences (SOBE) designation',3,{quotes:['SOC Elective AND Social and Behavioral Sciences (SOBE)'],accepts:c=>c.startsWith('SOC ')&&DESIG[c]==='SOBE',notes:'Any SOC course that carries SOBE.'});
   block('other-business','wpc-150-or-elective','WPC 150 Business and Society (first-year students) or 3 elective credits (transfer students)',3,{quotes:['WPC 150 Business and Society','Transfer students will not be required to complete WPC 150 and instead will complete three hours of elective credit.'],
    notes:'First-year business students take WPC 150; transfer students complete three elective credits instead.'});
   course('other-business','WPC 101','Student Success in Business',{credits:1,category:'general',head:'ASU 101 or College-Specific First-Year Seminar',quotes:['WPC 101 is the W. P. Carey School of Business course that satisfies ASU 101.'],notes:'First-year seminar (1 credit), required of first-year students.'});
   FYC({course});}},
 {slug:'bs-psychology',key:'psych',src:S.psych,page:S.opsych,plan:'ASPGSBS',title:'Bachelor of Science in Psychology',checksheetTitle:'Psychology, BS',college:'New College of Interdisciplinary Arts and Sciences',field:'psychology',fields:['psychology','social-sciences'],feeTier:2,feePerCredit:45,
  goldGaps:{HUAD:6,AMIT:3,CIVI:3,GCSI:3,SUST:3},
  sections:[['psychology-core','Psychology Core (13 credits)'],['psychology-electives','Psychology Electives (27 credits)'],['new-college','New College and interdisciplinary requirements (26 credits)'],['first-year-composition','First-Year Composition (6 credits)']],
  build({course,block}){
   course('psychology-core','PSY 101','Introduction to Psychology',{head:'Psychology Core'});
   course('psychology-core','PSY 230','Introduction to Statistics');
   course('psychology-core','PSY 290','Research Methods',{credits:4,quotes:['PSY 290 Research Methods (SCIT) 4 credit hours'],notes:'Required course (4 credits); carries the Scientific Thinking in Natural Sciences (SCIT) designation.'});
   course('psychology-core','PSY 330','Statistical Methods');
   block('psychology-electives','psy-elective-any-level','PSY elective (200-, 300- or 400-level list)',3,{quotes:['Psychology Electives','200-Level','PSY 211 The Criminal Mind','PSY 215 Psychology of Work'],notes:'One psychology elective from the checksheet’s 200-, 300- or 400-level lists.'});
   block('psychology-electives','psy-upper-elective','Upper-division psychology elective',12,{upper:true,quotes:['Up to 3 credit hours of experiential learning (PSY 384/399/484/493/499) may apply toward this requirement.'],notes:'12 upper-division credits from the checksheet’s 300- and 400-level PSY lists.'});
   block('psychology-electives','cognitive-science-elective','Upper-division Cognitive Science elective',6,{upper:true,quotes:['Cognitive Science Electives','PSY 470 Psychopharmacology'],notes:'6 upper-division credits from the Cognitive Science list.'});
   block('psychology-electives','social-developmental-elective','Upper-division Social and Developmental Psychology elective',6,{upper:true,quotes:['Social and Developmental Psychology Electives','PSY 443 Child and Adolescent Psychological Disorders'],notes:'6 upper-division credits from the Social and Developmental Psychology list.'});
   block('new-college','new-college-global-civic','New College proficiency: upper-division GCSI or CIVI course',6,{upper:true,quotes:['New College Proficiency - Global and Civic Engagement','satisfied through completion of six credits of upper-division courses with a Global Communities, Societies and Individuals (GCSI) or Governance and Civic Engagement (CIVI) designation, in addition to the courses used to meet the university general studies'],
    notes:'Six upper-division credits carrying GCSI or CIVI, in addition to the courses that meet General Studies Gold.'});
   block('new-college','interdisciplinary-requirement','Interdisciplinary requirement (ACO 100, CIS 105, CSE 180 or EDT 180)',3,{quotes:['Interdisciplinary Requirements','ACO 100 All About Data: Design, Query, and Visualization','EDT 180 Technology Literacy: Problem Solving using Digital Technology Applications'],
    options:[['ACO 100','All About Data: Design, Query, and Visualization'],['CIS 105','Computer Applications and Information Technology'],['CSE 180','Computing, Data and AI Literacy'],['EDT 180','Technology Literacy: Problem Solving using Digital Technology Applications']]});
   block('new-college','life-science-lecture-lab','Life Science lecture and lab (SCIT; BCH, BIO, FOR, LSC or MIC)',4,{piece:4,quotes:['Life Science Lecture and Lab','Students must complete a lecture and lab combination with the General Studies SCIT designation from one of the above subject codes.'],notes:'A lecture and lab with SCIT from BCH, BIO, FOR, LSC or MIC. CLEP credit cannot meet SCIT.'});
   block('new-college','additional-scit','Scientific Thinking in Natural Sciences (SCIT), second course',4,{piece:4,quotes:['Scientific Thinking in Natural Sciences (SCIT)','PSY 290 does not count towards this requirement.'],notes:'A second SCIT course (PSY 290 does not count). CLEP credit cannot meet SCIT.'});
   course('new-college','MAT 119','Finite Mathematics',{id:'math-mat-119-or-170',alts:[['MAT 170','Precalculus']],quotes:['or higher level MATH general studies course'],accepts:c=>DESIG[c]==='MATH'&&c!=='MAT 114'&&c!=='MAT 117',notes:'MAT 119, MAT 170 or a higher-level MATH general studies course.'});
   block('new-college','psychology-related-area','Psychology related area elective (ASB, … or SOC)',3,{quotes:['Psychology Related Area Electives','SOC Elective'],accepts:c=>c==='SOC 101',notes:'One course from the related-area subjects the checksheet lists (for example SOC).'});
   block('new-college','first-year-seminar','First-year seminar: NEW 101 (first-year students) or IAS 300 (transfer students)',3,{category:'general',quotes:['NEW 101 (or other ASU college equivalent) is required for all first-year students. IAS 300 is required for all transfer students in New College.'],
    notes:'Listed as 1–3 credits. Planned at 3 credits because IAS 300, which New College requires of transfer students, is a 3-credit course; first-year students take NEW 101 instead.'});
   FYC({course});}},
 {slug:'bs-information-technology',key:'it',src:S.it,page:S.oit,plan:'TSIFTBS',title:'Bachelor of Science in Information Technology',checksheetTitle:'Information Technology, BS',college:'Ira A. Fulton Schools of Engineering (The Polytechnic School)',field:'information-technology',fields:['information-technology','computer-science'],feeTier:5,feePerCredit:140,
  goldGaps:{HUAD:3,SOBE:3,SCIT:8,AMIT:3,CIVI:3,GCSI:3,SUST:3},
  sections:[['information-technology-core','Information Technology Core (54 credits)'],['major-electives','Major Electives (12 credits)'],['math-science','Math, Science, and Interdisciplinary Studies (12 credits)'],['first-year-composition','First-Year Composition (6 credits) and first-year seminar']],
  build({course,block}){
   const core=[['IFT 101','Information Technology Programming Logic'],['IFT 103','Operating System Architecture'],['IFT 166','Introduction to Internet Networking'],['IFT 200','Information Modeling, Storage and Retrieval'],['IFT 202','Foundations of Information and Computer System Security'],['IFT 210','Introduction to Java Technologies'],['IFT 220','Managing Configurations and Active Directory'],['IFT 250','Introduction to UNIX Utilities'],['IFT 266','Network Information Communication Technology'],['IFT 300','Intermediate Database Management Systems'],['IFT 301','Web Programming for Human-Computer Interaction'],['IFT 310','Information Systems Project Development'],['IFT 320','Managing the Cloud'],['IFT 372','Wireless Fundamentals'],['IFT 381','Information System Security'],['IFT 383','Shell and Script Programming with UNIX'],['IFT 458','Middleware Programming and Database Security'],['IFT 401','Information Technology Capstone']];
   core.forEach(([c,t],i)=>course('information-technology-core',c,t,i===0?{head:'Information Technology Core'}:{}));
   block('major-electives','ift-upper-elective','Upper-division IFT elective',12,{upper:true,quotes:['Major Electives Upper Division IFT Elective 12 credit hours'],notes:'12 upper-division credits of IFT courses.'});
   course('math-science','MAT 210','Brief Calculus',{head:'Math, Science, and Interdisciplinary Studies Requirements',notes:'Required course; carries the Mathematics (MATH) designation.'});
   course('math-science','MAT 243','Discrete Mathematical Structures');
   course('math-science','STP 226','Elements of Statistics',{notes:'Required course; carries the Quantitative Reasoning (QTRS) designation.'});
   course('math-science','HST 318','History of Engineering',{notes:'Required course; carries the Humanities, Arts and Design (HUAD) designation.'});
   course('first-year-composition','ASU 101','The ASU Experience',{id:'asu-101-tps',credits:1,category:'general',head:'ASU 101 or College-Specific First-Year Seminar',skipAuto:true,quotes:['ASU 101-TPS The ASU Experience'],notes:'First-year seminar (1 credit), required of first-year students.'});
   FYC({course});}},
 {slug:'bs-criminology-criminal-justice',key:'ccj',src:S.ccj,page:S.occj,plan:'PPCRIMJBS',title:'Bachelor of Science in Criminology and Criminal Justice',checksheetTitle:'Criminology and Criminal Justice, BS',college:'Watts College of Public Service and Community Solutions',field:'criminal-justice',fields:['criminal-justice','social-sciences'],feeTier:3,feePerCredit:67,
  goldGaps:{HUAD:6,SCIT:8,AMIT:3,GCSI:3,SUST:3},
  sections:[['major-core','Major Core Requirements (27 credits)'],['major-electives','Major Electives (21 credits)'],['college-requirements','Solution-Based Learning, interdisciplinary, math and related area (21 credits)'],['first-year-composition','First-Year Composition (6 credits) and first-year seminar']],
  build({course,block}){
   const core=[['CRJ 100','Introduction to Criminal Justice'],['CRJ 201','Criminal Justice Crime Control Policies and Practices'],['CRJ 203','Courts and Sentencing'],['CRJ 230','Introduction to Policing'],['CRJ 240','Introduction to Corrections'],['CRJ 302','Research Methods'],['CRJ 303','Statistical Analysis'],['CRJ 304','Inequality, Crime and Criminal Justice'],['CRJ 309','Criminology']];
   core.forEach(([c,t],i)=>course('major-core',c,t,i===0?{head:'Major Core Requirements'}:{}));
   block('major-electives','crj-200-elective','200-level CRJ elective',3,{quotes:['Major Electives 200-Level CRJ Elective 3 credit hours']});
   block('major-electives','crj-upper-elective','Upper-division CRJ elective',6,{upper:true,quotes:['Upper Division CRJ Elective 6 credit hours']});
   block('major-electives','crj-400-elective','400-level CRJ elective',12,{upper:true,quotes:['400-Level CRJ Elective 12 credit hours']});
   block('college-requirements','solution-based-learning','Solution-Based Learning (SBL) course',3,{quotes:['Solution-Based Learning (SBL)','Successful completion of three credits of SBL-designated coursework will satisfy this requirement.'],notes:'Three credits of SBL-designated coursework (for example CRD 301 or NLM 160).'});
   block('college-requirements','watts-interdisciplinary','Watts interdisciplinary course (two different areas)',6,{quotes:['Interdisciplinary Requirement','Students can choose courses from any of the four Watts interdisciplinary areas. To meet the requirement, students must take two courses from at least two different groups.'],notes:'Two courses from at least two of the four Watts areas (CRD/NLM/PRM/RTH/TDM, PAF, SWU, CPP).'});
   block('college-requirements','math-proficiency','Math proficiency: a Mathematics (MATH) course (MAT 114 recommended)',3,{quotes:['Math Proficiency Mathematics (MATH) Recommended: MAT 114'],options:[['MAT 114','College Mathematics']],optionSource:S.hcap,sources:[S.hcap],accepts:c=>DESIG[c]==='MATH',notes:'Math proficiency: a Mathematics (MATH) course; the checksheet recommends MAT 114 (its title, College Mathematics, is from the Health Care Administration and Policy checksheet).'});
   block('college-requirements','related-area','Upper-division related area course',9,{upper:true,quotes:['Related Area Upper Division Related Area','ASB 305 Poverty and Global Health'],notes:'Nine upper-division credits from the related-area list.'});
   course('first-year-composition','ASU 101','The ASU Experience',{id:'asu-101-cpp',credits:1,category:'general',head:'ASU 101 or College-Specific First-Year Seminar',skipAuto:true,quotes:['ASU 101-CPP The ASU Experience'],notes:'First-year seminar (1 credit), required of first-year students.'});
   FYC({course});}},
 {slug:'bs-health-care-administration-policy',key:'hcap',src:S.hcap,page:S.ohcap,plan:'NHHCDBS',title:'Bachelor of Science in Health Care Administration and Policy',checksheetTitle:'Health Care Administration and Policy, BS',college:'College of Health Solutions',field:'healthcare',fields:['healthcare','business'],feeTier:4,feePerCredit:132,
  goldGaps:{SCIT:8,AMIT:3,SUST:3},
  sections:[['major-core','Major Core Courses (45 credits)'],['major-electives','Major Electives (6 credits)'],['college-requirements','College of Health Solutions and foundational courses (24 credits)'],['first-year-composition','First-Year Composition (6 credits) and first-year seminar']],
  build({course,block}){
   const core=[['HCD 201','Economics for Health Majors'],['HCD 302','Health Care Management'],['HCD 303','Global Health Care Systems'],['HCD 304','Health Care Finance'],['HCD 330','Health Care Systems in the U.S.'],['HCD 332','Population Health Policy and Legislation'],['HCD 402','Health Economics'],['HCD 403','Process Engineering'],['HCD 404','Advanced Concepts in Health Care Administration and Policy'],['HCD 420','Population Health Management'],['HSC 310','Health Communication'],['HSC 432','Legal Issues in Health Care'],['MED 320','Applied Medical/Health Care Ethics'],['MED 450','Leadership and Professionalism'],['PBH 422','Health Disparities and Access to Health']];
   core.forEach(([c,t],i)=>course('major-core',c,t,i===0?{head:'Major Core Courses'}:{}));
   block('major-electives','hcap-major-elective','Major elective (checksheet list)',6,{quotes:['Major Electives','ASB 462 Medical Anthropology: Culture and Health','PMG 320 Project Approaches'],notes:'Six credits from the Major Electives list (an internship counts for at most three).'});
   course('college-requirements','CHS 100','Optimizing Your Health and Performance',{alts:[['CHS 300','An Exploration of Well-Being']],head:'College of Health Solutions Requirements',quotes:['First-year students should take CHS 100. Students who enter with more than 30 credits should take CHS 300.'],notes:'CHS 100 for first-year students; CHS 300 for students who enter with more than 30 credits.'});
   block('college-requirements','experiential-learning','Experiential learning course',3,{quotes:['Experiential Learning Course','CHS 280 Experiential Community Health and Research'],notes:'One course from the experiential learning list.'});
   course('college-requirements','HCD 300','Biostatistics',{head:'Foundational Courses'});
   course('college-requirements','HSC 210','Cultural Aspects of Health');
   course('college-requirements','MAT 114','College Mathematics',{id:'mat-114-or-117',alts:[['MAT 117','College Algebra']],notes:'MAT 114 or MAT 117 (both carry MATH).'});
   course('college-requirements','PHI 105','Intro to Ethics');
   course('college-requirements','POP 100','Introduction to Population Health');
   course('college-requirements','SOC 101','Introductory Sociology');
   course('first-year-composition','CHS 101','The ASU Experience for Health Solutions Students',{credits:1,category:'general',head:'ASU 101 or College-Specific First-Year Seminar',notes:'First-year seminar (1 credit), required of first-year students.'});
   FYC({course});}}];

// 3. Equivalencies: ASU's own CLEP and DSST credit tables (catalog.asu.edu/credit_exam).
// [provider, code, ASU course (null = elective credit), receiving title or null, table line, minimum score]
const EXAMS=[
 ['CLEP','CLEP-0003',null,'Elective credit','Humanities 3 Elective credit',50],
 ['CLEP','CLEP-0007','POS 110',null,'American Government 3 POS 110',50],
 ['CLEP','CLEP-0008','HST 109',null,'History of the United States I: Early Colonization to 1877 3 HST 109 (Students must score 56 or higher.)',56],
 ['CLEP','CLEP-0009','HST 110',null,'History of the United States II: 1865 to the Present 3 HST 110 (Students must score 56 or higher.)',56],
 ['CLEP','CLEP-0011',null,'ENG DEC (department elective credit)','Analyzing and Interpreting Literature 3 ENG DEC*',50],
 ['CLEP','CLEP-0013','MAT 117','College Algebra','College Algebra 3 MAT 117',50],
 ['CLEP','CLEP-0020','PSY 101','Introduction to Psychology','Introductory Psychology 3 PSY 101',50],
 ['CLEP','CLEP-0021','CDE 232',null,'Human Growth and Development 3 CDE 232',50],
 ['CLEP','CLEP-0025','LES 210',null,'Introductory Business Law 3 LES 210',50],
 ['CLEP','CLEP-0026','SOC 101','Introductory Sociology','Introductory Sociology 3 SOC 101',50],
 ['CLEP','CLEP-0027','ECN 211','Macroeconomic Principles','Principles of Macroeconomics 3 ECN 211',50],
 ['CLEP','CLEP-0030','ECN 212','Microeconomic Principles','Principles of Microeconomics 3 ECN 212',50],
 ['CLEP','CLEP-0039',null,'Elective credit','Financial Accounting 3 Elective credit',50],
 ['DSST','DANT-0037',null,'Elective credit','Personal Finance Elective credit 400 3',400],
 ['DSST','DANT-0066',null,'Elective credit','Organizational Behavior Elective credit 400 3',400],
 ['DSST','DANT-0076','MAT 114','College Mathematics','Math for Liberal Arts MAT 114 400 3',400]];
const eq=readOr('equivalencies.json',{kind:'pathway-kit-equivalencies',version:1,school:ID,equivalencies:[]});
eq.conditionLibrary??={};
Object.assign(eq.conditionLibrary,{
 'asu-credit-exam-table':'ASU’s Academic Catalog credit-by-examination table lists this ASU credit for the exam. ASU awards it from the official score report; credit is not given if it duplicates credit already earned or accepted.',
 'asu-clep-score':'ASU’s catalog lists the minimum CLEP score for this credit (50, or 56 for the U.S. History exams).',
 'asu-dsst-score':'ASU’s DSST table lists a minimum score of 400 for this credit.',
 'asu-exam-limit':'At most 60 credits by examination (CLEP, DSST, AP and others) count toward an ASU bachelor’s degree, and CLEP credit does not count as ASU resident credit.',
 'asu-elective-placement':'ASU lists this exam as elective or department-elective credit; DegreeSteps places it as a university elective. Needs school confirmation.',
 'asu-rule-placement':'Placed here because the ASU course this exam earns appears to meet this requirement’s subject or General Studies rule (designation as printed on an ASU checksheet). Needs school confirmation.'});
eq.placementModes??={};
Object.assign(eq.placementModes,{
 'asu-elective-category':{set:{evidence:'conditional'},appendConditionIds:['asu-elective-placement']},
 'asu-exact-named-course':{placementEvidence:{placementType:'exact-named-requirement',citeInOption:true}},
 'asu-rule-placement':{set:{placementType:'rule-placement',evidence:'conditional'},appendConditionIds:['asu-rule-placement'],placementEvidence:{placementType:'rule-placement',citeInOption:true}},
 'asu-elective-placement':{set:{placementType:'elective',evidence:'conditional'},appendConditionIds:['asu-elective-placement'],placementEvidence:{placementType:'free-elective',citeInOption:true}}});
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW&&r.mappingReviewId!==ULC_REVIEW);
const providers={CLEP:JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/clep.json'),'utf8')),DSST:JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/dsst.json'),'utf8'))};
const built=PROGRAMS.map(p=>({p,req:programBuilder(p)}));
const rows=[],stats={published:0,conditional:0,byProgram:{}},turn={},needSources=new Set(),copied=new Set(school.sources.map(s=>s.id));
for(const [provider,code,award,awardTitle,line,minScore] of EXAMS){
 const course=providers[provider].courses.find(c=>c.code===code);if(!course||course.sourceCredits!==3)throw Error('Provider identity '+provider+' '+code);
 const quotes=[must(S.exam,line),provider==='CLEP'?q.clepTable:q.dsst,...(provider==='CLEP'?[q.clepScore,q.clepDup]:[])];
 if(award&&awardTitle&&!['MAT 114'].includes(award)){/* receiving title quoted from a checksheet */}
 const placements={},programs=[];
 for(const {p,req} of built){
  let target=null,mode=null;
  if(award)target=req.find(r=>r.code===award||(r.institutionOptions||[]).some(c=>c.code===award));
  if(target)mode='asu-exact-named-course';
  if(!target&&award){const cands=req.filter(r=>r.accepts?.(award));if(cands.length){const used=cands.find(r=>!(r.optionRows||[]).length)||cands[0];target=used;mode='asu-rule-placement';}}
  if(!target){const free=req.filter(r=>r.allocationOf==='university-electives'&&r.credits>=3&&!r.upper),k=p.slug;turn[k]=(turn[k]||0)+1;target=free[(turn[k]-1)%free.length];mode='asu-elective-placement';}
  const rowId='asu-'+provider.toLowerCase()+'-'+code.toLowerCase()+(award?'':'-'+p.slug);if(!award)mode='asu-elective-category';
  placements[p.slug]={requirementId:target.id};programs.push(p.slug);(target.optionRows??=[]).push(`${rowId}@${mode}`);
  const pub=mode==='asu-exact-named-course';stats[pub?'published':'conditional']++;const b=stats.byProgram[p.slug]??={published:0,conditional:0};b[pub?'published':'conditional']++;
 }
 const base={status:'published',provider,code,credits:3,creditSystem:'semester',sourceIds:[S.exam,S.ugreq],evidence:award?'published':'conditional',evidenceType:'official-receiving-school-equivalency',
  creditOrigin:'alternative',sourceType:'alternative',conditionIds:['asu-credit-exam-table',provider==='CLEP'?'asu-clep-score':'asu-dsst-score','asu-exam-limit'],mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[...quotes,q.examMax],scope:{programs},placements,
  ...(award?{receivingCode:award}:{}),...(awardTitle?{receivingTitle:awardTitle}:{}),
  extra:{upper:false,receivingClassification:award?'Lower division (ASU course number below 300)':'Elective credit (as ASU’s table lists it)',minScore,placementBasis:`ASU’s credit-by-examination table lists “${line}”.`}};
 if(award)rows.push({id:'asu-'+provider.toLowerCase()+'-'+code.toLowerCase(),...base});
 // Elective and department-elective awards have no ASU course number: one row per program carries the published category and its placement.
 else for(const {p} of built){const requirementId=placements[p.slug].requirementId,category=awardTitle;
  rows.push({id:'asu-'+provider.toLowerCase()+'-'+code.toLowerCase()+'-'+p.slug,...base,scope:{programs:[p.slug]},placements:{[p.slug]:{requirementId}},
   mappingEvidence:{schoolName:school.name,publisher:school.name,provider,providerCourseCode:code,receivingCategory:category,credits:3,creditSystem:'semester',sourceIds:[S.exam],claimOrigin:'receiving-school-published',scope:`ASU’s Academic Catalog credit-by-examination table lists “${line}”.`},
   extra:{...base.extra,allocationType:'free-elective-category',receivingCategory:category,categoryPlacementReviewed:true,categoryPlacementReviewId:REVIEW,receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
    degreePlacementEvidence:{modelId:`curriculum-${ID}-${p.slug}`,schoolName:school.name,programName:p.title,catalogYear:'2026-2027',modality:'online',requirementId,receivingCategory:category,credits:3,actualAllocatedCredits:3,creditSystem:'semester',placementType:'free-elective-category',sourceIds:[S.exam,p.src],scope:'ASU lists this exam as elective credit; the checksheet’s 120 credits include university electives. Placed as one university elective; ASU’s degree audit decides how it applies.'}}});}
 for(const id of course.identitySourceIds||[])if(!copied.has(id))needSources.add(id);
}
// 3b. ASU Universal Learner Courses (ULC): ASU's own courses, open to learners not yet admitted to an ASU degree.
// Evidence: each course page on courses.ulc.asu.edu (code, title, credits, $25 + $400, the General Studies designation
// ASU prints) and the ULC FAQ (fees, transcript, eligibility). A ULC whose code is a course this program names is the same
// ASU course (school-published); a placement by General Studies designation or as a university elective needs ASU's
// confirmation. ULC credit is counted as outside credit (not resident credit) until ASU confirms how it counts.
const list0=v=>Array.isArray(v)?v:[];const ULC_PROVIDER='ASU Universal Learner',ULC_COST={enroll:25,convert:400,total:425};
const ulcCaps=JSON.parse(fs.readFileSync(path.join(root,'content/research/asu-ulc-courses-2026-12-03.json'),'utf8'));
const ULC_SRC={faq:'asu-ulc-faq',transfer:'asu-ulc-transfer-credits',pathway:'asu-ulc-degree-pathway-business-administration',catalog:'asu-ulc-course-catalog'};
const ULC_PAGE='ASU Universal Learner Courses page (web), accessed 2026-12-03';
for(const [key,id,title,roles] of [['faq',ULC_SRC.faq,'ASU Universal Learner Courses: FAQs (fees, transcript, eligibility)',['policy','pricing']],['transfer',ULC_SRC.transfer,'ASU Universal Learner Courses: Transfer credits',['policy']],
 ['pathway',ULC_SRC.pathway,'ASU Universal Learner Courses: Business (Business Administration), BA degree pathway',['policy']],['catalog',ULC_SRC.catalog,'ASU Universal Learner Courses: Full course catalog',['catalog']]]){
 const c=ulcCaps.pages[key],s={...src(id,title,c.capture,roles,ULC_PAGE),url:c.url,documentSha256:c.sha256,captureSha256:c.sha256,documentHashBasis:'sha256 of the captured page text'};
 const i=school.sources.findIndex(x=>x.id===id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const uq={
 enroll:must(ULC_SRC.faq,'You’ll pay a $25 course enrollment fee to reserve your place in the course.'),
 convert:must(ULC_SRC.faq,'If you’d like to add the course to your ASU transcript for college credit, you’ll need to pay a fee of $400 following the completion of your course if you are satisfied with your grade.'),
 admitted:must(ULC_SRC.faq,'Admitted, degree-seeking ASU students cannot take ULCs as they are designed for learners who are not yet enrolled at ASU.'),
 identical:must(ULC_SRC.faq,'These courses appear identically to a course you would take online or on campus as an enrolled ASU student.'),
 year:must(ULC_SRC.faq,'You have one year from the date you complete your course to purchase credit.'),
 majorMaps:must(ULC_SRC.faq,'That means courses you have taken previously with ULC will still apply to ASU major maps.'),
 aid:must(ULC_SRC.faq,'Although Universal Learner Courses aren’t eligible for federal financial aid, you can register for just $25 per course.'),
 pathway:must(ULC_SRC.pathway,'Universal Learner Courses recommended through Degree Pathways can fulfill both specific degree requirements as well as general education requirements to help you make progress toward your degree.')};
Object.assign(eq.conditionLibrary,{
 'asu-ulc-before-admission':'Take before you are admitted to ASU: admitted, degree-seeking students cannot take ULCs. $425 per course ($25 to enroll plus $400 to convert), paid for converted courses only. Resident-credit status is unconfirmed.',
 'asu-ulc-fees':'Details: $25 enrollment per course; $400 credit conversion only if you are satisfied with your grade and add it to your ASU transcript, within one year of finishing. Not eligible for federal financial aid.',
 'asu-ulc-residency':'Posted on an ASU transcript as the same ASU course, but ASU does not say whether it counts as resident credit. DegreeSteps holds it outside the 30 resident credits and counts it with CLEP and DSST toward the 60-credit independent-learning and exam cap until ASU confirms. Needs school confirmation.'});
Object.assign(eq.placementModes,{
 'asu-ulc-exact-course':{placementEvidence:{placementType:'exact-named-requirement',citeInOption:true}}});
const ULC_AREA_TEXT={HUAD:'HUAD: Humanities, Arts and Design',SOBE:'SOBE: Social and Behavioral Sciences',SCIT:'SCIT: Scientific Thinking in Natural Sciences',QTRS:'QTRS: Quantitative Reasoning',MATH:'MATH: Mathematics',AMIT:'AMIT: American Institutions',CIVI:'CIVI: Governance and Civic Engagement',GCSI:'GCSI: Global Communities, Societies and Individuals',SUST:'SUST: Sustainability'};
const ulcCourses=[];
for(const c of ulcCaps.courses){
 const id='asu-ulc-'+idOf(c.code),s={...src(id,`ASU Universal Learner Courses: ${c.code} - ${c.title}`,c.capture,['catalog','pricing'],ULC_PAGE),url:c.url,documentSha256:c.sha256,captureSha256:c.sha256,documentHashBasis:'sha256 of the captured page text'};
 {const i=school.sources.findIndex(x=>x.id===id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
 const area=(c.designation.match(/^([A-Z]{4}):/)||[])[1],gold=ULC_AREA_TEXT[area]?area:null;
 const designationQuote=`${c.credits} credits $25 + $400 ${c.designation}`;
 const quotes=[must(id,`${c.code} - ${c.title}`),must(id,designationQuote),must(id,'This course appears on your transcript identically to how it appears on the transcript of an enrolled ASU student who has taken the course on one of ASU’s campuses.')];
 ulcCourses.push({...c,sourceId:id,gold,upper:upperOf(c.code),quotes,designationQuote});}
// A ULC course joins a program two ways: as the exact ASU course a requirement names (school-published), or as a course that
// fills an open General Studies or free-elective choice through an explicit slot rule (needs ASU's confirmation).
const ulcRows=[],ulcRules=new Map();
const ulcRowCommon=c=>({status:'published',provider:ULC_PROVIDER,code:c.code.replace(/\s+/g,''),credits:c.credits,creditSystem:'semester',sourceIds:[c.sourceId,ULC_SRC.faq,ULC_SRC.pathway],evidenceType:'official-receiving-school-equivalency',
  creditOrigin:'institutional',sourceType:'institutional',conditionIds:['asu-ulc-before-admission','asu-ulc-fees','asu-ulc-residency'],mappingChecked:CHECKED,mappingReviewId:ULC_REVIEW,
  quotes:[...c.quotes,uq.enroll,uq.convert,uq.admitted,uq.identical,uq.year,uq.majorMaps,uq.pathway]});
const ulcExtra=(c,basis)=>({upper:c.upper,url:c.url,receivingClassification:c.upper?'Upper division (ASU course number 300 or above)':'Lower division (ASU course number below 300)',placementBasis:basis+(c.prerequisite?` Recommended preparation: ${c.prerequisite}.`:''),
 // Conservative case: ASU’s ULC pages do not say whether ULC counts as resident credit, so it is held outside the 30 resident credits and counted against the 60-credit independent-learning and examination cap.
 countsTowardAlternativeCap:true,
 planNotice:'ASU Universal Learner Courses: take before you are admitted to ASU. $425 per course, converted courses only. Resident-credit status unconfirmed.',
 cost:ULC_COST.total,costVerified:true,costStatus:'reviewed-provider-course-fees',costEvidence:{currency:'USD',enrollmentFee:ULC_COST.enroll,creditConversionFee:ULC_COST.convert,totalCourseCost:ULC_COST.total,basis:'per-course',sourceIds:[ULC_SRC.faq,c.sourceId]}});
const ulcProvider={kind:'pathway-kit-provider',version:1,provider:ULC_PROVIDER,sources:[],courses:[]},ulcStats={exact:0,byProgram:{}};
for(const c of ulcCourses){
 const exactPrograms=[];
 for(const {p,req} of built){
  const target=req.find(r=>r.credits===c.credits&&(r.code===c.code||(r.institutionOptions||[]).some(o=>o.code===c.code)));
  if(!target)continue;
  (target.optionRows??=[]).push(`asu-ulc-${idOf(c.code)}@asu-ulc-exact-course`);exactPrograms.push(p.slug);
  c.placements??={};c.placements[p.slug]={requirementId:target.id};ulcStats.exact++;ulcStats.byProgram[p.slug]=(ulcStats.byProgram[p.slug]||0)+1;}
 const code=c.code.replace(/\s+/g,'');
 // The content-overlap check compares titles; ENG 101 and ENG 102 share one, so a shared title keeps its code.
 ulcProvider.courses.push({code,title:ulcCourses.filter(x=>x.title===c.title).length>1?`${c.code} ${c.title}`:c.title,codeType:'university-course-code',providerCourseCode:code,codeAliases:[c.code,c.code.replace(/\s+/,'-')],sourceCredits:c.credits,sourceCreditStatus:'verified',sourceCreditSystem:'semester',sourceUpper:c.upper,
  identityCheckedOn:CHECKED,identityReviewId:ULC_REVIEW,identitySourceIds:[c.sourceId],sourceCreditVerification:{credits:c.credits,creditSystem:'semester',sourceIds:[c.sourceId]},
  sourceCreditBasis:'ASU’s Universal Learner course page lists the ASU course code, title and semester credits. The credit is ASU’s own course credit, posted on an ASU transcript.'});
 if(exactPrograms.length)ulcRows.push({id:'asu-ulc-'+idOf(c.code),...ulcRowCommon(c),evidence:'published',scope:{programs:exactPrograms},placements:c.placements,receivingCode:c.code,receivingTitle:c.title,
  extra:ulcExtra(c,`ASU Universal Learner course ${c.code} is the ASU course itself; ASU lists ${c.credits} credits${c.gold?' and the '+c.gold+' General Studies designation':''}.`)});
 // Open-choice row: only in programs where the course is not already the named requirement.
 const rest=built.map(b=>b.p.slug).filter(slug=>!exactPrograms.includes(slug));
 if(rest.length){
  const text=c.gold?ULC_AREA_TEXT[c.gold]:(c.upper?'Elective (300-level)':'Elective');
  if(!ulcRules.has(text)){
   const quote={sourceId:c.sourceId,text:c.designationQuote};
   ulcRules.set(text,c.gold
    ?{id:'asu-ulc-gs-'+c.gold.toLowerCase(),receivingText:text,slotKinds:['gen-ed','major-elective'],labelPattern:c.gold==='SCIT'?'Scientific Thinking in Natural Sciences \\(SCIT\\)':`^General Studies Gold: .*\\(${c.gold}\\)`,lowerDivision:true,sourceIds:[c.sourceId],quotes:[quote],
      condition:`ASU’s course page lists the ${text} General Studies designation. ASU’s degree audit decides whether this ULC fills the requirement; needs school confirmation.`,basis:'ASU prints the General Studies designation on each Universal Learner course page; the checksheet’s General Studies Gold area is an open choice.'}
    :{id:c.upper?'asu-ulc-elective-upper':'asu-ulc-elective',receivingText:text,slotKinds:['free-elective'],lowerDivision:!c.upper,sourceIds:[c.sourceId],quotes:[quote],
      condition:`ASU lists this ULC as elective credit with no General Studies designation. It fills an open university elective; ASU’s degree audit decides how it applies, so it needs school confirmation.`,basis:'ASU prints no General Studies designation for this course; the checksheet’s 120 credits include open university electives.'});}
  ulcRows.push({id:'asu-ulc-'+idOf(c.code)+'-open',...ulcRowCommon(c),evidence:'conditional',scope:{programs:rest},receivingTitle:text,
   extra:ulcExtra(c,`ASU lists ${c.credits} credits${c.gold?' and the '+c.gold+' General Studies designation':' and elective credit'} for ASU Universal Learner course ${c.code}.`)});}}
eq.slotPlacements=[...list0(eq.slotPlacements).filter(r=>!/^asu-ulc-/.test(r.id)),...ulcRules.values()];
eq.equivalencies.push(...ulcRows);
fs.writeFileSync(path.join(root,'content/pathway-kits/providers/asu-universal-learner.json'),JSON.stringify(ulcProvider,null,2)+'\n');
for(const {req} of built)for(const r of req){
 const inl=(r.institutionOptions||[]).map(c=>({inline:{id:'university-'+idOf(c.code),provider:'University',code:c.code,title:c.title,credits:c.credits,upper:Boolean(c.upper),creditSystem:'semester',creditOrigin:'institutional',sourceIds:[...c.sourceIds],evidence:'published'}}));
 r.optionRows=[...(r.optionRows||[]),...inl];delete r.accepts;
 // A choice no outside course or named ASU course fills is an open slot: the student picks an approved course (docs/pathway-factory.md, Open slots).
 if(r.selectionRequired&&!r.optionRows.length){for(const k of ['selectionRequired','allocationOf','areaRequirement','optionRows','institutionOptions','code'])delete r[k];r.slot={kind:['general-studies','first-year-composition'].includes(r.group)||r.category==='general'?'gen-ed':r.group==='university-electives'?'free-elective':'major-elective',label:r._label};}
 delete r._label;}
eq.equivalencies.push(...rows);

// 4. Programs, school routes, estimate rates.
school.checkedOn=CHECKED;school.publish??={path:'content/curricula/asu-pathway-kit.json'};school.programOrder??=[];
school.programDefaults??={format:'Online',modalities:['online'],paceModel:'course-term'};school.routes??=[];
const rates=JSON.parse(fs.readFileSync(path.join(root,'content/estimates/plan-estimate-rates.json'),'utf8'));
const fm=JSON.parse(fs.readFileSync(path.join(root,'content/source-captures/e88d866f936d5fe3.json'),'utf8'));
const rateSource={id:'asu-fall-2026-online-nonresident-tuition',title:'ASU Academic Catalog: Fall 2026 non-resident undergraduate online degree program tuition and fees',url:fm.url,checkedOn:CHECKED,capture:'content/source-captures/e88d866f936d5fe3.txt',sha256:fm.sha256,edition:CAT,recheckBy:RECHECK,
 quotes:[q.tuition.text,q.noCap.text,q.sif.text,q.atf.text,q.feeYear.text]};
{const si=rates.sources.findIndex(s=>s.id===rateSource.id);if(si>=0)rates.sources[si]=rateSource;else rates.sources.push(rateSource);}
{const f=school.sources.find(x=>x.id===ULC_SRC.faq),ulcRate={id:ULC_SRC.faq,title:f.title,url:f.url,checkedOn:CHECKED,capture:f.capture,sha256:f.captureSha256,edition:ULC_PAGE,recheckBy:RECHECK,quotes:[uq.enroll.text,uq.convert.text,uq.aid.text,uq.year.text]};
 const si=rates.sources.findIndex(s=>s.id===ulcRate.id);if(si>=0)rates.sources[si]=ulcRate;else rates.sources.push(ulcRate);
 const ulcPrice={provider:ULC_PROVIDER,type:'exam',amount:ULC_COST.total,currency:'USD',label:'$425 per course: $25 to enroll plus $400 to add the credit to an ASU transcript',sourceIds:[ULC_SRC.faq],
  missing:['ASU Universal Learner Courses are not eligible for federal financial aid.','Each course runs 8 weeks in a session, or at least 6 weeks on demand; several can be taken at once.']};
 const pi=rates.providers.findIndex(x=>x.provider===ULC_PROVIDER);if(pi>=0)rates.providers[pi]=ulcPrice;else rates.providers.push(ulcPrice);}
for(const {p,req} of built){
 const SRC=p.src,PG=p.page;
 const head=must(SRC,p.checksheetTitle),plan=must(SRC,`Plan Code: ${p.plan}`),hlc=must(SRC,'All ASU graduate and undergraduate academic programs are fully accredited by the Higher Learning Commission'),catYear=must(SRC,'Catalog Year: 2026 - 2027'),
  min120=must(SRC,'120 minimum credit hours'),pace=must(PG,'Weeks per class: 7.5'),total=must(PG,'Total credit hours: 120'),
  feeQ=must(S.fees,`Undergraduate College Fee ${p.feeTier} ${p.feePerCredit} `);
 const ids=g=>req.filter(r=>r.group===g).map(r=>r.id);
 const sections=[{id:'general-studies',title:'General Studies Gold areas not carried by required courses',parentId:'general',requirementIds:ids('general-studies'),sourceId:S.gold},
  ...p.sections.map(([id,title])=>({id,title,parentId:id==='first-year-composition'?'general':'major',requirementIds:ids(id),sourceId:SRC})),
  {id:'university-electives',title:'University electives',parentId:'elective',requirementIds:ids('university-electives'),sourceId:SRC}].filter(s=>s.requirementIds.length);
 const covered=new Set(sections.flatMap(s=>s.requirementIds));for(const r of req)if(!covered.has(r.id))throw Error('Unsectioned '+r.id);
 const mf={
  catalogYear:'2026-2027',
  catalogIdentity:{kind:'reviewed-current-catalog',label:`ASU 2026-2027 curriculum checksheet: ${p.checksheetTitle} (${p.plan})`,sourceUrl:school.sources.find(s=>s.id===SRC).url,checkedOn:CHECKED},
  defaultProviders:['CLEP','DSST','ASU Universal Learner'],
  institutionMinCredits:30,upperMinCredits:45,majorMinInstitutionCredits:0,
  externalMaxCredits:90,// derived: 120 total minus the 30 resident credits (policyEvidence.externalMaxCredits)
  policyEvidence:{
   externalMaxCredits:{value:90,creditSystem:'semester',derived:true,sourceIds:[S.ugreq],quotes:[q.resident,q.grad],scope:'ASU requires at least 30 resident credits for a bachelor’s degree, so at most 90 of 120 credits can come from outside ASU.'},
   institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[S.ugreq],quotes:[q.resident,q.residentClep],scope:'At least 30 resident credits at ASU; CLEP credit does not count as resident credit.'},
   upperMinCredits:{value:45,creditSystem:'semester',sourceIds:[S.ugreq,SRC],quotes:[q.grad],scope:'At least 45 upper-division credits.'},
   alternativeMaxCredits:{value:60,creditSystem:'semester',sourceIds:[S.ugreq],quotes:[q.examMax],checkedOn:CHECKED,scope:'At most 60 credits by comprehensive examination (CLEP, DSST, AP, IB and others) or independent learning count toward a bachelor’s degree.'}},
  alternativeMaxCredits:60,alternativeCapSourceIds:[S.ugreq],
  pricing:{model:'per-credit',amount:580,period:'credit',currency:'USD',
   fees:[{id:'college-fee',label:`Undergraduate college fee (category ${p.feeTier})`,amount:p.feePerCredit,per:'credit',currency:'USD'},{id:'student-initiated-fee',label:'Student-initiated fee (7 or more credits)',amount:78,per:'semester',currency:'USD'},{id:'advanced-technology-fee',label:'Advanced Technology Fee (7 or more credits)',amount:100,per:'semester',currency:'USD'}],
   sourceIds:[S.fees],sourceUrl:fm.url,checkedOn:CHECKED,quotes:[q.tuition,q.noCap,feeQ,q.sif,q.atf,q.feeYear],
   notes:[`Estimate: $580 per credit non-resident ASU Online tuition plus the $${p.feePerCredit} per-credit college fee for ${p.college}, and $178 per semester in student-initiated and Advanced Technology fees at 7 or more credits ($98 at 6 or fewer).`,'Arizona-resident online tuition is capped per semester at 11 or more credits and can be lower; grants and scholarships are not applied.'],
   exclusions:['Textbooks and course materials are not included.','Exam fees for CLEP and DSST, and ASU Universal Learner course fees, are estimated separately.']},
  policySourceIds:[S.ugreq,S.transfer,S.exam,S.gold],
  coverage:'complete',completeExecutablePathway:false,
  coverageLabel:`Complete 120-credit ${p.title} ledger from ASU’s 2026-2027 curriculum checksheet and General Studies Gold, with outside options only from ASU’s CLEP and DSST credit tables, plus ASU Universal Learner Courses taken before admission.`,
  curriculumSections:sections,
  rulesNotes:['Credits are semester credits.',
   'Outside options come only from ASU’s CLEP and DSST credit tables. When the ASU course an exam earns is one this program names, the option is a school-published match; elective and rule-based placements need ASU’s confirmation.',
   'ASU Universal Learner Courses are ASU’s own courses ($25 to enroll plus $400 to add the credit to an ASU transcript). They are only for learners not yet admitted to an ASU degree, so take them first. DegreeSteps counts them as outside credit, together with CLEP and DSST toward the 60-credit independent-learning and exam cap, until ASU confirms whether they count as resident credit.',
   'ASU publishes no course equivalencies for Sophia, Study.com, StraighterLine or similar providers, so this plan does not use them. Ask ASU before counting on that credit.',
   'At least 30 credits must be ASU resident credit (CLEP credit does not count as resident credit); at most 60 credits by examination; at least 45 upper-division credits.',
   'General Studies Gold (35 credits) is planned as the checksheet’s designated courses plus separate requirements for the Gold areas the named required courses do not carry. One course can count toward a Gold area and another requirement at the same time; ASU’s degree audit decides.',
   'CLEP credit cannot meet the Scientific Thinking in Natural Sciences (SCIT) area.',
   'Cost and pace are estimates: non-resident ASU Online tuition and fees for fall 2026, and 7.5-week classes.'],
  unresolved:[],
  policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'published-limit',sourceIds:[S.ugreq],quotes:[q.examMax],checkedOn:CHECKED,message:'ASU accepts at most 60 credits by examination toward a bachelor’s degree.'}]};
 const program={kind:'pathway-kit-program',version:1,slug:p.slug,modelId:`curriculum-${ID}-${p.slug}`,routeIds:[`${ID}-${p.slug}`],title:p.title,level:'bachelor',catalog:`ASU 2026-2027 curriculum checksheet (${p.plan})`,totalCredits:120,
  review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
  // ASU publishes no overall transfer cap; the 90-credit ceiling is derived from residency in modelFields only, so it never reads as a published limit.
  policies:{
   oneAwardPerSourceCourse:{value:true,basis:'ASU does not give exam credit that duplicates credit already earned or accepted, so each exam in this plan counts for one requirement.',sourceIds:[S.exam],quotes:[q.clepDup]}},
  quotes:[head,plan,catYear,min120,hlc,q.grad,q.goldTotal,q.concurrent,q.applic,q.college,q.fyc,pace,total],
  modelFields:mf,requirements:req};
 write(`programs/${p.slug}.json`,program);
 if(!school.programOrder.includes(p.slug))school.programOrder.push(p.slug);
 const route={id:`${ID}-${p.slug}`,title:p.title,school:school.name,schoolId:ID,level:'bachelor',modalities:['online'],field:p.field,fields:p.fields,goals:['any-degree','career-growth','change-career'],paceModel:'course-term',
  url:school.sources.find(s=>s.id===PG).url,sourceId:SRC,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
 {const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
 const entry={id:`asu-online-2026-27-${p.slug}`,modelIds:[program.modelId],school:school.name,modality:'online',creditSystem:'semester',degreeUnits:120,catalogs:['2026-2027'],
  tuition:{type:'per-credit',rate:580},feesPerUnit:p.feePerCredit,feesPerTerm:178,oneTimeFees:0,
  feeBreakdown:[{label:`Undergraduate college fee (category ${p.feeTier})`,amount:p.feePerCredit,frequency:'per-unit'},{label:'Student-initiated fee (7+ credits)',amount:78,frequency:'per-term'},{label:'Advanced Technology Fee (7+ credits)',amount:100,frequency:'per-term'}],
  pace:{min:3,max:15,defaultMin:6,defaultMax:12},termLabel:'semester (two 7.5-week sessions)',termMonths:4,sourceIds:[rateSource.id],
  missing:['Uses fall 2026 non-resident ASU Online tuition ($580 per credit, no cap). Arizona residents can pay less at 11 or more credits; grants and scholarships are not applied.',
   'Per-semester fees assume 7 or more credits ($78 student-initiated fee and $100 Advanced Technology Fee); at 6 or fewer credits they are $48 and $50.',
   'ASU Online classes run 7.5 weeks; a semester has two sessions. Textbooks are not included.']};
 const ei=rates.entries.findIndex(r=>r.id===entry.id);if(ei>=0)rates.entries[ei]=entry;else{const gi=rates.entries.findIndex(r=>/^phoenix-.*-graduate-/.test(r.id));if(gi>=0)rates.entries.splice(gi,0,entry);else rates.entries.push(entry);}
}
fs.writeFileSync(path.join(root,'content/estimates/plan-estimate-rates.json'),JSON.stringify(rates,null,2)+'\n');
if(needSources.size){const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
 for(const id of needSources){let found=null;for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(k===ID||!fs.existsSync(f))continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id);if(s){found={...s,copiedFor:REVIEW+':provider-identity'};break;}}
  const inProvider=Object.values(providers).some(pr=>pr.sources?.some(s=>s.id===id));if(found&&!inProvider){school.sources.push(found);copied.add(id);}}}
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({programs:built.map(b=>b.p.slug),requirements:built.map(b=>b.req.length),rows:rows.length,placements:stats,ulcRows:ulcRows.length,ulcExact:ulcStats,ulcRules:ulcRules.size}));
