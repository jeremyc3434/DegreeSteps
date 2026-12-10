/**
 * Adds three Purdue University Global online bachelor's plans (GRO-39, 2026-12-10):
 *  - Bachelor of Science in Business Administration (180 quarter credits)
 *  - Bachelor of Science in Human Resource Management (180 quarter credits)
 *  - Bachelor of Science in Organizational Management (180 quarter credits)
 * Ledger: Purdue University Global 2026-2027 Academic Catalog (catalog.purdueglobal.edu): the three program pages, General
 * Education and Professional Competency Requirements, Prior Learning, Types of Credit, School of Business and Information
 * Technology policies, Graduation Requirements, Registration (credit load), Academic Calendar and course descriptions.
 * Outside options: ONLY CLEP and DSST rows of Purdue Global's own "Credit By Exam and Course" crosswalk
 * (purdueglobal.edu/transfer-students/credit-by-exam-course/). Purdue Global requires an ACE credit recommendation for exam
 * credit, so a DSST exam is used only when it is on ACE's current active DSST list (captured); DSST Business Mathematics and
 * Principles of Finance are not on that list and stay Purdue Global courses.
 * Conservative choices:
 *  - Each exam is used once per plan, only where the crosswalk names the Purdue Global course (or the named elective
 *    category, used only for open electives).
 *  - CLEP Financial Accounting is not used (the chart pairs AC114 with a "waiver" of AC116, which awards no credit).
 *  - Capstones are Purdue Global courses (prior learning cannot satisfy them). Outside credit stays at or under the
 *    75 percent limit (135 of 180 quarter credits).
 * The older Sophia partner-page rows (provider-published, conditional) are not used: every requirement lists its options
 * explicitly (optionRows). Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='purdue-global',kitDir=path.join(root,'content/pathway-kits',ID);
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
const CHECKED='2026-12-10',RECHECK='2027-03-10',REVIEW='purdue-global-credit-by-exam-review-2026-12-10';
const CATALOG_LABEL='Purdue University Global 2026-2027 Academic Catalog';
const EDITION='Purdue University Global 2026-2027 Academic Catalog (web), accessed 2026-12-10';
const WEB_EDITION='purdueglobal.edu page (web), accessed 2026-12-10';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const readJ=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const writeJ=(f,v)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),JSON.stringify(v,null,2)+'\n');};
const unique=a=>[...new Set(a)];

// 1. Sources.
const S={bsba:'pg-catalog-2026-27-bs-business-administration',hrm:'pg-catalog-2026-27-bs-human-resource-management',om:'pg-catalog-2026-27-bs-organizational-management',comm:'pg-catalog-2026-27-bs-communication',sbs:'pg-catalog-2026-27-social-behavioral-sciences',
 gened:'pg-catalog-2026-27-general-education',pl:'pg-catalog-2026-27-prior-learning',types:'pg-catalog-2026-27-types-of-credit',sbit:'pg-catalog-2026-27-business-it-policies',
 grad:'pg-catalog-2026-27-graduation-requirements',cal:'pg-catalog-2026-27-academic-calendar',reg:'pg-catalog-2026-27-registration',cbe:'pg-credit-by-exam-crosswalk',tuition:'pg-tuition-and-fees-2026-27'};
const C={ac:'9bb90096938f36dc',bu:'05616abfe0703144',cm:'ba8e4706f2b15267',cs:'5a37da9f7a014288',hr:'d032631bb7d95caf',it:'92ecb83e43d568d2',ls:'dbb1065ac7359b2d',mm:'0fa43574f6c5d7bb',mt:'2a242b37c5a50cd0',ps:'91e19c0e11658560',ss:'0a6fc7e8a3a689a7',sc:'eac6f75a5e26d5bf',hu:'7b43ade44224608a'};
const courseSrc=p=>'pg-catalog-2026-27-courses-'+p;
const school=readJ(`content/pathway-kits/${ID}/school.json`);
const src=(id,title,capture,roles,edition,extra={})=>{const meta=readJ('content/source-captures/'+capture+'.json');
 return {id,title,url:meta.url,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK,documentSha256:meta.sha256,documentHashBasis:'sha256 of the captured page text',...extra};};
const cat=(id,title,cap,roles=['curriculum','policy'])=>src(id,CATALOG_LABEL+': '+title,cap,roles,EDITION);
const newSources=[
 cat(S.bsba,'Bachelor of Science in Business Administration','120e016ecf979748',['curriculum']),
 cat(S.hrm,'Bachelor of Science in Human Resource Management','2adfcbb75bfaf12b',['curriculum']),
 cat(S.om,'Bachelor of Science in Organizational Management','d6ebe8762cd7e8e5',['curriculum']),
 cat(S.comm,'Bachelor of Science in Communication','e5d5230167038dd2',['curriculum']),
 cat(S.sbs,'School of Social and Behavioral Sciences','fe71a9f5883a8c4a',['policy']),
 cat(S.gened,'General Education and Professional Competency Requirements','74d6538d4e519a45',['curriculum']),
 cat(S.pl,'Prior Learning (general guidelines, 75 percent limit)','2f8a330bae28b5b4',['policy']),
 cat(S.types,'Prior Learning: Types of Credit (credit by examination)','7d1cb68a3d64ca29',['policy']),
 cat(S.sbit,'School of Business and Information Technology policies','826a9cb76af84a85',['policy']),
 cat(S.grad,'Graduation Requirements','4dd894f1f75aaa61',['policy']),
 cat(S.cal,'Academic Calendar (10-week terms)','d425364bccd516e0',['policy','pace']),
 cat(S.reg,'Registration (credit load guidelines)','fce430fcc27dd4d4',['policy','pace']),
 src(S.cbe,'Purdue Global: Credit By Exam and Course (CLEP and DSST crosswalk charts)','53f8a595f97e1e8e',['transfer-equivalency','policy'],WEB_EDITION),
 src(S.tuition,'Purdue Global: Undergraduate and Graduate Tuition and Fees ($371 per quarter credit; $345 resource fee per term)','e65dc8abcd3cc923',['pricing'],WEB_EDITION+'; page says “Tuition and fee information published on December 2, 2026.”'),
 ...Object.entries(C).map(([p,cap])=>cat(courseSrc(p),`Undergraduate course descriptions (${p.toUpperCase()})`,cap,['course']))];
for(const s of newSources){const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const capLines={};const linesOf=id=>capLines[id]??=fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8').split('\n');
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};
/** The exact captured line that starts with `start` (first match). */
const lineQ=(id,start,{from=0}={})=>{const l=linesOf(id).slice(from).find(x=>x.startsWith(start));if(!l)throw Error(`No line ${start} in ${id}`);return must(id,l);};

