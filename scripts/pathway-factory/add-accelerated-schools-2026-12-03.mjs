/**
 * Adds two degree-completion-friendly online plans found in the accelerated-program sweep (2026-12-03):
 *  - Claremont Lincoln University (WSCUC): B.A. in Organizational Leadership, Management concentration. A bachelor's
 *    DEGREE-COMPLETION program: admission needs 60 transferable semester credits (28 of them general education), the
 *    transfer maximum from all sources is 90, at least 30 credits (the residency courses) are taken at CLU.
 *    Ledger: CLU 2026-2027 Student Catalog. Pricing: Course-Based Cost Model ($270 per course, $50 resource fee per course,
 *    $125 application fee). Outside options: only rows from Sophia's CLU partner page (clu.sophia.org), which CLU's catalog
 *    names as accepted alternative credit. Category rows are placed in the matching general-education area or as
 *    lower-division electives and always need CLU's confirmation.
 *  - Colorado State University Global (HLC): B.S. in Business Management. Ledger: the CSU Global program page (ten core
 *    courses, ECN210/ECN215 prerequisites, 31 general-education credits, electives to 120) and the general-education page.
 *    Pricing: $385 per credit, $0 fees. Outside options: Sophia's CSU Global partner page rows already in the kit; exact
 *    course-code rows join by code, category rows are placed in their general-education area or as electives and need
 *    CSU Global's confirmation.
 * Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const CHECKED='2026-12-03',RECHECK='2027-03-03';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const readJ=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const writeJ=(f,v)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),JSON.stringify(v,null,2)+'\n');};
const writeEq=(f,eq)=>{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(root,f),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');};

function sourceFrom(id,title,capture,roles,edition,extra={}){
  const meta=readJ('content/source-captures/'+capture+'.json');
  return {id,title,url:meta.url,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK,documentSha256:meta.sha256,documentHashBasis:'sha256 of the captured page text',...extra};
}
function quoter(sources){
  const caps={};
  const text=id=>caps[id]??=norm(fs.readFileSync(path.join(root,sources.find(s=>s.id===id).capture),'utf8'));
  return (id,t)=>{if(!text(id).includes(norm(t)))throw Error('Quote not in '+id+': '+t);return {sourceId:id,text:t};};
}

/** Provider identities cite sources that live in other kits; copy each one this kit's rows need (as earlier kits do). */
function copyProviderSources(school,rows,reviewId){
  const providers=Object.fromEntries(fs.readdirSync(path.join(root,'content/pathway-kits/providers')).map(f=>[f,readJ('content/pathway-kits/providers/'+f)]));
  const sophia=Object.values(providers).find(p=>p.provider==='Sophia');
  const inProvider=id=>Object.values(providers).some(p=>(p.sources||[]).some(s=>s.id===id));
  const need=new Set();
  const walk=o=>{if(Array.isArray(o))o.forEach(walk);else if(o&&typeof o==='object')for(const [k,v] of Object.entries(o)){if(/sourceIds$/i.test(k)&&Array.isArray(v))v.forEach(x=>need.add(x));else walk(v);}};
  for(const code of new Set(rows.map(r=>r.code))){const c=sophia.courses.find(x=>x.code===code);if(c)walk(c);}
  const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
  for(const id of need){if(inProvider(id)||school.sources.some(s=>s.id===id))continue;
    for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(!fs.existsSync(f)||k===school.id)continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id&&!x.copiedFor);if(s){school.sources.push({...s,copiedFor:reviewId+':provider-identity',copiedFrom:k+'/school.json'});break;}}}
}
const rid=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

