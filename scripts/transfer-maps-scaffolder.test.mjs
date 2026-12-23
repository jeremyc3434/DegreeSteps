import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  buildSchoolTransferMaps,
  extractSchoolTransferMaps,
  isExcludedSchool
} from './build-school-transfer-maps.mjs';
import {
  loadSchoolTransferMap,
  loadTransferMapIndex,
  scaffoldDegreePlan
} from './scaffold-degree-plan.mjs';
import {
  validatePlanObject,
  validatePlanFile,
  validateAllPublished
} from './validate-degree-plan.mjs';

const execFileAsync = promisify(execFile);
const rootDir = resolve(import.meta.dirname, '..');
// Dynamic published-plan count from the publication index, so future plan batches do not break these checks.
const expectedPublishedPlans = async () => {
  const publication = JSON.parse(await readFile(join(rootDir, 'dist/data/publication-index.json'), 'utf8'));
  return new Set(publication.plans.filter((plan) => plan.publicationReady).map((plan) => plan.modelId)).size;
};

test('school transfer maps are deterministic, idempotent, and exclude prohibited schools', async () => {
  const checkRes = await buildSchoolTransferMaps({ rootDir, check: true });
  assert.equal(checkRes.drifted.length, 0, 'content/transfer-maps/ should match freshly extracted output');
  assert.equal(checkRes.index.totalSchools, 13);
  const publishedCount = await expectedPublishedPlans();
  assert.ok(publishedCount >= 125, 'Published plan count should not drop below the original 125');
  assert.equal(checkRes.index.totalPublishedPlans, publishedCount);
  assert.ok(checkRes.index.totalEquivalencies > 5000);

  for (const s of checkRes.index.schools) {
    assert.equal(isExcludedSchool(s.schoolName), false, `Excluded school leaked: ${s.schoolName}`);
    assert.equal(isExcludedSchool(s.schoolSlug), false, `Excluded slug leaked: ${s.schoolSlug}`);
  }

  // Re-extracting in memory produces identical JSON
  const second = await extractSchoolTransferMaps({ rootDir });
  assert.deepEqual(second.index, checkRes.index);
});

test('scaffolder pre-fills verified Gen Ed, sums to exact totalCredits, and marks unverified slots with TODO_VERIFY', async () => {
  const snhuMap = await loadSchoolTransferMap('snhu', rootDir);
  const plan = scaffoldDegreePlan(snhuMap, {
    degree: 'Bachelor of Science in Finance',
    slug: 'bs-finance-sample',
    level: 'bachelor',
    majorCredits: 36,
    draftedOn: '2026-12-17'
  });

  assert.equal(plan.kind, 'pathway-kit-program');
  assert.equal(plan.schoolSlug, 'snhu');
  assert.equal(plan.totalCredits, 120);
  assert.equal(plan.review.status, 'draft');
  assert.equal(plan.policies.externalMaxCredits, 90);
  assert.equal(plan.policies.institutionMinCredits, 30);

  const creditSum = plan.requirements.reduce((sum, r) => sum + r.credits, 0);
  assert.equal(creditSum, 120);

  const genEdReqs = plan.requirements.filter((r) => r.category === 'general' || r.category === 'general-education');
  assert.ok(genEdReqs.length >= 5, 'Should pre-fill verified SNHU Gen Ed requirements');

  // Strict validation MUST fail on scaffolded draft because of TODO_VERIFY and draft status
  const strict = validatePlanObject(plan, { transferMap: snhuMap, allowDraft: false });
  assert.equal(strict.valid, false);
  const strictCodes = new Set(strict.errors.map((e) => e.code));
  assert.ok(strictCodes.has('placeholder-found'));
  assert.ok(strictCodes.has('draft-status'));

  // Draft validation passes with zero hard errors
  const draftCheck = validatePlanObject(plan, { transferMap: snhuMap, allowDraft: true });
  assert.equal(draftCheck.valid, true, `Draft validation errors: ${JSON.stringify(draftCheck.errors)}`);
});

