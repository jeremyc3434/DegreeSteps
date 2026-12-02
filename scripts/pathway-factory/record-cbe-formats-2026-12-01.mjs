/** Records documented competency-based formats for Rankings (Purdue Global ExcelTrack; South College CBE scope check). Run from the repo root. Verifies every quote against its retained capture. */
import fs from 'node:fs';
const CAT='purdue-global-catalog-2026-27-exceltrack',PL='purdue-global-exceltrack-page',BSBA='purdue-global-exceltrack-bsba-page',MBA='purdue-global-exceltrack-mba-page',MSN='purdue-global-exceltrack-msn-page',SOUTH='south-cbe-graduate-scope-2026-12-01';
const cap=id=>JSON.parse(fs.readFileSync(`content/source-captures/${id}.json`,'utf8'));
const src=(id,title,c,edition,recheckBy,quotes)=>{const j=cap(c);return {id,title,url:j.url,kind:'official',checkedOn:'2026-12-01',sha256:j.sha256,capturePath:`content/source-captures/${c}.txt`,...(j.documentSha256?{documentSha256:j.documentSha256}:{}),edition,recheckBy,quotes};};
const catQ=['Calendar Year 2026–2027','September 16, 2026',
 'Programs offered on the ExcelTrack learning path are composed of module courses, with select traditional courses required.',
 'ExcelTrack is designed to allow students with applicable skills, professional experience, and self-direction to accelerate their pace toward earning their degree',
 'if you complete 18 credits before the end of the term you may register for up to an additional 18 credits.',
 'Note that ExcelTrack availability for some programs may also be limited to certain academic calendars.',
 'This program is available in ExcelTrack.'];
