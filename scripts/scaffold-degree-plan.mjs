/**
 * Fast degree plan scaffolder & school transfer-map inspector CLI.
 *
 * Uses verified school transfer maps in content/transfer-maps/<school>.json to:
 *  - List all schools with verified transfer maps (--list-schools)
 *  - Inspect one school's verified policies, pricing, Gen Ed block, and equivalencies (--inspect-school <slug>)
 *  - Scaffold a ready-to-edit pathway-kit-program JSON (--school <slug> --degree "<title>" --slug <slug>)
 *  - Batch-scaffold multiple plans from a JSON spec (--from-json <spec.json>)
 *
 * Never fabricates major courses or unverified equivalencies: all unverified fields are
 * explicitly marked with TODO_VERIFY so nothing can be accidentally published unverified.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isExcludedSchool, normalizeLevel } from './build-school-transfer-maps.mjs';

const DEFAULT_CREDITS_BY_LEVEL = {
  associate: { total: 60, major: 18 },
  bachelor: { total: 120, major: 36 },
  master: { total: 36, major: 30 },
  doctorate: { total: 60, major: 48 }
};

export function slugify(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export async function loadTransferMapIndex(rootDir = resolve(import.meta.dirname, '..')) {
  const indexPath = join(rootDir, 'content', 'transfer-maps', 'index.json');
  if (!existsSync(indexPath)) {
    throw new Error('Transfer maps not built yet. Run: node scripts/build-school-transfer-maps.mjs');
  }
  return JSON.parse(await readFile(indexPath, 'utf8'));
}

export async function loadSchoolTransferMap(schoolSlug, rootDir = resolve(import.meta.dirname, '..')) {
  if (isExcludedSchool(schoolSlug)) {
    throw new Error(`School "${schoolSlug}" is excluded from DegreeSteps and cannot be scaffolded.`);
  }
  const mapPath = join(rootDir, 'content', 'transfer-maps', `${schoolSlug}.json`);
  if (!existsSync(mapPath)) {
    throw new Error(`No verified transfer map found for school "${schoolSlug}". Run --list-schools to see available schools.`);
  }
  return JSON.parse(await readFile(mapPath, 'utf8'));
}

export function formatSchoolList(index) {
  const lines = [
    `Verified School Transfer Maps (${index.totalSchools} schools, ${index.totalPublishedPlans} published plans, ${index.totalEquivalencies} equivalencies)`,
    '',
    'SLUG'.padEnd(20) + 'PLANS'.padStart(6) + 'EQUIVS'.padStart(8) + '  LEVELS'.padEnd(24) + 'SCHOOL'
  ];
  for (const s of index.schools) {
    lines.push(
      s.schoolSlug.padEnd(20) +
      String(s.publishedPlanCount).padStart(6) +
      String(s.equivalencyCount).padStart(8) +
      ('  ' + s.levels.join(', ')).padEnd(24) +
      s.schoolName
    );
  }
  return lines.join('\n');
}

export function formatSchoolInspection(map, { level = null, provider = null, limit = 15 } = {}) {
  const normLevel = level ? normalizeLevel(level) : null;
  const lines = [
    `=== ${map.schoolName} (${map.schoolSlug}) ===`,
    `Credit system: ${map.creditSystem} | Latest checked: ${map.latestCheckedOn || 'n/a'} | Pathway kit: ${map.pathwayKitDir || 'standalone'}`,
    `Published plans: ${map.stats.publishedPlanCount} | Verified equivalencies: ${map.stats.equivalencyCount} | Gen Ed templates: ${map.stats.genEdCourseCount}`,
    ''
  ];

  lines.push('Policies by level:');
  for (const [lvl, pol] of Object.entries(map.policiesByLevel)) {
    if (normLevel && lvl !== normLevel) continue;
    lines.push(
      `  - ${lvl}: ${pol.totalCredits ?? '?'} credits | max outside: ${pol.externalMaxCredits ?? '?'} | min residency: ${pol.institutionMinCredits ?? '?'} | alt cap: ${pol.alternativeMaxCredits ?? 'none'} (${pol.planCount} plans)`
    );
  }

  if (map.pricing.length) {
    lines.push('', 'Verified pricing:');
    for (const p of map.pricing.slice(0, 5)) {
      lines.push(`  - [${p.levels.join(', ')}] $${p.amount} ${p.model || ''} (${p.period || ''}) checked ${p.checkedOn || 'n/a'}`);
    }
  }

  const provEntries = Object.entries(map.stats.providers || {}).sort((a, b) => b[1] - a[1]);
  if (provEntries.length) {
    lines.push('', 'Verified providers: ' + provEntries.map(([k, v]) => `${k} (${v})`).join(', '));
  }

  const targetLevels = normLevel ? [normLevel] : Object.keys(map.generalEducationTemplates);
  for (const lvl of targetLevels) {
    const ge = map.generalEducationTemplates[lvl] || [];
    if (!ge.length) continue;
    lines.push('', `Top Gen Ed templates (${lvl}, showing up to ${limit} of ${ge.length}):`);
    for (const item of ge.slice(0, limit)) {
      const opts = item.verifiedOptions.slice(0, 3).map((o) => `${o.provider}:${o.code}`).join(', ');
      lines.push(
        `  - ${(item.code || 'SLOT').padEnd(10)} ${String(item.credits).padStart(2)}cr | ${item.title.slice(0, 42).padEnd(42)} | ${Math.round(item.coverageRatio * 100)}% of plans${opts ? ' | ' + opts : ''}`
      );
    }
  }

  let equivs = map.equivalencies;
  if (provider) {
    const needle = provider.toLowerCase();
    equivs = equivs.filter((e) => e.provider.toLowerCase().includes(needle));
  }
  if (equivs.length) {
    lines.push('', `Verified transfer equivalencies (showing up to ${limit} of ${equivs.length}${provider ? ' for ' + provider : ''}):`);
    for (const eq of equivs.slice(0, limit)) {
      lines.push(
        `  - ${eq.provider.padEnd(14)} ${eq.providerCode.padEnd(12)} (${eq.credits}cr) -> ${(eq.receivingCode || 'GEN').padEnd(10)} ${eq.receivingTitle.slice(0, 38)} [${eq.sourcePlans.length} plan(s)]`
      );
    }
  }

  return lines.join('\n');
}

/**
 * Build concise, action-first, SEO-friendly step copy (short, professional, collapsed details).
 */
