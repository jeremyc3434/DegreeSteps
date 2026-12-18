/**
 * Fast single-plan & all-published pre-build validator CLI (<2 seconds).
 *
 * Supports BOTH:
 *  - Raw pathway-kit program files (content/pathway-kits/<school>/programs/<slug>.json)
 *  - Compiled curriculum models (content/curricula/*.json or dist/data/publication-index.json)
 *
 * Usage:
 *   node scripts/validate-degree-plan.mjs <path/to/plan.json> [--allow-draft] [--json]
 *   node scripts/validate-degree-plan.mjs --slug <slug-or-route-id> [--allow-draft] [--json]
 *   node scripts/validate-degree-plan.mjs --all-published [--json]
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { isExcludedSchool, normalizeLevel, slugifySchool } from './build-school-transfer-maps.mjs';

export const VALID_LEVELS = new Set(['associate', 'bachelor', 'master', 'doctorate']);
export const VALID_CATEGORIES = new Set([
  'general',
  'general-education',
  'core',
  'major',
  'concentration',
  'elective',
  'electives',
  'capstone',
  'other'
]);

export const BANNED_AI_SLOP_PHRASES = [
  /\bdelve into\b/i,
  /\bembark on a journey\b/i,
  /\bin today['’]s fast-paced world\b/i,
  /\bunlock your potential\b/i,
  /\bnavigate the complexities\b/i,
  /\btapestry of\b/i,
  /\bgame-changer\b/i,
  /\bseamless journey\b/i,
  /\bcomprehensive guide to navigating\b/i
];

const PLACEHOLDER_RE = /\b(?:TODO_VERIFY|TBD_VERIFY|PLACEHOLDER_COURSE|FIXME_VERIFY)\b/;

function isValidHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeCode(code = '') {
  return String(code || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function findPlaceholders(value, path = '', hits = []) {
  if (typeof value === 'string') {
    if (PLACEHOLDER_RE.test(value)) {
      hits.push({ path: path || '$', snippet: value.slice(0, 120) });
    }
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => findPlaceholders(item, `${path}[${idx}]`, hits));
    return hits;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      findPlaceholders(v, path ? `${path}.${k}` : k, hits);
    }
  }
  return hits;
}

function extractOptionsFromReq(req) {
  const opts = [];
  if (Array.isArray(req.options)) {
    for (const o of req.options) {
      if (o && typeof o === 'object') opts.push(o);
    }
  }
  if (Array.isArray(req.optionRows)) {
    for (const row of req.optionRows) {
      if (row && typeof row === 'object' && row.inline && typeof row.inline === 'object') {
        opts.push(row.inline);
      }
    }
  }
  return opts;
}

function detectPrereqCycles(nodes) {
  // nodes: Map<id, string[]>
  const state = new Map(); // 0=unvisited, 1=visiting, 2=done
  const cycles = [];

  function dfs(node, trail) {
    state.set(node, 1);
    for (const dep of nodes.get(node) || []) {
      if (!nodes.has(dep)) continue;
      if (state.get(dep) === 1) {
        const start = trail.indexOf(dep);
        cycles.push([...trail.slice(start), dep]);
      } else if (!state.get(dep)) {
        dfs(dep, [...trail, dep]);
      }
    }
    state.set(node, 2);
  }

  for (const id of nodes.keys()) {
    if (!state.get(id)) dfs(id, [id]);
  }
  return cycles;
}

function buildTransferMapLookup(transferMap) {
  if (!transferMap || !Array.isArray(transferMap.equivalencies)) return null;
  const byExact = new Map();
  const byProviderCode = new Map();
  for (const eq of transferMap.equivalencies) {
    const prov = String(eq.provider || '').toLowerCase();
    const pCode = normalizeCode(eq.providerCode);
    const rCode = normalizeCode(eq.receivingCode || '');
    const exactKey = `${prov}|${pCode}|${rCode}`;
    byExact.set(exactKey, eq);
    const pcKey = `${prov}|${pCode}`;
    if (!byProviderCode.has(pcKey)) byProviderCode.set(pcKey, []);
    byProviderCode.get(pcKey).push(eq);
  }
  return { byExact, byProviderCode };
}

/**
 * Validate a single degree plan object (either raw pathway-kit-program or compiled model).
 */
