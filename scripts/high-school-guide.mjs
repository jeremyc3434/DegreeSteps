/** /high-school/dual-enrollment/ — dual enrollment plus ACE credit, then a campus or online finish. */
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const ext = (href, label) => '<a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(label)+'</a>';

// Liberty residential business plan preview (dist/degree-plans/liberty-business-residential, checked 2026-12-01)
// and content/estimates/plan-estimate-rates.json (liberty-campus-2026-27).
export const EXAMPLE = {
  termTuition: 12695,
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

function programTable(programs, caption, id) {
  const rows = programs.map(p => '<tr><th scope="row"><a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a></th><td data-label="Price per credit">'+esc(p.price)+'<small>'+esc(p.priceNote)+'</small></td><td data-label="Limit">'+esc(p.limit)+'</td><td data-label="Who can enroll">'+esc(p.eligibility)+'</td></tr>').join('');
  return '<div class="hs-table" role="region" aria-labelledby="'+id+'" tabindex="0"><table><caption id="'+id+'">'+esc(caption)+'</caption><thead><tr><th scope="col">Program</th><th scope="col">Price per credit</th><th scope="col">Limit</th><th scope="col">Who can enroll</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function aceTable(providers) {
  const rows = providers.map(p => '<tr><th scope="row"><a href="'+esc(p.href)+'">'+esc(p.name)+'</a></th><td data-label="Published price">'+esc(p.price)+'</td><td data-label="Academic record">'+esc(p.record)+'</td></tr>').join('');
  return '<div class="hs-table" role="region" aria-labelledby="hs-ace-caption" tabindex="0"><table><caption id="hs-ace-caption">ACE-recommended courses and credit by exam. Acceptance depends on the receiving school.</caption><thead><tr><th scope="col">Source</th><th scope="col">Published price</th><th scope="col">Academic record</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

export function renderHighSchoolGuide(data) {
  const e = EXAMPLE, t = exampleTotals(e);
  const programs = data.collegeTranscriptPrograms;
  const featured = programs.slice(0, data.featuredCount || 8), more = programs.slice(data.featuredCount || 8);
  const cta = '<a class="site-button" href="/start.html">Build my high school plan</a>';

  const hero = '<section class="site-container page-intro hs-hero"><p class="page-context">High school head start</p><h1>Earn college credit in high school. Finish college sooner for less.</h1><p class="page-lede">Dual enrollment puts courses on a college transcript. ACE courses, CLEP and AP can fill more requirements at schools that accept them. Together, they can replace several semesters of full-price campus tuition.</p><div class="hs-actions">'+cta+'<span>Free to explore. No transcript needed.</span></div></section>';

  const steps = '<section class="site-container hs-section" aria-labelledby="hs-path-title"><h2 id="hs-path-title">The combined path</h2><ol class="hs-steps"><li><h3>Start with college-transcript credit</h3><p>Check local or state-funded dual enrollment first. It is often free or close to it for eligible residents. If you need an online option, national early-college programs list rates from $33 per credit.</p></li><li><h3>Add ACE credit where it counts</h3><p>Sophia, Study.com, StraighterLine, CLEP and AP can cover more requirements, but only at schools that accept them. Check the school’s published matches before you pay.</p></li><li><h3>Transfer into your degree</h3><p>Apply to an on-campus or online program with a generous transfer policy. The school decides admission and which credits apply.</p></li></ol></section>';

  const example = '<section class="site-container hs-section" aria-labelledby="hs-example-title"><h2 id="hs-example-title">Worked example: Liberty University, on campus</h2><p class="hs-section-lede">Business Administration &amp; Data Analysis, B.S., residential, catalog 2026–27. Estimates before financial aid.</p><div class="hs-example"><div class="hs-example-head"><p class="hs-example-kicker">Estimate</p><h3>Eight semesters on campus vs. the researched transfer route</h3><p>Same 120-credit degree. The researched plan proposes 83 credits from outside courses and 37 credits at Liberty.</p></div><dl class="hs-compare"><div><dt>All 8 semesters at Liberty</dt><dd>'+money(t.baseline)+'<small>Tuition '+money(t.baselineTuition)+' + listed fees '+money(t.baselineFees)+'</small></dd></div><div><dt>Researched transfer route</dt><dd>'+money(e.planLow)+'–'+money(e.planHigh)+'<small>Tuition, courses and listed fees · 3–4 semesters at Liberty</small></dd></div></dl><div class="hs-saved"><p><strong>'+money(t.savedLow)+'–'+money(t.savedHigh)+'</strong> estimated difference</p><p><strong>'+t.semestersSavedLow+'–'+t.semestersSavedHigh+' fewer</strong> semesters at Liberty</p></div><div class="hs-hs-layer"><h4>Where high school fits</h4><p>Outside coursework in the plan is estimated at 9–15 months. Started in high school, much of it can be finished before graduation. The University of Alabama Early College lists online gen eds such as EN 101/102 and PY 101 at a $33 net rate for in-state and out-of-state students. At that rate, 30 credits would cost about '+money(e.deCredits*e.deRate)+'.</p><p>This example does not subtract those credits from the plan. Liberty has not published a match for University of Alabama courses, so count them only after Liberty confirms how they apply. If they replace ACE courses in the plan, the outside-course cost could fall; if they are extra, add about $990 plus UA’s $40 application fee.</p></div><p class="hs-example-link"><a href="/degree-plans/liberty-business-residential/">See the course-by-course plan</a></p></div><details class="hs-details"><summary>Assumptions and sources for this example</summary><ul><li>Liberty residential tuition is '+money(e.termTuition)+' per semester for 12–18 credits, 2026–27. Listed fees are $460 activity + $170 health per semester, plus a $100 one-time degree-completion application fee. Eight semesters: '+money(t.baseline)+'.</li><li>The researched plan range is '+money(e.planLow)+'–'+money(e.planHigh)+': Liberty tuition '+money(e.planTuitionLow)+'–'+money(e.planTuitionHigh)+', listed fees '+money(e.planFeesLow)+'–'+money(e.planFeesHigh)+', outside courses '+money(e.planOutsideLow)+'–'+money(e.planOutsideHigh)+' (Sophia 22 courses, Study.com 6, CLEP 1). Checked December 1, 2026.</li><li>Liberty accepts up to 90 of 120 credits in transfer. At least 25% of the degree and of the major stays at Liberty.</li><li>Liberty publishes equivalency guides for Sophia, Study.com, StraighterLine, CLEP and DSST. Liberty still evaluates each student’s credits.</li><li>Pace assumption in the plan: 2–4 outside courses per month and 12–18 credits per Liberty semester.</li><li>Excluded: housing, meals, books, tax, aid and scholarships.</li><li>Sources: '+ext('https://www.liberty.edu/residential/tuition-and-fees/','Liberty 2026–27 residential tuition')+'; <a href="/degree-plans/liberty-business-residential/">DegreeSteps Liberty residential business plan</a>; <a href="/schools/liberty-university/">Liberty school page</a>; '+ext('https://earlycollege.ua.edu/learn-more/cost/','University of Alabama Early College cost')+'.</li></ul></details></section>';

  const programsSection = '<section class="site-container hs-section" aria-labelledby="hs-programs-title"><h2 id="hs-programs-title">Online dual-enrollment programs with a college transcript</h2><p class="hs-section-lede">Programs below issue credit on the college’s own transcript and list a price at or under about $250 per credit. Prices checked December 3, 2026. The receiving school decides transfer.</p>'+programTable(featured,'College-transcript dual enrollment, lowest listed net price first', 'hs-programs-caption')+(more.length?'<details class="hs-details"><summary>'+more.length+' more programs</summary>'+programTable(more,'More college-transcript dual-enrollment programs','hs-more-caption')+'</details>':'')+'<details class="hs-details"><summary>Regional programs and exclusions</summary><ul><li>West Texas A&amp;M Pre-University Program: $150 per course, residents of Texas, Oklahoma, New Mexico, Colorado or Kansas.</li><li>Husson Early College Access Program: tuition-free, limited to students in ten Northeast and Mid-Atlantic states, up to 25 credits.</li><li>University of Holy Cross: $250 per 3-credit course, described as serving students “throughout the region.”</li><li>Bethel University (Minnesota): $265 per credit, above the $250 line.</li><li>Lipscomb University: no dual-enrollment price published; its online tuition is $574 per credit.</li><li>Clarks Summit University: closed in 2024.</li><li>Hillsdale College: no current online college-credit program for high school students found.</li></ul></details></section>';

  const ace = '<section class="site-container hs-section" aria-labelledby="hs-ace-title"><h2 id="hs-ace-title">ACE credit is a separate record</h2><p class="hs-section-lede">ACE recommends credit for these courses. A college decides whether to accept that recommendation. Liberty publishes matches; other schools may not. <a href="/transfer/">Look up a transfer course</a> or <a href="/credit-sources/">compare credit sources</a>.</p>'+aceTable(data.aceProviders)+'</section>';

  const links = '<section class="site-container hs-section" aria-labelledby="hs-next-title"><h2 id="hs-next-title">Keep planning</h2><ul class="hs-links"><li><a href="/guides/earn-college-credit-in-high-school/">Earn college credit in high school without wasting courses</a></li><li><a href="/guides/transfer-credit-for-campus-degrees/">Can you use transfer credit and still get the campus experience?</a></li><li><a href="/schools/liberty-university/">Liberty University: transfer limits, tuition and listed credits</a></li><li><a href="/compare/">Compare college costs</a></li></ul></section>';

  const final = '<section class="site-container final-cta"><div><p class="ds-step-kicker">Your next step</p><h2>Build a high school plan around your target school.</h2><p>See which courses could count, what they cost and how many semesters they could replace.</p></div><div>'+cta+'<p>No account needed to explore.</p></div></section>';

  return hero + steps + example + programsSection + ace + links + final;
}

export function highSchoolGuideSchema(data, origin) {
  return [{'@context':'https://schema.org','@type':'Article',headline:data.title,description:data.description,mainEntityOfPage:origin+data.path,url:origin+data.path,dateModified:data.reviewedOn,inLanguage:'en',author:{'@type':'Organization',name:'DegreeSteps'},publisher:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'}}];
}