const q={
 pl75:must(S.pl,'Credits awarded in any combination of externally assessed prior learning may not exceed 75 percent of the credits required in an undergraduate credential'),
 capstone:must(S.pl,'Program capstone courses are ineligible to be fulfilled by credit for prior learning.'),
 discretion:must(S.pl,'All prior learning is reviewed on a case-by-case basis, and credit is awarded ultimately at the discretion of the University.'),
 allAwarded:must(S.pl,'all eligible prior learning that can satisfy a requirement within your program will be awarded'),
 official:must(S.pl,'You must provide official documentation to receive credit.'),
 notWhileTaking:must(S.pl,'Credit cannot be awarded for a course while you are actively taking it at Purdue Global.'),
 semQuarter:must(S.pl,'Purdue Global considers a semester credit hour to be equal to 1.5 quarter credit hours.'),
 aceExam:must(S.types,'To be eligible for credit, the exam must have been recommended for credit by the American Council on Education (ACE) or other approved agency or recommended by Purdue Global faculty, and a minimum acceptable score must have been earned.'),
 cbeTypes:must(S.types,'Credit by examination may be awarded for external exams such as DANTES Subject Standardized Tests (DSSTs), the College Level Examination Program (CLEP)'),
 cbeEach:must(S.cbe,'Credit may be awarded for each eligible exam in which you meet the recommended minimum score (or higher) as long as it meets your program’s guidelines and course outcomes.'),
 cbeFinal:must(S.cbe,'Official results of standardized exams must be received by the University Office of the Registrar prior to your final term in order to receive credit.'),
 clepChart:must(S.cbe,'Review the chart below for information about the CLEP exams generally accepted for credit at Purdue Global when completed with a sufficient score (typically a 50 or higher). Credit may vary based on the version of the exam completed and the score earned.'),
 clepHead:must(S.cbe,'CLEP Exam Purdue Global Course Match Quarter Credits'),
 dsstChart:must(S.cbe,'Review the chart below for information about the DSST exams generally accepted for credit at Purdue Global when completed with a sufficient score (typically a 400 or higher).'),
 gpa:must(S.grad,'Undergraduate non-nursing programs: 2.0'),
 tenWeek:must(S.cal,'Calendars A, B, and C are based on a 10-week term and a 30-week academic year.'),
 load:must(S.reg,'Undergraduate: Minimum 6 credits, maximum 18 credits per term'),
 tuition:must(S.tuition,'$371.00 per quarter credit hour for undergraduate online programs'),
 fee:must(S.tuition,'All students enrolled in a standard undergraduate program are required to pay a $345.00 resource fee per term'),
 books:must(S.tuition,'Undergraduate programs: Books and instructional materials are estimated at $50.00 to $250.00 per course.'),
 published:must(S.tuition,'Tuition and fee information published on December 2, 2026.'),
 itRule:must(S.sbit,'Prior learning credits and Purdue Global courses completed more than 5 years prior to your enrollment in an information technology program are not eligible to satisfy information technology course requirements.')};

// 2. Exams: [rowKey, provider, ace code, exam title, receiving code (named course) or null, receiving title/category, credits, chart text, upper].
const EX={
 'clep-0041':['CLEP','CLEP-0041','College Composition Modular','CM107','College Composition I',5,'College Composition Modular CM107 College Composition I 5'],
 'clep-0030':['CLEP','CLEP-0030','Principles of Microeconomics','BU224','Microeconomics',5,'Principles of Microeconomics BU224 Microeconomics 5'],
 'clep-0027':['CLEP','CLEP-0027','Principles of Macroeconomics','BU204','Macroeconomics',5,'Principles of Macroeconomics BU204 Macroeconomics 5'],
 'clep-0013':['CLEP','CLEP-0013','College Algebra','MM212','College Algebra',5,'College Algebra MM212 College Algebra 5'],
 'clep-0007':['CLEP','CLEP-0007','American Government','SS236','American Government',5,'American Government SS236 American Government 5'],
 'clep-0028':['CLEP','CLEP-0028','Principles of Management','MT140','Introduction to Management',5,'Principles of Management MT140 Introduction to Management 5'],
 'clep-0029':['CLEP','CLEP-0029','Principles of Marketing','MT219','Marketing',5,'Principles of Marketing MT219 Marketing 5'],
 'clep-0026':['CLEP','CLEP-0026','Introductory Sociology','SS144','Sociology',5,'Introductory Sociology SS144 Sociology 5'],
 'clep-0020':['CLEP','CLEP-0020','Introductory Psychology','PS124','Introduction to Psychology',5,'Introductory Psychology PS124 Introduction to Psychology 5*'],
 'clep-0008':['CLEP','CLEP-0008','History of the United States I: Early Colonization to 1877',null,'100/200 Social Science Elective',5,'History of the United States I: Early Colonization to 1877 100/200 Social Science Elective 5'],
 'clep-0009':['CLEP','CLEP-0009','History of the United States II: 1865 to the Present',null,'100/200 Social Science Elective',5,'History of the United States II: 1865 to the Present 100/200 Social Science Elective 5'],
 'clep-0021':['CLEP','CLEP-0021','Human Growth and Development',null,'100/200 Social Science Elective',5,'Human Growth and Development 100/200 Social Science Elective 5'],
 'clep-0003':['CLEP','CLEP-0003','Humanities',null,'100/200 Humanities Elective',5,'Humanities 100/200 Humanities Elective 5*'],
 'dsst-0075':['DSST','DANT-0075','Principles of Advanced English Composition','CM220','College Composition II',5,'Principles of Advanced English Composition CM220 College Composition II 5'],
 'dsst-0018':['DSST','DANT-0018','Ethics in America','HU245','Ethics',5,'Ethics in America HU245 Ethics 5'],
 'dsst-0058':['DSST','DANT-0058','Environmental Science','SC225','Environmental Science - Ecosystems, Resources, and Carbon Footprints',5,'Environmental Science SC225 Environmental Science - Ecosystems, Resources, and Carbon Footprints 5'],
 'dsst-0067':['DSST','DANT-0067','Human Resource Management','MT203','Human Resource Management',5,'Human Resource Management MT203 Human Resource Management 5'],
 'dsst-0046':['DSST','DANT-0046','Principles of Statistics','MM207','Statistics',5,'Principles of Statistics MM207 Statistics 5'],
 'dsst-0069':['DSST','DANT-0069','Principles of Public Speaking','CM214','Public Speaking for the Professional',5,'Principles of Public Speaking CM214 Public Speaking for the Professional 5'],
 'dsst-0072':['DSST','DANT-0072','Technical Writing','CM240','Technical Communication',5,'Technical Writing CM240 Technical Communication 5'],
 'dsst-0053':['DSST','DANT-0053','Fundamentals of Cybersecurity','IT104','Introduction to Cybersecurity',5,'Fundamentals of Cybersecurity IT104 Introduction to Cybersecurity 5'],
 'dsst-0028':['DSST','DANT-0028','Computing and Information Technology','IT190','Information Technology Concepts',5,'Computing and Information Technology IT190 Information Technology Concepts 5*'],
 'dsst-0026':['DSST','DANT-0026','Introduction to Business',null,'100/200 Business Elective',5,'Introduction to Business 100/200 Business Elective 5'],
 'dsst-0066':['DSST','DANT-0066','Organizational Behavior',null,'100/200 Business Elective',5,'Organizational Behavior 100/200 Business Elective 5'],
 'dsst-0035':['DSST','DANT-0035','Money and Banking',null,'300/400 Business Elective',5,'Money and Banking 300/400 Business Elective 5',true],
 'dsst-0031':['DSST','DANT-0031','Introduction to World Religions',null,'100/200 Humanities Elective',5,'Introduction to World Religions 100/200 Humanities Elective 5*']};
