/** Build the campus ledger only from retained official catalog text. No AI/API calls. */
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const base=resolve(import.meta.dirname,'..');
const schoolDir=resolve(base,'content/pathway-kits/tiffin');
const catalogUrl='https://www.tiffin.edu/wp-content/uploads/2026_27-Academic-Bulletin.pdf';
const sourceId='tiffin-campus-bulletin-2026-2027';
const slug='business-management-bba-campus-2026';
const ge=[
 ['ENG141','Introduction to Rhetoric and Academic Writing','ENG141 Introduction to Rhetoric and Academic Writing 3 hours'],
 ['ENG142','Rhetoric and Academic Writing','ENG142 Rhetoric and Academic Writing 3 hours'],
 ['COM130','Introduction to Speech Communication in the Digital Era','COM130 Introduction to Speech Communication in the Digital Era 3 hours'],
 ['MAT181','College Algebra','MAT181 College Algebra OR'],
 ['MAT273','Applied Statistics I','MAT273 Applied Statistics I 3 hours'],
 ['NAT130','Foundations of Healthy Living','NAT130 Foundations of Healthy Living 3 hours'],
 ['DLA101','Digital Literacy and AI Fluency','DLA101 Digital Literacy and AI Fluency 3 hours'],
 ['PHI215','Ethics','PHI215 Ethics'],
 ['DEC100','Engage','DEC100 Engage 3 hours'],
 ['DEC200','Explore','DEC200 Explore/DEC250 3 hours'],
 ['DEC300','Connections','DEC300 Connections/DEC320 Connections (transfer students with 60 credit hours or more) 3 hours'],
 ['DEC400','Impact','DEC400 Impact 3 hours']
];
const core=[
 ['ACC210','Financial Accounting'],
 ['CST285','Spreadsheet Applications & Data Analysis for Decision Making'],
 ['ECO221','Principles of Macroeconomics'],
 ['ECO222','Principles of Microeconomics'],
 ['FIN301','Business Finance'],
 ['LAW211','Business Law I'],
 ['MGT201','Management of Organizations'],
 ['MGT495','Organizational Strategy'],
 ['MKT151','Introduction to Marketing'],
 ['MGT470','Internship','Internship (ACC470, FIN470, MGT470, MKT470, or SMG470) 3 hours']
];
const major=[
 ['ACC228','Managerial Accounting'],['LAW321','Employment and Labor Law'],
 ['MGT221','Supply Chain Management'],['MGT301','Organizational Behavior'],
 ['MGT312','Data Analytics for Managers'],['MGT317','Human Resource Management'],
 ['MGT351','Managing Across Cultures'],['MGT359','Small Business Management'],
 ['MGT404','Organizational Theory'],['MGT411','International Management']
];
const requirements=[...ge.map(x=>[x,'general','Tiffin Core (DEC)']),...core.map(x=>[x,x[0]==='MGT495'?'capstone':'major','Business core']),...major.map(x=>[x,'major','Business Management major'])].map(([[code,title,quote],category,group])=>({
 id:code.toLowerCase(),code,title,credits:3,category,group,institutionalOnly:false,
 upper:Number(code.match(/\d+/)?.[0])>=300,sourceIds:[sourceId],
 quotes:[{sourceId,text:quote||`${code} ${title} 3 hours`}],
 institutionOptions:[{code,title,credits:3,upper:Number(code.match(/\d+/)?.[0])>=300,sourceIds:[sourceId],url:catalogUrl}],
 ...(code==='MAT181'?{choiceBasis:'Named baseline selection from MAT181, MAT185 or MAT275. The common 3-credit quantity is stated at the end of that alternative list.'}:{}),
 ...(code==='PHI215'?{choiceBasis:'Named baseline selection from the one-course, 3-credit approved humanities list.'}:{}),
 ...(code==='DEC300'?{notes:'The catalog names DEC320 Connections for transfer students with 60 or more credits. This draft must be adjusted to the student-specific transfer entry point before review.'}:{})
 }));