/* ---------------- Claremont Lincoln University ---------------- */
{
  const ID='claremont-lincoln',DIR='content/pathway-kits/'+ID,SLUG='ba-organizational-leadership-management';
  const school=readJ(DIR+'/school.json');
  const S={cat:'clu-catalog-2026-27',cbcm:'clu-cbcm-2026',tuition:'clu-tuition-financial-aid-2026',transfer:'clu-transfer-credit-policies',pla:'clu-prior-learning-assessment',adm:'clu-admissions-requirements',admMain:'clu-admissions-overview',bol:'clu-program-bol',sch:'clu-scholarships',wscuc:'wscuc-clu-profile',sophia:'claremont-lincoln-sophia-partner-page'};
  const CAT='CLU 2026-2027 Student Catalog (PDF), accessed 2026-12-03',WEB='CLU web page, accessed 2026-12-03';
  const fresh=[
    sourceFrom(S.cat,'Claremont Lincoln University 2026-2027 Student Catalog','bfb4157d87f42127',['curriculum','policy','accreditation'],CAT),
    sourceFrom(S.cbcm,'Claremont Lincoln University: Course-Based Cost Model (CBCM) FAQ','50c4946d6e710947',['pricing','policy'],WEB),
    sourceFrom(S.tuition,'Claremont Lincoln University: Tuition and financial aid','52267922fb46ce14',['pricing'],WEB),
    sourceFrom(S.transfer,'Claremont Lincoln University: Transfer credit policies','8233b820a4bb7e69',['policy'],WEB),
    sourceFrom(S.pla,'Claremont Lincoln University: Prior learning assessment','bdc4475adbeff7b9',['policy','program-page'],WEB),
    sourceFrom(S.adm,'Claremont Lincoln University: Admissions requirements','da543a10ce0b0d53',['policy'],WEB),
    sourceFrom(S.admMain,'Claremont Lincoln University: Admissions','694eb77d3b5aedd6',['program-page'],WEB),
    sourceFrom(S.bol,'Claremont Lincoln University: Bachelor of Arts in Organizational Leadership','ca8661176749039b',['program-page'],WEB),
    sourceFrom(S.sch,'Claremont Lincoln University: Scholarships','445a27368b1b39c1',['pricing'],WEB),
    sourceFrom(S.wscuc,'WSCUC institution profile: Claremont Lincoln University','1efcca3ef622feed',['accreditation'],'WSCUC directory (web), accessed 2026-12-03',{kind:'accreditor'})];
  for(const s of school.sources)if(s.id===S.sophia){s.checked=CHECKED;}
  school.checkedOn=CHECKED;
  school.sources=[...school.sources.filter(s=>!fresh.some(f=>f.id===s.id)),...fresh];
  const q=quoter(school.sources);
  school.programDefaults={format:'Online',modalities:['online'],paceModel:'course-term'};
  school.publish={path:'content/curricula/claremont-lincoln.json'};
  school.programOrder=[SLUG];
  school.policies={oneAwardPerSourceCourse:{value:true,sourceIds:[S.cat],quotes:[q(S.cat,'The course work does not duplicate, overlap, or regress previous work')],basis:'A Sophia course may be listed under several requirements, but one completion supplies its credits once: CLU does not accept duplicated coursework.'},
    transferMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.cat],quotes:[q(S.cat,'The maximum transfer limit from a combination of all sources is 90 semester credits.')]}};
  school.routes=[{id:'claremont-lincoln-ba-organizational-leadership-management',title:'B.A. in Organizational Leadership (Management concentration)',school:school.name,schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','finish-degree'],paceModel:'course-term',url:'https://claremontlincoln.edu/programs/bachelor-organizational-leadership/',sourceId:S.bol,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED}];

  const req=[];
  const base=(id,title,credits,extra)=>({id,title,credits,upper:false,institutionalOnly:false,...extra});
  const geQ=[q(S.cat,'General Education Credits Eligible for Transfer'),q(S.cat,'Students must have completed at least 28 general education credits to be admitted.')];
  const area=(prefix,label,n,credits,subgroup,areaQuote,note)=>{for(let i=1;i<=n;i++)req.push(base(prefix+'-'+i,label+(n>1?' · '+i+' of '+n:''),credits,{category:'general',group:'general-education',subgroup,areaRequirement:true,transferBlock:'admission-60',sourceIds:[S.cat],quotes:[...geQ,q(S.cat,areaQuote)],notes:note}));};
  area('gen-english','English Language, Communication, and Critical Thinking',2,3,'communication','English Language, Communication, and Critical Thinking - 9 semester credits','Completed before admission. CLU requires 9 credits in this area; 3 of them can be BFC 3312 Writing for Impact at CLU, so 6 come in transfer.');
  area('gen-quantitative','Quantitative reasoning (Scientific Inquiry and Quantitative Reasoning)',1,3,'math','Must include one Quantitative Reasoning course such as Mathematics, Statistics','Completed before admission. CLU’s 7-credit Scientific Inquiry and Quantitative Reasoning area must include one quantitative reasoning course.');
  area('gen-science','Scientific inquiry (Scientific Inquiry and Quantitative Reasoning)',1,3,'science','Scientific Inquiry and Quantitative Reasoning - 7 semester credits','Completed before admission: a physical or life science course.');
  area('gen-science-lab','Scientific inquiry: additional credit (Scientific Inquiry and Quantitative Reasoning)',1,1,'science','Scientific Inquiry and Quantitative Reasoning - 7 semester credits','The area totals 7 credits; this plan models the seventh credit as a 1-credit science lab. Any extra science credit counts.');
  area('gen-arts-humanities','Arts and Humanities',2,3,'humanities','Arts and Humanities - 6 semester credits','Completed before admission.');
  area('gen-social-science','Social Sciences',3,3,'social-science','Social Sciences - 9 semester credits','Completed before admission.');
  const elQ=[q(S.cat,'Have at least 60 transferable semester (90 quarter) credits including the necessary General Education requirements.'),q(S.cat,'A maximum of 60 lower-division semester credits will transfer')];
  for(let i=1;i<=12;i++){const c=i<=10?3:1;req.push(base('lower-elective-'+i,'Transfer elective (lower division) · '+i+' of 12',c,{category:'electives',group:'electives',subgroup:'transfer-electives',freeElective:true,selectionRequired:true,allocationOf:'transfer-electives',transferBlock:'admission-60',sourceIds:[S.cat,S.adm],quotes:elQ,notes:'Completed before admission. Brings transfer credit to the 60 semester credits CLU requires for standard admission (28 general education + 32 other transferable credits).'}));}
  const clu=(code,title,{group,subgroup,residency=false,extraQuotes=[],note})=>{const r=base(rid(code),title,3,{code,category:group==='general-education'?'general':'major',group,subgroup,upper:true,institutionalOnly:residency,sourceIds:[S.cat],quotes:[q(S.cat,code+' '+title+' (3 credits'),...extraQuotes]});
    if(!residency)r.institutionOptions=[{code,title,credits:3,upper:true,sourceIds:[S.cat]}];
    r.notes=note||(residency?'CLU residency course: taken at CLU; transfer, prior learning assessment and alternative credit cannot replace it.':'Taken at CLU in this plan.');req.push(r);return r;};
  const resQ=[q(S.cat,'Claremont Core® and Major Courses not Eligible for Transfer')];
  const ssQ=[q(S.cat,'CLU Student Success Courses: 6 credits (non-waivable)')];
  clu('BFC 3311','Learning Strategies for Career and Personal Growth',{group:'general-education',subgroup:'student-success',residency:true,extraQuotes:ssQ,note:'Required at CLU within the first three terms; also completes the Lifelong Learning and Self-Development general-education area.'});
  clu('BFC 3312','Writing for Impact',{group:'general-education',subgroup:'student-success',residency:true,extraQuotes:ssQ,note:'Required at CLU within the first three terms; also completes the last 3 credits of the English Language, Communication, and Critical Thinking area.'});
  for(const [c,t] of [['BOL 3311','Awareness Techniques for Effective Leadership'],['BOL 4314','Strategic Leadership for Collaboration'],['BOL 4315','Research Methods for Strategic Decisions'],['BOL 4316','Building Relations through Dialogue'],['BOL 4317','Creating a Thriving Workplace'],['BOL 4318','Leading Change in Dynamic Environments']])clu(c,t,{group:'claremont-core',subgroup:'claremont-core',residency:true,extraQuotes:resQ});
  for(const [c,t,res] of [['BOL 3305','Emotional Intelligence for Professional Growth'],['BOL 3312','Leadership Approaches for Modern Challenges'],['BOL 3313','Developing Authentic Leadership'],['BOL 3314','Maximizing Productivity through Time Management'],['BOL 4311','Leadership through Innovation',true],['BOL 4312','Foundations of Effective Mentoring']])clu(c,t,{group:'major-core',subgroup:'major-core',residency:Boolean(res),extraQuotes:res?resQ:[]});
  for(const [c,t] of [['BMG 3301','Principles of Management'],['BMG 3302','Project Management'],['BMG 3303','Financial Management'],['BMG 4304','Operations Management'],['BMG 4305','Strategic Management']])clu(c,t,{group:'concentration',subgroup:'management',extraQuotes:[q(S.cat,'The Concentration in Management')]});
  {const r=base('bol-4310','CLU Senior Seminar',3,{code:'BOL 4310',category:'major',group:'senior-seminar',subgroup:'senior-seminar',upper:true,institutionalOnly:true,sourceIds:[S.cat],quotes:[q(S.cat,'BOL 4310 CLU Senior Seminar (3 credits, final term registration only)'),...resQ],notes:'Final-term residency course, taken at CLU.'});req.push(r);}
  const total=req.reduce((s,r)=>s+r.credits,0);if(total!==120)throw Error('CLU total '+total);

  // Equivalencies: Sophia's CLU partner page. Category rows -> program-scoped placements (conditional).
  const eq=readJ(DIR+'/equivalencies.json');
  eq.conditionLibrary={...eq.conditionLibrary,
    'clu-disclose-at-admission':'CLU evaluates transfer credit at admission: disclose this course when you apply. After you start at CLU, all remaining required courses must be taken at CLU.',
    'clu-category-placement':'Sophia’s CLU page lists this course for a general-education area or as an elective, not as a named CLU course. Placed here for planning; CLU’s credit evaluation decides where it applies.',
    'clu-upper-division-named':'Sophia’s CLU page lists this course as “Elective/”'+' a named upper-division CLU course. CLU states that lower-division coursework cannot meet upper-division requirements, so ask CLU in writing whether it will be applied to the named course or only as an elective.'};
  for(const r of eq.equivalencies){r.mappingChecked=CHECKED;}
  const rows=eq.equivalencies.filter(r=>!String(r.id).startsWith('clu-plan-'));
  const sophia=new Map(rows.map(r=>[r.code,r]));
  const slots=prefix=>req.filter(r=>r.id.startsWith(prefix+'-')).map(r=>r.id);
  const areaOf={'English Language':'gen-english','Communication':'gen-english','Arts and Humanities or Critical Thinking':'gen-english','Arts and Humanities':'gen-arts-humanities','Quantitative Reasoning':'gen-quantitative','Social Science':'gen-social-science'};
  const newRows=[];const placed={};
  const add=(src,requirementId,cond,note)=>{const r=req.find(x=>x.id===requirementId);if(src.credits>r.credits)return;newRows.push({id:'clu-plan-'+src.code.toLowerCase()+'-'+requirementId,status:'published',provider:'Sophia',code:src.code,credits:src.credits,creditSystem:'semester',sourceIds:[S.sophia],evidence:'conditional',evidenceType:'provider-published-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:['sophia-partner-provider-published','clu-disclose-at-admission',cond],mappingChecked:CHECKED,mappingReviewId:'clu-plan-review-2026-12-03',quotes:src.quotes,scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId}},receivingTitle:r.title,extra:{upper:false,placementBasis:note,partnerReceivingText:src.extra?.partnerReceivingText}});placed[src.code]=(placed[src.code]||0)+1;};
  for(const src of rows){
    const text=src.extra?.partnerReceivingText||src.receivingTitle||'';
    if(/BMG4304/.test(text)){add(src,'bmg-4304','clu-upper-division-named','Sophia’s CLU page lists “'+text+'”.');continue;}
    if(/BOL3312/.test(text)){add(src,'bol-3312','clu-upper-division-named','Sophia’s CLU page lists “'+text+'”.');continue;}
    if(text==='Scientific Inquiry'){for(const id of src.credits===1?slots('gen-science-lab'):slots('gen-science').filter(x=>!x.startsWith('gen-science-lab')))add(src,id,'clu-category-placement','Sophia’s CLU page lists it as “Scientific Inquiry”.');continue;}
    const a=areaOf[text];
    if(a){for(const id of slots(a))add(src,id,'clu-category-placement','Sophia’s CLU page lists it as “'+text+'”.');continue;}
    if(text==='Elective'){for(const id of slots('lower-elective'))add(src,id,'clu-category-placement','Sophia’s CLU page lists it as “Elective”.');continue;}
  }
  eq.equivalencies=[...rows,...newRows];
  writeEq(DIR+'/equivalencies.json',eq);
  copyProviderSources(school,newRows,'clu-plan-review-2026-12-03');

  const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:'curriculum-'+ID+'-'+SLUG,routeIds:[school.routes[0].id],title:'Bachelor of Arts in Organizational Leadership (Management concentration)',level:'bachelor',catalog:'Claremont Lincoln University 2026-2027 Student Catalog',totalCredits:120,
    review:{status:'reviewed',reviewer:'Grok Bot (accelerated-program sweep)',reviewedOn:CHECKED},
    policies:{transferMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.cat,S.transfer],quotes:[q(S.cat,'The maximum transfer limit from a combination of all sources is 90 semester credits.')]}},
    quotes:[q(S.cat,'The Concentration in Management'),q(S.cat,'General Education/Transfer Credit/CPL 60 credits'),q(S.cat,'TOTAL 120 credits')],
    modelFields:{catalogYear:'2026-2027',
      catalogIdentity:{kind:'reviewed-current-catalog',label:'Claremont Lincoln University 2026-2027 Student Catalog',sourceUrl:school.sources.find(s=>s.id===S.cat).url,checkedOn:CHECKED},
      defaultProviders:['Sophia'],institutionMinCredits:30,upperMinCredits:60,majorMinInstitutionCredits:0,
      admissionRequirement:{minimumTransferCredits:60,minimumGeneralEducationCredits:28,conditionalMinimumTransferCredits:45,creditSystem:'semester',sourceIds:[S.cat,S.adm],quotes:[q(S.cat,'Have at least 60 transferable semester (90 quarter) credits including the necessary General Education requirements.'),q(S.cat,'Students must have completed at least 28 general education credits to be admitted.'),q(S.cat,'Students who possess a minimum of 45 transferable semester credits, with at least 18 credits meeting the general education requirements, may qualify for conditional admission.')],note:'Degree-completion program: the first 60 credits (including 28 general-education credits) are earned before admission. CLU lists accredited colleges, CLEP, AP, DSST, IB Higher Level, and ACE- or NCCRS-approved courses as transfer sources.'},
      policyEvidence:{
        externalMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.cat,S.transfer],quotes:[q(S.cat,'The maximum transfer limit from a combination of all sources is 90 semester credits.'),q(S.cat,'Transfer credit for undergraduate programs is capped at 75% of the total degree requirements')],scope:'Up to 90 of 120 semester credits from all transfer and alternative sources; at most 60 lower-division credits.'},
        institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[S.cat],quotes:[q(S.cat,'All students must complete a minimum of 30 credits (25% of the degree) at CLU which includes the Claremont Core® courses.')],scope:'At least 30 credits at CLU: BFC 3311, BFC 3312, the Claremont Core, BOL 4311 and the Senior Seminar.'},
        upperMinCredits:{value:60,creditSystem:'semester',sourceIds:[S.cat],quotes:[q(S.cat,'Lower-division coursework cannot fulfill upper-division requirements')],scope:'All 60 CLU program credits are 3000/4000-level courses. Lower-division transfer cannot meet them.'},
        alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[S.cat],quotes:[q(S.cat,'Alternative transfer credits can be used in addition to other transfer credits, but students cannot exceed the overall 90 semester credit transfer maximum.')],checkedOn:CHECKED,scope:'Alternative credit counts inside the 90-credit transfer maximum; prior learning assessment is limited to 30 credits.'}},
      pricing:{model:'per-credit',amount:90,currency:'USD',period:'credit',fees:[{id:'resource-fee',label:'Resource fee',amount:50,per:'course',currency:'USD'},{id:'application-fee',label:'Undergraduate application fee (includes credit evaluation)',amount:125,per:'one-time',currency:'USD'}],sourceIds:[S.cbcm,S.tuition],sourceUrl:school.sources.find(s=>s.id===S.cbcm).url,checkedOn:CHECKED,
        quotes:[q(S.cbcm,'Under the CBCM, undergraduate courses are priced at $270 per course.'),q(S.cbcm,'At $270 per course, the total cost for students who require the full 60 credits is $5,400.'),q(S.cbcm,'A $50 per course resource fee is applied'),q(S.cbcm,'New bachelor’s students pay a one-time application fee of $125')],
        notes:['$270 per 3-credit course ($90 per credit as arithmetic), plus a $50 resource fee per course and a one-time $125 application fee.'],exclusions:['Textbooks (CLU estimates $100–$200 per course) are not included.','Bachelor’s students under the cost model cannot add other institutional discounts.']},
      completionTimeClaims:[{claim:'Full-time: 24 months',sourceIds:[S.bol],quotes:[q(S.bol,'Full-time: 24 months')]},{claim:'A full-time student can earn a degree in as little as 13 months.',sourceIds:[S.admMain],quotes:[q(S.admMain,'A full-time student can earn a degree in as little as 13 months.')]},{claim:'A full-time student can earn a degree in as little as 12 months.',sourceIds:[S.pla],quotes:[q(S.pla,'A full-time student can earn a degree in as little as 12 months.')]}],
      paceModel:'course-term',learningFormat:'Online, asynchronous 8-week terms',competencyBased:false,selfPaced:false,
      pacePolicy:{termWeeks:8,termsPerYear:6,fullTimeCoursesPerTerm:2,sourceIds:[S.cat],basis:'Six 8-week terms a year; full-time is two courses per term, and more needs an approved overload petition.'},
      paceSourceUrl:school.sources.find(s=>s.id===S.cat).url,
      policySourceIds:[S.cat,S.transfer,S.adm,S.pla,S.sophia],
      coverage:'complete',completeExecutablePathway:false,
      coverageLabel:'Complete 120-credit B.A. in Organizational Leadership (Management) ledger from CLU’s 2026-2027 catalog: 60 transfer credits required before admission and 60 CLU upper-division credits, with outside options only from Sophia’s CLU partner page.',
      curriculumSections:[
        {id:'admission-transfer',title:'Before admission: 60 transfer credits (28 general education + 32 other)',parentId:'general',requirementIds:req.filter(r=>r.transferBlock).map(r=>r.id),sourceId:S.cat},
        {id:'student-success',title:'Student Success Foundational Courses (6 credits, at CLU)',parentId:'general',requirementIds:['bfc-3311','bfc-3312'],sourceId:S.cat},
        {id:'claremont-core',title:'Claremont Core® Courses (18 credits, at CLU)',parentId:'major',requirementIds:req.filter(r=>r.group==='claremont-core').map(r=>r.id),sourceId:S.cat},
        {id:'major-core',title:'Major Core Courses (18 credits)',parentId:'major',requirementIds:req.filter(r=>r.group==='major-core').map(r=>r.id),sourceId:S.cat},
        {id:'concentration',title:'Management Concentration (15 credits)',parentId:'major',requirementIds:req.filter(r=>r.group==='concentration').map(r=>r.id),sourceId:S.cat},
        {id:'senior-seminar',title:'CLU Senior Seminar (3 credits, final term)',parentId:'major',requirementIds:['bol-4310'],sourceId:S.cat}],
      rulesNotes:[
        'Degree-completion program: CLU’s standard admission requires 60 transferable semester credits, including at least 28 general-education credits (conditional admission from 45 credits with 18 general-education credits).',
        'Transfer from all sources is capped at 90 semester credits (75% of the degree) and at most 60 lower-division credits. At least 30 credits are taken at CLU: BFC 3311, BFC 3312, the six Claremont Core courses, BOL 4311 and the Senior Seminar.',
        'Applicants must disclose all transfer credit at admission; after matriculation, remaining degree courses are taken at CLU. Outside courses in this plan are therefore finished before you apply.',
        'Outside options come only from Sophia’s CLU partner page. CLU’s catalog lists Sophia, StraighterLine, Study.com and Coursera as accepted alternative credit but publishes no course-by-course table, so every option needs CLU’s confirmation.',
        'CLU’s own pages give different completion times: “Full-time: 24 months” (program page), “as little as 13 months” (admissions page) and “as little as 12 months” (prior learning page). The plan does not pick one.'],
      unresolved:[],
      policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[S.cat],quotes:[q(S.cat,'Alternative transfer credits can be used in addition to other transfer credits, but students cannot exceed the overall 90 semester credit transfer maximum.')],checkedOn:CHECKED,message:'Alternative credit counts inside CLU’s 90-credit transfer maximum; no separate alternative-credit limit is published.'}]},
    requirements:req.map(({transferBlock,...r})=>r)};
  writeJ(DIR+'/programs/'+SLUG+'.json',program);
  writeJ(DIR+'/school.json',school);
  console.log(JSON.stringify({school:ID,requirements:req.length,rows:newRows.length,placedCourses:Object.keys(placed).length}));
}

