/** Read-only leads for a reviewer. No student records or inferred awards. */
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import Worth from '../dist/credits-worth-engine.js';

const unique = values => [...new Set(values)].sort();
export function citation(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

function add(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

// Index only reviewed routes in the same compact artifact used by the credit
// matcher. A model ID can differ from its public slug. A pricing record can
// also reference a curriculum that has no public route.
export function indexPlanSources({rates, catalog, index, library}) {
  assert(Worth.validCourseIndex(index), 'Expected the reviewed public course index.');
  assert.equal(index.ratesCheckedOn, rates.checkedOn, 'Refresh the course index after pricing changes.');
  assert(index.registryRevision && index.registryRevision === library.registryRevision,
    'Expected matching course and plan library revisions.');
  const byKey = new Map(), byProvider = new Map(), byModel = new Map(), byProgram = new Map();
  const pages = new Set();
  for (const [id, plan] of Object.entries(index.plans)) {
    const entry = library.plans[id];
    assert(entry?.tier === 'reviewed' && entry.published === true && entry.modelId === plan.modelId &&
      plan.route.id === id && plan.baseline.pathwayId === id && plan.baseline.modelId === plan.modelId,
      'Unexpected public route or baseline identity.');
    assert(/^\/degree-plans\/[a-z0-9-]+\/$/.test(entry.page) && !pages.has(entry.page),
      'Expected unique canonical plan paths.');
    pages.add(entry.page);
    const url = 'https://degreesteps.com' + entry.page;
    for (const ref of [plan.route.url, plan.route.pricing?.sourceUrl, ...(plan.route.sources ?? []).map(s => s.url)]) {
      const key = citation(ref);
      if (key) add(byProgram, key, url);
    }
    byModel.set(plan.modelId, url);
    for (const i of plan.keys) {
      assert(Number.isSafeInteger(i) && typeof index.keys[i] === 'string', 'Invalid course key offset.');
      add(byKey, index.keys[i], url);
    }
    for (const {provider} of plan.baseline.rows) add(byProvider, provider, url);
  }

  const sources = new Map(), result = new Map();
  for (const {id, url} of rates.sources) {
    assert(id && !sources.has(id) && citation(url), 'Missing or ambiguous pricing source.');
    sources.set(id, citation(url));
  }
  function record(sourceUrl, match) {
    if (!result.has(sourceUrl)) result.set(sourceUrl, []);
    result.get(sourceUrl).push({sourceUrl, ...match});
  }
  function rateMatch(sourceId, match) {
    assert(sources.has(sourceId), 'Unknown rate source ID.');
    record(sources.get(sourceId), {sourceId, ...match});
  }
  for (const {id, sourceIds, modelIds} of rates.entries) {
    const planUrls = unique(modelIds.map(m => byModel.get(m)).filter(Boolean));
    const unlistedModelIds = unique(modelIds.filter(m => !byModel.has(m)));
    for (const sourceId of unique(sourceIds)) {
      rateMatch(sourceId, {via:'plan-rate', rateId:id, planUrls, unlistedModelIds});
    }
  }
  for (const [url, plans] of byProgram) {
    record(url, {via:'program-source', planUrls:unique(plans)});
  }
  for (const {provider, sourceIds} of [...rates.providers, ...rates.unpricedProviders]) {
    const planUrls = unique(byProvider.get(provider) ?? []);
    for (const sourceId of unique(sourceIds)) {
      rateMatch(sourceId, {via:'baseline-provider', provider, planUrls});
    }
  }
  const listings = new Map();
  for (const course of catalog.courses) {
    const url = citation(course.url);
    if (url) add(listings, url, course.id);
  }
  for (const course of catalog.courses) {
    const url = citation(course.url);
    if (!url) continue;
    // Preserve provider boundaries, listing IDs and reviewed aliases. The
    // catalog's mappedCourseIds alone omits courses with matching options.
    const keys = Worth.recordKeys({...course, catalogCourseId:course.id});
    const planUrls = unique(keys.flatMap(key => [...(byKey.get(key) ?? [])]));
    record(url, {via:'course-option', provider:course.provider, courseId:course.id,
      listingsAtUrl:listings.get(url).size, planUrls});
  }
  return result;
}

export function planReviewLeads(urls, index) {
  return unique(urls.map(citation).filter(Boolean)).flatMap(url => index.get(url) ?? []);
}

export async function currentPlanSources() {
  const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
  const [rates, catalog, index, library] = await Promise.all([
    read('content/estimates/plan-estimate-rates.json'),
    read('dist/data/course-catalog.json'),
    read('dist/data/plan-course-index.json'),
    read('dist/data/plan-library-index.json')
  ]);
  return indexPlanSources({rates, catalog, index, library});
}
