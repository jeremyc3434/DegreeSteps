/**
 * Adds Franklin University and Capella University FlexPath bachelor plans (2026-12-29).
 * Ledgers come from captured official program pages and the October 2026 Capella catalog.
 * Sophia partner-page rows stay conditional. A 3-credit Sophia award is not treated as
 * completing a 4-credit Franklin course, and a 4.5-quarter Sophia award is not treated as
 * completing a 6-quarter Capella course. Capstones stay at the university.
 * Idempotent: re-running rewrites the same kit files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const CHECKED='2026-12-29';
const RECHECK='2027-03-29';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const readJ=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const writeJ=(f,v)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),JSON.stringify(v,null,2)+'\n');};
const captureText=cap=>fs.readFileSync(path.join(root,'content/source-captures/'+cap+'.txt'),'utf8');
const captureMeta=cap=>readJ('content/source-captures/'+cap+'.json');

function source(id,title,cap,roles,extra={}){
  const meta=captureMeta(cap);
  return {id,title,url:meta.url,capture:'content/source-captures/'+cap+'.txt',kind:extra.kind||'university',roles,checked:CHECKED,checkedOn:CHECKED,recheckBy:RECHECK,sha256:meta.sha256,sourceContentHash:'sha256:'+meta.sha256,...extra};
}
function quote(sourceId,cap,text){
  if(!norm(captureText(cap)).includes(norm(text)))throw Error('Quote not in '+cap+' ('+sourceId+'): '+text);
  return {sourceId,text};
}
function upsert(list,item){const i=list.findIndex(x=>x.id===item.id);if(i>=0)list[i]=item;else list.push(item);}
function copySophiaIdentitySources(school){
  const provider=readJ('content/pathway-kits/providers/sophia.json');
  const equivalencies=readJ('content/pathway-kits/franklin/equivalencies.json');
  const courses=new Map((provider.courses||[]).map(course=>[course.code,course]));
  const needed=new Set();
  for(const row of equivalencies.equivalencies||[])for(const id of courses.get(row.code)?.identitySourceIds||[])needed.add(id);
  const providerIds=new Set((provider.sources||[]).map(source=>source.id));
  school.sources=(school.sources||[]).filter(source=>!providerIds.has(source.id)||source.id==='franklin-sophia-partner-page');
  const have=new Set(school.sources.map(source=>source.id));
  const found=new Map();
  const consider=doc=>{for(const source of doc.sources||[])if(needed.has(source.id)&&!found.has(source.id))found.set(source.id,source);};
  const walk=dir=>{for(const name of fs.readdirSync(dir)){const path=dir+'/'+name,stat=fs.statSync(path);if(stat.isDirectory())walk(path);else if(name.endsWith('.json')){try{consider(JSON.parse(fs.readFileSync(path,'utf8')));}catch{}}}};
  walk(root+'/content/pathway-kits');
  walk(root+'/content/curricula');
  for(const id of needed){
    if(have.has(id)||providerIds.has(id))continue;
    const source=found.get(id);
    if(!source)throw Error('Missing Sophia identity source '+id);
    school.sources.push(source);
    have.add(id);
  }
}

function uni(code,title,credits,sourceId,cap,quoteText,upper){
  return {inline:{id:'university-'+code.toLowerCase().replace(/[^a-z0-9]+/g,'-'),provider:'University',code,title,credits,upper:!!upper,creditSystem:credits&&arguments[7]||undefined,creditOrigin:'institutional',sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)]}};
}

// ---------- Franklin ----------
const F={
  bsba:'franklin-bsba-curriculum-2026-12-29',
  it:'franklin-bs-it-curriculum-2026-12-29',
  psych:'franklin-bs-psych-curriculum-2026-12-29',
  tuition:'franklin-tuition-fees-2026-27',
  transferFriendly:'franklin-transfer-friendly-2026-12-29',
  transferInfo:'franklin-transfer-credit-information-2026-12-29',
  testing:'franklin-testing-credit-2026-12-29',
  policy:'franklin-transfer-credit-policy-2026-12-29',
  cpl:'franklin-certificates-training-nccrs-2026-12-29',
  partners:'franklin-sophia-straighterline-partnership-2026-12-29',
  bio:'franklin-course-bio-201-2026-12-29',
  scie:'franklin-course-scie-210-2026-12-29',
  eng232:'franklin-course-eng-232-2026-12-29',
  math140:'franklin-course-math-140-2026-12-29',
  sosc:'franklin-course-sosc-205-2026-12-29',
  anth:'franklin-course-anth-215-2026-12-29',
  humn211:'franklin-syllabus-humn-211-2026-12-29',
  educ110:'franklin-course-educ-110-2026-12-29',
  posc:'franklin-course-posc-2026-12-29',
  sophia:'franklin-sophia-partner-page'
};
const franklinSources=[
  source(F.bsba,'Franklin University B.S. Business Administration courses and curriculum','b9a05d60aec3769c',['curriculum','program-identity','pricing']),
  source(F.it,'Franklin University B.S. Information Technology courses, curriculum and residency','4e417671eacd0ee2',['curriculum','program-identity','transfer-policy','pricing']),
  source(F.psych,'Franklin University B.S. Psychology courses, curriculum and residency','87c2cd07f07ac0f1',['curriculum','program-identity','transfer-policy','pricing']),
  source(F.tuition,'Franklin University tuition and fees 2026-2027','448f735bbe2cf15d',['pricing']),
  source(F.transferFriendly,'Franklin University transfer-friendly college: bachelor transfer maximum','05b1613a30048bf3',['transfer-policy']),
  source(F.transferInfo,'Franklin University transfer credit information, including StraighterLine','64a4e0b97e65bb5b',['transfer-policy']),
  source(F.testing,'Franklin University testing credit: CLEP, DSST and FUPE','4aca252a5058a0c6',['transfer-policy']),
  source(F.policy,'Franklin University Transfer Credit Policy and Procedures','0781b9210bf5d287',['transfer-policy']),
  source(F.cpl,'Franklin University prior learning credit: ACE and NCCRS recommendations','4f25daafd714b63d',['transfer-policy']),
  source(F.partners,'Franklin University College Credit Plus page: Sophia and StraighterLine partnership','d044c46d8672e2d0',['transfer-policy']),
  source(F.bio,'Franklin University catalog: BIO 201 Introductory Biology I','935fcb673a5abe65',['course']),
  source(F.scie,'Franklin University catalog: SCIE 210 Understanding Science','61b598eb1793d9c2',['course']),
  source(F.eng232,'Franklin University catalog: ENG 232 Introduction to Literature','8958e36d90a3ab6b',['course']),
  source(F.math140,'Franklin University catalog: MATH 140 Introduction to Quantitative Reasoning','6a799a967f12dcfb',['course']),
  source(F.sosc,'Franklin University catalog: SOSC 205 Issues in Social Sciences','26b28b89ca886b8a',['course']),
  source(F.anth,'Franklin University catalog: ANTH 215 Cultural Anthropology','935fcb673a5abe65',['course']),
  source(F.humn211,'Franklin University syllabus: HUMN 211 Introduction to Critical Ethics','9a434e3d13995d7d',['course']),
  source(F.educ110,'Franklin University catalog: EDUC 110 Introduction to Education','30e55f8d53acc83e',['course']),
  source(F.posc,'Franklin University catalog: POSC 200, POSC 204, POSC 206 and POSC 405','5681c72bd8b94047',['course'])
];

function electiveSlot(id,credits,sourceId,cap,creditQuote){
  return {id,code:'',title:'University Electives',credits,category:'elective',group:'University electives',upper:false,institutionalOnly:false,sourceIds:[sourceId],
    quotes:[quote(sourceId,cap,'University Electives'),quote(sourceId,cap,creditQuote),quote(sourceId,cap,'Any undergraduate courses offered by the University except developmental education courses.')],
    notes:'Franklin lets any undergraduate course except developmental education fill this block. MATH 140 covers 4 of those credits. The rest are 3-credit choices. Sophia courses listed as TRNS 950 university electives are proposed at their 3-credit award. A 3-credit award is not used to finish a 4-credit Franklin course. Confirm each award with Franklin before you pay.',
    slot:{kind:'free-elective',label:'University Electives',institutionChoicePoolIds:['franklin-university-electives-2026-12-29']}};
}

function freq(id,code,title,credits,sourceId,cap,quoteText,category,group,extra={}){
  const upper=extra.upper??(/\s[3-4]\d\d\b/.test(code));
  return {id,code,title,credits,category,group,upper,institutionalOnly:!!extra.institutionalOnly,sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)],notes:extra.notes||undefined,
    institutionOptions:[{code,title,credits,upper,sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)]}],
    ...(extra.institutionalOnly?{notes:(extra.notes?extra.notes+' ':'')+'Franklin says capstone credit cannot be transferred into the university.'}:{})};
}

function franklinPolicies(total,transferMax,programSource,programCap,transferQuote){
  const quotes=[quote(programSource,programCap,transferQuote)];
  const sourceIds=[programSource,F.policy];
  if(transferMax===94){
    quotes.push(quote(F.transferFriendly,'05b1613a30048bf3','Transfer up to 94 credit hours.'));
    quotes.push(quote(F.policy,'0781b9210bf5d287','students must complete 30 semester hours of residency at Franklin, but the transfer student may transfer in as many as 94 semester hours of coursework.'));
    sourceIds.splice(1,0,F.transferFriendly);
  }else{
    quotes.push(quote(F.policy,'0781b9210bf5d287','students must complete 30 semester hours of residency at Franklin'));
  }
  return {
    transferMaxCredits:{value:transferMax,creditSystem:'semester',sourceIds,quotes,scope:transferMax===94?'Program page maximum for this 124-credit degree. Franklin still decides which credits apply.':'This 120-credit Psychology page sets a 90-credit transfer maximum. The transfer-friendly page’s 94-credit bachelor maximum is not used for this degree. Franklin still decides which credits apply.'},
    oneAwardPerSourceCourse:{value:true,basis:'Each outside course in this plan counts for one Franklin requirement.',sourceIds:[F.policy],quotes:[quote(F.policy,'0781b9210bf5d287','The university incorporates quality, comparability, appropriateness, and applicability as central components in transfer credit decisions.')]}
  };
}

function franklinModelFields({total,transferMax,programSource,programCap,programUrl,catalogLabel,transferQuote,extraNotes}){
  const businessLaw=programSource===F.bsba;
  return {
    coverage:'complete',completeExecutablePathway:true,catalogYear:'2026-2027',
    catalogIdentity:{kind:'reviewed-current-program-page',label:catalogLabel,sourceUrl:programUrl,checkedOn:CHECKED},
    institutionMinCredits:30,externalMaxCredits:transferMax,alternativeMaxCredits:transferMax,upperMinCredits:40,majorMinInstitutionCredits:0,
    policySourceIds:[programSource,F.tuition,F.transferFriendly,F.policy,F.transferInfo,F.testing,F.cpl,F.partners],
    policyEvidence:{
      externalMaxCredits:{value:transferMax,creditSystem:'semester',sourceIds:[programSource],quotes:[quote(programSource,programCap,transferQuote)],scope:'Printed on the current program page with the 2026-2027 tuition rate.'},
      institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[programSource,F.policy],quotes:[quote(programSource,programCap,'Students seeking a bachelor’s degree must complete a minimum of 30 credit hours at Franklin University to be eligible for a degree.'),quote(F.policy,'0781b9210bf5d287','students must complete 30 semester hours of residency at Franklin')],scope:'At least 30 semester hours at Franklin. Exam and transfer credit do not reduce residency.'},
      upperMinCredits:{value:40,creditSystem:'semester',sourceIds:[programSource],quotes:[quote(programSource,programCap,'A student must have 40 credit hours overall that are equivalent to 300/400 level Franklin University courses for a bachelor’s degree.')],scope:'40 upper-level credits. Transfer courses may count if Franklin judges them equivalent to 300/400-level work.'},
      alternativeMaxCredits:{value:transferMax,creditSystem:'semester',sourceIds:[F.cpl,F.policy,F.transferInfo],quotes:[quote(F.cpl,'4f25daafd714b63d','Franklin University awards prior learning credit based on recommendation services from the American Council on Education (ACE) and National College Credit Recommendation Service (NCCRS)'),quote(F.policy,'0781b9210bf5d287','Determine if the prior learning has been evaluated according to ACE guidelines, National College Credit Recommendation Service (NCCRS) recommendations, by another institution, and/or University Faculty')],scope:'ACE and NCCRS recommendations are accepted for review. No separate alternative-credit ceiling is published beyond the degree transfer maximum and the 30-credit residency.'}
    },
    pricing:{model:'per-credit',amount:398,period:'semester credit',currency:'USD',sourceIds:[F.tuition],sourceUrl:'https://www.franklin.edu/current-students/financial-services/tuition-fees',checkedOn:CHECKED,
      quotes:[quote(F.tuition,'448f735bbe2cf15d','Standard tuition $398'),quote(F.tuition,'448f735bbe2cf15d','Current service members $250'),quote(F.tuition,'448f735bbe2cf15d','Franklin University Proficiency Examination (FUPE) ($20 per credit hour attempted) $20 - $80')],
      notes:['2026-2027 standard undergraduate tuition is $398 per credit. Current service members pay $250 per credit; that military rate is not applied in the estimate.','FUPE is $20 per credit hour attempted. Resource fee is $100 each semester.'],
      exclusions:['E-textbook charges vary by course.','Proctoring fees vary by course.']},
    paceModel:'course-term',termWeeks:6,
    rulesNotes:[
      'Take Franklin courses for the 30-credit residency. The capstone cannot be transferred.',
      'A bachelor’s needs 40 credits equivalent to Franklin 300/400-level courses, and 20 major credits at that level with a C or better in each major course.',
      'Sophia’s Franklin partner page lists many courses as 3-credit university electives. This plan uses those awards only for 3-credit university-elective choices. A 3-credit award is not treated as finishing a 4-credit Franklin course. Ask Franklin before you pay.',
      ...(businessLaw?['The current Business Law course on the B.S. Business Administration page is BSAD 220. Sophia’s partner page still lists Business Law as BSAD 902. Confirm the current match with Franklin.']:[]),
      'StraighterLine credit follows Franklin’s articulation agreement. CLEP and DSST follow ACE minimums. ACE and NCCRS recommendations can be reviewed for prior learning credit.',
      'Students who start with 30 or fewer transfer credits take PF 121 instead of PF 321.',
      ...extraNotes
    ],
    unresolved:[
      {message:'Ask Franklin to evaluate official transcripts and Sophia, CLEP, DSST or StraighterLine records before paying for another outside course.',status:'personal-task',owner:'student',sourceIds:[F.transferInfo]},
      {message:'Ask Franklin whether a 3-credit outside award can satisfy a 4-credit Franklin requirement, and how any credit shortfall is filled.',status:'personal-task',owner:'student',sourceIds:[F.sophia,programSource]},
      ...(businessLaw?[{message:'Ask Franklin which current course Sophia Business Law fills. The partner page lists BSAD 902, and the current business curriculum lists BSAD 220.',status:'personal-task',owner:'student',sourceIds:[F.sophia,F.bsba]}]:[])
    ]
  };
}

function franklinProgram({slug,modelId,routeId,title,catalog,total,transferMax,programSource,programCap,programUrl,transferQuote,requirements,extraNotes}){
  const sum=requirements.reduce((n,r)=>n+r.credits,0);
  if(sum!==total)throw Error(slug+' credits '+sum+' != '+total);
  return {
    kind:'pathway-kit-program',version:1,slug,modelId,routeIds:[routeId],title,level:'bachelor',catalog,catalogUrl:programUrl,totalCredits:total,
    review:{status:'reviewed',reviewer:'DegreeSteps Franklin curriculum review',reviewedOn:CHECKED},
    policies:franklinPolicies(total,transferMax,programSource,programCap,transferQuote),
    quotes:[quote(programSource,programCap,total===120?'120 Semester Hours':'124 Semester Hours')],
    modelFields:franklinModelFields({total,transferMax,programSource,programCap,programUrl,catalogLabel:catalog,transferQuote,extraNotes}),
    modelSourceIds:[programSource,F.tuition,F.transferFriendly,F.transferInfo,F.testing,F.policy,F.cpl,F.partners,F.bio,F.scie,F.eng232,F.math140,F.sosc,F.anth,F.humn211,F.educ110,F.posc,F.sophia],
    requirements
  };
}

const bsbaCap='b9a05d60aec3769c',itCap='4e417671eacd0ee2',psychCap='87c2cd07f07ac0f1';
const bsbaReqs=[
  freq('eng-120','ENG 120','College Writing',4,F.bsba,bsbaCap,'ENG 120 - College Writing (4)','general-education','General education'),
  freq('math-215','MATH 215','Statistical Concepts',4,F.bsba,bsbaCap,'MATH 215 - Statistical Concepts (4)','general-education','General education'),
  freq('econ-220','ECON 220','Introduction to Macroeconomics',4,F.bsba,bsbaCap,'ECON 220 - Introduction to Macroeconomics (4)','general-education','General education'),
  freq('sosc-205','SOSC 205','Issues in Social Sciences',2,F.sosc,'26b28b89ca886b8a','SOSC 205 - Issues in Social Sciences (2 Credit Hours)','general-education','General education',{notes:'Proposed 2-credit social-science choice. The program asks for 2 credits from Anthropology, Geography, History, Political Science, Psychology or Sociology. Ask Franklin whether SOSC 205 fills that block.'}),
  freq('bio-201','BIO 201','Introductory Biology I',4,F.bio,'935fcb673a5abe65','BIO 201 - Introductory Biology I (4 Credit Hours)','general-education','General education',{notes:'Proposed science course. The program asks for two science courses totaling 6 credits, one with a lab. BIO 201 includes a laboratory component.'}),
  freq('scie-210','SCIE 210','Understanding Science: Principles, Practice, & Theory',2,F.scie,'61b598eb1793d9c2','SCIE 210 - Understanding Science: Principles, Practice, & Theory (2 Credit Hours)','general-education','General education',{notes:'Proposed second science course so the science block totals 6 credits.'}),
  freq('eng-232','ENG 232','Introduction to Literature',4,F.eng232,'8958e36d90a3ab6b','ENG 232 - Introduction to Literature (4 Credit Hours)','general-education','General education'),
  freq('humn-211','HUMN 211','Introduction to Critical Ethics',2,F.it,itCap,'HUMN 211 - Introduction to Critical Ethics (2)','general-education','General education',{notes:'Proposed humanities course. Confirm it counts in the Arts and Humanities block for this major.'}),
  freq('pf-321','PF 321','Learning Strategies',2,F.bsba,bsbaCap,'PF 321 - Learning Strategies (2)','general-education','General education',{notes:'Use PF 121 instead if you start with 30 or fewer transfer credits.'}),
  freq('comm-150','COMM 150','Interpersonal Communication',4,F.bsba,bsbaCap,'COMM 150 - Interpersonal Communication (4)','general-education','General education'),
  freq('eng-205','ENG 205','Business & Professional Writing',4,F.bsba,bsbaCap,'ENG 205 - Business & Professional Writing (4)','general-education','General education'),
  freq('acct-202','ACCT 202','Financial/Managerial Acct for Non-Majors',4,F.bsba,bsbaCap,'ACCT 202 - Financial/Managerial Acct for Non-Majors (4)','major','Major foundational'),
  freq('bsad-220','BSAD 220','Business Law',4,F.bsba,bsbaCap,'BSAD 220 - Business Law (4)','major','Major foundational'),
  freq('econ-210','ECON 210','Introduction to Microeconomics',4,F.bsba,bsbaCap,'ECON 210 - Introduction to Microeconomics (4)','major','Major foundational'),
  freq('fina-301','FINA 301','Principles of Finance',4,F.bsba,bsbaCap,'FINA 301 - Principles of Finance (4)','major','Major foundational',{upper:true}),
  freq('mgmt-312','MGMT 312','Principles of Management',4,F.bsba,bsbaCap,'MGMT 312 - Principles of Management (4)','major','Major foundational',{upper:true}),
  freq('mktg-300','MKTG 300','Marketing',4,F.bsba,bsbaCap,'MKTG 300 - Marketing (4)','major','Major foundational',{upper:true}),
  freq('bsad-320','BSAD 320','Quant & Qual Methods for Decision Making',4,F.bsba,bsbaCap,'BSAD 320 - Quant & Qual Methods for Decision Making (4)','major','Major',{upper:true}),
  freq('bsad-305','BSAD 305','Business and AI',4,F.bsba,bsbaCap,'BSAD 305 - Business and AI (4)','major','Major',{upper:true}),
  freq('bsad-474','BSAD 474','Advanced Business Acumen',4,F.bsba,bsbaCap,'BSAD 474 - Advanced Business Acumen (4)','major','Major',{upper:true}),
  freq('bsad-495','BSAD 495','Business Administration Capstone',4,F.bsba,bsbaCap,'BSAD 495 - Business Administration Capstone (4)','capstone','Major',{upper:true,institutionalOnly:true}),
  freq('mgmt-325','MGMT 325','Organizational Behavior',4,F.bsba,bsbaCap,'MGMT 325 - Organizational Behavior (4)','major','Major electives',{upper:true,notes:'Proposed major elective. The standard track needs 20 credits of 300/400-level courses from the listed business subjects.'}),
  freq('mgmt-440','MGMT 440','Organizational Culture & Performance',4,F.bsba,bsbaCap,'MGMT 440 - Organizational Culture & Performance (4)','major','Major electives',{upper:true}),
  freq('mgmt-470','MGMT 470','Organizational Leadership',4,F.bsba,bsbaCap,'MGMT 470 - Organizational Leadership (4)','major','Major electives',{upper:true}),
  freq('hrm-300','HRM 300','Human Resources Management',4,F.bsba,bsbaCap,'HRM 300 - Human Resources Management (4)','major','Major electives',{upper:true}),
  freq('mktg-340','MKTG 340','Digital Marketing',4,F.bsba,bsbaCap,'MKTG 340 - Digital Marketing (4)','major','Major electives',{upper:true}),
  freq('math-140','MATH 140','Introduction to Quantitative Reasoning',4,F.math140,'6a799a967f12dcfb','MATH 140 - Introduction to Quantitative Reasoning (4 Credit Hours)','elective','University electives',{notes:'The program says the MATH 215 prerequisite can count as a University elective.'}),
  electiveSlot('bsba-university-electives',24,F.bsba,bsbaCap,'28 credits from the following types of courses:')
];

const itReqs=[
  freq('eng-120','ENG 120','College Writing',4,F.it,itCap,'ENG 120 - College Writing (4)','general-education','General education'),
  freq('math-215','MATH 215','Statistical Concepts',4,F.it,itCap,'MATH 215 - Statistical Concepts (4)','general-education','General education'),
  freq('math-140','MATH 140','Introduction to Quantitative Reasoning',4,F.math140,'6a799a967f12dcfb','MATH 140 - Introduction to Quantitative Reasoning (4 Credit Hours)','elective','University electives',{notes:'The program says the MATH 215 prerequisite can count as a University elective.'}),
  freq('psyc-110','PSYC 110','Introduction to Psychology',4,F.psych,psychCap,'PSYC 110 - Introduction to Psychology (4)','general-education','General education',{notes:'Proposed social-science course. The IT program asks for 6 credits from two different social-science disciplines.'}),
  freq('sosc-205','SOSC 205','Issues in Social Sciences',2,F.sosc,'26b28b89ca886b8a','SOSC 205 - Issues in Social Sciences (2 Credit Hours)','general-education','General education',{notes:'Proposed second social-science course so the block totals 6 credits. Ask Franklin whether SOSC 205 counts as a second discipline.'}),
  freq('bio-201','BIO 201','Introductory Biology I',4,F.bio,'935fcb673a5abe65','BIO 201 - Introductory Biology I (4 Credit Hours)','general-education','General education'),
  freq('scie-210','SCIE 210','Understanding Science: Principles, Practice, & Theory',2,F.scie,'61b598eb1793d9c2','SCIE 210 - Understanding Science: Principles, Practice, & Theory (2 Credit Hours)','general-education','General education'),
  freq('humn-211','HUMN 211','Introduction to Critical Ethics',2,F.it,itCap,'HUMN 211 - Introduction to Critical Ethics (2)','general-education','General education'),
  freq('eng-232','ENG 232','Introduction to Literature',4,F.eng232,'8958e36d90a3ab6b','ENG 232 - Introduction to Literature (4 Credit Hours)','general-education','General education'),
  freq('pf-321','PF 321','Learning Strategies',2,F.it,itCap,'PF 321 - Learning Strategies (2)','general-education','General education'),
  freq('comm-150','COMM 150','Interpersonal Communication',4,F.it,itCap,'COMM 150 - Interpersonal Communication (4)','general-education','General education'),
  freq('eng-220','ENG 220','Research Writing: Exploring Professional Identities',4,F.it,itCap,'ENG 220 - Research Writing: Exploring Professional Identities (4)','general-education','General education'),
  freq('comp-111','COMP 111','Introduction to Computer Science & Object-Oriented Programming',4,F.it,itCap,'COMP 111 - Introduction to Computer Science & Object-Oriented Programming (4)','major','Professional core'),
  freq('comp-204','COMP 204','Principles of Computer Networks',2,F.it,itCap,'COMP 204 - Principles of Computer Networks (2)','major','Professional core'),
  freq('itec-200','ITEC 200','Linux Fundamentals',2,F.it,itCap,'ITEC 200 - Linux Fundamentals (2)','major','Professional core'),
  freq('cloud-200','CLOUD 200','Cloud Fundamentals',2,F.it,itCap,'CLOUD 200 - Cloud Fundamentals (2)','major','Professional core'),
  freq('cysc-200','CYSC 200','Cybersecurity Fundamentals',2,F.it,itCap,'CYSC 200 - Cybersecurity Fundamentals (2)','major','Professional core'),
  freq('itec-275','ITEC 275','Computer Networks: Switching, Routing, & Wans',4,F.it,itCap,'ITEC 275 - Computer Networks: Switching, Routing, & Wans (4)','major','Major',{upper:false}),
  freq('itec-400','ITEC 400','Linux Administration',4,F.it,itCap,'ITEC 400 - Linux Administration (4)','major','Major',{upper:true}),
  freq('mis-310','MIS 310','Info Systems Architecture & Technology',4,F.it,itCap,'MIS 310 - Info Systems Architecture & Technology (4)','major','Major',{upper:true}),
  freq('comp-281','COMP 281','Database Management Systems',4,F.it,itCap,'COMP 281 - Database Management Systems (4)','major','Major'),
  freq('itec-430','ITEC 430','Information Technology Project Management',4,F.it,itCap,'ITEC 430 - Information Technology Project Management (4)','major','Major',{upper:true}),
  freq('cysc-300','CYSC 300','Information Assurance',4,F.it,itCap,'CYSC 300 - Information Assurance (4)','major','Major',{upper:true}),
  freq('itec-495','ITEC 495','Information Technology Capstone',4,F.it,itCap,'ITEC 495 - Information Technology Capstone (4)','capstone','Major',{upper:true,institutionalOnly:true}),
  freq('itec-350','ITEC 350','Windows Administration',4,F.it,itCap,'ITEC 350 - Windows Administration (4)','major','Major electives',{upper:true}),
  freq('data-300','DATA 300','Introduction to Analytics',4,F.it,itCap,'DATA 300 - Introduction to Analytics (4)','major','Major electives',{upper:true}),
  electiveSlot('it-university-electives',24,F.it,itCap,'28 credits from the following types of courses:')
];
// IT professional-core "12 credits from IT-related areas" still needed: 12.
itReqs.push(
  freq('data-400','DATA 400','Principles of Machine Learning',4,F.it,itCap,'DATA 400 - Principles of Machine Learning (4)','major','Professional core',{upper:true,notes:'Proposed course for the 12-credit IT-related block. Transfer students also need programming, database, network and cybersecurity fundamentals.'}),
  freq('cloud-360','CLOUD 360','DevOps and IT Automation',4,F.it,itCap,'CLOUD 360 - DevOps and IT Automation (4)','major','Professional core',{upper:true}),
  freq('comp-or-web','MIS 425','Low Code Application Development',4,F.it,itCap,'MIS 425 - Low Code Application Development (4)','major','Professional core',{upper:true})
);

const psychReqs=[
  freq('eng-120','ENG 120','College Writing',4,F.psych,psychCap,'ENG 120 - College Writing (4)','general-education','General education'),
  freq('math-215','MATH 215','Statistical Concepts',4,F.psych,psychCap,'MATH 215 - Statistical Concepts (4)','general-education','General education'),
  freq('psyc-placeholder-social','SOSC 205','Issues in Social Sciences',2,F.sosc,'26b28b89ca886b8a','SOSC 205 - Issues in Social Sciences (2 Credit Hours)','general-education','General education',{notes:'Proposed part of the 6-credit social-science block. The program asks for two different disciplines.'}),
  freq('anth-215','ANTH 215','Cultural Anthropology',4,F.anth,'935fcb673a5abe65','ANTH 215 - Cultural Anthropology (4 Credit Hours)','general-education','General education'),
  freq('bio-201','BIO 201','Introductory Biology I',4,F.bio,'935fcb673a5abe65','BIO 201 - Introductory Biology I (4 Credit Hours)','general-education','General education'),
  freq('scie-210','SCIE 210','Understanding Science: Principles, Practice, & Theory',2,F.scie,'61b598eb1793d9c2','SCIE 210 - Understanding Science: Principles, Practice, & Theory (2 Credit Hours)','general-education','General education'),
  freq('eng-232','ENG 232','Introduction to Literature',4,F.eng232,'8958e36d90a3ab6b','ENG 232 - Introduction to Literature (4 Credit Hours)','general-education','General education'),
  freq('humn-211','HUMN 211','Introduction to Critical Ethics',2,F.it,itCap,'HUMN 211 - Introduction to Critical Ethics (2)','general-education','General education'),
  freq('pf-321','PF 321','Learning Strategies',2,F.psych,psychCap,'PF 321 - Learning Strategies (2)','general-education','General education'),
  freq('comm-150','COMM 150','Interpersonal Communication',4,F.psych,psychCap,'COMM 150 - Interpersonal Communication (4)','general-education','General education'),
  freq('comm-315','COMM 315','Communication Ethics',4,F.psych,psychCap,'COMM 315 - Communication Ethics (4)','general-education','General education',{upper:true}),
  freq('eng-220','ENG 220','Research Writing: Exploring Professional Identities',4,F.psych,psychCap,'ENG 220 - Research Writing: Exploring Professional Identities (4)','major','Professional core'),
  freq('cjad-210','CJAD 210','Intro to Criminal Justice Administration',4,F.psych,psychCap,'CJAD 210 - Intro to Criminal Justice Administration (4)','major','Professional core'),
  freq('cjad-240','CJAD 240','Introduction to Criminology',4,F.psych,psychCap,'CJAD 240 - Introduction to Criminology (4)','major','Professional core'),
  freq('psyc-204-core','PSYC 204','Principles of Motivation',4,F.psych,psychCap,'PSYC 204 - Principles of Motivation (4)','major','Professional core'),
  freq('psyc-325-core','PSYC 325','Coaching in Organizations',4,F.psych,psychCap,'PSYC 325 - Coaching in Organizations (4)','major','Professional core',{upper:true}),
  freq('cjad-400-core','CJAD 400','Forensic Psychology',4,F.psych,psychCap,'CJAD 400 - Forensic Psychology (4)','major','Professional core',{upper:true,notes:'Proposed professional-core course from a discipline the program lists.'}),
  freq('psyc-420-core','PSYC 420','Introduction to Psychological Measurement and Assessment',4,F.psych,psychCap,'PSYC 420 - Introduction to Psychological Measurement and Assessment (4)','major','Professional core',{upper:true}),
  freq('psyc-110','PSYC 110','Introduction to Psychology',4,F.psych,psychCap,'PSYC 110 - Introduction to Psychology (4)','major','Major'),
  freq('psyc-201','PSYC 201','Introduction to Neuropsychology',3,F.psych,psychCap,'PSYC 201 - Introduction to Neuropsychology (3)','major','Major'),
  freq('psyc-202','PSYC 202','Introduction to Social Psychology',3,F.psych,psychCap,'PSYC 202 - Introduction to Social Psychology (3)','major','Major'),
  freq('psyc-390','PSYC 390','Introduction to Cognitive Psychology',3,F.psych,psychCap,'PSYC 390 - Introduction to Cognitive Psychology (3)','major','Major',{upper:true}),
  freq('psyc-403','PSYC 403','Theories of Counseling',3,F.psych,psychCap,'PSYC 403 - Theories of Counseling (3)','major','Major',{upper:true}),
  freq('psyc-407','PSYC 407','Abnormal Psychology',3,F.psych,psychCap,'PSYC 407 - Abnormal Psychology (3)','major','Major',{upper:true}),
  freq('comm-335','COMM 335','Communication in Groups and Teams',4,F.psych,psychCap,'COMM 335 - Communication in Groups and Teams (4)','major','Major',{upper:true}),
  freq('socl-335','SOCL 335','Applied Research Methods',4,F.psych,psychCap,'SOCL 335 - Applied Research Methods (4)','major','Major',{upper:true}),
  freq('psyc-207','PSYC 207','Lifespan Development',3,F.psych,psychCap,'PSYC 207 - Lifespan Development (3)','major','Major'),
  freq('psyc-495','PSYC 495','Psychology & Soc Scie Capstone',4,F.psych,psychCap,'PSYC 495 - Psychology & Soc Scie Capstone (4)','capstone','Major',{upper:true,institutionalOnly:true}),
  freq('exs-203-major','EXS 203','Contemporary Issues in Sport',3,F.psych,psychCap,'EXS 203 - Contemporary Issues in Sport (3)','major','Major electives'),
  freq('exs-204','EXS 204','Introduction to Sports and Exercise Psychology',3,F.psych,psychCap,'EXS 204 - Introduction to Sports and Exercise Psychology (3)','major','Major electives'),
  freq('educ-220','EDUC 220','Introduction to Education',3,F.psych,psychCap,'EDUC 220 - Introduction to Education (3)','major','Major electives'),
  freq('edp-401','EDP 401','Education in Diverse Society',3,F.psych,psychCap,'EDP 401 - Education in Diverse Society (3)','major','Major electives',{upper:true}),
  freq('math-140','MATH 140','Introduction to Quantitative Reasoning',4,F.math140,'6a799a967f12dcfb','MATH 140 - Introduction to Quantitative Reasoning (4 Credit Hours)','elective','University electives'),
  electiveSlot('psych-university-electives',6,F.psych,psychCap,'10 credits from the following types of courses:')
];

function writeFranklin(){
  const school=readJ('content/pathway-kits/franklin/school.json');
  school.checkedOn=CHECKED;
  school.programDefaults={format:'Online',modalities:['online'],paceModel:'course-term'};
  school.programOrder=['bs-business-administration','bs-information-technology','bs-psychology'];
  school.publish={path:'content/curricula/franklin-pathway-kit.json',compiledBy:'pathway-factory'};
  for(const s of franklinSources)upsert(school.sources,s);
  copySophiaIdentitySources(school);
  const programs=[
    franklinProgram({slug:'bs-business-administration',modelId:'curriculum-franklin-bs-business-administration',routeId:'franklin-bs-business-administration',title:'Bachelor of Science in Business Administration',catalog:'Franklin University B.S. Business Administration program page, checked 2026-12-29',total:124,transferMax:94,programSource:F.bsba,programCap:bsbaCap,programUrl:'https://www.franklin.edu/degrees/bachelors/business-administration/business-administration',transferQuote:'*$398 per credit, 124 Total Credits, 94 maximum transfer credits, 75 average transfer credits.',requirements:bsbaReqs,extraNotes:['This plan uses the standard Business Administration track, not the Project Management specialization.']}),
    franklinProgram({slug:'bs-information-technology',modelId:'curriculum-franklin-bs-information-technology',routeId:'franklin-bs-information-technology',title:'Bachelor of Science in Information Technology',catalog:'Franklin University B.S. Information Technology program page, checked 2026-12-29',total:124,transferMax:94,programSource:F.it,programCap:itCap,programUrl:'https://www.franklin.edu/degrees/bachelors/information-technology',transferQuote:'*$398 per credit, 124 Total Credits, 94 maximum transfer credits, 66 average transfer credits.',requirements:itReqs,extraNotes:['If you transfer IT credit, Franklin says you still need programming, database, network and cybersecurity fundamentals.']}),
    franklinProgram({slug:'bs-psychology',modelId:'curriculum-franklin-bs-psychology',routeId:'franklin-bs-psychology',title:'Bachelor of Science in Psychology',catalog:'Franklin University B.S. Psychology program page, checked 2026-12-29',total:120,transferMax:90,programSource:F.psych,programCap:psychCap,programUrl:'https://www.franklin.edu/degrees/bachelors/psychology',transferQuote:'*$398 per credit, 120 Total Credits, 90 maximum transfer credits, 66 average transfer credits.',requirements:psychReqs,extraNotes:['This plan does not add an optional focus area. Focus-area courses can replace major electives if Franklin agrees.']})
  ];
  school.routes=programs.map(p=>({id:p.routeIds[0],title:p.title,school:'Franklin University',schoolId:'franklin',level:'bachelor',modalities:['online'],field:p.slug.includes('psych')?'psychology':p.slug.includes('information')?'technology':'business',fields:[p.slug.includes('psych')?'psychology':p.slug.includes('information')?'technology':'business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:p.modelFields.catalogIdentity.sourceUrl,sourceId:p.modelFields.policySourceIds[0],degreeCredits:p.totalCredits,creditUnit:'semester',status:'listed',checkedOn:CHECKED}));
  const choice=(code,title,sourceId,cap,quoteText,upper=false)=>({code,title,credits:3,creditSystem:'semester',upper,provider:'University',creditOrigin:'institutional',sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)]});
  school.institutionChoicePools=[{
    id:'franklin-university-electives-2026-12-29',
    review:{status:'reviewed',checkedOn:CHECKED,reviewer:'DegreeSteps Franklin university-elective review'},
    scope:{programs:['bs-business-administration','bs-information-technology','bs-psychology'],catalogs:programs.map(p=>p.catalog),levels:['bachelor'],modalities:['online']},
    slotKinds:['free-elective'],
    requirementIds:['bsba-university-electives','it-university-electives','psych-university-electives'],
    sourceIds:[F.bsba,F.it,F.psych],
    quotes:[
      quote(F.bsba,bsbaCap,'Any undergraduate courses offered by the University except developmental education courses.'),
      quote(F.it,itCap,'Any undergraduate courses offered by the University except developmental education courses.'),
      quote(F.psych,psychCap,'Any undergraduate courses offered by the University except developmental education courses.')
    ],
    courses:[
      choice('POSC 200','Principles of Political Science',F.posc,'5681c72bd8b94047','POSC 200 - Principles of Political Science (3 Credit Hours)'),
      choice('POSC 204','American Government',F.posc,'5681c72bd8b94047','POSC 204 - American Government (3 Credit Hours)'),
      choice('POSC 206','State and Local Government',F.posc,'5681c72bd8b94047','POSC 206 - State and Local Government (3 Credit Hours)'),
      choice('POSC 405','Constitutional Law',F.posc,'5681c72bd8b94047','POSC 405 - Constitutional Law (3 Credit Hours)',true),
      choice('BIO 101','General Biology',F.bio,'935fcb673a5abe65','BIO 101 - General Biology (3 Credit Hours)'),
      choice('EDUC 220','Introduction to Education',F.educ110,'30e55f8d53acc83e','EDUC 220 - Introduction to Education (3 Credit Hours)'),
      choice('EDUC 221','Foundations of Literacy: Science of Reading, Explicit Instruction and Child/Adolescent Literature',F.educ110,'30e55f8d53acc83e','EDUC 221 - Foundations of Literacy: Science of Reading, Explicit Instruction and Child/Adolescent Literature (3 Credit Hours)'),
      choice('EDUC 309','Technology in the Classroom',F.educ110,'30e55f8d53acc83e','EDUC 309 - Technology in the Classroom (3 Credit Hours)')
    ]
  }];
  writeJ('content/pathway-kits/franklin/school.json',school);
  const equivalencies=readJ('content/pathway-kits/franklin/equivalencies.json');
  equivalencies.slotPlacements=[
    {id:'franklin-trns-950-university-elective',receivingText:'TRNS 950–University Elective',slotKinds:['free-elective'],lowerDivision:true,sourceIds:[F.sophia],quotes:[quote(F.sophia,'9ea7b04c1933c034','TRNS 950–University Elective')],condition:'Sophia lists this course as TRNS 950 university-elective credit, not as a named Franklin course. Franklin decides whether it fills this elective choice. Confirm before you pay.',basis:'Franklin university electives accept any undergraduate course except developmental education. The partner-page award stays conditional until Franklin evaluates the transcript.'},
    {id:'franklin-trns-950-university-elective-spaced',receivingText:'TRNS 950 – University Elective',slotKinds:['free-elective'],lowerDivision:true,sourceIds:[F.sophia],quotes:[quote(F.sophia,'9ea7b04c1933c034','TRNS 950 – University Elective')],condition:'Sophia lists this course as TRNS 950 university-elective credit, not as a named Franklin course. Franklin decides whether it fills this elective choice. Confirm before you pay.',basis:'Franklin university electives accept any undergraduate course except developmental education. The partner-page award stays conditional until Franklin evaluates the transcript.'}
  ];
  const provider=readJ('content/pathway-kits/providers/sophia.json');
  const courses=new Map((provider.courses||[]).map(course=>[course.code,course]));
  equivalencies.equivalencies=equivalencies.equivalencies.filter(row=>{
    if(row.receivingCode||!/University Elective/.test(row.receivingTitle||''))return true;
    const course=courses.get(row.code);
    return course?.sourceCreditStatus==='verified'&&Array.isArray(course.identitySourceIds)&&course.identitySourceIds.length>0;
  });
  writeJ('content/pathway-kits/franklin/equivalencies.json',equivalencies);
  for(const p of programs)writeJ('content/pathway-kits/franklin/programs/'+p.slug+'.json',p);
  console.log('Franklin programs',programs.map(p=>p.slug+' '+p.requirements.reduce((n,r)=>n+r.credits,0)).join(', '));
}

// ---------- Capella ----------
const C={
  program:'capella-bsba-flexpath-program-2026-12-29',
  courses:'capella-bsba-flexpath-courses-2026-12-29',
  catalog:'capella-october-2026-catalog',
  transfers:'capella-transfers-2026-12-29',
  jumpstart:'capella-jumpstart-sophia-2026-12-29',
  flexpath:'capella-flexpath-overview-2026-12-29',
  tuition:'capella-tuition-fees-2026-12-29',
  cpl:'capella-credit-for-prior-learning-policy',
  sophia:'capella-sophia-partner-page'
};
const capellaSources=[
  source(C.program,'Capella University BS in Business, Business Administration: FlexPath cost, credits and transfer maximum','0590157af63c9ade',['program-identity','pricing','transfer-policy','pace']),
  source(C.courses,'Capella University BS Business Administration FlexPath course list','dfc708f2d6e9d50c',['curriculum']),
  source(C.catalog,'Capella University October 2026 University Catalog: BS Business Administration FlexPath and residency','b8b76137a4389f62',['curriculum','transfer-policy'],{kind:'university'}),
  source(C.transfers,'Capella University transferring credits','1e6c8ec8e1974ec1',['transfer-policy']),
  source(C.jumpstart,'Capella Jumpstart: no-cost Sophia general education courses','0bf36c3ad6ed33af',['transfer-policy']),
  source(C.flexpath,'Capella FlexPath learning format and program list','cced55e2321f56b8',['pace']),
  source(C.tuition,'Capella University tuition and fees','bb4de0c249e28221',['pricing']),
  source(C.cpl,'Capella University Credit for Prior Learning Policy Statement','2cd942c4265c0586',['transfer-policy'])
];

function capReq(id,code,title,points,sourceId,cap,quoteText,category,group,extra={}){
  const credits=points*2;
  const upper=extra.upper??(/FPX[3-4]/.test(code));
  return {id,code,title,credits,category,group,upper,institutionalOnly:!!extra.institutionalOnly,sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)],
    notes:extra.notes||('FlexPath lists this course at '+points+' program points. Capella counts 2 quarter credits as 1 program point, so this row uses '+credits+' quarter credits.'),
    institutionOptions:[{code,title,credits,upper,sourceIds:[sourceId],quotes:[quote(sourceId,cap,quoteText)]}]};
}

function writeCapella(){
  const school=readJ('content/pathway-kits/capella/school.json');
  school.checkedOn=CHECKED;
  school.programDefaults={format:'Online',modalities:['online'],paceModel:'competency-subscription',learningFormat:'FlexPath'};
  school.programOrder=['bs-business-administration-flexpath'];
  school.publish={path:'content/curricula/capella-pathway-kit.json',compiledBy:'pathway-factory'};
  for(const s of capellaSources)upsert(school.sources,s);
  const coursesCap='dfc708f2d6e9d50c',catalogCap='b8b76137a4389f62';
  const requirements=[
    capReq('eng-fpx1110','ENG-FPX1110','English Composition and Editing',3,C.courses,coursesCap,'ENG-FPX1110','general-education','General education'),
    capReq('com-fpx1650','COM-FPX1650','Presenting in Virtual Spaces',3,C.courses,coursesCap,'COM-FPX1650','general-education','General education'),
    capReq('hum-fpx1350','HUM-FPX1350','Culture, Continuity, and Change',3,C.courses,coursesCap,'HUM-FPX1350','general-education','General education'),
    capReq('mat-fpx1050','MAT-FPX1050','College Algebra',3,C.courses,coursesCap,'MAT-FPX1050','general-education','General education'),
    capReq('bio-fpx1000','BIO-FPX1000','Human Biology',3,C.courses,coursesCap,'BIO-FPX1000','general-education','General education'),
    capReq('bus-fpx1050','BUS-FPX1050','Principles of Microeconomics',3,C.courses,coursesCap,'BUS-FPX1050','general-education','General education'),
    capReq('his-fpx1150','HIS-FPX1150','U.S. History: How the Past Informs the Present',3,C.courses,coursesCap,'HIS-FPX1150','general-education','General education'),
    capReq('psyc-fpx1010','PSYC-FPX1010','Introductory Psychology',1.5,C.courses,coursesCap,'PSYC-FPX1010','general-education','General education'),
    capReq('bus-fpx2007','BUS-FPX2007','Introduction to Business Perspectives',3,C.courses,coursesCap,'BUS-FPX2007','major','Core',{institutionalOnly:true,notes:'Capella says this course cannot be fulfilled by transfer or credit for prior learning. 3 program points = 6 quarter credits.'}),
    capReq('bus-fpx1011','BUS-FPX1011','Management Fundamentals',1.5,C.courses,coursesCap,'BUS-FPX1011','major','Core'),
    capReq('bus-fpx2012','BUS-FPX2012','Leadership Fundamentals',1.5,C.courses,coursesCap,'BUS-FPX2012','major','Core'),
    capReq('bus-fpx2021','BUS-FPX2021','Business Law Fundamentals',1.5,C.courses,coursesCap,'BUS-FPX2021','major','Core'),
    capReq('bus-fpx2030','BUS-FPX2030','Marketing and Sales Fundamentals',3,C.courses,coursesCap,'BUS-FPX2030','major','Core'),
    capReq('bus-fpx2061','BUS-FPX2061','Accounting Fundamentals',1.5,C.courses,coursesCap,'BUS-FPX2061','major','Core'),
    capReq('bus-fpx2062','BUS-FPX2062','Finance Fundamentals',1.5,C.courses,coursesCap,'BUS-FPX2062','major','Core'),
    capReq('bus-fpx3022','BUS-FPX3022','Fundamentals of Supply Chain Management',1.5,C.courses,coursesCap,'BUS-FPX3022','major','Core',{upper:true}),
    capReq('bus-fpx3040','BUS-FPX3040','Fundamentals of Human Resource Management',3,C.courses,coursesCap,'BUS-FPX3040','major','Core',{upper:true}),
    capReq('bus-fpx3050','BUS-FPX3050','Fundamentals of Organizational Communication',3,C.courses,coursesCap,'BUS-FPX3050','major','Core',{upper:true}),
    capReq('bus-fpx4801','BUS-FPX4801','Ethics and Enterprise',3,C.catalog,catalogCap,'BUS-FPX4801 - Ethics and Enterprise (3)','major','Specialization',{upper:true}),
    capReq('bus-fpx4011','BUS-FPX4011','Virtual Team Collaboration',3,C.catalog,catalogCap,'BUS-FPX4011 - Virtual Team Collaboration (3)','major','Specialization',{upper:true,notes:'Proposed upper-division business course for the 15 program points of specialization electives.'}),
    capReq('bus-fpx4012','BUS-FPX4012','Leadership in Organizations',3,C.catalog,catalogCap,'BUS-FPX4012 - Leadership in Organizations (3)','major','Specialization',{upper:true}),
    capReq('bus-fpx4014','BUS-FPX4014','Operations Management for Competitive Advantage',3,C.catalog,catalogCap,'BUS-FPX4014 - Operations Management for','major','Specialization',{upper:true}),
    capReq('bus-fpx4015','BUS-FPX4015','Strategic Planning and Implementation',3,C.catalog,catalogCap,'BUS-FPX4015 - Strategic Planning and','major','Specialization',{upper:true}),
    capReq('bus-fpx4802','BUS-FPX4802','Change Management',3,C.catalog,catalogCap,'BUS-FPX4802 - Change Management (3)','major','Specialization',{upper:true}),
    capReq('soc-fpx1150','SOC-FPX1150','How Society Works: Human Differences, Collaboration, and Problem Solving',3,C.courses,coursesCap,'SOC-FPX1150','elective','Electives'),
    capReq('phi-fpx3100','PHI-FPX3100','Ethical Dilemmas',3,C.catalog,catalogCap,'PHI-FPX3100 - Ethical Dilemmas (3)','elective','Electives'),
    capReq('bio-fpx1100','BIO-FPX1100','Nutrition for Everyone',3,C.courses,coursesCap,'BIO-FPX1100','elective','Electives'),
    capReq('elective-com','COM-FPX1650','Presenting in Virtual Spaces',3,C.courses,coursesCap,'COM-FPX1650','elective','Electives',{notes:'Placeholder avoided: COM-FPX1650 is already used in general education.'})
  ];
  // Replace the duplicate communications elective with named catalog courses quoted from the October 2026 catalog.
  requirements.pop();
  const extraElectives=[
    ['com-fpx1250','COM-FPX1250','Workplace Communication',3,'COM-FPX1250 - Workplace Communication (3)'],
    ['phil-fpx3100','PHI-FPX3100','Ethical Dilemmas',3,'PHI-FPX3100'],
    ['nsc-fpx2000','NSC-FPX2000','Weather, Climate, and Society',3,'NSC-FPX2000'],
    ['eco-fpx1150','ECO-FPX1150','Personal Economics: Introduction to Financial Planning',3,'ECO-FPX1150'],
    ['bus-fpx4013','BUS-FPX4013','Organizational Structure, Learning, and Performance',3,'BUS-FPX4013 - Organizational Structure,'],
    ['mat-fpx2010','MAT-FPX2010','Practical Statistics',3,'MAT-FPX2010'],
    ['psy-social','PSYC-FPX2520','Social Psychology in Action',1.5,'PSYC-FPX2520']
  ];
  // Electives must total 25.5 program points = 51 quarter credits.
  // Current elective rows: SOC 3 + PSYC 2600 1.5 + BIO 1100 3 = 7.5 points. Need 18 more points.
  requirements.push(
    capReq('com-fpx1250','COM-FPX1250','Workplace Communication',3,C.catalog,catalogCap,'COM-FPX1250 - Workplace Communication (3)','elective','Electives'),
    capReq('nsc-fpx2000','NSC-FPX2000','Weather, Climate, and Society',3,C.courses,coursesCap,'NSC-FPX2000','elective','Electives'),
    capReq('eco-fpx1150','ECO-FPX1150','Personal Economics: Introduction to Financial Planning',3,C.courses,coursesCap,'ECO-FPX1150','elective','Electives'),
    capReq('bus-fpx4013','BUS-FPX4013','Organizational Structure, Learning, and Performance',3,C.catalog,catalogCap,'BUS-FPX4013 - Organizational Structure,','elective','Electives',{upper:true}),
    capReq('psyc-fpx2520','PSYC-FPX2520','Social Psychology in Action',1.5,C.courses,coursesCap,'PSYC-FPX2520','elective','Electives',{notes:'Proposed elective. The FlexPath course list includes PSYC-FPX2520.'}),
    capReq('art-fpx1000','ART-FPX1000','Understanding the Art Around Us',3,C.courses,coursesCap,'ART-FPX1000','elective','Electives'),
    capReq('bus-fpx4993','BUS-FPX4993','Business Capstone Project',3,C.courses,coursesCap,'BUS-FPX4993','capstone','Capstone',{upper:true,institutionalOnly:true,notes:'Capella says the capstone cannot be fulfilled by transfer or credit for prior learning and is taken in the final quarter. 3 program points = 6 quarter credits.'})
  );
  const points=requirements.reduce((n,r)=>n+r.credits,0)/2;
  const credits=requirements.reduce((n,r)=>n+r.credits,0);
  if(credits!==180)throw Error('Capella quarter credits '+credits+' points '+points+' requirements '+requirements.length);
  const program={
    kind:'pathway-kit-program',version:1,slug:'bs-business-administration-flexpath',modelId:'curriculum-capella-bs-business-administration-flexpath',
    routeIds:['capella-bs-business-administration-flexpath'],title:'Bachelor of Science in Business, Business Administration — FlexPath',level:'bachelor',
    catalog:'Capella University October 2026 University Catalog: BS in Business, Business Administration, FlexPath option',catalogUrl:'https://www.capella.edu/content/dam/capella/PDF/October_2026_University_Catalog.pdf',totalCredits:180,
    review:{status:'reviewed',reviewer:'DegreeSteps Capella FlexPath curriculum review',reviewedOn:CHECKED},
    policies:{
      transferMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[C.program,C.transfers],quotes:[quote(C.program,'0590157af63c9ade','135 Max transfer credits'),quote(C.transfers,'1e6c8ec8e1974ec1','A bachelor’s student can transfer in up to 135 quarter credits out of the 180 required to complete the program.')]},
      oneAwardPerSourceCourse:{value:true,basis:'Each outside course in this plan counts for one Capella requirement.',sourceIds:[C.transfers],quotes:[quote(C.transfers,'1e6c8ec8e1974ec1','Courses without a direct Capella match may be evaluated as electives in programs that include electives.')]}
    },
    quotes:[quote(C.program,'0590157af63c9ade','180 Total quarter credits'),quote(C.catalog,catalogCap,'At least 90 program points, including a minimum of'),quote(C.program,'0590157af63c9ade','2 Capella quarter credits = 1 program point')],
    modelFields:{
      coverage:'complete',completeExecutablePathway:true,catalogYear:'2026-2027',creditSystem:'quarter',
      catalogIdentity:{kind:'reviewed-current-catalog',label:'Capella University October 2026 University Catalog, BS Business Administration FlexPath',sourceUrl:'https://www.capella.edu/content/dam/capella/PDF/October_2026_University_Catalog.pdf',checkedOn:CHECKED},
      institutionMinCredits:45,externalMaxCredits:135,alternativeMaxCredits:135,upperMinCredits:54,majorMinInstitutionCredits:0,
      policySourceIds:[C.program,C.catalog,C.transfers,C.jumpstart,C.flexpath,C.tuition,C.cpl,C.courses],
      policyEvidence:{
        externalMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[C.transfers,C.program],quotes:[quote(C.transfers,'1e6c8ec8e1974ec1','A bachelor’s student can transfer in up to 135 quarter credits out of the 180 required to complete the program.')],scope:'Up to 135 of 180 quarter credits. FlexPath lists 68 max transfer points, which is the same 135 quarter credits.'},
        institutionMinCredits:{value:45,creditSystem:'quarter',sourceIds:[C.catalog],quotes:[quote(C.catalog,catalogCap,'Bachelor’s 45 quarter'),quote(C.catalog,catalogCap,'Students enrolled in any bachelor’s degree program in the FlexPath format must complete a minimum of'),quote(C.catalog,catalogCap,'22.5 program points at Capella University.')],scope:'Bachelor residency is 45 quarter credits. FlexPath states the same minimum as 22.5 program points.'},
        upperMinCredits:{value:54,creditSystem:'quarter',sourceIds:[C.courses],quotes:[quote(C.courses,coursesCap,'At least 90 program points, including a minimum of 27 program points from the 3000-level and above.')],scope:'27 FlexPath program points at the 3000 level and above equal 54 quarter credits.'},
        alternativeMaxCredits:{value:135,creditSystem:'quarter',sourceIds:[C.cpl,C.transfers],quotes:[quote(C.cpl,'2cd942c4265c0586','The total number of credits awarded toward a Capella bachelor’s degree through the transfer process, national examinations, ACE recommended credits, and prior learning assessment cannot exceed 75 percent of the total degree credit requirements.'),quote(C.transfers,'1e6c8ec8e1974ec1','ACE-recommended learning experiences including those earned through the military, Sophia for College Credit, StraighterLine and many more')],scope:'Combined transfer, exam, ACE and PLA credit cannot exceed 75 percent. Exam credit has a separate 45-quarter-credit maximum.'}
      },
      pricing:{model:'subscription',amount:2800,period:'12 weeks',currency:'USD',sourceIds:[C.program],sourceUrl:'https://www.capella.edu/online-business-degrees/bs-business-program/bachelors-business-administration/',checkedOn:CHECKED,
        quotes:[quote(C.program,'0590157af63c9ade','$2,800 per 12-week billing session'),quote(C.program,'0590157af63c9ade','$125 resource kit'),quote(C.program,'0590157af63c9ade','*This is only an estimate, effective July 13, 2026, and is subject to change.')],
        notes:['FlexPath tuition for this program is $2,800 per 12-week billing session, plus a $125 resource kit. Session count depends on pace and is not a guaranteed degree total.','Capella’s fastest-25-percent example is an estimate, not a promise.'],
        exclusions:['Books and supplies beyond the resource kit, if any, are not included.']},
      paceModel:'competency-subscription',
      pacePolicy:{sessionWeeks:12,sourceIds:[C.program,C.flexpath],basis:'FlexPath is self-paced inside 12-week billing sessions. You can take up to two courses at a time. No finish date is promised.'},
      rulesNotes:[
        'This plan is the FlexPath format. Credit rows use quarter credits: 2 quarter credits equal 1 FlexPath program point.',
        'Finish any Sophia courses before the first FlexPath session. Capella says FlexPath students must complete Sophia or other transfer work before starting.',
        'FlexPath admission needs a high school diploma or equivalent and at least 45 applied transfer credits, with a recommended GPA of 2.8, or at least 100 applied transfer credits.',
        'BUS-FPX2007 and the capstone cannot be earned by transfer or prior learning.',
        'Sophia’s Capella partner page awards 4.5 quarter credits for many 3-semester courses. Most FlexPath general-education courses in this plan are 6 quarter credits. Ask Capella how a 4.5-credit award applies before you rely on it.',
        'Capella Jumpstart can cover eligible Sophia general-education courses at no cost after you have a Capella username. Confirm the current course list with Capella.',
        'At least 45 quarter credits, including 54 upper-level quarter credits across the degree, follow the catalog rules above. Capella decides the final evaluation.'
      ],
      unresolved:[
        {message:'Ask Capella to evaluate transcripts and Sophia records before the first FlexPath session.',status:'personal-task',owner:'student',sourceIds:[C.jumpstart,C.transfers]},
        {message:'Ask Capella how a 4.5-quarter-credit Sophia award applies to a 6-quarter-credit FlexPath course.',status:'personal-task',owner:'student',sourceIds:[C.sophia,C.courses]},
        {message:'Ask Capella whether the $125 resource kit is charged once or on another schedule. The program page lists it beside the session price.',status:'personal-task',owner:'student',sourceIds:[C.program]}
      ]
    },
    modelSourceIds:[C.program,C.courses,C.catalog,C.transfers,C.jumpstart,C.flexpath,C.tuition,C.cpl,C.sophia],
    requirements
  };
  school.routes=[{id:program.routeIds[0],title:program.title,school:'Capella University',schoolId:'capella',level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'competency-subscription',url:'https://www.capella.edu/online-business-degrees/bs-business-program/bachelors-business-administration/',sourceId:C.program,degreeCredits:180,creditUnit:'quarter',status:'listed',checkedOn:CHECKED}];
  writeJ('content/pathway-kits/capella/school.json',school);
  writeJ('content/pathway-kits/capella/programs/'+program.slug+'.json',program);
  // Sophia’s partner page names GuidedPath codes. The FlexPath course list uses the matching -FPX codes.
  // Place those published partner rows on this FlexPath program only. Credit amounts still differ, so the
  // starting plan keeps the Capella course until Capella confirms how the award applies.
  const flexpathPlacements={
    'sophia-soph-0001-to-mat1050':'mat-fpx1050',
    'sophia-soph-0002-to-bio1000':'bio-fpx1000',
    'sophia-soph-0086-to-bus4014':'bus-fpx4014',
    'sophia-soph-0051-to-soc1150':'soc-fpx1150'
  };
  const equivalencies=readJ('content/pathway-kits/capella/equivalencies.json');
  for(const row of equivalencies.equivalencies){
    if(row.placements?.[program.slug]){
      delete row.placements[program.slug];
      if(!Object.keys(row.placements).length)delete row.placements;
    }
    const requirementId=flexpathPlacements[row.id];
    if(!requirementId)continue;
    row.placements={...(row.placements||{}),[program.slug]:{requirementId}};
  }
  writeJ('content/pathway-kits/capella/equivalencies.json',equivalencies);
  console.log('Capella',program.slug,credits);
}

writeFranklin();
writeCapella();
