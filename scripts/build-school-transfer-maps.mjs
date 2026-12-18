/**
 * Deterministic extractor for reusable school-level transfer maps.
 *
 * Reads ONLY verified published plans (dist/data/publication-index.json ->
 * dist/data/curriculum-registry.json -> compiled curriculum models) plus
 * verified pathway-kit metadata (content/pathway-kits/<school>/{school,equivalencies}.json).
 * Never fabricates course codes, equivalencies, tuition rates, or transfer caps.
 *
 * Usage:
 *   node scripts/build-school-transfer-maps.mjs [--check] [--school <slug>] [--help]
 */
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const EXCLUDED_SCHOOL_PATTERNS = [
  /lone[\s_-]*star/i,
  /unh[\s_-]*cps/i,
  /granite[\s_-]*state/i
];

const SCHOOL_NAME_TO_SLUG = {
  'American Public University': 'apus',
  'Columbia Southern University': 'columbia-southern',
  'Excelsior University': 'excelsior',
  'Liberty University': 'liberty',
  'Purdue University Global': 'purdue-global',
  'Southern New Hampshire University': 'snhu',
  'Thomas Edison State University': 'tesu',
  'University of Arizona Global Campus': 'uagc',
  'University of Maine at Presque Isle': 'umpi',
  'University of Maryland Global Campus': 'umgc',
  'University of Phoenix': 'phoenix',
  'Walden University': 'walden-university',
  'Western Governors University': 'wgu'
};

export function isExcludedSchool(value = '') {
  const text = String(value || '');
  return EXCLUDED_SCHOOL_PATTERNS.some((re) => re.test(text));
}

