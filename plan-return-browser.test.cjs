/* The real worksheet, checklist and account-save dialog with a synthetic local course. */
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const Sheet = require('./dist/sheet-state.js');
const Journey = require('./dist/journey-engine.js');
const Catalog = require('./dist/program-catalog.js');
const catalog = Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
const origin = 'http://127.0.0.1:8133';
const key = 'degreepath-guide-v3';

async function run(browser,width) {
  const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    await mountOfflineSite(context,{origin});
    await context.route(origin+'/api/auth/status',route=>route.fulfill({json:{configured:true,providers:['email','google']}}));
    await context.route(origin+'/api/portal/session',route=>route.fulfill({json:{user:null,authConfigured:true}}));
    const state = Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),
      catalog.pathways.find(route=>route.modelId==='tesu-general-management')),null,catalog);
    state.profile.hasPrior='none';
    state.learning=[{id:'taking-writing',provider:'Sophia',code:'SOPH-0015',title:'English Composition I',credits:3,
      creditSystem:'semester',status:'in-progress',evaluations:[]}];
    await context.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key,state});
    await context.addInitScript(()=>{
      window.worksheetEvents=[];
      window.addEventListener('DegreeSteps:growth',e=>{
        if(['worksheet_ready','save_requested','save_auth_started','save_dismissed','save_failed','account_plan_saved'].includes(e.detail.event))
          window.worksheetEvents.push(e.detail);
      });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/plan.html');
    await page.locator('tr.course-plan-row').first().waitFor({timeout:60000});
    const header=page.locator('#plan-next-action');
    assert.equal(await header.getAttribute('data-next-action'),'taking');
    assert.match(await header.locator('.primary').getAttribute('href'),/record=taking-writing/);
    assert.equal(await header.locator('.plan-return-task').count(),2);
    assert.equal(await page.locator('[data-degree-active]').textContent(),'3');
    assert.ok((await page.locator('[data-summary-cost]').textContent()).trim().length);
    await page.waitForFunction(()=>window.worksheetEvents.some(item=>item.event==='worksheet_ready'));
    const progress=page.locator('#sheet-titlebar .degree-progress');
    assert(await progress.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight-72),'Actual progress is visible above the phone navigation');
    const rows=page.locator('tr.course-plan-row');
    const totalRows=await rows.count();
    await progress.locator('[data-progress-filter="in-progress"]').click();
    const clear=page.locator('.plan-filter-clear');
    assert(await clear.evaluate(el=>el===document.activeElement));
    assert.equal(await rows.count(),1);
    assert.match(await rows.first().innerText(),/English Composition I/i);
    await clear.click();
    assert.equal(await rows.count(),totalRows);
    const shortcuts=header.locator('.plan-tasks');
    assert(!await shortcuts.evaluate(el=>el.open));
    await shortcuts.locator('summary').click();
    await header.locator('[data-open-plan-save]').click();
    await page.locator('#degree-plan-save-dialog[open] [data-plan-save-signin]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#degree-plan-save-dialog[open]').waitFor({state:'detached'});
    const task=header.locator('.plan-return-task').first();
    const taskId=await task.getAttribute('data-plan-task');
    await task.focus();
    await page.keyboard.press('Enter');
    const details=page.locator('#sheet-task-panel[open] [data-dc-open="task:'+taskId+'"][open]');
    await details.waitFor();
    assert.ok(await details.locator('summary').evaluate(el=>document.activeElement===el));
    await details.locator('textarea').fill('Unsubmitted note');
    await header.locator('[data-plan-task=""]').click();
    assert.equal(await details.locator('textarea').inputValue(),'Unsubmitted note');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.deepEqual(await page.evaluate(()=>window.worksheetEvents),[
      {event:'worksheet_ready',context:'workspace'},
      {event:'save_dismissed',context:'workspace'}
    ]);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px returning course, credit progress, estimate, save review and focused private checklist');
  } finally {await context.close();}
}

function seed(kind){
  const model=kind==='transfer-cutoff'?'curriculum-wgu-catalog-ecceaa488637ac83':kind==='enrollment'?'curriculum-liberty-history-bs-online':'tesu-general-management';
  const route=catalog.pathways.find(item=>item.modelId===model);
  let state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);
  state.profile.hasPrior=kind==='past-courses'?'some':'none';
  if(kind==='transfer-cutoff'){
    state.profile.learnerStage='enrolled';
    state.profile.currentSchool=route.school;
    state.journey.answers={...state.journey.answers,prior:'none'};
  }
  if(kind==='final-review'){
    state.scenarios[state.selectedPathwayId]={providers:[]};
    const draft=Journey.buildDraft(state,catalog,[require('./dist/data/tesu.json')]);
    for(const row of draft.plan.rows){
      const requirement=draft.program.requirements.find(item=>item.id===row.requirementId);
      state=Sheet.recordProgress(state,draft.program,requirement,row.option,'completed');
    }
  }
  return state;
}