export function validatePlanObject(plan, {
  docSources = [],
  transferMap = null,
  allowDraft = false,
  label = null
} = {}) {
  const errors = [];
  const warnings = [];
  const addError = (code, message, field = null) => errors.push({ code, message, ...(field ? { field } : {}) });
  const addWarning = (code, message, field = null) => warnings.push({ code, message, ...(field ? { field } : {}) });

  if (!plan || typeof plan !== 'object') {
    addError('invalid-object', 'Plan must be a non-null JSON object.');
    return { valid: false, label: label || 'unknown', errors, warnings, summary: null };
  }

  const isRawKitProgram = plan.kind === 'pathway-kit-program';
  const planId = label || plan.id || plan.slug || plan.title || 'unknown-plan';
  const schoolName = plan.schoolName || plan.school || '';
  const schoolSlug = plan.schoolSlug || (schoolName ? slugifySchool(schoolName) : '');

  // 1. Excluded school check
  if (isExcludedSchool(schoolName) || isExcludedSchool(schoolSlug) || isExcludedSchool(planId)) {
    addError('excluded-school', `School "${schoolName || schoolSlug}" is excluded from DegreeSteps.`, 'school');
  }

  // 2. Required schema fields & types
  if (typeof plan.title !== 'string' || !plan.title.trim()) {
    addError('missing-title', 'Plan requires a non-empty string "title".', 'title');
  }
  const normLevel = normalizeLevel(plan.level || '');
  if (!VALID_LEVELS.has(normLevel)) {
    addError('invalid-level', `Plan "level" must be one of associate, bachelor, master, doctorate (got "${plan.level}").`, 'level');
  }
  if (typeof plan.totalCredits !== 'number' || !Number.isFinite(plan.totalCredits) || plan.totalCredits <= 0) {
    addError('invalid-total-credits', `Plan "totalCredits" must be a positive number (got ${plan.totalCredits}).`, 'totalCredits');
  }
  if (!Array.isArray(plan.requirements) || plan.requirements.length === 0) {
    addError('missing-requirements', 'Plan requires a non-empty "requirements" array.', 'requirements');
  }

  // 3. Draft / TODO_VERIFY placeholder checks
  const placeholders = findPlaceholders(plan);
  if (placeholders.length > 0) {
    const fn = allowDraft ? addWarning : addError;
    const sample = placeholders.slice(0, 5).map((h) => h.path).join(', ');
    fn(
      'placeholder-found',
      `Found ${placeholders.length} TODO_VERIFY/placeholder marker(s) (e.g. ${sample}). Remove all placeholders before publishing.`,
      placeholders[0].path
    );
  }
  if (isRawKitProgram && plan.review?.status !== 'reviewed') {
    const fn = allowDraft ? addWarning : addError;
    fn('draft-status', `Program review.status is "${plan.review?.status || 'missing'}" (must be "reviewed" to publish).`, 'review.status');
  }

  // 4. Requirement-level checks, credit math, duplicates, prerequisites, transfer-map cross-check
  const reqs = Array.isArray(plan.requirements) ? plan.requirements : [];
  let sumCredits = 0;
  let institutionalOnlyCredits = 0;
  let transferableSlotCredits = 0;
  const seenReqIds = new Set();
  const seenReqCodes = new Set();
  const idOrCodeToId = new Map();
  const prereqGraph = new Map();
  const singlePartnerUsage = new Map(); // partnerKey -> reqId (for non-elective single-option double-counting detection)
  const mapLookup = buildTransferMapLookup(transferMap);

  for (let i = 0; i < reqs.length; i++) {
    const req = reqs[i];
    const reqPath = `requirements[${i}]`;
    if (!req || typeof req !== 'object') {
      addError('invalid-requirement', 'Requirement entry must be an object.', reqPath);
      continue;
    }
    if (typeof req.id !== 'string' || !req.id.trim()) {
      addError('missing-requirement-id', 'Requirement requires a non-empty string "id".', `${reqPath}.id`);
    } else if (seenReqIds.has(req.id)) {
      addError('duplicate-requirement-id', `Duplicate requirement id "${req.id}".`, `${reqPath}.id`);
    } else {
      seenReqIds.add(req.id);
      idOrCodeToId.set(req.id, req.id);
      prereqGraph.set(req.id, []);
    }

    if (typeof req.title !== 'string' || !req.title.trim()) {
      addError('missing-requirement-title', `Requirement "${req.id || i}" requires a non-empty "title".`, `${reqPath}.title`);
    }

    if (typeof req.credits !== 'number' || !Number.isFinite(req.credits) || req.credits < 0 || (isRawKitProgram && req.credits <= 0)) {
      addError('invalid-requirement-credits', `Requirement "${req.id || i}" credits must be a valid ${isRawKitProgram ? 'positive' : 'non-negative'} number (got ${req.credits}).`, `${reqPath}.credits`);
    } else {
      sumCredits += req.credits;
    }

    if (req.category && !VALID_CATEGORIES.has(req.category)) {
      addError('invalid-category', `Requirement "${req.id || i}" has unknown category "${req.category}".`, `${reqPath}.category`);
    }

    const normReqCode = normalizeCode(req.code || '');
    if (normReqCode) {
      if (seenReqCodes.has(normReqCode)) {
        addError('duplicate-course-code', `Duplicate course code "${normReqCode}" in requirements.`, `${reqPath}.code`);
      } else {
        seenReqCodes.add(normReqCode);
        if (req.id) idOrCodeToId.set(normReqCode, req.id);
      }
    }

    const options = extractOptionsFromReq(req);
    const nonUnivOptions = options.filter((o) => o.provider && o.provider !== 'University');
    const isInstOnly = Boolean(req.institutionalOnly) || (options.length > 0 && nonUnivOptions.length === 0 && !Array.isArray(req.optionRows?.filter((r) => typeof r === 'string')));
    if (Boolean(req.institutionalOnly)) {
      institutionalOnlyCredits += Number(req.credits) || 0;
    } else {
      transferableSlotCredits += Number(req.credits) || 0;
    }

    // Check duplicate option IDs (all plans) and duplicate partner courses (raw kit programs)
    const seenOptionIds = new Set();
    for (const opt of options) {
      if (opt.id) {
        if (seenOptionIds.has(opt.id)) {
          addError('duplicate-option-id', `Duplicate option id "${opt.id}" on requirement "${req.id || req.title}".`, `${reqPath}.options`);
        } else {
          seenOptionIds.add(opt.id);
        }
      }
    }
    const seenPartnerInReq = new Set();
    for (const opt of nonUnivOptions) {
      const pCode = normalizeCode(opt.code || '');
      if (!pCode) continue;
      const pKey = `${String(opt.provider).toLowerCase()}|${pCode}`;
      if (seenPartnerInReq.has(pKey)) {
        if (isRawKitProgram) {
          addError(
            'duplicate-partner-option',
            `Partner course ${opt.provider} ${pCode} is mapped more than once on requirement "${req.id || req.title}".`,
            `${reqPath}.options`
          );
        }
      } else {
        seenPartnerInReq.add(pKey);
      }

      // Cross-check against verified school transfer map if available
      if (mapLookup) {
        const exactKey = `${pKey}|${normReqCode}`;
        const exactMatch = mapLookup.byExact.get(exactKey);
        const byCourse = mapLookup.byProviderCode.get(pKey);
        if (!exactMatch && (!byCourse || (normReqCode && !byCourse.some((e) => !e.receivingCode)))) {
          addWarning(
            'transfer-map-unverified-equivalency',
            `Partner equivalency ${opt.provider} ${pCode} -> ${normReqCode || req.title} is not yet in ${transferMap.schoolSlug}'s verified transfer map.`,
            `${reqPath}.options`
          );
        } else if (exactMatch && typeof opt.credits === 'number' && exactMatch.credits !== opt.credits) {
          addWarning(
            'transfer-map-credit-diff',
            `Partner equivalency ${opt.provider} ${pCode} credits (${opt.credits}) differ from verified transfer map (${exactMatch.credits}).`,
            `${reqPath}.options`
          );
        }
      }
    }

    // Flag if two non-elective requirements rely EXCLUSIVELY on the exact same single partner course
    const isElective = req.category === 'elective' || req.category === 'electives';
    if (!isElective && nonUnivOptions.length === 1 && nonUnivOptions[0].code) {
      const only = nonUnivOptions[0];
      const pKey = `${String(only.provider).toLowerCase()}|${normalizeCode(only.code)}`;
      if (singlePartnerUsage.has(pKey)) {
        const otherReqId = singlePartnerUsage.get(pKey);
        const fn = isRawKitProgram ? addError : addWarning;
        fn(
          'duplicate-exclusive-partner-course',
          `Partner course ${only.provider} ${normalizeCode(only.code)} is the sole transfer option for both "${otherReqId}" and "${req.id}".`,
          `${reqPath}.options`
        );
      } else {
        singlePartnerUsage.set(pKey, req.id || reqPath);
      }
    }
  }

  // Exact credit math
  const totalCredits = Number(plan.totalCredits) || 0;
  if (totalCredits > 0 && Math.abs(sumCredits - totalCredits) > 1e-6) {
    addError(
      'credit-sum-mismatch',
      `Requirement credits sum to ${sumCredits}, which does not equal totalCredits (${totalCredits}).`,
      'totalCredits'
    );
  }

  // Transfer cap & residency floor compliance
  const policies = plan.policies || {};
  const externalMax = plan.externalMaxCredits ?? policies.externalMaxCredits ?? null;
  const instMin = plan.institutionMinCredits ?? policies.institutionMinCredits ?? null;

  if (typeof externalMax === 'number') {
    if (externalMax < 0 || externalMax > totalCredits) {
      addError('invalid-transfer-cap', `externalMaxCredits (${externalMax}) must be between 0 and totalCredits (${totalCredits}).`, 'externalMaxCredits');
    }
  }
  if (typeof instMin === 'number') {
    if (instMin < 0 || instMin > totalCredits) {
      addError('invalid-residency-min', `institutionMinCredits (${instMin}) must be between 0 and totalCredits (${totalCredits}).`, 'institutionMinCredits');
    }
  }
  if (institutionalOnlyCredits > totalCredits) {
    addError(
      'institutional-exceeds-total',
      `Institutional-only credits (${institutionalOnlyCredits}) exceed totalCredits (${totalCredits}).`,
      'requirements'
    );
  }

  // Explicit outside + university split check if present on plan
  const explicitOutside = plan.outsideCredits ?? plan.start?.outside ?? null;
  const explicitUniv = plan.universityCredits ?? plan.start?.university ?? null;
  if (typeof explicitOutside === 'number' && typeof explicitUniv === 'number') {
    if (Math.abs(explicitOutside + explicitUniv - totalCredits) > 1e-6) {
      addError(
        'split-math-mismatch',
        `outside (${explicitOutside}) + university (${explicitUniv}) = ${explicitOutside + explicitUniv}, expected totalCredits (${totalCredits}).`,
        'start'
      );
    }
    if (typeof externalMax === 'number' && explicitOutside > externalMax) {
      addError(
        'transfer-cap-exceeded',
        `Outside credits (${explicitOutside}) exceed externalMaxCredits (${externalMax}).`,
        'start.outside'
      );
    }
    if (typeof instMin === 'number' && explicitUniv < instMin) {
      addError(
        'residency-floor-violated',
        `University credits (${explicitUniv}) are below institutionMinCredits (${instMin}).`,
        'start.university'
      );
    }
  }

  // 5. Prerequisite consistency
  for (let i = 0; i < reqs.length; i++) {
    const req = reqs[i];
    if (!req || !Array.isArray(req.prerequisites) || !req.id) continue;
    const deps = [];
    for (const rawPr of req.prerequisites) {
      const ref = typeof rawPr === 'string' ? rawPr : (rawPr?.id || rawPr?.requirementId || rawPr?.code);
      if (!ref) continue;
      const targetId = idOrCodeToId.get(ref) || idOrCodeToId.get(normalizeCode(ref)) || null;
      if (targetId === req.id) {
        addError('self-prerequisite', `Requirement "${req.id}" lists itself as a prerequisite.`, `requirements[${i}].prerequisites`);
      } else if (targetId) {
        deps.push(targetId);
      } else {
        addWarning('external-prerequisite-ref', `Requirement "${req.id}" references prerequisite "${ref}" not found in plan requirements.`, `requirements[${i}].prerequisites`);
      }
    }
    prereqGraph.set(req.id, deps);
  }
  for (const cycle of detectPrereqCycles(prereqGraph)) {
    addError('prerequisite-cycle', `Circular prerequisite chain detected: ${cycle.join(' -> ')}.`, 'requirements');
  }

  // 6. Official catalog / transfer source URLs
  const allSources = [...(docSources || []), ...(plan.sources || [])];
  if (allSources.length === 0 && !plan.catalogUrl) {
    addError('missing-sources', 'Plan must declare at least one official catalog or transfer source URL.', 'sources');
  }
  if (plan.catalogUrl && !PLACEHOLDER_RE.test(String(plan.catalogUrl)) && !isValidHttpUrl(plan.catalogUrl)) {
    addError('invalid-catalog-url', `Invalid catalogUrl: "${plan.catalogUrl}".`, 'catalogUrl');
  }
  let validSourceUrlCount = 0;
  for (let i = 0; i < allSources.length; i++) {
    const s = allSources[i];
    if (!s || !s.url) continue;
    if (PLACEHOLDER_RE.test(String(s.url))) continue;
    if (!isValidHttpUrl(s.url)) {
      addError('invalid-source-url', `Source "${s.id || i}" has invalid URL: "${s.url}".`, `sources[${i}].url`);
    } else {
      validSourceUrlCount++;
    }
  }
  if (validSourceUrlCount === 0 && !(plan.catalogUrl && isValidHttpUrl(plan.catalogUrl))) {
    const fn = allowDraft ? addWarning : addError;
    fn('no-valid-source-url', 'Plan must contain at least one valid http(s) official catalog or transfer URL.', 'sources');
  }

  // 7. Copy quality & SEO checks
  const copyFields = [
    ['title', plan.title],
    ['rulesNotes', plan.rulesNotes],
    ['planCopy.seo.title', plan.planCopy?.seo?.title],
    ['planCopy.seo.metaDescription', plan.planCopy?.seo?.metaDescription]
  ];
  if (Array.isArray(plan.planCopy?.steps)) {
    plan.planCopy.steps.forEach((st, idx) => {
      copyFields.push([`planCopy.steps[${idx}].action`, st?.action]);
      copyFields.push([`planCopy.steps[${idx}].detailsCollapsed`, st?.detailsCollapsed]);
    });
  }
  for (const [field, text] of copyFields) {
    if (typeof text !== 'string' || !text) continue;
    for (const pattern of BANNED_AI_SLOP_PHRASES) {
      if (pattern.test(text)) {
        addError('banned-copy-phrase', `Copy in ${field} contains banned AI-slop phrase matching ${pattern}.`, field);
      }
    }
  }
  if (typeof plan.planCopy?.seo?.title === 'string' && plan.planCopy.seo.title.length > 75) {
    addError('seo-title-too-long', `SEO title is ${plan.planCopy.seo.title.length} chars (max 75).`, 'planCopy.seo.title');
  }
  if (typeof plan.planCopy?.seo?.metaDescription === 'string') {
    const len = plan.planCopy.seo.metaDescription.length;
    if (len < 40 || len > 165) {
      addError('seo-meta-length', `SEO metaDescription is ${len} chars (expected 40–165).`, 'planCopy.seo.metaDescription');
    }
  }

  return {
    valid: errors.length === 0,
    label: planId,
    schoolSlug: schoolSlug || null,
    level: normLevel,
    errors,
    warnings,
    summary: {
      totalCredits,
      sumCredits,
      requirementCount: reqs.length,
      institutionalOnlyCredits,
      transferableSlotCredits,
      externalMaxCredits: externalMax,
      institutionMinCredits: instMin,
      placeholderCount: placeholders.length
    }
  };
}