/* ---------------- Colorado State University Global ---------------- */
{
  const ID='csu-global',DIR='content/pathway-kits/'+ID,SLUG='bs-business-management';
  const school=readJ(DIR+'/school.json');
  const S={prog:'csu-global-bs-business-management-page',ge:'csu-global-general-education-page',tuition:'csu-global-tuition-cost-2026',transfer:'csu-global-transfer-students-2026-12',sophia:'csu-global-sophia-partner-page'};
  const WEB='CSU Global web page, accessed 2026-12-03';
  const transferSrc={id:S.transfer,title:'Colorado State University Global: Transfer students (transfer credit limits)',url:'https://csuglobal.edu/admissions/transfer-students',capture:'content/source-captures/cdab3c57284c96c6.txt',kind:'university',roles:['policy'],checked:'2026-12-01',edition:'CSU Global admissions transfer page (web), accessed 2026-12-01',recheckBy:'2027-03-01',documentSha256:readJ('content/source-captures/cdab3c57284c96c6.json').sha256,documentHashBasis:'sha256 of the captured page text'};
  const fresh=[
    sourceFrom(S.prog,'CSU Global: Online Bachelor’s in Business Management (program requirements, cost per credit, transfer)','d6453e6eb4250716',['curriculum','program-page','pricing'],WEB),
    sourceFrom(S.ge,'CSU Global: General education requirements (gtPathways)','884c53ac2c959463',['curriculum','policy'],WEB),
    sourceFrom(S.tuition,'CSU Global: Tuition and costs','8d964655b8595b68',['pricing'],WEB),transferSrc];
  school.checkedOn=CHECKED;
  school.sources=[...school.sources.filter(s=>!fresh.some(f=>f.id===s.id)),...fresh];
  const q=quoter(school.sources);
  school.programDefaults={format:'Online',modalities:['online'],paceModel:'course-term'};
  school.publish={path:'content/curricula/csu-global.json'};
  school.programOrder=[SLUG];
  school.policies={oneAwardPerSourceCourse:{value:true,sourceIds:[S.prog],quotes:[q(S.prog,'Remaining credits to reach 120 total credits')],basis:'A provider course may be listed under several requirements, but one completion supplies its credits once toward the 120 credits.'},
    transferMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.transfer],quotes:[q(S.transfer,'Up to 90 total transfer credits may be accepted')]}};
  school.routes=[{id:'csu-global-bs-business-management',title:'B.S. in Business Management',school:school.name,schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',url:'https://csuglobal.edu/academic-programs/undergraduate-degrees/bachelors-degree-business-management',sourceId:S.prog,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED}];
  const req=[];const geQ=[q(S.ge,'CSU Global General Education classes required:'),q(S.prog,'General Education Courses 31 Credits')];
  const ge=(id,title,credits,subgroup,lineQuote,note,code)=>req.push({id,...(code?{code}:{}),title,credits,category:'general',group:'general-education',subgroup,upper:false,institutionalOnly:false,areaRequirement:!code,sourceIds:[S.ge,S.prog],quotes:[...geQ,q(S.ge,lineQuote)],notes:note});
  ge('eng101','Composition I',3,'communication','2 English','One of the two English courses; CSU Global’s gtPathways course is ENG101 Composition I.','ENG101');
  ge('eng102','Composition II',3,'communication','2 English','The second English course; CSU Global’s gtPathways course is ENG102 Composition II.','ENG102');
  ge('gen-humanities-1','Humanities · 1 of 2',3,'humanities','2 Humanities','General-education humanities course.');
  ge('gen-humanities-2','Humanities · 2 of 2',3,'humanities','2 Humanities','General-education humanities course.');
  ge('gen-math','Mathematics',3,'math','1 Math','One general-education math course (CSU Global lists MTH109, MTH122 and MTH156 for gtPathways).');
  ge('gen-history','History',3,'history','1 History','One history course (CSU Global lists HST201 and HST202 for gtPathways).');
  ge('gen-social-science','Social Science',3,'social-science','1 Social Science','One social-science course.');
  ge('gen-science-1','Science · 1 of 2',3,'science','2 Science','General-education science course.');
  ge('gen-science-2','Science · 2 of 2',3,'science','2 Science','General-education science course.');
  ge('gen-science-lab','Science lab (1 credit)',1,'science','2 Science','CSU Global lists 31 general-education credits across ten courses. This plan models the extra credit as a 1-credit science lab, matching the “GE Natural Science Lab Only” rows on Sophia’s CSU Global page; confirm with CSU Global.');
  ge('gen-flex','Humanities, Social Science or History',3,'flex','1 Humanities OR Social Science OR History','One more humanities, social-science or history course.');
  const coreQ=q(S.prog,'The Bachelor of Science in Business Management program consists of ten 3-credit courses, listed in the suggested order of completion, plus two 3-credit prerequisites, ECN210 – Microeconomic Principles and ECN215 – Macroeconomic Principles.');
  for(const [code,title] of [['ECN210','Microeconomic Principles'],['ECN215','Macroeconomic Principles']])req.push({id:code.toLowerCase(),code,title,credits:3,category:'major',group:'prerequisites',subgroup:'prerequisites',upper:false,institutionalOnly:false,sourceIds:[S.prog],quotes:[coreQ],institutionOptions:[{code,title,credits:3,upper:false,sourceIds:[S.prog]}],notes:'Required 3-credit prerequisite for the business management core.'});
  for(const [code,title] of [['ORG300','Applying Leadership Principles'],['MGT300','Principles of Management'],['MGT305','Introduction to International Business'],['MGT315','Business Law'],['FIN300','Principles of Finance for the Private Sector'],['MGT350','Business Policy and Strategy'],['MGT351','Organizational Innovation and Change'],['MGT410','Project Management'],['MGT405','Management in the Global Economy'],['MGT481','Capstone: Business Management and Strategy']])
    req.push({id:code.toLowerCase(),code,title,credits:3,category:'major',group:'core',subgroup:'core',upper:true,institutionalOnly:false,sourceIds:[S.prog,S.transfer],quotes:[q(S.prog,code+' - '+title),coreQ],institutionOptions:[{code,title,credits:3,upper:true,sourceIds:[S.prog]}],notes:'Core course, taken at CSU Global in this plan.'});
  const elQ=[q(S.prog,'Remaining credits to reach 120 total credits'),q(S.transfer,'For a program with a 30-credit major, a student could transfer in all 31 General Education requirements and 59 elective credits')];
  // CSU Global caps non-traditional credit (credit by exam, prior learning; Sophia is ACE-reviewed) at 60. General education (31),
  // the two prerequisites (6), electives 1-7 (21) and the two 1-credit electives (2) use exactly 60, so electives 8-17 are open
  // slots: regionally accredited college transfer credit (up to 64 from community colleges) or CSU Global courses.
  const OPEN=new Set(Array.from({length:10},(_,k)=>'elective-'+(k+8)));
  for(let i=1;i<=19;i++){const c=i<=17?3:1,id='elective-'+i,title='Elective · '+i+' of 19';
    if(OPEN.has(id)){req.push({id,title,credits:c,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,freeElective:true,slot:{kind:'free-elective',label:'Any elective: college transfer credit or a CSU Global course'},sourceIds:[S.prog,S.transfer],quotes:[...elQ,q(S.transfer,'up to 60 credits from non-traditional sources such as credit-by-exam or prior learning experiences')],notes:'Open elective. CSU Global accepts at most 60 non-traditional credits, and this plan already uses 60 Sophia credits, so this slot needs regionally accredited college credit (up to 64 from community colleges) or a CSU Global course.'});continue;}
    req.push({id,title,credits:c,category:'electives',group:'electives',subgroup:'electives',upper:false,institutionalOnly:false,freeElective:true,selectionRequired:true,allocationOf:'electives',sourceIds:[S.prog,S.transfer],quotes:elQ,notes:'Elective credit to reach 120 credits (53 credits in this plan). An optional specialization can use these credits.'});}
  const total=req.reduce((s,r)=>s+r.credits,0);if(total!==120)throw Error('CSUG total '+total);
  const eq=readJ(DIR+'/equivalencies.json');
  eq.conditionLibrary={...eq.conditionLibrary,'csug-category-placement':'Sophia’s CSU Global page lists this course for a general-education area or as an elective, not as a named CSU Global course. Placed here for planning; CSU Global’s transcript evaluation decides where it applies.'};
  const rows=eq.equivalencies.filter(r=>!String(r.id).startsWith('csug-plan-'));
  const newRows=[];
  const add=(src,requirementId,note)=>{const r=req.find(x=>x.id===requirementId);if(src.credits>r.credits)return;newRows.push({id:'csug-plan-'+src.code.toLowerCase()+'-'+requirementId,status:'published',provider:'Sophia',code:src.code,credits:src.credits,creditSystem:'semester',sourceIds:[S.sophia],evidence:'conditional',evidenceType:'provider-published-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionIds:['sophia-partner-provider-published','csug-category-placement'],mappingChecked:CHECKED,mappingReviewId:'csug-plan-review-2026-12-03',quotes:src.quotes,scope:{programs:[SLUG]},placements:{[SLUG]:{requirementId}},receivingTitle:r.title,extra:{upper:false,placementBasis:note}});};
  const ids=p=>req.filter(r=>r.id.startsWith(p)).map(r=>r.id);
  const byCode={HST201:'gen-history',HST202:'gen-history',MTH122:'gen-math',MTH156:'gen-math',SOC101:'gen-social-science',PSY235:'gen-social-science',HUM101:'gen-humanities',BIO121:'gen-science',COM200:'gen-humanities'};
  for(const src of rows){
    const t=src.receivingTitle||'',code=src.receivingCode||'';
    if(code==='ENG101'||code==='ENG102'||code==='ECN210'||code==='ECN215')continue; // join by code
    const target=byCode[code]||(t==='GE Arts and Humanities'?'gen-humanities':t==='GE Natural Science (No Lab)'?'gen-science':t==='GE Natural Science Lab Only'?'gen-science-lab':t==='GE Math'?'gen-math':/^GE Social/.test(t)?'gen-social-science':t==='Elective'?'elective':null);
    if(!target)continue;
    let slotIds=(target==='gen-science'?ids('gen-science-').filter(x=>x!=='gen-science-lab'):target==='gen-humanities'?ids('gen-humanities-'):ids(target)).filter(x=>!OPEN.has(x));
    if(['gen-humanities','gen-social-science','gen-history'].includes(target))slotIds=[...slotIds,'gen-flex'];
    const label=code?code+(t?' '+t:''):t;
    for(const id of slotIds)add(src,id,'Sophia’s CSU Global page lists it as “'+label+'”.');
  }
  eq.equivalencies=[...rows,...newRows];
  writeEq(DIR+'/equivalencies.json',eq);
  copyProviderSources(school,[...rows.filter(r=>r.status==='published'),...newRows],'csug-plan-review-2026-12-03');
  const program={kind:'pathway-kit-program',version:1,slug:SLUG,modelId:'curriculum-'+ID+'-'+SLUG,routeIds:[school.routes[0].id],title:'Bachelor of Science in Business Management',level:'bachelor',catalog:'CSU Global B.S. in Business Management program page (web), checked 2026-12-03',totalCredits:120,
    review:{status:'reviewed',reviewer:'Grok Bot (accelerated-program sweep)',reviewedOn:CHECKED},
    policies:{transferMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.transfer,S.prog],quotes:[q(S.transfer,'Up to 90 total transfer credits may be accepted'),q(S.prog,'Transfer up to 90 credits, including military service and career experience.')]}},
    quotes:[q(S.prog,'Total credits 120'),q(S.prog,'Core Degree Courses 30 Credits'),q(S.prog,'General Education Courses 31 Credits')],
    modelFields:{catalogYear:'Current program page, checked 2026-12-03',
      catalogIdentity:{kind:'reviewed-current-catalog',label:'CSU Global B.S. in Business Management program page (web), checked 2026-12-03',sourceUrl:school.sources.find(s=>s.id===S.prog).url,checkedOn:CHECKED},
      defaultProviders:['Sophia'],institutionMinCredits:30,upperMinCredits:0,majorMinInstitutionCredits:0,
      policyEvidence:{
        externalMaxCredits:{value:90,creditSystem:'semester',sourceIds:[S.transfer],quotes:[q(S.transfer,'Up to 90 total transfer credits may be accepted, including up to 64 credits from community colleges and up to 60 credits from non-traditional sources such as credit-by-exam or prior learning experiences.')],scope:'Up to 90 of 120 credits in transfer, including up to 60 from non-traditional sources (credit by exam, prior learning).'},
        institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[S.transfer],quotes:[q(S.transfer,'For a program with a 30-credit major, a student could transfer in all 31 General Education requirements and 59 elective credits and only need to complete 30 major credits at CSU Global.')],scope:'120 credits minus the 90-credit transfer maximum: the 30 core credits are completed at CSU Global.'},
        alternativeMaxCredits:{value:60,creditSystem:'semester',sourceIds:[S.transfer],quotes:[q(S.transfer,'up to 60 credits from non-traditional sources such as credit-by-exam or prior learning experiences')],checkedOn:CHECKED,scope:'CSU Global names credit by exam and prior learning as non-traditional sources (up to 60). Whether Sophia credit counts in that 60 is not stated; ask CSU Global.'}},
      alternativeMaxCredits:60,alternativeCapSourceIds:[S.transfer],
      pricing:{model:'per-credit',amount:385,period:'credit',currency:'USD',fees:[],sourceIds:[S.tuition,S.prog],sourceUrl:school.sources.find(s=>s.id===S.tuition).url,checkedOn:CHECKED,quotes:[q(S.tuition,'Cost Per Credit: $385'),q(S.tuition,'Fees: $0'),q(S.tuition,'Once enrolled at CSU Global, we guarantee your tuition rate will remain the same from your first class to your last.')],notes:['$385 per credit with no fees; CSU Global guarantees the rate from first class to last.'],exclusions:['Textbooks and course materials are not included.','Military and partner discounts are not applied.']},
      paceModel:'course-term',learningFormat:'Online, asynchronous 8-week courses',competencyBased:false,selfPaced:false,
      pacePolicy:{termWeeks:8,sourceIds:[S.prog],basis:'8-week asynchronous courses with monthly start dates.'},
      paceSourceUrl:school.sources.find(s=>s.id===S.prog).url,
      policySourceIds:[S.prog,S.ge,S.transfer,S.sophia],
      coverage:'complete',completeExecutablePathway:false,
      coverageLabel:'Complete 120-credit B.S. in Business Management ledger from CSU Global’s program and general-education pages, with outside options only from Sophia’s CSU Global partner page.',
      curriculumSections:[
        {id:'general-education',title:'General Education (31 credits)',parentId:'general',requirementIds:req.filter(r=>r.group==='general-education').map(r=>r.id),sourceId:S.ge},
        {id:'prerequisites',title:'Core prerequisites (6 credits)',parentId:'major',requirementIds:['ecn210','ecn215'],sourceId:S.prog},
        {id:'core',title:'Core Degree Courses (30 credits)',parentId:'major',requirementIds:req.filter(r=>r.group==='core').map(r=>r.id),sourceId:S.prog},
        {id:'electives',title:'Electives (53 credits)',parentId:'elective',requirementIds:req.filter(r=>r.group==='electives').map(r=>r.id),sourceId:S.prog}],
      rulesNotes:[
        'CSU Global accepts up to 90 transfer credits toward a 120-credit bachelor’s, including up to 64 from community colleges and up to 60 from non-traditional sources such as credit by exam or prior learning.',
        'The ten core courses (30 credits) are taken at CSU Global in this plan, matching CSU Global’s own example of transferring the general education and electives and completing a 30-credit major.',
        'Outside options come only from Sophia’s CSU Global partner page. Rows that name a CSU Global course code (for example ENG101, ECN210) join that course; category rows are placed in their general-education area or as electives. Sophia, not CSU Global, publishes these matches, so each needs CSU Global’s confirmation.',
        'CSU Global lists 31 general-education credits; this plan models them as ten 3-credit courses plus a 1-credit science lab.',
        'Students outside Colorado may need additional general-education credits for their state.'],
      unresolved:[],policyReview:[]},
    requirements:req};
  writeJ(DIR+'/programs/'+SLUG+'.json',program);
  writeJ(DIR+'/school.json',school);
  console.log(JSON.stringify({school:ID,requirements:req.length,rows:newRows.length}));
}

/* ---------------- Estimate rates ---------------- */
{
  const f='content/estimates/plan-estimate-rates.json',rates=readJ(f);
  const srcs=[{id:'clu-cbcm-2026',title:'Claremont Lincoln University Course-Based Cost Model ($270 per course, $50 resource fee, $125 application fee)',url:'https://claremontlincoln.edu/cbcm/',checkedOn:CHECKED},
    {id:'csu-global-tuition-cost-2026',title:'CSU Global tuition and costs ($385 per credit, $0 fees)',url:'https://csuglobal.edu/tuition-aid/tuition-cost',checkedOn:CHECKED}];
  for(const s of srcs){const i=rates.sources.findIndex(x=>x.id===s.id);if(i>=0)rates.sources[i]=s;else rates.sources.push(s);}
  const entries=[
    {id:'claremont-lincoln-cbcm-2026',modelIds:['curriculum-claremont-lincoln-ba-organizational-leadership-management'],school:'Claremont Lincoln University',modality:'online',creditSystem:'semester',degreeUnits:120,catalogs:['2026-2027'],
      tuition:{type:'per-credit',rate:90},feesPerUnit:16.67,feesPerTerm:0,oneTimeFees:125,
      feeBreakdown:[{label:'Resource fee ($50 per 3-credit course)',amount:16.67,frequency:'per-unit'},{label:'Undergraduate application fee',amount:125,frequency:'one-time'}],
      pace:{min:3,max:9,defaultMin:6,defaultMax:6},termLabel:'8-week term',termMonths:1.84615385,sourceIds:['clu-cbcm-2026'],
      missing:['CLU charges $270 per 3-credit course; the estimate shows that as $90 per credit, and the $50 per-course resource fee as about $16.67 per credit.','Textbooks (CLU estimates $100–$200 per course) are not included. Bachelor’s students under this cost model cannot add other institutional discounts.','Full-time is two courses (6 credits) per 8-week term; more needs an approved overload petition. CLU’s own completion claims differ (24 months, 13 months, 12 months).']},
    {id:'csu-global-online-2026',modelIds:['curriculum-csu-global-bs-business-management'],school:'Colorado State University Global',modality:'online',creditSystem:'semester',degreeUnits:120,catalogs:['Current program page, checked 2026-12-03'],
      tuition:{type:'per-credit',rate:385},feesPerUnit:0,feesPerTerm:0,oneTimeFees:0,feeBreakdown:[{label:'Fees (CSU Global lists $0)',amount:0,frequency:'one-time'}],
      pace:{min:3,max:9,defaultMin:6,defaultMax:6},termLabel:'8-week course session',termMonths:1.84615385,sourceIds:['csu-global-tuition-cost-2026'],
      missing:['Uses the $385 undergraduate rate; military and partner discounts are not applied.','Textbooks and course materials are not included.','Courses are 8 weeks with monthly starts; the default pace assumes two 3-credit courses per 8-week session.']}];
  // Reviewed Phoenix rates stay last (scripts/phoenix-graduate-metadata.mjs --check --apply-rates).
  for(const e of entries){const i=rates.entries.findIndex(x=>x.id===e.id);if(i>=0)rates.entries[i]=e;else{const ph=rates.entries.findIndex(x=>/^phoenix-.*-reviewed$/.test(x.id));if(ph>=0)rates.entries.splice(ph,0,e);else rates.entries.push(e);}}
  writeJ(f,rates);
}
