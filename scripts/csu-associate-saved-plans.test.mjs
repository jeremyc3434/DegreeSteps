/** Exercise the public catalog, private worksheet, and saved version using the built CSU release data. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {test} from 'node:test';

const root=resolve(import.meta.dirname,'..');
const require=createRequire(import.meta.url);
const Catalog=require('../dist/program-catalog.js');
const Journey=require('../dist/journey-engine.js');
const Planner=require('../dist/planner.js');
const Sheet=require('../dist/sheet-state.js');
const {publishedFinderRows}=require('../dist/programs.js');
const read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const fetcher=async path=>new Response(await readFile(resolve(root,'dist',path)));
const [base,directory,index,publication,aliases]=await Promise.all([
  read('dist/data/pathways.json'),read('dist/data/program-catalog.json'),
  read('dist/data/curriculum-registry.json'),read('dist/data/publication-index.json'),read('dist/data/degree-link-aliases.json')
]);
const catalog=Catalog.attachPublicationIndex(Catalog.attachRegistry(Catalog.merge(base,directory),index),publication,index);
const published=Catalog.publishedPlans(catalog);
const confirmation=Catalog.confirmationPlans(catalog);
const finder=publishedFinderRows([...published,...confirmation],catalog);

const degrees=[
  {slug:'a-s-business',slots:13},
  {slug:'a-s-information-technology',slots:14}
];
for(const degree of degrees){
  const oldId='columbia-southern-'+degree.slug;
  const reviewedId=oldId+'-reviewed-2026';
  const oldModelId='curriculum-'+oldId;
  const reviewedModelId='curriculum-'+reviewedId;
  const legacy=catalog.pathways.find(route=>route.id===oldId);
  const reviewed=catalog.pathways.find(route=>route.id===reviewedId);
  async function oldModel(){return (await Catalog.loadModels([oldId],{index,fetcher,includeLegacy:false}))[0];}

  test(degree.slug+' retains its exact legacy curriculum, saved choices, notes, progress and older target',async()=>{
    assert.equal(legacy?.modelId,oldModelId);
    assert.equal(publication.confirmationPlans.find(plan=>plan.modelId===oldModelId)?.buildable,true);
    const original=await oldModel();
    assert.equal(original.requirements.filter(Planner.isOpenSlot).length,degree.slots);
    const chosen=original.requirements.find(row=>!Planner.isOpenSlot(row)&&row.options.some(option=>option.provider!=='University'&&option.code));
    const [progress,started]=original.requirements.filter(row=>row.id!==chosen?.id&&!Planner.isOpenSlot(row)&&row.options.some(option=>option.provider==='University'&&option.code&&!option.selectionRequired));
    const slot=original.requirements.find(row=>Planner.isOpenSlot(row)&&Planner.openSlotPlaceholder(row,row.options.find(option=>option.provider==='University')));
    assert(progress&&started&&slot&&chosen);
    const originalSelection=chosen.options.find(option=>option.provider!=='University');
    const options=([progress,started]).map(row=>row.options.find(option=>option.provider==='University'));
    let saved=Journey.selectRoute(Journey.initialize(null,null,catalog),legacy,catalog);
    saved=Sheet.setCourse(saved,original.id,chosen.id,originalSelection.id);
    saved=Sheet.setSlotChoice(saved,original.id,slot.id,{code:'MY-COLLEGE-101',title:'My previous arts class',credits:3});
    saved=Sheet.setNote(saved,original.id,slot.id,'Private note from my earlier worksheet');
    saved=Sheet.recordProgress(saved,original,progress,options[0],'completed',{completedOn:'2026-12-06'});
    saved=Sheet.recordProgress(saved,original,started,options[1],'in-progress');
    const prior=Journey.buildDraft(saved,catalog,[original]);
    saved.targetIdentity=Catalog.targetIdentity(saved,prior);
    saved=Catalog.rememberPlan(saved,prior);
    const restored=Journey.initialize(JSON.stringify(saved),null,catalog);
    assert.equal(restored.selectedPathwayId,legacy.id);
    assert.equal(Catalog.resolveTarget(restored,catalog).state.selectedPathwayId,legacy.id,'The old route is never used as a format-switch parent');
    assert.deepEqual(restored.targetIdentity,saved.targetIdentity);
    assert.deepEqual(restored.scenarios,saved.scenarios);
    assert.deepEqual(restored.sheet.notes,saved.sheet.notes);
    assert.deepEqual(restored.sheet.slotChoices,saved.sheet.slotChoices);
    assert.deepEqual(restored.learning,saved.learning);
    assert.deepEqual(restored.whatIf.snapshots,saved.whatIf.snapshots);
    const resumed=Journey.buildDraft(restored,catalog,[original]);
    assert.equal(resumed.program.id,original.id);
    assert.equal(resumed.plan.rows.find(row=>row.requirementId===chosen.id).option.id,originalSelection.id);
    assert(resumed.match.completed.some(record=>record.requirementId===progress.id));
    assert(resumed.state.learning.some(record=>record.status==='in-progress'&&record.code===options[1].code));

    const earlier=structuredClone(saved);
    delete earlier.targetIdentity;
    delete earlier.selectedPathwayId;
    delete earlier.profile.pathwayId;
    assert.equal(Journey.initialize(JSON.stringify(earlier),null,catalog).selectedPathwayId,legacy.id,'Earlier name-only saved profiles still resolve to the legacy route');
  });

  test(degree.slug+' exposes only its reviewed entrant plan and keeps old private history separate',async()=>{
    assert.equal(reviewed?.modelId,reviewedModelId);
    assert.equal(reviewed.supersedesRouteId,legacy.id);
    assert(!reviewed.parentId);
    const sameDegree=route=>route.school===reviewed.school&&route.title===reviewed.title&&route.level===reviewed.level;
    for(const routes of [published,finder,Catalog.planLibraryRoutes(catalog)])assert.deepEqual(routes.filter(sameDegree).map(route=>route.id),[reviewed.id]);
    assert(confirmation.some(route=>route.id===legacy.id));
    assert(Catalog.canOpenPublicPlan(legacy,catalog),'Existing exact confirmation-plan URLs still open the historical worksheet');
    const [newModel]=await Catalog.loadModels([reviewed.id],{index,fetcher,includeLegacy:false});
    assert.equal(newModel.supersedesModelId,oldModelId);
    assert.equal(newModel.requirements.filter(Planner.isOpenSlot).length,0);

    const original=await oldModel(),slot=original.requirements.find(Planner.isOpenSlot);
    let state=Journey.selectRoute(Journey.initialize(null,null,catalog),legacy,catalog);
    state=Sheet.setSlotChoice(state,original.id,slot.id,{code:'PRIVATE101',title:'Existing choice',credits:3});
    const oldDraft=Journey.buildDraft(state,catalog,[original]);
    state=Catalog.rememberPlan(state,oldDraft);
    const next=Journey.selectRoute(state,reviewed,catalog);
    assert.equal(next.selectedPathwayId,reviewed.id);
    assert.equal(Sheet.slotChoice(next,newModel.id,slot.id),null);
    assert.equal(Sheet.slotChoice(next,original.id,slot.id).code,'PRIVATE101');
    const identity=state.whatIf.snapshots[0].targetIdentity;
    const resumed=Sheet.restoreTarget(next,identity,catalog);
    assert.equal(Journey.buildDraft(resumed,catalog,[original,newModel]).program.id,original.id);
    const official=aliases.aliases.filter(alias=>alias.pathwayId===reviewed.id&&alias.modelId===newModel.id);
    assert(official.length);
    for(const alias of official){
      assert(newModel.sources.some(source=>source.url===alias.sourceUrl));
      const url=new URL(alias.url);
      assert(!url.hash&&!url.search);
      assert.equal(aliases.aliases.filter(item=>item.url.replace(/\/+$/,'')===url.href.replace(/\/+$/,'')).length,1);
    }
  });
}