function buildConcisePlanCopy(schoolName, degreeTitle, level, totalCredits, maxOutside, minResidency) {
  const shortTitle = `${schoolName} ${degreeTitle} Transfer Plan`.slice(0, 72);
  const transferPart = maxOutside != null ? `Transfer up to ${maxOutside} credits` : 'Maximize approved transfer credit';
  const residencyPart = minResidency != null ? `finish ${minResidency}+ credits at ${schoolName}` : `finish remaining credits at ${schoolName}`;
  const metaDescription = `${transferPart} toward the ${totalCredits}-credit ${degreeTitle} and ${residencyPart}.`.slice(0, 160);

  return {
    seo: {
      title: shortTitle,
      metaDescription
    },
    steps: [
      {
        step: 1,
        action: 'Complete approved outside transfer courses first.',
        detailsCollapsed: `Prioritize verified General Education and lower-division transfer courses before enrolling at ${schoolName}.`
      },
      {
        step: 2,
        action: `Send official transcripts for ${schoolName} credit evaluation.`,
        detailsCollapsed: `Submit ACE/NCCRS and college transcripts prior to your first term so every approved course posts to your degree audit.`
      },
      {
        step: 3,
        action: `Finish required residency and major courses at ${schoolName}.`,
        detailsCollapsed: `Complete all institutional-only, upper-division major, and capstone courses required for the ${level} degree.`
      }
    ]
  };
}

