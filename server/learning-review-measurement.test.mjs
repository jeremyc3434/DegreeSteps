import test from 'node:test';
import assert from 'node:assert/strict';
import {measureWritingReview,findReviewMeasurementConflicts,createLengthOnlyReview,REVIEW_MEASUREMENT_VERSION} from './learning-review-measurement.mjs';
const words=count=>Array.from({length:count},()=> 'reasoning').join(' ');
const project={kind:'writing',rubric:'Write about 2,500 words.'};
const measurement=measureWritingReview({draft:{action:'draft',content:words(2552)+'\n\n## References\n'+words(500),createdAt:1234},project});
const conflicts=artifact=>findReviewMeasurementConflicts({artifact,measurement});

test('review measurement counts the actual saved paper body with the established word policy',()=>{
  assert.equal(measurement.version,REVIEW_MEASUREMENT_VERSION);assert.equal(measurement.bodyWordCount,2552);assert.equal(measurement.wordCountGoal.minimum,2375);assert.equal(measurement.wordCountGoal.maximum,2625);assert.equal(measurement.wordCountGoal.currentWithinBounds,true);assert.equal(measurement.draftCreatedAt,1234);assert.equal(measurement.completeVerification,false);
  assert.equal(measureWritingReview({draft:{action:'review',content:'An old rough tally says 3,000 words.'},project}),null);assert.equal(measureWritingReview({project}),null);
});
test('actual rough count ranges and harmful reductions are caught across review fields',()=>{
  const result=conflicts({summary:'The draft contains 2,900 words.',content:'A rough tally puts the body near 2,900 to 3,100 words. Cut 350 to 500 words.',checks:[{label:'Word count',detail:'Roughly 3,000 words in the body.'}],nextStep:'Trim 350 words.'});
  assert(result.some(issue=>issue.kind==='incorrect-body-count'&&issue.location==='summary'));assert(result.some(issue=>issue.kind==='incorrect-body-count'&&issue.claimedMin===2900&&issue.claimedMax===3100));assert(result.some(issue=>issue.kind==='unsafe-length-reduction'));assert(result.some(issue=>issue.location==='checks'));assert(result.some(issue=>issue.location==='nextStep'));assert(result.length<=6);
});
test('assignment ranges, ordinary quantities, correct counts and harmless trimming are not contradictions',()=>{
  for(const content of[
    'The rubric requests 2,375–2,625 words. The body has 2,552 words.',
    'Write about 2,500 words; the required range is 2,375 to 2,625 words.',
    'The case mentions 300 customer orders and five products. Do not assume 60 units per product.',
    'The draft is about 2,550 words. Trim 50 words to improve a repetitive paragraph.',
    'Do not cut 350 to 500 words. Your current paper is 2,552 words.',
    'An earlier estimate said “the body is 3,000 words”; the measured body is 2,552 words.',
    'Trim 350 words from the bibliography, while retaining the required references.',
    'Cut 350 words from the introduction and add 350 words to the analysis.',
    'Cut 350 words of repetition and replace them with 350 words of stronger evidence, retaining the current total.',
    'The estimate that the body has 3,000 words is incorrect; the body has 2,552 words.',
    'The prior claim that the body is 3,000 words was wrong.',
    'There is no need to immediately cut 350 words.',
    'The required paper length is 3,000 words, while this body has 2,552 words.',
    'Cut 100 to 200 words.',
    'The paper contains 3,052 words including its reference list; the body has 2,552 words.',
    'The draft is about 3,000 words with the bibliography included.',
    'The draft is 3,000 words according to the old estimate, which is wrong.',
    'To add 350 words of evidence, cut 350 words of repetition.',
    'The abstract word count is 250 words.',
    'The introduction word count is 350 words.',
    'If the draft is 3,000 words after expansion, trim 350 words.',
    'The previous draft contains 3,000 words; the current draft contains 2,552 words.',
    'The draft describes the firm’s order to cut 350 words from its advertisement.'
  ])assert.deepEqual(conflicts({content}),[],content);
});
test('hard minima constrain reduction advice while an absent assignment limit is not invented',()=>{
  const strict=measureWritingReview({draft:{action:'draft',content:words(2552)},project:{rubric:'Write at least 2,500 words.'}});
  assert(findReviewMeasurementConflicts({artifact:{content:'Cut 100 words.'},measurement:strict}).some(issue=>issue.kind==='unsafe-length-reduction'));
  const unspecified=measureWritingReview({draft:{action:'draft',content:words(2552)},project:{}});assert.deepEqual(findReviewMeasurementConflicts({artifact:{content:'Cut 100 words.'},measurement:unspecified}),[]);
  assert.deepEqual(findReviewMeasurementConflicts({artifact:{content:'The draft is 9,000 words.'}}),[]);
});
test('length-only fallback removes contradictory editorial advice without altering the saved paper',()=>{
  const before=JSON.stringify(measurement),fallback=createLengthOnlyReview(measurement);assert.match(fallback.summary,/Verified length only.*2,552/);assert.match(fallback.content,/no cut is needed/);assert.match(fallback.content,/complete paper is still saved/);assert.match(fallback.content,/does not verify the argument/);assert.doesNotMatch(fallback.content,/2,900|3,100|cut 350|cut 500/i);assert.deepEqual(conflicts(fallback),[]);assert.equal(JSON.stringify(measurement),before);assert.equal(createLengthOnlyReview(null),null);
});