test('scaffolder rejects excluded schools and supports batch --from-json in a temp dir', async () => {
  await assert.rejects(() => loadSchoolTransferMap('lone-star', rootDir), /excluded/i);
  await assert.rejects(() => loadSchoolTransferMap('unh-cps', rootDir), /excluded/i);

  const tmp = await mkdtemp(join(tmpdir(), 'ds-scaffolder-test-'));
  try {
    const specPath = join(tmp, 'batch.json');
    const outDir = join(tmp, 'out');
    await writeFile(specPath, JSON.stringify({
      school: 'umgc',
      plans: [
        { degree: 'Bachelor of Science in Finance', slug: 'bs-finance-test', majorCredits: 33 },
        { degree: 'Bachelor of Science in Marketing', slug: 'bs-marketing-test', majorCredits: 33 }
      ]
    }), 'utf8');

    const { stdout } = await execFileAsync(process.execPath, [
      join(rootDir, 'scripts', 'scaffold-degree-plan.mjs'),
      '--from-json', specPath,
      '--out-dir', outDir
    ], { cwd: rootDir });

    const report = JSON.parse(stdout);
    assert.equal(report.status, 'ok');
    assert.equal(report.count, 2);

    const writtenPlan = JSON.parse(await readFile(join(outDir, 'bs-finance-test.json'), 'utf8'));
    assert.equal(writtenPlan.totalCredits, 120);
    const [valRes] = await validatePlanFile(join(outDir, 'bs-finance-test.json'), { rootDir, allowDraft: true });
    assert.equal(valRes.valid, true);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('validator catches bad credit math, duplicates, residency violations, cycles, bad URLs, and AI-slop copy', async () => {
  const snhuMap = await loadSchoolTransferMap('snhu', rootDir);

  const broken = {
    kind: 'pathway-kit-program',
    version: 1,
    slug: 'broken-plan',
    schoolSlug: 'snhu',
    schoolName: 'Southern New Hampshire University',
    title: 'Delve into Business',
    level: 'bachelor',
    totalCredits: 120,
    catalogUrl: 'not-a-url',
    review: { status: 'reviewed', reviewer: 'test', reviewedOn: '2026-12-17' },
    policies: { externalMaxCredits: 90, institutionMinCredits: 30 },
    start: { outside: 95, university: 25 },
    planCopy: {
      seo: {
        title: 'A'.repeat(80),
        metaDescription: 'Too short'
      }
    },
    sources: [{ id: 'bad-src', url: 'ftp://invalid.example.com' }],
    requirements: [
      {
        id: 'req-1',
        code: 'BUS 101',
        title: 'Intro Business',
        credits: 3,
        category: 'major',
        prerequisites: ['req-2'],
        optionRows: [
          { inline: { id: 'o1', provider: 'Sophia', code: 'SOPH-9999', title: 'New Course', credits: 3 } },
          { inline: { id: 'o2', provider: 'Sophia', code: 'SOPH-9999', title: 'Dup Course', credits: 3 } }
        ]
      },
      {
        id: 'req-2',
        code: 'BUS 101',
        title: 'Duplicate Code',
        credits: 3,
        category: 'major',
        prerequisites: ['req-1'],
        optionRows: [
          { inline: { id: 'o3', provider: 'Sophia', code: 'SOPH-8888', title: 'Only Opt', credits: 3 } }
        ]
      },
      {
        id: 'req-3',
        code: 'BUS 201',
        title: 'Self Prereq',
        credits: 3,
        category: 'major',
        prerequisites: ['req-3'],
        optionRows: [
          { inline: { id: 'o4', provider: 'Sophia', code: 'SOPH-8888', title: 'Only Opt Again', credits: 3 } }
        ]
      }
    ]
  };

  const res = validatePlanObject(broken, { transferMap: snhuMap, allowDraft: false });
  assert.equal(res.valid, false);
  const errorCodes = new Set(res.errors.map((e) => e.code));
  const warnCodes = new Set(res.warnings.map((w) => w.code));

  for (const expected of [
    'credit-sum-mismatch',
    'duplicate-course-code',
    'duplicate-partner-option',
    'duplicate-exclusive-partner-course',
    'transfer-cap-exceeded',
    'residency-floor-violated',
    'self-prerequisite',
    'prerequisite-cycle',
    'invalid-catalog-url',
    'invalid-source-url',
    'banned-copy-phrase',
    'seo-title-too-long',
    'seo-meta-length'
  ]) {
    assert.ok(errorCodes.has(expected), `Expected error code ${expected}, got: ${[...errorCodes].join(', ')}`);
  }
  assert.ok(warnCodes.has('transfer-map-unverified-equivalency'), 'Should flag unverified partner equivalency against school transfer map');
});

test('validator passes 100% of all existing published plans in under 5 seconds', async () => {
  const publishedCount = await expectedPublishedPlans();
  const index = await loadTransferMapIndex(rootDir);
  assert.equal(index.totalPublishedPlans, publishedCount);

  const started = performance.now();
  const results = await validateAllPublished({ rootDir });
  const elapsedMs = performance.now() - started;

  assert.equal(results.length, publishedCount);
  const failed = results.filter((r) => !r.valid);
  assert.equal(failed.length, 0, `Published plan failures: ${JSON.stringify(failed.slice(0, 3))}`);
  assert.ok(elapsedMs < 5000, `Expected <5000ms for all published plans, took ${Math.round(elapsedMs)}ms`);
});