const rowId=(key,slug)=>'pg-cbe-'+key+(EX[key]&&!EX[key][3]&&slug?'-'+slug:'');

// 3. DSST provider identities from ACE's current active DSST list (Purdue Global requires an ACE recommendation).
const ACE_DSST='shared-dsst-active-organization-20261210';
{const f='content/pathway-kits/providers/dsst.json',prov=readJ(f),meta=readJ('content/source-captures/d17b1092cdaff17a.json');
 const aceText=norm(fs.readFileSync(path.join(root,'content/source-captures/d17b1092cdaff17a.txt'),'utf8'));
 const used=Object.values(EX).filter(e=>e[0]==='DSST');
 const source={id:ACE_DSST,url:meta.url,title:'ACE current active Prometric DSST Credit-by-Exam recommendations',kind:'ace',provider:'DSST',roles:['provider-identity','recommendation-period','source-credit-recommendation'],
  courseCodes:unique(used.map(e=>e[1]).filter(c=>!['DANT-0018','DANT-0035','DANT-0066'].includes(c))).sort(),checkedOn:CHECKED,capture:'content/source-captures/d17b1092cdaff17a.txt',sha256:meta.sha256,
  scope:'ACE’s active list for Prometric DSST: exact ACE ID, title, active recommendation period and recommended semester credits for each exam. It is not a receiving-school award.'};
 prov.sources=prov.sources||[];{const i=prov.sources.findIndex(s=>s.id===ACE_DSST);if(i>=0)prov.sources[i]=source;else prov.sources.push(source);}
 const lines=fs.readFileSync(path.join(root,'content/source-captures/d17b1092cdaff17a.txt'),'utf8').split('\n');
 for(const [,code,title] of used){
  const i=lines.findIndex(l=>l==='ACE ID: '+code);if(i<0)throw Error('ACE list lacks '+code);
  const period=lines[i+1].match(/^(\d\d)\/(\d\d)\/(\d{4}) to (\d\d)\/(\d\d)\/(\d{4})$/),credits=lines[i+2].match(/^Recommended credits: (\d+)$/);
  let j=i;while(lines[j]!=='Read More')j++;const aceTitle=lines[j+2];
  if(!period||!credits||norm(aceTitle)!==norm(title))throw Error(`ACE card mismatch for ${code}: ${aceTitle}`);
  if(!aceText.includes(norm(`ACE ID: ${code} ${lines[i+1]} Recommended credits: ${credits[1]} Read More Exam ${aceTitle}`)))throw Error('ACE card text '+code);
  // Identities other kits already use (Ethics in America, Money and Banking, Organizational Behavior) stay unchanged so their
  // compiled plans do not move; their ACE IDs and titles are checked against the active list above.
  if(prov.courses.some(c=>c.code===code)){const c=prov.courses.find(x=>x.code===code);if(norm(c.title)!==norm(title))throw Error('Identity title mismatch '+code);continue;}
  const identity={code,title,sourceCredits:Number(credits[1]),sourceCreditSystem:'semester',aceId:code,providerCourseCode:title,codeAliases:[title],sourceCreditStatus:'verified',sourceUpper:false,
   recommendationStart:`${period[3]}-${period[1]}-${period[2]}`,recommendationEnd:`${period[6]}-${period[4]}-${period[5]}`,identityCheckedOn:CHECKED,identityReviewId:'dsst-active-organization-identities-2026-12-10',
   identitySourceIds:[ACE_DSST],recommendationPeriodSourceIds:[ACE_DSST],sourceCreditVerification:{credits:Number(credits[1]),creditSystem:'semester',sourceIds:[ACE_DSST]},
   sourceCreditBasis:'ACE’s current active DSST list gives this exam’s ACE ID, active recommendation period and recommended semester hours. Receiving-school awards and student credit are separate.'};
  const k=prov.courses.findIndex(c=>c.code===code);if(k>=0)prov.courses[k]={...prov.courses[k],...identity};else prov.courses.push(identity);}
 prov.courses.sort((a,b)=>a.code.localeCompare(b.code));
 writeJ(f,prov);}
{const clep=readJ('content/pathway-kits/providers/clep.json');for(const [p,code] of Object.values(EX))if(p==='CLEP'&&!clep.courses.some(c=>c.code===code))throw Error('CLEP identity missing '+code);}