for(const [code,title,quote]of [
 ['ART210','Art Appreciation','ART210 Art Appreciation (3 cr. hours)'],
 ['CUL210','Comparative Cultures','CUL210 Comparative Cultures (3 cr. hours)'],
 ['ENG201','Introduction to Literature','ENG201 Introduction to Literature (3 cr. hours)'],
 ['HIS201','Introduction to Historical Events','HIS201 Introduction to Historical Events (3 cr. hours)'],
 ['MUS255','Survey of Popular Music','MUS255 MUS: MUSIC Survey of Popular Music (3 cr. hours)'],
 ['PSY101','Introduction to Psychology','PSY101 Introduction to Psychology (3 cr. hours)'],
 ['SOC101','Principles of Sociology','SOC101 Principles of Sociology (3 cr. hours)'],
 ['LDR210','Business Communication','LDR210 Business Communication (3 cr. hours)']
])requirements.push({id:code.toLowerCase(),code,title,credits:3,category:'elective',group:'Open Electives/Minor',institutionalOnly:false,upper:false,freeElective:true,sourceIds:[sourceId],quotes:[{sourceId,text:quote},{sourceId,text:'Open Electives/Minor 24 hours'},{sourceId,text:'A minimum of fifteen (15) hours of electives must be taken at the 200-400 level.'}],institutionOptions:[{code,title,credits:3,upper:false,sourceIds:[sourceId],url:catalogUrl}],choiceBasis:'Named baseline choice from the catalog’s unrestricted open elective allocation. Six selected courses are at the 200 level, exceeding the fifteen-credit 200–400 minimum; the same course is counted only once.'});

export const candidate={kind:'pathway-kit-program',version:1,slug,modelId:`curriculum-tiffin-${slug}`,routeIds:[],title:'Business Management (B.B.A.) — Campus',level:'bachelor',catalog:'2026–2027',totalCredits:120,creditSystem:'semester',modalities:['campus'],format:'Residential',catalogUrl,review:{status:'draft'},heldReason:'The public accelerated-library gate requires at least 50% supported outside credits. Current Sophia matching alone cannot reach it; current campus institutional awards, named elective choices, prerequisites, DEC transfer treatment and source stacking remain unresolved.',sources:[],requirements,modelFields:{catalogYear:'2026–2027',coverage:'partial',completeExecutablePathway:false,institutionMinCredits:30,externalMaxCredits:90,defaultProviders:['Sophia'],paceModel:'unknown',policyEvidence:{institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[sourceId],scope:'University-wide minimum at Tiffin; the separate forty-eight-credit four-year-institution rule also applies.'},externalMaxCredits:{value:90,creditSystem:'semester',sourceIds:[sourceId],derived:true,calculation:'120 required credits minus the minimum 30 at Tiffin. This is a theoretical outside ceiling, not verified transferable degree coverage.'}},fourYearInstitutionMinCredits:48,fourYearInstitutionMinimumIncludesTiffin:true,rulesNotes:['The current catalog requires forty-eight credits from accredited four-year institutions, including thirty at Tiffin. An all-community-college-plus-Sophia route cannot imply a thirty-credit Tiffin finish.','The thirty-credit Sophia and Study.com offers cannot be stacked without further school evidence. The combined thirty-credit exam/CPL rule requires classification review.','DLA101 Digital Literacy and AI Fluency is a current requirement. No substitution of the older DLT101 Sophia target is inferred.','Sophia Organizational Behavior maps to MGT200; the current major requires MGT301. No substitution or upper-division award is inferred.','The catalog requires fifteen elective credits at the 200–400 level; 200-level courses are not automatically upper division.','This is an internal draft and makes no one-year completion or campus-price promise.']} };

