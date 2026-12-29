#!/usr/bin/env node
/**
 * Offline editorial triage from owner-supplied aggregate exports. No network,
 * credentials, student records, publication, or query-to-student attribution.
 * Contracts: server/owner-search.mjs and server/growth-metrics.mjs.
 */
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DAY = 86400000;
const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_EVENT_BYTES = 8 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const MAX_EVENT_ROWS = 50000;
const PROPERTY = 'degreesteps.com';
const REVISION = 'degreesteps-research-growth-v1';
const CONTEXTS = new Set(['home', 'article', 'provider', 'school', 'degree-plan', 'workspace', 'transfer', 'email', 'homeschool', 'membership']);
const ASSESSMENT = ['assessment_started', 'assessment_results', 'assessment_plan_selected', 'assessment_no_match', 'assessment_recovered', 'assessment_unavailable', 'assessment_exit_form', 'assessment_exit_results', 'assessment_courses_opened'];
const WORKSPACE = ['account_plan_saved', 'email_link_opened', 'save_requested', 'save_signin_returned', 'worksheet_ready', 'save_auth_started', 'save_dismissed', 'save_failed', 'entry_day', 'entry_to_search', 'search_day', 'search_to_plan', 'plan_day', 'plan_to_signup', 'signup_day', 'signup_to_save', 'saved_day', 'save_next_clicked', 'save_to_course', 'save_to_action', 'return_7d', 'return_30d', 'fast_plan', 'trial_next_a', 'trial_next_b', 'trial_action_a', 'trial_action_b'];
const EDITORIAL = ['editorial_planner_clicked', 'editorial_courses_clicked'];
const EVENTS = new Set([...EDITORIAL, 'landing_view', 'plan_previewed', 'course_saved', 'plan_started', 'first_task_completed', 'finder_used', 'guided_started', 'guided_quiz_started', 'guided_results', 'plan_built', 'credits_worth_used', 'transfer_page_view', 'provider_click', 'school_email', 'share_link_copied', 'school_inquiry', 'plan_review_request', ...ASSESSMENT, ...WORKSPACE, 'membership_checkout_started', 'clep_diagnostic_completed', 'clep_practice_attempted', 'clep_qualifying_ready', 'pla_packet_exported', 'alert_subscribed', 'alert_unsubscribed', 'plan_email_requested', 'plan_email_unsubscribed', 'membership_paid']);
const DETAILS = new Set(['', 'Sophia', 'Study.com', 'StraighterLine', 'Saylor', 'CLEP', 'DSST', 'Christian Leaders Institute', 'other', 'open', 'copy', 'submitted', 'settings', 'link', 'one-click', 'sent', 'saved']);
const PUBLIC_ROOTS = new Set(['about', 'authors', 'blog', 'careers', 'clep-prep', 'compare', 'credit-matcher', 'credit-sources', 'degree-plans', 'doctorates', 'faq', 'guides', 'high-school', 'homeschool', 'how-it-works', 'integrity', 'membership', 'pla', 'plan-review', 'rankings', 'research', 'resources', 'schools', 'transfer', 'transfer-credit-benchmark', 'why-its-free']);
const DIMENSIONS = new Map([['date', 'date'], ['query', 'query'], ['queries', 'query'], ['top queries', 'query'], ['page', 'page'], ['pages', 'page'], ['top pages', 'page'], ['country', 'country'], ['countries', 'country'], ['device', 'device'], ['devices', 'device']]);
const METRICS = new Map([['clicks', 'clicks'], ['impressions', 'impressions'], ['ctr', 'reportedCtr'], ['average ctr', 'reportedCtr'], ['position', 'position'], ['average position', 'position']]);
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const round = value => Math.round(value * 10000) / 10000;
const previousDay = date => new Date(Date.parse(date) - DAY).toISOString().slice(0, 10);
const maxDate = (...dates) => dates.slice().sort().at(-1);
const minDate = (...dates) => dates.slice().sort()[0];