// 4. Program ledgers. Course lines come from the catalog program page; titles and credits are checked against course descriptions.
const prefixSrc=code=>{const p=code.slice(0,2).toLowerCase();if(!C[p])throw Error('No course description source for '+code);return courseSrc(p);};
function courseFacts(code){
 const id=prefixSrc(code),L=linesOf(id),i=L.findIndex(l=>l.startsWith(code+': '));if(i<0)throw Error('No course description '+code);
 const title=L[i].slice(code.length+2).replace(/^🌐\s*/,'').trim();const cr=L.slice(i+1,i+4).map(l=>l.match(/^Quarter Credit Hours: (\d+)/)).find(Boolean);if(!cr)throw Error('No credits for '+code);
 return {code,title,credits:Number(cr[1]),upper:Number(code.slice(2))>=300,sourceId:id,quotes:[must(id,L[i]),must(id,L.slice(i+1,i+4).find(l=>/^Quarter Credit Hours:/.test(l)))]};
}
const uni=(code,catId)=>{const f=courseFacts(code);return {inline:{id:'university-'+code.toLowerCase(),provider:'University',code,title:f.title,credits:f.credits,upper:f.upper,creditSystem:'quarter',creditOrigin:'institutional',sourceIds:unique([catId,f.sourceId]),evidence:'published'}};};
const LIT={
 math:{title:'Mathematics requirement',subgroup:'mathematics',label:'100/200 Level Mathematics Requirement',must:'Must be fulfilled by MM150',options:['MM150','MM207','MM212']},
 ah:{title:'Arts and Humanities requirement',subgroup:'arts-humanities',label:'100/200 Level Arts and Humanities Requirement',must:'Must be fulfilled by HU200',options:['HU200','HU245','HU250']},
 sci:{title:'Science requirement',subgroup:'science',label:'100/200 Level Science Requirement',must:'Must be fulfilled by SC200',options:['SC200','SC225','SC235','SC246']},
 soc:{title:'Social Science requirement',subgroup:'social-science',label:'100/200 Level Social Science Requirement',must:'Must be fulfilled by SS236',options:['SS236','SS238','SS255']}};
const rowsUsed=new Map();// rowKey -> {slug: requirementId}
const place=(key,slug,reqId)=>{if(!EX[key])throw Error('Unknown exam '+key);const m=rowsUsed.get(key)||{};if(m[slug])throw Error(`${key} placed twice in ${slug}`);m[slug]=reqId;rowsUsed.set(key,m);return rowId(key,slug);};

function buildProgram(p){
 const catId=p.source,L=linesOf(catId),req=[];
 const progLine=(code,{or=false}={})=>{const re=new RegExp('^'+(or?'or ':'')+code+' (?:🌐 )?(.+?)'+(or?'$':' (\\d+)$'));const l=L.find(x=>re.test(x));if(!l)throw Error(`${p.slug}: no line for ${code}`);const m=l.match(re);return {quote:must(catId,l),title:m[1].trim().replace(/ [12]$/,''),credits:or?null:Number(m[2])};};
 const course=(spec,ctx)=>{const [code,...alts]=spec.codes;const line=progLine(code),altLines=alts.map(a=>progLine(a,{or:true}));
  const facts=courseFacts(code);if(norm(facts.title)!==norm(line.title)||facts.credits!==line.credits)throw Error(`${code}: catalog line and course description disagree`);
  for(const [i,a] of alts.entries()){const f=courseFacts(a);if(norm(f.title)!==norm(altLines[i].title)||f.credits!==line.credits)throw Error(`${a}: alternative disagrees`);}
  const r={id:code.toLowerCase(),code,title:alts.length?`${line.title} (or ${alts.map((a,i)=>a+' '+altLines[i].title).join(' or ')})`:line.title,credits:line.credits,...ctx,upper:Number(code.slice(2))>=300,institutionalOnly:!!spec.capstone,
   sourceIds:unique([catId,facts.sourceId,...alts.map(prefixSrc),...(spec.capstone?[S.pl]:[])]),quotes:[line.quote,...altLines.map(a=>a.quote),...facts.quotes,...(spec.capstone?[q.capstone]:[])]};
  const opts=[];if(spec.exam)opts.push(place(spec.exam,p.slug,r.id)+'@pg-exact-named-course');
  opts.push(uni(code,catId),...alts.map(a=>uni(a,catId)));r.optionRows=opts;
  r.notes=spec.capstone?'Capstone: taken at Purdue Global in the last term (prior learning cannot satisfy a program capstone).':alts.length?`Either ${[code,...alts].join(' or ')} meets this requirement.`:spec.exam?`Purdue Global’s credit-by-exam chart matches ${EX[spec.exam][0]} ${EX[spec.exam][2]} to ${code}.`:'Required course, planned at Purdue Global.';
  if(spec.capstone){r.prerequisites=[];r.prerequisiteNotes=line.title.includes('Capstone')?'Taken in the final term (course description: “Last term” or “Final term” or Dean approval).':undefined;}
  return r;};
 const lit=(key,exam,ctx)=>{const d=LIT[key],line=L.find(x=>x.startsWith(d.label));if(!line)throw Error(`${p.slug}: no ${d.label}`);
  const id='gen-'+d.subgroup;const r={id,title:`${d.title} (${d.options.join(', ')} or equivalent)`,credits:5,...ctx,subgroup:d.subgroup,upper:false,institutionalOnly:false,areaRequirement:true,
   sourceIds:[catId,S.gened],quotes:[must(catId,line),lineQ(S.gened,d.must)],
   optionRows:[place(exam,p.slug,id)+'@pg-literacy-named-course',...d.options.map(c=>uni(c,S.gened))],
   notes:`Fulfilled by ${d.options.join(', ')} “or their equivalent (via credit for prior learning)”. Purdue Global’s chart matches ${EX[exam][0]} ${EX[exam][2]} to ${EX[exam][3]}.`};return r;};
 const core={category:'general',group:'core',subgroup:'core'},major={category:'major',group:'major',subgroup:'major'};
 for(const s of p.core)req.push(s.lit?lit(s.lit,s.exam,core):course(s,core));
 for(const s of p.major)req.push(s.choice?s.choice(catId,L):course(s,major));
 // Open electives: one exam (or one named Purdue Global course) per slot.
 const openLine=L.find(x=>/^Open Electives( \(see below\))? \d+$/.test(x));const openCredits=Number(openLine.match(/(\d+)$/)[1]);
 const openQ=[must(catId,openLine),...(p.concentrationNote?[must(catId,'Concentration courses are completed within the open electives requirement of the degree plan.')]:[])];
 const n=p.open.length;p.open.forEach((s,i)=>{const id=`open-elective-${i+1}`;
  if(s.exam){const e=EX[s.exam],alt=uni(s.alt,catId);if(alt.inline.credits!==e[5])throw Error('Alt credits '+s.alt);
   req.push({id,title:`Open elective · course ${i+1} of ${n}`,credits:e[5],category:'electives',group:'open-electives',subgroup:'open-electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'open-electives',
    sourceIds:unique([catId,S.cbe,prefixSrc(s.alt)]),quotes:[...openQ,must(S.cbe,e[6])],freeElective:true,excludeAlreadyUsed:true,optionRows:[place(s.exam,p.slug,id)+(e[3]?'@pg-open-elective':''),alt],
    notes:`Open electives take any college-level credit. Purdue Global’s chart awards ${e[3]?e[3]+' '+e[4]:'a '+e[4]} for ${e[0]} ${e[2]}; ${alt.inline.code} ${alt.inline.title} is a Purdue Global alternative.`});}
  else{const f=courseFacts(s.course);const conc=lineQ(catId,s.course+' ');
   req.push({id,code:s.course,title:`Open elective · ${f.title}`,credits:f.credits,category:'electives',group:'open-electives',subgroup:'open-electives',upper:f.upper,institutionalOnly:false,allocationOf:'open-electives',
    sourceIds:unique([catId,f.sourceId]),quotes:[...openQ,conc,...f.quotes],optionRows:[uni(s.course,catId)],notes:s.note});}});
 const openSum=req.filter(r=>r.group==='open-electives').reduce((a,r)=>a+r.credits,0);if(openSum!==openCredits)throw Error(`${p.slug}: open electives ${openSum} != ${openCredits}`);
 const coreSum=req.filter(r=>r.group==='core').reduce((a,r)=>a+r.credits,0),majorSum=req.filter(r=>r.group==='major').reduce((a,r)=>a+r.credits,0);
 must(catId,'Total Core Requirements '+coreSum);must(catId,'Total Major Requirements '+majorSum);must(catId,'TOTAL CREDITS 180');
 const total=coreSum+majorSum+openSum;if(total!==180)throw Error(`${p.slug} totals ${total}`);
 if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id in '+p.slug);
 const cap=req.find(r=>r.institutionalOnly);cap.prerequisites=req.filter(r=>r!==cap).map(r=>r.id);cap.prerequisiteSourceIds=[prefixSrc(cap.code)];
 const outside=req.filter(r=>list(r.optionRows).some(o=>typeof o==='string')).reduce((a,r)=>a+r.credits,0);
 if(outside>135)throw Error(`${p.slug}: ${outside} outside credits exceed the 135-credit limit`);
 return {req,coreSum,majorSum,openSum,outside};
}
function list(v){return Array.isArray(v)?v:v==null?[]:[v];}

