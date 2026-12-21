const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mountOfflineSite } = require('./test-support/offline-site.cjs');
const { HUMAN_VISITOR_UA, emulateHumanVisitor } = require('./test-support/human-visitor.cjs');
const { collegeTranscriptPrograms } = require('./content/high-school-dual-enrollment.json');

const origin = 'http://127.0.0.1:8133';
const highSchoolGuide = '/high-school/dual-enrollment/';
const hub = '/homeschool/';
const guide = '/high-school/homeschool-dual-enrollment/';
const applicationChecklist = guide + 'application-checklist/';
const storageKey = 'degreesteps-homeschool-state';
const homeschoolPrograms = collegeTranscriptPrograms.filter(program => program.homeschool);
const nationwidePrograms = homeschoolPrograms.filter(program => program.homeschool.nationwideSource);
const nationwideProgramNames = nationwidePrograms.map(program => program.name);

function programLinks(options) {
  return options.evaluateAll(cards => cards.map(card => ({
    name: card.querySelector('h3').textContent,
    summary: card.querySelector('p').textContent,
    links: Array.from(card.querySelectorAll('a'), link => link.href)
  })));
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: HUMAN_VISITOR_UA });
    await emulateHumanVisitor(context);
    await mountOfflineSite(context, { origin });
    const page = await context.newPage();
    const errors = [];
    const growthEvents = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.url().endsWith('/api/growth/events')) growthEvents.push(request.postDataJSON());
    });
    assert.equal((await page.goto(origin + guide)).status(), 200);
    const statePicker = page.getByLabel('Where is the student homeschooled?');
    await statePicker.waitFor();
    assert.equal(await statePicker.inputValue(), '');
    const stateOptions = await statePicker.locator('option:not([value=""])').evaluateAll(options =>
      options.map(option => ({ code: option.value, name: option.textContent }))
    );
    assert.equal(new Set(stateOptions.map(option => option.code)).size, 50);
    assert(nationwideProgramNames.length >= 4);
    const nationwide = page.getByRole('region', { name: 'Online programs available in all 50 states' });
    assert(await nationwide.isVisible());
    assert.deepEqual(await nationwide.locator('li a').allTextContents(), nationwideProgramNames);

    for (const { code, name } of stateOptions) {
      await statePicker.selectOption(code);
      assert.equal(await page.locator('#hs-state-result-title').textContent(), 'Where to start in ' + name);
      const selected = await programLinks(page.locator('#hs-state-result-options .hs-state-option'));
      const evidence = await programLinks(page.locator(`[data-hs-state="${code}"] .hs-state-option`));
      assert.deepEqual(selected, evidence, code);
      assert(selected.length >= (code === 'MI' ? 3 : 2), code);
      assert(selected.every(option => option.links[0]?.startsWith('https://')), code);
    }

    await statePicker.selectOption('OH');
    assert.equal(await page.locator('#hs-state-result').getByRole('link', { name: 'Read our Ohio application guide' }).getAttribute('href'), guide + 'ohio/');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), 'OH');
    assert.equal(page.url(), origin + guide);
    await page.reload();
    await statePicker.waitFor();
    assert.equal(await statePicker.inputValue(), 'OH');
    assert.equal(await page.locator('#hs-state-result-title').textContent(), 'Where to start in Ohio');
    assert(await page.getByRole('link', { name: 'Compare online options', exact: true }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await statePicker.selectOption('');
    assert(await page.locator('#hs-state-result').isHidden());
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
    assert.deepEqual(growthEvents, Array(2).fill({ event: 'landing_view', context: 'homeschool' }));
    assert.deepEqual(errors, []);
    assert.equal((await page.goto(origin + '/')).status(), 200);
    const highSchool = page.locator('main details').filter({hasText:'Can I earn credits in high school?'});
    await highSchool.locator('summary').click();
    const homeschoolLink = highSchool.getByRole('link', { name: 'homeschool resources', exact: true });
    assert(await homeschoolLink.isVisible());
    assert.equal(await homeschoolLink.getAttribute('href'), hub);
    await highSchool.getByRole('link', { name: 'college credit options', exact: true }).click();
    await page.waitForURL(origin + highSchoolGuide);
    const highSchoolHero = page.locator('.hs-hero');
    await highSchoolHero.getByRole('link', { name: 'See college-credit-only options' }).click();
    assert.equal(new URL(page.url()).hash, '#college-credit-only');
    const collegeOnlySection = page.getByRole('region', { name: 'Earn college credit only' });
    assert.equal(await collegeOnlySection.getByRole('article').count(), 2);
    const pierpont = collegeOnlySection.locator('#pierpont-college-credit-only');
    assert.match(await pierpont.innerText(), /waives the school official’s signature/);
    assert.match(await pierpont.innerText(), /parent or guardian’s signatures/);
    assert.equal(await pierpont.getByRole('link', { name: 'Apply for college credit at Pierpont' }).getAttribute('href'), 'https://www.pierpont.edu/admissions/high-school-programs/college-credit/');
    const asu = collegeOnlySection.locator('#asu-college-credit-only');
    assert.match(await asu.innerText(), /\$25 to enroll/);
    assert.match(await asu.innerText(), /\$400 within one year/);
    await highSchoolHero.getByRole('link', { name: 'Compare online programs' }).click();
    assert.equal(new URL(page.url()).hash, '#hs-programs-title');
    const onlineTable = page.getByRole('region', { name: 'Online high school programs with college transcripts' });
    await onlineTable.getByRole('row', { name: /Pierpont/ }).getByRole('link', { name: 'College-credit-only route' }).click();
    assert.equal(new URL(page.url()).hash, '#pierpont-college-credit-only');
    const enrollmentFilters = page.getByRole('group', { name: 'Filter by enrollment requirements' });
    const collegeOnlyFilter = enrollmentFilters.getByRole('checkbox', { name: 'College-credit-only option' });
    const signatureFilter = enrollmentFilters.getByRole('combobox', { name: 'School signature' });
    const enrollmentRows = onlineTable.locator('tbody tr:visible');
    const enrollmentStatus = enrollmentFilters.getByRole('status');
    const enrollmentNames = () => enrollmentRows.locator('th a').allTextContents();
    assert.equal(await enrollmentRows.count(), collegeTranscriptPrograms.length);
    await signatureFilter.selectOption('not-required');
    assert(await enrollmentRows.getByRole('link', { name: 'Houghton University Early College', exact: true }).isVisible());
    await collegeOnlyFilter.check();
    assert.deepEqual(await enrollmentNames(), [
      'University of Alabama Early College',
      'Pierpont Community & Technical College Dual Enrollment',
      'Arizona State University Universal Learner Courses'
    ]);
    await signatureFilter.selectOption('required');
    assert.deepEqual(await enrollmentNames(), [
      'Jacksonville State University Dual Enrollment',
      'Northern Virginia Community College Independent Dual Enrollment'
    ]);
    assert.equal(await enrollmentStatus.textContent(), `Showing 2 of ${collegeTranscriptPrograms.length} programs.`);
    await enrollmentFilters.getByRole('button', { name: 'Clear filters' }).click();
    assert.equal(await enrollmentStatus.textContent(), `Showing all ${collegeTranscriptPrograms.length} programs.`);
    await collegeOnlySection.getByRole('link', { name: 'Compare programs offering college credit only' }).click();
    await page.waitForURL(origin + highSchoolGuide + '?credit=college-only#hs-programs-title');
    assert(await collegeOnlyFilter.isChecked());
    assert.equal(await signatureFilter.inputValue(), '');
    const jbu = enrollmentRows.filter({ hasText: 'John Brown University' });
    assert(await jbu.getByText('Confirm school signature with college').isVisible());
    assert.equal(await jbu.getByRole('link', { name: 'Start JBU’s free application' }).getAttribute('href'), 'https://admissions.jbu.edu/portal/concurrent_enrollment');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await highSchoolHero.getByRole('link', { name: 'Homeschool resources', exact: true }).click();
    await page.waitForURL(origin + hub);
    assert.equal(await page.getByRole('link', { name: 'College-credit-only options', exact: true }).getAttribute('href'), highSchoolGuide + '#college-credit-only');
    const goals = page.locator('#hs-hub-goals');
    await goals.waitFor();
    assert.equal(await page.locator('section[data-hs-journey]:visible').count(), 1);
    assert.equal(await goals.getByRole('button', { name: 'Find a program' }).getAttribute('aria-pressed'), 'true');
    await statePicker.selectOption('NC');
    const hubState = page.locator('#hs-state-result');
    assert.match(await hubState.innerText(), /Career and College Promise/);
    assert.match(await hubState.innerText(), /Wake Tech/);
    assert.deepEqual(await nationwide.locator('li a').allTextContents(), nationwideProgramNames);
    assert.equal(await hubState.getByRole('link', { name: 'Read our North Carolina application guide' }).getAttribute('href'), guide + 'north-carolina/');
    const findStep = page.getByRole('checkbox', { name: 'Compare your state’s options' });
    await findStep.check();
    assert.equal(await page.locator('[data-hs-progress]:visible').textContent(), '1 of 3 steps complete');

    await goals.getByRole('button', { name: 'Check a course' }).click();
    assert.equal(await page.locator('section[data-hs-journey]:visible').getAttribute('id'), 'check-course');
    await page.getByRole('checkbox', { name: 'Confirm the high school credit' }).check();
    await page.reload();
    assert.equal(await goals.getByRole('button', { name: 'Check a course' }).getAttribute('aria-pressed'), 'true');
    assert(await page.getByRole('checkbox', { name: 'Confirm the high school credit' }).isChecked());
    await goals.getByRole('button', { name: 'Find a program' }).click();
    assert(await findStep.isChecked());
    assert.equal(await statePicker.inputValue(), 'NC');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    await nationwide.getByRole('link', { name: 'Compare nationwide programs' }).click();
    assert.equal(new URL(page.url()).searchParams.get('scope'), 'nationwide');
    assert.equal(new URL(page.url()).hash, '#homeschool-online-programs');
    const programs = page.locator('#hs-homeschool-program-table tbody tr');
    const nationwideOnly = page.locator('#hs-program-filter-nationwide');
    const visiblePrograms = page.locator('#hs-homeschool-program-table tbody tr:visible');
    await nationwideOnly.waitFor({ state: 'visible' });
    assert(await nationwideOnly.isChecked());
    assert.equal(await programs.count(), homeschoolPrograms.length);
    assert.deepEqual(await visiblePrograms.locator('th a').allTextContents(), nationwideProgramNames);
    for (const program of nationwidePrograms) {
      const source = visiblePrograms.filter({ hasText: program.name }).getByRole('link', { name: program.homeschool.nationwideSource.label });
      assert.equal(await source.getAttribute('href'), program.homeschool.nationwideSource.url);
    }
    await nationwideOnly.uncheck();
    const age = page.getByLabel('Age for the term');
    const grade = page.getByLabel('Grade level or equivalent');
    const filterStatus = page.locator('#hs-program-filter-status');
    await age.selectOption('14');
    await grade.selectOption('10');
    assert.equal(await filterStatus.textContent(), `Showing ${await visiblePrograms.count()} of ${homeschoolPrograms.length} programs.`);
    assert(await programs.filter({ hasText: 'Taylor University' }).isHidden());
    await nationwideOnly.check();
    assert.equal(await visiblePrograms.count(), await page.locator('#hs-homeschool-program-table tbody tr[data-nationwide="true"]:visible').count());
    await grade.selectOption('7');
    assert(await programs.filter({ hasText: 'Luther Rice College & Seminary' }).isHidden());
    assert(await programs.filter({ hasText: 'Franklin University' }).isVisible());
    await page.locator('#hs-program-filters').getByRole('button', { name: 'Clear filters' }).click();
    assert.equal(await filterStatus.textContent(), `Showing all ${homeschoolPrograms.length} programs.`);
    assert.equal(await visiblePrograms.count(), homeschoolPrograms.length);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    await page.goto(origin + hub);
    await statePicker.selectOption('FL');
    await hubState.getByRole('link', { name: 'Read our Florida application guide' }).click();
    assert.equal(new URL(page.url()).pathname, guide + 'florida/');
    assert(await page.getByRole('heading', { name: 'Florida homeschool dual enrollment' }).isVisible());
    assert.match(await page.locator('#main').innerText(), /Personalized Education Program/);
    await page.getByRole('link', { name: 'See more worked course examples' }).click();
    assert.equal(new URL(page.url()).pathname, guide + 'course-examples/');
    assert.equal(await page.locator('.hs-course-example').count(), 6);
    await page.getByRole('navigation', { name: 'Course examples by state' }).getByRole('link', { name: 'Florida' }).click();
    assert.equal(new URL(page.url()).hash, '#florida');
    const florida = page.locator('section#florida');
    assert.equal(await florida.getByRole('article').count(), 2);
    assert(await florida.getByRole('heading', { name: 'ENC 1101 Freshman Composition I' }).isVisible());
    assert.match(await florida.innerText(), /Construction Engineering B\.S\.Con\.E\./);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.getByRole('link', { name: 'Plan your first semester' }).click();
    assert.equal(new URL(page.url()).pathname, guide + 'first-semester/');
    assert(await page.getByRole('heading', { name: 'Discuss at your homeschool co-op' }).isVisible());
    await page.evaluate(() => { window.print = () => { document.body.dataset.printInvoked = 'true'; }; });
    await page.getByRole('button', { name: 'Print handout' }).click();
    assert.equal(await page.locator('body').getAttribute('data-print-invoked'), 'true');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.getByRole('link', { name: 'Transcript worksheet and college email' }).click();
    await page.getByLabel('Issuing college').fill('Example College');
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.locator('#hs-worksheet-issuer + .hs-worksheet-print-value').textContent(), 'Example College');

    await page.goto(origin + hub);
    await statePicker.selectOption('FL');
    await hubState.getByRole('link', { name: 'View the Valencia College application checklist' }).click();
    assert.equal(page.url(), origin + applicationChecklist + '#florida');
    const checklistState = page.getByRole('combobox', { name: 'State', exact: true });
    const checklistProgram = page.getByRole('combobox', { name: 'Program', exact: true });
    const checklistTerm = page.getByRole('combobox', { name: 'Term', exact: true });
    const visibleTerms = page.locator('[data-hs-application-term]:visible');
    await checklistState.waitFor();
    assert.equal(await checklistState.inputValue(), 'FL');
    assert.equal(await checklistProgram.inputValue(), 'valencia');
    assert.equal(await checklistTerm.inputValue(), 'fall-2027');
    assert.equal(await visibleTerms.count(), 1);
    assert(await visibleTerms.getByText('January 2027', { exact: true }).isVisible());
    assert.equal(await visibleTerms.getByText('Exact date pending', { exact: true }).count(), 2);
    await checklistTerm.selectOption('spring-2027');
    assert.match(await visibleTerms.innerText(), /Closed to new applicants/);
    assert.equal(await visibleTerms.locator('time[datetime="2026-10-01"]').count(), 1);

    await checklistState.selectOption('OH');
    assert.equal(await checklistProgram.inputValue(), 'columbus-state');
    assert.equal(await checklistTerm.inputValue(), 'fall-2027');
    assert.equal(await visibleTerms.locator('time[datetime="2027-04-01"]').count(), 1);
    assert.match(await page.locator('[data-hs-application-program]:visible .hs-application-steps').innerText(), /OH\|ID/);
    await checklistState.selectOption('NC');
    assert.equal(await checklistProgram.inputValue(), 'wake-tech');
    assert.equal(await checklistTerm.inputValue(), 'summer-2027');
    assert.match(await visibleTerms.innerText(), /Course schedule opens/);
    assert.equal(await visibleTerms.locator('time[datetime="2027-04-01"]').count(), 1);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), 'FL');
    await checklistState.selectOption('');
    assert(await checklistProgram.isDisabled());
    assert(await checklistTerm.isDisabled());
    assert.equal(await visibleTerms.count(), 0);
    await page.goto(origin + applicationChecklist);
    await checklistState.waitFor();
    assert.equal(await checklistState.inputValue(), 'FL');
    assert.deepEqual(errors, []);
    await context.close();

    const simpleContext = await browser.newContext({ javaScriptEnabled: false });
    await mountOfflineSite(simpleContext, { origin });
    const simplePage = await simpleContext.newPage();
    await simplePage.goto(origin + highSchoolGuide);
    await simplePage.getByRole('link', { name: 'See college-credit-only options' }).click();
    assert.equal(new URL(simplePage.url()).hash, '#college-credit-only');
    assert.equal(await simplePage.locator('#college-credit-only article:visible').count(), 2);
    await simplePage.getByRole('link', { name: 'Compare programs offering college credit only' }).press('Enter');
    assert.equal(new URL(simplePage.url()).hash, '#hs-programs-title');
    assert(await simplePage.locator('#hs-enrollment-filters').isHidden());
    assert.equal(await simplePage.locator('#hs-enrollment-table tbody tr:visible').count(), collegeTranscriptPrograms.length);
    assert.equal((await simplePage.goto(origin + guide)).status(), 200);
    assert(await simplePage.locator('#hs-state-control').isHidden());
    await simplePage.getByRole('link', { name: 'Browse all 50 states' }).click();
    assert.equal(new URL(simplePage.url()).hash, '#hs-state-directory');
    await simplePage.locator('[data-hs-state="FL"] summary').press('Enter');
    assert.equal(await simplePage.locator('[data-hs-state="FL"] .hs-state-option-action a[href^="https://"]:visible').count(), 2);
    assert.equal(await simplePage.locator('[data-hs-state]').count(), 50);
    await simplePage.goto(origin + hub);
    assert.equal(await simplePage.locator('section[data-hs-journey]:visible').count(), 4);
    assert.equal(await simplePage.getByRole('navigation', { name: 'Homeschool planning tasks' }).getByRole('link').count(), 4);
    assert.deepEqual(await simplePage.getByRole('region', { name: 'Online programs available in all 50 states' }).locator('li a').allTextContents(), nationwideProgramNames);
    await simplePage.getByRole('link', { name: 'Compare nationwide programs' }).click();
    assert(await simplePage.locator('#hs-program-filters').isHidden());
    assert.equal(await simplePage.locator('#hs-homeschool-program-table tbody tr:visible').count(), homeschoolPrograms.length);
    await simplePage.goto(origin + guide + 'first-semester/');
    assert(await simplePage.getByRole('heading', { name: 'Before you register' }).isVisible());
    await simplePage.getByRole('link', { name: 'Worked course examples' }).click();
    assert.equal(await simplePage.locator('.hs-course-example:visible').count(), 6);
    await simplePage.goto(origin + applicationChecklist);
    assert(await simplePage.locator('#hs-application-controls').isHidden());
    await simplePage.getByRole('navigation', { name: 'Application checklists by state' }).getByRole('link', { name: 'Ohio' }).click();
    assert.equal(new URL(simplePage.url()).hash, '#ohio');
    assert.equal(await simplePage.locator('#ohio [data-hs-application-term]:visible').count(), 2);
    assert.equal(await simplePage.locator('#ohio .hs-application-steps ol > li').count(), 6);
    await simpleContext.close();
    console.log('Passed all 50 state recommendations, enrollment and nationwide filters, course resources, term-specific application checklists, and script-free fallbacks.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
