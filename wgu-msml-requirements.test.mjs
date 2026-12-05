import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {MSML_PROGRAM,MSML_REQUIREMENT_REVIEW_ID,PROGRAM_URL,loadMSMLEvidence,authorMSMLRequirements} from './scripts/wgu-msml.mjs';
import {loadKit,normalizeText} from './scripts/pathway-factory/lib.mjs';
import {compileProgram} from './scripts/pathway-factory/compile.mjs';
import {assembleProgramRequirements,validateProgramRequirementPacket} from './scripts/program-requirements-metadata.mjs';
import {buildProgramFit} from './scripts/program-fit-metadata.mjs';

const evidence=await loadMSMLEvidence(),packet=JSON.parse(await readFile(new URL('./content/discovery/wgu-program-requirements.json',import.meta.url),'utf8'));
const reviewed=authorMSMLRequirements(evidence,packet),kit=await loadKit('content/pathway-kits/wgu');
const model=compileProgram(kit,kit.programs.find(program=>program.modelId===MSML_PROGRAM.modelId));
const expected=['wgu-msml-prior-degree-20261205','wgu-msml-no-gre-gmat-20261205','wgu-msml-capstone-synthesis-20261205'];

test('MSML admission and C210 facts use their exact retained December sources',async()=>{
 validateProgramRequirementPacket(reviewed);
 const facts=assembleProgramRequirements(model,[reviewed]);assert.deepEqual(facts.map(fact=>fact.id),expected);
 const review=reviewed.reviews.find(review=>review.id===MSML_REQUIREMENT_REVIEW_ID);
 assert.deepEqual(review.modelIds,[model.id]);assert.equal(review.catalogYear,'202007');assert.equal(review.modality,'online');assert.deepEqual(review.programBindings,[{modelId:model.id,degreeUrl:PROGRAM_URL}]);
 assert(facts[0].prominent&&facts[1].prominent);assert.match(facts[0].detail,/transcripts.*bachelor’s degree.*recognized, accredited institution/);
 assert.match(facts[1].detail,/entry-test policy does not describe the assessments/);
 assert.equal(facts[2].scope,'course');assert.equal(facts[2].kind,'assessment');assert.deepEqual(facts[2].courseCodes,['C210']);
 assert.match(facts[2].detail,/synthesize concepts from previously completed coursework/);
 assert.match(facts[2].detail,/does not.*establish how the assessment is monitored/);
 assert(!facts.some(fact=>fact.type==='proctored-assessments'||/no exams|unproctored|admission guaranteed/i.test(fact.label+' '+fact.detail)));
 for(const id of new Set(review.facts.flatMap(fact=>fact.sourceIds))){
  const source=reviewed.sources.find(source=>source.id===id),body=await readFile(new URL(source.capture,import.meta.url),'utf8');
  assert.equal(source.checkedOn,'2026-12-05');assert.equal(source.kind,'university');assert.equal(createHash('sha256').update(body).digest('hex'),source.sha256);
  assert(normalizeText(body).includes(normalizeText(source.quote)));
  assert.equal(evidence.review.captures.find(capture=>capture.capture===source.capture).fetchedAt,source.originalRetrievedAt);
 }
 const fit=buildProgramFit({model,requirementReviews:[reviewed]});assert.deepEqual(fit.programRequirements,facts);
});

test('MSML context fails closed on changed edition, format, identity or missing capstone without inheriting MBA facts',()=>{
 for(const change of [copy=>copy.catalog='202612',copy=>copy.id='another-master',copy=>copy.format='Residential',copy=>copy.sources=copy.sources.filter(source=>source.url!==PROGRAM_URL)]){
  const copy=structuredClone(model);change(copy);assert.deepEqual(assembleProgramRequirements(copy,[reviewed]),[]);
 }
 const changed=structuredClone(model);changed.requirements=changed.requirements.filter(row=>row.code!=='C210');
 assert.deepEqual(assembleProgramRequirements(changed,[reviewed]).map(fact=>fact.id),expected.slice(0,2),'A removed capstone must not leave its assessment obligation attached');
 const wrongText=structuredClone(evidence);wrongText.texts.set('capstone-descriptions',wrongText.texts.get('capstone-descriptions').replace('C210 - Management and Leadership Capstone','C216 - MBA Capstone'));
 assert.throws(()=>authorMSMLRequirements(wrongText,packet));
 const wrongHash=structuredClone(evidence);wrongHash.review.captures.find(capture=>capture.role==='program-page').sha256='0'.repeat(64);
 assert.throws(()=>authorMSMLRequirements(wrongHash,packet));
});

test('replaying MSML requirement context preserves every earlier review/source and all academic data',()=>{
 const before=JSON.stringify({packet,model});assert.deepEqual(authorMSMLRequirements(evidence,reviewed),reviewed);
 assert.equal(JSON.stringify({packet,model}),before);
 for(const source of packet.sources)assert.deepEqual(reviewed.sources.find(candidate=>candidate.id===source.id),source);
 for(const review of packet.reviews)assert.deepEqual(reviewed.reviews.find(candidate=>candidate.id===review.id),review);
 const conflicting=structuredClone(reviewed);conflicting.reviews.push({...structuredClone(reviewed.reviews.find(review=>review.id===MSML_REQUIREMENT_REVIEW_ID)),id:'another-msml-review'});
 assert.throws(()=>authorMSMLRequirements(evidence,conflicting),/Another requirement review/);
 const drifted=structuredClone(reviewed);drifted.sources.find(source=>source.id==='wgu-msml-admissions-20261205').checkedOn='2026-12-04';
 assert.throws(()=>authorMSMLRequirements(evidence,drifted),/requirement evidence may not silently change/);
});
