/** Adopt the reviewed shared bundle upstream, retaining saved option identities and every academic ledger. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadKit,identityFields,awardFields,clone,stringifyKit} from './pathway-factory/lib.mjs';
import {compileKit,compileProgram,rowsFor} from './pathway-factory/compile.mjs';
import {composeSharedAwards} from './shared-award-composition.mjs';

const ROOT=resolve(import.meta.dirname,'..');
const list=value=>Array.isArray(value)?value:[];
const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,20);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const withoutOptions=row=>Object.fromEntries(Object.entries(row).filter(([key])=>key!=='options'));
const orderedOptions=models=>clone(models.map(model=>({...model,requirements:model.requirements.map(row=>({...row,options:[...row.options].sort((a,b)=>a.id.localeCompare(b.id))}))})));

// Reconcile only the five source-bound options reviewed for this cohort. The
// earlier conditional entries and condition-library text remain in the kit's
// history; unrelated options and unresolved personal conditions are untouched.
const cohortModels=new Set(['accounting','apologetics','religion'].map(name=>'curriculum-liberty-'+name+'-aa-online'));
const resolvedWarnings=new Map([
 ['Confirm Liberty accepts the current provider/ACE course version and recommendation period covering your completion date. Independent source-credit quantities and recommendation windows were not established by this guide review.','Use the independently verified provider/ACE course version and recommendation period shown here; your completion date must fall within the applicable recommendation window.'],
 ['Confirm this exact receiving award applies to your selected degree, catalog and delivery format before purchase. Residency, major, grade and duplicate-credit rules still apply.','This receiving award has been reviewed for this exact online associate degree and catalog. Residency, major, grade and duplicate-credit rules still apply.'],
 ['Exact HIUS 221 award retained from Liberty’s published online transfer guide; confirm individual degree applicability, nonduplication and current source version before purchase.','Exact HIUS 221 placement and the provider course version are independently reviewed for this online associate degree and catalog. Individual grades, original records and nonduplication still apply.'],
 ['Current total charges, proctoring, course recommendation dates and individual approval remain to be confirmed.','Current total charges, proctoring and individual approval remain to be confirmed. Use the reviewed course recommendation dates shown here for your completion date.'],
 ['This receiving-course award was researched for B.S. Criminal Justice — General (Online). Confirm current equivalency, course version, delivery format and application to this exact degree before purchase.',null]
]);
export function reconcileLibertyCohortWarnings(models){
 let updatedOptions=0;
 for(const model of models){
  if(!cohortModels.has(model.id))continue;
  for(const row of model.requirements)for(const option of list(row.options)){
   const biology=row.id==='biol-101'&&option.id==='liberty-named-study-com-sdcm-0001-biol-101';
   const history=model.id!=='curriculum-liberty-accounting-aa-online'&&row.id==='hius-221'&&option.id==='sophia-soph-0022';
   if(!biology&&!history)continue;
   assert(option.evidence==='published'&&option.sharedAwardProvenance?.bundleId==='liberty-shared-online-undergraduate-awards-v1','Only the exact reviewed shared award can resolve prior research warnings.');
   const next=list(option.conditions).flatMap(text=>resolvedWarnings.has(text)?resolvedWarnings.get(text)?[resolvedWarnings.get(text)]:[]:[text]);
   if(!same(next,option.conditions)){option.conditions=next;updatedOptions++;}
  }
 }
 return updatedOptions;
}

function reconcileSourceOwnership(kit){
 const owned=new Map();
 for(const program of kit.programs.filter(p=>cohortModels.has(p.modelId)))for(const source of list(program.sources))owned.set(source.id,source);
 for(const provider of kit.providers.values())for(const source of list(provider.sources))if(source.id.startsWith('shared-'))owned.set(source.id,source);
 let removed=0;
 kit.school.sources=kit.school.sources.filter(source=>{
  if(!owned.has(source.id)||list(kit.school.sourceOverrides).includes(source.id))return true;
  assert.deepEqual(source,owned.get(source.id),'A different source revision needs its own review; do not silently move it.');
  removed++;return false;
 });
 return removed;
}

export async function adoptLibertySharedAwards({base=ROOT,check=false}={}){
 const dir=resolve(base,'content/pathway-kits/liberty'),kit=await loadKit(dir);
 const bundle=JSON.parse(await readFile(resolve(base,'content/reuse/liberty-undergraduate-awards.json'),'utf8'));
 const before=compileKit(kit).doc.models,sourceDefinitionsReconciled=reconcileSourceOwnership(kit),result=composeSharedAwards(before,bundle,{asOf:'2026-12-05'});
 const reconciledWarnings=reconcileLibertyCohortWarnings(result.models);
 const changed=result.models.filter((model,i)=>!same(model,before[i]));
 if(check){assert.equal(changed.length,0,'Adopt the reviewed Liberty shared awards into the canonical kit.');assert.equal(sourceDefinitionsReconciled,0,'Reuse existing program/provider source owners instead of duplicating their evidence in school.json.');return{check:true,modelsChanged:0,addedOptions:0,updatedOptions:0};}
 const sourceIndex=new Map(kit.school.sources.map(source=>[source.id,source]));
 const programs=new Map(kit.programs.map(program=>[program.modelId,program]));
 for(const model of changed){
  const original=before.find(value=>value.id===model.id),program=programs.get(model.id);
  assert(program,'Only an existing canonical program can receive this adoption.');
  const direct=compileProgram(kit,program);
  assert.deepEqual(model.requirements.map(withoutOptions),original.requirements.map(withoutOptions),'Shared awards must not alter requirements, credits, restrictions or prerequisites.');
  const visibleSources=new Map([...kit.providers.values()].flatMap(provider=>list(provider.sources)).concat(kit.school.sources,list(program.sources)).map(source=>[source.id,source]));
  for(const source of model.sources){
   const prior=visibleSources.get(source.id);
   assert(!prior||same(prior,source),'A conflicting original source must be reviewed separately.');
   if(!prior){kit.school.sources.push(clone(source));sourceIndex.set(source.id,source);visibleSources.set(source.id,source);}
  }
  for(const row of model.requirements){
   const old=original.requirements.find(value=>value.id===row.id),requirement=program.requirements.find(value=>value.id===row.id);
   assert(requirement,'The existing program requirement must remain present.');
   assert(old.options.every(option=>row.options.some(value=>value.id===option.id)),'Saved option IDs must not be removed.');
   if(same(row.options,old.options))continue;
   const directRow=direct.requirements.find(value=>value.id===row.id),automatic=rowsFor(kit,program,requirement);
   const placements=requirement.optionRows?list(requirement.optionRows):[...automatic.map(award=>award.id),...directRow.options.slice(automatic.length).map(option=>({inline:clone(option)}))];
   assert(placements.length===directRow.options.length,'Explicit option ordering must remain aligned: '+model.id+'/'+row.id);
   const placementById=new Map(directRow.options.map((option,i)=>[option.id,placements[i]]));
   requirement.optionRows=row.options.flatMap(option=>{
    const oldIndex=old.options.findIndex(value=>value.id===option.id);
    if(oldIndex>=0&&same(option,old.options[oldIndex]))return placementById.has(option.id)?[placementById.get(option.id)]:[];
    assert(oldIndex<0||placementById.has(option.id),'Post-compile reviewed additions must remain independently owned.');
    assert(option.provider!=='University'&&option.sharedAwardProvenance?.bundleId===bundle.id,'Only independently reviewed shared outside awards may be adopted.');
    const course=kit.providers.get(option.provider)?.courses.find(value=>value.code===option.code);
    assert(course,'No new provider identity can be invented during scope adoption.');
    const id='liberty-shared-adoption-dec05-'+digest(model.id+'|'+row.id+'|'+option.id);
    const entry={id,provider:option.provider,code:option.code,status:'published',optionId:option.id,authored:true};
    for(const field of awardFields)if(option[field]!==undefined&&field!=='conditions')entry[field]=clone(option[field]);
    if(option.conditions){
     entry.conditionIds=option.conditions.map(text=>{
      const existing=Object.entries(kit.equivalencies.conditionLibrary).find(([,value])=>value===text)?.[0];
      if(existing)return existing;
      const key='liberty-shared-adoption-'+digest(text);
      assert(kit.equivalencies.conditionLibrary[key]===undefined||kit.equivalencies.conditionLibrary[key]===text,'Condition IDs must not collide.');
      kit.equivalencies.conditionLibrary[key]=text;return key;
     });
    }
    entry.identity={};entry.identityOmit=[];
    for(const field of identityFields){
     if(option[field]!==undefined)entry.identity[field]=clone(option[field]);
     else if(course[field]!==undefined&&course[field]!==null)entry.identityOmit.push(field);
    }
    if(!entry.identityOmit.length)delete entry.identityOmit;
    entry.extra=Object.fromEntries(Object.entries(option).filter(([field])=>!identityFields.includes(field)&&!awardFields.includes(field)&&!['id','provider','code'].includes(field)).map(([field,value])=>[field,clone(value)]));
    entry.scope={programs:[program.slug],catalogs:[program.catalog],levels:[program.level],modalities:[...program.modalities]};
    const existing=kit.equivalencies.equivalencies.findIndex(value=>value.id===id);
    if(existing<0)kit.equivalencies.equivalencies.push(entry);else kit.equivalencies.equivalencies[existing]=entry;
    return [id];
   });
  }
  program.modelSourceIds=model.sources.map(source=>source.id);
 }
 const rebuilt=compileKit(kit).doc.models;
 assert.deepEqual(orderedOptions(rebuilt),orderedOptions(result.models),'The adopted canonical kit must compile to exactly the reviewed course choices and facts.');
 const repeat=composeSharedAwards(rebuilt,bundle,{asOf:'2026-12-05'});
 assert.equal(repeat.report.addedOptions,0);assert.equal(repeat.report.updatedOptions,0);
 assert.equal(JSON.stringify(repeat.models),JSON.stringify(rebuilt),'Recomposition must be byte-order stable for the registry guard.');
 if(changed.length||sourceDefinitionsReconciled){
  await writeFile(resolve(dir,'school.json'),stringifyKit(kit.school,['sources'])+'\n');
  await writeFile(resolve(dir,'equivalencies.json'),stringifyKit(kit.equivalencies,['equivalencies'])+'\n');
  for(const model of changed){const program=programs.get(model.id),{file,...document}=program;await writeFile(resolve(dir,file),stringifyKit(document,['requirements'])+'\n');}
 }
 return{check:false,modelsChanged:changed.length,addedOptions:result.report.addedOptions,updatedOptions:Math.max(result.report.updatedOptions,reconciledWarnings),reconciledWarnings,sourceDefinitionsReconciled,modelIds:changed.map(model=>model.id),held:result.report.held,studentCreditsAwarded:0,publicationDecisionsMade:0};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)console.log(JSON.stringify(await adoptLibertySharedAwards({check:process.argv.includes('--check')})));