const coreSpec=[{codes:['CM107'],exam:'clep-0041'},{codes:['CM220'],exam:'dsst-0075'},{codes:['CS212']},{codes:['BU224'],exam:'clep-0030'},{codes:['MM255']},
 {lit:'math',exam:'clep-0013'},{lit:'ah',exam:'dsst-0018'},{lit:'sci',exam:'dsst-0058'},{lit:'soc',exam:'clep-0007'}];
const marketingChoice=(catId,L)=>{const line=L.find(x=>x==='300/400 Level Marketing Course 6');if(!line)throw Error('No marketing line');
 const opts=['MT355','MT357','MT359'];const facts=opts.map(courseFacts);
 return {id:'marketing-300-400',title:'300/400-level marketing course (for example MT355, MT357 or MT359)',credits:6,category:'major',group:'major',subgroup:'major',upper:true,institutionalOnly:false,selectionRequired:true,
  sourceIds:unique([catId,courseSrc('mt')]),quotes:[must(catId,line),...facts.flatMap(f=>f.quotes)],optionRows:opts.map(c=>uni(c,catId)),
  notes:'Any 300/400-level marketing course meets this requirement. MT355 Marketing Research and Analytics, MT357 Digital Marketing Platforms and Strategy and MT359 Integrated Marketing Communications are 6-credit Purdue Global marketing courses; ask your advisor which marketing courses count.'};};