async function testStep(browser,width,kind){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    await mountOfflineSite(context,{origin});
    await context.route(origin+'/api/portal/session',route=>route.fulfill({json:{user:null,authConfigured:true}}));
    await context.addInitScript(({key,state})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));
    },{key,state:seed(kind)});
    const page=await context.newPage(),errors=[],navigations=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(req.isNavigationRequest()&&req.frame()===page.mainFrame())navigations.push(req.url());});
    await page.goto(origin+'/plan.html');
    await page.locator('tr.course-plan-row').first().waitFor({timeout:60000});
    const header=page.locator('#plan-next-action'),primary=header.locator('.primary'),dialog=page.locator('#sheet-dialog[open]');
    const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const step=async expected=>{
      assert.equal(await header.getAttribute('data-next-action'),expected);
      assert(await header.locator('[data-jump-courses]').isVisible(),'Courses stay reachable during '+expected);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await step(kind);
    if(kind==='first-course'){
      const id=new URL(await primary.getAttribute('href'),page.url()).searchParams.get('course');
      assert(id);
      await primary.focus();
      await page.keyboard.press('Enter');
      await dialog.waitFor();
      assert(await dialog.locator('[data-progress="'+id+'"]').isVisible(),'The recommended course opens directly');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      assert(await primary.evaluate(el=>document.activeElement===el),'Escape restores the primary action');
      await header.locator('[data-jump-courses]').click();
      assert(await page.locator('#sheet-grid').evaluate(el=>el===document.activeElement||el.contains(document.activeElement)));
    }else if(kind==='transfer-cutoff'){
      assert.match(await header.innerText(),/first term/);
      await primary.click();
      await page.locator('#sheet-task-panel[open] [data-dc-open="task:current-degree-audit"][open]').waitFor();
      assert.equal(await page.locator('[data-dc-task="outside-course-approval"]').count(),0);
    }else if(kind==='past-courses'){
      assert.equal(await primary.getAttribute('href'),'import-courses.html?from=plan');
      const before=await stored();
      await header.locator('[data-prior-choice="later"]').click();
      await header.locator('.primary:focus').waitFor();
      await step('first-course');
      const after=await stored();
      assert.equal(after.journey.creditsDeferred,true);
      assert.deepEqual(after.learning,before.learning);
      assert.equal(after.selectedPathwayId,before.selectedPathwayId);
    }else if(kind==='enrollment'){
      const before=await stored();
      // Simulate a quota failure only for the actual draft and only on this tab.
      await page.evaluate(key=>{
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(this===localStorage&&k===key)throw new DOMException('Full','QuotaExceededError');
          return set.call(this,k,v);
        };
        window.resumeWrites=()=>{Storage.prototype.setItem=set;};
      },key);
      await header.locator('[data-action="enrollment-yes"]').click();
      const notice=await page.locator('#sheet-status').textContent();
      assert.doesNotMatch(notice,/^Saved\b/i);
      assert.match(notice,/could not|couldn’t|couldn't|unable|not saved|failed|try again/i);
      assert.deepEqual((await stored()).profile,before.profile);
      await step('enrollment');
      await page.evaluate(()=>window.resumeWrites());
      await header.locator('[data-action="enrollment-no"]').click();
      await step('first-course');
      await header.locator('[data-action="edit-enrollment"]').click();
      await dialog.locator('[data-action="enrollment-yes"]').click();
      await dialog.waitFor({state:'detached'});
      await step('preapproval');
      const after=await stored();
      assert.equal(after.profile.currentSchool,'Liberty University');
      assert.deepEqual(after.learning,before.learning);
      assert.equal(after.selectedPathwayId,before.selectedPathwayId);
      const task=page.locator('#sheet-task-panel [data-dc-task="outside-course-approval"]');
      await header.locator('.plan-next-action-buttons [data-plan-task="outside-course-approval"]').click();
      assert.equal(await task.count(),1);
      assert.equal(await page.locator('[data-dc-task="enroll-at-school"]').count(),0);
      assert(await task.locator('details[open] > summary').isVisible());
      await task.locator('select[name="status"]').selectOption('waiting');
      await task.locator('.dc-save').click();
      await page.locator('#plan-next-action[data-next-action="approval-waiting"]').waitFor();
      await primary.click();
      assert(await task.locator('details[open] > summary').isVisible());
      assert.equal(await task.getAttribute('data-status'),'waiting');
    }else{
      const before=await stored();
      assert.equal(await page.locator('[data-degree-finished]').textContent(),'120');
      await primary.click();
      await page.locator('#sheet-task-panel[open] [data-dc-open="task:request-school-feedback"][open]').waitFor();
      assert.deepEqual((await stored()).learning,before.learning,'Review preserves all original course records');
    }
    assert.deepEqual(navigations,[origin+'/plan.html'],'Action stays in the loaded worksheet');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,kind,'planner action');
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const width of [320,390,1440])await run(browser,width);
    for(const width of [390,1440])for(const kind of ['first-course','enrollment','final-review','past-courses','transfer-cutoff'])await testStep(browser,width,kind);
  }
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