export class InputError extends Error {}
const fail = message => { throw new InputError(message); };
function day(value, label) {
  if (typeof value !== 'string' || !/^20\d\d-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) fail(`${label} must be a valid YYYY-MM-DD date.`);
  return value;
}
function checkedSum(values) {
  let sum = 0;
  for (const value of values) { sum += value; if (!Number.isSafeInteger(sum)) fail('An aggregate count exceeds the safe integer limit.'); }
  return sum;
}
function exactFields(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) fail(`${label} contains unsupported fields; use the documented aggregate export, without student identifiers.`);
}
function boundedText(value, maximum, label, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > maximum || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) fail(`${label} is invalid or too long.`);
  const result = value.trim();
  if (!allowEmpty && !result) fail(`${label} cannot be empty.`);
  return result;
}

/** RFC 4180 quoting, UTF-8 BOM and CRLF; bounded and strict about broken rows. */
export function parseCsv(input) {
  if (typeof input !== 'string' || Buffer.byteLength(input) > MAX_CSV_BYTES) fail('Each Search Console CSV must be at most 2 MiB.');
  if (input.startsWith('PK\u0003\u0004')) fail('Unzip the Google export and supply individual CSV files.');
  input = input.replace(/^\uFEFF/u, '');
  const rows = []; let row = [], cell = '', quoted = false, closed = false;
  const finishCell = () => { if (row.length >= 5) fail('A Search Console export may contain one dimension and four metric columns.'); row.push(cell); cell = ''; closed = false; };
  const finishRow = () => { finishCell(); if (row.some(value => value.trim())) { rows.push(row); if (rows.length > MAX_CSV_ROWS + 1) fail('Each Search Console export is limited to 5,000 rows.'); } row = []; };
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"') { if (input[index + 1] === '"') { cell += '"'; index++; } else { quoted = false; closed = true; } } else cell += char;
      continue;
    }
    if (char === '"') { if (cell || closed) fail('The CSV contains an unexpected quotation mark.'); quoted = true; continue; }
    if (char === ',') { finishCell(); continue; }
    if (char === '\r' || char === '\n') { if (char === '\r' && input[index + 1] === '\n') index++; finishRow(); continue; }
    if (closed) { if (char === ' ' || char === '\t') continue; fail('The CSV contains text after a quoted cell.'); }
    cell += char;
  }
  if (quoted) fail('The CSV contains an unfinished quoted cell.');
  if (cell || row.length || closed) finishRow();
  if (rows.length < 2) fail('A Search Console export needs a header and at least one data row.');
  return rows;
}

function metric(value, key) {
  value = value.trim();
  if (['', '-', '~', 'n/a', 'na'].includes(value.toLowerCase())) return null;
  if (key === 'clicks' || key === 'impressions') {
    if (/^\d{1,3}(?:,\d{3})+$/.test(value)) value = value.replaceAll(',', '');
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) fail('Clicks and impressions must be nonnegative safe whole numbers or unknown markers.');
    return Number(value);
  }
  const percent = key === 'reportedCtr' && value.endsWith('%');
  if (percent) value = value.slice(0, -1).trim();
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) || !Number.isFinite(Number(value))) fail('CTR and position must be nonnegative numbers or unknown markers.');
  const result = Number(value) / (percent ? 100 : 1);
  if (key === 'reportedCtr' && result > 1) fail('CTR above one requires a percent sign.');
  if (key === 'position' && result > 1000000) fail('Average position is out of range.');
  return key === 'position' && result === 0 ? null : result;
}

export function parseSearchConsoleCsv(input, { start, end }) {
  day(start, 'Period start'); day(end, 'Period end');
  if (start > end) fail('The reporting period ends before it starts.');
  const grid = parseCsv(input), headers = grid.shift().map(value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' '));
  const columns = headers.map(value => DIMENSIONS.has(value) ? 'value' : METRICS.get(value));
  if (columns.some(value => !value) || columns.filter(value => value === 'value').length !== 1 || new Set(columns).size !== columns.length || !columns.includes('clicks') || !columns.includes('impressions')) fail('Use one English Date, Query, Page, Country, or Device export with Clicks and Impressions columns.');
  const dimension = DIMENSIONS.get(headers[columns.indexOf('value')]), seen = new Set();
  const rows = grid.map((cells, index) => {
    if (cells.length !== columns.length) fail(`CSV data row ${index + 1} does not match its header.`);
    const row = { value: '', clicks: null, impressions: null, reportedCtr: null, position: null };
    columns.forEach((key, i) => { row[key] = key === 'value' ? boundedText(cells[i], dimension === 'page' ? 2048 : dimension === 'query' ? 1000 : 120, 'Dimension value') : metric(cells[i], key); });
    if (dimension === 'date') { day(row.value, 'Report date'); if (row.value < start || row.value > end) fail('A Date report row is outside the declared period.'); }
    if (dimension === 'page') {
      let url; try { url = new URL(row.value); } catch { fail('A Page row must contain a full site URL.'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port || !(url.hostname === PROPERTY || url.hostname.endsWith(`.${PROPERTY}`))) fail('Page rows must belong to the degreesteps.com Domain property.');
    }
    if (row.clicks !== null && row.impressions !== null && row.clicks > row.impressions) fail('A report row has more clicks than impressions.');
    if (seen.has(row.value)) fail('The CSV repeats a dimension value; provide one uncombined export.');
    seen.add(row.value); return row;
  });
  return { dimension, rows };
}

