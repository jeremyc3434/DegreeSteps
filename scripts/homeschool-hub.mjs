import assert from 'node:assert/strict';
import { homeschoolPath } from './homeschool-guide.mjs';
import { renderHomeschoolStatePicker, renderHomeschoolStateTemplates } from './homeschool-state-options.mjs';

export const homeschoolHub = {
  path: '/homeschool/',
  title: 'Plan college credit for your homeschool',
  seoTitle: 'College Credit for Homeschool Students | DegreeSteps',
  description: 'Find homeschool college-credit programs in all 50 states, check a course against your degree, and follow practical steps for transcripts and applications.',
  reviewedOn: '2026-12-05',
  styles: '/homeschool-hub.css',
  scripts: ['/homeschool-state-picker.js', '/homeschool-hub.js']
};

const online = '/high-school/dual-enrollment/#homeschool-online-programs';
const worksheet = homeschoolPath + 'transcript-worksheet/';
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function stepAction(action) {
  if (!action) return '';
  assert(action.label && /^\/(?!\/)/.test(action.url), 'Homeschool checklist actions must link to a DegreeSteps page.');
  return `<a class="text-link" href="${escape(action.url)}">${escape(action.label)}</a>`;
}

function renderSteps(journey) {
  assert(/^[a-z-]+$/.test(journey.id), 'Invalid homeschool goal ID.');
  assert.equal(new Set(journey.steps.map(step => step.id)).size, journey.steps.length, 'Duplicate homeschool checklist step.');
  return `<div class="hs-hub-checklist">
      <div class="hs-hub-checklist-header">
        <h3>Your next steps</h3>
        <p class="hs-hub-progress" data-hs-progress role="status"></p>
      </div>
      <ol>${journey.steps.map(step => `<li>
          <label><input type="checkbox" data-hs-step="${escape(step.id)}" disabled><span>${escape(step.label)}</span></label>
          <div class="hs-hub-step-detail"><p>${escape(step.detail)}</p>${stepAction(step.action)}</div>
        </li>`).join('')}
      </ol>
    </div>`;
}

export function renderHomeschoolHub(journeys, stateOptions, nationwidePrograms) {
  assert.deepEqual(journeys.map(journey => journey.id), ['find-program', 'check-course', 'keep-records', 'plan-degree']);
  return `
<section class="site-container page-intro hs-hub-intro">
  <h1>Plan college credit for your homeschool</h1>
  <p class="page-lede">Find programs in your state and online, check where a course counts, and keep the records you’ll need for college.</p>
  <noscript><nav class="hs-hub-goals" aria-label="Homeschool planning tasks">${journeys.map(journey =>
    `<a href="#${journey.id}">${escape(journey.label)}</a>`).join('')}</nav></noscript>
  <div class="hs-hub-goal-control" id="hs-hub-goals" hidden>
    <h2 id="hs-hub-goal-label">What are you working on?</h2>
    <div class="hs-hub-goals" role="group" aria-labelledby="hs-hub-goal-label">
      ${journeys.map(journey => `<button type="button" data-hs-goal="${journey.id}" aria-controls="${journey.id}" aria-pressed="false">${escape(journey.label)}</button>`).join('')}
    </div>
    <p data-hs-progress-storage>Checklist progress is saved on this device.</p>
  </div>
  <p id="hs-hub-status" class="sr-only" role="status"></p>
</section>

<div class="site-container hs-hub-workflow">
  ${journeys.map(journey => `<section class="hs-hub-journey" id="${journey.id}" data-hs-journey="${journey.id}" aria-labelledby="${journey.id}-title">
    <div class="hs-hub-journey-intro">
      <h2 id="${journey.id}-title">${escape(journey.label)}</h2>
      <p>${escape(journey.description)}</p>${journey.id === 'find-program' ? `
      ${renderHomeschoolStatePicker(stateOptions, nationwidePrograms, online, homeschoolPath + '#hs-state-directory')}
      <p class="hs-guide-source"><a class="text-link" href="${homeschoolPath}first-semester/">Plan your first semester</a></p>
      ${renderHomeschoolStateTemplates(stateOptions, homeschoolPath)}` : ''}${journey.id === 'check-course' ? `
      <p class="hs-guide-source"><a class="text-link" href="${homeschoolPath}course-examples/">See worked course examples</a></p>` : ''}
    </div>
    ${renderSteps(journey)}
  </section>`).join('\n  ')}
</div>

<section class="site-container hs-section" aria-labelledby="hs-hub-resources">
  <h2 id="hs-hub-resources">Homeschool college credit resources</h2>
  <ul class="hs-hub-resources">
    <li><a href="${homeschoolPath}#hs-state-directory">Dual enrollment in all 50 states</a></li>
    <li><a href="${homeschoolPath}application-checklist/">Application dates and forms in three states</a></li>
    <li><a href="${online}">Online programs for homeschoolers</a></li>
    <li><a href="/high-school/dual-enrollment/#college-credit-only">College-credit-only options</a></li>
    <li><a href="${homeschoolPath}course-examples/">Worked course examples in three states</a></li>
    <li><a href="${homeschoolPath}first-semester/">Printable first-semester handout for families and co-ops</a></li>
    <li><a href="${worksheet}">Transcript worksheet and college email template</a></li>
    <li><a href="${homeschoolPath}florida/">Florida homeschool dual enrollment application guide</a></li>
    <li><a href="${homeschoolPath}north-carolina/#state-example">Worked transfer example for North Carolina</a></li>
    <li><a href="${homeschoolPath}ohio/#state-example">Worked transfer example for Ohio</a></li>
    <li><a href="${homeschoolPath}">How high school and college credit work</a></li>
  </ul>
</section>`;
}
