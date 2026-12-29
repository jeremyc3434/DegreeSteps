/** Expanded student guides for the top credit-source pages. Facts come from official pages checked for this release. */
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

export const CREDIT_SOURCE_GUIDES={
  sophia:{
    verifiedOn:'2026-12-29',
    action:'Open a degree plan first. Then start Sophia only for courses that plan still needs.',
    prices:[
      {label:'1 month',amount:'$99',note:'Renews monthly. Tax is extra.',url:'https://www.sophia.org/plans-and-pricing/'},
      {label:'4 months',amount:'$299',note:'Renews every four months. Tax is extra.',url:'https://www.sophia.org/plans-and-pricing/'},
      {label:'12 months',amount:'$799',note:'Renews yearly. Tax is extra.',url:'https://www.sophia.org/plans-and-pricing/'}
    ],
    format:'Self-paced online courses. Sophia ordinarily lets you keep two courses active at a time. There are no live class meetings.',
    exams:'Challenges, milestones, and some written Touchstones. Sophia’s published policy is open-book assessment with no proctored exams. Identity checks can still apply.',
    transcript:'Finish the course, then order a Sophia transcript and send it to the receiving school. The school decides the award.',
    steps:[
      'Pick the degree plan and write down the Sophia courses it lists.',
      'Confirm those courses with the school before you pay.',
      'Finish the courses, save the completion records, and order the transcript.',
      'Ask the school to apply the credit to the named requirements.'
    ],
    faqs:[
      ['How much does Sophia cost?','Sophia lists $99 for 1 month, $299 for 4 months, and $799 for 12 months, before tax.'],
      ['Are Sophia exams proctored?','Sophia says its assessments are open-book and not proctored. Some courses add written Touchstones.'],
      ['Does a Sophia course automatically count?','No. The receiving school decides whether the course fills a requirement.']
    ]
  },
  'study-com':{
    verifiedOn:'2026-12-29',
    action:'Match the Study.com course to your degree plan, then pick College Saver or College Saver Pro.',
    prices:[
      {label:'College Saver',amount:'$95/month',note:'General-education catalog. Two courses at a time.',url:'https://study.com/college/paying-for-college/studycom-college-saver-and-college-saver-pro-name-changes-explained.html'},
      {label:'College Saver Pro',amount:'$235/month',note:'Upper- and lower-division catalog. Three courses at a time.',url:'https://study.com/college/paying-for-college/studycom-college-saver-and-college-saver-pro-name-changes-explained.html'}
    ],
    format:'Self-paced video courses. You can finish more than one course in a month if you stay inside the active-course limit.',
    exams:'College Saver and College Saver Pro finals are open-book and unproctored. Study.com requires identity verification before each final, and finals need a desktop or laptop.',
    transcript:'After you pass, order a Study.com transcript for the receiving school. Keep the course name and completion date.',
    steps:[
      'Open the degree plan and list the Study.com courses it uses.',
      'Check that each course is in the plan you will buy.',
      'Finish the course, pass the final, and order the transcript.',
      'Send the transcript before the school’s transfer deadline.'
    ],
    faqs:[
      ['How much is Study.com College Saver?','Study.com lists College Saver at $95 a month and College Saver Pro at $235 a month.'],
      ['Are Study.com credit finals proctored?','College Saver and College Saver Pro finals are open-book and unproctored, with identity verification.'],
      ['Which plan do I need?','Use College Saver for listed general-education courses. Use Pro when the plan needs a Pro-only or upper-division course.']
    ]
  },
  'modern-states':{
    verifiedOn:'2026-12-29',
    action:'Take the free Modern States course, earn the voucher, then sit the matching CLEP exam.',
    prices:[
      {label:'Modern States course',amount:'Free',note:'Course materials are free.',url:'https://modernstates.org/faq/'},
      {label:'CLEP voucher',amount:'Free exam fee',note:'Covers the CLEP exam fee after you meet the course scores.',url:'https://modernstates.org/faq/'},
      {label:'CLEP exam fee',amount:'$97',note:'The voucher covers this exam fee. Test-center or remote fees can still apply.',url:'https://clep.collegeboard.org/register-for-an-exam'}
    ],
    format:'Free self-paced CLEP prep. Anyone 13 or older can create an account. You can take more than one course at a time.',
    exams:'Modern States quizzes and a course final. You need a 75% quiz average and 75% on the final to get the voucher. The later CLEP exam is proctored.',
    transcript:'Modern States does not issue college credit. Credit comes from the CLEP score. Send the CLEP score to the school.',
    steps:[
      'Find the CLEP exam your degree plan lists.',
      'Finish the matching Modern States course with the 75% scores.',
      'Request the voucher and register for that CLEP exam.',
      'Take the proctored exam and send the score to your school.'
    ],
    faqs:[
      ['Is Modern States free?','Yes. The courses and eligible CLEP exam vouchers are free.'],
      ['Does Modern States give college credit?','No. The CLEP exam is what a college can award credit for.'],
      ['What score do I need for a voucher?','Modern States requires a 75% quiz average and 75% on the course final.']
    ],
    extra:'Start with the CLEP exam named on your degree plan. Modern States lists 32 CLEP prep courses, including College Algebra, College Composition, Introductory Psychology, and Principles of Management. After the voucher, register in My CLEP. The CLEP exam fee is $97. A test center can still charge its own admin fee. Remote CLEP testing adds $30. Modern States covers the exam fee, not every center fee. Over 2,900 colleges grant CLEP credit, but each school sets the score and the requirement the exam can fill. Most colleges use 50. Confirm your school before you sit the exam. Keep the voucher code, the CLEP ticket, and the score report. Send the score to the school that will award the credit.'
  },
  straighterline:{
    verifiedOn:'2026-12-29',
    action:'Check the degree plan, then pick Pay As You Go or a 27-course membership.',
    prices:[
      {label:'Pay As You Go',amount:'$99/month + course fee',note:'Pay for each course you add.',url:'https://www.straighterline.com/pricing'},
      {label:'Semester plan',amount:'$699 / 4 months',note:'27 listed courses. New-student offer. Lab kits extra.',url:'https://www.straighterline.com/pricing'},
      {label:'Annual plan',amount:'$1,499 / year',note:'Same 27 courses. New-student offer. Lab kits extra.',url:'https://www.straighterline.com/pricing'}
    ],
    format:'Self-paced online courses. StraighterLine says most students finish a course in 28 days or less. Labs can add kit shipping time.',
    exams:'Courses mix checkpoints, capstones, and finals. Secured finals use Honorlock screen sharing and browser limits. Some courses list no final.',
    transcript:'StraighterLine says official transcripts are free. Request the transcript after you finish and send it to the school.',
    steps:[
      'Open the degree plan and list the StraighterLine courses it uses.',
      'See whether those courses are in the 27-course membership.',
      'Finish the course with the required grade, then order the transcript.',
      'Ask the school to apply the credit.'
    ],
    faqs:[
      ['How much is StraighterLine?','Pay As You Go is $99 a month plus the course fee. The 4-month plan is $699 and the annual plan is $1,499 for 27 listed courses.'],
      ['Are StraighterLine finals proctored?','Secured finals use Honorlock screen sharing. They do not use a live proctor watching the whole exam.'],
      ['Are transcripts free?','StraighterLine’s pricing page lists complimentary transcript delivery.']
    ]
  },
  clep:{
    verifiedOn:'2026-12-29',
    action:'Find the CLEP exam on your degree plan, then register in My CLEP.',
    prices:[
      {label:'CLEP exam',amount:'$97',note:'Plus the test center or remote fee.',url:'https://clep.collegeboard.org/register-for-an-exam'},
      {label:'Remote proctoring',amount:'$30',note:'Added when you choose remote testing.',url:'https://clep.collegeboard.org/register-for-an-exam/registering-remote-proctoring'},
      {label:'Modern States voucher',amount:'$0 exam fee',note:'If you earn a voucher, the $97 exam fee is covered. Other fees can remain.',url:'https://modernstates.org/faq/'}
    ],
    format:'One proctored exam per subject. You register with College Board, then schedule with a test center or remote proctor.',
    exams:'Proctored at a test center or remotely if you meet the age, location, and equipment rules. You can send scores to two schools for free at registration.',
    transcript:'College Board sends the CLEP score. After testing, extra score reports cost a fee. The school decides the credit award and minimum score.',
    steps:[
      'Confirm the school accepts that CLEP exam for the requirement.',
      'Prep with Modern States if you want a free voucher.',
      'Register, pay, and schedule the exam.',
      'Send the score and ask the school to post the credit.'
    ],
    faqs:[
      ['How much is a CLEP exam?','College Board lists a $97 exam fee. Remote proctoring adds $30. Test centers can add their own fee.'],
      ['Can I take CLEP at home?','Yes, if you meet College Board’s remote-proctoring rules.'],
      ['What score do I need?','Many colleges use 50, but each school sets its own score.']
    ]
  },
  dsst:{
    verifiedOn:'2026-12-29',
    action:'Check that your school accepts the DSST exam, then schedule it at a testing center.',
    prices:[
      {label:'DSST exam',amount:'$100',note:'Testing-center admin fees are extra.',url:'https://getcollegecredit.com/exam/money-and-banking/'}
    ],
    format:'Most DSST exams are 100 multiple-choice questions in two hours. You register and pay at the testing center on exam day.',
    exams:'Taken at authorized centers. Public Speaking includes a speech and is not offered remotely. Retakes wait 30 days.',
    transcript:'Give the school’s DSST code on test day, or order a score report later through Parchment. The school decides the award.',
    steps:[
      'Confirm the school and degree accept that DSST exam.',
      'Find a testing center and ask about admin fees.',
      'Take the exam and list the school code if you want the score sent.',
      'Follow up with the registrar after the score posts.'
    ],
    faqs:[
      ['How much is a DSST exam?','DSST lists a $100 exam fee. The testing center can add an admin fee.'],
      ['Can I register online ahead of time?','DSST says registration and payment happen at the testing center on exam day.'],
      ['How long is the retest wait?','DSST requires a 30-day wait before a retake.']
    ],
    extra:'DSST lists more than 30 exams. Examples include Principles of Supervision, Computing and Information Technology, and Money and Banking. Money and Banking is a 3-semester-hour baccalaureate exam with a 400 minimum score on the ACE recommendation. Over 1,500 colleges recognize DSST. Your school still decides the award. Bring a photo ID. Give the school’s 4-digit DSST code on test day if you want the score sent. If you skip the code, you order a score report later through Parchment. Internet-based results are available right after the exam. Public Speaking includes a speech and is not offered remotely. Military students may use DANTES funding for a first attempt. A retake after a fail is usually the student’s cost. DegreeSteps published plans currently list DSST only where a school map names the exam.'
  },
  'wgu-single-courses':{
    verifiedOn:'2026-12-29',
    action:'Buy a WGU single course only after you know the receiving school will review a WGU transcript.',
    prices:[
      {label:'Most single courses',amount:'$59',note:'Advertised price. Includes access and e-textbooks.',url:'https://www.wgu.edu/single-courses.html'},
      {label:'Two-course bundle',amount:'$99',note:'Advertised bundle price.',url:'https://www.wgu.edu/single-courses.html'},
      {label:'Extra time',amount:'$99/month',note:'IT & Tech Fundamentals extra time is $149/month. Basic Skills for Educators extra time is $99/month.',url:'https://www.wgu.edu/single-courses.html'}
    ],
    format:'Self-paced WGU courses with a 2- or 3-month first term, depending on the course. Extra time bills monthly until you cancel.',
    exams:'Assessments vary. Applied Algebra and Organizational Behavior use proctored exams. Other listed courses use papers or projects. Read the syllabus.',
    transcript:'A completed course can appear on an official WGU transcript. Another college decides whether that WGU credit transfers.',
    steps:[
      'Ask the receiving school if it will review a WGU single-course transcript.',
      'Read the course syllabus for the first-term length and assessment type.',
      'Finish inside the first term if you can, or budget the monthly extension.',
      'Order the WGU transcript and send it to the receiving school.'
    ],
    faqs:[
      ['How much is a WGU single course?','WGU advertises most single courses at $59 and two-course bundles at $99. Extra time is usually $99 a month.'],
      ['Do I have to enroll in a WGU degree?','No. Single courses are sold without full degree admission.'],
      ['Will another college take the credit?','Only that college can say. Get the answer before you pay.']
    ]
  },
  portage:{
    verifiedOn:'2026-12-29',
    action:'Use Portage for a lab or health prerequisite only after the receiving program confirms it will review the transcript.',
    prices:[
      {label:'Tuition',amount:'$230 per credit',note:'Includes materials, transcript, application, and technology fees. Paid at enrollment.',url:'https://waves.portagelearning.edu/blog/does-portage-learning-offer-a-discount'},
      {label:'Military rate',amount:'$200 per credit',note:'10% discount for eligible military students, veterans, spouses, and dependents.',url:'https://waves.portagelearning.edu/blog/does-portage-learning-offer-a-discount'}
    ],
    format:'Open enrollment, self-paced online courses, including labs. Microbiology sets a 28-day minimum and 48 hours between module or final exams.',
    exams:'Assignments and exams. The microbiology syllabus requires Respondus LockDown Browser with webcam recording. Lab acceptance varies by program.',
    transcript:'Credit is issued through Geneva College or Bushnell University, depending on the student’s state of residence at registration. Order that college transcript.',
    steps:[
      'Ask the nursing or health program which lab courses it will review.',
      'Confirm the transcript issuer for your state.',
      'Enroll, finish the course, and order the college transcript.',
      'Send the transcript to the receiving program.'
    ],
    faqs:[
      ['How much is Portage Learning?','Portage lists $230 per credit, with materials and transcript fees included.'],
      ['Who issues the transcript?','Geneva College or Bushnell University, based on state of residence when you register.'],
      ['Are Portage labs accepted everywhere?','No. Each program sets its own lab rules.']
    ],
    extra:'Portage’s catalog includes Human Anatomy and Physiology I with Lab, Microbiology with Lab, Introduction to Statistics, and General Psychology. A 3-credit course at $230 per credit is $690 before any military discount. Tuition is due at enrollment. The listed price includes textbooks, transcript fees, technology fees, and application fees. Active-duty military, veterans, spouses, and dependents up to age 24 can use a 10 percent discount, listed as $200 per credit. Portage also lists a $500 academic scholarship after 18 Portage credits. Geneva College’s registrar confirms Portage course offerings. Ask the receiving nursing or health program whether it will review a Geneva or Bushnell transcript for the exact lab. Do not assume a lecture-only match covers a lab requirement. Keep the syllabus, the grade, and the college transcript together.'
  },
  westcott:{
    verifiedOn:'2026-12-29',
    action:'Pick the credit version of the Westcott course, then confirm the receiving school will review a UMass Global transcript.',
    prices:[
      {label:'College Reading and Composition',amount:'$559',note:'Credit course. Non-credit version is $357.',url:'https://westcottcourses.com/courses/'},
      {label:'Introduction to Statistics and Probability',amount:'$594',note:'Credit course. Textbook included.',url:'https://westcottcourses.com/courses/'},
      {label:'College Algebra',amount:'$599',note:'Credit course. Non-credit version is $304.',url:'https://westcottcourses.com/courses/'}
    ],
    format:'Rolling enrollment and self-paced study. Statistics requires at least four weeks. There is no application fee for most courses.',
    exams:'Credit-bearing courses require a proctored final. Statistics also requires recent qualifying intermediate algebra or higher coursework.',
    transcript:'Credit courses earn University of Massachusetts Global semester credit. Order the official transcript from UMass Global after you finish.',
    steps:[
      'Choose the credit course, not the non-credit version.',
      'Check prerequisites, especially for statistics.',
      'Finish the course and sit the proctored final.',
      'Order the UMass Global transcript and send it to your school.'
    ],
    faqs:[
      ['How much is a Westcott course?','Westcott prices each course. Current examples are $559 for College Reading and Composition and $594 for statistics.'],
      ['Who issues the credit?','UMass Global issues the academic credit and transcript for credit-bearing courses.'],
      ['Is the final proctored?','Yes. Credit-bearing Westcott courses require a proctored final.']
    ],
    extra:'Westcott lists credit prices by course, not by credit hour. Current catalog examples: Intermediate Algebra $525, College Algebra $599, Introduction to Statistics and Probability $594, Precalculus $594, Introduction to Psychology $559, English Composition $559, and Microbiology $530 plus a Microbiology Laboratory at $80.50. Non-credit versions cost less and do not create the UMass Global transcript. UMass Global’s partnership page confirms Westcott credit and transcripting. After you enroll in the first course, you can add more courses from the account. Order the official transcript from UMass Global’s records office when the course is done. Ask the receiving school whether it will review that UMass Global credit for the named math, writing, or science requirement before you enroll. Statistics requires recent qualifying intermediate algebra or higher coursework. Check that prerequisite before you pay. Westcott also lists Pathophysiology and Pharmacology at $559 each for credit.'
  },
  'asu-ulc':{
    verifiedOn:'2026-12-29',
    action:'Enroll for $25, finish the course, then buy the credit only if you want it on an ASU transcript.',
    prices:[
      {label:'Enrollment',amount:'$25',note:'Lets you start the course.',url:'https://ulc.asu.edu/how-it-works/pricing/'},
      {label:'Credit conversion',amount:'$400',note:'Pay only if you want the grade on an ASU transcript.',url:'https://ulc.asu.edu/how-it-works/pricing/'},
      {label:'Converted course total',amount:'$425',note:'$25 + $400. Official ASU transcript copies are listed separately at $15.',url:'https://ulc.asu.edu/how-it-works/pricing/'}
    ],
    format:'On-demand courses allow one year to finish. Session courses have start and due dates. You can see the grade before you buy the credit.',
    exams:'Assessments vary. Some courses use Honorlock webcam and screen proctoring. Identity verification is required before you start.',
    transcript:'A grade of C or better plus the $400 purchase adds the course to an official ASU transcript. The receiving college decides transfer.',
    steps:[
      'Confirm the receiving school will review ASU Universal Learner credit.',
      'Enroll for $25 and finish the course.',
      'If the grade is C or better and you want the credit, pay $400 within one year.',
      'Order the ASU transcript and send it to the receiving school.'
    ],
    faqs:[
      ['How much is an ASU Universal Learner course?','ASU lists $25 to enroll and $400 to add eligible credit, $425 total per converted course.'],
      ['Do I have to buy the credit?','No. You can finish the course and skip the transcript purchase.'],
      ['Can admitted ASU degree students use this route?','ASU says admitted, degree-seeking ASU students cannot use Universal Learner Courses.']
    ]
  }
};

