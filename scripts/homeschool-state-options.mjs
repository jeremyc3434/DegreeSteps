import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const stateNames = new Map([
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'],
  ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'],
  ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'],
  ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'],
  ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'],
  ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'],
  ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
  ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'],
  ['WI', 'Wisconsin'], ['WY', 'Wyoming']
]);
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function validLink(link) {
  if (typeof link?.label !== 'string' || !link.label.trim() || typeof link.url !== 'string') return false;
  const url = URL.parse(link.url);
  return url?.protocol === 'https:' && !url.username && !url.password;
}

function validateOption(option, state) {
  assert(typeof option.heading === 'string' && option.heading.trim(), 'Missing program name for ' + state);
  assert(typeof option.summary === 'string' && option.summary.trim(), 'Missing program summary for ' + state);
  assert(validLink(option.action) && validLink(option.source), 'Missing official HTTPS program or source link for ' + state);
  if (option.otherSource) assert(validLink(option.otherSource), 'Invalid additional source for ' + state);
}

export async function loadHomeschoolStateOptions() {
  const directory = new URL('../content/homeschool-states/', import.meta.url);
  const files = (await readdir(directory)).filter(file => file.endsWith('.json')).sort();
  const groups = await Promise.all(files.map(async file => {
    const options = JSON.parse(await readFile(new URL(file, directory), 'utf8'));
    assert(Array.isArray(options), file + ' must contain a list of state options.');
    return options;
  }));
  const optionsByState = new Map();
  for (const option of groups.flat()) {
    const state = option.state;
    assert(stateNames.has(state) && !optionsByState.has(state), 'Unknown or duplicate state: ' + state);
    validateOption(option, state);
    if (option.alternative) validateOption(option.alternative, state);
    optionsByState.set(state, option);
  }
  return Array.from(stateNames, ([state, name]) => {
    assert(optionsByState.has(state), 'Missing homeschool options for ' + name);
    return { ...optionsByState.get(state), name };
  });
}

const link = ({label, url}) => `<a href="${escape(url)}">${escape(label)}</a>`;

function renderStateOption({heading, summary, action, source, otherSource}) {
  const sources = [source, otherSource].filter(item => item && item.url !== action.url);
  return `<div class="hs-state-option">
    <h3>${escape(heading)}</h3>
    <p>${escape(summary)}</p>
    <p class="hs-state-option-action">${link(action)}</p>${sources.length ? `
    <p class="hs-state-option-sources">${sources.map(link).join(' · ')}</p>` : ''}
  </div>`;
}

export function renderHomeschoolStatePicker(options, online, directoryHref = '#hs-state-directory') {
  return `<div class="hs-state-finder">
    <div id="hs-state-control" hidden>
      <label for="hs-student-state">Where is the student homeschooled?</label>
      <select id="hs-student-state" aria-controls="hs-state-result" aria-describedby="hs-state-storage">
        <option value="">Select a state</option>
        ${options.map(({state, name}) => `<option value="${state}">${name}</option>`).join('')}
      </select>
      <p id="hs-state-storage">Your choice is saved on this device.</p>
    </div>
    <p id="hs-state-status" class="sr-only" role="status"></p>
    <div id="hs-state-result" hidden>
      <h2 id="hs-state-result-title"></h2>
      <div id="hs-state-result-options"></div>
    </div>
    <div class="hs-state-finder-links">
      <a href="${directoryHref}">Browse all 50 states</a>
      <a href="${online}">Compare online options</a>
    </div>
  </div>`;
}

const detailedGuides = {
  NC: ['north-carolina', 'North Carolina'],
  OH: ['ohio', 'Ohio']
};

function renderStateDetails(option, homeschoolPath) {
  const detailed = detailedGuides[option.state];
  return `<div data-hs-state-options>
        ${renderStateOption(option)}${option.alternative ? '\n        ' + renderStateOption(option.alternative) : ''}${detailed ? `
        <p class="hs-state-detailed"><a href="${homeschoolPath}${detailed[0]}/">Read our ${detailed[1]} application guide</a></p>` : ''}
        <p class="hs-state-review">Sources checked <time datetime="2026-12-05">December 5, 2026</time>.</p>
      </div>`;
}

export function renderHomeschoolStateTemplates(options, homeschoolPath) {
  return options.map(option => `<template data-hs-state="${option.state}">
      ${renderStateDetails(option, homeschoolPath)}
    </template>`).join('\n    ');
}

export function renderHomeschoolStateDirectory(options, homeschoolPath) {
  return `<section class="site-container hs-section" id="hs-state-directory" aria-labelledby="hs-state-directory-title">
  <h2 id="hs-state-directory-title">Homeschool dual enrollment by state</h2>
  <p class="hs-section-lede">Find a state program or a college that serves homeschool families. Check the program’s current enrollment dates and requirements before applying.</p>
  <div class="hs-state-directory">
    ${options.map(option => `<details data-hs-state="${option.state}">
      <summary>${option.name}</summary>
      ${renderStateDetails(option, homeschoolPath)}
    </details>`).join('\n    ')}
  </div>
</section>`;
}