export function scaffoldDegreePlan(map, {
  degree,
  slug,
  level = 'bachelor',
  totalCredits = null,
  majorCredits = null,
  catalog = '2026-2027',
  catalogUrl = null,
  draftedOn = todayIso(),
  includeGenEdThreshold = 0.5
} = {}) {
  if (!degree || !String(degree).trim()) throw new Error('--degree "<title>" is required.');
  const normLevel = normalizeLevel(level);
  const progSlug = slug ? slugify(slug) : slugify(degree);
  if (!progSlug) throw new Error('Could not derive a valid --slug.');

  const levelPolicy = map.policiesByLevel[normLevel] || {};
  const defaults = DEFAULT_CREDITS_BY_LEVEL[normLevel] || DEFAULT_CREDITS_BY_LEVEL.bachelor;
  const resolvedTotal = Number(totalCredits) || levelPolicy.totalCredits || defaults.total;
  const resolvedMajor = Number(majorCredits) || defaults.major;

  if (resolvedMajor >= resolvedTotal) {
    throw new Error(`--major-credits (${resolvedMajor}) must be less than total credits (${resolvedTotal}).`);
  }

  // Pick verified pricing matching this level (or first available)
  const verifiedPricing = map.pricing.find((p) => p.levels.includes(normLevel)) || map.pricing[0] || null;

  // Build sources: verified school-level URLs + explicit TODO_VERIFY catalog placeholder
  const catalogSourceId = `${map.schoolSlug}-${progSlug}-catalog-todo`;
  const sources = [
    {
      id: catalogSourceId,
      title: `TODO_VERIFY: ${map.schoolName} ${degree} official catalog page`,
      url: catalogUrl || `TODO_VERIFY: https://official-catalog-url-for-${map.schoolSlug}-${progSlug}`,
      checked: draftedOn,
      kind: 'university',
      roles: ['course-catalog']
    }
  ];

  // Add up to 6 verified transfer/tuition school URLs for quick provenance reuse
  const reusableUrls = map.officialUrls
    .filter((u) => /transfer|sophia|study|tuition|catalog|policy|clep/i.test(u.url + ' ' + u.title))
    .slice(0, 6);
  reusableUrls.forEach((u, idx) => {
    sources.push({
      id: `${map.schoolSlug}-verified-ref-${idx + 1}`,
      title: u.title || `Verified ${map.schoolName} reference`,
      url: u.url,
      checked: u.checked || map.latestCheckedOn || draftedOn,
      roles: u.roles?.length ? u.roles : ['school-reference']
    });
  });

  // 1. Pre-fill verified General Education block from the school transfer map
  const requirements = [];
  const usedIds = new Set();
  const usedCodes = new Set();
  let runningCredits = 0;

  const maxGenEdBudget = Math.max(0, resolvedTotal - resolvedMajor);
  const geTemplates = (map.generalEducationTemplates[normLevel] || [])
    .filter((g) => g.coverageRatio >= includeGenEdThreshold && g.credits > 0);

  for (const ge of geTemplates) {
    if (runningCredits + ge.credits > maxGenEdBudget) continue;
    const baseKey = ge.code ? slugify(ge.code) : slugify(ge.title);
    const reqId = `${progSlug}-${baseKey}`;
    if (usedIds.has(reqId)) continue;
    if (ge.code && usedCodes.has(ge.code)) continue;

    usedIds.add(reqId);
    if (ge.code) usedCodes.add(ge.code);
    runningCredits += ge.credits;

    const optionRows = [];
    for (const opt of ge.verifiedOptions.slice(0, 4)) {
      optionRows.push({
        inline: {
          id: `${slugify(opt.provider)}-${slugify(opt.code)}-${baseKey}`,
          provider: opt.provider,
          code: opt.code,
          title: opt.title,
          credits: opt.credits,
          upper: Boolean(ge.upper),
          creditSystem: map.creditSystem,
          creditOrigin: 'alternative',
          evidence: opt.evidence || 'published',
          sourceIds: [sources[1]?.id || catalogSourceId]
        }
      });
    }
    optionRows.push({
      inline: {
        id: `university-${reqId}`,
        provider: 'University',
        code: ge.code || `GE-${requirements.length + 1}`,
        title: ge.title,
        credits: ge.credits,
        upper: Boolean(ge.upper),
        creditSystem: map.creditSystem,
        creditOrigin: 'institutional',
        evidence: 'published',
        sourceIds: [catalogSourceId]
      }
    });

    requirements.push({
      id: reqId,
      code: ge.code || undefined,
      title: ge.title,
      credits: ge.credits,
      category: ge.category || 'general-education',
      upper: Boolean(ge.upper),
      institutionalOnly: Boolean(ge.institutionalOnly),
      prerequisites: [],
      sourceIds: [catalogSourceId],
      quotes: [
        {
          sourceId: catalogSourceId,
          text: `TODO_VERIFY: Confirm ${ge.code || ge.title} applies to ${degree} in ${catalog} catalog.`
        }
      ],
      verifiedFromPlans: ge.sourcePlans.slice(0, 3),
      optionRows
    });
  }

  // 2. Scaffold Major course placeholders (explicitly tagged TODO_VERIFY)
  const typicalCourseCredits = map.creditSystem === 'quarter' ? 5 : 3;
  let majorRemaining = resolvedMajor;
  let majorIdx = 1;
  while (majorRemaining > 0) {
    const cr = majorRemaining >= typicalCourseCredits ? typicalCourseCredits : majorRemaining;
    const isCapstone = majorRemaining === cr && normLevel !== 'associate';
    const reqId = `${progSlug}-major-${majorIdx}`;
    const code = `TODO_VERIFY-MAJ-${String(majorIdx).padStart(2, '0')}`;
    requirements.push({
      id: reqId,
      code,
      title: isCapstone
        ? `TODO_VERIFY: ${degree} Capstone Course`
        : `TODO_VERIFY: Major Course ${majorIdx}`,
      credits: cr,
      category: isCapstone ? 'capstone' : 'major',
      upper: normLevel !== 'associate',
      institutionalOnly: isCapstone,
      prerequisites: [],
      sourceIds: [catalogSourceId],
      quotes: [
        {
          sourceId: catalogSourceId,
          text: `TODO_VERIFY: Paste verbatim requirement quote from official ${catalog} catalog.`
        }
      ],
      optionRows: [
        {
          inline: {
            id: `university-${reqId}`,
            provider: 'University',
            code,
            title: isCapstone ? `TODO_VERIFY: ${degree} Capstone Course` : `TODO_VERIFY: Major Course ${majorIdx}`,
            credits: cr,
            upper: normLevel !== 'associate',
            creditSystem: map.creditSystem,
            creditOrigin: 'institutional',
            evidence: 'published',
            sourceIds: [catalogSourceId]
          }
        }
      ]
    });
    runningCredits += cr;
    majorRemaining -= cr;
    majorIdx++;
  }

  // 3. Fill remaining credits with Elective slots so sum(credits) === totalCredits
  let electiveRemaining = resolvedTotal - runningCredits;
  let elecIdx = 1;
  while (electiveRemaining > 0) {
    const cr = electiveRemaining >= typicalCourseCredits ? typicalCourseCredits : electiveRemaining;
    const reqId = `${progSlug}-elective-${elecIdx}`;
    const code = `ELEC-${String(elecIdx).padStart(2, '0')}`;
    requirements.push({
      id: reqId,
      code,
      title: `TODO_VERIFY: Free Elective ${elecIdx}`,
      credits: cr,
      category: 'elective',
      upper: false,
      institutionalOnly: false,
      prerequisites: [],
      sourceIds: [catalogSourceId],
      quotes: [
        {
          sourceId: catalogSourceId,
          text: `TODO_VERIFY: Confirm free elective credit allowance in ${catalog} catalog.`
        }
      ],
      optionRows: [
        {
          inline: {
            id: `university-${reqId}`,
            provider: 'University',
            code,
            title: `TODO_VERIFY: Free Elective ${elecIdx}`,
            credits: cr,
            upper: false,
            creditSystem: map.creditSystem,
            creditOrigin: 'institutional',
            evidence: 'published',
            sourceIds: [catalogSourceId]
          }
        }
      ]
    });
    runningCredits += cr;
    electiveRemaining -= cr;
    elecIdx++;
  }

  const maxOutside = levelPolicy.externalMaxCredits ?? null;
  const minResidency = levelPolicy.institutionMinCredits ?? null;

  return {
    kind: 'pathway-kit-program',
    version: 1,
    slug: progSlug,
    routeIds: [`${map.schoolSlug}-${progSlug}`],
    schoolSlug: map.schoolSlug,
    schoolName: map.schoolName,
    title: degree,
    level: normLevel,
    catalog,
    totalCredits: resolvedTotal,
    creditSystem: map.creditSystem,
    catalogUrl: catalogUrl || `TODO_VERIFY: Official catalog URL for ${degree}`,
    review: {
      status: 'draft',
      draftedBy: 'scaffold-degree-plan',
      draftedOn,
      reviewer: 'TODO_VERIFY',
      reviewedOn: 'TODO_VERIFY'
    },
    policies: {
      externalMaxCredits: maxOutside,
      alternativeMaxCredits: levelPolicy.alternativeMaxCredits ?? null,
      institutionMinCredits: minResidency,
      majorInstitutionFraction: levelPolicy.majorInstitutionFraction ?? null
    },
    pricing: verifiedPricing
      ? {
          model: verifiedPricing.model,
          amount: verifiedPricing.amount,
          period: verifiedPricing.period,
          currency: verifiedPricing.currency,
          regionalRate: verifiedPricing.regionalRate,
          sourceUrl: verifiedPricing.sourceUrl,
          checkedOn: verifiedPricing.checkedOn,
          assumptions: verifiedPricing.assumptions
        }
      : null,
    planCopy: buildConcisePlanCopy(map.schoolName, degree, normLevel, resolvedTotal, maxOutside, minResidency),
    sources,
    quotes: [
      {
        sourceId: catalogSourceId,
        text: `TODO_VERIFY: Confirm total credit requirement (${resolvedTotal} credits) from official ${catalog} catalog.`
      }
    ],
    gaps: [
      'TODO_VERIFY: Replace all TODO_VERIFY major/elective placeholders with verified catalog courses and equivalencies before setting review.status = "reviewed".'
    ],
    requirements
  };
}

