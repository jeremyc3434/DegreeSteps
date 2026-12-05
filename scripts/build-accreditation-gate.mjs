/**
 * Regional accreditation gate (2026-12-01).
 *
 * Every school DegreeSteps shows (Rankings, plans, the program directory, school
 * pages, cost comparisons, campus facts, plan starters, doctoral programs and
 * homeschool options with a declared institutional identity)
 * must resolve to exactly one IPEDS institution whose DAPIP record reports an
 * active institutional accreditation from a regional accreditor: ACCJC, HLC,
 * MSCHE, NECHE, NWCCU, SACSCOC or WSCUC. National-only accreditation (for
 * example DEAC alone) does not pass.
 *
 * Usage: node scripts/build-accreditation-gate.mjs [--check]
 * --check fails when the committed output is stale or any shown school fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadAccreditation} from './accreditation-links.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const REGIONAL=Object.freeze(['ACCJC','HLC','MSCHE','NECHE','NWCCU','SACSCOC','WSCUC']);
export const OUTPUT='dist/data/accreditation-gate.json';
const list=v=>Array.isArray(v)?v:[],normal=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
const read=(file,optional=false)=>{const p=path.join(root,file);if(optional&&!fs.existsSync(p))return null;return JSON.parse(fs.readFileSync(p,'utf8'));};

/** Active regional accreditors in one DAPIP-derived record. An empty list means the school cannot be shown. */
export function regionalAccreditors(record){const regional=record?.regionalInstitutionalAccreditation;if(regional?.status!=='reported-active')return [];return [...new Map(list(regional.agencies).filter(a=>REGIONAL.includes(a.code)&&a.status==='reported-active').map(a=>[a.code,a])).values()];}

/** Every surface that shows a school to students, with the school names it shows. */
export function shownSchools(){
  const surfaces=new Map(),add=(name,surface)=>{const value=String(name||'').trim();if(!value)return;if(!surfaces.has(value))surfaces.set(value,new Set());surfaces.get(value).add(surface);};
  for(const s of list(read('dist/data/college-rankings.json').schools))add(s.name,'rankings');
  const registry=read('dist/data/academic-registry.json');for(const s of list(registry.institutions))add(s.name,'plans');for(const p of list(registry.programs))add(p.school,'plans');
  for(const s of list(read('dist/data/program-catalog.json').schools))add(s.name,'program-directory');
  for(const s of list(read('dist/data/school-insights.json').schools))add(s.name,'school-pages');
  for(const c of list(read('dist/data/campus-facts.json').campuses))add(c.school,'campus-facts');
  for(const s of list(read('dist/data/plan-starters.json').items))add(s.schoolName,'plan-starters');
  for(const p of list(read('dist/data/pathways.json').pathways))if(p.routeType!=='career-guide')add(p.school,'school-pages');
  for(const e of list(read('dist/data/cost-comparisons.json').entries))add(e.school||e.schoolName,'cost-comparisons');
  const doctoral=read('content/doctorates/doctoral-programs.json',true);for(const p of list(doctoral?.programs))add(p.school,'doctoral-programs');
  // State headings can describe a system or funding program. Use only an
  // explicitly reviewed college identity, never a guessed heading-to-school join.
  const homeschoolDirectory=path.join(root,'content/homeschool-states');
  for(const file of fs.readdirSync(homeschoolDirectory).filter(file=>file.endsWith('.json')).sort()){
    for(const state of list(read('content/homeschool-states/'+file))){
      for(const option of [state,...(state.alternative?[state.alternative]:[]),...list(state.additionalOptions)]){
        if(option.institutionName)add(option.institutionName,'homeschool-directory');
      }
    }
  }
  return [...surfaces].map(([name,set])=>({name,surfaces:[...set].sort()})).sort((a,b)=>a.name.localeCompare(b.name));
}

