/**
 * Adds Walden University's Tempo Learning® (competency-based, subscription) BS in Business Administration (coverage gap fill, 2026-12-01).
 * Ledger: Walden University Catalog 2025-2026 (February 2026) PDF pp. 1236-1241 (Tempo Learning® Curriculum), the current online
 * Tempo Learning® Program General Education page and its BSBA-specific box. Transfer policy: Student Handbook (135 quarter-credit
 * maximum, 45 credits at Walden, no transfer for BUSI 4900). Pricing: Handbook Tempo Learning® Tuition and Program Fees pages.
 * Outside options: ONLY rows of Walden's Office of Degree Acceleration Sophia list ("the official list of courses that will transfer")
 * that name a Walden course or general-education area used in this Tempo ledger, including rows marked for Tempo students only.
 * Conservative: every Sophia row stays conditional on Walden confirming it for the Tempo modality (the list does not say course-based
 * rows also apply to Tempo competencies), Sophia credit is never counted toward the 60 upper-level credits, and general-education
 * category credit is not reused as elective credit. The format is a self-paced opportunity, not a predicted pace. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='walden-university',kitDir=path.join(root,'content/pathway-kits',ID);
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const SLUG='bs-business-administration-tempo',CHECKED='2026-12-01',RECHECK='2027-03-01';
const TCAT='walden-catalog-2025-26-feb-2026-tempo-bsba',TGE='walden-catalog-web-tempo-general-education',TGEB='walden-catalog-web-tempo-bsba-general-education',
 TUIT='walden-handbook-tempo-tuition',FEES='walden-handbook-program-fees',HB='walden-handbook-bsba-transfer',HBALL='walden-handbook-transfer-maximum',ODA='walden-oda-sophia-list',SIGNUP='walden-oda-alternative-credit-sign-up';
const CAT_URL='https://academics.waldenu.edu/ld.php?content_id=84025776';
const CAT_EDITION='Walden University Catalog 2025-2026 (February 2026): “This document reflects the student catalog as of February 24, 2026.” Pages 1236-1241.';
const WEB_EDITION='Walden University online Student Catalog (current version), accessed 2026-12-01';
const HB_EDITION='Walden Student Handbook (web), accessed 2026-12-01';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources (URL, capture, edition, accessed, document hash, recheck-by).
const school=readOr('school.json',null);if(!school)throw Error('Walden kit missing');
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const newSources=[
 src(TCAT,'Walden University Catalog 2025-2026 (February 2026): Tempo Learning® Curriculum, BS in Business Administration (General Program)','b23deb5a4e0160b7',['curriculum','policy'],CAT_EDITION),
 src(TGE,'Walden University online catalog: Tempo Learning® Program General Education','41662b381b486450',['curriculum'],WEB_EDITION),
 src(TGEB,'Walden University online catalog: Tempo Learning® BS in Business Administration required general-education courses','a63625422765d95d',['curriculum'],WEB_EDITION),
 src(TUIT,'Walden University Student Handbook: Tempo Learning® Tuition (3-month subscription periods)','bcfec3f5335155d6',['pricing','policy'],HB_EDITION+' (lists rates before and on or after March 1, 2027)'),
 src(FEES,'Walden University Student Handbook: Program Fees (Tempo Learning® program fee per subscription period)','74b46959dc2da9f8',['pricing'],HB_EDITION+' (lists fees before and on or after March 1, 2027)')];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
for(const id of [HB,HBALL,ODA,SIGNUP])if(!school.sources.some(s=>s.id===id))throw Error('Missing existing source '+id);
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

// 2. Courses named in the Tempo ledger (5 quarter credits unless stated).
const topt=(code,title,{credits=5,star=false,src=TGE}={})=>({code,title,credits,upper:Number(code.match(/\d+/)[0])>=3000,sourceIds:[src],quote:must(src,`${code} - ${title}${star?'*':''} (${credits} credits)`)});
const copt=(code,title,{credits=5,star=true}={})=>topt(code,title,{credits,star,src:TCAT});
const strip=o=>o.map(({quote,...x})=>x),oq=o=>o.map(x=>x.quote);
const q={
 total:must(TCAT,'181 total quarter credit hours'),genTotal:must(TCAT,'General Education courses (45 credits)'),core:must(TCAT,'Core Competencies (61 credits)'),
 electives:must(TCAT,'Electives (70 credits)'),electiveChoose:must(TCAT,'Students are to select 14 additional courses to fulfill the elective requirement.'),
 elective30:must(TCAT,'At least 30 credits must be at the 3000 level or higher.'),capstone:must(TCAT,'Capstone Competency (5 credits)'),
 capCourse:must(TCAT,'BUSI 4900 - Capstone: Strategic Business Management (5 credits)'),
 cbe:must(TCAT,'Students progress through the Tempo Learning® model by successfully passing competency assessments.'),
 same:must(TCAT,'Students earn the same Walden degree whether they choose the course-based or the competencybased modality.'),
 geMin:must(TGE,'( Minimum of 45 credits total )'),upper60:must(TGE,'A minimum of 60 quarter credits* must be completed at the 3000 or 4000 level in order to meet program requirements.'),
 tempoOnly:must(TGE,'Only Tempo® students may enroll in Tempo® courses, which means they must be enrolled in a Tempo® program'),
 comm:must(TGE,'( Minimum of two courses; ENGL 1015S is required )'),two:must(TGE,'( Minimum of two courses )'),
 engReq:must(TGEB,'ENGL 1015S - English Composition (ONLY Tempo Learning® students) (5 credits)'),mathReq:must(TGEB,'MATH 1030 - College Math (5 credits)'),
 statNote:must(TGE,'Note: BSBA students take STAT 3001 course as part of their core requirements and must choose another General Education Mathematics/Natural Sciences Course'),
 busNote:must(TGE,'BSBA students take BUSI 1002 course as part of their core requirements and must choose another General Education Social Science course.'),
 maxHB:must(HB,'A maximum of 135 quarter credits may be transferred.'),resHB:must(HB,'Students must earn at least 45 credits at Walden.'),
 noTransfer:must(HB,'No transfer credit is accepted for : HMNT 1001, HMNT 1002, BUSI 4900, and BUSI 4925.'),
 maxAll:must(HBALL,'Undergraduate Students : A maximum of 135 quarter credits may be transferred into a Walden program.'),
 virginia:must(HBALL,'Students that reside in Virginia must fulfill a minimum requirement of 55 credits through Walden University to receive a Walden BS degree.'),
 signupMax:must(SIGNUP,'Please note: the maximum allowable transfer of credit into an undergraduate program is 135 quarter credits.'),
 official:must(ODA,'Please use the course list here on this Office of Degree Acceleration webpage for the official list of courses that will transfer.'),
 onlyList:must(SIGNUP,'Only the equivalent courses listed on the Office of Degree Acceleration website should be used when determining which alternative credit courses to take.'),
 advisor:must(SIGNUP,'Your advisor or coach will confirm the exact course name at Straighterline or Sophia and the Equivalent Walden Course Name.'),
 subscription:must(TUIT,'Walden\'s Tempo Learning® programs follow a subscription-based pricing format. Students are billed a flat-rate for each 3-month subscription term.'),
 noPerCredit:must(TUIT,'Walden University does not use a cost per credit hour calculation in the Tempo program to determine tuition charges.'),
 rateNow:must(TUIT,'Tuition rates effective before March 1, 2027 $2,900 per 3-Month Subscription Period'),
 feeNow:must(FEES,'Program fee effective before March 1, 2027 $185 per Subscription Period Program Fee'),
 feeLater:must(FEES,'Program fee effective on or after March 1, 2027 $190 per Subscription Period Program Fee')};
// The BSBA rate block: confirm the $2,900 line sits under the BS in Business Administration heading.
{const t=capText(TUIT),i=t.indexOf(norm('BS in Business Administration Tuition rates effective on or after March 1, 2027'));if(i<0||t.slice(i,i+220).indexOf('$2,900 per 3-month subscription period')<0)throw Error('BSBA Tempo rate not found under its heading');}
const rateBlock=must(TUIT,'BS in Business Administration Tuition rates effective on or after March 1, 2027 $3.000 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $2,900 per 3-Month Subscription Period');
const levelNote='Sophia credit is not counted toward Walden’s 60 upper-level (3000/4000) credits in this plan, even where Walden’s list names a 3000-level course; ask Walden whether it counts.';
const tempoNote='Walden’s Sophia list is shared by course-based and Tempo Learning® programs; confirm with your Tempo academic coach that each Sophia course applies to the named Tempo competency course before enrolling.';

const req=[];
const gen=r=>req.push({category:'general',group:'general-education',upper:false,institutionalOnly:false,...r});
const ENGL=topt('ENGL 1015S','English Composition'),MATH=topt('MATH 1030','College Math');
gen({id:'engl-1015s',code:'ENGL 1015S',title:'English Composition (Tempo Learning®)',credits:5,subgroup:'communication',areaRequirement:true,sourceIds:[TGE,TGEB],quotes:[q.comm,q.engReq,ENGL.quote],notes:'Required Communication course for the Tempo BSBA (ENGL 1015S is for Tempo Learning® students only).'});
gen({id:'gen-communication-2',title:'Written and Oral Communications · second course',credits:5,subgroup:'communication',areaRequirement:true,selectionRequired:true,sourceIds:[TGE,ODA],quotes:[q.comm,...oq([topt('COMM 1008','Communicating Within and Across Cultures'),topt('COMM 4001','Intercultural Communication'),topt('ENGL 2002','Professional Writing for Successful Communication',{star:true})])],
 institutionOptions:strip([topt('COMM 1008','Communicating Within and Across Cultures'),topt('COMM 4001','Intercultural Communication'),topt('ENGL 2002','Professional Writing for Successful Communication',{star:true})]),notes:'The Tempo general-education page requires at least two Written and Oral Communications courses, one of them ENGL 1015S.'});
const hum=[topt('HMNT 3001C','Modern Popular Culture'),topt('PHIL 1001S','Introduction to Philosophy'),topt('PHIL 2001C','Ethics'),topt('RELG 2001','World Religions')];
[0,1].forEach(i=>gen({id:`gen-humanities-${i+1}`,title:`Humanities · course ${i+1} of 2`,credits:5,subgroup:'humanities',areaRequirement:true,selectionRequired:true,allocationOf:'gen-humanities',sourceIds:[TGE,ODA],quotes:[q.two,...oq(hum.filter((_,j)=>j%2===i))],institutionOptions:strip(hum.filter((_,j)=>j%2===i)),notes:'At least two Humanities courses.'}));
gen({id:'math-1030',code:'MATH 1030',title:'College Math',credits:5,subgroup:'mathematics-natural-sciences',areaRequirement:true,sourceIds:[TGE,TGEB],quotes:[q.two,q.mathReq,MATH.quote],notes:'Required Mathematics/Natural Sciences course for the Tempo BSBA.'});
const sci=[topt('BIOL 1001','Introduction to Biology'),topt('BIOL 3020','Essentials of Human Anatomy and Physiology')];
gen({id:'gen-math-science-2',title:'Mathematics/Natural Sciences · second course',credits:5,subgroup:'mathematics-natural-sciences',areaRequirement:true,selectionRequired:true,sourceIds:[TGE,ODA],quotes:[q.two,q.statNote,...oq(sci)],institutionOptions:strip(sci),
 notes:'At least two Mathematics/Natural Sciences courses. Walden’s note says BSBA students take a statistics course in the core and must choose another course here, so STAT 3001 is not offered for this slot. '+levelNote});
const soc=[topt('ANTH 3001C','Contemporary Indigenous Cultures'),topt('POLI 1001','American Government'),topt('SOCI 1001S','Introduction to Sociology'),topt('SOCI 4080C','Social Movements: Opportunities to Create Positive Social Change')];
[0,1].forEach(i=>gen({id:`gen-social-science-${i+1}`,title:`Social Sciences · course ${i+1} of 2`,credits:5,subgroup:'social-sciences',areaRequirement:true,selectionRequired:true,allocationOf:'gen-social-science',sourceIds:[TGE,ODA],quotes:[q.two,q.busNote,...oq(soc.filter((_,j)=>j%2===i))],institutionOptions:strip(soc.filter((_,j)=>j%2===i)),
 notes:'At least two Social Sciences courses. BUSI 1002, BUSI 2001 and ECON 1002 are BSBA core courses, so Walden says BSBA students choose other Social Sciences courses; they are not offered here.'}));
const geMore=[topt('COMM 3002','Persuasion and Negotiation'),topt('BUSI 3002','Ethical Leadership'),topt('BUSI 3005','Critical Thinking')];
gen({id:'gen-additional-1',title:'Additional general education (any area)',credits:5,subgroup:'additional-general-education',selectionRequired:true,sourceIds:[TCAT,TGE,ODA],quotes:[q.genTotal,q.geMin,...oq(geMore)],institutionOptions:strip(geMore),
 notes:'Eight area courses total 40 credits; one more 5-credit general-education course brings the total to the required 45.'});

// Core competencies (61).
const core=[['ACCT 1004','Fundamentals of Accounting'],['BUSI 1002','Introduction to Management'],['BUSI 2001','Business Law'],['BUSI 3001','Knowledge Management and Organizational Change'],['DSCI 2010','Data Science Essentials'],['ECON 1002','Microeconomics'],['FNCE 3001','Financial Management'],['HRMG 3001','Human Resource Management'],['ISYS 3001','Information Systems in Enterprise'],['LDRS 1001','Personal and Organizational Leadership',6,false],['MRKT 3001','Marketing'],['STAT 2002','Business Statistics']];
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
for(const [code,title,credits=5,star=true] of core){const o=copt(code,title,{credits,star});
 const r={id:idOf(code),code,title,credits,category:'major',group:'major',subgroup:'core',upper:o.upper,institutionalOnly:false,sourceIds:[TCAT],quotes:[q.core,o.quote,q.cbe]};
 if(o.upper)r.notes=levelNote;req.push(r);}
// Electives (70): 14 courses, at least 30 credits at the 3000 level or higher.
const up=[topt('COMM 3002','Persuasion and Negotiation'),topt('BUSI 3003','Dynamics of Change'),topt('COMM 4001','Intercultural Communication'),topt('HMNT 3001C','Modern Popular Culture'),topt('ANTH 3001C','Contemporary Indigenous Cultures'),topt('SOCI 4080C','Social Movements: Opportunities to Create Positive Social Change')];
up.forEach((o,i)=>req.push({id:`electives-upper-${i+1}`,title:`Elective at the 3000 level or higher · course ${i+1} of 6`,credits:5,category:'electives',group:'electives',subgroup:'electives-upper',upper:true,institutionalOnly:false,selectionRequired:true,allocationOf:'electives-upper',sourceIds:[TCAT,TGE],
 quotes:[q.electives,q.elective30,q.electiveChoose,o.quote],institutionOptions:strip([o]),notes:'At least 30 of the 70 elective credits must be at the 3000 level or higher. A Walden Tempo course at that level is listed as a baseline; any eligible 3000/4000-level Walden course can replace it. '+levelNote}));
const low=[topt('PHIL 1001S','Introduction to Philosophy'),topt('PHIL 2001C','Ethics'),topt('RELG 2001','World Religions'),topt('BIOL 1001','Introduction to Biology'),topt('POLI 1001','American Government'),topt('SOCI 1001S','Introduction to Sociology'),topt('COMM 1008','Communicating Within and Across Cultures'),topt('ENGL 2002','Professional Writing for Successful Communication',{star:true})];
low.forEach((o,i)=>req.push({id:`electives-${i+1}`,title:`Elective in any area · course ${i+1} of 8`,credits:5,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'electives',sourceIds:[TCAT,TGE],
 quotes:[q.electives,q.electiveChoose,o.quote],institutionOptions:strip([o]),notes:'The remaining 40 elective credits may be at any level. Outside options here are only Sophia courses Walden’s list equates to a named Walden course; general-education category credit is not reused as elective credit in this plan.'}));
req.push({id:'busi-4900',code:'BUSI 4900',title:'Capstone: Strategic Business Management',credits:5,category:'major',group:'major',subgroup:'capstone',upper:true,institutionalOnly:true,sourceIds:[TCAT,HB],quotes:[q.capstone,q.capCourse,q.noTransfer],notes:'Capstone competency, taken at Walden (no transfer credit is accepted for BUSI 4900).'});
{const cap=req.find(r=>r.id==='busi-4900');cap.prerequisites=req.filter(r=>r.category==='major'&&r.id!=='busi-4900').map(r=>r.id);cap.prerequisiteSourceIds=[TCAT];cap.prerequisiteNotes='Planned last, after the core competencies (the catalog lists it as the Capstone Competency).';}
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==181)throw Error('Ledger totals '+total);
if(req.filter(r=>r.group==='general-education').reduce((n,r)=>n+r.credits,0)!==45)throw Error('gen ed != 45');
if(req.filter(r=>r.subgroup==='core').reduce((n,r)=>n+r.credits,0)!==61)throw Error('core != 61');
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');

// 3. Policies, pricing, pace (opportunity only) and model fields.
const mf={
 catalogYear:'2025-2026',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'Walden University Catalog 2025-2026 (February 2026), Tempo Learning® Curriculum',sourceUrl:CAT_URL,checkedOn:CHECKED},
 defaultProviders:['Sophia'],
 institutionMinCredits:45,upperMinCredits:60,majorMinInstitutionCredits:0,
 upperGroupMinimums:[{groups:['electives','electives-upper'],credits:30}],
 policyEvidence:{
  externalMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB,HBALL],quotes:[q.maxHB,q.maxAll],scope:'Up to 135 of 181 quarter credits in transfer (Virginia residents: at least 55 credits at Walden). The handbook entry is for the BS in Business Administration and does not distinguish modality.'},
  institutionMinCredits:{value:45,creditSystem:'quarter',sourceIds:[HB],quotes:[q.resHB],scope:'At least 45 quarter credits at Walden.'},
  upperMinCredits:{value:60,creditSystem:'quarter',sourceIds:[TGE,TCAT],quotes:[q.upper60,q.elective30],scope:'60 quarter credits at the 3000/4000 level, including at least 30 elective credits. Sophia credit is not counted toward them in this plan.'},
  alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,scope:'Walden’s alternative-credit sign-up page applies the same 135-quarter-credit undergraduate maximum; no separate limit for Sophia or other alternative credit is published.'}},
 pricing:{model:'subscription',amount:2900,currency:'USD',period:'3 months',
  fees:[{id:'program-fee',label:'Program fee',amount:185,per:'subscription period',currency:'USD'}],
  sourceIds:[TUIT,FEES],sourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',checkedOn:CHECKED,quotes:[q.subscription,rateBlock,q.noPerCredit,q.feeNow,q.feeLater],
  notes:['$2,900 per 3-month subscription period is the published Tempo BSBA tuition before March 1, 2027, plus a $185 program fee each subscription period. The handbook lists $3,000 (printed “$3.000”) and a $190 fee on or after March 1, 2027.','The number of paid subscription periods is the student’s own scenario input; Walden does not price Tempo per credit.'],
  exclusions:['Books, resources and any other fees not named on the handbook pages are not included.','Outside-provider subscriptions are estimated separately.','Scholarships and employer aid are not applied.']},
 paceModel:'competency-subscription',learningFormat:'Tempo Learning®',competencyBased:true,selfPaced:true,
 pacePolicy:{subscriptionMonths:3,sourceIds:[TUIT,TCAT],basis:'Self-paced, competency-based Tempo Learning® progression billed in 3-month subscription periods. This is a format opportunity: Walden publishes no completion time, and the number of subscription periods depends on the student.'},
 paceSourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',
 policySourceIds:[TCAT,TGE,HB,HBALL,SIGNUP],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 181-quarter-credit Tempo Learning® BS in Business Administration ledger from the Walden 2025-2026 catalog (February 2026) and the current Tempo general-education page, with outside options only from Walden’s Office of Degree Acceleration Sophia list.',
 curriculumSections:[
  {id:'general-education',title:'General Education courses (45 credits)',parentId:'general',requirementIds:req.filter(r=>r.group==='general-education').map(r=>r.id),sourceId:TGE},
  {id:'core',title:'Core Competencies (61 credits)',parentId:'major',requirementIds:core.map(([c])=>idOf(c)),sourceId:TCAT},
  {id:'electives',title:'Electives (70 credits)',parentId:'elective',requirementIds:req.filter(r=>r.group==='electives').map(r=>r.id),sourceId:TCAT},
  {id:'capstone-competency',title:'Capstone Competency (5 credits)',parentId:'major',requirementIds:['busi-4900'],sourceId:TCAT}],
 rulesNotes:[
  'Credit units are quarter credits throughout. Walden’s Sophia list awards 5 quarter credits for a course it equates to a 5-credit Walden course; its 4.5-credit “Lower Level Elective Only” rows are not used.',
  'Tempo Learning® is competency-based: students progress by passing competency assessments, and the degree is the same Walden degree as the course-based program. The self-paced format is an opportunity, not a predicted completion time.',
  'Outside options come only from Walden’s Office of Degree Acceleration Sophia list, which Walden calls “the official list of courses that will transfer”, including rows Walden marks for Tempo students only. '+tempoNote,
  levelNote,
  'Source conflict, resolved conservatively: the February 2026 catalog lists STAT 2002 Business Statistics as a Tempo BSBA core competency, while the current Tempo general-education page says BSBA students take STAT 3001 in their core. This plan follows the catalog and does not offer STAT 3001 for general education.',
  'General-education category credit from Sophia is applied only to general-education requirements here, not reused as elective credit.',
  'Virginia residents must complete at least 55 credits through Walden (not modeled).',
  'Cost is an estimate: $2,900 per 3-month subscription period plus the $185 program fee each period, times the number of periods you enter. Rates rise to $3,000 and $190 on or after March 1, 2027. Books and aid are not included.'],
 unresolved:[],
 policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,message:'Walden publishes one undergraduate transfer maximum, “135 quarter credits”, which its alternative-credit page applies to Sophia and other providers. No separate alternative-credit limit is published.'}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'BS in Business Administration (Tempo Learning®)',level:'bachelor',catalog:'Walden University Catalog 2025-2026 (February 2026)',totalCredits:181,
 review:{status:'reviewed',reviewer:'Grok Bot (coverage gap fill)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB],quotes:[q.maxHB]}},
 quotes:[q.total,q.genTotal,q.core,q.electives,q.capstone,q.upper60,q.tempoOnly,q.same,q.official,q.onlyList,q.advisor,q.subscription],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School route.
school.checkedOn=CHECKED;
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'BS in Business Administration (Tempo Learning®)',school:'Walden University',schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'competency-subscription',learningFormat:'Tempo Learning®',url:'https://academics.waldenu.edu/catalog/interdisciplinary-undergraduate-studies/business-administration',sourceId:TCAT,degreeUnits:181,degreeCredits:181,creditUnit:'quarter',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}

// 5. Equivalencies from Walden's ODA Sophia list, scoped to this program.
const lines=fs.readFileSync(path.join(root,school.sources.find(x=>x.id===ODA).capture),'utf8').split('\n');
function rowQuote(code,token,from=0){const i=lines.findIndex((l,k)=>k>=from&&l.includes('('+code+')'));if(i<0)throw Error('List row not found '+code);
 let text='';for(let k=i;k<Math.min(i+8,lines.length);k++){text=(text+' '+lines[k]).trim();if(norm(text).includes(norm(token))){const end=lines.slice(k+1,k+5).findIndex(l=>/^\d+(\.\d+)?$/.test(l.trim()));const tail=end>=0?lines.slice(k+1,k+2+end).join(' '):'';return must(ODA,(text+' '+tail).trim());}}throw Error(`List row ${code} lacks ${token}`);}
const provider=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/sophia.json'),'utf8'));
const byAlias=c=>provider.courses.find(x=>x.code===c||(x.codeAliases||[]).includes(c)||x.providerCourseCode===c);
// [listCode, sophiaCode, requirementId, receivingCode|null, receivingTitle, quoteToken, extraConditions]
const G=[
 ['BUSI1010','SOPH-0010','acct-1004','ACCT 1004S','Fundamentals of Accounting','ACCT 1004S: Fundamentals of Accounting',['walden-tempo-acct-variant']],
 ['BUSI1013','SOPH-0054','busi-1002','BUSI 1002','Introduction to Management','*For TEMPO-based students only'],
 ['BUSI1050','SOPH-0032','busi-2001','BUSI 2001','Business Law','BUSI 2001: Business Law'],
 ['ECON1002','SOPH-0011','econ-1002','ECON 1002','Microeconomics','ECON 1002: Microeconomics'],
 ['BUSI1015','SOPH-0033','fnce-3001','FNCE 3001','Financial Management','FNCE 3001: Financial Management'],
 ['BUSI1080','SOPH-0089','hrmg-3001','HRMG 3001','Human Resource Management','HRMG 3001: Human Resource Management'],
 ['BUSI2020','SOPH-0085','mrkt-3001','MRKT 3001','Marketing','MRKT 3001: Marketing'],
 ['STAT1001','SOPH-0005','stat-2002','STAT 2002','Business Statistics','STAT 2002: Business Statistics (TEMPO only)',['walden-stat-duplicate']],
 ['ENG1001','SOPH-0015','engl-1015s','ENGL 1015S','Composition for College: Principles of Reading and Writing','ENGL 1015S: Composition for College: Principles of Reading and Writing (for Tempo programs only)',['walden-comp-exclusive']],
 ['ENG1020','SOPH-0049','gen-communication-2','ENGL 2002','Professional Writing for Successful Communication','ENGL 2002: Professional Writing for Successful Communication'],
 ['MATH1020','SOPH-0055','math-1030','MATH 1030','College Math','MATH 1030: College Math'],
 ['SCIE1005','SOPH-0016','gen-math-science-2',null,'Math and Natural Sciences General Education (MNTR)','Math and Natural Sciences general Education (MNTR)'],
 ['PHIL1002','SOPH-0020','gen-humanities-1','PHIL 2001C','Ethics','PHIL 2001C: Ethics'],
 ['REL1001','SOPH-0008','gen-humanities-2',null,'Arts and Humanities General Education (AHTR)','Arts and Humanities General Education (AHTR)'],
 ['SOCI1010','SOPH-0051','gen-social-science-1','SOCI 1001','Introduction to Sociology','SOCI 1001: Introduction to Sociology'],
 ['HIST1020','SOPH-0071','gen-social-science-2','POLI 1001','American Government and Politics','POLI 1001: American Government and Politics'],
 ['PSY1010','SOPH-0048','gen-additional-1',null,'Social and Behavioral Sciences General Education (SBTR)','Social and Behavioral Sciences General Education (SBTR)'],
 ['BUSI1011','SOPH-0079','electives-1','ACCT 2002','Managerial Accounting - Introduction to Financial Planning and Analysis','ACCT 2002: Managerial Accounting'],
 ['CS1001','SOPH-0023','electives-2','ITEC 1010','IT Infrastructure','ITEC 1010: IT Infrastructure'],
 ['CS1101','SOPH-0062','electives-3','ITEC 1030','Introduction to Programming','ITEC 1030: Introduction to Programming'],
 ['HLTH1020','SOPH-0078','electives-4','PSYC 2002','Human Development: Childhood and Adolescence','PSYC 2002 - Human Development: Childhood and Adolescence'],
 ['CRIM1001','SOPH-0090','electives-5','CRJS 1001','Contemporary Criminal Justice Systems','CRJS 1001: Contemporary Criminal Justice Systems'],
 ['HIST1001','SOPH-0022','electives-6','HIST 2050C','US History Through the Lens of Social Change','HIST 2050C: US History Through the Lens of Social Change']];
const eq=readOr('equivalencies.json',null);const lib=eq.conditionLibrary??={};
Object.assign(lib,{
 'walden-tempo-confirm':'Walden’s Sophia list is shared by course-based and Tempo Learning® programs; confirm with your Tempo academic coach that the Sophia course applies to this Tempo competency course.',
 'walden-tempo-acct-variant':'Walden’s list names ACCT 1004S Fundamentals of Accounting; confirm that it satisfies the Tempo core competency course ACCT 1004.'});
for(const k of ['walden-official-evaluation','walden-advisor-confirm','walden-comp-exclusive','walden-stat-duplicate','walden-lower-level'])if(!lib[k])throw Error('missing condition '+k);
const REVIEW='walden-oda-sophia-list-tempo-bsba-review-2026-12-01';
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
const rows=[],skipped=[],used=new Set();
for(const [listCode,ace,target,code,title,token,extra=[]] of G){
 const c=byAlias(ace)||byAlias(listCode);if(!c||c.sourceCredits!==3){skipped.push(ace);continue;}if(used.has(c.code))throw Error('Sophia course used twice '+c.code);used.add(c.code);
 const r=req.find(x=>x.id===target);if(!r)throw Error('No requirement '+target);
 const quote=rowQuote(listCode,token);
 const toUpper=code&&Number(code.match(/\d+/)[0])>=3000;
 const conds=['walden-official-evaluation','walden-advisor-confirm','walden-tempo-confirm',...extra,...(toUpper||r.upper?['walden-lower-level']:[])];
 const credits=5;
 rows.push({id:`walden-tempo-oda-${c.code.toLowerCase()}`,status:'published',provider:'Sophia',code:c.code,credits,creditSystem:'quarter',sourceIds:[ODA],evidence:'conditional',evidenceType:'official-receiving-school-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[quote],scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId:target}},
  ...(code?{receivingCode:code}:{}),receivingTitle:title,
  ...(code?{}:{mappingEvidence:{schoolName:school.name,publisher:school.name,provider:'Sophia',providerCourseCode:c.code,receivingCategory:title,credits,creditSystem:'quarter',sourceIds:[ODA],claimOrigin:'receiving-school-published',scope:'Walden’s Office of Degree Acceleration Sophia list (“the official list of courses that will transfer”) names this receiving category for the Sophia course.'}}),
  extra:{...(code?{}:{allocationType:'general-category',receivingCategory:title,categoryPlacementReviewed:true,categoryPlacementReviewId:REVIEW,receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
   degreePlacementEvidence:{modelId:program.modelId,schoolName:school.name,programName:program.title,catalogYear:'2025-2026',modality:'online',requirementId:target,receivingCategory:title,credits,actualAllocatedCredits:credits,creditSystem:'quarter',placementType:'general-category',sourceIds:[TGE,ODA],scope:'The Tempo general-education areas apply to this program; Walden’s Sophia list places the course in the named category. A Sophia course is placed in one requirement only.'}}),
   upper:false,receivingClassification:'Lower level (as counted in this plan)',sophiaListCode:listCode,modality:'Tempo Learning®',placementBasis:code?`Walden’s Sophia list names ${code} for this Sophia course.`:`Walden’s Sophia list names “${title}” for this Sophia course.`}});}
eq.equivalencies.push(...rows);
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,listRows:rows.length,skipped}));
