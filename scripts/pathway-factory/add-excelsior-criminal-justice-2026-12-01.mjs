/**
 * Adds Excelsior's Bachelor of Science in Criminal Justice (No Concentration) to the Excelsior kit (research round 2,
 * 2026-12-01). The ledger is taken from the November 2026 catalog (pp. 78-80) and Excelsior's own BS Criminal Justice
 * transfer guide; outside options reuse ONLY rows that Excelsior's published Sophia, Study.com and StraighterLine
 * equivalency guides already equate to the same Excelsior course or requirement in the reviewed sibling programs.
 * No new provider placement is inferred. Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const kitDir=path.join(root,'content/pathway-kits/excelsior');
const read=f=>JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8'));
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const clone=v=>JSON.parse(JSON.stringify(v));
const SLUG='bs-criminal-justice-no-concentration',CAT='excelsior-catalog-2026-11',GUIDE='excelsior-transfer-guide-bs-criminal-justice',PAGE='excelsior-program-bs-criminal-justice',CHECKED='2026-12-01';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
const school=read('school.json');
const captureOf=id=>{const s=school.sources.find(x=>x.id===id);return s&&norm(fs.readFileSync(path.join(root,s.capture),'utf8'));};

// 1. Sources: the program page and the program transfer guide (catalog, partner guides and policies are already in the kit).
const newSources=[
 {id:GUIDE,title:'Excelsior BS in Criminal Justice transfer guide (requirement areas and Excelsior-only courses)',url:'https://www.excelsior.edu/transfer-guide/bachelor-of-science-in-criminal-justice/',capture:'content/source-captures/73c74f923de48067.txt',kind:'university',roles:['curriculum'],checked:CHECKED},
 {id:PAGE,title:'Excelsior BS in Criminal Justice program page (transfer ceiling and degree totals)',url:'https://www.excelsior.edu/program/bachelor-of-science-in-criminal-justice/',capture:'content/source-captures/feae42484bf99f39.txt',kind:'university',roles:['policy','curriculum'],checked:CHECKED}];
for(const s of newSources){const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.splice(school.sources.findIndex(x=>x.id==='excelsior-sophia-equivalency-2025-03'),0,s);}
if(!school.programOrder.includes(SLUG))school.programOrder.push(SLUG);
const route={id:'excelsior-'+SLUG,parentId:'excelsior-bs-criminal-justice',title:'Bachelor of Science in Criminal Justice (No Concentration)',school:'Excelsior University',schoolId:'excelsior',level:'bachelor',modalities:['online'],field:'criminal-justice',fields:['criminal-justice'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:'https://www.excelsior.edu/program/bachelor-of-science-in-criminal-justice/',sourceId:CAT,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
{const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
write('school.json',school);
const cat=captureOf(CAT),guide=captureOf(GUIDE),page=captureOf(PAGE);
const has=(id,text)=>({[CAT]:cat,[GUIDE]:guide,[PAGE]:page}[id]??captureOf(id)).includes(norm(text));
const must=(id,text)=>{if(!has(id,text))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

// 2. Requirements. Shared general-education rows are copied from the reviewed Psychology ledger; quotes from the
// Psychology guide are replaced by the matching Criminal Justice guide quote or dropped. Every quote is re-checked.
const psy=read('programs/bs-psychology.json'),bus=read('programs/bs-business-no-concentration.json');
const P=Object.fromEntries(psy.requirements.map(r=>[r.id,r])),B=Object.fromEntries(bus.requirements.map(r=>[r.id,r]));
const guideRow={'inl-102':'Courses must be completed with Excelsior with a minimum grade of a C or higher. Course ID Course Title Requirements Credits INL 102 Information Literacy Complete within the first 13 of attempted credits','ind-101':'IND 101 Cornerstone A: Foundations Course must be completed with Excelsior University to meet the requirement.','eng-101a':'Written English ENG 101A Advanced Composition','eng-102a':'Written English ENG 102A Advanced Composition II','ind-203':'Ethics IND 203 Introduction to Professional Ethics','comm-125':'Humanities COMM 125 Public Speaking','psy-101':'Social Sciences / History PSY 101 Introduction to Psychology','soc-101':'Social Sciences / History SOC 101 Introduction to Sociology','mat-201':'Natural Sciences / Mathematics MAT 201 Statistics','mat-101':'Natural Sciences / Mathematics MAT 101 Mathematics for Everyday Life','ns-110':"Natural Sciences / Mathematics NS 110 Science in Today's World"};
function adapt(r,overrides={}){
 const x=clone(r);Object.assign(x,overrides);
 x.sourceIds=[...new Set(x.sourceIds.map(id=>id==='excelsior-transfer-guide-bs-psychology'||id==='excelsior-transfer-guide-bs-business'?GUIDE:id))];
 x.quotes=list(x.quotes).filter(q=>!/transfer-guide-bs-(psychology|business)/.test(q.sourceId)&&has(q.sourceId,q.text));
 if(guideRow[x.id])x.quotes.push(must(GUIDE,guideRow[x.id]));
 if(!x.quotes.some(q=>q.sourceId===CAT)&&x.code)x.quotes.unshift(must(CAT,`${x.code} ${x.title}`));
 return x;
}
function list(v){return Array.isArray(v)?v:[];}
const gen=(id,sub,extra={})=>adapt(P[id],{category:'general',group:'general-education',subgroup:sub,...extra});
const req=[
 adapt(P['inl-102']),
 adapt(P['ind-101']),
 gen('eng-101a','written-english'),gen('eng-102a','written-english'),gen('ind-203','ethics'),gen('comm-125','humanities'),
 gen('soc-101','social-sciences-history'),
 gen('psy-101','social-sciences-history',{notes:'Social Sciences/History distribution slot in this degree. Excelsior names PSY 101 as the recommended course; only outside courses Excelsior equates to PSY 101 are listed.'}),
 gen('ns-110','natural-sciences'),gen('mat-101','mathematics'),
 gen('mat-201','mathematics',{notes:'Statistics is a required topic in this degree’s general education (“This topic is required to meet the specified requirement”). Only outside courses Excelsior equates to MAT 201 are listed.'}),
];
const core=[['CJ 101','Introduction to Criminal Justice',false],['CJ 110','Introduction to Law Enforcement',false],['CJ 120','Introduction to Corrections',false],['CJ 228','Multicultural Issues in Criminal Justice',false],['CJ 265','Criminal Procedure and Evidence',false],['CJ 301','Juvenile Delinquency and Justice',true],['CJ 324','Criminology',true],['CJ 330','Judicial Process',true],['CJ 338','Criminal Justice Administration',true],['CJ 365','Police and the Community',true],['CJ 380','Ethics in Criminal Justice',true],['CJ 432','Drugs and Crime',true],['PSY 305','Research Methods',true]];
for(const [code,title,upper] of core)req.push({id:code.toLowerCase().replace(/\s+/g,'-'),code,title,credits:3,category:'major',group:'major-core',subgroup:'major-core',upper,institutionalOnly:false,minimumGrade:'C',minimumGradeSourceIds:[CAT],sourceIds:[CAT,GUIDE],quotes:[must(CAT,`${code} ${title} 3`)],notes:'Excelsior course in the major core. No Excelsior-published Sophia, Study.com or StraighterLine equivalency for this course is modeled yet, so it is planned as an Excelsior course.'});
req.push({id:'cj-498',code:'CJ 498',title:'Criminal Justice Capstone',credits:3,category:'major',group:'major-core',subgroup:'major-core',upper:true,institutionalOnly:true,minimumGrade:'C',minimumGradeSourceIds:[CAT],sourceIds:[CAT,GUIDE],notes:'Excelsior requires this course to be completed at Excelsior University.',quotes:[must(CAT,'CJ 498 Criminal Justice Capstone 3 This requirement must be completed at Excelsior University.'),must(GUIDE,'CJ 498 Criminal Justice Capstone Course must be completed with Excelsior University to meet the requirement.')]});
// Elective blocks reuse the reviewed Business bucket shapes (named Excelsior baseline courses with captured pages).
const bucket=(base,over)=>{const x=adapt(base,over);x.quotes=x.quotes.filter(q=>q.sourceId!==CAT);x.quotes.unshift(must(CAT,over._catQuote));delete x._catQuote;return x;};
req.push(bucket(B['no-concentration'],{_catQuote:'No Concentration (Optional) Students may choose to complete this option by applying 15 additional credits in any academic area.'}));
req.push(bucket(B['arts-sciences-electives'],{credits:3,_catQuote:'Arts and Science Electives Requirements: 3 credits Additional credits needed in liberal arts and sciences to fulfill the program requirements.',notes:'Liberal arts and sciences credit: humanities, social sciences, history, natural sciences or mathematics. Named Excelsior courses are listed as baseline choices; any eligible course in the stated area can replace them.'}));
req.push(bucket(B['arts-sciences-electives'],{id:'arts-sciences-electives-no-concentration',title:'Arts and Sciences credit within the electives (no concentration)',credits:6,_catQuote:'Elective Requirements: 29 credits Additional credits needed to fulfill the program requirements in any academic area.',notes:'Excelsior’s BS Criminal Justice transfer guide: “If no concentration is chosen, 6 credits in this area must be Arts and Sciences.” These 6 of the 29 elective credits are modeled as arts and sciences credit.'}));
req[req.length-1].quotes.push(must(GUIDE,'If no concentration is chosen, 6 credits in this area must be Arts and Sciences to fulfill this requirement.'));
req.push(bucket(B['upper-level-electives'],{title:'Upper-level electives (part of the 29 elective credits)',credits:3,_catQuote:'Elective Requirements: 29 credits Additional credits needed to fulfill the program requirements in any academic area.',notes:'Derived allocation, not a separately named catalog block: the named upper-level major courses total 27 credits, so 3 of the 29 elective credits are modeled at the upper level to meet the catalog’s 30-credit upper-level minimum.'}));
req[req.length-1].quotes.push(must(CAT,'Upper-Level Requirements: 30 credits'));
const el=bucket(P['electives'],{credits:18,_catQuote:'Elective Requirements: 29 credits Additional credits needed to fulfill the program requirements in any academic area.',notes:'The catalog lists 29 elective credits: 6 are modeled as arts and sciences credit (no-concentration rule), 3 at the upper level, 18 here and the last 2 as single-credit remainders so the ledger keeps every credit explicit. Named Excelsior courses are listed as baseline choices; any eligible course can replace them.'});
req.push(el);
for(const n of [1,2])req.push(bucket(P['electives-remainder-'+n],{_catQuote:'Elective Requirements: 29 credits Additional credits needed to fulfill the program requirements in any academic area.'}));
const total=req.reduce((n,r)=>n+r.credits,0);if(total!==120)throw Error('Ledger totals '+total);
const upper=req.filter(r=>r.upper).reduce((n,r)=>n+r.credits,0);if(upper<30)throw Error('Upper-level '+upper);
const ids=new Set(req.map(r=>r.id));if(ids.size!==req.length)throw Error('Duplicate requirement id');

// 3. Model fields: shared Excelsior policy evidence from the reviewed Psychology program, re-pointed at this program's sources.
const mf=clone(psy.modelFields);
const repoint=v=>JSON.parse(JSON.stringify(v).replaceAll('excelsior-program-bs-psychology',PAGE).replaceAll('excelsior-transfer-guide-bs-psychology',GUIDE));
Object.assign(mf,repoint({policyEvidence:mf.policyEvidence,policySourceIds:mf.policySourceIds,unresolved:mf.unresolved,policyReview:mf.policyReview}));
mf.coverageLabel='Complete 120-credit Bachelor of Science in Criminal Justice (No Concentration) ledger from the November 2026 catalog, with outside options from Excelsior’s published Sophia, Study.com and StraighterLine equivalency guides.';
mf.curriculumSections=[
 {id:'university',title:'University Requirement',parentId:'general',requirementIds:['inl-102'],sourceId:CAT},
 {id:'general-education',title:'General Education Requirements',parentId:'general',requirementIds:['ind-101','eng-101a','eng-102a','ind-203','comm-125','soc-101','psy-101','ns-110','mat-101','mat-201'],sourceId:CAT},
 {id:'major-core',title:'Major Core Requirements',parentId:'major',requirementIds:[...core.map(([c])=>c.toLowerCase().replace(/\s+/g,'-')),'cj-498'],sourceId:CAT},
 {id:'no-concentration',title:'No Concentration (Optional)',parentId:'elective',requirementIds:['no-concentration'],sourceId:CAT},
 {id:'arts-sciences-electives',title:'Arts and Science Electives',parentId:'elective',requirementIds:['arts-sciences-electives'],sourceId:CAT},
 {id:'electives',title:'Electives in any academic area',parentId:'elective',requirementIds:['arts-sciences-electives-no-concentration','upper-level-electives','electives','electives-remainder-1','electives-remainder-2'],sourceId:CAT}];
mf.rulesNotes=[...psy.modelFields.rulesNotes.filter(n=>!/distribution slots/i.test(n)),'Distribution slots for natural science and mathematics accept outside courses that Excelsior’s guide classifies in that area. Other general education slots list only outside courses that Excelsior equates to the named Excelsior course or required topic.','Major core criminal justice courses are planned as Excelsior courses until an Excelsior-published equivalency for each course is reviewed; this understates, not overstates, outside credit.','Concentration variants are not modeled: Excelsior states that non-collegiate credit does not apply to a declared concentration, so the No Concentration option is used.'];
const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:'curriculum-excelsior-'+SLUG,routeIds:['excelsior-'+SLUG],title:'Bachelor of Science in Criminal Justice (No Concentration)',level:'bachelor',catalog:psy.catalog,totalCredits:120,review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
 policies:{transferMaxCredits:{value:113,creditSystem:'semester',sourceIds:[PAGE],quotes:[must(PAGE,'Transfer up to 113 Credits')]}},
 quotes:[must(CAT,'Bachelor of Science in Criminal Justice Overview'),must(PAGE,'Transfer up to 113 Credits'),must(PAGE,'Electives (without concentration) 47 Credits'),must(CAT,'Students must receive a ‘C’ or better in courses to satisfy their general education requirements at Excelsior.')],
 modelFields:mf,requirements:req};
write(`programs/${SLUG}.json`,program);

// 4. Placements: a published equivalency row placed at requirement R in a reviewed sibling program is placed at the
// same requirement here only when R is the identical Excelsior requirement (same code or same elective bucket).
const eq=read('equivalencies.json');
const sameReq={'eng-101a':['bs-psychology'],'eng-102a':['bs-psychology'],'ind-203':['bs-psychology'],'comm-125':['bs-psychology'],'soc-101':['bs-psychology'],'psy-101':['bs-psychology'],'ns-110':['bs-psychology'],'mat-101':['bs-psychology'],'mat-201':['bs-psychology'],'electives':['bs-psychology'],'no-concentration':['bs-business-no-concentration'],'arts-sciences-electives':['bs-business-no-concentration'],'upper-level-electives':['bs-business-no-concentration']};
let placed=0;
for(const row of eq.equivalencies){delete row.placements?.[SLUG];row.scope.programs=row.scope.programs.filter(p=>p!==SLUG);}
for(const [reqId,from] of Object.entries(sameReq))for(const row of eq.equivalencies){
 if(row.status!=='published'||!row.placements||row.placements[SLUG])continue;
 if(from.some(p=>row.placements[p]?.requirementId===reqId)){row.placements[SLUG]={requirementId:reqId};if(!row.scope.programs.includes(SLUG))row.scope.programs.push(SLUG);placed++;}}
// Keep the kit's one-row-per-line layout so the diff shows only the placements that changed.
{const rows=eq.equivalencies;const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+rows.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({program:SLUG,requirements:req.length,credits:total,upper,placements:placed}));

// 5. Directory listing (parent route) and the existing Excelsior tuition-rate group.
{const file=path.join(root,'content/research/excelsior-programs.json');let raw=fs.readFileSync(file,'utf8');
 // Text-level edits keep this hand-formatted inventory's layout.
 if(!raw.includes('"excelsior-bs-criminal-justice-page"')){
  const srcAnchor=raw.indexOf('{"id": "excelsior-bs-liberal-arts-page"');const eol=raw.indexOf('\n',srcAnchor);
  raw=raw.slice(0,eol)+'\n        {"id": "excelsior-bs-criminal-justice-page", "title": "Excelsior Bachelor of Science in Criminal Justice program page", "url": "https://www.excelsior.edu/program/bachelor-of-science-in-criminal-justice/", "checkedOn": "'+CHECKED+'"},'+raw.slice(eol);
  const la=raw.indexOf('"id": "excelsior-bs-liberal-arts",');const close=raw.indexOf('\n        }',la)+'\n        }'.length;
  raw=raw.slice(0,close)+',\n        {\n          "id": "excelsior-bs-criminal-justice",\n          "title": "Bachelor of Science in Criminal Justice",\n          "level": "bachelor",\n          "modalities": ["online"],\n          "paceModel": "course-term",\n          "url": "https://www.excelsior.edu/program/bachelor-of-science-in-criminal-justice/",\n          "sourceId": "excelsior-bs-criminal-justice-page",\n          "degreeCredits": 120,\n          "creditUnit": "semester",\n          "notes": "Asynchronous online program with General, Homeland Security or No Concentration options. The program page states transfer up to 113 credits."\n        }'+raw.slice(close);
  raw=raw.replace('"degreeEntries": 3,','"degreeEntries": 4,').replace("Three bachelor's programs whose program page, transfer guide and November 2026 catalog section were captured: BS in Business, BS in Psychology and BS in Liberal Arts.","Four bachelor's programs whose program page, transfer guide and November 2026 catalog section were captured: BS in Business, BS in Psychology, BS in Liberal Arts and BS in Criminal Justice.").replace('Concentration-specific BS in Business and BS in Liberal Arts course maps','Concentration-specific BS in Business, BS in Liberal Arts and BS in Criminal Justice course maps');
  JSON.parse(raw);fs.writeFileSync(file,raw);}}
{const file=path.join(root,'content/estimates/plan-estimate-rates.json');const raw=fs.readFileSync(file,'utf8');const id='curriculum-excelsior-'+SLUG;
 if(!raw.includes(`"${id}"`)){const anchor='"curriculum-excelsior-bs-liberal-arts-no-concentration"';const at=raw.indexOf(anchor);if(at<0)throw Error('Excelsior rate group not found');
  const lineStart=raw.lastIndexOf('\n',at)+1,indent=raw.slice(lineStart,at);fs.writeFileSync(file,raw.slice(0,at+anchor.length)+',\n'+indent+`"${id}"`+raw.slice(at+anchor.length));}}