function priceTable(guide){
  return '<div class="public-plan-table" tabindex="0" role="region" aria-label="Published prices"><table><thead><tr><th scope="col">Option</th><th scope="col">Price</th><th scope="col">What it covers</th></tr></thead><tbody>'
    +guide.prices.map(row=>'<tr><th scope="row">'+esc(row.label)+'</th><td>'+esc(row.amount)+'</td><td>'+esc(row.note)+' <a href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer">Source</a></td></tr>').join('')
    +'</tbody></table></div>';
}

function schoolList(coverage){
  if(!coverage.schools.length)return '<p>No published DegreeSteps plan currently maps a course from this source. Open a school page and ask the registrar before you pay.</p>';
  return '<ul class="plain-list">'+coverage.schools.map(school=>{
    const href=school.path||'/schools/';
    const plans=school.plans.slice(0,3).map(plan=>'<a href="'+esc(plan.path)+'">'+esc(plan.title)+'</a>').join(', ');
    return '<li><a href="'+esc(href)+'">'+esc(school.name)+'</a>'+(plans?': '+plans:'')+'</li>';
  }).join('')+'</ul>';
}

function courseList(coverage){
  if(!coverage.topCourses.length)return '<p>This source is prep, funding, or a transcript route. Use the matching exam or school page for the credit itself.</p>';
  return '<ol class="plain-list">'+coverage.topCourses.map(course=>'<li>'+esc([course.code,course.title].filter(Boolean).join(' · '))+' · listed on '+course.count+' published plan row'+(course.count===1?'':'s')+'</li>').join('')+'</ol>';
}

