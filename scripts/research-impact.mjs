/** Read-only impact report over the existing intake index. No network, release or data writes.
 * Paths are declared touchpoints, not a claim that every use of a fact has been found.
 * Use research-intake.mjs check separately to audit the underlying source history.
 */
import {currentPlanSources, planReviewLeads} from './research-plan-dependencies.mjs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {day, digest, REPOSITORY, INTAKE_PATH} from './research-intake.mjs';

const unique = values => [...new Set(values.filter(Boolean))].sort();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const pacificDay = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const official = new Set(['university', 'provider', 'government', 'accreditor']);

// Some reviews attach a whole batch of captures. Only index URLs actually referenced
// in this finding's facts or editorial work, plus the original candidate URLs.
function evidenceIds(value) {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, nested]) =>
    /evidenceIds$/i.test(key) && Array.isArray(nested) ? nested : evidenceIds(nested));
}

function describe(finding, asOf, planSources) {
  const {id, section, review, reviewCurrent, requiresReverification} = finding;
  const {product, editorial, facts, release, verifiedOn, followUpOn} = review;
  const current = reviewCurrent === true && requiresReverification === false;
  const closed = current && ['no-action', 'superseded'].includes(review.status);
  const due = !closed && Boolean(followUpOn && day(followUpOn) <= asOf);
  const keys = new Set([...evidenceIds(facts), ...editorial.evidenceIds]);
  const sources = review.evidence.filter(item => keys.has(item.id));
  const primary = sources.filter(item => official.has(item.kind));
  const reviewed = current && verifiedOn && day(verifiedOn) <= asOf && primary.length > 0;
  const evidenceState = requiresReverification ? 'source-changed'
    : !reviewed ? 'unverified' : due ? 'recheck-due' : 'verified';
  const targets = unique([editorial.canonicalUrl, ...editorial.proposedUrls, ...editorial.publishedUrls]);
  // A past release remains evidence for its recorded URLs only. It cannot attest
  // another URL, a later draft or the continued accuracy of a published policy.
  const receipt = release?.environment === 'production' && release.verifiedOn &&
    day(release.verifiedOn) <= asOf && release.workflowRunUrl && release.commitSha &&
    release.receiptPaths?.length && editorial.status === 'published';
  const recorded = receipt ? unique(editorial.publishedUrls.filter(url => release.verifiedUrls.includes(url))) : [];
  const pending = targets.filter(url => !recorded.includes(url));
  const impact = Object.keys(facts).filter(key => key !== 'scope' &&
    Object.values(facts[key] ?? {}).some(value => value != null)).sort();
  const sourceUrls = unique([...finding.sourceUrls, ...sources.map(item => item.url)]);
  const planLeads = planReviewLeads(sourceUrls, planSources);
  return {
    id, section, priority: section?.match(/\bP[012]\b/i)?.[0].toUpperCase() ?? null,
    originUrls: unique(finding.origins.map(origin => origin.url)),
    triage: review.triage, status: review.status, closed, evidenceState, reviewCurrent: current,
    verifiedOn, reviewedOn: review.reviewedOn, effectiveOn: review.effectiveOn,
    followUpOn, due, impact, scope: facts.scope, summary: review.summary || finding.claim,
    sourceUrls, planLeads, candidatePlanUrls: unique(planLeads.flatMap(match => match.planUrls)),
    primarySourceUrls: unique(primary.map(item => item.url)),
    productStatus: product.status, productPaths: unique(product.paths),
    editorialStatus: editorial.status, canonicalUrl: editorial.canonicalUrl, title: editorial.title,
    studentUsefulness: editorial.studentUsefulness, searchIntent: editorial.searchIntent,
    editorialUrls: targets, relatedUrls: unique([...editorial.existingUrls, ...editorial.internalLinks])
      .filter(url => !targets.includes(url)),
    recordedProductionUrls: recorded, pendingUrls: pending,
    productionVerifiedOn: recorded.length ? release.verifiedOn : null,
    productionRunUrl: recorded.length ? release.workflowRunUrl : null
  };
}

function reverseIndex(rows, field) {
  const byTarget = new Map();
  for (const row of rows) for (const target of row[field]) {
    if (!byTarget.has(target)) byTarget.set(target, []);
    byTarget.get(target).push(row.id);
  }
  return [...byTarget].sort(([a], [b]) => compare(a, b))
    .map(([target, findingIds]) => ({target, findingIds: unique(findingIds)}));
}

