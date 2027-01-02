/** Public dual enrollment guide and college-transcript program directory. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const Cost = createRequire(import.meta.url)('../dist/cost-engine.js');

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const ext = (href, label) => '<a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(label)+'</a>';
const formatDate = date => new Intl.DateTimeFormat('en-US', {dateStyle:'long', timeZone:'UTC'}).format(new Date(date));

// Liberty residential business plan preview (dist/degree-plans/liberty-business-residential, checked 2026-12-01)
// and content/estimates/plan-estimate-rates.json (liberty-campus-2026-27).
export const EXAMPLE = {
  termTuition: 12695,
  partTimeRate: 870,
  feesPerTerm: 630,
  oneTimeFee: 100,
  fullTimeSemesters: 8,
  transferCap: 90,
  degreeCredits: 120,
  planOutsideCredits: 83,
  planUniversityCredits: 37,
  planLow: 29314,
  planHigh: 43176,
  planTuitionLow: 26260,
  planTuitionHigh: 38955,
  planFeesLow: 1990,
  planFeesHigh: 2620,
  planOutsideLow: 1064,
  planOutsideHigh: 1601,
  planOutsideMonths: [9, 15],
  planCampusSemesters: [3, 4],
  deCredits: 30,
  deRate: 33
};

export function exampleTotals(e = EXAMPLE) {
  const baselineTuition = e.fullTimeSemesters * e.termTuition;
  const baselineFees = e.fullTimeSemesters * e.feesPerTerm + e.oneTimeFee;
  const baseline = baselineTuition + baselineFees;
  const deCost = e.deCredits * e.deRate;
  return {
    baselineTuition, baselineFees, baseline, deCost,
    savedLow: baseline - e.planHigh,
    savedHigh: baseline - e.planLow,
    semestersSavedLow: e.fullTimeSemesters - e.planCampusSemesters[1],
    semestersSavedHigh: e.fullTimeSemesters - e.planCampusSemesters[0]
  };
}

// Keep this illustration tied to the same billing engine as the plan.
export function campusSchedule(unitsPerTerm) {
  const e = EXAMPLE;
  const bill = Cost.calculate({
    id: 'liberty-campus-2026-27', totalUnits: e.degreeCredits, scenarioTransferLimit: e.transferCap,
    model: {type:'banded-term', termRate:e.termTuition, partTimeRate:e.partTimeRate, bandMin:12, bandMax:18},
    pace: {min:12, max:18, defaultUnits:15}
  }, {unitsPerTerm, transferUnits:e.planOutsideCredits, outsideBudget:0});
  const fees = bill.afterTerms * e.feesPerTerm + e.oneTimeFee;
  return {loads:bill.afterLoads, tuition:bill.afterTuition, fees, total:bill.afterTuition + fees};
}

// Two full-time residential semesters only. Annual fees do not establish a
// per-term rate for partial years, summer sessions or the three-term plan.
export function campusYearCost(pricing, fallYear, loads, {completionApplication = false} = {}) {
  const rate = pricing.years.find(row => row.fallYear === fallYear);
  assert.ok(rate, 'No verified residential rate for that fall year');
  assert.ok(Array.isArray(loads) && loads.length === 2 &&
    loads.every(n => Number.isInteger(n) && n >= 12 && n <= 18),
    'Use 12–18 credits in both fall and spring');
  assert.equal(typeof completionApplication, 'boolean');
  const tuition = loads.length * rate.tuitionPerSemester;
  const fees = rate.annualActivity + rate.annualHealth;
  const application = completionApplication ? rate.perCompletionApplication : 0;
  return {tuition, fees, application, total:tuition + fees + application};
}

function campusYearComparison(pricing) {
  const [current, next] = pricing.years;
  const rows = pricing.years.map(rate => {
    const cost = campusYearCost(pricing, rate.fallYear, [15, 15]);
    return `<div><dt>Fall ${rate.fallYear} and spring ${rate.fallYear + 1}</dt><dd>${money(cost.total)}<small>${money(cost.tuition)} tuition + ${money(rate.annualActivity)} activity + ${money(rate.annualHealth)} health</small></dd></div>`;
  });
  const withApplication = pricing.years.map(rate =>
    money(campusYearCost(pricing, rate.fallYear, [15, 15], {completionApplication:true}).total));
  return `<div class="hs-hs-layer" id="liberty-campus-fees"><h4>Tuition is frozen. Why budget ${money(next.annualActivity - current.annualActivity)} more?</h4>
    <p>Liberty kept residential undergraduate tuition at ${money(next.tuitionPerSemester)} per semester through 2027–28. The annual activity fee goes up in fall 2027. Here’s how one year on campus compares if you take 12–18 credits each semester.</p>
    <dl class="hs-compare">${rows.join('')}</dl>
    <p>Graduating that year? Add ${money(next.perCompletionApplication)} if Liberty processes your degree completion application. With one application, budget ${withApplication[0]} for 2026–27 or ${withApplication[1]} for 2027–28.</p>
    <p>These estimates cover fall and spring only. They exclude outside courses, housing, meals, books, other fees and financial aid. A part-time or summer term is billed differently.</p>
    <p class="hs-guide-source">Checked <time datetime="${esc(pricing.verifiedOn)}">${formatDate(pricing.verifiedOn)}</time> against Liberty’s ${ext(pricing.residentialUrl,'residential rates')} and ${ext(pricing.financialServicesUrl,'Student Financial Services fee tables')}.</p></div>`;
}

function campusCostLesson() {
  const e = EXAMPLE, example = campusSchedule(15);
  return '<div class="hs-hs-layer"><h4>Will 83 transfer credits get you down to one year on campus?</h4>'
    + '<p>If all 83 count, you still need 37 credits. Two semesters at 18 credits each cover only 36. That last credit can mean another semester of tuition and fees.</p>'
    + '<p>For example, at '+example.loads.join(' + ')+' credits, two full semesters cost '+money(e.termTuition * 2)+' in tuition. The last seven credits cost '+money(7 * e.partTimeRate)+'. Add '+money(example.fees)+' in listed fees and you get <strong>'+money(example.total)+' at Liberty</strong>, before outside courses, housing, meals or aid.</p>'
    + '<p>This example holds 2026–27 fall and spring rates flat. Before paying for another course, check which requirement it would fill and when the remaining classes are offered. A course waiver alone adds no credits.</p>'
    + '<p><a href="/credits-worth.html">See what your credits could be worth</a>.</p></div>';
}

function programPrice(program) {
  return '<td data-label="Price per credit">'+esc(program.price)+'<small>'+esc(program.priceNote)+'</small></td>';
}

function programEligibilityLinks(program) {
  const policy = program.eligibilityUrl ? `<small>${ext(program.eligibilityUrl, 'Official eligibility policy')}</small>` : '';
  const collegeOnly = program.collegeCreditOnly ? `<small><a href="#${esc(program.collegeCreditOnly.id)}">College-credit-only route</a></small>` : '';
  return policy + collegeOnly;
}

function onlineProgramsSection(programs, reviewedOn) {
  const signatureLabels = {
    required: 'School signature required',
    'not-required': 'No school signature required',
    unconfirmed: 'Confirm school signature with college'
  };
  const rows = programs.map(program => {
    const {collegeOnly = 'unconfirmed', schoolSignature = 'unconfirmed', note, action, sources} = program.enrollmentRoute ?? {};
    const firstStep = action ?? program.collegeCreditOnly?.action;
    const policies = sources ?? program.collegeCreditOnly?.sources ?? [];
    const details = [
      esc(note),
      firstStep && ext(firstStep.url, firstStep.label),
      policies.map(({url, label}) => ext(url, label)).join(' · ')
    ].filter(Boolean).map(detail => `\n        <small>${detail}</small>`).join('');
    return `<tr id="program-${esc(program.id)}" data-guide-save-title="${esc(program.name)}" data-hs-enrollment-program data-college-only="${esc(collegeOnly)}" data-school-signature="${esc(schoolSignature)}">
      <th scope="row">${ext(program.url, program.name)}</th>
      ${programPrice(program)}
      <td data-label="Eligibility and limits">${esc(program.eligibility)}<small>${esc(program.limit)}</small>${programEligibilityLinks(program)}</td>
      <td data-label="Enrollment route" class="hs-enrollment-route">
        <strong>${collegeOnly === 'offered' ? 'College credit only available' : 'Confirm college-credit-only option'}</strong>
        <strong>${esc(signatureLabels[schoolSignature])}</strong>${details}
      </td>
    </tr>`;
  }).join('');
  return `<section class="site-container hs-section" aria-labelledby="hs-programs-title">
    <h2 id="hs-programs-title" data-guide-save-title="Compare online dual enrollment programs">Online dual-enrollment programs with a college transcript</h2>
    <p class="hs-section-lede">Compare tuition, eligibility, and how to enroll. These programs issue credit on the college’s own transcript. Your target college decides how it transfers. <a href="#homeschool-online-programs">Compare programs open to homeschoolers</a>.</p>
    <fieldset class="hs-program-filters" id="hs-enrollment-filters" aria-describedby="hs-enrollment-help" hidden>
      <legend>Filter by enrollment requirements</legend>
    <p id="hs-enrollment-help">Filters use published rules for students enrolled at a high school. A transcript or parent consent may still be required. Clear the filters to see programs with requirements to confirm.</p>
      <div class="hs-program-filter-inputs">
        <label class="hs-program-checkbox" for="hs-enrollment-college-only">
          <input id="hs-enrollment-college-only" type="checkbox" aria-controls="hs-enrollment-table">
          College-credit-only option
        </label>
        <label for="hs-enrollment-signature">School signature
          <select id="hs-enrollment-signature" aria-controls="hs-enrollment-table">
            <option value="">Any requirement</option>
            <option value="not-required">No school signature required</option>
            <option value="required">School signature required</option>
          </select>
        </label>
        <button class="site-button secondary" type="button" id="hs-enrollment-reset">Clear filters</button>
      </div>
      <p id="hs-enrollment-status" role="status">Showing all ${programs.length} programs.</p>
    </fieldset>
    <div class="hs-table" role="region" aria-labelledby="hs-programs-caption" tabindex="0">
      <table id="hs-enrollment-table" role="table">
        <caption id="hs-programs-caption">Online high school programs with college transcripts</caption>
        <thead><tr><th scope="col">Program</th><th scope="col">Price per credit</th><th scope="col">Eligibility and limits</th><th scope="col">Enrollment route</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="hs-guide-source">Verified enrollment routes reviewed <time datetime="${esc(reviewedOn)}">${esc(formatDate(reviewedOn))}</time>.</p>
    <details class="hs-details"><summary>Regional programs and exclusions</summary><ul>
      <li>West Texas A&amp;M University lists $150 per course for its regional ${ext('https://www.wtamu.edu/admissions/pre-college/pre-university-program/index.html','Pre-University Program')}.</li>
      <li>Husson University offers up to 25 tuition-free credits to students who meet the state and other requirements for its ${ext('https://www.husson.edu/Admissions/undergraduate-professional-admissions/advanced-credit-program/ecap/','Early College Access Program')}.</li>
      <li>University of Holy Cross lists $250 per three-credit course for eligible regional students. ${ext('https://uhcno.edu/academics/ways-to-learn/dual-enrollment.php','Dual enrollment information')}.</li>
      <li>Bethel University in Minnesota lists $265 per credit for ${ext('https://www.bethel.edu/undergrad/admissions/early-college/dual-enrollment/','Dual Enrollment')}.</li>
      <li>Lipscomb University offers one online dual-enrollment course per eight-week session to eligible high school students. Check pricing with the ${ext('https://lipscomb.edu/admissions/non-traditional-admissions/dual-enrollment','Dual Enrollment office')}.</li>
      <li>Hillsdale College ${ext('https://www.hillsdale.edu/hillsdales-online-distance-learning-program/','discontinued its for-credit distance-learning program')}.</li>
    </ul></details>
  </section>`;
}

function collegeCreditOnlySection(programs) {
  const directOptions = programs.filter(program => program.collegeCreditOnly);
  const options = directOptions.map(({name, collegeCreditOnly: option}) => `
    <article class="hs-college-only-program" id="${esc(option.id)}" data-guide-save-title="${esc(name)} · college credit only">
      <h3>${esc(name)}</h3>
      <p>${esc(option.approval)}</p>
      <p>${esc(option.price)}</p>
      <p><strong>${ext(option.action.url, option.action.label)}</strong></p>
      <p class="hs-guide-source">${option.sources.map(({url, label}) => ext(url, label)).join(' · ')}</p>
    </article>`).join('');
  return `<section id="college-credit-only" class="site-container hs-section" aria-labelledby="hs-college-only-title">
    <h2 id="hs-college-only-title" data-guide-save-title="Earn college credit only">Earn college credit only</h2>
    <p class="hs-section-lede">If your high school won’t count an outside course toward graduation, you can keep your regular high school classes and earn a separate college transcript. Look for a program that allows college-credit-only enrollment for high school students.</p>
    <p>Ask whether you need school approval. For example, Northern Virginia Community College requires school approval for its independent college-credit-only route. The following options let eligible students enroll without a school signature. ${ext('https://www.nvcc.edu/admissions/dual-enrollment/independent.html', 'Northern Virginia’s independent enrollment requirements')}</p>
    <div class="hs-college-only-options">${options}
    </div>
    <p><a href="?credit=college-only#hs-programs-title">Compare programs offering college credit only</a></p>
    <p>Before you pay, confirm the full cost, including whether a tuition waiver applies. Ask your target college how the exact course would apply to your degree and follow its instructions for sending the official transcript. ${ext('https://admissions.ncsu.edu/apply/credit-opportunities/', 'Example of a college’s transcript and evaluation process')}</p>
  </section>`;
}

function homeschoolProgramsSection(programs, reviewedOn) {
  const homeschoolPrograms = programs.filter(program => program.homeschool);
  const rows = homeschoolPrograms.map(program => {
    const {approval, scope, applicationUrl, transcriptIssuer, transcriptUrl, nationwideSource, cutoffs = {}} = program.homeschool;
    const nationwide = nationwideSource ? `<small>Available nationwide. ${ext(nationwideSource.url, nationwideSource.label)}</small>` : '';
    return `<tr id="homeschool-program-${esc(program.id)}" data-guide-save-title="${esc(program.name)} · homeschool enrollment" data-hs-program data-min-age="${esc(cutoffs.minAge)}" data-max-age="${esc(cutoffs.maxAge)}" data-min-grade="${esc(cutoffs.minGrade)}" data-nationwide="${Boolean(nationwideSource)}">
      <th scope="row">${ext(program.url, program.name)}</th>
      ${programPrice(program)}
      <td data-label="Eligibility and limits">${esc(program.eligibility)}<small>${esc(scope)}</small><small>${esc(program.limit)}</small>${nationwide}${programEligibilityLinks(program)}</td>
      <td data-label="Approval and application">${esc(approval)}<small>${ext(applicationUrl, 'Application guidance')}</small></td>
      <td data-label="College transcript">${ext(transcriptUrl, transcriptIssuer)}</td>
    </tr>`;
  }).join('');
  const date = formatDate(reviewedOn);
  return `<section id="homeschool-online-programs" class="site-container hs-section" aria-labelledby="hs-homeschool-programs-title">
    <h2 id="hs-homeschool-programs-title" data-guide-save-title="Online dual enrollment for homeschoolers">Online dual enrollment for homeschoolers</h2>
    <p class="hs-section-lede">Compare admission requirements, costs, and transcript issuers. Check your local and state-funded options first in the <a href="/homeschool/">homeschool college credit hub</a>.</p>
    <fieldset class="hs-program-filters" id="hs-program-filters" aria-describedby="hs-program-filter-help" hidden>
      <legend>Filter online programs</legend>
      <p id="hs-program-filter-help">Filters use standard age and grade cutoffs. Programs with no published cutoff for your selection stay visible. The nationwide filter uses official program sources that confirm availability across the U.S.</p>
      <div class="hs-program-filter-inputs">
        <label for="hs-program-filter-age">Age for the term
          <select id="hs-program-filter-age" aria-controls="hs-homeschool-program-table">
            <option value="">Any age</option>
            <option value="12">12 or younger</option>
            ${[13, 14, 15, 16, 17, 18, 19].map(age => `<option value="${age}">${age}</option>`).join('')}
            <option value="20">20 or older</option>
          </select>
        </label>
        <label for="hs-program-filter-grade">Grade level or equivalent
          <select id="hs-program-filter-grade" aria-controls="hs-homeschool-program-table">
            <option value="">Any grade</option>
            <option value="6">6th or earlier</option>
            ${[7, 8, 9, 10, 11, 12].map(grade => `<option value="${grade}">${grade}th</option>`).join('')}
          </select>
        </label>
        <label class="hs-program-checkbox" for="hs-program-filter-nationwide">
          <input id="hs-program-filter-nationwide" type="checkbox" aria-controls="hs-homeschool-program-table">
          Nationwide availability
        </label>
        <button class="site-button secondary" type="button" id="hs-program-filter-reset">Clear filters</button>
      </div>
      <p id="hs-program-filter-status" role="status">Showing all ${homeschoolPrograms.length} programs.</p>
    </fieldset>
    <div class="hs-table" role="region" aria-labelledby="hs-homeschool-programs-caption" tabindex="0">
      <table id="hs-homeschool-program-table" role="table">
        <caption id="hs-homeschool-programs-caption">Published homeschool eligibility checked <time datetime="${esc(reviewedOn)}">${esc(date)}</time>.</caption>
        <thead><tr><th scope="col">Program</th><th scope="col">Price per credit</th><th scope="col">Eligibility and limits</th><th scope="col">Approval and application</th><th scope="col">College transcript</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p>Before enrolling, ask your target college which degree requirement the exact course would fill. <a href="/high-school/homeschool-dual-enrollment/">Plan your first homeschool dual-enrollment course</a>.</p>
  </section>`;
}

function aceTable(providers) {
  const rows = providers.map(p => '<tr><th scope="row"><a href="'+esc(p.href)+'">'+esc(p.name)+'</a></th><td data-label="Published price">'+esc(p.price)+'</td><td data-label="Academic record">'+esc(p.record)+'</td></tr>').join('');
  return '<div class="hs-table" role="region" aria-labelledby="hs-ace-caption" tabindex="0"><table><caption id="hs-ace-caption">ACE-recommended courses and credit by exam. Acceptance depends on the receiving school.</caption><thead><tr><th scope="col">Source</th><th scope="col">Published price</th><th scope="col">Academic record</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

export function renderHighSchoolGuide(data) {
  const e = EXAMPLE, t = exampleTotals(e);
  const programs = data.collegeTranscriptPrograms;
  const programIds = programs.map(program => program.id);
  assert(programIds.every(id => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) && new Set(programIds).size === programIds.length,
    'High school program IDs must be stable and unique.');
  const cta = '<a class="site-button" href="/start.html">Build my high school plan</a>';

  const hero = `<section class="site-container page-intro hs-hero"><p class="page-context">High school head start</p><h1>Earn college credit in high school. Finish college sooner for less.</h1><p class="page-lede">Take college courses through a school-approved program or enroll separately for college credit only. Choose courses that can fill requirements in the degree you want.</p><div class="hs-actions">${cta}<a class="site-button secondary" href="#college-credit-only">See college-credit-only options</a></div><p class="hs-guide-source"><a href="#hs-programs-title">Compare online programs</a> · <a href="/homeschool/">Homeschool resources</a></p></section>`;

  const steps = '<section class="site-container hs-section" aria-labelledby="hs-path-title"><h2 id="hs-path-title" data-guide-save-title="The combined path to college credit">The combined path</h2><ol class="hs-steps"><li><h3>Start with college-transcript credit</h3><p>Check local or state-funded dual enrollment first. It is often free or close to it for eligible residents. If you need an online option, national early-college programs list rates from $33 per credit.</p></li><li><h3>Compare credit recommendations and exams</h3><p>Sophia, Study.com and StraighterLine offer courses with ACE credit recommendations. CLEP and AP exams can lead to credit based on scores. Check which courses and scores your target school applies to your degree.</p></li><li><h3>Transfer into your degree</h3><p>Apply to an on-campus or online program with a generous transfer policy. The school decides admission and which credits apply.</p></li></ol></section>';

  const example = '<section class="site-container hs-section" aria-labelledby="hs-example-title"><h2 id="hs-example-title" data-guide-save-title="Worked transfer example · Liberty University">Worked example: Liberty University, on campus</h2><p class="hs-section-lede">Business Administration &amp; Data Analysis, B.S., residential, catalog 2026–27. Estimates before financial aid.</p><div class="hs-example"><div class="hs-example-head"><p class="hs-example-kicker">Estimate</p><h3>Eight semesters on campus vs. the researched transfer route</h3><p>Same 120-credit degree. The researched plan proposes 83 credits from outside courses and 37 credits at Liberty.</p></div><dl class="hs-compare"><div><dt>All 8 semesters at Liberty</dt><dd>'+money(t.baseline)+'<small>Tuition '+money(t.baselineTuition)+' + listed fees '+money(t.baselineFees)+'</small></dd></div><div><dt>Researched transfer route</dt><dd>'+money(e.planLow)+'–'+money(e.planHigh)+'<small>Tuition, courses and listed fees · 3–4 semesters at Liberty</small></dd></div></dl><div class="hs-saved"><p><strong>'+money(t.savedLow)+'–'+money(t.savedHigh)+'</strong> estimated difference</p><p><strong>'+t.semestersSavedLow+'–'+t.semestersSavedHigh+' fewer</strong> semesters at Liberty</p></div>'+campusCostLesson()+campusYearComparison(data.libertyCampusPricing)+'<div class="hs-hs-layer"><h4>Where high school fits</h4><p>Outside coursework in the plan is estimated at 9–15 months. Started in high school, much of it can be finished before graduation. The University of Alabama Early College lists online gen eds such as EN 101/102 and PY 101 at a $33 net rate for in-state and out-of-state students. At that rate, 30 credits would cost about '+money(e.deCredits*e.deRate)+'.</p><p>This example does not subtract those credits from the plan. Liberty has not published a match for University of Alabama courses, so count them only after Liberty confirms how they apply. If they replace ACE courses in the plan, the outside-course cost could fall; if they are extra, add about $990 plus UA’s $40 application fee.</p></div><p class="hs-example-link"><a href="/degree-plans/liberty-business-residential/">See the course-by-course plan</a></p><p class="hs-example-link"><a href="/high-school/homeschool-dual-enrollment/#liberty-example">See how Liberty ENGL 101 can fit a high school and degree plan</a></p></div><details class="hs-details"><summary>Assumptions and sources for this example</summary><ul><li>Liberty residential tuition is '+money(e.termTuition)+' per semester for 12–18 credits, 2026–27. Listed fees are $460 activity + $170 health per semester, plus $100 for one degree completion application in this estimate. Eight semesters: '+money(t.baseline)+'.</li><li>The researched plan range is '+money(e.planLow)+'–'+money(e.planHigh)+': Liberty tuition '+money(e.planTuitionLow)+'–'+money(e.planTuitionHigh)+', listed fees '+money(e.planFeesLow)+'–'+money(e.planFeesHigh)+', outside courses '+money(e.planOutsideLow)+'–'+money(e.planOutsideHigh)+' (Sophia 22 courses, Study.com 6, CLEP 1). Checked December 1, 2026.</li><li>Liberty accepts up to 90 of 120 credits in transfer. At least 25% of the degree and of the major stays at Liberty.</li><li>Liberty publishes equivalency guides for Sophia, Study.com, StraighterLine, CLEP and DSST. Liberty still evaluates each student’s credits.</li><li>The plan assumes 2–4 outside courses per month. A final balance below 12 credits costs '+money(e.partTimeRate)+' per credit in this estimate. The endpoints use '+campusSchedule(18).loads.join(' + ')+' and '+campusSchedule(12).loads.join(' + ')+' credits, with listed fees each semester. These are cost illustrations. Prerequisites and whole courses can change the schedule.</li><li>Excluded: housing, meals, books, tax, aid and scholarships.</li><li>Sources: '+ext('https://www.liberty.edu/residential/tuition-and-fees/','Liberty 2026–27 residential tuition')+', '+ext('https://catalog.liberty.edu/undergraduate/admission/expenses-financial-policy-resident-program/','residential fees')+' (rates checked November 19, 2026); <a href="/degree-plans/liberty-business-residential/">DegreeSteps Liberty residential business plan</a>; <a href="/schools/liberty-university/">Liberty school page</a>; '+ext('https://earlycollege.ua.edu/learn-more/cost/','University of Alabama Early College cost')+'.</li></ul></details></section>';

  const ace = '<section class="site-container hs-section" aria-labelledby="hs-ace-title"><h2 id="hs-ace-title" data-guide-save-title="ACE recommendations and credit by exam">ACE recommendations and credit by exam</h2><p class="hs-section-lede">ACE recommends credit for eligible courses. CLEP and AP provide exam scores. Your receiving college decides whether to award credit and what requirement it can fill. <a href="/transfer/">Look up a transfer course</a> or <a href="/credit-sources/">compare credit sources</a>.</p>'+aceTable(data.aceProviders)+'</section>';

  const links = '<section class="site-container hs-section" aria-labelledby="hs-next-title"><h2 id="hs-next-title">Keep planning</h2><ul class="hs-links"><li><a href="/guides/earn-college-credit-in-high-school/">Earn college credit in high school without wasting courses</a></li><li><a href="/guides/transfer-credit-for-campus-degrees/">Can you use transfer credit and still get the campus experience?</a></li><li><a href="/schools/liberty-university/">Liberty University: transfer limits, tuition and listed credits</a></li><li><a href="/compare/">Compare college costs</a></li></ul></section>';

  const final = '<section class="site-container final-cta"><div><p class="ds-step-kicker">Your next step</p><h2>Build a high school plan around your target school.</h2><p>See which courses could count, what they cost and how many semesters they could replace.</p></div><div>'+cta+'<p>No account needed to explore.</p></div></section>';

  return hero + collegeCreditOnlySection(programs) + steps + example + onlineProgramsSection(programs, data.enrollmentRoutesReviewedOn) + homeschoolProgramsSection(programs, data.reviewedOn) + ace + links + final;
}

export function highSchoolGuideSchema(data, origin) {
  return [{'@context':'https://schema.org','@type':'Article',headline:data.title,description:data.description,mainEntityOfPage:origin+data.path,url:origin+data.path,dateModified:data.modifiedOn ?? data.enrollmentRoutesReviewedOn ?? data.reviewedOn,inLanguage:'en',author:{'@type':'Organization',name:'DegreeSteps'},publisher:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'}}];
}