export function slugifySchool(name = '') {
  if (SCHOOL_NAME_TO_SLUG[name]) return SCHOOL_NAME_TO_SLUG[name];
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function stableJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function isGenEdCategory(category = '') {
  return category === 'general' || category === 'general-education';
}

export function normalizeLevel(level = '') {
  const raw = String(level || '').trim().toLowerCase();
  if (raw.startsWith('assoc')) return 'associate';
  if (raw.startsWith('bach')) return 'bachelor';
  if (raw.startsWith('mast')) return 'master';
  if (raw.startsWith('doct')) return 'doctorate';
  return raw || 'unknown';
}

function normalizeCode(code = '') {
  return String(code || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function resolveKitDir(rootDir, schoolSlug) {
  const direct = join(rootDir, 'content', 'pathway-kits', schoolSlug);
  if (existsSync(join(direct, 'school.json'))) return direct;
  if (schoolSlug === 'phoenix') {
    const alt = join(rootDir, 'content', 'pathway-kits', 'university-of-phoenix');
    if (existsSync(join(alt, 'school.json'))) return alt;
  }
  return null;
}

async function readJsonIfExists(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function modeNumber(values) {
  const counts = new Map();
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  let best = null;
  let bestCount = -1;
  for (const [val, count] of [...counts.entries()].sort((a, b) => a[0] - b[0])) {
    if (count > bestCount) {
      best = val;
      bestCount = count;
    }
  }
  return best;
}

function resolveModelDocPath(rootDir, regPath) {
  const direct = resolve(rootDir, regPath);
  if (existsSync(direct)) return direct;
  const underDist = resolve(rootDir, 'dist', regPath.replace(/^\//, ''));
  if (existsSync(underDist)) return underDist;
  throw new Error(`Cannot locate compiled curriculum document for registry path: ${regPath}`);
}

export async function extractSchoolTransferMaps({ rootDir = resolve(import.meta.dirname, '..'), schoolFilter = null } = {}) {
  const pubIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'publication-index.json'), 'utf8'));
  const regIndex = JSON.parse(await readFile(join(rootDir, 'dist', 'data', 'curriculum-registry.json'), 'utf8'));
  const regModels = Array.isArray(regIndex.models) ? regIndex.models : Object.values(regIndex.models || {});
  const regById = new Map(regModels.map((m) => [m.id, m]));

  const docCache = new Map();
  const schoolGroups = new Map();

  for (const entry of pubIndex.plans || []) {
    const regModel = regById.get(entry.modelId);
    if (!regModel) continue;
    const docPath = resolveModelDocPath(rootDir, regModel.path);
    let doc = docCache.get(docPath);
    if (!doc) {
      doc = JSON.parse(await readFile(docPath, 'utf8'));
      docCache.set(docPath, doc);
    }
    const model = Array.isArray(doc.models)
      ? doc.models.find((m) => m.id === entry.modelId)
      : doc;
    if (!model) continue;

    const schoolName = model.school || regModel.school || '';
    const schoolSlug = slugifySchool(schoolName);
    if (isExcludedSchool(schoolName) || isExcludedSchool(schoolSlug)) continue;
    if (schoolFilter && schoolSlug !== schoolFilter) continue;

    if (!schoolGroups.has(schoolSlug)) {
      schoolGroups.set(schoolSlug, { schoolSlug, schoolName, plans: [] });
    }
    schoolGroups.get(schoolSlug).plans.push({ entry, regModel, doc, model });
  }

  const maps = new Map();

  for (const [schoolSlug, group] of [...schoolGroups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const kitDir = resolveKitDir(rootDir, schoolSlug);
    const schoolKit = await readJsonIfExists(kitDir ? join(kitDir, 'school.json') : null);
    const equivKit = await readJsonIfExists(kitDir ? join(kitDir, 'equivalencies.json') : null);

    // Index pathway-kit equivalencies by provider + code + receivingCode for provenance linkage
    const kitEquivIndex = new Map();
    for (const row of equivKit?.equivalencies || []) {
      const key = `${(row.provider || '').toLowerCase()}|${normalizeCode(row.code)}|${normalizeCode(row.receivingCode)}`;
      if (!kitEquivIndex.has(key)) kitEquivIndex.set(key, row.id);
    }

    const publishedPlans = [];
    const byLevel = new Map();
    const pricingMap = new Map();
    const urlsMap = new Map();
    const genEdByLevel = new Map();
    const equivMap = new Map();
    const checkedDates = [];

    if (schoolKit?.checkedOn) checkedDates.push(schoolKit.checkedOn);
    for (const s of schoolKit?.sources || []) {
      if (s.url && /^https?:\/\//i.test(s.url)) {
        const prev = urlsMap.get(s.url);
        if (!prev || (s.checked && (!prev.checked || s.checked > prev.checked))) {
          urlsMap.set(s.url, {
            url: s.url,
            title: s.title || s.id || '',
            checked: s.checked || null,
            roles: Array.isArray(s.roles) ? [...s.roles].sort() : []
          });
        }
      }
    }

    const sortedPlans = [...group.plans].sort((a, b) => a.model.id.localeCompare(b.model.id));

    for (const { entry, doc, model } of sortedPlans) {
      const checkedOn = model.paceCheckedOn || doc.checkedOn || entry.checkedOn || null;
      if (checkedOn) checkedDates.push(checkedOn);

      publishedPlans.push({
        modelId: model.id,
        routeIds: [...(entry.routeIds || model.routeIds || [])].sort(),
        title: model.title,
        level: normalizeLevel(model.level || entry.level),
        totalCredits: model.totalCredits,
        externalMaxCredits: model.externalMaxCredits ?? null,
        alternativeMaxCredits: model.alternativeMaxCredits ?? null,
        institutionMinCredits: model.institutionMinCredits ?? null,
        catalog: model.catalog || model.catalogYear || null,
        checkedOn
      });

      const lvl = normalizeLevel(model.level || entry.level);
      if (!byLevel.has(lvl)) byLevel.set(lvl, []);
      byLevel.get(lvl).push(model);

      // Pricing
      if (model.pricing && typeof model.pricing === 'object') {
        const pKey = JSON.stringify([
          model.pricing.model || null,
          model.pricing.amount ?? null,
          model.pricing.period || null,
          model.pricing.currency || 'USD',
          model.pricing.regionalRate || null,
          model.pricing.sourceUrl || null
        ]);
        if (!pricingMap.has(pKey)) {
          pricingMap.set(pKey, {
            model: model.pricing.model || null,
            amount: model.pricing.amount ?? null,
            period: model.pricing.period || null,
            currency: model.pricing.currency || 'USD',
            regionalRate: model.pricing.regionalRate || null,
            sourceUrl: model.pricing.sourceUrl || null,
            checkedOn: model.pricing.checkedOn || null,
            assumptions: model.pricing.assumptions || null,
            levels: new Set([lvl])
          });
        } else {
          pricingMap.get(pKey).levels.add(lvl);
        }
      }

      // Official URLs from compiled doc + model sources
      for (const s of [...(doc.sources || []), ...(model.sources || [])]) {
        if (s?.url && /^https?:\/\//i.test(s.url)) {
          const prev = urlsMap.get(s.url);
          if (!prev || (s.checked && (!prev.checked || s.checked > prev.checked))) {
            urlsMap.set(s.url, {
              url: s.url,
              title: s.title || s.id || '',
              checked: s.checked || null,
              roles: Array.isArray(s.roles) ? [...s.roles].sort() : []
            });
          }
        }
      }

      // Requirements -> Gen Ed templates + verified transfer equivalencies
      if (!genEdByLevel.has(lvl)) genEdByLevel.set(lvl, new Map());
      const lvlGenEd = genEdByLevel.get(lvl);

      for (const req of model.requirements || []) {
        const receivingCode = normalizeCode(req.code || '');
        const receivingTitle = String(req.title || '').trim();
        const reqCredits = Number(req.credits) || 0;

        // Collect verified non-University provider options
        const partnerOptionKeys = [];
        for (const opt of req.options || []) {
          if (!opt || !opt.provider || opt.provider === 'University') continue;
          const pCode = normalizeCode(opt.code || '');
          const pTitle = String(opt.title || '').trim();
          const eqKey = `${opt.provider}|${pCode}|${receivingCode || receivingTitle}`;
          partnerOptionKeys.push({
            provider: opt.provider,
            code: pCode,
            title: pTitle,
            credits: Number(opt.credits) || reqCredits,
            evidence: opt.evidence || 'published'
          });

          if (!equivMap.has(eqKey)) {
            const kitLookupKey = `${opt.provider.toLowerCase()}|${pCode}|${receivingCode}`;
            equivMap.set(eqKey, {
              provider: opt.provider,
              providerCode: pCode,
              providerTitle: pTitle,
              credits: Number(opt.credits) || reqCredits,
              receivingCode: receivingCode || null,
              receivingTitle,
              evidence: opt.evidence || 'published',
              creditOrigin: opt.creditOrigin || 'alternative',
              url: opt.url && /^https?:\/\//i.test(opt.url) ? opt.url : null,
              kitEquivalencyId: kitEquivIndex.get(kitLookupKey) || null,
              sourcePlans: new Set([model.id])
            });
          } else {
            const existing = equivMap.get(eqKey);
            existing.sourcePlans.add(model.id);
            if (!existing.url && opt.url && /^https?:\/\//i.test(opt.url)) existing.url = opt.url;
          }
        }

        if (isGenEdCategory(req.category)) {
          const geKey = receivingCode || `TITLE:${receivingTitle.toLowerCase()}`;
          if (!lvlGenEd.has(geKey)) {
            lvlGenEd.set(geKey, {
              code: receivingCode || null,
              title: receivingTitle,
              credits: reqCredits,
              category: req.category,
              upper: Boolean(req.upper),
              institutionalOnly: Boolean(req.institutionalOnly),
              planCount: 0,
              sourcePlans: new Set(),
              providerOptions: new Map()
            });
          }
          const slot = lvlGenEd.get(geKey);
          if (!slot.sourcePlans.has(model.id)) {
            slot.sourcePlans.add(model.id);
            slot.planCount++;
          }
          for (const po of partnerOptionKeys) {
            const poKey = `${po.provider}|${po.code}`;
            if (!slot.providerOptions.has(poKey)) slot.providerOptions.set(poKey, po);
          }
        }
      }
    }

    // Build per-level policies
    const policiesByLevel = {};
    for (const [lvl, models] of [...byLevel.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const totalCredits = modeNumber(models.map((m) => m.totalCredits));
      const externalMaxCredits = modeNumber(models.map((m) => m.externalMaxCredits));
      const alternativeMaxCredits = modeNumber(models.map((m) => m.alternativeMaxCredits));
      const institutionMinCredits = modeNumber(models.map((m) => m.institutionMinCredits));
      const majorInstitutionFraction = modeNumber(models.map((m) => m.majorInstitutionFraction));
      policiesByLevel[lvl] = {
        planCount: models.length,
        totalCredits,
        externalMaxCredits,
        alternativeMaxCredits,
        institutionMinCredits,
        majorInstitutionFraction
      };
    }

    // Build Gen Ed templates per level
    const generalEducationTemplates = {};
    let genEdCourseCount = 0;
    for (const [lvl, geMap] of [...genEdByLevel.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const totalPlansAtLevel = byLevel.get(lvl)?.length || 1;
      const items = [...geMap.values()]
        .map((slot) => ({
          code: slot.code,
          title: slot.title,
          credits: slot.credits,
          category: slot.category,
          upper: slot.upper,
          institutionalOnly: slot.institutionalOnly,
          planCount: slot.planCount,
          coverageRatio: Math.round((slot.planCount / totalPlansAtLevel) * 100) / 100,
          sourcePlans: [...slot.sourcePlans].sort(),
          verifiedOptions: [...slot.providerOptions.values()].sort((a, b) =>
            a.provider.localeCompare(b.provider) || a.code.localeCompare(b.code)
          )
        }))
        .sort((a, b) =>
          b.planCount - a.planCount ||
          (a.code || a.title).localeCompare(b.code || b.title)
        );
      genEdCourseCount += items.length;
      generalEducationTemplates[lvl] = items;
    }

    // Finalize equivalencies
    const equivalencies = [...equivMap.values()]
      .map((eq) => ({
        provider: eq.provider,
        providerCode: eq.providerCode,
        providerTitle: eq.providerTitle,
        credits: eq.credits,
        receivingCode: eq.receivingCode,
        receivingTitle: eq.receivingTitle,
        evidence: eq.evidence,
        creditOrigin: eq.creditOrigin,
        url: eq.url,
        kitEquivalencyId: eq.kitEquivalencyId,
        sourcePlans: [...eq.sourcePlans].sort()
      }))
      .sort((a, b) =>
        a.provider.localeCompare(b.provider) ||
        a.providerCode.localeCompare(b.providerCode) ||
        (a.receivingCode || a.receivingTitle).localeCompare(b.receivingCode || b.receivingTitle)
      );

    const providerCounts = {};
    for (const eq of equivalencies) {
      providerCounts[eq.provider] = (providerCounts[eq.provider] || 0) + 1;
    }

    const pricing = [...pricingMap.values()]
      .map((p) => ({ ...p, levels: [...p.levels].sort() }))
      .sort((a, b) => (a.levels[0] || '').localeCompare(b.levels[0] || '') || (a.amount ?? 0) - (b.amount ?? 0));

    const officialUrls = [...urlsMap.values()]
      .sort((a, b) => a.url.localeCompare(b.url));

    const latestCheckedOn = checkedDates.filter(Boolean).sort().at(-1) || null;

    maps.set(schoolSlug, {
      kind: 'school-transfer-map',
      version: 1,
      schoolSlug,
      schoolName: group.schoolName,
      creditSystem: schoolKit?.creditSystem || sortedPlans[0]?.model.creditSystem || 'semester',
      latestCheckedOn,
      pathwayKitDir: kitDir ? `content/pathway-kits/${kitDir.split('/').at(-1)}` : null,
      stats: {
        publishedPlanCount: publishedPlans.length,
        equivalencyCount: equivalencies.length,
        genEdCourseCount,
        providers: providerCounts
      },
      policiesByLevel,
      pricing,
      officialUrls,
      generalEducationTemplates,
      equivalencies,
      publishedPlans
    });
  }

  const index = {
    kind: 'school-transfer-map-index',
    version: 1,
    totalSchools: maps.size,
    totalPublishedPlans: [...maps.values()].reduce((s, m) => s + m.stats.publishedPlanCount, 0),
    totalEquivalencies: [...maps.values()].reduce((s, m) => s + m.stats.equivalencyCount, 0),
    schools: [...maps.values()].map((m) => ({
      schoolSlug: m.schoolSlug,
      schoolName: m.schoolName,
      creditSystem: m.creditSystem,
      latestCheckedOn: m.latestCheckedOn,
      pathwayKitDir: m.pathwayKitDir,
      publishedPlanCount: m.stats.publishedPlanCount,
      equivalencyCount: m.stats.equivalencyCount,
      genEdCourseCount: m.stats.genEdCourseCount,
      levels: Object.keys(m.policiesByLevel).sort(),
      policiesByLevel: m.policiesByLevel,
      providers: m.stats.providers,
      file: `content/transfer-maps/${m.schoolSlug}.json`
    }))
  };

  return { index, maps };
}

export async function buildSchoolTransferMaps({
  rootDir = resolve(import.meta.dirname, '..'),
  outDir = join(rootDir, 'content', 'transfer-maps'),
  check = false,
  schoolFilter = null
} = {}) {
  const { index, maps } = await extractSchoolTransferMaps({ rootDir, schoolFilter });
  const drifted = [];
  const written = [];

  if (!check) {
    await mkdir(outDir, { recursive: true });
  }

  const targets = [];
  if (!schoolFilter) {
    targets.push([join(outDir, 'index.json'), stableJson(index)]);
  }
  for (const [slug, data] of maps.entries()) {
    targets.push([join(outDir, `${slug}.json`), stableJson(data)]);
  }

  for (const [filePath, expected] of targets) {
    if (check) {
      let current = null;
      try {
        current = await readFile(filePath, 'utf8');
      } catch {
        current = null;
      }
      if (current !== expected) drifted.push(filePath);
    } else {
      await writeFile(filePath, expected, 'utf8');
      written.push(filePath);
    }
  }

  // In full check mode, ensure no stale school JSON files remain
  if (check && !schoolFilter && existsSync(outDir)) {
    const expectedFiles = new Set(['index.json', ...[...maps.keys()].map((s) => `${s}.json`)]);
    for (const f of await readdir(outDir)) {
      if (f.endsWith('.json') && !expectedFiles.has(f)) {
        drifted.push(join(outDir, f));
      }
    }
  }

  return { index, maps, written, drifted };
}

function printHelp() {
  console.log(`Usage: node scripts/build-school-transfer-maps.mjs [options]

Extract deterministic, verified school-level transfer maps from published DegreeSteps plans
into content/transfer-maps/<school>.json and content/transfer-maps/index.json.

Options:
  --check            Verify files on disk match extracted output without writing
  --school <slug>    Extract or check only one school (e.g. snhu, umgc, wgu)
  --help, -h         Show this help message`);
}

export function parseArgs(argv) {
  let check = false;
  let schoolFilter = null;
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') check = true;
    else if (arg === '--help' || arg === '-h') help = true;
    else if (arg === '--school') {
      schoolFilter = argv[++i];
      if (!schoolFilter) throw new Error('--school requires a slug argument');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { check, schoolFilter, help };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { check, schoolFilter, help } = parseArgs(process.argv.slice(2));
    if (help) {
      printHelp();
    } else {
      const result = await buildSchoolTransferMaps({ check, schoolFilter });
      if (check) {
        if (result.drifted.length) {
          console.error('School transfer maps are out of date. Run: node scripts/build-school-transfer-maps.mjs');
          for (const f of result.drifted) console.error('  drift:', f);
          process.exitCode = 1;
        } else {
          console.log(JSON.stringify({
            status: 'ok',
            mode: 'check',
            schools: result.index.totalSchools,
            publishedPlans: result.index.totalPublishedPlans,
            equivalencies: result.index.totalEquivalencies
          }));
        }
      } else {
        console.log(JSON.stringify({
          status: 'ok',
          mode: 'write',
          writtenFiles: result.written.length,
          schools: result.index.totalSchools,
          publishedPlans: result.index.totalPublishedPlans,
          equivalencies: result.index.totalEquivalencies
        }));
      }
    }
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