// Urgent work on a previously published page comes first. Preserve each source
// decision when several findings feed one canonical page. A newer review of a
// different claim never clears the older claim's follow-up date or change flag.
function editorialQueue(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (row.closed || row.editorialStatus === 'not-needed') continue;
    if (!['BOTH', 'CONTENT'].includes(row.triage) && !row.editorialUrls.length) continue;
    const key = row.canonicalUrl ?? row.editorialUrls[0] ?? row.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const queue = [];
  for (const [key, work] of groups) {
    const gather = field => unique(work.flatMap(row => row[field]));
    const urls = gather('editorialUrls');
    const recorded = gather('recordedProductionUrls');
    const pending = gather('pendingUrls');
    const stale = work.some(row => row.recordedProductionUrls.length &&
      (row.due || row.evidenceState !== 'verified'));
    const staleBinding = work.some(row => row.evidenceState === 'source-changed');
    const blocked = work.some(row => ['watch', 'inbox', 'researching'].includes(row.status) ||
      row.triage === 'WATCH' || row.evidenceState === 'unverified' || row.editorialStatus === 'blocked' ||
      (row.triage === 'BOTH' && row.productStatus === 'blocked'));
    const due = work.some(row => row.due);
    const incompleteReceipt = work.some(row => row.editorialStatus === 'published' &&
      (!row.recordedProductionUrls.length || row.pendingUrls.length));
    if (!staleBinding && !blocked && !due && !incompleteReceipt &&
        work.every(row => row.editorialStatus === 'published')) continue;
    const priority = unique(work.map(row => row.priority))[0] ?? null;
    const impact = gather('impact');
    const action = staleBinding || due || blocked ? 'reverify'
      : incompleteReceipt ? 'check-release'
      : work.some(row => row.editorialStatus === 'review-ready') ? 'review'
      : work.some(row => row.editorialStatus === 'drafted') ? 'edit' : 'prepare';
    const reasons = [
      stale && 'published-page-needs-recheck', staleBinding && 'source-changed',
      due && 'follow-up-due', blocked && 'research-or-review-open',
      incompleteReceipt && 'production-evidence-incomplete',
      work.some(row => row.triage === 'BOTH') && 'product-and-content',
      ...impact
    ].filter(Boolean);
    queue.push({
      key, canonicalUrl: work.find(row => row.canonicalUrl)?.canonicalUrl ?? null,
      title: [...work].sort((a,b) => compare(b.reviewedOn ?? '', a.reviewedOn ?? ''))
        .find(row => row.title)?.title ?? null,
      action, reasons, priority, followUpOn: unique(work.map(row => row.followUpOn))[0] ?? null,
      publishedReviewDue: stale, findingIds: work.map(row => row.id), urls,
      pendingUrls: pending, recordedProductionUrls: recorded, productPaths: gather('productPaths'),
      evidenceStates: unique(work.map(row => row.evidenceState)),
      studentUsefulness: unique(work.map(row => row.studentUsefulness)),
      searchIntents: unique(work.map(row => row.searchIntent))
    });
  }
  // No estimated traffic or arbitrary numerical benefit scores. Use explicit
  // priority, then exposure, deadlines, student decisions and evidence state.
  const order = row => [
    row.priority ?? 'P1', Number(!row.publishedReviewDue),
    Number(!row.reasons.includes('follow-up-due')),
    Number(!row.reasons.some(reason => ['costs','transfer','equivalencies','aceRecommendations','assessments'].includes(reason))),
    Number(row.action === 'reverify'), row.followUpOn ?? '9999-12-31', row.key
  ];
  return queue.sort((a, b) => {
    const left = order(a), right = order(b);
    for (let i = 0; i < left.length; i++) {
      const difference = compare(left[i], right[i]);
      if (difference) return difference;
    }
    return 0;
  }).map((row, index) => ({rank: index + 1, ...row}));
}

export function buildResearchImpact(ledger, {asOf = pacificDay(), planSources = new Map()} = {}) {
  day(asOf);
  const {revision, ...core} = ledger;
  if (core.schemaVersion !== 1 || core.publicationAllowed !== false || core.repository !== REPOSITORY ||
      !Array.isArray(core.findings) || revision !== digest(core)) throw Error('Invalid or stale research intake index.');
  const findings = core.findings.map(row => describe(row, asOf, planSources)).sort((a, b) => compare(a.id, b.id));
  const dependencies = Object.fromEntries(['productPaths', 'editorialUrls', 'sourceUrls', 'relatedUrls', 'candidatePlanUrls']
    .map(field => [field, reverseIndex(findings, field)]));
  const editorialBacklog = editorialQueue(findings);
  const summary = {
    findings: findings.length, dueFindings: findings.filter(row => row.due).length,
    candidatePlans: dependencies.candidatePlanUrls.length,
    productPaths: dependencies.productPaths.length, editorialUrls: dependencies.editorialUrls.length,
    editorialBacklog: editorialBacklog.length,
    publishedGroupsDue: editorialBacklog.filter(row => row.publishedReviewDue).length
  };
  return {schemaVersion: 1, publicationAllowed: false, asOf, ledgerRevision: revision,
    summary, findings, dependencies, editorialBacklog};
}

async function main(args) {
  const options = {};
  let json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json') json = true;
    else if (args[i] === '--as-of') options.asOf = day(args[++i]);
    else throw Error('Usage: node scripts/research-impact.mjs [--json] [--as-of YYYY-MM-DD]');
  }
  const file = new URL('../' + INTAKE_PATH + '/findings.json', import.meta.url);
  options.planSources = await currentPlanSources();
  const report = buildResearchImpact(JSON.parse(await readFile(file, 'utf8')), options);
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('Research impact', report.asOf, report.summary);
    for (const row of report.editorialBacklog) {
      console.log(row.rank, row.action, row.followUpOn ?? 'undated', row.key, row.reasons.join(', '));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
