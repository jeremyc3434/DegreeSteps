/** Retain the residential Business evidence without reconciling conflicting totals by invention. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const base=resolve(import.meta.dirname,'..');
const capture='content/source-captures/waldorf-campus-2026-11-29/6aacafdaacc76823.txt';
const sourceId='waldorf-campus-catalog-2026-2027';
const url='https://waldorf.edu/media/1l0p0vfz/waldorf-university-catalog-2026-2027-vol-121.pdf';
const text=await readFile(resolve(base,capture),'utf8');
const normalize=s=>s.normalize('NFKC').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
function quote(value){if(!normalize(text).includes(normalize(value)))throw Error('Missing official quote: '+value);return {sourceId,text:value};}
const business=[
 ['BUS 155','Computer Applications',3],['BUS 220','Principles of Accounting',4],
 ['BUS 225','Managerial Accounting',4],['BUS 300','Principles of Management',3],
 ['BUS 322','Marketing',3],['BUS 330','Business Communications',3],
 ['BUS 340','International Business',3],['BUS 380','Strategic Business Management',3],
 ['BUS 410','Business Law',3],['BUS 450','Senior Seminar',4],
 ['BUS 495','Internship (200 hours)',8],['ECO 251','Macroeconomics',3],
 ['ECO 252','Microeconomics',3],['MTH 101','General Education Mathematics',4],
 ['MTH 201','Elementary Statistics',4]
].map(([code,title,credits])=>({code,title,credits,creditSystem:'semester',upper:Number(code.match(/\d+/)[0])>=300,sourceIds:[sourceId],quotes:[quote(code==='MTH 101'?'MTH 101* General Education Mathematics * 4':`${code} ${title} ${credits}`)]}));
const management=[['BUS 320','Financial Management'],['BUS 324','Production and Operations Management'],['BUS 326','Organizational Theory and Behavior'],['BUS 413','Entrepreneurship and Small Business Management'],['BUS 425','Human Resources Management']].map(([code,title])=>({code,title,credits:3,creditSystem:'semester',upper:true,sourceIds:[sourceId],quotes:[quote(`${code} ${title} 3`)]}));
const core=[
 {code:'HUM 100',title:'Warrior Seminar',credits:3,quote:'HUM 100: Warrior Seminar'},
 {code:'ENG 120',title:'Composition I',credits:3,quote:'ENG 120: Composition I ▲ 3'},
 {code:'ENG 121',title:'Composition II',credits:3,quote:'ENG 121: Composition II ▲ 3'},
 {title:'Literature Elective (200 or above)',credits:3},
 {title:'Religion or Philosophy Elective',credits:3},
 {code:'PHL 111',title:'Critical Thinking',credits:3,quote:'PHL 111: Critical Thinking 3'},
 {code:'REL 435A',title:'Life, Meaning, and Vocation',credits:3,quote:'REL 435A Life, Meaning, and Vocation 3'},
 {title:'History Elective',credits:3},
 {title:'ART, CWR 201, CWR 370, CWR 375, CWR 380, HUM 120, or THR',credits:3},
 {title:'Science Elective (with Lab)',credits:4},
 {title:'Social/Behavioral Science Elective',credits:6},
 {title:'MTH 101 or Higher Elective',credits:4},
 {title:'Speech Elective',credits:3},
 {title:'Global Elective',credits:3},
 {title:'Non-Major Elective Credits (17 credits)',credits:17}
].map(({quote:q,...row})=>({...row,creditSystem:'semester',sourceIds:[sourceId],quotes:[quote(q||row.title)]}));
const total=rows=>rows.reduce((sum,row)=>sum+row.credits,0);
const data={kind:'campus-pathway-research-candidate',version:1,checkedOn:'2026-11-29',schoolId:'waldorf',proposedModelId:'curriculum-waldorf-business-management-ba-residential-2026',programTitle:'Business (B.A.), Management track — Residential',catalog:'2026–2027',modalities:['campus'],publicationAllowed:false,personalAwardsCreated:0,sources:[{id:sourceId,title:'Waldorf University 2026–2027 Catalog, Vol. 121',url,checked:'2026-11-29',kind:'university',capture}],degreeMinimumCredits:124,creditSystem:'semester',generalEducation:{printedCredits:64,listedCredits:total(core),rows:core},businessCore:{printedCredits:54,listedCredits:total(business),rows:business},managementTrack:{printedCredits:15,listedCredits:total(management),rows:management},unreconciledListedTotal:total(core)+total(business)+total(management),policies:{transferPercent:{value:75,quotes:[quote('Up to 75-percent (75%) of undergraduate courses can be transferred into an undergraduate degree program based upon the degree requirements.')]},minimumInstitutionalAt124:{value:31,derived:true,calculation:'124 - (124 × 0.75)',scope:'Theoretical lower bound at the minimum degree size. Exact applicable outside awards and the upper-division requirement remain separate.'},upperMinCredits:{value:37,quotes:[quote('(R) Requires that a minimum of 37 upper-division semester credits presented for graduation be at the 300/3000 – 400/4000 level')]},internshipAtSchool:{codes:['BUS 495'],credits:8,quotes:[quote('All required Departmental internships and student teaching must be completed at Waldorf University to earn a Waldorf University degree.')]},nonMajorElectives:{credits:17,quotes:[quote('Any courses not applied to the primary major field of study, with the exception of the Education Department and Teacher\'s program.')]},onlineCourseRestrictions:{quotes:[quote('Within the Core Curriculum, residential students may only apply online courses to the elective credits of the Non-Disciplinary or Disciplinary Studies areas.'),quote('Within the major, any online course that is part of a student\'s primary major field of study and offered residentially must be taken residentially.')]},normalSemesterLoad:{credits:16,maximumRegularCredits:19,quotes:[quote('Sixteen (16) semester credit hours including physical education, athletics, and music activities constitute a normal program of study per semester. Regularly enrolled students may register for 12.0 to 19.0 semester credit hours.')]}},campusCost:{academicYear:'2026–2027',currency:'USD',tuitionAnnual:26008,fullTimeSemesterRange:[12,19],comprehensiveFeeAnnual:1508,roomAndBoardBaseAnnual:11147,totalOfListedAnnualComponents:38663,includesAid:false,oneYearCompletionVerified:false,quotes:[quote('Residential Full-Time Tuition 2026-2027 year.................................................................$26,008 annually'),quote('Full-time students......................... $1,508 annually'),quote('Residential Living Options and Rates.........................................................$11,147 per year (base)')],scope:'Published two-semester full-time tuition, comprehensive fee and base double-room/meal-plan charge. This is not an all-in student-specific cost; course fees, deposits and additional expenses remain separate.'},gaps:[{code:'catalog-core-credit-conflict',blocking:true,message:'The Business Major Requirements heading prints 54 credits; its 15 named rows sum 55. Do not change a printed course award to force the heading total.'},{code:'unreconciled-unique-degree-ledger',blocking:true,message:'GE 64 plus 55 named business credits plus 15 Management credits totals 134 before overlaps. The printed degree minimum is 124. Any approved core/major sharing and replacement elective credits must be established explicitly; 17 nonmajor credits cannot be filled with primary major courses.'},{code:'residential-provider-scope',blocking:true,message:'Sophia partner awards use online four-digit receiving codes. They are not residential three-digit awards. No Sophia course is placed in this campus candidate.'},{code:'named-institutional-transfer-map',blocking:true,message:'Current NICC and Waldorf transfer-hub pages establish a partnership and individualized evaluation, but the linked NICC Business page is not an exact Waldorf course-by-course map. No original college course or receiving award is invented.'},{code:'one-year-sequence',blocking:true,message:'Thirty-one theoretical institutional credits do not establish one-year completion. BUS 495 is an eight-credit required institutional internship; course prerequisites, Fall/Spring availability and required upper credits must fit the actual audit.'}],followUpUrls:['https://waldorf.edu/degree-programs/bachelors/ba-business/','https://waldorf.edu/online-residential-admissions/waldorf-transfer-advantage/','https://waldorf.edu/residential/admissions/transfer-students/transfer-student-admissions/','https://www.nicc.edu/admissions/transfer-information/transfer-agreements/']};
await mkdir(resolve(base,'content/pathway-kits/waldorf/research'),{recursive:true});
await writeFile(resolve(base,'content/pathway-kits/waldorf/research/waldorf-campus-candidate-2026-11-29.json'),JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({proposedModelId:data.proposedModelId,publicationAllowed:false,generalCredits:total(core),businessPrinted:54,businessListed:total(business),management:total(management),unreconciledListedTotal:data.unreconciledListedTotal,gaps:data.gaps.map(row=>row.code)},null,2));
// The first-pass component inventory is historical. Always apply the primary-source reconciliation before stopping.
await import('./waldorf-campus-ledger-2026-11-29.mjs');
