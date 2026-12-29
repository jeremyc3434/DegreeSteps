/* Exercise the actual finder UI with local catalog assets and no network or writes. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('./dist/program-catalog.js'),P=require('./dist/program-opportunities.js'),{publishedFinderRows}=require('./dist/programs.js');
const registry=require('./dist/data/curriculum-registry.json'),publication=require('./dist/data/publication-index.json'),library=require('./dist/data/plan-library-index.json');
const catalog=C.attachPublicationIndex(C.attachRegistry(C.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),registry),publication,registry),approved=publication.plans.filter(plan=>plan.publicationReady===true),expectedSchools=[...new Set(approved.map(plan=>registry.models.find(model=>model.id===plan.modelId).school))].sort();
const expectedModels=[...new Set(approved.map(plan=>plan.modelId))],allCount=expectedModels.length+' course plans · '+expectedSchools.length+' schools';
const retained=require('./test-support/fixtures/bulk-factory/released-45-83eb4ad.json').models,additions=require('./test-support/fixtures/degree-expansion/nov27-complete-degree-cohort.json').cases;
const growth=require('./test-support/fixtures/degree-expansion/dec06-reviewed-growth.json').programs;
const sports=require('./test-support/fixtures/degree-expansion/dec07-sport-management.json').programs;
const csuAssociates=require('./test-support/fixtures/degree-expansion/dec07-csu-associates.json').programs;
const umgcAIApplications='umgc-bachelor-of-science-in-artificial-intelligence-ai-applications';
const wguAIEngineering='wgu-bs-ai-engineering-reviewed';
const purdueGlobal=require('./test-support/fixtures/degree-expansion/dec10-purdue-global.json').programs;
const expectedReviewedIds=[...retained.map(model=>model.modelId),...additions.map(model=>model.modelId),
 'curriculum-wgu-catalog-361f89603efa8208','curriculum-liberty-business-aa-online-univ104','curriculum-liberty-psychology-aa-online-univ104',
 'curriculum-liberty-criminal-justice-aa-online-univ104','curriculum-liberty-apologetics-aa-online-univ104',
 'curriculum-liberty-religion-aa-online-univ104','curriculum-liberty-accounting-aa-online-univ104',
 'curriculum-snhu-bs-business-administration','curriculum-snhu-ba-psychology','curriculum-snhu-bs-information-technologies','curriculum-snhu-bs-healthcare-administration','curriculum-snhu-bs-criminal-justice','curriculum-snhu-bs-accounting','curriculum-snhu-bs-finance','curriculum-snhu-bs-marketing','curriculum-snhu-bs-human-resource-management','curriculum-snhu-bs-operations-management','curriculum-snhu-bs-cybersecurity','curriculum-snhu-bs-computer-science','curriculum-snhu-bs-data-analytics','curriculum-snhu-ba-communication','curriculum-snhu-ba-english','curriculum-snhu-ba-human-services','curriculum-snhu-ba-sociology','curriculum-snhu-ba-history','curriculum-snhu-bs-health-sciences','curriculum-umgc-bachelor-of-science-in-human-resource-management',
 'curriculum-umgc-bachelor-of-science-in-marketing','curriculum-umgc-bachelor-of-science-in-accounting','curriculum-umgc-bachelor-of-science-in-psychology','curriculum-umgc-bachelor-of-science-in-criminal-justice','curriculum-umgc-bachelor-of-science-in-health-services-management','curriculum-umgc-bachelor-of-science-in-computer-science','curriculum-umgc-bachelor-of-science-in-cybersecurity-technology','curriculum-umgc-bachelor-of-science-in-cybersecurity-management-and-policy','curriculum-umgc-bachelor-of-science-in-data-science','curriculum-umgc-bachelor-of-science-in-computer-information-systems','curriculum-umgc-bachelor-of-arts-in-communication-studies','curriculum-umgc-bachelor-of-science-in-social-science','curriculum-umgc-bachelor-of-arts-in-history','curriculum-liberty-business-finance-bs-online','curriculum-liberty-business-hrm-bs-online','curriculum-liberty-business-marketing-analytics-bs-online','curriculum-liberty-criminal-justice-homeland-security-bs-online','curriculum-liberty-information-systems-bs-online','curriculum-liberty-interdisciplinary-studies-bs-online','curriculum-liberty-paralegal-studies-bs-online','curriculum-liberty-political-science-bs-online',
 ...growth.map(model=>model.modelId),...sports.map(model=>model.modelId),...csuAssociates.map(model=>model.modelId),'curriculum-'+umgcAIApplications,'curriculum-'+wguAIEngineering,...purdueGlobal.map(model=>model.modelId),'curriculum-excelsior-bps-business-and-management','curriculum-excelsior-bs-national-security-no-concentration','curriculum-excelsior-bs-health-sciences-no-concentration','curriculum-excelsior-bs-business-accounting','curriculum-excelsior-bs-business-finance','curriculum-excelsior-bs-business-human-resources-management','curriculum-excelsior-bs-business-marketing','curriculum-purdue-global-bs-sustainability','curriculum-purdue-global-bs-professional-studies','curriculum-purdue-global-bs-health-care-administration','curriculum-purdue-global-bs-aviation-management','curriculum-purdue-global-bs-accounting-and-analytics','curriculum-purdue-global-bs-cybersecurity','curriculum-umpi-ba-business-leadership','curriculum-umpi-ba-business-project-management','curriculum-umpi-ba-business-accounting','curriculum-umpi-ba-business-marketing','curriculum-umpi-ba-psychology','curriculum-umpi-ba-criminal-justice','curriculum-capella-bs-business-administration-flexpath'].sort();
const publishedLibertyCount=expectedModels.filter(id=>registry.models.find(model=>model.id===id).school==='Liberty University').length;
const source=fs.readFileSync('dist/programs.js','utf8'),html=fs.readFileSync('dist/programs.html','utf8'),original=JSON.stringify({version:3,selectedPathwayId:'umpi-catalog-22746d64f0509cd3',profile:{goal:'teacher',degreeLevel:'master',modality:'online'},learning:[{id:'private-quarter-course',credits:4,creditSystem:'quarter',status:'saved'}],sheet:{notes:{private:'Keep my note'}}});
function fixture(search='',options={}){
 const nodes=new Map(),clicks=[],events=new Map(),writes=[],requests=[],location={search};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,value:'',checked:false,hidden:false,open:false,innerHTML:'',textContent:'',dataset:{},handlers:new Map(),setAttribute(){},querySelector(){return node(id+'-child');},addEventListener(type,fn){if(!this.handlers.has(type))this.handlers.set(type,[]);this.handlers.get(type).push(fn);},focus(){},showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(id);};
 for(const match of html.matchAll(/<select\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g))node(match[1]).options=[...match[2].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map(option=>({value:option[1],textContent:option[2]}));
 const payloads={'data/pathways.json':require('./dist/data/pathways.json'),'data/program-catalog.json':require('./dist/data/program-catalog.json'),'data/opportunity-catalog.json':require('./dist/data/opportunity-catalog.json'),'data/credit-sources.json':require('./dist/data/credit-sources.json'),'data/plan-library-index.json':library,'data/plan-freshness.json':{plans:{}},'data/baseline-index.json':require('./dist/data/baseline-index.json')};
 Object.assign(payloads,options.payloads||{});
 const context={console,URLSearchParams,location,history:{replaceState(_state,_title,url){location.search=new URL(url,'https://degreesteps.test/').search;}},document:{getElementById:node,querySelectorAll:()=>[],addEventListener(type,fn){if(type==='click')clicks.push(fn);}},window:{DegreeProgramOpportunities:P,dispatchEvent(){},addEventListener(type,fn){events.set(type,fn);}},DegreeProgramCatalog:{...C,loadIndex:async()=>catalog},localStorage:{getItem:()=>original,setItem(...args){writes.push(args);}},fetch:async url=>{requests.push(url);return{ok:!options.unavailable?.includes(url),json:async()=>{if(options.invalidJSON?.includes(url))throw new SyntaxError('Synthetic invalid JSON');return payloads[url];}};},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}};
 if(options.starterSchools)context.window.DegreePlanStarterDiscovery={mount:()=>({schoolNames:()=>options.starterSchools,update(){}})};
 vm.runInNewContext(source,context);
 const ready=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(node('program-error').textContent,'');};
 const shown=()=>[...node('program-results').innerHTML.matchAll(/data-program="([^"]+)"/g)].map(match=>match[1]);
 const press=(id,dataset={})=>{const button={id,dataset,hasAttribute:name=>name==='data-clear-all'&&Object.hasOwn(dataset,'clearAll'),closest:selector=>selector==='button'?button:null};for(const fn of clicks)fn({target:button,button:0});};
 const change=(id,value)=>{node(id).value=value;for(const fn of node('program-filters').handlers.get('change')||[])fn({target:node(id)});};
 const openPlan=id=>{let prevented=false;const link={closest:selector=>selector==='[data-program]'?{dataset:{program:id}}:null,getAttribute:()=> 'portal.html?usePlan='+id},target={closest:selector=>selector==='a.pf-open-plan'?link:null};for(const fn of clicks)fn({target,button:0,preventDefault(){prevented=true;}});return prevented;};
 return{ready,node,shown,press,change,openPlan,writes,requests,location,pop(search){location.search=search;events.get('popstate')?.();}};
}

function showAll(finder){
 let count=finder.shown().length;
 while(count<expectedModels.length){
  finder.press('program-more');
  const next=finder.shown().length;
  assert(next>count,'Show more must reveal the next page of reviewed plans');
  count=next;
 }
 assert.equal(count,expectedModels.length);
}

test('the finder selects one exact published model and leaves every incoming route alias intact',()=>{
 const before=catalog.pathways.length,rows=publishedFinderRows(catalog.pathways,catalog);
 assert.deepEqual(rows.map(route=>route.modelId).sort(),expectedReviewedIds,'The finder retains every prior reviewed degree and includes the exact new cohorts');
 assert.deepEqual(rows.map(route=>route.modelId).sort(),[...expectedModels].sort());
 assert.equal(new Set(rows.map(route=>route.modelId)).size,rows.length);
 assert.deepEqual([...new Set(rows.map(route=>route.school))].sort(),expectedSchools);
 assert.equal(new Set(retained.map(model=>model.school)).size,4,'The four original schools retain their published plans');
 const maol=rows.filter(route=>route.modelId==='curriculum-umpi-maol-yourpace');assert.equal(maol.length,1);assert.equal(maol[0].id,'umpi-maol');assert(catalog.pathways.some(route=>route.id==='umpi-catalog-22746d64f0509cd3'));assert.equal(catalog.pathways.length,before);
 assert(!rows.some(route=>['curriculum-liberty-business-aa-online','curriculum-liberty-psychology-aa-online','curriculum-liberty-criminal-justice-aa-online','curriculum-liberty-apologetics-aa-online','curriculum-liberty-religion-aa-online','curriculum-liberty-accounting-aa-online'].includes(route.modelId)));assert.deepEqual(rows.filter(route=>route.school==='University of Phoenix').map(route=>route.modelId).sort(),additions.filter(model=>model.modelId.startsWith('curriculum-phoenix-')).map(model=>model.modelId).sort(),'Only the four reviewed Phoenix graduate editions are public');assert.deepEqual(publishedFinderRows(rows,{publicationIndex:{plans:[]}}),[],'Without publication proof a complete-looking card cannot be offered');
 const marketingId='curriculum-tesu-bsba-marketing',marketing=Object.values(library.plans).find(plan=>plan.modelId===marketingId);assert(registry.models.some(model=>model.id===marketingId),'Marketing remains in the academic research inventory');assert.equal(marketing?.tier,'confirmation');assert.equal(marketing.published,false,'The unresolved formal MAR-3060 requirement keeps Marketing out of public starting plans');assert(!approved.some(plan=>plan.modelId===marketingId));assert(!rows.some(route=>route.modelId===marketingId));
});

test('the finder returns the reviewed sport management degrees for either spelling',async()=>{
 for(const query of ['sport management','Sports Management']){
  const finder=fixture('?q='+encodeURIComponent(query));await finder.ready();
  assert.deepEqual(finder.shown().sort(),sports.map(program=>program.pathwayId).sort());
  assert.equal(finder.writes.length,0);
 }
});

test('online AI bachelor searches find the reviewed UMGC AI Applications track under technology',async()=>{
 for(const q of ['artificial intelligence','AI Applications']){
  const filters=new URLSearchParams({q,school:'University of Maryland Global Campus',level:'bachelor',format:'online',subject:'technology'});
  const finder=fixture('?'+filters);await finder.ready();
  assert.deepEqual(finder.shown(),[umgcAIApplications]);
  assert.match(finder.node('program-results').innerHTML,/Bachelor of Science in Artificial Intelligence — AI Applications/);
  assert.equal(finder.writes.length,0);
 }
});

test('the online technology finder exposes the reviewed WGU AI Engineering bachelor',async()=>{
 const filters=new URLSearchParams({q:'AI Engineering',school:'Western Governors University',level:'bachelor',format:'online',subject:'technology'});
 const finder=fixture('?'+filters);await finder.ready();
 assert.deepEqual(finder.shown(),[wguAIEngineering]);
 assert.match(finder.node('program-results').innerHTML,/AI Engineering/);
 assert.equal(finder.writes.length,0);
});

test('the actual finder reports the complete published set and renders no held cards or duplicate models',async()=>{
 const f=fixture();await f.ready();assert.equal(f.node('program-count').textContent,allCount);assert.equal(f.node('program-more-filters').open,false);assert.equal(f.node('program-active-filters').hidden,true);
 const schoolOptions=[...f.node('program-school').innerHTML.matchAll(/<option value="([^"]+)"/g)].map(match=>match[1]);assert.deepEqual(schoolOptions,expectedSchools);showAll(f);
 const modelIds=f.shown().map(id=>catalog.pathways.find(route=>route.id===id)?.modelId);assert.equal(new Set(modelIds).size,expectedModels.length);assert.deepEqual(modelIds.sort(),[...expectedModels].sort());assert(!f.node('program-results').innerHTML.includes('Needs school confirmation'));assert.equal(f.node('program-legend').hidden,true);assert.equal(f.writes.length,0);
 assert.match(f.node('program-coverage-child').innerHTML,/request-plan\.html/);assert.match(f.node('program-coverage-child').innerHTML,/degree-audit\.html/,'A different degree remains possible through the scratch builder');
});

test('starter-only schools stay filterable without inflating the reviewed-school coverage claim',async()=>{
 const starterOnly=['Upper Iowa University','University of the Cumberlands'],f=fixture('',{starterSchools:[...starterOnly,expectedSchools[0]]});await f.ready();
 const choices=[...f.node('program-school').innerHTML.matchAll(/<option value="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(choices,[...new Set([...expectedSchools,...starterOnly])].sort());
 assert.match(f.node('program-coverage-child').innerHTML,new RegExp(expectedModels.length+' complete, reviewed degree plans at '+expectedSchools.length+' schools'));
 assert.equal(f.node('program-count').textContent,allCount);assert.equal(f.writes.length,0);
 f.change('program-school',starterOnly[0]);assert.equal(f.node('program-school').value,starterOnly[0]);assert.deepEqual(f.shown(),[]);assert.equal(f.writes.length,0);
});

test('old confirmation URLs cannot reveal drafts, add a redundant chip or keep More filters open',async()=>{
 for(const confirm of ['0','1']){const f=fixture('?confirm='+confirm);await f.ready();assert.equal(f.node('program-count').textContent,allCount);assert.equal(f.node('program-more-filters').open,false);assert.equal(f.node('program-active-filters').hidden,true);assert.equal(f.node('program-more-summary').textContent,'More filters');f.change('program-school','Liberty University');assert.equal(f.node('program-count').textContent,publishedLibertyCount+' course plans · 1 school');assert.equal(retained.filter(model=>model.school==='Liberty University').length,10);assert.equal(publishedLibertyCount,29);f.press('',{clearAll:''});assert.equal(f.node('program-count').textContent,allCount);assert.equal(f.node('program-more-filters').open,false);assert.equal(f.location.search,'');assert.equal(f.writes.length,0);}
 assert.match(html,/<input[^>]+id="program-confirm"[^>]+hidden[^>]+disabled/);assert(!html.includes('Include plans that need school confirmation'));
});

test('current fit filters and catalog-alias search work without changing the saved degree or student records',async()=>{
 const f=fixture('?school=Western+Governors+University&level=master&cbe=1&billing=subscription');await f.ready();const newWguGraduateCount=growth.filter(item=>item.school==='Western Governors University'&&item.level==='master').length;assert.equal(f.node('program-count').textContent,(4+newWguGraduateCount)+' course plans · 1 school');assert(f.shown().every(id=>catalog.pathways.find(route=>route.id===id)?.level==='master'));assert.equal(f.node('program-more-filters').open,true);
 f.pop('?q=umpi-catalog-22746d64f0509cd3');assert.deepEqual(f.shown(),['umpi-maol']);assert.equal(f.node('program-more-filters').open,false);assert.equal(f.writes.length,0);assert.equal(JSON.parse(original).selectedPathwayId,'umpi-catalog-22746d64f0509cd3');assert.match(f.node('program-results').innerHTML,/portal\.html\?usePlan=umpi-maol/);
});

test('a saved route alias opens the same actual degree without a false switch warning',async()=>{
 const f=fixture();await f.ready();assert.equal(f.openPlan('umpi-maol'),false,'The catalog alias and canonical card refer to the same actual model');assert.equal(f.node('program-switch-dialog').open,false);assert.equal(f.writes.length,0);assert.equal(f.openPlan('tesu-ba-english'),true,'Changing to a different actual model still asks before replacing the active plan');assert.equal(f.node('program-switch-dialog').open,true);assert.equal(f.writes.length,0);assert.equal(JSON.parse(original).selectedPathwayId,'umpi-catalog-22746d64f0509cd3');
});

const baselinePath='data/baseline-index.json',libraryPath='data/plan-library-index.json';
const currentBaselines=require('./dist/data/baseline-index.json');
const finderRoutes=publishedFinderRows(catalog.pathways,catalog);
const baselineFor=id=>Object.values(currentBaselines.baselines).find(item=>item.pathwayId===id);
function checkSplit(f,route){
 const b=baselineFor(route.id);assert(b,route.id+' has a researched baseline');
 f.pop('?q='+encodeURIComponent(route.id));
 assert.deepEqual(f.shown(),[route.id]);
 const html=f.node('program-results').innerHTML;
 assert(html.includes('style="flex-grow:'+b.summary.transferCredits+'"'),route.id+' outside split');
 assert(html.includes('style="flex-grow:'+b.summary.universityCredits+'"'),route.id+' university split');
 assert(!/NaN|Infinity%/.test(html),route.id+' has finite displayed quantities');
}

test('the complete finder uses compact splits for every published card without requesting full baselines',async()=>{
 const f=fixture();await f.ready();assert.equal(f.node('program-count').textContent,allCount);
 assert.equal(f.requests.filter(url=>url===baselinePath).length,0);
 showAll(f);
 for(const route of finderRoutes)checkSplit(f,route);
 const maol=finderRoutes.find(route=>route.modelId==='curriculum-umpi-maol-yourpace');checkSplit(f,maol);
 assert(f.node('program-results').innerHTML.includes('style="flex-grow:0"'),'Zero outside credit is a known split, not a missing value');
 assert.deepEqual(f.writes,[]);
});

test('a missing split beyond the first page requests fallback once and restores its real quantities',async()=>{
 const probe=fixture();await probe.ready();const firstPage=new Set(probe.shown()),route=finderRoutes.find(route=>!firstPage.has(route.id));assert(route,'Fixture includes more than30 published plans');
 const partial=structuredClone(library);delete partial.plans[route.id].start;
 const otherSchool=finderRoutes.find(item=>item.school!==route.school).school;
 const f=fixture('?school='+encodeURIComponent(otherSchool),{payloads:{[libraryPath]:partial}});await f.ready();
 assert(!f.shown().includes(route.id),'The fallback route is outside the active school filter as well as the first page');
 assert.equal(f.requests.filter(url=>url===baselinePath).length,1,'All listed plans are checked before applying search, school or pagination filters');
 checkSplit(f,route);assert.deepEqual(f.writes,[]);
});

test('missing starts on held plans and unused aliases do not cause a redundant baseline request',async()=>{
 const partial=structuredClone(library),listed=new Set(finderRoutes.map(route=>route.id));let removed=0;
 for(const [id,entry]of Object.entries(partial.plans))if(!listed.has(id)){delete entry.start;removed++;}
 assert(removed>0,'Fixture retains research/alias entries outside the published finder');
 const f=fixture('',{payloads:{[libraryPath]:partial}});await f.ready();
 assert.equal(f.node('program-count').textContent,allCount);assert(!f.requests.includes(baselinePath));assert.deepEqual(f.writes,[]);
});

test('missing, nonnumeric and zero-total published starts keep the existing researched fallback',async()=>{
 const route=finderRoutes[0];
 for(const start of [undefined,{outside:null,university:39,total:120},{outside:'81',university:39,total:120},{outside:81,university:39,total:0}]){
  const partial=structuredClone(library);partial.plans[route.id].start=start;
  const f=fixture('',{payloads:{[libraryPath]:partial}});await f.ready();
  assert.equal(f.requests.filter(url=>url===baselinePath).length,1);checkSplit(f,route);assert.deepEqual(f.writes,[]);
 }
});

test('unavailable or invalid-JSON compact indexes still recover all published splits from baselines',async()=>{
 for(const options of [{unavailable:[libraryPath]},{invalidJSON:[libraryPath]}]){
  const f=fixture('',options);await f.ready();assert.equal(f.node('program-count').textContent,allCount);
  assert.equal(f.requests.filter(url=>url===baselinePath).length,1);
  for(const route of finderRoutes)checkSplit(f,route);
  assert.deepEqual(f.writes,[]);
 }
});

test('fallback never replaces a valid compact split and retains a missing-total legacy summary',async()=>{
 const [valid,missing]=finderRoutes,partial=structuredClone(library);delete partial.plans[missing.id].start;
 const baseline=structuredClone(baselineFor(missing.id));delete baseline.summary.totalCredits;
 const poison=structuredClone(baselineFor(valid.id));poison.summary.transferCredits=999;poison.summary.universityCredits=999;poison.summary.totalCredits=1998;
 const f=fixture('',{payloads:{[libraryPath]:partial,[baselinePath]:{baselines:{poison,baseline}}}});await f.ready();
 assert.equal(f.requests.filter(url=>url===baselinePath).length,1);checkSplit(f,valid);checkSplit(f,missing);assert.deepEqual(f.writes,[]);
});

test('a failed fallback keeps every plan usable and unknown shares out of percentage filtering',async()=>{
 const route=finderRoutes.find(route=>library.plans[route.id].start.outside>0),partial=structuredClone(library);delete partial.plans[route.id].start;
 const f=fixture('',{payloads:{[libraryPath]:partial},unavailable:[baselinePath]});await f.ready();assert.equal(f.node('program-count').textContent,allCount);
 f.pop('?sort=outside');showAll(f);assert.equal(f.shown().at(-1),route.id,'A missing share sorts behind known values, including known zero outside credit');
 f.pop('?q='+encodeURIComponent(route.id));assert.deepEqual(f.shown(),[route.id]);assert(!f.node('program-results').innerHTML.includes('class="pf-split"'),'Unavailable split is not invented or displayed as zero');
 assert.match(f.node('program-results').innerHTML,/href="portal\.html\?(?:usePlan|school)=/,'The plan remains clickable through its existing portal link');
 f.change('program-share','50');assert.deepEqual(f.shown(),[],'An unknown percentage cannot satisfy a minimum-share filter');
 assert.equal(f.requests.filter(url=>url===baselinePath).length,1);assert.deepEqual(f.writes,[]);
});
