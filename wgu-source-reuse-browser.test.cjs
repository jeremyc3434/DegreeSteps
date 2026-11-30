/* Native-browser coverage of actual reviewed WGU choices. Synthetic private
 * records and the read-only offline harness require no real account/provider. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {loadData}=require('./scripts/audit-student-confirmations.cjs');
const Catalog=require('./dist/program-catalog.js');
const Sheet=require('./dist/sheet-state.js');
const Journey=require('./dist/journey-engine.js');
const CourseView=require('./dist/course-plan-view.js');
const KEY='degreepath-guide-v3',ORIGIN='http://127.0.0.1:8133';
const OUTPUT=path.join(__dirname,'outputs/wgu-source-reuse/browser');
const {catalog:baseCatalog,models}=loadData();
const catalog=Catalog.attachPublicationIndex(baseCatalog,require('./dist/data/publication-index.json'),require('./dist/data/curriculum-registry.json'));
const model=models.find(item=>item.id==='curriculum-wgu-catalog-19be0ad2d1922f49');
const route=catalog.pathways.find(item=>item.modelId===model?.id);
const targets=[
 {id:'bspsy-introduction-to-communication-connecting-with-others',optionId:'wgu-bspsy-soph-0024-d268',code:'SOPH-0024',receivingCode:'D268',title:'Public Speaking',slug:'public-speaking'},
 {id:'bspsy-influential-communication-through-visual-design-and-storytelling',optionId:'wgu-bspsy-soph-0009-d246',code:'SOPH-0009',receivingCode:'D246',title:'Visual Communications',slug:'visual-communications'}
];
const totals=[{outside:31,university:75,total:106},{outside:34,university:72,total:106},{outside:37,university:69,total:106}];
const text=value=>String(value).replace(/\s+/g,' ').trim();
const row=(page,id)=>page.locator(`tr.course-plan-row[data-requirement="${id}"]`);
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);

function seed(){
 let state=Journey.selectRoute(Journey.initialize(null,null,catalog),route,catalog);
 state=Journey.setPriorCredits(state,'none');
 state.profile={...state.profile,goal:'any-degree',degreeLevel:'bachelor',modality:'online',classroomImportance:'open',priority:'transfer'};
 state.journey.completed=true;
 state.scenarios={};
 for(const target of targets)state=Sheet.setCourse(state,model.id,target.id,target.university.id);
 state.scenarios[model.id]={...Sheet.scenario(state,model.id),providers:['Sophia','Study.com','CLEP'],allowConditional:false,universityRate:137,fees:17};
 state.learning=[
  {id:'synthetic-finished',provider:'Former College',code:'PRIVATE101',title:'Original finished course',credits:4,creditSystem:'quarter',grade:'A',status:'earned',completedOn:'2025-05-01',evaluations:[{programId:'other-program',requirementId:'old-row',status:'confirmed'}]},
  {id:'synthetic-visual-interest',provider:'Sophia',code:'SOPH-0009',title:'Visual Communications',credits:null,creditSystem:null,status:'saved',evaluations:[]}
 ];
 state.sheet.notes={[model.id]:{private:'Synthetic original note remains private and unchanged'}};
 return state;
}

function assertProtected(actual,original,selections){
 assert.deepEqual(actual.learning,original.learning,'Original source quantities, saved interests and other-school awards remain unchanged.');
 assert.deepEqual(actual.sheet.notes,original.sheet.notes);
 const current=actual.scenarios[model.id],before=original.scenarios[model.id];
 for(const name of Object.keys(before).filter(name=>name!=='optionSelections'))assert.deepEqual(current[name],before[name],'Preserve saved preference '+name);
 assert.deepEqual(current.optionSelections,selections,'Only the explicitly applied course pins change.');
}

function fixtureChecks(){
 assert(model&&route,'Use the actual registered WGU Psychology route.');
 assert.equal(model.totalCredits,106);assert.equal(model.creditSystem,'competency-unit');
 assert(Catalog.publishedPlans(catalog,[model]).some(item=>item.id===route.id),'The exact fingerprint-bound route must be published.');
 for(const target of targets){
  const requirement=model.requirements.find(item=>item.id===target.id);
  target.option=requirement?.options.find(item=>item.id===target.optionId);
  target.university=requirement?.options.find(item=>item.provider==='University');
  assert(target.option&&target.university,'Both reviewed and university choices must exist.');
  const option=target.option;
  assert.equal(requirement.code,target.receivingCode);assert.equal(option.title,target.title);assert.equal(option.code,target.code);
  assert.equal(option.evidence,'published');assert.equal(option.credits,3);assert.equal(option.creditSystem,'competency-unit');
  assert.equal(option.sourceCredits,3);assert.equal(option.sourceCreditSystem,'semester');assert.equal(option.courseVersion,5);assert.equal(option.minScore,70);
  target.url=`https://www.sophia.org/online-courses/english-and-communication/${target.slug}/`;
  assert.equal(option.url,target.url);
 }
 const initial=seed(),original=structuredClone(initial),selections=structuredClone(initial.scenarios[model.id].optionSelections);
 let state=initial;
 for(let stage=0;stage<3;stage++){
  const draft=Journey.buildDraft(state,catalog,models),plan=draft.plan;
  assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.totals.accounted,106);
  assert.deepEqual({outside:plan.totals.external,university:plan.totals.institutional,total:plan.totals.accounted},totals[stage]);
  assert.equal(plan.totals.reported,0);assert.equal(plan.totals.confirmed,0);
  assertProtected(draft.state,original,selections);
  const view=CourseView.build(draft,require('./dist/data/course-catalog.json'));
  for(const target of targets.slice(0,stage)){
   const entry=Object.values(view.groups).flat().find(item=>item.requirementId===target.id);
   assert.equal(entry.title,target.title);assert.equal(entry.credits,3);assert.equal(entry.courseUrl,target.url);assert.match(entry.evidenceLabel,/School-listed/);
  }
  if(stage<2){selections[targets[stage].id]=targets[stage].optionId;state=Sheet.setCourse(state,model.id,targets[stage].id,targets[stage].optionId);}
 }
 return {modelId:model.id,stages:totals,sourceCredits:3,sourceCreditSystem:'semester',receivingCreditSystem:'competency-unit',targets:targets.map(({id,optionId,title})=>({id,optionId,title}))};
}

async function bounds(page){
 const size=await page.evaluate(()=>({width:innerWidth,body:document.body.scrollWidth,root:document.documentElement.scrollWidth}));
 assert(size.body<=size.width+1&&size.root<=size.width+1,'The page fits its viewport: '+JSON.stringify(size));
}

async function ledger(page,expected){
 const actual=await page.locator('tr.course-plan-row').evaluateAll(rows=>rows.reduce((sum,row)=>{
  const value=Number(row.querySelector('.course-plan-credits').textContent.trim());
  sum.total+=value;if(row.dataset.kind==='transfer')sum.outside+=value;
  if(['universityRequired','universityReserved'].includes(row.dataset.kind))sum.university+=value;
  return sum;
 },{outside:0,university:0,total:0}));
 assert.deepEqual(actual,expected,'Rendered rows retain the full degree and each three-CU course change.');
 const draft=Journey.buildDraft(await saved(page),catalog,models);
 assert.equal(draft.plan.validation.academicCountsValid,true);assert.equal(draft.plan.totals.accounted,106);
 assert.equal(draft.plan.totals.confirmed,0);assert.equal(draft.plan.totals.reported,0);
 await bounds(page);
}

async function courseRow(page,target){
 const current=row(page,target.id);await current.waitFor({state:'visible'});
 assert.equal(text(await current.locator('.course-plan-name').innerText()),target.title);
 assert.equal(text(await current.locator('.course-plan-credits').innerText()),'3');
 assert.equal(await current.locator('.course-plan-credits').getAttribute('data-degree-unit'),'competency units');
 assert.match(await current.innerText(),/Sophia/);assert.match(await current.innerText(),/School-listed/);
 const link=current.getByRole('link',{name:'Open course at Sophia',exact:true});
 assert(await link.isVisible());assert.equal(await link.getAttribute('href'),target.url);
}

async function run(){
 const fixture=fixtureChecks();
 if(process.argv.includes('--fixtures-only')){console.log(JSON.stringify({fixturesOnly:true,...fixture}));return;}
 const {chromium}=require('playwright'),contexts=[],errors=[],writes=[],remote=[];
 await fs.mkdir(OUTPUT,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 let journeys=0;
 try{
  for(const [device,viewport]of [['desktop',{width:1440,height:1000}],['phone',{width:390,height:844}]]){
   const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'});contexts.push(context);
   await mountOfflineSite(context,{origin:ORIGIN});
   await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===ORIGIN&&url.pathname==='/api/growth/events'&&request.method()==='POST')return route.fulfill({status:202,json:{accepted:true}});
    if(!['GET','HEAD'].includes(request.method())){writes.push({device,method:request.method(),path:url.pathname});return route.fulfill({status:405,json:{error:'Unexpected writes are blocked.'}});}
    if(url.origin!==ORIGIN){remote.push({device,url:request.url()});return route.abort('blockedbyclient');}
    return route.fallback();
   });
   const initial=seed();
   await context.addInitScript(({key,state})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(state));Object.defineProperty(navigator,'doNotTrack',{value:'1',configurable:true});},{key:KEY,state:initial});
   const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push({device,message:error.message}));
   try{
    const response=await page.goto(ORIGIN+'/plan.html',{waitUntil:'networkidle'});assert.equal(response?.status(),200);
    await page.locator('#sheet-workspace:not([hidden])').waitFor();await row(page,targets[0].id).waitFor({state:'visible'});
    await ledger(page,totals[0]);
    const original=await saved(page),selections=structuredClone(original.scenarios[model.id].optionSelections);
    assertProtected(original,initial,selections);
    for(const [index,target]of targets.entries()){
     await row(page,target.id).locator(`[data-compare-row="${target.id}"]`).click();
     const pick=page.locator(`[data-preview-row="${target.id}"][data-option="${target.optionId}"]`);
     await pick.waitFor({state:'visible'});assert(await pick.getByText(target.title,{exact:true}).isVisible());
     await pick.click();await page.locator(`[data-preview-row="${target.id}"][data-option="${target.optionId}"][aria-pressed="true"]`).waitFor();
     const dialog=page.locator('#sheet-dialog-content');
     assert.match(text(await dialog.locator('.sheet-comparison-heading').innerText()),/3 degree competency units/);
     assert.match(text(await pick.locator('.sheet-course-pick-facts').innerText()),/^3 competency units · /);
     const expected=totals[index+1],mix=text(await dialog.locator('[data-comparison-mix]').innerText());
     assert(mix.includes(expected.outside+' outside competency units planned'));assert(mix.includes(expected.university+' university competency units planned'));
     assertProtected(await saved(page),original,selections);await bounds(page);
     await page.screenshot({path:path.join(OUTPUT,`wgu-${target.slug}-preview-${device}.png`)});
     const apply=page.locator(`[data-apply-course="${target.id}"][data-option="${target.optionId}"]`);assert(await apply.isEnabled());await apply.click();
     await page.locator('#close-sheet-dialog').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
     selections[target.id]=target.optionId;await courseRow(page,target);await ledger(page,expected);assertProtected(await saved(page),original,selections);
    }
    await page.reload({waitUntil:'networkidle'});await row(page,targets[0].id).waitFor({state:'visible'});await ledger(page,totals[2]);
    assertProtected(await saved(page),original,selections);
    for(const target of targets){await courseRow(page,target);await row(page,target.id).scrollIntoViewIfNeeded();await page.screenshot({path:path.join(OUTPUT,`wgu-${target.slug}-saved-${device}.png`)});}
    await page.locator('#sheet-toolbar').getByRole('button',{name:'Course preferences',exact:true}).click();
    const form=page.locator('#sheet-options-form');await form.waitFor({state:'visible'});
    assert.deepEqual(await form.locator('[name="providers"]:checked').evaluateAll(nodes=>nodes.map(node=>node.value).sort()),['Sophia','Study.com'].sort());
    assert.equal(await form.locator('[name="providers"][value="Saylor"]').isChecked(),false,'A mapped source does not enable itself.');
    assert.equal(await form.locator('[name="allowConditional"]').isChecked(),false);
    await page.locator('#close-sheet-dialog').click();await page.locator('#sheet-dialog').waitFor({state:'hidden'});
    assertProtected(await saved(page),original,selections);await bounds(page);
    journeys++;console.log(`PASS ${device}: both reviewed WGU Sophia choices apply, add three CUs each and preserve saved original work through reload`);
   }catch(error){await page.screenshot({path:path.join(OUTPUT,`failure-${device}.png`),fullPage:true}).catch(()=>{});throw error;}
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(remote,[]);
  const summary={wguSourceReuseJourneys:journeys,viewports:[1440,390],stages:totals,browserErrors:0,unexpectedWrites:0,realAccounts:0,remoteProviderCalls:0,screenshots:'outputs/wgu-source-reuse/browser'};
  await fs.writeFile(path.join(OUTPUT,'summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary));
 }finally{for(const context of contexts)await context.close();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
