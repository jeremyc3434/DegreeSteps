/* The real worksheet, checklist and account-save dialog with a synthetic local course. */
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const Sheet = require('./dist/sheet-state.js');
const Journey = require('./dist/journey-engine.js');
const catalog = require('./dist/data/pathways.json');
const origin = 'http://127.0.0.1:8133';
const key = 'degreepath-guide-v3';

async function run(browser,width) {
  const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    await mountOfflineSite(context,{origin});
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

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {for(const width of [320,390,1440])await run(browser,width);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
