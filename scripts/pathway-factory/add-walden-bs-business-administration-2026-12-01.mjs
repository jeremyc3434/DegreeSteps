/**
 * Adds Walden University's BS in Business Administration, course-based (research round 2, 2026-12-01).
 * Ledger: Walden University Catalog 2025-2026 (February 2026) PDF, General Education pp. 1221-1224 and the
 * program pp. 1225-1227, corroborated by the current online catalog program page. Transfer policy: Student
 * Handbook (135 quarter-credit maximum, 45 credits at Walden, no transfer for HMNT 1001/1002 and BUSI 4925).
 * Outside options: ONLY rows of Walden's own Office of Degree Acceleration Sophia Learning list, which Walden
 * calls "the official list of courses that will transfer", and only where the row names a Walden course or
 * general-education area used in this ledger, or "Lower Level Elective Only". Rows marked TEMPO-only are not used.
 * Conservative choices: rows Walden's list places on a 3000-level course stay conditional (Walden has not published whether
 * that credit counts toward the 60 upper-level credits), so the plan is at the confirmation tier. Sophia credit is never counted toward the 60 upper-level (3000/4000) credits, and general-
 * education category credit is not reused as elective credit. Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='walden-university',kitDir=path.join(root,'content/pathway-kits',ID);
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const SLUG='bs-business-administration',CHECKED='2026-12-01';
const CAT='walden-catalog-2025-26-feb-2026',WEB='walden-catalog-web-bsba',GENWEB='walden-catalog-web-general-education',HB='walden-handbook-bsba-transfer',HBALL='walden-handbook-transfer-maximum',ODA='walden-oda-sophia-list',SIGNUP='walden-oda-alternative-credit-sign-up',PRICE='walden-bsba-program-page-tuition',CAP='walden-course-busi-4925';
const CAT_URL='https://academics.waldenu.edu/ld.php?content_id=84025776';
const CAT_EDITION='Walden University Catalog 2025-2026 (February 2026): “This document reflects the student catalog as of February 24, 2026.”';
const WEB_EDITION='Walden University online Student Catalog (current version), accessed 2026-12-01';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources. Every source stores URL, capture, edition, accessed date, a document/page hash and a recheck date.
const school=readOr('school.json',{kind:'pathway-kit-school',version:1,id:ID,name:'Walden University',creditSystem:'quarter',checkedOn:CHECKED,sources:[]});
const src=(id,title,capture,roles,edition,recheckBy,extra={})=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy,...extra});
const newSources=[
 src(CAT,'Walden University Catalog 2025-2026 (February 2026): General Education areas and the BS in Business Administration (course-based)','5d1fbf37e4f6301f',['curriculum','policy'],CAT_EDITION,'2027-03-01'),
 src(WEB,'Walden University online catalog: BS in Business Administration (College of Interdisciplinary Undergraduate Studies)','99eea3c857783ca0',['curriculum'],WEB_EDITION,'2027-03-01'),
 src(GENWEB,'Walden University online catalog: General Education Curriculum','19eb99c49592a0f5',['curriculum'],WEB_EDITION,'2027-03-01'),
 src(HB,'Walden University Student Handbook: Transfer of Credit by Program, BS in Business Administration','189cb41a82c7831d',['policy'],'Walden Student Handbook (web), accessed 2026-12-01','2027-03-01'),
 src(HBALL,'Walden University Student Handbook: Transfer of Credits by Program (undergraduate maximum)','43b1ecb880a1cbe2',['policy'],'Walden Student Handbook (web), accessed 2026-12-01','2027-03-01'),
 src(ODA,'Walden Office of Degree Acceleration: Alternative Credit Options, Sophia Learning (official list of Sophia courses that transfer)','f5c9a53145eb1a6f',['transfer-equivalency'],'Office of Degree Acceleration guide page (web, undated), accessed 2026-12-01','2027-03-01'),
 src(SIGNUP,'Walden Office of Degree Acceleration: Alternative Credit Options, How to Sign Up','1797f49bf234c304',['policy'],'Office of Degree Acceleration guide page (web, undated), accessed 2026-12-01','2027-03-01'),
 src(PRICE,'Walden University BS in Business Administration program page: course-based tuition and program fee','766ecc4e6a65790a',['pricing','policy'],'waldenu.edu program page, accessed 2026-12-01 (lists current rates and rates effective 3/1/2027)','2027-03-01'),
 src(CAP,'Walden University catalog course page: BUSI 4925 Seminar in Reflective and Applied Learning','3475a6622d790515',['course'],WEB_EDITION,'2027-03-01')];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;
 if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const has=(id,text)=>capText(id).includes(norm(text));
const must=(id,text)=>{if(!has(id,text))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

// 2. Walden courses named in the catalog (5 quarter credits unless stated).
const wopt=(code,title,{credits=5,star=true}={})=>({code,title,credits,upper:Number(code.match(/\d+/)[0])>=3000,sourceIds:[CAT],quote:must(CAT,`${code} - ${title}${star?'*':''} (${credits} credits)`)});
const strip=o=>o.map(({quote,...x})=>x),oq=o=>o.map(x=>x.quote);
const req=[];
const gen=r=>req.push({category:'general',group:'general-education',upper:false,institutionalOnly:false,...r});
const q={
 total:must(CAT,'181 total quarter credit hours'),genTotal:must(CAT,'General Education courses (46 credits)'),core:must(CAT,'Core Courses (40 credits)'),
 electives:must(CAT,'Electives (90 credits)'),elective35:must(CAT,'At least 35 credits must be at the 3000 level or higher.'),
 electiveChoose:must(CAT,'Choose 18 courses from General Education, Walden bachelor’s degree programs, Micro Credentials, or Accelerate Into Master’s (AIM) courses.'),
 electiveTransfer:must(CAT,'Students may also be eligible to transfer previous credit to meet their elective requirements.'),
 upper60:must(CAT,'A minimum of 60 quarter credits must be completed at the 3000 or 4000 level in order to meet program requirements.'),
 humanities:must(CAT,'(Minimum of one course; HMNT 1001 or HMNT 1002 is required)'),
 maxHB:must(HB,'A maximum of 135 quarter credits may be transferred.'),resHB:must(HB,'Students must earn at least 45 credits at Walden.'),
 noTransfer:must(HB,'No transfer credit is accepted for : HMNT 1001, HMNT 1002, BUSI 4900, and BUSI 4925.'),
 maxAll:must(HBALL,'Undergraduate Students : A maximum of 135 quarter credits may be transferred into a Walden program.'),
 virginia:must(HBALL,'Students that reside in Virginia must fulfill a minimum requirement of 55 credits through Walden University to receive a Walden BS degree.'),
 signupMax:must(SIGNUP,'Please note: the maximum allowable transfer of credit into an undergraduate program is 135 quarter credits.'),
 official:must(ODA,'Please use the course list here on this Office of Degree Acceleration webpage for the official list of courses that will transfer.'),
 onlyList:must(SIGNUP,'Only the equivalent courses listed on the Office of Degree Acceleration website should be used when determining which alternative credit courses to take.'),
 advisor:must(SIGNUP,'Your advisor or coach will confirm the exact course name at Straighterline or Sophia and the Equivalent Walden Course Name.'),
 transcript:must(SIGNUP,'Submit a request with the alternative credit course provider for an official transcript to be sent to electronictranscripts@mail.waldenu.edu.'),
 webTotal:must(WEB,'Business courses (40 credits)'),
 capstoneLast:must(CAP,'Note: Students complete this course after they meet all other requirements in the program.'),
 capstonePre:must(CAP,'All required core and concentration courses'),
 tuition:must(PRICE,'Tuition 181 quarter credit hours $360 per quarter hour $65,160'),
 fee:must(PRICE,'Program Fee Per quarter $185 $2,960'),
 books:must(PRICE,'Books and materials are not included and may cost up to an additional $5,500.')};
const levelNote='Sophia credit is not counted toward Walden’s 60 upper-level (3000/4000) credits in this plan, even where Walden’s list names a 3000-level course; ask Walden’s Office of Degree Acceleration whether it counts.';

gen({id:'hmnt-1001',code:'HMNT 1001',title:'Living and Learning in the Technological World (or HMNT 1002 Thriving in a Technological World)',credits:6,subgroup:'humanities',institutionalOnly:true,sourceIds:[CAT,HB],
 quotes:[q.humanities,must(CAT,'HMNT 1001 - Living and Learning in the Technological World (6 credits)'),must(CAT,'HMNT 1002 - Thriving in a Technological World (6 credits)'),q.noTransfer],
 notes:'Required Humanities course (HMNT 1001 or HMNT 1002, 6 quarter credits). Walden accepts no transfer credit for it, so it is taken at Walden; it also meets the Humanities minimum.'});
const area=(id,title,subgroup,heading,options,notes)=>gen({id,title,credits:5,subgroup,areaRequirement:true,sourceIds:[CAT,ODA],quotes:[must(CAT,heading),...oq(options)],institutionOptions:strip(options),notes});
area('gen-communication','Written and Oral Communications (general education)','communication','Written and Oral Communications (Minimum of one course)',
 [wopt('COMM 1010','Introduction to Communication'),wopt('COMM 2002','Fundamentals of Public Speaking'),wopt('ENGL 1010','Writing With Confidence and Purpose'),wopt('ENGL 2002C','Professional Writing for Successful Communication')],
 'At least one Written and Oral Communications course.');
area('gen-math-science','Mathematics/Natural Sciences (general education)','mathematics-natural-sciences','Mathematics/Natural Sciences (Minimum of one course)',
 [wopt('MATH 1030','College Math'),wopt('MATH 1040','College Algebra Concepts'),wopt('BIOL 1001','Introduction to Biology'),wopt('NASC 1001S','Environmental Science')],
 'At least one Mathematics/Natural Sciences course.');
area('gen-social-science','Social Sciences (general education)','social-sciences','Social Sciences (Minimum of one course)',
 [wopt('PSYC 1001','Introduction to Psychology'),wopt('SOCI 1001S','Introduction to Sociology'),wopt('POLI 1001S','American Government and Politics'),wopt('GEOG 1001','World Regional Geography')],
 'At least one Social Sciences course.');
const genMore=[wopt('HMNT 1050C','Humanities Through the Arts'),wopt('PHIL 1001S','Introduction to Philosophy'),wopt('RELG 2001C','World Religions'),wopt('HIST 2005','World History 1900–1945'),wopt('COMM 1008','Interpersonal Communication for Personal and Professional Success'),wopt('PHSC 1001C','Earth Science')];
// Open choices are one 5-quarter-credit course each (Walden courses are 5 credits); the factory's bucket and slot splitters
// assume 3-semester or 4.5-quarter courses, so each course choice is its own requirement. Walden options are spread so no
// Walden course is listed in two choices.
const spread=(opts,n)=>Array.from({length:n},(_,i)=>opts.filter((_,j)=>j%n===i));
const genSlots=spread(genMore,5);
genSlots.forEach((opts,i)=>gen({id:`gen-additional-${i+1}`,title:`Additional general education (any area) · course ${i+1} of 5`,credits:5,subgroup:'additional-general-education',selectionRequired:true,allocationOf:'gen-additional',sourceIds:[CAT,ODA],
 quotes:[q.genTotal,must(CAT,'(Minimum of 45 credits total, see individual program requirements)'),...oq(opts)],institutionOptions:strip(opts),
 notes:'The program requires 46 general-education credits: HMNT 1001/1002 (6) plus one course in each required area (15) leaves 25 credits (five 5-credit courses) in any general-education area.'}));

// Core (40). Sophia rows exist for six of the eight; BUSI 1015 and the data course are planned at Walden.
const core=[['BUSI 1015','Exploring Your Path: Foundations Across Fields'],['BUSI 2001','Business Law'],['BUSI 3010','Operations Management'],['DSCI 2010','Data Science Essentials'],['ECON 1002','Microeconomics'],['FNCE 3001','Financial Management'],['HRMG 3001','Human Resource Management'],['MRKT 3001','Marketing']];
const alt={'DSCI 2010':wopt('BUSI 3014','Data Driven Decision Making Workplace Certificate',{star:false}),'FNCE 3001':wopt('BUSI 3016','Finance Essentials Workplace Certificate',{star:false})};
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
for(const [code,title] of core){
 const o=wopt(code,title);const opts=[o,...(alt[code]?[alt[code]]:[])];
 const r={id:idOf(code),code,title:alt[code]?`${title} (or ${alt[code].code} ${alt[code].title})`:title,credits:5,category:'major',group:'major',subgroup:'core',upper:o.upper,institutionalOnly:false,sourceIds:[CAT,WEB],quotes:[q.core,o.quote,...(alt[code]?[must(CAT,'OR'),alt[code].quote]:[])]};
 if(alt[code]){r.institutionOptions=strip(opts);r.notes=`Either ${code} or ${alt[code].code} meets this core requirement.`;}
 if(o.upper)r.notes=[r.notes,levelNote].filter(Boolean).join(' ');
 req.push(r);}
// Electives (90): at least 35 credits at the 3000 level or higher.
const upperOpts=[wopt('COMM 3005','Business Communication'),wopt('COMM 3001','Applied Interpersonal Communication'),wopt('COMM 4001','Intercultural Communication'),wopt('HMNT 3001C','Modern Popular Culture'),wopt('PHIL 3010','Science and Spirituality'),wopt('SCNC 4001C','Analyzing Contemporary Scientific Controversies'),wopt('STAT 3001','Statistical Methods and Applications'),wopt('SOCI 4080C','Social Responsibility',{star:false}),wopt('ANTH 3001','Indigenous Peoples in the Modern World')];
spread(upperOpts,7).forEach((opts,i)=>req.push({id:`electives-upper-${i+1}`,title:`Elective at the 3000 level or higher · course ${i+1} of 7`,credits:5,category:'electives',group:'electives',subgroup:'electives-upper',upper:true,institutionalOnly:false,selectionRequired:true,allocationOf:'electives-upper',sourceIds:[CAT],
 quotes:[q.electives,q.elective35,q.electiveChoose,...oq(opts)],institutionOptions:strip(opts),
 notes:'At least 35 of the 90 elective credits must be at the 3000 level or higher. Walden general-education courses at that level are listed as baseline choices; any eligible 3000/4000-level Walden course can replace them. '+levelNote}));
const lowerOpts=[wopt('WLDN 2010','What\'s Your Problem?'),wopt('HIST 2006','World History 1945–2000'),wopt('ENGL 2110','Creative Writing: Fundamentals of Short Fiction'),wopt('BIOL 2320C','Nutritional Science'),wopt('ARTS 2001C','Fundamentals of Photographic Arts'),wopt('COMM 1006','Stereotypes and Scandals: Exploring the Power of Mass Communication and Mass Media'),wopt('ENGL 2050C','Women\'s Literature and Social Change'),wopt('COMM 3004','Communication Theory'),wopt('COMM 3020','Digital Storytelling'),wopt('ENGL 3110C','Creative Writing: Nonfiction and Poetry'),wopt('PHIL 2001C','Ethics')];
spread(lowerOpts,11).forEach((opts,i)=>req.push({id:`electives-${i+1}`,title:`Elective in any area · course ${i+1} of 11`,credits:5,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'electives',sourceIds:[CAT],
 quotes:[q.electives,q.electiveChoose,q.electiveTransfer,...oq(opts)],institutionOptions:strip(opts),
 notes:'The remaining 55 elective credits may be at any level. Outside options here are only Sophia courses Walden’s list equates to a named Walden course; general-education category credit is not reused as elective credit in this plan.'}));
req.push({id:'busi-4925',code:'BUSI 4925',title:'Seminar in Reflective and Applied Learning',credits:5,category:'major',group:'major',subgroup:'capstone',upper:true,institutionalOnly:true,sourceIds:[CAT,HB,CAP],
 quotes:[must(CAT,'Capstone Course (5 credits)'),must(CAT,'BUSI 4925 - Seminar in Reflective and Applied Learning (5 credits)'),q.noTransfer,q.capstonePre,q.capstoneLast],
 notes:'Capstone, taken at Walden (no transfer credit is accepted for it), after all other program requirements.'});
{const cap=req.find(r=>r.id==='busi-4925');cap.prerequisites=req.filter(r=>r.id!=='busi-4925').map(r=>r.id);cap.prerequisiteSourceIds=[CAP];cap.prerequisiteNotes='“All required core and concentration courses”; “Students complete this course after they meet all other requirements in the program.”';}
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==181)throw Error('Ledger totals '+total);
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');

// 3. Policies, pricing and model fields.
const mf={
 catalogYear:'2025-2026',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'Walden University Catalog 2025-2026 (February 2026)',sourceUrl:CAT_URL,checkedOn:CHECKED},
 defaultProviders:['Sophia'],
 institutionMinCredits:45,upperMinCredits:60,majorMinInstitutionCredits:0,
 upperGroupMinimums:[{groups:['electives','electives-upper'],credits:35}],
 policyEvidence:{
  externalMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB,HBALL],quotes:[q.maxHB,q.maxAll],scope:'Up to 135 of 181 quarter credits in transfer (Virginia residents: at least 55 credits at Walden).'},
  institutionMinCredits:{value:45,creditSystem:'quarter',sourceIds:[HB],quotes:[q.resHB],scope:'At least 45 quarter credits at Walden.'},
  upperMinCredits:{value:60,creditSystem:'quarter',sourceIds:[CAT],quotes:[q.upper60,q.elective35],scope:'60 quarter credits at the 3000/4000 level, including at least 35 elective credits. Sophia credit is not counted toward them in this plan.'},
  alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,scope:'Walden’s alternative-credit sign-up page applies the same 135-quarter-credit undergraduate maximum; no separate limit for Sophia or other alternative credit is published for this program.'}},
 pricing:{model:'per-credit',amount:360,period:'quarter credit',currency:'USD',
  fees:[{id:'program-fee',label:'Program fee',amount:185,per:'quarter',currency:'USD'}],
  sourceIds:[PRICE],sourceUrl:'https://www.waldenu.edu/online-bachelors-programs/bs-in-business-administration',checkedOn:CHECKED,quotes:[q.tuition,q.fee,q.books],
  notes:['$360 per quarter credit hour is the published course-based tuition, plus a $185 program fee each quarter. The page also lists $370 per quarter hour and a $190 program fee effective 3/1/2027.','The Believe & Achieve Scholarship and other awards are not applied.'],
  exclusions:['Books and materials (Walden: “may cost up to an additional $5,500”) are not included.','Outside-provider subscriptions are estimated separately.']},
 policySourceIds:[CAT,HB,HBALL,SIGNUP],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 181-quarter-credit BS in Business Administration (course-based) ledger from the Walden 2025-2026 catalog (February 2026), with outside options only from Walden’s Office of Degree Acceleration Sophia list.',
 curriculumSections:[
  {id:'general-education',title:'General Education Courses (46 credits)',parentId:'general',requirementIds:['hmnt-1001','gen-communication','gen-math-science','gen-social-science',...[1,2,3,4,5].map(i=>'gen-additional-'+i)],sourceId:CAT},
  {id:'core',title:'Core Courses (40 credits)',parentId:'major',requirementIds:core.map(([c])=>idOf(c)),sourceId:CAT},
  {id:'electives',title:'Electives (90 credits)',parentId:'elective',requirementIds:req.filter(r=>r.group==='electives').map(r=>r.id),sourceId:CAT},
  {id:'capstone-course',title:'Capstone Course (5 credits)',parentId:'major',requirementIds:['busi-4925'],sourceId:CAT}],
 rulesNotes:[
  'Credit units are quarter credits throughout (Walden: 1 semester credit equals 1.5 quarter credits). Walden’s Sophia list awards 5 quarter credits for a course it equates to a 5-credit Walden course and 4.5 for “Lower Level Elective Only” rows, which this plan does not use.',
  'Outside options come only from Walden’s Office of Degree Acceleration Sophia list, which Walden calls “the official list of courses that will transfer”. Rows marked “For TEMPO-based students only” are not used in this course-based plan.',
  'Walden asks students to confirm each course with their Student Success Advisor before signing up and to send an official Sophia transcript to electronictranscripts@mail.waldenu.edu.',
  levelNote,
  'General-education category credit from Sophia is applied only to general-education requirements here, not reused as elective credit; ask Walden whether extra general-education credit can count as electives.',
  'Virginia residents must complete at least 55 credits through Walden (not modeled).',
  'Cost is an estimate: $360 per quarter credit plus the $185 quarterly program fee (rates on the program page; $370 and $190 from 3/1/2027), before scholarships. Books are not included.'],
 unresolved:[],
 policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,message:'Walden publishes one undergraduate transfer maximum, “135 quarter credits”, which its alternative-credit page applies to Sophia and other providers. No separate alternative-credit limit is published for this program.'}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'BS in Business Administration',level:'bachelor',catalog:'Walden University Catalog 2025-2026 (February 2026)',totalCredits:181,
 review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB],quotes:[q.maxHB]}},
 quotes:[q.total,q.genTotal,q.core,q.electives,q.upper60,q.official,q.onlyList,q.advisor,q.transcript,q.webTotal],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School: route, order, defaults.
school.checkedOn=CHECKED;
school.publish??={path:`content/curricula/${ID}.json`};
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.programDefaults??={format:'Online',modalities:['online'],paceModel:'course-term'};
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'BS in Business Administration',school:'Walden University',schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:'https://academics.waldenu.edu/catalog/interdisciplinary-undergraduate-studies/business-administration',sourceId:WEB,degreeCredits:181,creditUnit:'quarter',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}

// 5. Equivalencies from Walden's Office of Degree Acceleration Sophia list.
const lines=fs.readFileSync(path.join(root,school.sources.find(x=>x.id===ODA).capture),'utf8').split('\n');
function rowQuote(sophiaCode,token){const i=lines.findIndex(l=>l.includes('('+sophiaCode+')'));if(i<0)throw Error('List row not found '+sophiaCode);
 let text='';for(let k=i;k<Math.min(i+8,lines.length);k++){text=(text+' '+lines[k]).trim();if(norm(text).includes(norm(token))){const end=lines.slice(k+1,k+4).findIndex(l=>/^\d+(\.\d+)?$/.test(l.trim()));const tail=end>=0?lines.slice(k+1,k+2+end).join(' '):'';return must(ODA,(text+' '+tail).trim());}}throw Error(`List row ${sophiaCode} lacks ${token}`);}
const provider=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/sophia.json'),'utf8'));
const pc=ace=>provider.courses.find(c=>c.code===ace);
// [sophiaListCode, ace, credits, requirementId, receivingCode|null, receivingTitle, quoteToken, extraConditions]
const G=[
 ['BUSI1050','SOPH-0032',5,'busi-2001','BUSI 2001','Business Law','BUSI 2001: Business Law'],
 ['BUSI2030','SOPH-0086',5,'busi-3010','BUSI 3010','Operations Management','BUSI 3010: Operations Management'],
 ['ECON1002','SOPH-0011',5,'econ-1002','ECON 1002','Microeconomics','ECON 1002: Microeconomics'],
 ['BUSI1015','SOPH-0033',5,'fnce-3001','FNCE 3001','Financial Management','FNCE 3001: Financial Management'],
 ['BUSI1080','SOPH-0089',5,'hrmg-3001','HRMG 3001','Human Resource Management','HRMG 3001: Human Resource Management'],
 ['BUSI2020','SOPH-0085',5,'mrkt-3001','MRKT 3001','Marketing','MRKT 3001: Marketing'],
 ['ENG1001','SOPH-0015',5,'gen-communication','ENGL 1010','Writing with Confidence and Purpose','ENGL 1010: Writing with Confidence and Purpose',['walden-comp-exclusive']],
 ['ENG1002','SOPH-0030',5,'gen-communication',null,'Communications General Education (COTR)','Communications General Education (COTR)'],
 ['COMM1005','SOPH-0009',5,'gen-communication',null,'Communications General Education (COTR)','Communications General Education (COTR)'],
 ['COMM1002','SOPH-0024',5,'gen-communication','COMM 2002','Fundamentals of Public Speaking','COMM 2002: Fundamentals of Public Speaking'],
 ['COMM1010','SOPH-0034',5,'gen-communication',null,'Communications General Education (COTR)','Communications General Education (COTR)'],
 ['ENG1020','SOPH-0049',5,'gen-communication','ENGL 2002','Professional Writing for Successful Communication','ENGL 2002: Professional Writing for Successful Communication'],
 ...[['MATH1020','SOPH-0055','MATH 1030: College Math'],['MATH1001','SOPH-0001','MATH 1040: College Algebra Concepts'],['MATH1035','SOPH-0069','MATH 1040: College Algebra Concepts'],['MATH1040','SOPH-0060','MATH 1040: College Algebra Concepts'],['SCIE1005','SOPH-0016','NASC 1001S: Environmental Science'],['SCIE1020','SOPH-0002','BIOL 3020: Essentials of Human Anatomy and Physiology'],['CHEM1001','SOPH-0056','Math and Natural Sciences General Education (MNTR)'],['HLTH1010','SOPH-0063','BIOL 2320C: Nutritional Science'],['STAT1001','SOPH-0005','STAT 3001: Statistical Methods and Applications']]
   .map(([l,a,tok])=>[l,a,5,'gen-math-science',null,'Math and Natural Sciences General Education (MNTR)',tok,l==='STAT1001'?['walden-stat-duplicate']:[]]),
 ...[['PSY1010','SOPH-0048','PSYC 1001: Introduction to Psychology'],['SOCI1010','SOPH-0051','SOCI 1001: Introduction to Sociology'],['ECON1001','SOPH-0012','Social and Behavioral Sciences General Education (SBTR)'],['BUSI1001','SOPH-0014','Social and Behavioral Sciences General Education (SBTR)']]
   .map(([l,a,tok])=>[l,a,5,'gen-social-science',null,'Social and Behavioral Sciences General Education (SBTR)',tok]),
 ...[['REL1001','SOPH-0008'],['ArtHist1001','SOPH-0006'],['HUMA1012','SOPH-0029'],['PHIL1001','SOPH-0027'],['PHIL1002','SOPH-0020'],['PHIL1005','SOPH-0065'],['SPAN1001','SOPH-0057'],['SPAN1002','SOPH-0064']]
   .map(([l,a])=>[l,a,5,'gen-additional',null,'Arts and Humanities General Education (AHTR)','Arts and Humanities General Education (AHTR)']),
 ['BUSI1010','SOPH-0010',5,'electives','ACCT 2004','Financial Accounting','ACCT 2004: Financial Accounting'],
 ['BUSI1011','SOPH-0079',5,'electives','ACCT 2002','Managerial Accounting - Introduction to Financial Planning and Analysis','ACCT 2002: Managerial Accounting'],
 ['CS1001','SOPH-0023',5,'electives','ITEC 1010','IT Infrastructure','ITEC 1010: IT Infrastructure'],
 ['CS1101','SOPH-0062',5,'electives','ITEC 1030','Introduction to Programming','ITEC 1030: Introduction to Programming'],
 ['HLTH1020','SOPH-0078',5,'electives','PSYC 2002','Human Development: Childhood and Adolescence','PSYC 2002 - Human Development: Childhood and Adolescence'],
 ['CRIM1001','SOPH-0090',5,'electives','CRJS 1001','Contemporary Criminal Justice Systems','CRJS 1001: Contemporary Criminal Justice Systems'],
 ['HIST1001','SOPH-0022',5,'electives','HIST 2050C','US History Through the Lens of Social Change','HIST 2050C: US History Through the Lens of Social Change'],
 ['HIST1020','SOPH-0071',5,'electives','POLI 1001','American Government and Politics','POLI 1001: American Government and Politics']];
const eq=readOr('equivalencies.json',{kind:'pathway-kit-equivalencies',version:1,school:ID,equivalencies:[]});
const lib=eq.conditionLibrary??={};
Object.assign(lib,{
 'walden-official-evaluation':'Walden applies alternative credit after it receives the official Sophia transcript and the Student Success Advisor processes it.',
 'walden-advisor-confirm':'Walden asks students to confirm the exact Sophia course and the equivalent Walden course with their Student Success Advisor before signing up.',
 'walden-comp-exclusive':'Walden’s list: students who have taken Discover the Writer in You should not enroll in English Composition I.',
 'walden-stat-duplicate':'Walden’s list: students who have already completed STAT 2002, PSYC 3002, STAT 2001 or STAT 3001 should not take Sophia’s Introduction to Statistics.',
 'walden-lower-level':'Counted as lower-level credit in this plan; Walden has not published whether Sophia credit applied to a 3000-level course counts toward the 60 upper-level credits.'});
const REVIEW='walden-oda-sophia-list-review-2026-12-01';
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
const areaTaken=new Set();let genTurn=0,elecTurn=0;
const rows=[],skipped=[],copied=new Set(school.sources.map(s=>s.id)),needSources=new Set();
for(const [listCode,ace,credits,reqId,code,title,token,extra=[]] of G){
 const c=pc(ace);if(!c||c.sourceCredits!==3){skipped.push(ace);continue;}
 const quote=rowQuote(listCode,token);
 let target=reqId;
 if(reqId.startsWith('gen-')&&reqId!=='gen-additional'){if(areaTaken.has(reqId))target='gen-additional';else areaTaken.add(reqId);}
 if(target==='gen-additional')target=`gen-additional-${(genTurn++%5)+1}`;
 if(target==='electives')target=`electives-${(elecTurn++%11)+1}`;
 const r=req.find(x=>x.id===target);if(!r)throw Error('No requirement '+target);const toUpperCourse=code&&Number(code.match(/\d+/)[0])>=3000;
 const conds=['walden-official-evaluation','walden-advisor-confirm',...extra,...(toUpperCourse||r.upper?['walden-lower-level']:[])];
 const row={id:`walden-oda-${ace.toLowerCase()}`,status:'published',provider:'Sophia',code:ace,credits,creditSystem:'quarter',sourceIds:[ODA],evidence:(toUpperCourse||r.upper)?'conditional':'published',evidenceType:'official-receiving-school-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[quote],scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId:target}},
  ...(code?{receivingCode:code}:{}),receivingTitle:title,
  ...(code?{}:{mappingEvidence:{schoolName:school.name,publisher:school.name,provider:'Sophia',providerCourseCode:ace,receivingCategory:title,credits,creditSystem:'quarter',sourceIds:[ODA],claimOrigin:'receiving-school-published',scope:'Walden’s Office of Degree Acceleration Sophia list (“the official list of courses that will transfer”) names this receiving category for the Sophia course.'}}),
  extra:{...(code?{}:{allocationType:'general-category',receivingCategory:title,categoryPlacementReviewed:true,categoryPlacementReviewId:REVIEW,receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
   degreePlacementEvidence:{modelId:program.modelId,schoolName:school.name,programName:'BS in Business Administration',catalogYear:'2025-2026',modality:'online',requirementId:target,receivingCategory:title,credits,actualAllocatedCredits:credits,creditSystem:'quarter',placementType:'general-category',sourceIds:[CAT,ODA],scope:'The catalog’s general-education areas apply to this program; Walden’s Sophia list places the course in the named category. A Sophia course is placed in one requirement only.'}}),
   upper:false,receivingClassification:'Lower level (as counted in this plan)',sophiaListCode:listCode,...(listCode!==ace?{}:{}),placementBasis:code?`Walden’s Sophia list names ${code} for this Sophia course.`:`Walden’s Sophia list names “${title}” for this Sophia course.`}};
 rows.push(row);
 for(const id of c.identitySourceIds||[])if(!copied.has(id))needSources.add(id);}
eq.equivalencies.push(...rows);
if(needSources.size){const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
 for(const id of needSources){let found=null;for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(!fs.existsSync(f))continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id);if(s){found={...s,copiedFor:REVIEW+':provider-identity'};break;}}
  const prov=provider.sources?.some(s=>s.id===id);if(found&&!prov){school.sources.push(found);copied.add(id);}}}
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,listRows:rows.length,skippedMissingProviderCourse:skipped,copiedIdentitySources:[...needSources]}));