function defaultOutputPath(rootDir, map, slug) {
  const kitDir = map.pathwayKitDir
    ? join(rootDir, map.pathwayKitDir, 'programs')
    : join(rootDir, 'content', 'pathway-kits', map.schoolSlug, 'programs');
  return join(kitDir, `${slug}.json`);
}

function printHelp() {
  console.log(`Usage: node scripts/scaffold-degree-plan.mjs [options]

Inspect verified school transfer maps or scaffold new pathway-kit degree plans.

Inspect modes:
  --list-schools                 List all schools with verified transfer maps
  --inspect-school <slug>        Show verified policies, Gen Ed block, and equivalencies
    [--level <level>]            Filter inspection by degree level (associate|bachelor|master)
    [--provider <name>]          Filter equivalencies by provider (e.g. Sophia, Study.com)
    [--limit <n>]                Max rows per section (default: 15)
    [--json]                     Output raw JSON for --list-schools or --inspect-school

Scaffold single plan:
  --school <slug>                School slug (e.g. snhu, umgc, wgu)
  --degree "<title>"             Full degree title (e.g. "Bachelor of Science in Finance")
  [--slug <slug>]                Program slug (defaults to slugified --degree)
  [--level <level>]              associate | bachelor | master | doctorate (default: bachelor)
  [--total-credits <n>]          Override total credits (defaults to school level policy)
  [--major-credits <n>]          Major requirement credit budget (default: 36 bachelor, 18 associate)
  [--catalog <year>]             Catalog year label (default: 2026-2027)
  [--catalog-url <url>]          Official catalog URL
  [--out <file.json>]            Output path (default: content/pathway-kits/<school>/programs/<slug>.json)
  [--dry-run]                    Print summary & scaffolded JSON without writing to disk
  [--force]                      Overwrite existing output file

Batch scaffold:
  --from-json <spec.json>        Scaffold multiple plans from a JSON array or { school, plans: [...] }
  [--out-dir <dir>]              Override output directory for batch files
  [--dry-run] [--force]
  --help, -h                     Show this help message`);
}

