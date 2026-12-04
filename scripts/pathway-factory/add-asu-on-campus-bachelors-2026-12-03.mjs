/**
 * Adds on-campus (official campus, not Tempe for these majors) versions of the five ASU Online bachelor's plans.
 * Same 2026-2027 plan-code checksheets as the Online set (confirmed: captures match). Tuition is the official
 * fall 2026 all-campus schedule (resident, nonresident). WUE does not apply for students admitted fall 2026 or later.
 * ULC, CLEP and DSST options are reused (scope extended to the campus slugs) with the same conservative cap.
 * Idempotent: re-running rewrites the same campus files and leaves the Online programs in place.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='asu',kitDir=path.join(root,'content/pathway-kits',ID);
const read=f=>JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8'));
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const CHECKED='2026-12-03',RECHECK='2027-03-03';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const school=read('school.json');
const src=(id,title,capture,roles,edition)=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK});
const CAT='ASU Academic Catalog page (web), accessed 2026-12-03';
const DEG='ASU degree search program page (web), accessed 2026-12-03';
const ADM='ASU Admission page (web), accessed 2026-12-03';
const S={
 nr:'asu-fall-2026-campus-nonresident-tuition',res:'asu-fall-2026-campus-resident-tuition',
 wue:'asu-wue-2026',cost:'asu-tuition-cost-2026',your:'asu-yourtuition-2026-27',
 babus:'asu-degree-page-babusbaba',psych:'asu-degree-page-aspgsbs',it:'asu-degree-page-tsiftbs',
 ccj:'asu-degree-page-ppcrimjbs',hcap:'asu-degree-page-nhhcdbs'};
const newSources=[
 src(S.nr,'ASU Academic Catalog: Fall 2026 non-resident undergraduate degree program tuition and fees (all campuses)','34928834b89ec095',['pricing'],CAT),
 src(S.res,'ASU Academic Catalog: Fall 2026 resident undergraduate degree program tuition and fees (all campuses)','81c7608719d99bbe',['pricing'],CAT),
 src(S.wue,'ASU Admission: Western Undergraduate Exchange (WUE)','5142324c074c8af2',['pricing','policy'],ADM),
 src(S.cost,'ASU Tuition: Standard tuition costs','cc97c8d90f1e21ee',['pricing'],'ASU tuition.asu.edu page (web), accessed 2026-12-03'),
 src(S.your,'ASU Students: 2026-2027 tuition update','e785451c972fffb3',['pricing'],'ASU students.asu.edu page (web), accessed 2026-12-03'),
 src(S.babus,'ASU degree search: Business (Business Administration), BA (BABUSBABA)','0017f23f9629e507',['program-page'],DEG),
 src(S.psych,'ASU degree search: Psychology, BS (ASPGSBS, New College)','8d0264a3ab55635f',['program-page'],DEG),
 src(S.it,'ASU degree search: Information Technology, BS (TSIFTBS)','f3c92b32a647eead',['program-page'],DEG),
 src(S.ccj,'ASU degree search: Criminology and Criminal Justice, BS (PPCRIMJBS)','9467b36d694f3643',['program-page'],DEG),
 src(S.hcap,'ASU degree search: Health Care Administration and Policy, BS (NHHCDBS)','97175772cc8b7963',['program-page'],DEG)];
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;s.captureSha256=meta.sha256;if(!meta.documentSha256)s.documentHashBasis='sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};

const q={
 nrTuition:must(S.nr,'Non-Resident Undergraduate Tuition $1,488 $2,976 $4,464 $5,952 $7,440 $8,928 $10,416 $11,904 $13,392 $14,880 $16,368 $17,858'),
 surcharge:must(S.nr,'Tuition Surcharge 25 50 75 100 125 150 175 175 175 175 175 175'),
 fee2:must(S.nr,'Undergraduate College Fee 2 17 34 51 68 85 102 119 136 153 170 187 205'),
 fee1:must(S.nr,'Undergraduate College Fee 1 0 0 0 0 0 0 0 0 0 0 0 0'),
 fee3:must(S.nr,'Undergraduate College Fee 3 62 124 186 248 310 372 434 496 558 620 682 745'),
 fee5:must(S.nr,'Undergraduate College Fee 5 91 182 273 364 455 546 637 728 819 910 1,001 1,095'),
 sif:must(S.nr,'Student-initiated Fee (4) 203 203 203 203 203 203 404 404 404 404 404 404'),
 atf:must(S.nr,'Advanced Technology Fee (6) 50 50 50 50 50 50 100 100 100 100 100 100'),
 feeYear:must(S.nr,'represent tuition and fees as currently approved for the 2026-2027 academic year.'),
 fee2includes:must(S.nr,'The College humanities and social sciences, New College sciences, CISA sciences, Public Service and Community Solutions, Global Futures and University College'),
 fee1includes:must(S.nr,'Includes: Education, New College humanities and social sciences, CISA humanities and social sciences'),
 fee3includes:must(S.nr,'Health Solutions, Technology for Public Health'),
 fee5includes:must(S.nr,'Engineering (5) , Business, and Nursing and Health Innovation (5)'),
 allCampuses:must(S.nr,'Non-Resident Undergraduate Degree Program and Nondegree-seeking All Campuses'),
 resTuition:must(S.res,'Resident Undergraduate Tuition $870 $1,740 $2,610 $3,480 $4,350 $5,220 $6,089'),
 resAnnual:must(S.your,'For Arizona residents enrolled in an on-campus undergraduate degree program at ASU’s Downtown Phoenix, Polytechnic, Tempe or West Valley campus, base tuition will be $12,177.'),
 nrAnnual:must(S.your,'For nonresident students enrolled in an on-campus undergraduate degree program at ASU’s Downtown Phoenix, Polytechnic, Tempe or West Valley campus, base tuition will be $35,715.'),
 wueEnd:must(S.wue,'Beginning with students admitted for fall 2026, ASU will no longer participate in the WUE program.'),
 wuePrior:must(S.wue,'Students admitted to ASU under the Western Undergraduate Exchange, or WUE, program in spring 2026 or earlier will continue to receive the WUE tuition rate for the duration of their undergraduate program, provided they maintain continuous enrollment and meet renewal criteria.'),
 scholarship:must(S.wue,'Unlike WUE, the ASU Commitment Scholarship is open to f irst-year * , out-of-state (not Arizona) U.S. citizens , regardless of their state of residency, campus choice or major.'),
 transferAid:must(S.wue,'Transfer students are not eligible for the ASU Commitment Scholarship.'),
 discount:must(S.cost,'First-year and sophomore students in the Polytechnic School and New College receive 10% discount on tuition.'),
 locBabus:must(S.babus,'Locations Polytechnic (opens in new window) , West Valley (opens in new window) , Online (opens in new window)'),
 locPsych:must(S.psych,'Locations West Valley (opens in new window) , Online (opens in new window)'),
 locIt:must(S.it,'Locations Polytechnic (opens in new window) , Online (opens in new window)'),
 locCcj:must(S.ccj,'Locations Downtown Phoenix (opens in new window) , West Valley (opens in new window) , Online (opens in new window)'),
 locHcap:must(S.hcap,'Locations Downtown Phoenix (opens in new window) , Online (opens in new window)')};

const PROGRAMS=[
 {online:'ba-business-administration',slug:'ba-business-administration-campus',page:S.babus,loc:q.locBabus,
  campus:'Polytechnic',titleSuffix:' (Polytechnic or West Valley campus)',campusNote:'Official on-campus locations are the Polytechnic and West Valley campuses (this major is not offered at Tempe).',
  feeTier:5,fee12:1095,feeQuote:q.fee5,includes:q.fee5includes,feeLabel:'Undergraduate college fee (category 5, 12 or more credits)',
  field:'business',fields:['business']},
 {online:'bs-psychology',slug:'bs-psychology-campus',page:S.psych,loc:q.locPsych,
  campus:'West Valley',titleSuffix:' (West Valley campus)',campusNote:'Official on-campus location is the West Valley campus (New College). This is the same plan code as the Online major (ASPGSBS), not the separate Polytechnic CISA psychology plan. This major is not offered at Tempe.',
  feeTier:1,fee12:0,feeQuote:q.fee1,includes:q.fee1includes,feeLabel:'Undergraduate college fee (category 1, 12 or more credits)',
  feeNote:'Category 1 is the official all-campus schedule for New College humanities and social sciences, which includes the School of Social and Behavioral Sciences psychology programs; its college fee is $0. ASU’s bill uses the category for the student’s program.',
  field:'psychology',fields:['psychology','social-sciences']},
 {online:'bs-information-technology',slug:'bs-information-technology-campus',page:S.it,loc:q.locIt,
  campus:'Polytechnic',titleSuffix:' (Polytechnic campus)',campusNote:'Official on-campus location is the Polytechnic campus (The Polytechnic School, Ira A. Fulton Schools of Engineering). This major is not offered at Tempe.',
  feeTier:5,fee12:1095,feeQuote:q.fee5,includes:q.fee5includes,feeLabel:'Undergraduate college fee (category 5, 12 or more credits)',
  field:'information-technology',fields:['information-technology','computer-science']},
 {online:'bs-criminology-criminal-justice',slug:'bs-criminology-criminal-justice-campus',page:S.ccj,loc:q.locCcj,
  campus:'Downtown Phoenix',titleSuffix:' (Downtown Phoenix or West Valley campus)',campusNote:'Official on-campus locations are the Downtown Phoenix and West Valley campuses (this major is not offered at Tempe).',
  feeTier:2,fee12:205,feeQuote:q.fee2,includes:q.fee2includes,feeLabel:'Undergraduate college fee (category 2, 12 or more credits)',
  field:'criminal-justice',fields:['criminal-justice','social-sciences']},
 {online:'bs-health-care-administration-policy',slug:'bs-health-care-administration-policy-campus',page:S.hcap,loc:q.locHcap,
  campus:'Downtown Phoenix',titleSuffix:' (Downtown Phoenix campus)',campusNote:'Official on-campus location is the Downtown Phoenix campus (College of Health Solutions). This major is not offered at Tempe.',
  feeTier:3,fee12:745,feeQuote:q.fee3,includes:q.fee3includes,feeLabel:'Undergraduate college fee (category 3, 12 or more credits)',
  field:'healthcare',fields:['healthcare','business']}];

const feesPerTerm=p=>175+p.fee12+404+100; // surcharge + college fee at 12+ + SIF 7+ + ATF 7+
const eq=read('equivalencies.json');
const onlineToCampus=Object.fromEntries(PROGRAMS.map(p=>[p.online,p.slug]));
for(const row of eq.equivalencies){
 const progs=row.scope?.programs;if(!Array.isArray(progs))continue;
 const add=progs.filter(s=>onlineToCampus[s]).map(s=>onlineToCampus[s]).filter(s=>!progs.includes(s));
 if(add.length)row.scope.programs=[...progs,...add];
 if(row.placements)for(const [online,campus] of Object.entries(onlineToCampus))if(row.placements[online]&&!row.placements[campus])row.placements[campus]={...row.placements[online]};
}
write('equivalencies.json',eq);

const rates=JSON.parse(fs.readFileSync(path.join(root,'content/estimates/plan-estimate-rates.json'),'utf8'));
const nrMeta=JSON.parse(fs.readFileSync(path.join(root,'content/source-captures/34928834b89ec095.json'),'utf8'));
const rateSources=[
 {id:S.nr,title:school.sources.find(s=>s.id===S.nr).title,url:nrMeta.url,checkedOn:CHECKED,capture:school.sources.find(s=>s.id===S.nr).capture,sha256:nrMeta.sha256,edition:CAT,recheckBy:RECHECK,
  quotes:[q.nrTuition.text,q.surcharge.text,q.sif.text,q.atf.text,q.feeYear.text,q.allCampuses.text]},
 {id:S.res,title:school.sources.find(s=>s.id===S.res).title,url:school.sources.find(s=>s.id===S.res).url,checkedOn:CHECKED,capture:school.sources.find(s=>s.id===S.res).capture,sha256:school.sources.find(s=>s.id===S.res).captureSha256,edition:CAT,recheckBy:RECHECK,quotes:[q.resTuition.text,q.resAnnual.text]},
 {id:S.wue,title:school.sources.find(s=>s.id===S.wue).title,url:school.sources.find(s=>s.id===S.wue).url,checkedOn:CHECKED,capture:school.sources.find(s=>s.id===S.wue).capture,sha256:school.sources.find(s=>s.id===S.wue).captureSha256,edition:ADM,recheckBy:RECHECK,quotes:[q.wueEnd.text,q.wuePrior.text,q.scholarship.text]},
 {id:S.cost,title:school.sources.find(s=>s.id===S.cost).title,url:school.sources.find(s=>s.id===S.cost).url,checkedOn:CHECKED,capture:school.sources.find(s=>s.id===S.cost).capture,sha256:school.sources.find(s=>s.id===S.cost).captureSha256,edition:'ASU tuition.asu.edu page (web), accessed 2026-12-03',recheckBy:RECHECK,quotes:[q.discount.text]},
 {id:S.your,title:school.sources.find(s=>s.id===S.your).title,url:school.sources.find(s=>s.id===S.your).url,checkedOn:CHECKED,capture:school.sources.find(s=>s.id===S.your).capture,sha256:school.sources.find(s=>s.id===S.your).captureSha256,edition:'ASU students.asu.edu page (web), accessed 2026-12-03',recheckBy:RECHECK,quotes:[q.nrAnnual.text,q.resAnnual.text]}];
for(const rs of rateSources){const i=rates.sources.findIndex(s=>s.id===rs.id);if(i>=0)rates.sources[i]=rs;else rates.sources.push(rs);}

const ulcNote='ASU Universal Learner Courses are ASU’s own courses ($25 to enroll plus $400 to add the credit to an ASU transcript). They are only for learners not yet admitted to an ASU degree, so take them first. DegreeSteps counts them as outside credit, together with CLEP and DSST toward the 60-credit independent-learning and exam cap, until ASU confirms whether they count as resident credit.';

for(const p of PROGRAMS){
 const online=read(`programs/${p.online}.json`);
 const termFees=feesPerTerm(p);
 const mf={...online.modelFields};
 mf.pricing={model:'banded-term',termRate:17858,partTimeRate:1488,bandMin:12,bandMax:18,period:'semester',currency:'USD',
  fees:[{id:'tuition-surcharge',label:'Tuition surcharge (7 or more credits)',amount:175,per:'semester',currency:'USD'},
   {id:'college-fee',label:p.feeLabel,amount:p.fee12,per:'semester',currency:'USD'},
   {id:'student-initiated-fee',label:'Student-initiated fee (7 or more credits)',amount:404,per:'semester',currency:'USD'},
   {id:'advanced-technology-fee',label:'Advanced Technology Fee (7 or more credits)',amount:100,per:'semester',currency:'USD'}],
  sourceIds:[S.nr,S.res,S.wue,S.your,S.cost],sourceUrl:nrMeta.url,checkedOn:CHECKED,
  quotes:[q.nrTuition,q.surcharge,p.feeQuote,p.includes,q.sif,q.atf,q.feeYear,q.nrAnnual,q.resAnnual,q.resTuition,q.wueEnd,q.discount],
  notes:[
   `Estimate for a nonresident student on the official fall 2026 all-campus schedule: $1,488 per credit, capped at $17,858 at 12 or more credits, plus a $175 tuition surcharge (7 or more credits), ${p.fee12?`a $${p.fee12} undergraduate college fee at 12 or more credits (${online.modelFields.pricing.notes[0].includes('college fee for')?online.modelFields.pricing.notes[0].split('college fee for ')[1].split(',')[0]:'this college'})`:`no undergraduate college fee (category ${p.feeTier}, $0, which covers New College humanities and social sciences)`}, a $404 student-initiated fee and a $100 Advanced Technology Fee (both at 7 or more credits). This planning estimate uses a 12-to-15 credit semester load, so those full-time amounts apply.`,
   'Arizona-resident on-campus base tuition is $870 per credit, capped at $6,089 at 7 or more credits ($12,177 for two full-time semesters). Resident college fees and the same surcharge and student fees apply at the resident schedule. Grants and scholarships are not applied.',
   'The Western Undergraduate Exchange (WUE) rate does not apply to students admitted for fall 2026 or later: ASU no longer participates in WUE beginning with fall 2026 admission. This estimate uses the official nonresident on-campus rate, not a WUE rate.',
   'First-year and sophomore students in the Polytechnic School and New College may receive a 10% tuition discount if they take all classes at the campus of their major. This estimate uses the standard all-campus schedule, because remaining university coursework after Universal Learner and exam credit may be at junior standing, and ASU’s bill decides.',
   p.feeNote,p.campusNote].filter(Boolean),
  exclusions:['Textbooks and course materials are not included.','Exam fees for CLEP and DSST, and ASU Universal Learner course fees, are estimated separately.','Barrett Honors College fees and excess-hours tuition are not included.','Scholarships, including the ASU Commitment Scholarship and the New American University Scholarship, are not applied.']};
 mf.coverageLabel=`Complete 120-credit ${online.title} on-campus ledger (${p.campus} campus) from ASU’s 2026-2027 curriculum checksheet and General Studies Gold, with outside options only from ASU’s CLEP and DSST credit tables, plus ASU Universal Learner Courses taken before admission.`;
 mf.rulesNotes=online.modelFields.rulesNotes.map(t=>{
  if(t.startsWith('Cost and pace are estimates'))return `Cost and pace are estimates: nonresident on-campus tuition and fees for fall 2026 (all campuses), billed by the semester. ${p.campusNote} WUE does not apply for students admitted fall 2026 or later.`;
  return t;
 });
 // Keep the ULC rules note (already in the Online copy) and campus/WUE lines visible.
 if(!mf.rulesNotes.some(t=>t.includes('WUE does not apply')))mf.rulesNotes.push('The Western Undergraduate Exchange (WUE) rate does not apply for students admitted fall 2026 or later. This plan uses official nonresident on-campus tuition. Arizona-resident tuition is lower.');
 const quotes=[...online.quotes.filter(x=>x&&x.text&&!/weeks per class|7\.5/i.test(x.text)),p.loc,q.nrTuition,q.wueEnd,q.nrAnnual];
 const title=online.title+(p.titleSuffix||'');
 const program={...online,slug:p.slug,modelId:`curriculum-${ID}-${p.slug}`,routeIds:[`${ID}-${p.slug}`],title,
  format:'On campus',modalities:['campus'],
  review:{status:'reviewed',reviewer:'Grok Bot (research round 3, on-campus)',reviewedOn:CHECKED},
  quotes,modelFields:mf};
 write(`programs/${p.slug}.json`,program);
 if(!school.programOrder.includes(p.slug))school.programOrder.push(p.slug);
 const route={id:`${ID}-${p.slug}`,title,school:school.name,schoolId:ID,level:'bachelor',modalities:['campus'],field:p.field,fields:p.fields,
  goals:['any-degree','career-growth','change-career'],paceModel:'course-term',
  url:school.sources.find(s=>s.id===p.page).url,sourceId:online.quotes.find(x=>x.sourceId?.includes('checksheet'))?.sourceId||school.routes.find(r=>r.id===`${ID}-${p.online}`)?.sourceId,
  degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED,campus:p.campus};
 const ri=school.routes.findIndex(r=>r.id===route.id);if(ri>=0)school.routes[ri]=route;else school.routes.push(route);
 const entry={id:`asu-campus-2026-27-${p.slug}`,modelIds:[program.modelId],school:school.name,modality:'campus',creditSystem:'semester',degreeUnits:120,catalogs:['2026-2027'],
  tuition:{type:'banded-term',termRate:17858,partTimeRate:1488,bandMin:12,bandMax:18},
  feesPerTerm:termFees,oneTimeFees:0,
  feeBreakdown:[{label:'Tuition surcharge (7+ credits)',amount:175,frequency:'per-term'},
   {label:p.feeLabel,amount:p.fee12,frequency:'per-term'},
   {label:'Student-initiated fee (7+ credits)',amount:404,frequency:'per-term'},
   {label:'Advanced Technology Fee (7+ credits)',amount:100,frequency:'per-term'}],
  pace:{min:6,max:18,defaultMin:12,defaultMax:15},termLabel:'semester',termMonths:4,sourceIds:[S.nr,S.wue,S.your],
  missing:[
   'Uses fall 2026 nonresident on-campus tuition for all metro Phoenix campuses: $1,488 per credit, capped at $17,858 at 12 or more credits. Arizona-resident on-campus tuition is $870 per credit, capped at $6,089 at 7 or more credits ($12,177 for two full-time semesters). Grants and scholarships are not applied.',
   `Per-semester fees in this estimate assume 12 or more credits: $175 tuition surcharge, ${p.fee12?`$${p.fee12} undergraduate `:''}college fee (category ${p.feeTier}${p.fee12?'':', $0'}), $404 student-initiated fee and $100 Advanced Technology Fee (total $${termFees}). At fewer than 12 credits the college fee is lower; at fewer than 7 credits the surcharge, student-initiated fee and Advanced Technology Fee are lower.`,
   'WUE does not apply for students admitted fall 2026 or later (ASU no longer participates in WUE beginning with that term). The ASU Commitment Scholarship and other awards are not applied; transfer students are not eligible for the ASU Commitment Scholarship.',
   'First-year and sophomore students in the Polytechnic School and New College may receive a 10% tuition discount; this estimate uses the standard all-campus schedule. Textbooks are not included. Classes follow a semester calendar.']};
 const ei=rates.entries.findIndex(r=>r.id===entry.id);if(ei>=0)rates.entries[ei]=entry;else{const gi=rates.entries.findIndex(r=>/^phoenix-.*-graduate-/.test(r.id));if(gi>=0)rates.entries.splice(gi,0,entry);else rates.entries.push(entry);}
}

school.checkedOn=CHECKED;
write('school.json',school);
fs.writeFileSync(path.join(root,'content/estimates/plan-estimate-rates.json'),JSON.stringify(rates,null,2)+'\n');
console.log(JSON.stringify({campusPrograms:PROGRAMS.map(p=>p.slug),fees:Object.fromEntries(PROGRAMS.map(p=>[p.slug,feesPerTerm(p)])),routes:school.routes.filter(r=>r.modalities?.includes('campus')).map(r=>r.id)}));
