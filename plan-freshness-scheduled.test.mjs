import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {addUtcDays,sourceCheckedOn,scheduledDuePlans,mergePlanFreshness,SCHEDULED_RECHECK_DAYS} from './scripts/pathway-factory/freshness.mjs';
import {SOURCE_FRESHNESS_DAYS} from './scripts/source-freshness.mjs';
import {freshnessFor,freshnessNoteHTML} from './scripts/public-plan-pages.mjs';

test('the scheduled recheck interval is the shared 90-day source-freshness window and dates are taken only from real source fields',()=>{
  assert.equal(SOURCE_FRESHNESS_DAYS,90);
  assert.equal(SCHEDULED_RECHECK_DAYS,SOURCE_FRESHNESS_DAYS);
  assert.equal(addUtcDays('2026-10-28',SCHEDULED_RECHECK_DAYS),'2027-01-26');
  assert.equal(sourceCheckedOn({checkedOn:'2026-11-15',fetchedAt:'2026-10-28T12:00:00Z'}),'2026-10-28');
  assert.equal(sourceCheckedOn({title:'undated',url:'https://example.edu'}),'');
  assert.equal(sourceCheckedOn({checkedOn:'soon'}),'');
});

test('rechecking flags win over scheduled-due flags and notes never invent a page change',()=>{
  const merged=mergePlanFreshness({plans:{keep:{status:'rechecking',since:'2026-11-30'},overlap:{status:'rechecking',since:'2026-11-29'}}},{duePlans:{overlap:{status:'due',lastChecked:'2026-10-01',dueOn:'2026-10-31'},due:{status:'due',lastChecked:'2026-10-28',dueOn:'2026-11-27'}},asOf:'2026-12-01'});
  assert.equal(merged.scheduledRecheckDays,90);
  assert.deepEqual(merged.plans.keep,{status:'rechecking',since:'2026-11-30'});
  assert.deepEqual(merged.plans.overlap,{status:'rechecking',since:'2026-11-29'});
  assert.deepEqual(merged.plans.due,{status:'due',lastChecked:'2026-10-28',dueOn:'2026-11-27'});
  assert.match(freshnessNoteHTML(freshnessFor(merged.plans,'keep')),/the school updated a source page on November 30, 2026/);
  assert.match(freshnessNoteHTML(freshnessFor(merged.plans,'due')),/last checked October 28, 2026 and is due for a scheduled recheck/);
  assert(!freshnessNoteHTML(freshnessFor(merged.plans,'due')).includes('updated a source page'));
});

test('plans whose cited sources were last checked 90 or more days earlier are due; none are due 33 days after a check',async()=>{
  assert.deepEqual(await scheduledDuePlans({asOf:'2026-12-01'}),{},'no plan is due at 90 days when its earliest cited source is from 28 October 2026');
  const due=await scheduledDuePlans({asOf:'2027-01-26'});
  assert(due['liberty-business-residential'],'Liberty residential business cites dated sources from 28 October 2026');
  assert.equal(due['liberty-business-residential'].status,'due');
  assert.equal(due['liberty-business-residential'].lastChecked,'2026-10-28');
  assert.equal(due['liberty-business-residential'].dueOn,'2027-01-26');
  assert(due['tesu-general-management'],'TESU general management cites dated sources from 28 October 2026');
  assert.equal(due['tesu-general-management'].lastChecked,'2026-10-28');
  const file=JSON.parse(await readFile(new URL('./dist/data/plan-freshness.json',import.meta.url),'utf8'));
  assert.equal(file.scheduledRecheckDays,90);
  assert.match(file.scheduledRecheckBasis,/at least 90 days old/);
  for(const [id,plan] of Object.entries(file.plans).filter(([,plan])=>plan.status==='due'))assert(Date.parse(file.generatedOn)-Date.parse(plan.lastChecked)>=90*86400000,id+' is due only when its earliest cited source is at least 90 days old');
});