export function parseArgs(argv) {
  const opts = {
    listSchools: false,
    inspectSchool: null,
    school: null,
    degree: null,
    slug: null,
    level: null,
    provider: null,
    limit: 15,
    totalCredits: null,
    majorCredits: null,
    catalog: '2026-2027',
    catalogUrl: null,
    out: null,
    outDir: null,
    fromJson: null,
    dryRun: false,
    force: false,
    json: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list-schools') opts.listSchools = true;
    else if (arg === '--inspect-school') opts.inspectSchool = argv[++i];
    else if (arg === '--school') opts.school = argv[++i];
    else if (arg === '--degree') opts.degree = argv[++i];
    else if (arg === '--slug') opts.slug = argv[++i];
    else if (arg === '--level') opts.level = argv[++i];
    else if (arg === '--provider') opts.provider = argv[++i];
    else if (arg === '--limit') opts.limit = Number(argv[++i]) || 15;
    else if (arg === '--total-credits') opts.totalCredits = Number(argv[++i]);
    else if (arg === '--major-credits') opts.majorCredits = Number(argv[++i]);
    else if (arg === '--catalog') opts.catalog = argv[++i];
    else if (arg === '--catalog-url') opts.catalogUrl = argv[++i];
    else if (arg === '--out') opts.out = argv[++i];
    else if (arg === '--out-dir') opts.outDir = argv[++i];
    else if (arg === '--from-json') opts.fromJson = argv[++i];
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

async function runCli(argv) {
  const rootDir = resolve(import.meta.dirname, '..');
  const opts = parseArgs(argv);

  if (opts.help || argv.length === 0) {
    printHelp();
    return;
  }

  if (opts.listSchools) {
    const index = await loadTransferMapIndex(rootDir);
    console.log(opts.json ? JSON.stringify(index, null, 2) : formatSchoolList(index));
    return;
  }

  if (opts.inspectSchool) {
    const map = await loadSchoolTransferMap(opts.inspectSchool, rootDir);
    console.log(
      opts.json
        ? JSON.stringify(map, null, 2)
        : formatSchoolInspection(map, { level: opts.level, provider: opts.provider, limit: opts.limit })
    );
    return;
  }

  if (opts.fromJson) {
    const specRaw = JSON.parse(await readFile(resolve(opts.fromJson), 'utf8'));
    const items = Array.isArray(specRaw) ? specRaw : (specRaw.plans || []);
    const defaultSchool = Array.isArray(specRaw) ? opts.school : (specRaw.school || opts.school);
    if (!items.length) throw new Error('Batch spec JSON contains no plans.');

    const results = [];
    for (const item of items) {
      const schoolSlug = item.school || defaultSchool;
      if (!schoolSlug) throw new Error('Each batch item requires a school slug (or top-level "school").');
      const map = await loadSchoolTransferMap(schoolSlug, rootDir);
      const plan = scaffoldDegreePlan(map, {
        degree: item.degree || item.title,
        slug: item.slug,
        level: item.level || opts.level || 'bachelor',
        totalCredits: item.totalCredits ?? opts.totalCredits,
        majorCredits: item.majorCredits ?? opts.majorCredits,
        catalog: item.catalog || opts.catalog,
        catalogUrl: item.catalogUrl || null
      });
      const outPath = opts.outDir
        ? join(resolve(opts.outDir), `${plan.slug}.json`)
        : (item.out ? resolve(item.out) : defaultOutputPath(rootDir, map, plan.slug));
      if (!opts.dryRun) {
        if (existsSync(outPath) && !opts.force) {
          throw new Error(`Refusing to overwrite existing file: ${outPath} (pass --force to overwrite)`);
        }
        await mkdir(dirname(outPath), { recursive: true });
        await writeFile(outPath, JSON.stringify(plan, null, 2) + '\n', 'utf8');
      }
      results.push({
        school: schoolSlug,
        slug: plan.slug,
        title: plan.title,
        totalCredits: plan.totalCredits,
        requirements: plan.requirements.length,
        outPath,
        written: !opts.dryRun
      });
    }
    console.log(JSON.stringify({ status: 'ok', mode: opts.dryRun ? 'dry-run' : 'write', count: results.length, plans: results }, null, 2));
    return;
  }

  if (!opts.school || !opts.degree) {
    throw new Error('Provide --school <slug> and --degree "<title>", or use --list-schools / --inspect-school / --from-json.');
  }

  const map = await loadSchoolTransferMap(opts.school, rootDir);
  const plan = scaffoldDegreePlan(map, {
    degree: opts.degree,
    slug: opts.slug,
    level: opts.level || 'bachelor',
    totalCredits: opts.totalCredits,
    majorCredits: opts.majorCredits,
    catalog: opts.catalog,
    catalogUrl: opts.catalogUrl
  });

  const outPath = opts.out ? resolve(opts.out) : defaultOutputPath(rootDir, map, plan.slug);
  if (opts.dryRun) {
    if (opts.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      const geCount = plan.requirements.filter((r) => r.category === 'general' || r.category === 'general-education').length;
      const majorCount = plan.requirements.filter((r) => r.category === 'major' || r.category === 'capstone').length;
      const elecCount = plan.requirements.filter((r) => r.category === 'elective').length;
      console.log(JSON.stringify({
        status: 'ok',
        mode: 'dry-run',
        targetPath: outPath,
        school: plan.schoolSlug,
        slug: plan.slug,
        title: plan.title,
        level: plan.level,
        totalCredits: plan.totalCredits,
        requirementCounts: { total: plan.requirements.length, genEdPrefilled: geCount, majorPlaceholders: majorCount, electiveSlots: elecCount },
        reviewStatus: plan.review.status
      }, null, 2));
    }
    return;
  }

  if (existsSync(outPath) && !opts.force) {
    throw new Error(`Refusing to overwrite existing file: ${outPath} (pass --force to overwrite)`);
  }
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(plan, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    status: 'ok',
    mode: 'write',
    outPath,
    slug: plan.slug,
    totalCredits: plan.totalCredits,
    requirements: plan.requirements.length
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await runCli(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