export function renderCreditSourceGuide(source,coverage){
  const guide=CREDIT_SOURCE_GUIDES[source.id];
  if(!guide)return '';
  return '<section class="site-container credit-source-guide" aria-labelledby="credit-source-guide-title">'
    +'<h2 id="credit-source-guide-title">Use this source</h2>'
    +'<p class="page-lede">'+esc(guide.action)+'</p>'
    +'<p class="reviewed-note">Last verified <time datetime="'+esc(guide.verifiedOn)+'">'+esc(guide.verifiedOn)+'</time>.</p>'
    +'<h3>Current prices</h3>'+priceTable(guide)
    +'<details class="student-provider-details"><summary>How the course or exam works</summary><p>'+esc(guide.format)+'</p><p>'+esc(guide.exams)+'</p></details>'
    +'<details class="student-provider-details"><summary>How to send the credit</summary><p>'+esc(guide.transcript)+'</p><ol class="plain-list">'+guide.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol></details>'
    +'<details class="student-provider-details"><summary>Schools with a published DegreeSteps plan</summary>'+schoolList(coverage)+'</details>'
    +'<details class="student-provider-details"><summary>Courses that show up most in published plans</summary>'+courseList(coverage)+'</details>'
    +(guide.extra?'<details class="student-provider-details"><summary>Prices, courses, and transfer notes</summary><p>'+esc(guide.extra)+'</p></details>':'')
    +'<details class="student-provider-details"><summary>Common questions</summary><div class="faq-list">'+guide.faqs.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')+'</div></details>'
    +'</section>';
}

export function creditSourceFaqSchema(source){
  const guide=CREDIT_SOURCE_GUIDES[source.id];
  if(!guide)return null;
  return {'@context':'https://schema.org','@type':'FAQPage',mainEntity:guide.faqs.map(([question,answer])=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}))};
}

export function creditSourceArticleSchema(source,origin,path,date){
  return {'@context':'https://schema.org','@type':'Article',headline:source.name+' credit and transfer checklist',description:String(source.summary||source.name),mainEntityOfPage:origin+path,url:origin+path,dateModified:date||CREDIT_SOURCE_GUIDES[source.id]?.verifiedOn,author:{'@type':'Person',name:'Carson Collins',url:origin+'/authors/carson-collins/'},reviewedBy:{'@type':'Person',name:'Carson Collins',url:origin+'/authors/carson-collins/'},publisher:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'},inLanguage:'en'};
}