export function buildAccreditationGate(){
  const accreditation=loadAccreditation(root,file=>read(file)),national=read('content/rankings/national/national-facts.json'),rankings=read('dist/data/college-rankings.json'),identities=read('content/accreditation/school-identities.json');
  const source=list(accreditation.sources).find(s=>s.id==='usdoe-dapip-2026-11-30')||null;
  const records=new Map(list(accreditation.records).map(r=>[Number(r.unitId),r]));
  const byName=new Map();const note=(name,unitId,basis)=>{const key=normal(name);if(!key)return;if(!byName.has(key))byName.set(key,new Map());byName.get(key).set(Number(unitId),basis);};
  for(const s of list(rankings.schools))for(const name of [s.name,...list(s.aliases)])note(name,s.unitid,'rankings-reviewed-identity');
  for(const s of list(national.schools))note(s.name,s.unitid,'exact-ipeds-name');
  const pins=new Map(list(identities.pins).map(p=>[normal(p.name),p]));
  const schools=[],failing=[];
  for(const shown of shownSchools()){
    const pin=pins.get(normal(shown.name));let unitId=null,basis=null;
    if(pin){unitId=Number(pin.unitId);basis='reviewed-pin: '+pin.basis;}
    else{const matches=byName.get(normal(shown.name));if(matches?.size===1){[[unitId,basis]]=[...matches];}else if(matches?.size>1){failing.push({...shown,reason:'The name matches more than one IPEDS institution; add a reviewed pin in content/accreditation/school-identities.json.',candidates:[...matches.keys()]});continue;}}
    if(!unitId){failing.push({...shown,reason:'No exact Rankings or IPEDS identity; add a reviewed pin in content/accreditation/school-identities.json.'});continue;}
    const record=records.get(unitId),regional=record?.regionalInstitutionalAccreditation,agencies=regionalAccreditors(record);
    if(!agencies.length){failing.push({...shown,unitId,reason:record?'DAPIP does not report an active regional institutional accreditation for this institution.':'No DAPIP accreditation record for this institution.',status:regional?.status||'not-found'});continue;}
    schools.push({name:shown.name,unitId,identityBasis:basis,surfaces:shown.surfaces,accreditors:agencies.map(a=>({code:a.code,name:a.name,status:a.status,since:a.accreditationDate||null,nextReview:a.reviewDate||null,sourceUrl:a.url})),sourceId:agencies[0].matchBasis==='reviewed-accreditor-link'?agencies[0].sourceIds[0]:source?.id||'usdoe-dapip-2026-11-30',sourceUrl:agencies[0].url,...(agencies[0].accreditorDirectoryUrl?{accreditorDirectoryUrl:agencies[0].accreditorDirectoryUrl,accreditorIdentityBasis:agencies[0].identityBasis}:{}),checkedOn:regional.checkedOn});
  }
  const rankingsHidden=list(rankings.accreditationGate?.hidden);
  return{schemaVersion:1,asOf:accreditation.generatedOn,rule:'Only institutions with an active institutional accreditation from ACCJC, HLC, MSCHE, NECHE, NWCCU, SACSCOC or WSCUC are shown. National-only accreditation does not pass. Program accreditation and licensure are separate and must be checked for the exact program.',regionalAccreditors:REGIONAL,source:source?{id:source.id,title:source.title,url:source.url,checkedOn:source.checkedOn,sha256:source.sha256}:null,summary:{shownSchools:schools.length+failing.length,passing:schools.length,failing:failing.length,rankingsHidden:rankingsHidden.length},schools,failing,rankingsHidden};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const gate=buildAccreditationGate(),check=process.argv.includes('--check'),rendered=JSON.stringify(gate,null,1)+'\n',file=path.join(root,OUTPUT);
  if(gate.failing.length){for(const f of gate.failing)console.error(`Accreditation gate: ${f.name} (${f.surfaces.join(', ')}): ${f.reason}`);if(check)process.exit(1);}
  if(check){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==rendered){console.error(`${OUTPUT} is stale; run node scripts/build-accreditation-gate.mjs`);process.exit(1);}}
  else fs.writeFileSync(file,rendered);
  console.log(`${check?'Checked':'Built'} accreditation gate: ${gate.summary.passing} shown schools pass, ${gate.summary.failing} fail, ${gate.summary.rankingsHidden} hidden from Rankings.`);
}
