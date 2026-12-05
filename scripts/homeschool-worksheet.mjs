const collegeEmail = `Subject: Will [course code] count toward [degree]?

Hello,

I’m a homeschooled high school student considering [course code and title] at [issuing college] in [term]. It’s worth [number of semester or quarter credits] and is taught [online or in person]. I plan to count it toward [high school subject or graduation requirement] and apply to [degree and major] for [college entry term].

Would your college award credit for this course? If so, what is the course equivalency, and would it satisfy [named degree requirement] or count as an elective? Is there a minimum grade or a rule for credit used to finish high school?

Here is the course description or syllabus: [link]. Which office should receive my official college transcript, and when should I send it?

Thank you,
[Your name]`;

const field = (id, label, hint) => `<div class="hs-worksheet-field">
  <label for="hs-worksheet-${id}">${label}</label>
${hint ? `  <small id="hs-worksheet-${id}-hint">${hint}</small>\n` : ''}  <input id="hs-worksheet-${id}" type="text" autocomplete="off" maxlength="300"${hint ? ` aria-describedby="hs-worksheet-${id}-hint"` : ''}>
  <span class="hs-worksheet-print-value" aria-hidden="true"></span>
</div>`;

export const homeschoolWorksheetPage = {
  path: '/high-school/homeschool-dual-enrollment/transcript-worksheet/',
  title: 'Homeschool dual enrollment transcript worksheet',
  seoTitle: 'Homeschool Dual Enrollment Worksheet | DegreeSteps',
  description: 'See a sample homeschool transcript entry and use a printable worksheet to check where a dual-enrollment course counts in high school and college.',
  reviewedOn: '2026-12-05',
  styles: '/homeschool-worksheet.css',
  scripts: '/homeschool-worksheet.js',
  body: `<section class="site-container page-intro hs-hero">
  <h1>Homeschool dual enrollment transcript worksheet</h1>
  <p class="page-lede">Record how one college course fits your high school plan and the degree you want.</p>
  <div class="hs-actions"><a class="site-button" href="#homeschool-course-worksheet">Fill out the worksheet</a><a href="#homeschool-transcript-example">See a transcript example</a></div>
</section>

<section class="site-container hs-section" id="homeschool-course-worksheet" aria-labelledby="hs-worksheet-title">
  <h2 id="hs-worksheet-title">Check one course before you enroll</h2>
  <p class="hs-section-lede">Use one copy per course and degree. If you’re undecided, compare two likely colleges before you pay.</p>
  <div class="hs-worksheet-sheet">
    <fieldset>
      <legend>College course</legend>
      <div class="hs-worksheet-fields">
        ${field('issuer', 'Issuing college')}
        ${field('course', 'Course code and title')}
        ${field('term', 'Term and course format', 'For example, spring 2027, online.')}
        ${field('credits', 'College credits', 'Include semester or quarter units.')}
        ${field('cost', 'Total course cost', 'Include tuition, fees, and materials after any funding.')}
      </div>
    </fieldset>
    <fieldset>
      <legend>High school transcript</legend>
      <div class="hs-worksheet-fields">
        ${field('high-school-awarder', 'Who awards the high school credit?', 'For example, your homeschool administrator or umbrella school.')}
        ${field('high-school-credit', 'High school subject, credit and requirement')}
        ${field('high-school-approval', 'High school credit rule or approval', 'Record the source and date.')}
        ${field('grade', 'Final grade', 'Fill in after the course ends.')}
      </div>
    </fieldset>
    <fieldset>
      <legend>College degree</legend>
      <div class="hs-worksheet-fields">
        ${field('degree', 'Target college, degree and major')}
        ${field('catalog', 'College entry term and catalog year')}
        ${field('placement', 'Course equivalency and named degree requirement', 'Write elective or pending if that is the current answer.')}
        ${field('conditions', 'Minimum grade and other conditions', 'Ask about high school graduation use and course format.')}
        ${field('source', 'Receiving college’s policy or written reply', 'Record the source and date.')}
        ${field('transcript', 'Official college transcript destination and deadline')}
      </div>
    </fieldset>
  </div>
  <div class="hs-actions hs-worksheet-controls">
    <button type="button" class="site-button" data-hs-print hidden>Print worksheet</button>
    <span>Keep a copy on paper or save it as a PDF.</span>
    <noscript>Use your browser’s print command.</noscript>
  </div>
</section>

<section class="site-container hs-section" id="homeschool-transcript-example" aria-labelledby="hs-transcript-title">
  <h2 id="hs-transcript-title">What a homeschool transcript entry can look like</h2>
  <p class="hs-section-lede">This is a fictional entry for a completed course. The homeschool records the high school credit under its own rules.</p>
  <div class="hs-table" role="region" aria-labelledby="hs-transcript-caption" tabindex="0">
    <table>
      <caption id="hs-transcript-caption">Sample homeschool transcript entry</caption>
      <thead><tr><th scope="col">Course</th><th scope="col">Issuing college</th><th scope="col">Grade level and term</th><th scope="col">Subject and high school credit</th><th scope="col">Grade</th></tr></thead>
      <tbody><tr><th scope="row">ENG 101 College Composition I<br><small>Dual enrollment</small></th><td data-label="Issuing college">Example Community College</td><td data-label="Grade level and term">11th grade, fall 2026</td><td data-label="Subject and high school credit">English, 0.5 credit</td><td data-label="Grade">B+</td></tr></tbody>
    </table>
  </div>
  <p class="hs-worksheet-copy">The issuing college’s transcript separately shows ENG 101, three semester credits and a B+. The 0.5 high school credit is the homeschool’s decision in this example. Check your state or umbrella school’s rules before assigning credit.</p>
  <p class="hs-worksheet-copy">A full homeschool transcript can also include graduation date, grading scale, cumulative GPA and the administrator’s signature. Check the destination’s transcript instructions. <a href="https://admissions.ncsu.edu/connect/frequently-asked-questions/">NC State’s homeschool transcript instructions</a></p>
</section>

<section class="site-container hs-section" aria-labelledby="hs-records-title">
  <h2 id="hs-records-title">Keep the records your colleges will ask for</h2>
  <ul class="hs-links hs-worksheet-copy">
    <li>Keep a copy of your homeschool transcript and the issuing college’s course description or syllabus from the term you attend.</li>
    <li>Keep the receiving college’s written reply with the course code, degree requirement, minimum grade and any conditions.</li>
    <li>When the receiving college asks for the official college transcript, order it from the issuing college’s registrar. Check the accepted delivery method and deadline even if the course also appears on your homeschool transcript.</li>
    <li>Check your degree audit after enrollment. If the course appears as a general elective when you expected it to fill a requirement, ask your adviser about the placement.</li>
  </ul>
  <p class="hs-worksheet-copy"><a href="https://admissions.ncsu.edu/apply/credit-opportunities/">NC State’s college transcript and evaluation process</a> · <a href="/guides/degree-audit-and-what-if/">How to read a degree audit</a></p>
</section>

<section class="site-container hs-section" aria-labelledby="hs-email-title">
  <h2 id="hs-email-title">Ask the receiving college where the course fits</h2>
  <p class="hs-section-lede">Copy this email, replace the brackets, and send it to admissions or the registrar.</p>
  <div class="hs-worksheet-email">
    <label for="hs-worksheet-email-template">Email template</label>
    <textarea id="hs-worksheet-email-template" rows="12" readonly>${collegeEmail}</textarea>
    <div class="hs-actions"><button type="button" class="site-button" data-hs-copy hidden>Copy email template</button><span role="status" data-hs-copy-status></span></div>
  </div>
</section>

<section class="site-container hs-section" aria-labelledby="hs-worksheet-next-title">
  <h2 id="hs-worksheet-next-title">Choose your next course</h2>
  <p class="hs-worksheet-copy">If the course appears in the DegreeSteps catalog, you can save it to My courses while you wait for the college’s decision. Use the worksheet for courses you need to check directly with the school.</p>
  <ul class="hs-links">
    <li><a href="/courses.html?tab=browse&amp;from=homeschool">Browse courses to save a candidate</a></li>
    <li><a href="/high-school/homeschool-dual-enrollment/course-examples/">See worked course examples</a></li>
    <li><a href="/high-school/homeschool-dual-enrollment/">Read the homeschool dual enrollment guide</a></li>
    <li><a href="/start.html?from=homeschool">Build my high school plan</a></li>
  </ul>
</section>`
};
