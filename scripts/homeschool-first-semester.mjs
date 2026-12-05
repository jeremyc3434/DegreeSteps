const homeschoolGuidePath = '/high-school/homeschool-dual-enrollment/';
const worksheetPath = homeschoolGuidePath + 'transcript-worksheet/';

export const homeschoolFirstSemesterPage = {
  path: homeschoolGuidePath + 'first-semester/',
  title: 'Your first homeschool dual enrollment semester',
  seoTitle: 'First Homeschool Dual Enrollment Semester | DegreeSteps',
  description: 'Use this printable handout to choose one college course, check workload and costs, confirm both credits, and discuss next steps with your homeschool co-op.',
  reviewedOn: '2026-12-05',
  breadcrumbTitle: 'First-semester handout',
  styles: '/homeschool-first-semester.css',
  scripts: '/homeschool-worksheet.js',
  body: `<article class="site-container hs-first-semester" id="homeschool-first-semester" aria-labelledby="hs-first-semester-title">
  <header class="hs-first-semester-intro">
    <p class="hs-first-semester-print-brand">DegreeSteps</p>
    <h1 id="hs-first-semester-title">Your first homeschool dual enrollment semester</h1>
    <p class="page-lede">Pick one course and check what it takes, what it costs, and where it counts.</p>
    <div class="hs-actions hs-first-semester-controls">
      <button type="button" class="site-button" data-hs-print hidden>Print handout</button>
      <p>Print or save as a one-page PDF from your browser’s print menu.</p>
    </div>
  </header>

  <section class="hs-first-semester-panel" aria-labelledby="hs-first-semester-before">
    <h2 id="hs-first-semester-before">Before you register</h2>
    <ol class="hs-first-semester-steps">
      <li><strong>Pick one course.</strong> Write down the college, exact course code, and term. Check homeschool eligibility, prerequisites, placement, and who must approve enrollment.</li>
      <li><strong>Make room in the week.</strong> Ask for the syllabus or a sample week. Block time for class, reading, assignments, and exam weeks alongside your other commitments.</li>
      <li><strong>Check the full cost and deadlines.</strong> Add tuition, fees, books, and materials after any funding. Write down the add/drop, refund, and withdrawal deadlines. They can fall on different dates.</li>
      <li><strong>Check both credits.</strong> Ask your diploma issuer what high school requirement it would cover. Ask the receiving college which degree requirement it would fill, the minimum grade, and whether using it for high school graduation affects the award.</li>
    </ol>
    <dl class="hs-first-semester-notes" aria-label="Space for planning notes">
      <div><dt>College and course code</dt><dd></dd></div>
      <div><dt>Time blocked each week</dt><dd></dd></div>
      <div><dt>Total cost after funding</dt><dd></dd></div>
      <div><dt>Add/drop and refund deadlines</dt><dd></dd></div>
    </dl>
  </section>

  <div class="hs-first-semester-followup">
    <section class="hs-first-semester-panel" aria-labelledby="hs-first-semester-week">
      <h2 id="hs-first-semester-week">In the first week</h2>
      <p>Read the syllabus and confirm the workload. If the course won’t fit, contact the college before the applicable deadline and follow its official drop or withdrawal process.</p>
    </section>
    <section class="hs-first-semester-panel" aria-labelledby="hs-first-semester-grade">
      <h2 id="hs-first-semester-grade">After the final grade</h2>
      <p>Check the college’s transcript for the grade and credits. Record the grade, subject, and approved high school credit on your homeschool transcript. Keep the syllabus and order the official college transcript when the receiving school requests it.</p>
    </section>
  </div>

  <section class="hs-first-semester-panel hs-first-semester-coop" aria-labelledby="hs-first-semester-coop-title">
    <h2 id="hs-first-semester-coop-title">Discuss at your homeschool co-op</h2>
    <p>Ask each student to bring one course option. Compare what it would take in a busy week, then have them name one unanswered question, who can answer it, and when they’ll ask.</p>
  </section>

  <nav class="hs-first-semester-resources" aria-labelledby="hs-first-semester-resources-title">
    <h2 id="hs-first-semester-resources-title">Find a program and check your course</h2>
    <ul>
      <li><a href="/homeschool/">State dual enrollment finder</a><span class="hs-first-semester-print-url">degreesteps.com/homeschool/</span></li>
      <li><a href="/courses.html?tab=browse&amp;from=homeschool">DegreeSteps course library</a><span class="hs-first-semester-print-url">degreesteps.com/courses.html?tab=browse</span></li>
      <li><a href="${homeschoolGuidePath}course-examples/">Worked course examples</a><span class="hs-first-semester-print-url">degreesteps.com${homeschoolGuidePath}course-examples/</span></li>
      <li><a href="${worksheetPath}">Transcript worksheet and college email</a><span class="hs-first-semester-print-url">degreesteps.com${worksheetPath}</span></li>
    </ul>
  </nav>
</article>`
};