/** Only accepts the existing aggregate endpoint shape; totals are never added to rows. */
export function parseGrowthSummary(input) {
  if (typeof input !== 'string' || Buffer.byteLength(input) > MAX_EVENT_BYTES) fail('The aggregate activity JSON must be at most 8 MiB.');
  let data; try { data = JSON.parse(input.replace(/^\uFEFF/u, '')); } catch { fail('The aggregate activity export is not valid JSON.'); }
  exactFields(data, ['period', 'events', 'rows', 'dimensions', 'methodology'], 'Activity export');
  exactFields(data.period, ['start', 'end', 'days'], 'Activity period');
  const start = day(data.period.start, 'Activity start'), end = day(data.period.end, 'Activity end');
  const days = (Date.parse(end) - Date.parse(start)) / DAY + 1;
  if (days < 1 || days > 90 || data.period.days !== undefined && data.period.days !== days) fail('Activity must cover a valid period of 1–90 days.');
  if (!Array.isArray(data.rows) || data.rows.length > MAX_EVENT_ROWS) fail('Activity must contain at most 50,000 aggregate rows.');
  if (data.methodology?.privateRecordsIncluded === true || data.methodology?.visitorIdentifiersStored === true) fail('Private records and visitor identifiers are not supported.');
  const seen = new Set();
  const rows = data.rows.map(row => {
    exactFields(row, ['day', 'event', 'context', 'planId', 'plan_id', 'detail', 'count'], 'Activity row');
    day(row.day, 'Activity row date');
    if (row.day < start || row.day > end) fail('An activity row is outside its declared period.');
    if (!EVENTS.has(row.event) || !CONTEXTS.has(row.context)) fail('An activity row uses an unsupported event or context. Update the contract before importing new event types.');
    if (!Number.isSafeInteger(row.count) || row.count < 1 || row.count > 1000000) fail('An activity bucket count must be a whole number from 1 to 1,000,000.');
    if (Object.hasOwn(row, 'planId') && Object.hasOwn(row, 'plan_id')) fail('An activity row cannot have both planId and plan_id.');
    const planId = row.planId ?? row.plan_id ?? '', detail = row.detail ?? '';
    if (typeof planId !== 'string' || planId && !/^[a-z0-9][a-z0-9-]{0,127}$/.test(planId) || !DETAILS.has(detail)) fail('Activity dimensions must use the existing public-plan and fixed-detail contract.');
    if (EDITORIAL.includes(row.event) && (row.context !== 'article' || planId || detail)) fail('Editorial clicks must be anonymous article counts without dimensions.');
    if (WORKSPACE.includes(row.event) && (row.context !== 'workspace' || planId || detail)) fail('Workspace milestones cannot include a plan or detail dimension.');
    if (ASSESSMENT.includes(row.event) && (planId || detail || ['email', 'homeschool'].includes(row.context))) fail('Assessment events cannot include a plan or detail dimension.');
    if (row.context === 'homeschool' && (!['landing_view', 'finder_used', 'plan_started', 'plan_built', 'course_saved'].includes(row.event) || planId || detail)) fail('Homeschool activity does not support additional dimensions.');
    const identity = JSON.stringify([row.day, row.event, row.context, planId, detail]);
    if (seen.has(identity)) fail('The activity export repeats an aggregate bucket; use one endpoint export.');
    seen.add(identity);
    // Deliberately discard plan IDs and details before building any report.
    return { day: row.day, event: row.event, context: row.context, count: row.count };
  });
  return { period: { start, end, days }, rows };
}