const doc={checkedOn:'2026-12-01',
 scope:'Documented competency-based / module-course formats only (Rankings acceleration evidence). A listed format is an opportunity, not a pace or completion-time prediction, and it does not establish program availability in every state or calendar.',
 schools:[{id:'purdue-global',name:'Purdue University Global',url:'https://www.purdueglobal.edu/student-experience/personalized-learning/',deliveryModes:['online'],paceModels:['competency-subscription'],
  sources:[
   src(CAT,'Purdue University Global 2026–2027 Catalog: Learning Paths (ExcelTrack), credit load, ExcelTrack program list and program pages','c02ebfde7e0ab385','Purdue University Global Catalog, Calendar Year 2026–2027 (September 16, 2026)','2027-09-16',catQ),
   src(PL,'Purdue Global ExcelTrack: competency-based degree offerings, format and tuition model','0eeed18b73b9b9e4','purdueglobal.edu page, accessed 2026-12-01','2027-03-01',['ExcelTrack ® is a competency-based, personalized learning program','Fully online competency-based programs like ExcelTrack ® are asynchronous — there are no required class times.','ExcelTrack® Bachelor\'s Degrees','ExcelTrack® Master\'s Degrees and Graduate Certificates']),
   src(BSBA,'Purdue Global ExcelTrack Bachelor of Science in Business Administration','45ee6ae775a97190','purdueglobal.edu program page, accessed 2026-12-01','2027-03-01',['100% Online','The ExcelTrack ® Bachelor of Science in Business Administration (BSBA) consists of 174 single-credit courses as well as a 6-credit capstone course.','degree pace and time and cost savings will vary by individual.']),
   src(MBA,'Purdue Global ExcelTrack Master of Business Administration','804787dec6af40de','purdueglobal.edu program page, accessed 2026-12-01','2027-03-01',['100% Online','The ExcelTrack ® competency-based MBA degree program consists of 2 standard online courses (8 quarter credit hours) and 52 one-credit modules.']),
   src(MSN,'Purdue Global ExcelTrack Master of Science in Nursing','9d51c37a70a43cc4','purdueglobal.edu program page, accessed 2026-12-01','2027-03-01',['ExcelTrack ® Online Master’s in Nursing (MSN) Overview','The ExcelTrack® Master of Science in Nursing includes ExcelTrack® core and specialty courses and standard online clinical and final project courses.'])],
  programs:[
   ['analytics','Bachelor of Science in Analytics','bachelor','Bachelor of Science in Analytics (p. 62)'],
   ['business-administration','Bachelor of Science in Business Administration','bachelor','Bachelor of Science in Business Administration (p. 71)'],
   ['cloud-computing','Bachelor of Science in Cloud Computing and Solutions','bachelor','Bachelor of Science in Cloud Computing and Solutions (p. 74)'],
   ['cybersecurity','Bachelor of Science in Cybersecurity','bachelor','Bachelor of Science in Cybersecurity (p. 76)'],
   ['health-care-administration','Bachelor of Science in Health Care Administration','bachelor','Bachelor of Science in Health Care Administration (p. 112)'],
   ['information-technology','Bachelor of Science in Information Technology','bachelor','Bachelor of Science in Information Technology (p. 83)'],
   ['mba','Master of Business Administration','master','Master of Business Administration (p. 294)'],
   ['msn','Master of Science in Nursing','master','Master of Science in Nursing (p. 340)']
  ].map(([slug,title,level,listQ])=>({id:`purdue-global-exceltrack-${slug}`,title:title+' (ExcelTrack)',level,modalities:['online'],paceModel:'competency-subscription',url:'https://www.purdueglobal.edu/student-experience/personalized-learning/',sourceId:CAT,
   evidence:[{sourceId:CAT,text:listQ},{sourceId:CAT,text:'This program is available in ExcelTrack.'},{sourceId:PL,text:'Fully online competency-based programs like ExcelTrack ® are asynchronous — there are no required class times.'}],
   notes:[...(slug==='msn'?['Requires a current RN license; clinical and final project courses are standard (not module) courses (school statement).']:[]),'Format opportunity only: ExcelTrack uses 1-credit module courses with a term-based tuition model; Purdue Global says pace and savings vary by individual.','Not VA/TA approved; military tuition reductions and Purdue Global scholarships do not apply (school statements).']})),
  excludedFromFacts:[{title:'Executive Leader Graduate Certificate; Nurse Educator Graduate Certificate',reason:'Certificates, not degrees; not scored.'}]}],
 checks:[{school:'South College',sourceId:SOUTH,url:'https://www.south.edu/location/cbe-competency-based-education/',capturePath:'content/source-captures/fdc7620af558f99d.txt',sha256:'fdc7620af558f99de2216b8e3240788ca2213e731d42a76685d921cbad0f692d',checkedOn:'2026-12-01',state:'not-found',finding:'South College’s CBE page lists only graduate-level CBE programs (Master’s, Doctoral, Post-Doctoral Certificates). No undergraduate CBE program is listed, so no bachelor-level format fact is added.',quotes:['Start your educational journey with our unique and flexible Competency-Based Education graduate-level programs.','you can pursue varying levels of Master’s, Doctoral, and Post-Doctoral Certificates at a path that suits your lifestyle.']}]};
fs.writeFileSync('content/research/cbe-formats-2026-12-01.json',JSON.stringify(doc,null,2)+'\n');
// verify every quote
const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const s=doc.schools[0];const text=Object.fromEntries(s.sources.map(x=>[x.id,norm(fs.readFileSync(x.capturePath,'utf8'))]));let bad=0,n=0;
for(const x of s.sources)for(const q of x.quotes){n++;if(!text[x.id].includes(norm(q))){bad++;console.log('MISSING',x.id,q)}}
for(const p of s.programs)for(const e of p.evidence){n++;if(!text[e.sourceId].includes(norm(e.text))){bad++;console.log('MISSING',e.sourceId,e.text)}}
const st=norm(fs.readFileSync(doc.checks[0].capturePath,'utf8'));for(const q of doc.checks[0].quotes){n++;if(!st.includes(norm(q))){bad++;console.log('MISSING south',q)}}
console.log('quotes',n,'bad',bad);