const PROGRAMS=[
 {slug:'bs-business-administration',title:'Bachelor of Science in Business Administration',source:S.bsba,concentrationNote:true,core:coreSpec,
  major:[{codes:['AC114']},{codes:['AC116']},{codes:['BU204','MT220'],exam:'clep-0027'},{codes:['MT140'],exam:'clep-0028'},{codes:['MT203','MT209'],exam:'dsst-0067'},{codes:['MT217']},{codes:['MT219'],exam:'clep-0029'},
   {codes:['LS311','LS312']},{codes:['MM305']},{codes:['MT302']},{codes:['MT400','MT435']},{codes:['MT445','MT480']},{codes:['MT460']},{choice:marketingChoice},{codes:['MT499'],capstone:true}],
  open:[{exam:'clep-0026',alt:'SS144'},{exam:'clep-0020',alt:'PS124'},{exam:'dsst-0028',alt:'IT190'},{exam:'dsst-0046',alt:'MM207'},{exam:'dsst-0069',alt:'CM214'},{exam:'dsst-0072',alt:'CM240'},{exam:'dsst-0053',alt:'IT104'},{exam:'clep-0008',alt:'SS230'},
   {course:'HR400',note:'Human Resources concentration course (6 credits), taken at Purdue Global inside the open electives. Any eligible course can replace it.'},
   {course:'MT340',note:'Human Resources and Management concentration course (6 credits), taken at Purdue Global inside the open electives. Any eligible course can replace it.'}]},
 {slug:'bs-human-resource-management',title:'Bachelor of Science in Human Resource Management',source:S.hrm,core:coreSpec,
  major:[{codes:['AC114']},{codes:['AC116']},{codes:['MT140'],exam:'clep-0028'},{codes:['MT203'],exam:'dsst-0067'},{codes:['MT217']},{codes:['MT219'],exam:'clep-0029'},
   {codes:['HR400']},{codes:['HR410']},{codes:['HR420']},{codes:['HR435']},{codes:['HR485']},{codes:['LS311']},{codes:['MM305']},{codes:['MT302']},{codes:['MT340']},{codes:['HR499'],capstone:true}],
  open:[{exam:'clep-0027',alt:'BU204'},{exam:'clep-0026',alt:'SS144'},{exam:'clep-0020',alt:'PS124'},{exam:'dsst-0028',alt:'IT190'},{exam:'dsst-0046',alt:'MM207'},{exam:'dsst-0069',alt:'CM214'},{exam:'dsst-0072',alt:'CM240'},{exam:'dsst-0053',alt:'IT104'},{exam:'clep-0008',alt:'SS230'}]},
 {slug:'bs-organizational-management',title:'Bachelor of Science in Organizational Management',source:S.om,concentrationNote:true,core:coreSpec,
  major:[{codes:['AC112','AC114']},{codes:['MT140'],exam:'clep-0028'},{codes:['MT217']},{codes:['MT219'],exam:'clep-0029'},{codes:['LS311']},{codes:['MT300']},{codes:['CM410']},{codes:['MT304']},{codes:['MT497'],capstone:true}],
  open:[{exam:'clep-0027',alt:'BU204'},{exam:'dsst-0067',alt:'MT203'},{exam:'clep-0026',alt:'SS144'},{exam:'clep-0020',alt:'PS124'},{exam:'dsst-0028',alt:'IT190'},{exam:'dsst-0046',alt:'MM207'},{exam:'dsst-0069',alt:'CM214'},{exam:'dsst-0072',alt:'CM240'},{exam:'dsst-0053',alt:'IT104'},
   {exam:'clep-0008',alt:'SS230'},{exam:'clep-0009',alt:'SS260'},{exam:'clep-0021',alt:'PS200'},{exam:'clep-0003',alt:'CM202'},{exam:'dsst-0026',alt:'MT106'},{exam:'dsst-0066',alt:'SS270'},{exam:'dsst-0031',alt:'CM115'},{exam:'dsst-0035',alt:'SS290'}]},
 {slug:'bs-communication',title:'Bachelor of Science in Communication',source:S.comm,school:S.sbs,concentrationNote:true,
  core:[{codes:['CM107'],exam:'clep-0041'},{codes:['CM220'],exam:'dsst-0075'},{codes:['CM240'],exam:'dsst-0072'},{codes:['CS212']},{codes:['PS124'],exam:'clep-0020'},
   {lit:'math',exam:'clep-0013'},{lit:'ah',exam:'dsst-0018'},{lit:'sci',exam:'dsst-0058'},{lit:'soc',exam:'clep-0007'}],
  major:[{codes:['CM111']},{codes:['CM115']},{codes:['CM202']},{codes:['CM206']},{codes:['CM208']},{codes:['CM214'],exam:'dsst-0069'},{codes:['CM305']},{codes:['CM310']},{codes:['CM313']},
   {codes:['CM315']},{codes:['CM405']},{codes:['CM410']},{codes:['CM460']},{codes:['CM499'],capstone:true}],
  open:[{exam:'clep-0027',alt:'BU204'},{exam:'clep-0030',alt:'BU224'},{exam:'clep-0028',alt:'MT140'},{exam:'clep-0029',alt:'MT219'},{exam:'dsst-0067',alt:'MT203'},{exam:'clep-0026',alt:'SS144'},
   {exam:'dsst-0028',alt:'IT190'},{exam:'dsst-0046',alt:'MM207'},{exam:'dsst-0053',alt:'IT104'},
   {course:'CM350',note:'Public Relations concentration course (6 credits), taken at Purdue Global inside the open electives. Any eligible course can replace it.'},
   {course:'CM465',note:'Public Relations concentration course (6 credits), taken at Purdue Global inside the open electives. Any eligible course can replace it.'}]}];

