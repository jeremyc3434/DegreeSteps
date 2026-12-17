/** Recheck each new placement against the actual WGU response and independent original course. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadKit} from './scripts/pathway-factory/lib.mjs';
import {compileKit} from './scripts/pathway-factory/compile.mjs';

const reviewId = 'wgu-business-retained-options-2026-12-13';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const {programs} = read('content/reuse/wgu-business-awards.json');
const {doc} = compileKit(await loadKit('content/pathway-kits/wgu'));
const sources = new Map(doc.sources.map(s => [s.id, s]));
const captures = new Map();
const revisions = {'Study.com': [4429,114], StraighterLine: [550,66], Sophia: [7112,190]};

function agreementFor(source) {
  // The original v114 and v66 receipts identify evidence by hash. Keep their historical fields intact.
  const path = source.capture || 'content/source-captures/' + source.sha256.slice(0, 16) + '.txt';
  if (!captures.has(path)) {
    const bytes = readFileSync(path);
    const receipt = read(path.replace(/\.txt$/, '.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), receipt.sha256);
    assert.equal(receipt.status, 200);
    captures.set(path, {receipt, agreement: JSON.parse(bytes)});
  }
  const {receipt, agreement} = captures.get(path);
  assert.equal(source.url, receipt.url);
  assert.equal(source.sha256, receipt.sha256);
  assert.equal(agreement.status, 'APPROVED');
  assert.equal(agreement.published, true);
  assert.equal(agreement.college.code, 'BU');
  assert.deepEqual([agreement.id, agreement.recordVersion], revisions[source.provider]);
  assert(JSON.parse(agreement.agreementPrograms).includes(source.programId));
  return agreement;
}

test('six WGU business plans use only exact, single-course agreements with independent source credits', () => {
  const counts = {'Study.com': 0, StraighterLine: 0, Sophia: 0};
  const perProgram = {BSACC: 11, BSFIN: 11, BSMKT: 12, BSITM: 10, BSC: 9, BSUXD: 9};
  for (const model of doc.models) {
    const placementRows = model.requirements.flatMap(row => row.options
      .filter(o => o.mappingReviewId === reviewId).map(option => ({row, option})));
    const program = programs.find(pg => pg.modelId === model.id);
    if (!program || !Object.hasOwn(perProgram, program.programCode)) {
      assert.equal(placementRows.length, 0);
      continue;
    }
    const review = model.transferEvidenceReview;
    const proof = review.supplementalReviews.find(r => r.id === reviewId);
    assert.equal(placementRows.length, perProgram[program.programCode]);
    assert.equal(proof.addedPlacements, placementRows.length);
    assert.equal(review.studentCreditsAwarded, 0);
    assert.equal(review.allPossibleSourcesGloballyReviewed, false);
    for (const {row, option} of placementRows) {
      counts[option.provider]++;
      assert(!row.institutionalOnly);
      assert.equal(option.evidence, 'published');
      assert.equal(option.receivingCode, row.code);
      assert.equal(option.receivingTitle, row.title);
      assert.equal(option.credits, row.credits);
      assert.equal(option.creditSystem, 'competency-unit');
      assert.equal(option.sourceCreditSystem, 'semester');
      assert.equal(option.sourceCreditStatus, 'verified');
      assert.equal(option.sourceCredits, option.code === 'SDCM-0255' ? 4 : 3);
      assert.equal(option.sourceCreditVerification.credits, option.sourceCredits);
      assert(option.identitySourceIds.length && option.identitySourceIds.every(id =>
        sources.has(id) && !option.sourceIds.includes(id)));
      assert(option.conditions.some(c => c.includes('only one WGU requirement')));
      const coverage = review.providerCoverage[option.provider];
      assert(coverage.independentlyVerifiedSelectableSourceCodes.includes(option.code));
      assert(!coverage.unknownSourceIdentityCodesHeld.includes(option.code));
      const claim = program.receivingClaims.find(c => c.receivingCode === row.code && c.provider === option.provider);
      assert(claim.sourceExpression.executableAsSingleCourse);
      assert(claim.approvedSourceCodes.includes(option.code));
      assert.equal(option.sourceIds.length, 1);
      const source = sources.get(option.sourceIds[0]);
      assert(proof.sourceIds.includes(source.id));
      assert.equal(source.provider, option.provider);
      assert.equal(source.programId, program.programId);
      assert.equal(source.catalogTerm, program.catalogTerm);
      assert.equal(source.catalogTerm, model.catalog);
      const agreement = agreementFor(source);
      const record = option.universityMapRecord;
      const path = agreement.agreementPathways.find(p => p.id === record.pathwayId);
      assert.equal(path.pamsBannerCode, row.code);
      const map = path.pathwayMappings.find(m => m.id === record.mappingId);
      assert.equal(map.program.id, program.programId);
      assert.equal(map.program.pamsProgramCode, program.programCode);
      assert.deepEqual(record, {
        programId: program.programId, catalogTerm: program.catalogTerm,
        agreementId: agreement.id, agreementRecordVersion: agreement.recordVersion,
        pathwayId: path.id, pathwayRecordVersion: path.recordVersion,
        mappingId: map.id, mappingRecordVersion: map.recordVersion
      });
      assert(option.codeAliases.some(label => map.partnerCourse.includes(label + ' (' + option.code + ')')));
      // C165 lists SDCM-0259 for two differently named courses. Keep that ambiguity out of this batch.
      assert.equal(map.partnerCourse.split(option.code).length, 2);
    }
  }
  assert.deepEqual(counts, {'Study.com': 38, StraighterLine: 15, Sophia: 9});
});

test('D246 uses the dated Sophia evidence and cannot be counted again under D198', async () => {
  const {compileScopedResearchNotices} = await import('./scripts/pathway-quality.mjs');
  const {reviewedSourceDate} = await import('./scripts/reviewed-source-date.mjs');
  const {default: Planner} = await import('./dist/planner.js');
  const published = read('dist/data/curricula/wgu.json');
  const providers = ['Sophia', 'Study.com', 'StraighterLine', 'Saylor'];
  const input = {providers, priority: 'transfer', completed: [], allowConditional: false};
  for (const code of ['BSMKT', 'BSC', 'BSUXD']) {
    const program = programs.find(p => p.programCode === code);
    const model = published.models.find(m => m.id === program.modelId);
    const notice = model.unresolved.find(n => n.topic === 'selected-transfer-awards');
    assert.equal(notice?.blocking, false, code);
    const latest = [published.checkedOn, ...model.sources.map(reviewedSourceDate)].filter(Boolean).sort().at(-1);
    assert.equal(notice.noticeCompilation.classifiedAsOf, latest);
    const historical = compileScopedResearchNotices({...model, unresolved: [notice.message]}, {asOf: '2026-11-20'});
    assert.equal(historical.unresolved[0], notice.message, 'a later review cannot backdate the new award');
    const plan = Planner.generate(model, input);
    assert.equal(plan.readiness, 'review-ready');
    const requirement = model.requirements.find(row => row.code === 'D246');
    const target = plan.rows.find(r => r.requirementId === requirement.id);
    assert.equal(target.option.code, 'SOPH-0009');
    assert.equal(target.option.identityCheckedOn, '2026-11-24');
    assert.equal(target.option.mappingChecked, '2026-11-23');
    assert.equal(target.credits, 3);
    assert.equal(plan.rows.filter(r => r.option.code === 'SOPH-0009').length, 1);
    assert.equal(plan.totals.confirmed, 0);
    const restricted = Planner.generate(model, {...input, providers: providers.filter(p => p !== 'Sophia')});
    assert.equal(restricted.rows.find(r => r.requirementId === requirement.id).option.provider, 'University');
    if (code === 'BSMKT') {
      const arts = model.requirements.find(row => row.code === 'D198');
      const pin = arts.options.find(o => o.code === 'SOPH-0009');
      const changed = Planner.generate(model, {...input, optionSelections: {[arts.id]: pin.id}});
      assert.equal(changed.rows.find(r => r.requirementId === arts.id).option.id, pin.id);
      assert.equal(changed.rows.find(r => r.requirementId === requirement.id).option.provider, 'University');
      assert.equal(changed.totals.external, plan.totals.external - 3);
    }
  }
});
