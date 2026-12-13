/**
 * Adds Walden University's Tempo Learning® (competency-based, subscription) BS in Criminal Justice, Crime and Criminal
 * Investigation concentration (coverage gap fill, 2026-12-01). The February 2026 catalog lists one Tempo concentration.
 * Ledger: Walden University Catalog 2025-2026 (February 2026) PDF pp. 1256-1263 (Tempo Learning® Program), the current online
 * Tempo general-education page and its BS in Criminal Justice box. Transfer policy: Student Handbook BS in Criminal Justice box
 * (135 quarter-credit maximum, 45 credits at Walden). Pricing: Handbook Tempo Learning® Tuition and Program Fees pages.
 * Outside options: ONLY rows of Walden's Office of Degree Acceleration Sophia list that name a Walden course or
 * general-education area used in this ledger. Same conservative rules as the Tempo BSBA script: every Sophia row stays
 * conditional on Walden confirming it for Tempo, Sophia credit never counts toward the 60 upper-level credits, and
 * general-education category credit is not reused as elective credit. The format is an opportunity, not a predicted pace.
 * Run after add-walden-tempo-bsba-2026-12-01.mjs (it reuses the Tempo tuition, fee and general-education sources). Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='walden-university',kitDir=path.join(root,'content/pathway-kits',ID);
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const REVIEW='walden-oda-sophia-list-tempo-bscj-review-2026-12-01';
const eq=readOr('equivalencies.json',null);
// A later placement review can reuse a row ID. Stop before writing any legacy program data.
if(eq.equivalencies.some(row=>row.id.startsWith('walden-tempo-bscj-oda-')&&row.mappingReviewId!==REVIEW)){
 throw Error('This archived import has been superseded. Use the reviewed Walden kit with factory:refresh.');
}
const SLUG='bs-criminal-justice-tempo',CHECKED='2026-12-01',RECHECK='2027-03-01';
const TCAT='walden-catalog-2025-26-feb-2026-tempo-bscj',TGE='walden-catalog-web-tempo-general-education',TGEB='walden-catalog-web-tempo-bscj-general-education',
 TUIT='walden-handbook-tempo-tuition',FEES='walden-handbook-program-fees',HB='walden-handbook-bscj-transfer',HBALL='walden-handbook-transfer-maximum',ODA='walden-oda-sophia-list',SIGNUP='walden-oda-alternative-credit-sign-up';
const CAT_URL='https://academics.waldenu.edu/ld.php?content_id=84025776';
const CAT_EDITION='Walden University Catalog 2025-2026 (February 2026): “This document reflects the student catalog as of February 24, 2026.” Pages 1256-1263.';
const WEB_EDITION='Walden University online Student Catalog (current version), accessed 2026-12-01';
const HB_EDITION='Walden Student Handbook (web), accessed 2026-12-01';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// 1. Sources (URL, capture, edition, accessed, document hash, recheck-by).
const school=readOr('school.json',null);if(!school)throw Error('Walden kit missing');
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const newSources=[
 src(TCAT,'Walden University Catalog 2025-2026 (February 2026): BS in Criminal Justice, Tempo Learning® Program (Crime and Criminal Investigation)','54d571878757106b',['curriculum','policy'],CAT_EDITION),
 src(TGEB,'Walden University online catalog: Tempo Learning® BS in Criminal Justice required general-education courses','81301e5f1af4d5e6',['curriculum'],WEB_EDITION),
 src(HB,'Walden University Student Handbook: BS in Criminal Justice transfer of credit','3ee605a4eea38686',['policy'],HB_EDITION)];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
for(const id of [TGE,TUIT,FEES,HBALL,ODA,SIGNUP])if(!school.sources.some(s=>s.id===id))throw Error('Missing existing source '+id);
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

// 2. Courses named in the Tempo ledger (5 quarter credits unless stated).
const topt=(code,title,{credits=5,star=false,src=TGE}={})=>({code,title,credits,upper:Number(code.match(/\d+/)[0])>=3000,sourceIds:[src],quote:must(src,`${code} - ${title}${star?'*':''} (${credits} credits)`)});
const copt=(code,title,{credits=5,star=true}={})=>topt(code,title,{credits,star,src:TCAT});
const strip=o=>o.map(({quote,...x})=>x),oq=o=>o.map(x=>x.quote);
const q={
 total:must(TCAT,'180 total quarter credits'),genTotal:must(TCAT,'General education courses (45 credits)'),core:must(TCAT,'Core competencies (45 credits)'),
 conc:must(TCAT,'Concentration courses (20 credits)'),concName:must(TCAT,'Concentration in Crime and Criminal Investigation'),
 electives:must(TCAT,'Elective competencies (65 credits)'),electiveChoose:must(TCAT,'Choose 13 courses from General Education, BS in Criminal Justice, or other Walden bachelor’s degree programs. Elective credits should total 65 to meet the program requirements.'),
 elective10:must(TCAT,'At least 10 credits must be at the 3000, 4000, or 5000 level.'),capstone:must(TCAT,'Capstone competencies (5 credits)'),
 capCourse:must(TCAT,'CRJS 4160 - Capstone: Ethics and Diversity in Criminal Justice (5 credits)'),
 cbe:must(TCAT,'Students progress through the Tempo Learning® model by successfully passing competency assessments.'),
 same:must(TCAT,'Students earn the same Walden degree whether they choose the course-based or the competencybased modality.'),
 catUpper:must(TCAT,'A minimum of 60 quarter credits must be completed at the 3000 or 4000 level in order to meet program requirements.'),
 geMin:must(TGE,'( Minimum of 45 credits total )'),upper60:must(TGE,'A minimum of 60 quarter credits* must be completed at the 3000 or 4000 level in order to meet program requirements.'),
 tempoOnly:must(TGE,'Only Tempo® students may enroll in Tempo® courses, which means they must be enrolled in a Tempo® program'),
 comm:must(TGE,'( Minimum of two courses; ENGL 1015S is required )'),two:must(TGE,'( Minimum of two courses )'),
 mathReq:must(TGEB,'MATH 1030 - College Math* (5 credits)'),
 maxHB:must(HB,'A maximum of 135 quarter credits may be transferred.'),resHB:must(HB,'Students must earn at least 45 credits at Walden.'),
 noTransfer:must(HB,'No transfer of credit is accepted for : HMNT 1001, HMNT 1002, CRJS 4150, and CRJS 4925.'),
 maxAll:must(HBALL,'Undergraduate Students : A maximum of 135 quarter credits may be transferred into a Walden program.'),
 virginia:must(HBALL,'Students that reside in Virginia must fulfill a minimum requirement of 55 credits through Walden University to receive a Walden BS degree.'),
 signupMax:must(SIGNUP,'Please note: the maximum allowable transfer of credit into an undergraduate program is 135 quarter credits.'),
 official:must(ODA,'Please use the course list here on this Office of Degree Acceleration webpage for the official list of courses that will transfer.'),
 onlyList:must(SIGNUP,'Only the equivalent courses listed on the Office of Degree Acceleration website should be used when determining which alternative credit courses to take.'),
 advisor:must(SIGNUP,'Your advisor or coach will confirm the exact course name at Straighterline or Sophia and the Equivalent Walden Course Name.'),
 subscription:must(TUIT,'Walden\'s Tempo Learning® programs follow a subscription-based pricing format. Students are billed a flat-rate for each 3-month subscription term.'),
 noPerCredit:must(TUIT,'Walden University does not use a cost per credit hour calculation in the Tempo program to determine tuition charges.'),
 feeNow:must(FEES,'Program fee effective before March 1, 2027 $185 per Subscription Period Program Fee'),
 feeLater:must(FEES,'Program fee effective on or after March 1, 2027 $190 per Subscription Period Program Fee')};
// The BSCJ rate block: confirm the $2,900 line sits under the BS in Criminal Justice heading.
{const t=capText(TUIT),i=t.indexOf(norm('BS in Criminal Justice Tuition rates effective on or after March 1, 2027'));if(i<0||t.slice(i,i+220).indexOf('$2,900 per 3-month subscription period')<0)throw Error('BSCJ Tempo rate not found under its heading');}
const rateBlock=must(TUIT,'BS in Criminal Justice Tuition rates effective on or after March 1, 2027 $3,000 per 3-Month Subscription Period Tuition rates effective before March 1, 2027 $2,900 per 3-Month Subscription Period');
const levelNote='Sophia credit is not counted toward Walden’s 60 upper-level (3000/4000) credits in this plan, even where Walden’s list names a 3000-level course; ask Walden whether it counts.';
const tempoNote='Walden’s Sophia list is shared by course-based and Tempo Learning® programs; confirm with your Tempo academic coach that each Sophia course applies to the named Tempo competency course before enrolling.';

const req=[];
const gen=r=>req.push({category:'general',group:'general-education',upper:false,institutionalOnly:false,...r});
const ENGL=topt('ENGL 1015S','English Composition'),MATH=topt('MATH 1030','College Math',{star:true,src:TGEB});
const q2={electiveTransfer:must(TCAT,'Students may also be eligible to transfer previous credit to meet their elective requirements.')};
gen({id:'engl-1015s',code:'ENGL 1015S',title:'English Composition (Tempo Learning®)',credits:5,subgroup:'communication',areaRequirement:true,sourceIds:[TGE],quotes:[q.comm,ENGL.quote],notes:'Required Communication course for Tempo Learning® programs (the general-education page says ENGL 1015S is required).'});
const comm2=[topt('COMM 1008','Communicating Within and Across Cultures'),topt('COMM 4001','Intercultural Communication'),topt('ENGL 2002','Professional Writing for Successful Communication',{star:true})];
gen({id:'gen-communication-2',title:'Written and Oral Communications · second course',credits:5,subgroup:'communication',areaRequirement:true,selectionRequired:true,sourceIds:[TGE,ODA],quotes:[q.comm,...oq(comm2)],institutionOptions:strip(comm2),notes:'The Tempo general-education page requires at least two Written and Oral Communications courses, one of them ENGL 1015S.'});
const hum=[topt('HMNT 3001C','Modern Popular Culture'),topt('PHIL 1001S','Introduction to Philosophy'),topt('PHIL 2001C','Ethics'),topt('RELG 2001','World Religions')];
[0,1].forEach(i=>gen({id:`gen-humanities-${i+1}`,title:`Humanities · course ${i+1} of 2`,credits:5,subgroup:'humanities',areaRequirement:true,selectionRequired:true,allocationOf:'gen-humanities',sourceIds:[TGE,ODA],quotes:[q.two,...oq(hum.filter((_,j)=>j%2===i))],institutionOptions:strip(hum.filter((_,j)=>j%2===i)),notes:'At least two Humanities courses.'}));
gen({id:'math-1030',code:'MATH 1030',title:'College Math',credits:5,subgroup:'mathematics-natural-sciences',areaRequirement:true,sourceIds:[TGE,TGEB],quotes:[q.two,q.mathReq],notes:'Required Mathematics/Natural Sciences course for the Tempo BS in Criminal Justice.'});
const sci=[topt('BIOL 1001','Introduction to Biology'),topt('BIOL 3020','Essentials of Human Anatomy and Physiology'),topt('STAT 3001','Statistical Methods and Applications')];
gen({id:'gen-math-science-2',title:'Mathematics/Natural Sciences · second course',credits:5,subgroup:'mathematics-natural-sciences',areaRequirement:true,selectionRequired:true,sourceIds:[TGE,ODA],quotes:[q.two,...oq(sci)],institutionOptions:strip(sci),
 notes:'At least two Mathematics/Natural Sciences courses. '+levelNote});
const soc=[topt('ANTH 3001C','Contemporary Indigenous Cultures'),topt('POLI 1001','American Government'),topt('SOCI 1001S','Introduction to Sociology'),topt('SOCI 4080C','Social Movements: Opportunities to Create Positive Social Change')];
[0,1].forEach(i=>gen({id:`gen-social-science-${i+1}`,title:`Social Sciences · course ${i+1} of 2`,credits:5,subgroup:'social-sciences',areaRequirement:true,selectionRequired:true,allocationOf:'gen-social-science',sourceIds:[TGE,ODA],quotes:[q.two,...oq(soc.filter((_,j)=>j%2===i))],institutionOptions:strip(soc.filter((_,j)=>j%2===i)),
 notes:'At least two Social Sciences courses.'}));
const geMore=[topt('COMM 3002','Persuasion and Negotiation'),topt('BUSI 3002','Ethical Leadership'),topt('BUSI 3005','Critical Thinking')];
gen({id:'gen-additional-1',title:'Additional general education (any area)',credits:5,subgroup:'additional-general-education',selectionRequired:true,sourceIds:[TCAT,TGE,ODA],quotes:[q.genTotal,q.geMin,...oq(geMore)],institutionOptions:strip(geMore),
 notes:'Eight area courses total 40 credits; one more 5-credit general-education course brings the total to the required 45.'});
// Core competencies (45) and the Crime and Criminal Investigation concentration (20).
const core=[['CRJS 1001','Contemporary Criminal Justice Systems'],['CRJS 2001','Criminology and Social Control'],['CRJS 2002','Juvenile Delinquency and Justice'],['CRJS 2003','Criminal Law'],['CRJS 3001','Corrections'],['CRJS 3002','Courts and Judicial Process'],['CRJS 3003','Law Enforcement'],['CRJS 3004','Data Analysis for Criminal Justice Professionals'],['CRJS 4203','Introduction to Victimology']];
const conc=[['CRJS 4101','Criminal Evidence and Investigation'],['CRJS 4102','The Criminal Mind'],['CRJS 4103','Drugs, Gangs, and Organized Crime'],['CRJS 4301','Terrorism']];
const idOf=c=>c.toLowerCase().replace(/\s+/g,'-');
for(const [list,sub,quote] of [[core,'core',q.core],[conc,'concentration',q.conc]])for(const [code,title] of list){const o=copt(code,title);
 const r={id:idOf(code),code,title,credits:5,category:'major',group:'major',subgroup:sub,upper:o.upper,institutionalOnly:false,sourceIds:[TCAT],quotes:[quote,...(sub==='concentration'?[q.concName]:[]),o.quote,q.cbe]};
 if(o.upper)r.notes=levelNote;req.push(r);}
// Electives (65): 13 courses, at least 10 credits at the 3000 level or higher.
const upOpts=[[topt('COMM 3002','Persuasion and Negotiation'),topt('BUSI 3003','Dynamics of Change'),topt('BUSI 3005','Critical Thinking')],[topt('COMM 4001','Intercultural Communication'),topt('HMNT 3001C','Modern Popular Culture'),topt('SOCI 4080C','Social Movements: Opportunities to Create Positive Social Change')]];
upOpts.forEach((o,i)=>req.push({id:`electives-upper-${i+1}`,title:`Elective at the 3000 level or higher · course ${i+1} of 2`,credits:5,category:'electives',group:'electives',subgroup:'electives-upper',upper:true,institutionalOnly:false,selectionRequired:true,allocationOf:'electives-upper',sourceIds:[TCAT,TGE],
 quotes:[q.electives,q.elective10,q.electiveChoose,...oq(o)],institutionOptions:strip(o),notes:'At least 10 of the 65 elective credits must be at the 3000, 4000 or 5000 level. Walden Tempo courses at that level are listed as a baseline; any eligible upper-level Walden course can replace them. '+levelNote}));
const low=[topt('PHIL 1001S','Introduction to Philosophy'),topt('PHIL 2001C','Ethics'),topt('RELG 2001','World Religions'),topt('BIOL 1001','Introduction to Biology'),topt('POLI 1001','American Government'),topt('SOCI 1001S','Introduction to Sociology'),topt('COMM 1008','Communicating Within and Across Cultures'),topt('ENGL 2002','Professional Writing for Successful Communication',{star:true}),topt('BUSI 1002','Introduction to Management'),topt('BUSI 2001','Business Law'),topt('ECON 1002','Microeconomics')];
low.forEach((o,i)=>req.push({id:`electives-${i+1}`,title:`Elective in any area · course ${i+1} of 11`,credits:5,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'electives',sourceIds:[TCAT,TGE],
 quotes:[q.electives,q.electiveChoose,q2.electiveTransfer,o.quote],institutionOptions:strip([o]),notes:'The remaining 55 elective credits may be at any level. Outside options here are only Sophia courses Walden’s list equates to a named Walden course; general-education category credit is not reused as elective credit in this plan.'}));
req.push({id:'crjs-4160',code:'CRJS 4160',title:'Capstone: Ethics and Diversity in Criminal Justice',credits:5,category:'major',group:'major',subgroup:'capstone',upper:true,institutionalOnly:false,sourceIds:[TCAT],quotes:[q.capstone,q.capCourse],notes:'Capstone competency, planned last. No outside course is listed for it.'});
{const cap=req.find(r=>r.id==='crjs-4160');cap.prerequisites=req.filter(r=>r.category==='major'&&r.id!=='crjs-4160').map(r=>r.id);cap.prerequisiteSourceIds=[TCAT];cap.prerequisiteNotes='Planned last, after the core and concentration competencies (the catalog lists it as the Capstone Competency).';}
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==180)throw Error('Ledger totals '+total);
if(req.filter(r=>r.group==='general-education').reduce((n,r)=>n+r.credits,0)!==45)throw Error('gen ed != 45');
if(req.filter(r=>r.subgroup==='core').reduce((n,r)=>n+r.credits,0)!==45)throw Error('core != 45');
if(req.filter(r=>r.subgroup==='concentration').reduce((n,r)=>n+r.credits,0)!==20)throw Error('conc != 20');
if(req.filter(r=>r.group==='electives').reduce((n,r)=>n+r.credits,0)!==65)throw Error('electives != 65');
if(req.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0)<60)throw Error('upper < 60');
if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id');

// 3. Policies, pricing, pace (opportunity only) and model fields.
const mf={
 catalogYear:'2025-2026',
 catalogIdentity:{kind:'reviewed-current-catalog',label:'Walden University Catalog 2025-2026 (February 2026), Tempo Learning® Curriculum',sourceUrl:CAT_URL,checkedOn:CHECKED},
 defaultProviders:['Sophia'],
 institutionMinCredits:45,upperMinCredits:60,majorMinInstitutionCredits:0,
 upperGroupMinimums:[{groups:['electives','electives-upper'],credits:10}],
 policyEvidence:{
  externalMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB,HBALL],quotes:[q.maxHB,q.maxAll],scope:'Up to 135 of 180 quarter credits in transfer (Virginia residents: at least 55 credits at Walden). The handbook entry is for the BS in Criminal Justice and does not distinguish modality.'},
  institutionMinCredits:{value:45,creditSystem:'quarter',sourceIds:[HB],quotes:[q.resHB],scope:'At least 45 quarter credits at Walden.'},
  upperMinCredits:{value:60,creditSystem:'quarter',sourceIds:[TGE,TCAT],quotes:[q.upper60,q.catUpper,q.elective10],scope:'60 quarter credits at the 3000/4000 level, including at least 10 elective credits at the 3000, 4000 or 5000 level. Sophia credit is not counted toward them in this plan.'},
  alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,scope:'Walden’s alternative-credit sign-up page applies the same 135-quarter-credit undergraduate maximum; no separate limit for Sophia or other alternative credit is published.'}},
 pricing:{model:'subscription',amount:2900,currency:'USD',period:'3 months',
  fees:[{id:'program-fee',label:'Program fee',amount:185,per:'subscription period',currency:'USD'}],
  sourceIds:[TUIT,FEES],sourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',checkedOn:CHECKED,quotes:[q.subscription,rateBlock,q.noPerCredit,q.feeNow,q.feeLater],
  notes:['$2,900 per 3-month subscription period is the published Tempo BS in Criminal Justice tuition before March 1, 2027, plus a $185 program fee each subscription period. The handbook lists $3,000 and a $190 fee on or after March 1, 2027.','The number of paid subscription periods is the student’s own scenario input; Walden does not price Tempo per credit.'],
  exclusions:['Books, resources and any other fees not named on the handbook pages are not included.','Outside-provider subscriptions are estimated separately.','Scholarships and employer aid are not applied.']},
 paceModel:'competency-subscription',learningFormat:'Tempo Learning®',competencyBased:true,selfPaced:true,
 pacePolicy:{subscriptionMonths:3,sourceIds:[TUIT,TCAT],basis:'Self-paced, competency-based Tempo Learning® progression billed in 3-month subscription periods. This is a format opportunity: Walden publishes no completion time, and the number of subscription periods depends on the student.'},
 paceSourceUrl:'https://academics.waldenu.edu/handbook/tuition/tempo',
 policySourceIds:[TCAT,TGE,HB,HBALL,SIGNUP],
 coverage:'complete',completeExecutablePathway:false,
 coverageLabel:'Complete 180-quarter-credit Tempo Learning® BS in Criminal Justice (Crime and Criminal Investigation) ledger from the Walden 2025-2026 catalog (February 2026) and the current Tempo general-education page, with outside options only from Walden’s Office of Degree Acceleration Sophia list.',
 curriculumSections:[
  {id:'general-education',title:'General Education courses (45 credits)',parentId:'general',requirementIds:req.filter(r=>r.group==='general-education').map(r=>r.id),sourceId:TGE},
  {id:'core',title:'Core Competencies (45 credits)',parentId:'major',requirementIds:core.map(([c])=>idOf(c)),sourceId:TCAT},
  {id:'concentration',title:'Concentration Competencies: Crime and Criminal Investigation (20 credits)',parentId:'major',requirementIds:conc.map(([c])=>idOf(c)),sourceId:TCAT},
  {id:'electives',title:'Elective Competencies (65 credits)',parentId:'elective',requirementIds:req.filter(r=>r.group==='electives').map(r=>r.id),sourceId:TCAT},
  {id:'capstone-competency',title:'Capstone Competencies (5 credits)',parentId:'major',requirementIds:['crjs-4160'],sourceId:TCAT}],
 rulesNotes:[
  'Credit units are quarter credits throughout. Walden’s Sophia list awards 5 quarter credits for a course it equates to a 5-credit Walden course; its 4.5-credit “Lower Level Elective Only” rows are not used.',
  'Tempo Learning® is competency-based: students progress by passing competency assessments, and the degree is the same Walden degree as the course-based program. The self-paced format is an opportunity, not a predicted completion time.',
  'Outside options come only from Walden’s Office of Degree Acceleration Sophia list, which Walden calls “the official list of courses that will transfer”, including rows Walden marks for Tempo students only. '+tempoNote,
  levelNote,
  'The February 2026 catalog lists one Tempo Learning® concentration for this degree, Crime and Criminal Investigation; that is the concentration modeled here.',
  'Walden’s handbook lists HMNT 1001, HMNT 1002, CRJS 4150 and CRJS 4925 as courses with no transfer credit. None of them is in this Tempo ledger; the Tempo capstone CRJS 4160 has no outside option in this plan.',
  'General-education category credit from Sophia is applied only to general-education requirements here, not reused as elective credit.',
  'Virginia residents must complete at least 55 credits through Walden (not modeled).',
  'Cost is an estimate: $2,900 per 3-month subscription period plus the $185 program fee each period, times the number of periods you enter. Rates rise to $3,000 and $190 on or after March 1, 2027. Books and aid are not included.'],
 unresolved:[],
 policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[SIGNUP,HB],quotes:[q.signupMax,q.maxHB],checkedOn:CHECKED,message:'Walden publishes one undergraduate transfer maximum, “135 quarter credits”, which its alternative-credit page applies to Sophia and other providers. No separate alternative-credit limit is published.'}]};
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:`curriculum-${ID}-${SLUG}`,routeIds:[`${ID}-${SLUG}`],title:'BS in Criminal Justice (Tempo Learning®)',level:'bachelor',catalog:'Walden University Catalog 2025-2026 (February 2026)',totalCredits:180,
 review:{status:'reviewed',reviewer:'Grok Bot (coverage gap fill)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[HB],quotes:[q.maxHB]}},
 quotes:[q.total,q.genTotal,q.core,q.conc,q.electives,q.capstone,q.upper60,q.tempoOnly,q.same,q.official,q.onlyList,q.advisor,q.subscription],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. School route.
school.checkedOn=CHECKED;
school.programOrder??=[];if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
school.routes??=[];
const route={id:`${ID}-${SLUG}`,title:'BS in Criminal Justice (Tempo Learning®)',school:'Walden University',schoolId:ID,level:'bachelor',modalities:['online'],field:'criminal-justice',fields:['criminal-justice'],goals:['any-degree','career-growth','change-career'],paceModel:'competency-subscription',learningFormat:'Tempo Learning®',url:CAT_URL,sourceId:TCAT,degreeUnits:180,degreeCredits:180,creditUnit:'quarter',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}

// 5. Equivalencies from Walden's ODA Sophia list, scoped to this program.
const lines=fs.readFileSync(path.join(root,school.sources.find(x=>x.id===ODA).capture),'utf8').split('\n');
function rowQuote(code,token,from=0){const i=lines.findIndex((l,k)=>k>=from&&l.includes('('+code+')'));if(i<0)throw Error('List row not found '+code);
 let text='';for(let k=i;k<Math.min(i+8,lines.length);k++){text=(text+' '+lines[k]).trim();if(norm(text).includes(norm(token))){const end=lines.slice(k+1,k+5).findIndex(l=>/^\d+(\.\d+)?$/.test(l.trim()));const tail=end>=0?lines.slice(k+1,k+2+end).join(' '):'';return must(ODA,(text+' '+tail).trim());}}throw Error(`List row ${code} lacks ${token}`);}
const provider=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers/sophia.json'),'utf8'));
const byAlias=c=>provider.courses.find(x=>x.code===c||(x.codeAliases||[]).includes(c)||x.providerCourseCode===c);
// [listCode, sophiaCode, requirementId, receivingCode|null, receivingTitle, quoteToken, extraConditions]
const G=[
 ['ENG1001','SOPH-0015','engl-1015s','ENGL 1015S','Composition for College: Principles of Reading and Writing','ENGL 1015S: Composition for College: Principles of Reading and Writing (for Tempo programs only)',['walden-comp-exclusive']],
 ['ENG1020','SOPH-0049','gen-communication-2','ENGL 2002','Professional Writing for Successful Communication','ENGL 2002: Professional Writing for Successful Communication'],
 ['MATH1020','SOPH-0055','math-1030','MATH 1030','College Math','MATH 1030: College Math'],
 ['SCIE1005','SOPH-0016','gen-math-science-2',null,'Math and Natural Sciences General Education (MNTR)','Math and Natural Sciences general Education (MNTR)'],
 ['PHIL1002','SOPH-0020','gen-humanities-1','PHIL 2001C','Ethics','PHIL 2001C: Ethics'],
 ['REL1001','SOPH-0008','gen-humanities-2',null,'Arts and Humanities General Education (AHTR)','Arts and Humanities General Education (AHTR)'],
 ['SOCI1010','SOPH-0051','gen-social-science-1','SOCI 1001','Introduction to Sociology','SOCI 1001: Introduction to Sociology'],
 ['HIST1020','SOPH-0071','gen-social-science-2','POLI 1001','American Government and Politics','POLI 1001: American Government and Politics'],
 ['PSY1010','SOPH-0048','gen-additional-1',null,'Social and Behavioral Sciences General Education (SBTR)','Social and Behavioral Sciences General Education (SBTR)'],
 ['CRIM1001','SOPH-0090','crjs-1001','CRJS 1001','Contemporary Criminal Justice Systems','CRJS 1001: Contemporary Criminal Justice Systems'],
 ['BUSI1013','SOPH-0054','electives-1','BUSI 1002','Introduction to Management','*For TEMPO-based students only'],
 ['BUSI1050','SOPH-0032','electives-2','BUSI 2001','Business Law','BUSI 2001: Business Law'],
 ['ECON1002','SOPH-0011','electives-3','ECON 1002','Microeconomics','ECON 1002: Microeconomics'],
 ['BUSI1010','SOPH-0010','electives-4','ACCT 1004S','Fundamentals of Accounting','ACCT 1004S: Fundamentals of Accounting'],
 ['BUSI1011','SOPH-0079','electives-5','ACCT 2002','Managerial Accounting - Introduction to Financial Planning and Analysis','ACCT 2002: Managerial Accounting'],
 ['CS1001','SOPH-0023','electives-6','ITEC 1010','IT Infrastructure','ITEC 1010: IT Infrastructure'],
 ['CS1101','SOPH-0062','electives-7','ITEC 1030','Introduction to Programming','ITEC 1030: Introduction to Programming'],
 ['HLTH1020','SOPH-0078','electives-8','PSYC 2002','Human Development: Childhood and Adolescence','PSYC 2002 - Human Development: Childhood and Adolescence'],
 ['HIST1001','SOPH-0022','electives-9','HIST 2050C','US History Through the Lens of Social Change','HIST 2050C: US History Through the Lens of Social Change'],
 ['STAT1001','SOPH-0005','electives-10','STAT 2002','Business Statistics','STAT 2002: Business Statistics (TEMPO only)',['walden-stat-duplicate']]];
const lib=eq.conditionLibrary??={};
if(!lib['walden-tempo-confirm'])Object.assign(lib,{
 'walden-tempo-confirm':'Walden’s Sophia list is shared by course-based and Tempo Learning® programs; confirm with your Tempo academic coach that the Sophia course applies to this Tempo competency course.',
 'walden-tempo-acct-variant':'Walden’s list names ACCT 1004S Fundamentals of Accounting; confirm that it satisfies the Tempo core competency course ACCT 1004.'});
for(const k of ['walden-official-evaluation','walden-advisor-confirm','walden-comp-exclusive','walden-stat-duplicate','walden-lower-level'])if(!lib[k])throw Error('missing condition '+k);
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
const rows=[],skipped=[],used=new Set();
for(const [listCode,ace,target,code,title,token,extra=[]] of G){
 const c=byAlias(ace)||byAlias(listCode);if(!c||c.sourceCredits!==3){skipped.push(ace);continue;}if(used.has(c.code))throw Error('Sophia course used twice '+c.code);used.add(c.code);
 const r=req.find(x=>x.id===target);if(!r)throw Error('No requirement '+target);
 const quote=rowQuote(listCode,token);
 const toUpper=code&&Number(code.match(/\d+/)[0])>=3000;
 const conds=['walden-official-evaluation','walden-advisor-confirm','walden-tempo-confirm',...extra,...(toUpper||r.upper?['walden-lower-level']:[])];
 const credits=5;
 rows.push({id:`walden-tempo-bscj-oda-${c.code.toLowerCase()}`,status:'published',provider:'Sophia',code:c.code,credits,creditSystem:'quarter',sourceIds:[ODA],evidence:'conditional',evidenceType:'official-receiving-school-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[quote],scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId:target}},
  ...(code?{receivingCode:code}:{}),receivingTitle:title,
  ...(code?{}:{mappingEvidence:{schoolName:school.name,publisher:school.name,provider:'Sophia',providerCourseCode:c.code,receivingCategory:title,credits,creditSystem:'quarter',sourceIds:[ODA],claimOrigin:'receiving-school-published',scope:'Walden’s Office of Degree Acceleration Sophia list (“the official list of courses that will transfer”) names this receiving category for the Sophia course.'}}),
  extra:{...(code?{}:{allocationType:'general-category',receivingCategory:title,categoryPlacementReviewed:true,categoryPlacementReviewId:REVIEW,receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
   degreePlacementEvidence:{modelId:program.modelId,schoolName:school.name,programName:program.title,catalogYear:'2025-2026',modality:'online',requirementId:target,receivingCategory:title,credits,actualAllocatedCredits:credits,creditSystem:'quarter',placementType:'general-category',sourceIds:[TGE,ODA],scope:'The Tempo general-education areas apply to this program; Walden’s Sophia list places the course in the named category. A Sophia course is placed in one requirement only.'}}),
   upper:false,receivingClassification:'Lower level (as counted in this plan)',sophiaListCode:listCode,modality:'Tempo Learning®',placementBasis:code?`Walden’s Sophia list names ${code} for this Sophia course.`:`Walden’s Sophia list names “${title}” for this Sophia course.`}});}
eq.equivalencies.push(...rows);
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,listRows:rows.length,skipped}));
