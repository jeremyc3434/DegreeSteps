/** Apply a separately reviewed category allocation without rewriting the original TESU cohorts. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {root} from './pathway-factory/lib.mjs';

const file=name=>readFileSync(resolve(root,'content/pathway-kits/tesu',name));
const bytes=file('human-cultures-review-2026-12-13.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'db802280e74d74620e39bb51ce9ebdbc2bca979db70dc1d9349d245745c53571');
export const cultures=JSON.parse(bytes);
const eligibility=JSON.parse(file('course-specific-eligibility-review-2026-11-26.json'));
const normalize=text=>text.replace(/\s+/g,' ').trim();
const labels={soc2100:'Social sciences',fil1100:'Humanities'};
const labelsFor=id=>({allocationType:'category-choice',categoryLabel:'Human Cultures · '+labels[id],categoryAllowed:['human-cultures']});

// Category annotations belong to the exact reviewed model and requirement.
export function humanCulturesFields(modelId,row){
 const placement=cultures.placements.find(p=>p.modelId===modelId&&p.requirementId===row.id);
 if(!placement)return;
 assert.equal(row.code,placement.featuredCode);
 assert.equal(row.category,'general');assert.equal(row.group,'human-cultures');
 assert.equal(row.credits,placement.credits);
 return {...labelsFor(row.id),featuredCourseCode:placement.featuredCode};
}

export function appendHumanCultures(kit,program,degree,taxonomy,rows){
 const scope=cultures.models.find(item=>item.modelId===program.modelId);
 if(!scope)return;
 assert.equal(scope.catalog,program.catalog);
 assert.equal(scope.degreeSourceId,degree.source.id);
 for(const entry of [degree,taxonomy]){
  const expected=cultures.sources.find(source=>source.id===entry.source.id);
  assert.deepEqual(entry.source,expected);
  assert.equal(createHash('sha256').update(entry.body).digest('hex'),expected.sha256);
  for(const quote of entry===degree?scope.quotes:cultures.classificationQuotes)assert(normalize(entry.body).includes(quote),'Missing TESU category evidence '+quote);
 }
 const sections=taxonomy.body.split('C. Knowledge of Human Cultures\n').at(-1).split('D. Scientific Knowledge\n')[0].split('\nSocial Sciences\n');
 assert.equal(sections.length,2);
 const mode='tesu-reviewed-'+program.slug+'-human-cultures';
 const base=kit.equivalencies.placementModes['tesu-reviewed-'+program.slug+'-general-category'];
 kit.equivalencies.placementModes[mode]={...base,set:{...base.set,coursePlacementReviewId:cultures.id}};
 for(const placement of cultures.placements.filter(item=>item.modelId===program.modelId)){
  const r=program.requirements.find(item=>item.id===placement.requirementId);
  const row=rows.find(item=>item.id===placement.rowId);
  assert.equal(r.code,placement.featuredCode);
  assert.equal(r.category,'general');assert.equal(r.group,'human-cultures');
  assert.equal(r.credits,3);assert.equal(r.institutionalOnly,false);
  assert(!program.requirements.some(item=>item.code===placement.receivingCode));
  assert.equal(row.receivingCode,placement.receivingCode);
  assert.equal(row.code,placement.providerCourseCode);
  assert.equal(row.extra.courseEligibilityResolution.status,'resolved');
  const section=sections[r.id==='fil1100'?0:1];
  assert(section.split('\n').some(line=>line.startsWith(row.receivingCode+': ')),row.receivingCode+' must be listed in the reviewed discipline');
  Object.assign(r,humanCulturesFields(program.modelId,r));
  r.optionRows.push({row:row.id,mode,optionId:placement.optionId});
 }
}

/** Require the complete reviewed set. Check the award, category and exact program independently. */
export function assertHumanCultures(model){
 const expected=cultures.placements.filter(item=>item.modelId===model.id);
 const current=model.requirements.flatMap(req=>req.options.filter(o=>o.coursePlacementReviewId===cultures.id).map(o=>({req,o})));
 assert.equal(current.length,expected.length,model.id+' needs its exact TESU Human Cultures placements');
 if(!expected.length)return;
 assert.equal(model.school,cultures.schoolName);assert.equal(model.creditSystem,'semester');assert.equal(model.format,'Online');
 assert.equal(model.catalog,cultures.models.find(m=>m.modelId===model.id).catalog);
 assert.equal(model.transferPolicyReview.duplicatesCountOnce,true);
 for(const p of expected){
  const match=current.find(({req,o})=>req.id===p.requirementId&&o.id===p.optionId);
  assert(match,model.id+' missing '+p.optionId);
  const {req,o}=match;
  assert.equal(req.code,p.featuredCode);assert.equal(req.featuredCourseCode,req.code);
  assert.equal(req.group,'human-cultures');assert.equal(req.category,'general');
  assert.equal(req.credits,3);assert.equal(req.institutionalOnly,false);
  for(const [k,v] of Object.entries(labelsFor(req.id)))assert.deepEqual(req[k],v);
  assert(!model.requirements.some(r=>r.code===p.receivingCode),'A fixed receiving course cannot also fill Human Cultures');
  const {rowId,...claim}=eligibility.claims.find(c=>c.rowId===p.rowId);
  assert.deepEqual(o.courseEligibilityResolution,claim);
  assert.equal(o.provider,'Sophia');assert.equal(o.code,p.providerCourseCode);
  assert.equal(o.courseVersion,p.courseVersion);assert.equal(o.receivingCode,p.receivingCode);
  assert.equal(o.sourceCredits,3);assert.equal(o.credits,3);
  assert.equal(o.sourceCreditSystem,'semester');assert.equal(o.creditSystem,'semester');
  assert.equal(o.creditOrigin,'alternative');assert.equal(o.upper,p.receivingUpper);assert.equal(o.upper,false);assert.equal(o.evidence,'published');
  assert.equal(o.placementType,'general-elective');assert.equal(o.allocationType,'general-category');
  assert.equal(o.eligibilityReview.providerReviewPending,true);assert.equal(o.mappingEvidence.individualApproval,false);
  assert.equal(o.degreePlacementEvidence.modelId,model.id);assert.equal(o.degreePlacementEvidence.requirementId,req.id);
  assert.equal(o.degreePlacementEvidence.receivingCode,p.receivingCode);assert.equal(o.degreePlacementEvidence.placementType,p.placementType);
  assert.equal(o.degreePlacementEvidence.credits,o.credits);
  assert.equal(o.degreePlacementEvidence.creditSystem,model.creditSystem);
  assert.equal(o.degreePlacementEvidence.modality,'online');
  assert.equal(o.degreePlacementEvidence.catalogYear,null);
  assert.deepEqual(o.degreePlacementEvidence.sourceIds,p.sourceIds);
  assert(p.sourceIds.every(id=>o.sourceIds.includes(id)));
  for(const id of p.primarySourceIds){
   const source=model.sources.find(s=>s.id===id),retained=cultures.sources.find(s=>s.id===id);
   for(const field of ['kind','url','capture','checked','sha256','sourceContentHash'])assert.equal(source[field],retained[field]);
  }
 }
}
