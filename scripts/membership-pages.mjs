/** Public membership, CLEP prep and PLA pages. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {selectClepExams,verifiedClepOptions} from './clep-frequency.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list=value=>Array.isArray(value)?value:[];

export async function loadMembershipContent(root){
  const course=JSON.parse(await readFile(resolve(root,'content/membership/clep-college-composition-modular.json'),'utf8'));
  const practice=JSON.parse(await readFile(resolve(root,'content/membership/clep-ccm-practice.json'),'utf8'));
  const pla=JSON.parse(await readFile(resolve(root,'content/membership/pla-umpi.json'),'utf8'));
  course.practiceExam={minutes:practice.minutes,questions:practice.questions};
  return{course,pla};
}

export function clepPrepIndex(plans){
  return list(plans).map(plan=>({
    id:plan.id,path:plan.path,title:plan.shortTitle||plan.title,school:plan.school,
    exams:[...new Map(verifiedClepOptions(plan).map(({option,requirement})=>[option.code,{
      code:option.code,title:option.title,receivingCode:option.receivingCode||requirement.code||'',
      receivingTitle:option.receivingTitle||requirement.title||'',
      minScore:Number.isFinite(option.minScore)?option.minScore:null,
      typicalMinScore:Number.isFinite(option.typicalMinScore)?option.typicalMinScore:null
    }])).values()]
  })).filter(plan=>plan.exams.length);
}

export async function writeMembershipData(root,dist,plans){
  const {course,pla}=await loadMembershipContent(root);
  const selection=selectClepExams(plans);
  await mkdir(resolve(dist,'data'),{recursive:true});
  await writeFile(resolve(dist,'data/clep-prep.json'),JSON.stringify({course,selection,plans:clepPrepIndex(plans)},null,2)+'\n');
  await writeFile(resolve(dist,'data/pla-umpi.json'),JSON.stringify(pla,null,2)+'\n');
  return{course,pla,selection};
}

export function membershipPrepDetails({school,option,requirement}={}){
  const receiving=[option?.receivingCode||requirement?.code,option?.receivingTitle||requirement?.title].filter(Boolean).join(' ');
  const score=Number.isFinite(option?.minScore)?'Published qualifying score: '+option.minScore:Number.isFinite(option?.typicalMinScore)?'Published typical score: '+option.typicalMinScore:'';
  return '<details class="clep-prep-link"><summary>Prep</summary><p>'+(receiving?esc(school||'This school')+' lists '+(option?.title||'this CLEP exam')+' for '+esc(receiving)+'. ':'')+(score?esc(score)+'. ':'')+'The official College Board exam fee is separate from DegreeSteps membership.</p><details><summary>Exam fee, registration and vouchers</summary><p>College Board lists a $97 CLEP exam fee. Register and pay in the My CLEP portal, then schedule with a test center. Remote proctoring adds $30 where eligible. Modern States offers free CLEP preparation and, for eligible learners, exam vouchers. Confirm current voucher rules before you register.</p><p><a href="https://clep.collegeboard.org/register-for-an-exam">College Board registration steps</a> · <a href="https://modernstates.org/">Modern States</a></p></details><p><a href="/clep-prep/college-composition-modular/">Open exam prep</a></p></details>';
}

function countLine(selection){
  const first=selection.first,follow=selection.followOns||[];
  return first.title+' is the most common verified CLEP match: '+first.plans+' of '+selection.planCount+' published degree plans. The two most common follow-on exams in those same plans are '+follow.map(item=>item.title+' ('+item.plans+' plans)').join(' and ')+'.';
}

export function renderMembershipPage(selection){
  return '<section class="site-container page-intro membership-hero membership-hero--compact"><p class="page-context">Exam prep and credit for experience</p><h1>Study for college-credit exams, or turn work experience into credit</h1><p class="page-lede">CLEP exams are low-cost college-credit exams accepted by thousands of universities. Prior Learning Assessment (PLA) turns real work experience into college credit. Check which exams fit your degree for free, then use membership study tools when you are ready.</p><div class="membership-explain"><article><h2>What CLEP means</h2><p>CLEP is the College-Level Examination Program. You study a subject, sit a timed exam, and ask a college to award credit if your score meets its rule. DegreeSteps does not award that credit.</p></article><article><h2>What PLA means</h2><p>Prior Learning Assessment lets some schools review work, military, or training experience and decide whether it matches a college course. UMPI publishes one of the clearest portfolio paths in DegreeSteps.</p></article></div><p><a class="site-button" href="/clep-prep/">Check which exams fit my degree</a> <a class="text-link" href="#membership-join">See membership</a></p></section>'+
    '<section class="site-container membership-grid"><article><h2>Most common first exam</h2><p>'+esc(countLine(selection))+'</p><details><summary>How the first exam was chosen</summary><p>Counts use verified published CLEP matches on the 174 published degree plans. Conditional listings are not counted. Lone Star College and UNH CPS stay excluded. WGU plans keep the existing transfer caveat and currently have no verified CLEP matches.</p></details></article>'+
    '<article id="membership-join"><h2>$9.99/month</h2><p>Unlimited exam study guides, timed practice tests, and guided PLA portfolio support. Cancel anytime.</p><p id="membership-status" role="status">Checking membership…</p><p><button type="button" class="site-button" id="membership-checkout">Start membership</button></p><p class="intro-note" id="membership-checkout-note">Sign in to start membership. Degree-fit lookup and the diagnostic preview stay free.</p></article></section>'+
    '<section class="site-container"><details><summary>What stays free</summary><p>Degree-plan lookup, published exam matches, the diagnostic preview, and UMPI’s published PLA rules stay free. Full lessons, timed practice exams, and PLA packet export need membership.</p></details>'+
    '<p class="intro-note membership-footnote">The official College Board exam fee is separate. DegreeSteps does not award college credit.</p></section>';
}

export function renderClepPrepLanding(selection,course){
  return '<section class="site-container page-intro"><p class="page-context">Exam prep</p><h1>See whether '+esc(course.title)+' fits your degree plan.</h1><p class="page-lede">CLEP exams are low-cost college-credit exams. Look up a published plan, try the free diagnostic preview, then study the weak topics.</p><p><a class="site-button" href="#clep-fit">Look up my plan</a></p><p class="intro-note">'+esc(countLine(selection))+'</p></section>'+
    '<section class="site-container" id="clep-fit"><h2>Degree-fit lookup</h2><label class="membership-field"><span>Published degree plan</span><select id="clep-plan-select"><option value="">Choose a plan with a verified exam match</option></select></label><div id="clep-fit-result" role="status"></div></section>'+
    '<section class="site-container"><h2>Free diagnostic preview</h2><p>Twelve questions, scored by official topic area. The full lesson set and timed practice exam are part of membership.</p><div id="clep-diagnostic"></div><p><button type="button" class="site-button" id="clep-score-diagnostic">Score diagnostic preview</button></p><div id="clep-diagnostic-result" role="status"></div></section>'+
    '<section class="site-container"><h2>Course outline</h2><ol>'+course.topics.map(topic=>'<li><strong>'+esc(topic.title)+'</strong> · about '+topic.weight+'% of the official exam</li>').join('')+'</ol><p><a class="site-button" href="/clep-prep/college-composition-modular/">Open the College Composition Modular workspace</a></p><details><summary>Official exam facts</summary><p>College Board describes College Composition Modular as a multiple-choice exam with approximately 90 questions in 95 minutes. ACE recommends a score of 50 for 3 semester hours. Each college sets its own credit rule. The College Board exam fee is $97 and is separate from membership.</p><p><a href="'+esc(course.officialUrl)+'">Official College Board exam page</a></p></details></section>';
}

export function renderClepWorkspace(course){
  return '<section class="site-container page-intro"><p class="page-context">Exam prep workspace</p><h1>'+esc(course.title)+'</h1><p class="page-lede">This is a study workspace for a college-credit exam. Review the official topic areas, then take a timed practice exam. Progress stays in this browser and syncs to your account when you are signed in.</p><p id="clep-access" role="status">Checking membership…</p></section>'+
    '<section class="site-container" id="clep-lessons"><h2>Lessons</h2></section>'+
    '<section class="site-container" id="clep-practice"><h2>Timed practice exam</h2><p>About 90 questions in 95 minutes, matching the official College Board timing. Every question has an explanation after you submit.</p><p><button type="button" class="site-button" id="clep-start-practice">Start timed practice exam</button></p><div id="clep-practice-exam"></div><div id="clep-practice-result" role="status"></div></section>';
}

export function renderPlaPage(pla){
  return '<section class="site-container page-intro"><p class="page-context">Prior learning assessment</p><h1>Build a UMPI portfolio packet before you pay the assessment fee.</h1><p class="page-lede">Prior Learning Assessment (PLA) turns real work experience into college credit when a school accepts the evidence. UMPI has the clearest published portfolio process in DegreeSteps. Review the published rules, then use the member workspace to match evidence and export a packet.</p><p><a class="site-button" href="/pla/workspace/">Open the portfolio workspace</a></p><p class="intro-note">'+esc(pla.disclaimer)+'</p></section>'+
    '<section class="site-container"><h2>Published UMPI rules</h2><ul>'+pla.facts.map(fact=>'<li>'+esc(fact)+'</li>').join('')+'</ul><details><summary>Sources and review date</summary><ul>'+pla.sources.map(source=>'<li><a href="'+esc(source.url)+'">'+esc(source.title)+'</a> · checked '+esc(source.checkedOn)+'</li>').join('')+'</ul><p>The hub capture lists Apply for Portfolio Assessment and Build Your Portfolio pages. Those child-page bodies are not stored in this repository, so this workspace follows only the published hub and catalog rules.</p></details></section>';
}

export function renderPlaWorkspace(pla){
  return '<section class="site-container page-intro"><p class="page-context">PLA workspace</p><h1>Match prior learning to UMPI outcomes.</h1><p class="page-lede">Prior Learning Assessment turns documented work, military, or training experience into a packet your advisor can review. Document evidence, flag gaps, and export a packet. UMPI decides eligibility and credit.</p><p id="pla-access" role="status">Checking membership…</p></section>'+
    '<section class="site-container membership-form"><label class="membership-field"><span>Name for the packet</span><input id="pla-name" maxlength="80" autocomplete="name"></label><label class="membership-field"><span>UMPI program</span><input id="pla-program" maxlength="120"></label>'+
    '<label class="membership-check"><input type="checkbox" id="pla-matriculated"> I am matriculated in an associate or bachelor’s program</label>'+
    '<label class="membership-check"><input type="checkbox" id="pla-enrolled"> I am enrolled in at least one UMPI course</label>'+
    '<label class="membership-check"><input type="checkbox" id="pla-exam"> I checked whether CLEP, DSST or a challenge exam is available first</label>'+
    '<div id="pla-evidence"></div><p><button type="button" class="site-button" id="pla-add-evidence">Add evidence item</button></p>'+
    '<div id="pla-gaps" role="status"></div><p><button type="button" class="site-button" id="pla-export">Export printable packet</button></p><p class="intro-note">'+esc(pla.disclaimer)+' Assessment fee: '+esc(pla.fee.label)+'.</p></section>'+
    '<section class="site-container" id="pla-packet" hidden></section>';
}
