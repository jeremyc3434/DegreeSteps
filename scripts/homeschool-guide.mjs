/** The homeschool dual-enrollment guide. Source links follow the claims they support. */
export const homeschoolPath = '/high-school/homeschool-dual-enrollment/';
const planner = '<a class="site-button" href="/start.html?from=homeschool">Build my high school plan</a>';
const worksheet = homeschoolPath + 'transcript-worksheet/';
const online = '/high-school/dual-enrollment/#homeschool-online-programs';

export const homeschoolGuide = {
  path: homeschoolPath,
  title: 'Dual enrollment for homeschoolers',
  seoTitle: 'Dual Enrollment for Homeschoolers | DegreeSteps',
  description: 'Find homeschool dual enrollment options, verify high school and college credit, and choose a first course that fits your intended degree.',
  reviewedOn: '2026-12-05',
  body: `
<section class="site-container page-intro hs-hero">
  <h1>Dual enrollment for homeschoolers</h1>
  <p class="page-lede">Before you enroll in a college course, find out what it can count for on your homeschool transcript and in the degree you want.</p>
  <div class="hs-actions">${planner}<a class="text-link" href="${worksheet}">Open the course checklist</a></div>
</section>

<section class="site-container hs-section" aria-labelledby="hs-first-course">
  <h2 id="hs-first-course">Choose your first college course</h2>
  <p class="hs-section-lede">Homeschool families may be able to choose college courses that fit their high school plan. Who awards the high school credit depends on your setup, and the receiving college decides how the course applies to its degree.</p>
  <ol class="hs-steps">
    <li><h3>Check who awards high school credit</h3><p>Confirm the subject and credit amount with your homeschool administrator, umbrella school, or other diploma issuer under the rules that apply to you. If you expect to return to a conventional high school, ask that school how it would handle the course before enrolling.</p></li>
    <li><h3>Start with local dual enrollment</h3><p>Ask a participating college about homeschool eligibility, who signs the form, deadlines, and what funding covers. Compare tuition, fees, books, and scheduling with <a href="${online}">online options that admit homeschoolers</a>.</p></li>
    <li><h3>Check the exact degree requirement</h3><p>Find the issuing college and course code in your target college’s equivalency guide, then check the catalog for your intended major. Ask whether it fills a named requirement or lands as an elective. If you’re undecided, check two likely colleges.</p></li>
  </ol>
  <p class="hs-guide-source">Examples of how these rules work: <a href="https://www.doa.nc.gov/divisions/non-public-education/home-schools/faqs/grade-level-graduation">North Carolina homeschool graduation guidance</a>, <a href="https://www.flsenate.gov/Laws/Statutes/2026/1007.271">Florida dual enrollment statute</a>, and <a href="https://lsa.umich.edu/lsa/academics/lsa-academic-policies-and-procedures/transfer-information---residence-policy.html">Michigan LSA credit policy</a>.</p>
</section>

<section class="site-container hs-section" aria-labelledby="hs-local-options">
  <h2 id="hs-local-options">Find the route that fits your state</h2>
  <div class="resource-grid">
    <article class="resource-card">
      <h3><a href="${homeschoolPath}north-carolina/">North Carolina</a></h3>
      <p>Check Career &amp; College Promise eligibility, apply through a community college, and verify which courses transfer through the state’s agreements.</p>
    </article>
    <article class="resource-card">
      <h3><a href="${homeschoolPath}ohio/">Ohio</a></h3>
      <p>Follow the homeschool application and funding steps for College Credit Plus, then check how an approved course fits a future degree.</p>
    </article>
    <article class="resource-card">
      <h3><a href="${online}">Online programs</a></h3>
      <p>Compare colleges that explicitly admit homeschool students. Check who signs off, residency rules, transcript issuer, and published costs.</p>
    </article>
  </div>
  <p class="hs-guide-source">In another state? Start with your state education department’s homeschool and dual-enrollment guidance, then ask a participating college about its process for your type of homeschool.</p>
</section>

<section class="site-container hs-section" id="liberty-example" aria-labelledby="hs-liberty-title">
  <h2 id="hs-liberty-title">How one course can count twice</h2>
  <p class="hs-section-lede">Liberty University’s ENGL 101 illustrates how to trace a course from dual-enrollment eligibility to a specific degree requirement.</p>
  <div class="hs-example">
    <div class="hs-example-head">
      <p class="hs-example-kicker">Worked example</p>
      <h3>ENGL 101 · Composition and Rhetoric</h3>
      <p>Eligible juniors and seniors taking the course through Liberty University Online Academy’s dual-enrollment program must meet its English placement requirements. <a href="https://www.liberty.edu/online-academy/dual-enrollment/assessments/">Liberty’s assessment requirements</a></p>
    </div>
    <dl class="hs-compare hs-course-compare">
      <div><dt>High school</dt><dd>Composition credit<small>The academy maps ENGL 101 to LAN 3101. Independent homeschool families should confirm how their own diploma issuer would record the course. <a href="https://www.liberty.edu/online-academy/wp-content/uploads/LUOA-Equivalency-Chart.pdf">Academy equivalency chart</a></small></dd></div>
      <div><dt>College degree</dt><dd>3 credits<small>Liberty’s residential B.S. in Business Administration &amp; Data Analysis, Data Analytics concentration, lists ENGL 101 in the 2026–27 catalog. <a href="https://catalog.liberty.edu/undergraduate/colleges-schools/business/business-administration-data-analysis-major-bs/data-analytics-resident/">Liberty degree catalog</a></small></dd></div>
    </dl>
    <p class="hs-example-link"><a href="/degree-plans/liberty-business-residential/">Explore the related DegreeSteps Liberty business plan</a></p>
  </div>
</section>

<section class="site-container hs-section" aria-labelledby="hs-before-pay">
  <h2 id="hs-before-pay">What to confirm before you pay</h2>
  <div class="hs-guide-checklist">
    <ul>
      <li><strong>Course details.</strong> Write down the issuing college, course code, title, credit hours, term, and total cost. Confirm eligibility and keep the syllabus.</li>
      <li><strong>High school decision.</strong> Record who approved the course, the subject it covers, and the high school credit amount.</li>
      <li><strong>College decision.</strong> Record the target college, major, catalog year, specific requirement, and minimum grade. Check the college’s pre-graduation credit policy and keep the source or written answer.</li>
    </ul>
    <p><a class="text-link" href="${worksheet}">Open the printable worksheet and college email template</a></p>
  </div>
  <p class="hs-guide-source">For example, Stanford excludes courses used toward a high school diploma or graduation requirements under its published transfer-credit rules. Check the policy at each college you are considering. <a href="https://admission.stanford.edu/apply/transfer/credit.html">Stanford transfer-credit policy</a></p>
  <p class="hs-guide-source">Ask admissions whether you would apply as a first-year student and whether any first-year scholarships have additional rules. Check again before taking college courses after high school graduation. <a href="https://admission.stanford.edu/apply/transfer/eligibility.html">Stanford’s first-year and transfer eligibility</a></p>
</section>

<section class="site-container hs-section" aria-labelledby="hs-records">
  <h2 id="hs-records">Know what record you’ll get</h2>
  <div class="hs-table" role="region" aria-labelledby="hs-records-caption" tabindex="0">
    <table>
      <caption id="hs-records-caption">How to document each way of earning credit</caption>
      <thead><tr><th scope="col">Route</th><th scope="col">Record</th><th scope="col">What to verify</th></tr></thead>
      <tbody>
        <tr><th scope="row">Dual enrollment</th><td data-label="Record">The teaching college issues an official transcript. The diploma issuer records the high school credit separately.</td><td data-label="What to verify">Who issues each record, where each credit applies, and how to send the official college transcript.</td></tr>
        <tr><th scope="row">ACE-recommended courses</th><td data-label="Record">Providers such as Sophia document completion and an ACE credit recommendation.</td><td data-label="What to verify">The receiving college’s policy on the exact course, the provider’s age rules, and how your diploma issuer handles it.</td></tr>
        <tr><th scope="row">CLEP or AP</th><td data-label="Record">College Board issues exam scores. Colleges decide whether to award credit based on those scores.</td><td data-label="What to verify">The minimum score, which requirement it fills, and any separate high school credit for the underlying study.</td></tr>
      </tbody>
    </table>
  </div>
  <p><a class="text-link" href="/credit-sources/">Compare credit sources</a></p>
  <p class="hs-guide-source">Sources checked December 5, 2026. <a href="https://www.acenet.edu/Programs-Services/Pages/Credit-Transcripts/Students.aspx">ACE credit records</a> · <a href="https://clep.collegeboard.org/scores/send-scores-transcripts">CLEP scores</a> · <a href="https://apstudents.collegeboard.org/sending-scores">AP scores</a></p>
</section>

<section class="site-container final-cta">
  <div><h2>Plan one course around what it can cover.</h2><p>Explore a target degree, then use the checklist to confirm where your course fits before enrolling.</p></div>
  <div>${planner}<p>No account needed to explore.</p></div>
</section>`
};
