import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {homeschoolPath} from './homeschool-guide.mjs';
import {homeschoolChecklistPrograms} from './homeschool-state-options.mjs';

const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const dateFormat = new Intl.DateTimeFormat('en-US', {dateStyle: 'long', timeZone: 'UTC'});

export const homeschoolApplicationChecklistPage = {
  path: homeschoolPath + 'application-checklist/',
  title: 'Apply for homeschool dual enrollment',
  breadcrumbTitle: 'Application checklist',
  seoTitle: 'Homeschool Dual Enrollment Application Checklist',
  description: 'Check published application, placement, and funding dates. See what to submit first for selected programs in Florida, North Carolina, and Ohio.',
  reviewedOn: '2026-12-05',
  scripts: '/homeschool-application-checklist.js'
};

function verifyDate(date) {
  assert(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(date).toISOString().slice(0, 10) === date, 'Invalid application checklist date');
}

function sourceLinks(sources) {
  assert(Array.isArray(sources) && sources.length, 'Each deadline and step needs a source');
  return sources.map(({label, url}) => {
    const source = URL.parse(url);
    assert(typeof label === 'string' && label.trim() && source?.protocol === 'https:' && !source.username && !source.password,
      'Checklist sources require public HTTPS links');
    return `<a href="${escape(url)}">${escape(label)}</a>`;
  }).join(' · ');
}

function renderDate({label, when, date, detail, sources}) {
  assert([label, when, detail].every(value => typeof value === 'string' && value.trim()), 'Incomplete application checklist date');
  if (date) verifyDate(date);
  return `<div class="hs-application-date">
          <dt>${escape(label)}</dt>
          <dd>${date ? `<time datetime="${date}">${escape(when)}</time>` : `<span>${escape(when)}</span>`}
            <p>${escape(detail)}</p>
            <p class="hs-application-sources">${sourceLinks(sources)}</p>
          </dd>
        </div>`;
}

function renderTerm(term, program, state, anchor) {
  const id = `${anchor}-${term.id}`;
  const query = new URLSearchParams({state: state.state.toLowerCase(), program: program.id, term: term.id});
  const href = `${homeschoolApplicationChecklistPage.path}?${query}#${id}`;
  const title = `${program.name} · ${state.name} · ${term.label}`;
  return `<section class="hs-application-term" id="${id}" data-hs-application-term="${term.id}" data-guide-save-title="${escape(title)}" data-guide-save-href="${escape(href)}" aria-labelledby="${id}-title">
        <h4 id="${id}-title">${escape(term.label)}</h4>
        <p>${escape(term.availability)}</p>
        <dl>${term.dates.map(renderDate).join('\n        ')}</dl>
      </section>`;
}

function renderProgram(program, state) {
  assert(/^[a-z0-9-]+$/.test(program.id) && program.terms.length && program.steps.length,
    'Missing application steps or terms for ' + state.state);
  assert(program.terms.every(term => /^[a-z0-9-]+$/.test(term.id) && term.dates.length) &&
    new Set(program.terms.map(term => term.id)).size === program.terms.length &&
    program.terms.some(term => term.id === program.defaultTerm), 'Invalid application checklist terms for ' + program.id);
  verifyDate(program.reviewedOn);
  const anchor = state.state.toLowerCase() + '-' + program.id;
  return `<article class="hs-application-program" data-hs-application-program="${program.id}" data-default-term="${program.defaultTerm}" aria-labelledby="${anchor}">
      <h3 id="${anchor}">${escape(program.name)}</h3>
      <p>${escape(program.details)}</p>
      ${program.terms.map(term => renderTerm(term, program, state, anchor)).join('\n      ')}
      <section class="hs-application-steps" aria-labelledby="${anchor}-steps">
        <h4 id="${anchor}-steps">What to submit first</h4>
        <ol>${program.steps.map(step => `
          <li><strong>${escape(step.title)}</strong>
            <p>${escape(step.detail)}</p>
            <p class="hs-application-sources">${sourceLinks(step.sources)}</p>
          </li>`).join('')}
        </ol>
      </section>
      <p class="hs-state-review">Sources checked <time datetime="${program.reviewedOn}">${dateFormat.format(new Date(program.reviewedOn))}</time>.</p>
    </article>`;
}

export async function renderHomeschoolApplicationChecklist() {
  const states = await Promise.all(Object.keys(homeschoolChecklistPrograms).map(async slug => {
    const file = new URL(`../content/homeschool-application-checklists/${slug}.json`, import.meta.url);
    return {slug, ...JSON.parse(await readFile(file, 'utf8'))};
  }));
  assert(new Set(states.map(({state}) => state)).size === states.length, 'Duplicate checklist state');
  for (const {state, programs} of states) {
    assert(/^[A-Z]{2}$/.test(state) && programs.length && new Set(programs.map(program => program.id)).size === programs.length,
      'Invalid application checklist state or programs');
  }

  return `<section class="site-container page-intro hs-hero">
  <h1>${homeschoolApplicationChecklistPage.title}</h1>
  <p class="page-lede">Find your next deadline, the forms you’ll need, and what to submit first. Checklists cover selected programs in Florida, North Carolina, and Ohio.</p>
  <div class="hs-application-controls" id="hs-application-controls" role="group" aria-label="Choose a state, program, and term" hidden>
    <label for="hs-application-state">State
      <select id="hs-application-state" aria-controls="hs-application-results">
        <option value="">Select a state</option>
        ${states.map(({state, name}) => `<option value="${state}">${escape(name)}</option>`).join('\n        ')}
      </select>
    </label>
    <label for="hs-application-program">Program
      <select id="hs-application-program" aria-controls="hs-application-results" disabled></select>
    </label>
    <label for="hs-application-term">Term
      <select id="hs-application-term" aria-controls="hs-application-results" disabled></select>
    </label>
  </div>
  <nav class="hs-actions" id="hs-application-nav" aria-label="Application checklists by state">
    ${states.map(({slug, name}) => `<a href="#${slug}">${escape(name)}</a>`).join('\n    ')}
  </nav>
  <p class="hs-guide-source"><a href="${homeschoolPath}#hs-state-directory">Browse programs in all 50 states</a></p>
  <p class="sr-only" id="hs-application-status" role="status"></p>
</section>
<div class="hs-application-results" id="hs-application-results">
${states.map(({state, name, slug, programs}) => `
  <section class="site-container hs-section" id="${slug}" data-hs-application-state="${state}" aria-labelledby="hs-application-${slug}">
    <h2 id="hs-application-${slug}">${escape(name)} application checklist</h2>
    <p class="hs-application-state-links"><a href="${homeschoolPath}${slug}/">Read the ${escape(name)} homeschool guide</a><a href="#hs-application-state" data-hs-application-change hidden>Change state or term</a></p>
    ${programs.map(program => renderProgram(program, {state, name})).join('\n    ')}
  </section>`).join('')}
</div>
<section class="site-container hs-section" aria-labelledby="hs-application-next">
  <h2 id="hs-application-next">Check your course before registering</h2>
  <p class="hs-section-lede">Confirm how the course fits your high school plan and your intended degree.</p>
  <div class="hs-actions"><a class="site-button" href="${homeschoolPath}transcript-worksheet/">Open the course worksheet</a><a href="${homeschoolPath}first-semester/">Print the first-semester handout</a></div>
</section>`;
}