async function tryLoadTransferMap(rootDir, schoolSlug) {
  if (!schoolSlug) return null;
  const p = join(rootDir, 'content', 'transfer-maps', `${schoolSlug}.json`);
  if (!existsSync(p)) return null;
  return JSON.parse(await readFile(p, 'utf8'));
}

export async function validatePlanFile(filePath, {
  rootDir = resolve(import.meta.dirname, '..'),
  allowDraft = false
} = {}) {
  const abs = resolve(filePath);
  const raw = JSON.parse(await readFile(abs, 'utf8'));

  // Case 1: Compiled curriculum document with models[]
  if (Array.isArray(raw.models)) {
    const results = [];
    for (const m of raw.models) {
      const sSlug = slugifySchool(m.school || '');
      const tMap = await tryLoadTransferMap(rootDir, sSlug);
      results.push(validatePlanObject(m, {
        docSources: raw.sources || [],
        transferMap: tMap,
        allowDraft,
        label: m.id || abs
      }));
    }
    return results;
  }

  // Case 2: Raw pathway-kit-program JSON
  let schoolSlug = raw.schoolSlug || null;
  if (!schoolSlug) {
    const match = abs.match(/content\/pathway-kits\/([^/]+)\/programs\//);
    if (match) schoolSlug = match[1] === 'university-of-phoenix' ? 'phoenix' : match[1];
  }
  const tMap = await tryLoadTransferMap(rootDir, schoolSlug);
  return [validatePlanObject(raw, { transferMap: tMap, allowDraft, label: raw.slug || abs })];
}

export async function validateAllPublished({ rootDir = resolve(import.meta.dirname, '..') } = {}) {
  const pubIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'publication-index.json'), 'utf8'));
  const regIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'curriculum-registry.json'), 'utf8'));
  const regModels = Array.isArray(regIndex.models) ? regIndex.models : Object.values(regIndex.models || {});
  const regById = new Map(regModels.map((m) => [m.id, m]));

  const docCache = new Map();
  const mapCache = new Map();
  const results = [];

  for (const entry of pubIndex.plans || []) {
    const rm = regById.get(entry.modelId);
    if (!rm) {
      results.push({ valid: false, label: entry.modelId, errors: [{ code: 'missing-registry-entry', message: `Model ${entry.modelId} missing from curriculum-registry.json` }], warnings: [], summary: null });
      continue;
    }
    const direct = resolve(rootDir, rm.path);
    const docPath = existsSync(direct) ? direct : resolve(rootDir, 'dist', rm.path.replace(/^\//, ''));
    let doc = docCache.get(docPath);
    if (!doc) {
      doc = JSON.parse(await readFile(docPath, 'utf8'));
      docCache.set(docPath, doc);
    }
    const model = Array.isArray(doc.models) ? doc.models.find((m) => m.id === entry.modelId) : doc;
    const sSlug = slugifySchool(model?.school || '');
    let tMap = mapCache.get(sSlug);
    if (tMap === undefined) {
      tMap = await tryLoadTransferMap(rootDir, sSlug);
      mapCache.set(sSlug, tMap);
    }
    results.push(validatePlanObject(model, {
      docSources: doc.sources || [],
      transferMap: tMap,
      allowDraft: false,
      label: entry.modelId
    }));
  }
  return results;
}

async function resolveSlug(slug, rootDir) {
  const pubIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'publication-index.json'), 'utf8'));
  const regIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'curriculum-registry.json'), 'utf8'));
  const regModels = Array.isArray(regIndex.models) ? regIndex.models : Object.values(regIndex.models || {});
  const regById = new Map(regModels.map((m) => [m.id, m]));

  // 1. Match published plan by modelId or routeId
  for (const entry of pubIndex.plans || []) {
    if (entry.modelId === slug || (entry.routeIds || []).includes(slug)) {
      const rm = regById.get(entry.modelId);
      const direct = resolve(rootDir, rm.path);
      const docPath = existsSync(direct) ? direct : resolve(rootDir, 'dist', rm.path.replace(/^\//, ''));
      const doc = JSON.parse(await readFile(docPath, 'utf8'));
      const model = Array.isArray(doc.models) ? doc.models.find((m) => m.id === entry.modelId) : doc;
      const tMap = await tryLoadTransferMap(rootDir, slugifySchool(model?.school || ''));
      return [validatePlanObject(model, { docSources: doc.sources || [], transferMap: tMap, label: entry.modelId })];
    }
  }

  // 2. Match raw pathway-kit program file
  const kitsDir = join(rootDir, 'content', 'pathway-kits');
  if (existsSync(kitsDir)) {
    for (const schoolDir of await readdir(kitsDir)) {
      const pFile = join(kitsDir, schoolDir, 'programs', `${slug}.json`);
      if (existsSync(pFile)) return validatePlanFile(pFile, { rootDir });
    }
  }

  throw new Error(`Could not find published plan or pathway-kit program matching slug "${slug}".`);
}

function formatHumanReport(results, elapsedMs) {
  const passed = results.filter((r) => r.valid).length;
  const failed = results.length - passed;
  const lines = [
    `Validated ${results.length} plan(s) in ${elapsedMs}ms: ${passed} passed, ${failed} failed.`
  ];
  for (const r of results) {
    if (!r.valid) {
      lines.push(`\nFAIL ${r.label}`);
      for (const e of r.errors) {
        lines.push(`  ERROR [${e.code}]${e.field ? ' (' + e.field + ')' : ''}: ${e.message}`);
      }
      for (const w of r.warnings.slice(0, 5)) {
        lines.push(`  WARN  [${w.code}]${w.field ? ' (' + w.field + ')' : ''}: ${w.message}`);
      }
    } else if (results.length === 1) {
      lines.push(`PASS ${r.label} (${r.summary.totalCredits} cr, ${r.summary.requirementCount} reqs, ${r.warnings.length} warning(s))`);
      for (const w of r.warnings.slice(0, 10)) {
        lines.push(`  WARN  [${w.code}]${w.field ? ' (' + w.field + ')' : ''}: ${w.message}`);
      }
    }
  }
  return lines.join('\n');
}

function printHelp() {
  console.log(`Usage: node scripts/validate-degree-plan.mjs [options] [file.json]

Fast pre-build validator for DegreeSteps degree plans (<2s).

Options:
  <file.json>          Validate a pathway-kit program or compiled curriculum JSON file
  --slug <slug>        Validate a published plan (by modelId or routeId) or kit program slug
  --all-published      Validate all published plans in dist/data/publication-index.json
  --allow-draft        Treat TODO_VERIFY placeholders & draft review.status as warnings
  --json               Output machine-readable JSON
  --help, -h           Show this help message`);
}

export function parseArgs(argv) {
  const opts = { file: null, slug: null, allPublished: false, allowDraft: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all-published') opts.allPublished = true;
    else if (arg === '--allow-draft') opts.allowDraft = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--slug') opts.slug = argv[++i];
    else if (!arg.startsWith('-')) opts.file = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help || (!opts.file && !opts.slug && !opts.allPublished)) {
      printHelp();
    } else {
      const rootDir = resolve(import.meta.dirname, '..');
      const started = performance.now();
      let results;
      if (opts.allPublished) {
        results = await validateAllPublished({ rootDir });
      } else if (opts.slug) {
        results = await resolveSlug(opts.slug, rootDir);
      } else {
        results = await validatePlanFile(opts.file, { rootDir, allowDraft: opts.allowDraft });
      }
      const elapsedMs = Math.round(performance.now() - started);
      const failedCount = results.filter((r) => !r.valid).length;
      if (opts.json) {
        console.log(JSON.stringify({
          status: failedCount === 0 ? 'passed' : 'failed',
          elapsedMs,
          total: results.length,
          passed: results.length - failedCount,
          failed: failedCount,
          results
        }, null, 2));
      } else {
        console.log(formatHumanReport(results, elapsedMs));
      }
      if (failedCount > 0) process.exitCode = 1;
    }
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