async function findCatalogCapture(){
 const dir=resolve(base,'content/source-captures');
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const names=entry.isDirectory()&&entry.name.startsWith('tiffin-campus-')?(await readdir(resolve(dir,entry.name))).map(name=>entry.name+'/'+name):[entry.name];
  for(const name of names)if(name.endsWith('.json')){
   let meta;try{meta=JSON.parse(await readFile(resolve(dir,name),'utf8'));}catch{continue;}
   if(meta.url===catalogUrl&&meta.status===200){const path='content/source-captures/'+name.replace(/\.json$/,'.txt');const body=await readFile(resolve(base,path),'utf8');if(body.includes('MGT312')&&body.includes('DLA101'))return path;}
  }
 }
 return null;
}
const capture=await findCatalogCapture();
await mkdir(resolve(schoolDir,'research'),{recursive:true});
if(!capture){
 await writeFile(resolve(schoolDir,'research/tiffin-campus-candidate-2026-11-29.json'),JSON.stringify({...candidate,researchOnly:true,publicationAllowed:false,sources:[{id:sourceId,title:'Tiffin University 2026–2027 Academic Bulletin',url:catalogUrl,checked:'2026-11-29',evidenceReceipt:'content/source-captures/tiffin-campus-waldorf-campus-native-ledger-response-2026-11-29.json',capturePending:true}]},null,2)+'\n');
 console.log('Saved complete 120-credit research candidate; raw official catalog capture required before program-kit draft.');
}else{
 candidate.sources=[{id:sourceId,title:'Tiffin University 2026–2027 Academic Bulletin',url:catalogUrl,checked:'2026-11-29',kind:'university',capture}];
 candidate.heldReason='Current Sophia matching is limited to thirty credits, below the unchanged fifty-percent supported outside-credit publication threshold. Current campus institutional maps, full prerequisite review, the four-year-institution minimum and DEC transfer treatment require resolution.';
 candidate.policies={oneAwardPerSourceCourse:{value:true,sourceIds:[sourceId],quotes:[{sourceId,text:'No course may be used to meet the requirement of more than one Bachelor curriculum component.'}]},alternativeMaxCredits:{value:30,creditSystem:'semester',sourceIds:['tiffin-transfer-students'],quotes:[{sourceId:'tiffin-transfer-students',text:'This partnership allows prospective students to transfer in up to 30 credit hours from Sophia’s self-paced, online general education courses.'}],basis:'The only mapped alternative provider used by this internal draft is Sophia. This thirty-credit ceiling does not classify or approve stacking any other provider.'}};
 candidate.modelFields.coverageLabel='Internal complete named 120-credit catalog baseline; transfer acceleration and one-year campus completion remain unverified.';
 candidate.modelFields.pricing={model:'per-semester',currency:'USD',tuitionPerSemester:17850,fullTimeCredits:[12,17],additionalCredit:1030,campusServicesFeePerSemester:275,technologyFeePerSemester:225,sourceIds:[sourceId],checkedOn:'2026-11-29',notes:'Published 2026–2027 seated-campus full-time tuition and named semester fees. No per-credit online rate is applied to the campus program. Housing, food, course fees, materials and aid remain separate.'};
 candidate.modelFields.pacePolicy={status:'unverified-completion-sequence',sourceIds:[sourceId],basis:'DEC250 requires 28–54 credits; DEC300 requires DEC200 or DEC250 and 55–81 credits; DEC320 requires an associate degree; DEC400 lists DEC300 and 82 completed credits. The exact transfer substitution/sequence must be established before any one-year completion claim.'};
 candidate.modelFields.policyEvidence.fourYearInstitutionMinCredits={value:48,creditSystem:'semester',sourceIds:[sourceId],quotes:[{sourceId,text:'A student must complete a minimum of 48 semester hours of course work at an accredited, 4-year college or university. In addition, a student must complete a minimum of 30 semester hours at Tiffin University in order to receive a Bachelor degree.'}],scope:'Credits at Tiffin count within the forty-eight-credit accredited four-year-institution minimum. Outside institutional credit requires independently documented original institution status and actual Tiffin receiving awards.'};
 candidate.modelFields.rulesNotes.push('If all outside credit is from alternative providers or two-year colleges, the forty-eight-credit four-year-institution requirement implies at least forty-eight credits at Tiffin. Reaching the thirty-credit Tiffin floor would require at least eighteen other qualifying four-year-institution credits.');
 await mkdir(resolve(schoolDir,'programs'),{recursive:true});
 await writeFile(resolve(schoolDir,'programs',slug+'.json'),JSON.stringify(candidate,null,2)+'\n');
 const old=resolve(schoolDir,'research/tiffin-campus-candidate-2026-11-29.json');
 await writeFile(old,JSON.stringify({kind:'campus-pathway-research-receipt',version:1,checkedOn:'2026-11-29',modelId:candidate.modelId,programPath:'content/pathway-kits/tiffin/programs/'+slug+'.json',publicationAllowed:false,sourceId,capture,degreeCredits:120,namedBaselineCredits:120,institutionMinCredits:30,fourYearInstitutionMinCredits:48,onlyMappedAlternativeProvider:'Sophia',mappedAlternativeCeiling:30,minimumOutsideCreditsForAcceleratedLibrary:60,oneYearCompletionVerified:false,providerStackingVerified:false,unresolved:['Current campus institutional-course equivalencies and original college course identities','Application of the combined thirty-credit exam/CPL ceiling to Sophia and Study.com; stacking cannot be inferred','Transfer-specific DEC waivers, course identity and prerequisite sequence','Complete course-specific prerequisite review and actual campus availability','Student-specific four-year institutional credit audit']},null,2)+'\n');
 const body=await readFile(resolve(base,capture),'utf8'),lines=body.split('\n');
 const courseFacts=requirements.map(requirement=>{
  const start=lines.findIndex(line=>new RegExp('^[A-Z :|&]*'+requirement.code+'(?: \\([Ww]\\))?(?: UNDERGRADUATE)?$').test(line));
  if(start<0)return {code:requirement.code,status:'description-not-located'};
  let end=start+1;
  while(end<lines.length&&!/^[A-Z :|&]*[A-Z]{2,4}\d{3}[A-Z]?(?:$| \(|,|\/| UNDERGRADUATE$)/.test(lines[end]))end++;
  const description=lines.slice(start,end).join('\n');
  const credit=description.match(/\((\d+(?:\.\d+)?) cr\. hours\)/);
  const descriptionLines=description.split('\n'),prerequisiteStart=descriptionLines.findIndex(line=>/^Prerequisites?:/.test(line));
  let prerequisiteText=null;
  if(prerequisiteStart>=0){let stop=prerequisiteStart+1;while(stop<descriptionLines.length&&stop<prerequisiteStart+5&&!/^(This |The |A |An |Topics |Introduction |Provides )/.test(descriptionLines[stop]))stop++;prerequisiteText=descriptionLines.slice(prerequisiteStart,stop).join('\n');}
  return {code:requirement.code,plannedTitle:requirement.title,plannedCredits:requirement.credits,descriptionCredits:credit?Number(credit[1]):null,sourceIds:[sourceId],quotes:[{sourceId,text:description}],prerequisiteText,structuredPrerequisitesReviewed:false,studentRegistrationEligibilityConfirmed:false};
 });
 await writeFile(resolve(schoolDir,'research/tiffin-campus-course-facts-2026-11-29.json'),JSON.stringify({kind:'campus-course-description-review',version:1,checkedOn:'2026-11-29',modelId:candidate.modelId,sourceId,capture,publicationAllowed:false,scope:'Complete captured catalog course-description blocks for the named baseline. Retained prerequisite prose is research evidence; absence of a parsed prerequisite is not a verified no-prerequisite claim.',courses:courseFacts},null,2)+'\n');
 console.log('Saved internal campus draft '+candidate.modelId+' using '+capture);
}