function likelyIdentifier(text) {
  let decoded = text;
  if (/%[a-f0-9]{2}/i.test(text)) {
    try { decoded = decodeURIComponent(text); } catch { return true; }
    // Withhold mixed and nested encodings instead of echoing an ambiguous value.
    if (/%[a-f0-9]{2}/i.test(decoded)) return true;
  }
  return /@|(?:\b(?:email|token|password|session|student[_ -]?id)\s*[:=])|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b[A-Za-z0-9_-]{40,}\b|(?:\+?\d[\d(). -]{8,}\d)/i.test(decoded);
}
function publicPage(value) {
  const url = new URL(value);
  // URL parameters may contain tokens or change content. Suppress, never merge them.
  if (url.search || url.hash || !['degreesteps.com', 'www.degreesteps.com'].includes(url.hostname) || likelyIdentifier(url.pathname)) return null;
  let pathname; try { pathname = decodeURIComponent(url.pathname); } catch { return null; }
  if (/[\\\u0000-\u0020\u007f]/u.test(pathname) || pathname.includes('//') || pathname.split('/').some(part => part === '.' || part === '..')) return null;
  if (pathname !== '/' && pathname !== '/index.html' && pathname !== '/programs.html' && !PUBLIC_ROOTS.has(pathname.split('/')[1])) return null;
  if (/\.[^/]+$/.test(pathname) && !pathname.endsWith('/index.html') && !['/index.html', '/programs.html'].includes(pathname)) return null;
  let context = 'article';
  if (pathname === '/' || pathname === '/index.html') context = 'home';
  else if (pathname === '/programs.html') context = 'workspace';
  else if (/^\/(membership|clep-prep|pla)\//.test(pathname)) context = 'membership';
  else if (/^\/transfer\//.test(pathname)) context = 'transfer';
  else if (/^\/credit-sources\//.test(pathname)) context = 'provider';
  else if (/^\/schools\//.test(pathname)) context = 'school';
  else if (/^\/degree-plans\//.test(pathname)) context = 'degree-plan';
  else if (/^\/homeschool(?:\/|$)/.test(pathname)) context = 'homeschool';
  return { value: url.href, context };
}

function activityReport(activity, period, asOf) {
  if (!activity) return { status: 'unavailable', reason: 'No aggregate activity export was supplied.', contexts: [] };
  if (activity.period.end > asOf) fail('The activity reporting period cannot end after --as-of.');
  const start = maxDate(period.start, activity.period.start), end = minDate(period.end, previousDay(activity.period.end), previousDay(asOf));
  const warnings = ['These are event counts, not unique students, sessions, organic conversions or a linked funnel.', 'Growth uses UTC days; Search Console dates remain as exported. Calendar overlap does not establish identical time windows or attribution.', 'Opt-outs, browser privacy signals, blocked requests, bot filtering, rate limits and event rollout dates affect counts. No recorded event does not prove no activity.'];
  warnings.push('The last UTC day of the activity export was still in progress at download and stays excluded on replay.');
  if (start > end) return { status: 'no-complete-overlap', reason: 'No complete activity day overlaps the requested report period.', sourcePeriod: activity.period, contexts: [], warnings };
  const groups = new Map();
  for (const row of activity.rows) {
    if (row.day < start || row.day > end) continue;
    if (!groups.has(row.context)) groups.set(row.context, new Map());
    const group = groups.get(row.context);
    group.set(row.event, checkedSum([group.get(row.event) || 0, row.count]));
  }
  return { status: 'available', sourcePeriod: activity.period, includedPeriod: { start, end }, completeRequestedPeriod: start === period.start && end === period.end, contexts: [...groups].sort(([a], [b]) => cmp(a, b)).map(([context, counts]) => ({ context, counts: Object.fromEntries([...counts].sort(([a], [b]) => cmp(a, b))) })), warnings };
}

/** A transparent editorial heuristic, not expected CTR, uplift, or revenue. */
export function scoreOpportunity(row) {
  const ctr = row.clicks / row.impressions;
  const positionWeight = row.position === null ? 0.5 : row.position <= 3 ? 1 : row.position <= 20 ? 1.25 : row.position <= 50 ? 0.75 : 0.5;
  return { score: round(Math.log10(1 + row.impressions) * (1 - ctr) * positionWeight), ctr, positionWeight };
}
function editorialAction(row, dimension) {
  if (dimension === 'query') return 'Check which reviewed page answers this query; a Query export does not identify its landing page.';
  if (row.position === null) return 'Verify the page and missing position data before prioritizing an edit.';
  if (row.position <= 3) return 'Review the title, summary and search intent; test an accurate snippet improvement.';
  if (row.position <= 20) return 'Review intent coverage and relevant internal links using verified academic evidence.';
  return 'Check content fit and existing coverage before proposing a new page or substantial revision.';
}

export function buildGrowthReport({ exports, activity = null, start, end, exportedOn, asOf, searchType = 'web', filters = '', minImpressions = 20, limit = 20 }) {
  day(start, 'Period start'); day(end, 'Period end'); day(exportedOn, 'Export date'); day(asOf, 'As-of date');
  if (start > end || end > exportedOn || exportedOn > asOf) fail('Dates must satisfy start <= end <= exported-on <= as-of.');
  if (!['web', 'image', 'video', 'news', 'discover', 'google-news'].includes(searchType)) fail('Choose a supported Search Console search type.');
  if (!Number.isSafeInteger(minImpressions) || minImpressions < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail('Use a positive minimum impression count and a limit from 1 to 100.');
  if (!Array.isArray(exports) || !exports.length) fail('Supply at least one Search Console CSV.');
  const dimensions = new Set(), sourceReports = [], rankings = { pages: [], queries: [] }; let headline = null;
  const warnings = ['Every supplied CSV must describe the declared property, period, search type and filters. CSV rows alone cannot verify that declaration.', 'Each dimension is independent. Page, Query, Country, Device and Date reports are never added together; only Date rows supply headline totals.', 'Query and page exports may omit anonymized queries or be truncated. Rankings describe supplied rows, not the complete search audience.', 'Page categories are inferred from public URL prefixes; a page-specific growth-context override can differ. Category activity is not page-level evidence.', 'Search queries with apparent identifiers and non-content or parameterized URLs are withheld. Automatic screening cannot certify arbitrary free text; keep the report private.'];
  for (const report of exports) {
    if (dimensions.has(report.dimension)) fail(`More than one ${report.dimension} export was supplied. Overlapping exports are not merged.`);
    dimensions.add(report.dimension);
    const summary = { dimension: report.dimension, rows: report.rows.length, withheldRows: 0, insufficientMetricRows: 0, belowThresholdRows: 0 };
    sourceReports.push(summary);
    if (report.dimension === 'date') {
      const sum = key => report.rows.some(row => row[key] === null) ? null : checkedSum(report.rows.map(row => row[key]));
      const clicks = sum('clicks'), impressions = sum('impressions');
      const position = impressions > 0 && report.rows.every(row => row.impressions === 0 || row.position !== null) ? report.rows.reduce((value, row) => value + (row.position || 0) * row.impressions, 0) / impressions : null;
      const missingDays = (Date.parse(end) - Date.parse(start)) / DAY + 1 - report.rows.length;
      summary.insufficientMetricRows = report.rows.filter(row => row.clicks === null || row.impressions === null).length;
      const metricsComplete = summary.insufficientMetricRows === 0;
      headline = { scope: 'imported-date-rows-only', missingDays, metricsComplete,
        completePeriod: missingDays === 0 && metricsComplete && end < exportedOn, clicks, impressions, ctr: clicks !== null && impressions > 0 ? clicks / impressions : null, approximatePosition: Number.isFinite(position) ? position : null };
      continue;
    }
    if (!['page', 'query'].includes(report.dimension)) continue;
    const candidates = [];
    for (const row of report.rows) {
      const page = report.dimension === 'page' ? publicPage(row.value) : null;
      if (report.dimension === 'page' ? !page : likelyIdentifier(row.value)) { summary.withheldRows++; continue; }
      if (row.clicks === null || row.impressions === null || row.impressions === 0) { summary.insufficientMetricRows++; continue; }
      if (row.impressions < minImpressions) { summary.belowThresholdRows++; continue; }
      const score = scoreOpportunity(row);
      candidates.push({ target: page ? page.value : row.value.replace(/\s+/g, ' '), clicks: row.clicks, impressions: row.impressions, ctr: score.ctr, position: row.position, score: score.score, positionWeight: score.positionWeight, ...(page ? { contextHint: page.context } : {}), action: editorialAction(row, report.dimension) });
    }
    candidates.sort((a, b) => b.score - a.score || b.impressions - a.impressions || cmp(a.target, b.target));
    summary.eligibleRows = candidates.length;
    rankings[report.dimension === 'page' ? 'pages' : 'queries'] = candidates.slice(0, limit).map((row, index) => ({ rank: index + 1, ...row }));
  }
  if (!headline) warnings.push('No Date export was supplied, so site-wide search totals are unavailable.');
  if (headline?.missingDays) warnings.push('The Date export does not cover every declared day. Totals cover only the dates supplied.');
  if (headline && !headline.metricsComplete) warnings.push('Some Date rows lack clicks or impressions. Affected totals are unavailable.');
  if (end === exportedOn) warnings.push('The search period includes the export date. Figures for that day may be partial even when the report is read later.');
  if (!filters) warnings.push('Filter metadata was not supplied. Confirm matching filters in Google before comparing these exports.');
  return { revision: REVISION, asOf, property: PROPERTY, period: { start, end }, exportedOn, searchType, filters: filters ? likelyIdentifier(filters) ? '[withheld: possible identifier]' : boundedText(filters, 1200, 'Filter description') : null, minimumImpressions: minImpressions, sourceReports, headline, rankings, activity: activityReport(activity, { start, end }, asOf), methodology: { score: 'log10(1 + impressions) × (1 − clicks / impressions) × position weight', positionWeights: '1–3: 1; >3–20: 1.25; >20–50: 0.75; >50 or unknown: 0.5', interpretation: 'Editorial triage only. Weights are explicit heuristics, not measured CTR benchmarks, causal effects or predicted gains. Activity does not change search scores.', attribution: 'No query/page join, student identifiers, organic conversion rate or individual journey is constructed.', privacy: 'Raw rows, public plan IDs, event details and local filenames are omitted. No network requests or publication.' }, warnings };
}

const md = value => String(value ?? 'unavailable').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/[\\`*_\[\]{}()|#]/g, '\\$&').replace(/[\r\n\t]+/g, ' ');
const percentage = value => value === null ? 'unavailable' : `${(value * 100).toFixed(2)}%`;
export function renderMarkdown(report) {
  const lines = ['# DegreeSteps content opportunities', '', `As of ${report.asOf}. Search period: ${report.period.start}–${report.period.end}. Exported ${report.exportedOn}. Property: ${report.property}; search type: ${report.searchType}.`, '', `Filters: ${md(report.filters || 'not supplied')}. Minimum impressions: ${report.minimumImpressions}.`, '', '**Private editorial report. Scores prioritize review; they do not predict traffic, student outcomes or conversions.**', '', '## Search evidence', ''];
  if (report.headline) lines.push(`Imported Date rows: ${report.headline.clicks ?? 'unavailable'} clicks; ${report.headline.impressions ?? 'unavailable'} impressions; CTR ${percentage(report.headline.ctr)}. ${report.headline.missingDays ? 'Missing days in the export: ' + report.headline.missingDays + '.' : 'All declared dates are present.'} ${report.headline.completePeriod ? '' : 'Treat this period as incomplete.'}`, '');
  else lines.push('Site-wide totals are unavailable without a Date export.', '');
  for (const [key, title] of [['pages', 'Pages to review'], ['queries', 'Query topics to investigate']]) {
    lines.push(`## ${title}`, '');
    const items = report.rankings[key];
    if (!items.length) { lines.push('No eligible rows in the supplied exports.', ''); continue; }
    lines.push('| Rank | Target | Impressions | Clicks | CTR | Position | Score | Category hint |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |');
    for (const item of items) lines.push(`| ${item.rank} | ${md(item.target)} | ${item.impressions} | ${item.clicks} | ${percentage(item.ctr)} | ${item.position ?? 'unknown'} | ${item.score.toFixed(4)} | ${md(item.contextHint || 'unmapped')} |`);
    lines.push('');
    for (const item of items) lines.push(`${item.rank}. ${md(item.action)}`);
    lines.push('');
  }
  lines.push('## Aggregate student activity', '', 'Category counts apply to the category as a whole. They cannot be assigned to an individual page or query, and must not be divided by Search Console clicks.', '');
  const activity = report.activity;
  if (activity.status !== 'available') lines.push(activity.reason, '');
  else {
    lines.push(`Included complete UTC days: ${activity.includedPeriod.start}–${activity.includedPeriod.end}. ${activity.completeRequestedPeriod ? 'This covers the requested calendar dates.' : 'Activity covers only part of the requested period.'}`, '');
    if (!activity.contexts.length) lines.push('No events were recorded in the included export period. This does not establish that no student activity occurred.', '');
    else {
      lines.push('| Category | Event | Count |', '| --- | --- | ---: |');
      for (const group of activity.contexts) for (const [event, count] of Object.entries(group.counts)) lines.push(`| ${md(group.context)} | ${md(event)} | ${count} |`);
      lines.push('');
      if (activity.contexts.some(group => group.counts.assessment_unavailable || group.counts.save_failed)) lines.push('Recorded loading or save failures merit a separate reproduction check before acquisition changes. These events are not attributed to a search query or page.', '');
    }
  }
  lines.push('## Input coverage', '', '| Dimension | Imported rows | Withheld rows | Missing or zero metrics | Below threshold |', '| --- | ---: | ---: | ---: | ---: |');
  for (const source of report.sourceReports) lines.push(`| ${source.dimension} | ${source.rows} | ${source.withheldRows} | ${source.insufficientMetricRows} | ${source.belowThresholdRows} |`);
  lines.push('', '## Method and limits', '', `Score: ${report.methodology.score}. Position weights: ${report.methodology.positionWeights}.`, '', report.methodology.interpretation, '', report.methodology.attribution, '', report.methodology.privacy, '');
  for (const warning of [...report.warnings, ...(activity.warnings || [])]) lines.push(`- ${warning}`);
  return `${lines.join('\n')}\n`;
}

export const HELP = `DegreeSteps offline content opportunity report (Node.js 24).

Usage:
  node scripts/research-growth.mjs --gsc /private/Pages.csv --gsc /private/Queries.csv \\
    --gsc /private/Dates.csv --start 2026-11-01 --end 2026-11-26 \\
    --exported-on 2026-11-27 --search-type web --filters none \\
    [--events /private/growth-summary.json] [--out /private/opportunities.md]

Inputs:
  --gsc FILE          Repeat for separate Google CSV dimensions (at most one each).
  --start DATE        Declared Search Console period start, inclusive.
  --end DATE          Declared period end, inclusive.
  --exported-on DATE  Actual Google export date; do not infer it from file timestamps.
  --search-type TYPE  web (default), image, video, news, discover, google-news.
  --filters TEXT      Shared filter description; use "none" only if verified unfiltered.
  --events FILE       Optional JSON from /api/admin/growth-summary?days=1..90.
                     Supply its aggregate response, never a database or student export.
  --as-of DATE        Report date; defaults to the current UTC date. The last UTC day of
                     the activity export stays excluded on later report runs.
  --min-impressions N Minimum impressions for ranking (default 20).
  --limit N          Rows per ranking, 1..100 (default 20).
  --format FORMAT    markdown (default) or json.
  --out FILE         Create a NEW private file (0600); never overwrites. Default stdout.
  --help             Show this help without reading files.

Use CSVs with matching property, dates, search type and filters. Separate dimensions
are not additive and do not provide query-to-page attribution. Student counters are
independent event counts. This command makes no network requests and never changes
the site. Keep exports and reports outside the repository and public asset folders.
`;

export function parseArgs(argv) {
  const result = { gsc: [], searchType: 'web', filters: '', asOf: new Date().toISOString().slice(0, 10), minImpressions: 20, limit: 20, format: 'markdown' };
  const mapping = { '--gsc': 'gsc', '--start': 'start', '--end': 'end', '--exported-on': 'exportedOn', '--search-type': 'searchType', '--filters': 'filters', '--events': 'events', '--as-of': 'asOf', '--min-impressions': 'minImpressions', '--limit': 'limit', '--format': 'format', '--out': 'out' }, seen = new Set();
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === '--help') { result.help = true; continue; }
    const key = mapping[flag];
    if (!key) fail('Unknown option. Use --help for supported arguments.');
    if (!argv[index + 1] || argv[index + 1].startsWith('--')) fail(`Missing value for ${flag}.`);
    if (key !== 'gsc' && seen.has(key)) fail(`Option ${flag} was repeated.`);
    seen.add(key); const value = argv[++index];
    if (['minImpressions', 'limit'].includes(key)) { if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) fail(`Use a safe whole number for ${flag}.`); result[key] = Number(value); }
    else if (key === 'gsc') result.gsc.push(value);
    else result[key] = value;
  }
  if (result.help) return result;
  if (!result.gsc.length || result.gsc.length > 5 || !result.start || !result.end || !result.exportedOn) fail('Supply 1–5 --gsc files plus --start, --end and --exported-on. Use --help.');
  if (!['markdown', 'json'].includes(result.format)) fail('--format must be markdown or json.');
  for (const key of ['start', 'end', 'exportedOn', 'asOf']) day(result[key], key);
  if (result.start > result.end || result.end > result.exportedOn || result.exportedOn > result.asOf) fail('Dates must satisfy start <= end <= exported-on <= as-of.');
  if (!['web', 'image', 'video', 'news', 'discover', 'google-news'].includes(result.searchType)) fail('Choose a supported Search Console search type.');
  boundedText(result.filters, 1200, 'Filter description', true);
  if (result.minImpressions < 1 || result.limit < 1 || result.limit > 100) fail('Use a positive minimum impression count and a limit from 1 to 100.');
  const files = [...result.gsc, ...(result.events ? [result.events] : [])];
  for (const file of [...files, ...(result.out ? [result.out] : [])]) if (file.includes('://') || file.includes('\0')) fail('Use local file paths, not URLs.');
  if (new Set(result.gsc.map(path => resolve(path))).size !== result.gsc.length) fail('The same Search Console input file was supplied twice.');
  if (result.out && files.some(path => resolve(path) === resolve(result.out))) fail('The output cannot replace an input file.');
  return result;
}

async function readLocalText(path, maxBytes) {
  let handle;
  try {
    handle = await open(path, 'r');
    const info = await handle.stat();
    if (!info.isFile() || info.size > maxBytes) fail('An input is not a regular file or exceeds its size limit.');
    const chunks = []; let size = 0;
    while (true) {
      const buffer = Buffer.alloc(Math.min(65536, maxBytes + 1 - size));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      size += bytesRead; if (size > maxBytes) fail('An input exceeds its size limit.');
      chunks.push(buffer.subarray(0, bytesRead));
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)); } catch { fail('Inputs must contain valid UTF-8 text.'); }
  } catch (error) { if (error instanceof InputError) throw error; fail('An input file could not be read. Check the local paths and permissions.'); }
  finally { await handle?.close(); }
}
async function writePrivateNewFile(path, text) {
  let handle;
  try { handle = await open(path, 'wx', 0o600); await handle.writeFile(text, 'utf8'); }
  catch { fail('The output could not be created. Use a new filename in an existing private directory.'); }
  finally { await handle?.close(); }
}

/** I/O injection keeps regression tests synthetic and avoids temporary data files. */
export async function runCli(argv, io = {}) {
  const options = parseArgs(argv);
  if (options.help) return { text: HELP, outputPath: null, report: null };
  const read = io.read || readLocalText, write = io.write || writePrivateNewFile;
  const exports = [];
  for (const path of options.gsc) exports.push(parseSearchConsoleCsv(await read(path, MAX_CSV_BYTES), options));
  const activity = options.events ? parseGrowthSummary(await read(options.events, MAX_EVENT_BYTES)) : null;
  const report = buildGrowthReport({ ...options, exports, activity });
  const text = options.format === 'json' ? `${JSON.stringify(report, null, 2)}\n` : renderMarkdown(report);
  if (options.out) await write(options.out, text);
  return { text, outputPath: options.out || null, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { const result = await runCli(process.argv.slice(2)); if (result.outputPath) process.stderr.write('Saved private content opportunity report.\n'); else process.stdout.write(result.text); }
  catch (error) { process.stderr.write(`research-growth: ${error instanceof InputError ? error.message : 'The report could not be completed.'}\n`); process.exitCode = 1; }
}