// 5. Programs, routes and model fields.
const built=PROGRAMS.map(p=>({p,...buildProgram(p)}));
school.checkedOn=CHECKED;
school.publish={path:`content/curricula/${ID}.json`};
school.programDefaults={format:'Online',modalities:['online'],paceModel:'course-term'};
school.programOrder=unique([...(school.programOrder||[]),...PROGRAMS.map(p=>p.slug)]);
school.routes=school.routes||[];
for(const {p,req,coreSum,majorSum,openSum,outside} of built){
 const title=p.title,catQuote=must(p.source,title),totalQ=must(p.source,'TOTAL CREDITS 180');
 const mf={
  catalogYear:'2026-2027',
  catalogIdentity:{kind:'reviewed-current-catalog',label:CATALOG_LABEL,sourceUrl:school.sources.find(s=>s.id===p.source).url,checkedOn:CHECKED},
  defaultProviders:['CLEP','DSST'],
  institutionMinCredits:45,upperMinCredits:0,majorMinInstitutionCredits:0,
  paceModel:'course-term',termWeeks:10,paceSourceUrl:school.sources.find(s=>s.id===S.cal).url,paceSourceIds:[S.cal,S.reg],paceCheckedOn:CHECKED,
  pacePolicy:{status:'reviewed-schedule',selfPaced:false,scheduleBasis:'academic-terms',sourceIds:[S.cal,S.reg],quotes:[q.tenWeek,q.load],checkedOn:CHECKED},
  policyEvidence:{
   externalMaxCredits:{value:135,creditSystem:'quarter',derived:true,sourceIds:[S.pl],quotes:[q.pl75],scope:'Externally assessed prior learning (transfer, exam and other outside credit) is limited to 75 percent of the credits required: 135 of 180 quarter credits.'},
   institutionMinCredits:{value:45,creditSystem:'quarter',derived:true,sourceIds:[S.pl],quotes:[q.pl75],scope:'Derived from the 75 percent limit: at least 45 of 180 quarter credits are Purdue Global courses.'},
   alternativeMaxCredits:{value:135,creditSystem:'quarter',derived:true,sourceIds:[S.pl],quotes:[q.pl75],checkedOn:CHECKED,scope:'The same 75 percent limit applies to any combination of externally assessed prior learning, including exam credit.'}},
  pricing:{model:'per-credit',amount:371,period:'quarter credit',currency:'USD',
   fees:[{id:'resource-fee',label:'Resource fee',amount:345,per:'term',currency:'USD'}],
   sourceIds:[S.tuition],sourceUrl:school.sources.find(s=>s.id===S.tuition).url,checkedOn:CHECKED,quotes:[q.tuition,q.fee,q.books,q.published],
   notes:['$371 per quarter credit hour for undergraduate online programs, plus a $345 resource fee each 10-week term (standard undergraduate program).','Military, Indiana-resident and other reduced rates are not applied.'],
   exclusions:['Undergraduate books and instructional materials are waived by Purdue Global (estimated at $50 to $250 per course).','CLEP and DSST exam and test-center fees are estimated separately.']},
  policySourceIds:[S.pl,S.types,S.cbe,S.gened,S.grad,p.school||S.sbit],
  coverage:'complete',completeExecutablePathway:false,
  coverageLabel:`Complete 180-quarter-credit ${title} ledger from the ${CATALOG_LABEL}, with outside options only from Purdue Global’s own CLEP and DSST credit-by-exam charts.`,
  curriculumSections:[
   {id:'core',title:`Core Requirements (${coreSum} credits)`,parentId:'general',requirementIds:req.filter(r=>r.group==='core').map(r=>r.id),sourceId:p.source},
   {id:'major-requirements',title:`Major Requirements (${majorSum} credits)`,parentId:'major',requirementIds:req.filter(r=>r.group==='major').map(r=>r.id),sourceId:p.source},
   {id:'open-electives',title:`Open Electives (${openSum} credits)`,parentId:'elective',requirementIds:req.filter(r=>r.group==='open-electives').map(r=>r.id),sourceId:p.source}],
  rulesNotes:[
   'Credit units are Purdue Global quarter credits throughout. Purdue Global counts 1 semester credit as 1.5 quarter credits; its exam charts list the quarter credits it awards for each exam.',
   'Outside options come only from Purdue Global’s CLEP and DSST charts, which list exams “generally accepted for credit” with a sufficient score (typically 50 or higher for CLEP and 400 or higher for DSST). Credit may vary by exam version and score.',
   'Purdue Global requires an ACE credit recommendation for exam credit; every DSST exam in this plan is on ACE’s current active DSST list.',
   `Outside credit in this plan: ${outside} of 180 quarter credits, within Purdue Global’s 75 percent (135-credit) limit for externally assessed prior learning.`,
   'Send official exam results before your final term; Purdue Global awards credit only from official documentation and not for a course you are taking.',
   'Program capstones cannot be satisfied by prior learning, so the capstone is a Purdue Global course in the last term.',
   'Cost is an estimate: $371 per quarter credit plus the $345 resource fee per 10-week term, before grants, military or Indiana rates. Exam fees are estimated separately.'],
  unresolved:[],
  policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'published-current-catalog',sourceIds:[S.pl],quotes:[q.pl75],checkedOn:CHECKED,message:'Purdue Global’s catalog limits any combination of externally assessed prior learning to 75 percent of an undergraduate credential (135 of 180 quarter credits).'}]};
 const program={kind:'pathway-kit-program',version:1,slug:p.slug,modelId:`curriculum-${ID}-${p.slug}`,routeIds:[`${ID}-${p.slug}`],title,level:'bachelor',catalog:`2026-2027`,totalCredits:180,
  review:{status:'reviewed',reviewer:'Grok Bot (GRO-39 plan build)',reviewedOn:CHECKED},
  policies:{
   transferMaxCredits:{value:135,creditSystem:'quarter',derived:true,sourceIds:[S.pl],quotes:[q.pl75]},
   oneAwardPerSourceCourse:{value:true,basis:'Purdue Global’s charts match each exam to one course or elective, so each exam counts once in this plan.',sourceIds:[S.cbe],quotes:[q.clepHead]}},
  quotes:[catQuote,totalQ,q.pl75,q.capstone,q.allAwarded,q.discretion,q.official,q.aceExam,q.cbeEach,q.cbeFinal,q.clepChart,q.dsstChart,q.gpa],
  modelFields:mf,requirements:req};
 writeJ(`content/pathway-kits/${ID}/programs/${p.slug}.json`,program);
 const route={id:`${ID}-${p.slug}`,title,school:school.name,schoolId:ID,level:'bachelor',modalities:['online'],field:'business',fields:['business'],goals:['any-degree','career-growth','change-career'],paceModel:'course-term',
  url:school.sources.find(s=>s.id===p.source).url,sourceId:p.source,degreeCredits:180,creditUnit:'quarter',status:'listed',checkedOn:CHECKED};
 const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);
}
writeJ(`content/pathway-kits/${ID}/school.json`,school);

