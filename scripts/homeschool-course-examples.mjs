import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {homeschoolPath} from './homeschool-guide.mjs';

const states = [
  {code: 'NC', name: 'North Carolina', slug: 'north-carolina'},
  {code: 'OH', name: 'Ohio', slug: 'ohio'},
  {code: 'FL', name: 'Florida', slug: 'florida'}
];
const facts = [
  ['highSchool', 'High school credit'],
  ['collegeCredit', 'College credit earned'],
  ['degreeUse', 'What it counts for in a degree']
];
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

export const homeschoolCourseExamplesPage = {
  path: homeschoolPath + 'course-examples/',
  title: 'Will this dual enrollment course count?',
  breadcrumbTitle: 'Worked course examples',
  seoTitle: 'Homeschool Dual Enrollment Course Examples | DegreeSteps',
  description: 'See how homeschool dual enrollment courses in North Carolina, Ohio and Florida fit on a high school transcript and in specific college degrees.',
  reviewedOn: '2026-12-05'
};

function validateExample(example, code) {
  assert(example.state === code && /^[a-z0-9-]+$/.test(example.id), 'Invalid course example for ' + code);
  for (const field of ['title', 'college', 'confirm']) {
    assert(typeof example[field] === 'string' && example[field].trim(), `Missing ${field} for ${example.id}`);
  }
  for (const [field] of facts) {
    const fact = example[field];
    assert(typeof fact?.text === 'string' && fact.text.trim(), `Missing ${field} for ${example.id}`);
    assert(Array.isArray(fact.sources) && fact.sources.length, `Missing sources for ${field} in ${example.id}`);
    for (const {label, url} of fact.sources) {
      const source = URL.parse(url);
      assert(typeof label === 'string' && label.trim() && source?.protocol === 'https:' && !source.username && !source.password,
        `Invalid course example source in ${example.id}`);
    }
  }
}

function renderExample(example) {
  return `<article class="hs-course-example" id="${example.id}" data-guide-save-title="${escape(example.title)} · ${escape(example.college)}" aria-labelledby="${example.id}-title">
      <h3 id="${example.id}-title">${escape(example.title)}</h3>
      <p class="hs-course-example-college">${escape(example.college)}</p>
      <dl>${facts.map(([field, label]) => {
        const {text, sources} = example[field];
        return `
        <div>
          <dt>${label}</dt>
          <dd><p>${escape(text)}</p>
            <p class="hs-course-example-sources">${sources.map(source => `<a href="${escape(source.url)}">${escape(source.label)}</a>`).join(' · ')}</p>
          </dd>
        </div>`;
      }).join('')}
      </dl>
      <p class="hs-course-example-question"><strong>Ask the receiving college</strong> ${escape(example.confirm)}</p>
    </article>`;
}

export async function renderHomeschoolCourseExamples() {
  const groups = await Promise.all(states.map(async state => {
    const path = new URL(`../content/homeschool-course-examples/${state.slug}.json`, import.meta.url);
    const examples = JSON.parse(await readFile(path, 'utf8'));
    assert(Array.isArray(examples) && examples.length, 'Missing course examples for ' + state.name);
    for (const example of examples) validateExample(example, state.code);
    return {...state, examples};
  }));
  const ids = groups.flatMap(({examples}) => examples.map(example => example.id));
  assert.equal(new Set(ids).size, ids.length, 'Duplicate homeschool course example ID.');
  const worksheet = homeschoolPath + 'transcript-worksheet/#homeschool-course-worksheet';
  const date = homeschoolCourseExamplesPage.reviewedOn;
  const displayDate = new Intl.DateTimeFormat('en-US', {dateStyle: 'long', timeZone: 'UTC'}).format(new Date(date));

  return `<section class="site-container page-intro hs-hero">
  <h1>${homeschoolCourseExamplesPage.title}</h1>
  <p class="page-lede">Follow real courses from a homeschool transcript to the college that teaches them and the degree that can use them. Check the policy at your own target college before you register.</p>
  <nav class="hs-actions hs-course-example-nav" aria-label="Course examples by state">
    ${groups.map(({name, slug}) => `<a href="#${slug}">${name}</a>`).join('\n    ')}
  </nav>
</section>
${groups.map(({name, slug, examples}) => `
<section class="site-container hs-section" id="${slug}" aria-labelledby="example-state-${slug}">
  <h2 id="example-state-${slug}">${name} course examples</h2>
  <p><a href="${homeschoolPath}${slug}/">Read the ${name} application guide</a></p>
  <div class="hs-course-example-grid">
    ${examples.map(renderExample).join('\n    ')}
  </div>
</section>`).join('\n')}
<section class="site-container hs-section" aria-labelledby="hs-check-your-course">
  <h2 id="hs-check-your-course">Check your own course</h2>
  <p class="hs-section-lede">Compare the exact course code with your target college’s transfer guide and degree catalog. Save the source or ask the college to confirm where the credit will land.</p>
  <div class="hs-actions"><a class="site-button" href="${worksheet}">Open the course worksheet</a><a href="${homeschoolPath}first-semester/">Plan your first semester</a></div>
  <p class="hs-guide-source">Sources checked <time datetime="${date}">${displayDate}</time>.</p>
</section>`;
}