// 6. Equivalency rows (one per exam, placed explicitly in each program that uses it) and placement modes.
{const f=`content/pathway-kits/${ID}/equivalencies.json`,eq=readJ(f);
 eq.conditionLibrary={...eq.conditionLibrary,
  'pg-cbe-score':'Purdue Global’s chart lists this exam as “generally accepted for credit” with a sufficient score (typically 50 or higher for CLEP, 400 or higher for DSST); credit may vary by exam version and score. Check the score with your Purdue Global advisor before you test.',
  'pg-cbe-official-results':'Send official exam results to Purdue Global’s Office of the Registrar before your final term; credit is not awarded for a course you are taking.',
  'pg-cbe-program-fit':'Purdue Global awards exam credit “as long as it meets your program’s guidelines and course outcomes”; credit is awarded at the University’s discretion.'};
 delete eq.modes;eq.placementModes={...eq.placementModes,
  'pg-exact-named-course':{placementEvidence:{placementType:'exact-named-requirement',citeInOption:true}},
  'pg-literacy-named-course':{placementEvidence:{placementType:'exact-named-requirement',citeInOption:true}},
  'pg-open-elective':{set:{placementType:'elective'},placementEvidence:{placementType:'free-elective',citeInOption:true}}};
 eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
 const progTitle=Object.fromEntries(PROGRAMS.map(p=>[p.slug,[p.title,p.source]]));
 for(const [key,placements] of rowsUsed){
  const [provider,code,title,rcode,rtitle,credits,chart,upper=false]=EX[key];
  const min=provider==='CLEP'?50:400;
  const base={status:'published',provider,code,credits,creditSystem:'quarter',sourceIds:[S.cbe,S.types,S.pl],evidence:'published',evidenceType:'official-receiving-school-equivalency',
   creditOrigin:'alternative',sourceType:'alternative',conditionIds:['pg-cbe-score','pg-cbe-official-results','pg-cbe-program-fit'],mappingChecked:CHECKED,mappingReviewId:REVIEW,
   quotes:[must(S.cbe,chart),provider==='CLEP'?q.clepChart:q.dsstChart,q.cbeEach,q.aceExam]};
  const extraBase={upper,receivingClassification:upper?'Upper level (300/400 business elective)':'Lower level (100/200)',examTitle:title,typicalMinScore:min};
  if(rcode){
   eq.equivalencies.push({id:rowId(key),...base,scope:{programs:Object.keys(placements)},placements:Object.fromEntries(Object.entries(placements).map(([slug,requirementId])=>[slug,{requirementId}])),
    receivingCode:rcode,receivingTitle:rtitle,
    extra:{...extraBase,placementBasis:`Purdue Global’s ${provider} chart matches “${title}” to ${rcode} ${rtitle} (${credits} quarter credits).`}});
   continue;}
  // Elective-category awards: one row per program, with that program's reviewed open-elective placement.
  for(const [slug,requirementId] of Object.entries(placements)){
   const [programName,catId]=progTitle[slug];
   eq.equivalencies.push({id:rowId(key,slug),...base,scope:{programs:[slug]},placements:{[slug]:{requirementId}},receivingTitle:rtitle,
    mappingEvidence:{schoolName:school.name,publisher:school.name,provider,providerCourseCode:code,receivingCategory:rtitle,credits,creditSystem:'quarter',sourceIds:[S.cbe],claimOrigin:'receiving-school-published',
     scope:`Purdue Global’s ${provider} credit-by-exam chart awards ${credits} quarter credits as a ${rtitle} for this exam.`},
    extra:{...extraBase,allocationType:'free-elective-category',receivingCategory:rtitle,categoryPlacementReviewed:true,categoryPlacementReviewId:REVIEW,receivingMapStatus:'published-institutional-category',mappingResearchClosed:true,
     degreePlacementEvidence:{modelId:`curriculum-${ID}-${slug}`,schoolName:school.name,programName,catalogYear:'2026-2027',modality:'online',requirementId,receivingCategory:rtitle,credits,actualAllocatedCredits:credits,creditSystem:'quarter',placementType:'free-elective-category',sourceIds:[catId,S.cbe],
      scope:'Open electives accept any college-level credit Purdue Global awards; the chart names the elective category for this exam. The exam is placed in one open-elective slot only.'},
     placementBasis:`Purdue Global’s ${provider} chart awards ${credits} quarter credits as a ${rtitle} for “${title}”; this plan uses it only as an open elective.`}});}
 }
 eq.equivalencies.sort((a,b)=>(a.mappingReviewId===REVIEW)-(b.mappingReviewId===REVIEW)||0);
 const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(root,f),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}

// 7. Estimate rates: Purdue Global tuition entry and a DSST exam price.
{const f='content/estimates/plan-estimate-rates.json',rates=readJ(f);
 const tm=readJ('content/source-captures/e65dc8abcd3cc923.json'),dm=readJ('content/source-captures/a3d71ef578cf06ae.json');
 const dsstQuote='The test fee is $100 per exam. This fee does not include any administrative costs the testing site may require.';
 if(!norm(fs.readFileSync(path.join(root,'content/source-captures/a3d71ef578cf06ae.txt'),'utf8')).includes(norm(dsstQuote)))throw Error('DSST price quote missing');
 const sources=[
  {id:'purdue-global-tuition-2026-27',title:'Purdue Global: Undergraduate and Graduate Tuition and Fees ($371 per quarter credit; $345 resource fee per term)',url:tm.url,checkedOn:CHECKED,capture:'content/source-captures/e65dc8abcd3cc923.txt',sha256:tm.sha256,edition:WEB_EDITION,recheckBy:RECHECK,quotes:[q.tuition.text,q.fee.text,q.published.text]},
  {id:'dsst-exam-pricing',title:'DSST (Prometric): exam fee $100 per exam; test-site administration fees are separate',url:dm.url,checkedOn:CHECKED,capture:'content/source-captures/a3d71ef578cf06ae.txt',sha256:dm.sha256,recheckBy:RECHECK,quotes:[dsstQuote]}];
 for(const s of sources){const i=rates.sources.findIndex(x=>x.id===s.id);if(i>=0)rates.sources[i]=s;else rates.sources.push(s);}
 const dsst={provider:'DSST',type:'exam',amount:100,currency:'USD',label:'$100 exam fee; testing-site administration is separate',sourceIds:['dsst-exam-pricing'],missing:['DSST test-site or remote-proctor administration fees vary and are not included.']};
 {const i=rates.providers.findIndex(x=>x.provider==='DSST');if(i>=0)rates.providers[i]=dsst;else{const c=rates.providers.findIndex(x=>x.provider==='CLEP');rates.providers.splice(c>=0?c+1:rates.providers.length,0,dsst);}}
 const entry={id:'purdue-global-online-2026-27-bachelors',modelIds:PROGRAMS.map(p=>`curriculum-${ID}-${p.slug}`),school:school.name,modality:'online',creditSystem:'quarter',degreeUnits:180,catalogs:['2026-2027'],
  tuition:{type:'per-credit',rate:371},feesPerUnit:0,feesPerTerm:345,oneTimeFees:0,feeBreakdown:[{label:'Resource fee',amount:345,frequency:'per-term'}],
  pace:{min:6,max:18,defaultMin:10,defaultMax:12},termLabel:'10-week term',termMonths:2.3,sourceIds:['purdue-global-tuition-2026-27'],
  missing:['Uses Purdue Global’s standard $371 per quarter credit undergraduate online rate and the $345 resource fee per term. Military, veteran and Indiana-resident rates and grants are not applied.',
   'Undergraduate books and instructional materials are waived by Purdue Global; some courses may need materials from another source.',
   'Purdue Global’s credit load is 6 to 18 quarter credits per 10-week term; the default pace of two courses (10–12 credits) per term is a planning assumption.']};
 {const i=rates.entries.findIndex(r=>r.id===entry.id);if(i>=0)rates.entries[i]=entry;else{const gi=rates.entries.findIndex(r=>/^phoenix-.*-(reviewed|graduate-)/.test(r.id));if(gi>=0)rates.entries.splice(gi,0,entry);else rates.entries.push(entry);}}
 writeJ(f,rates);}
console.log(JSON.stringify({programs:built.map(b=>({slug:b.p.slug,requirements:b.req.length,core:b.coreSum,major:b.majorSum,open:b.openSum,outside:b.outside,share:Math.round(b.outside/180*1000)/10})),rows:rowsUsed.size}));
