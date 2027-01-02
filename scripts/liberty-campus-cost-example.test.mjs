import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {campusYearCost,campusSchedule,EXAMPLE,highSchoolGuideSchema,renderHighSchoolGuide} from './high-school-guide.mjs';

const Cost = createRequire(import.meta.url)('../dist/cost-engine.js');
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const data = JSON.parse(read('content/high-school-dual-enrollment.json'));
const rates = JSON.parse(read('content/estimates/plan-estimate-rates.json'));
const profile = rates.entries.find(row => row.id === 'liberty-campus-2026-27');
const entry = JSON.parse(read('dist/data/cost-comparisons.json')).entries.find(row => row.id === 'liberty-residential');

test('the campus example uses actual remaining semester credits and the scoped residential price', () => {
  const html = read('dist/degree-plans/liberty-business-residential/index.html');
  const model = JSON.parse(html.match(/id="plan-progress-data"[^>]*>([^<]+)/)[1]);
  const credits = outside => model.courses.filter(c => c.outside === outside).reduce((sum,c) => sum+c.credits,0);
  assert.equal(credits(true),EXAMPLE.planOutsideCredits);
  assert.equal(credits(false),EXAMPLE.planUniversityCredits);
  assert.equal(credits(false),37);
  assert.equal(profile.modality,'campus');
  assert.equal(profile.creditSystem,'semester');
  assert.deepEqual(profile.catalogs,['2026-2027']);
  for (const id of ['liberty-business-residential','liberty-criminal-justice-residential','curriculum-liberty-psychology-bs-residential']) {
    assert.ok(profile.modelIds.includes(id));
  }
  assert.ok(profile.modelIds.includes(model.planId));
  assert.deepEqual(profile.tuition,entry.model);
  assert.equal(profile.feesPerTerm,EXAMPLE.feesPerTerm);
  assert.equal(profile.oneTimeFees,EXAMPLE.oneTimeFee);
  assert.equal(profile.tuition.partTimeRate,EXAMPLE.partTimeRate);
  assert.deepEqual(JSON.parse(read('dist/data/plan-estimate-rates.json')).entries.find(row => row.id === profile.id),profile);
  for (let load=12;load<=18;load++) {
    const bill = Cost.calculate(entry,{unitsPerTerm:load,transferUnits:credits(true),outsideBudget:0});
    const shown = campusSchedule(load);
    assert.deepEqual(shown.loads,bill.afterLoads);
    assert.equal(shown.tuition,bill.afterTuition);
    assert.equal(shown.total,bill.afterTuition+bill.afterTerms*profile.feesPerTerm+profile.oneTimeFees);
  }
  assert.deepEqual(campusSchedule(15),{loads:[15,15,7],tuition:31480,fees:1990,total:33470});
  assert.equal(campusSchedule(18).total+EXAMPLE.planOutsideLow,EXAMPLE.planLow);
  assert.equal(campusSchedule(12).total+EXAMPLE.planOutsideHigh,EXAMPLE.planHigh);
  assert.throws(() => campusSchedule(19));
});

test('guide distinguishes a modeled schedule from a waiver or credit award and keeps original review dates', () => {
  const section = renderHighSchoolGuide(data);
  const page = read('dist'+data.path+'index.html');
  assert.ok(page.includes(section));
  assert.ok(section.includes('15 + 15 + 7'));
  assert.ok(section.includes('$33,470 at Liberty'));
  assert.ok(section.includes('A course waiver alone adds no credits'));
  assert.ok(section.includes('2026–27 fall and spring'));
  assert.ok(section.includes('before outside courses, housing, meals or aid'));
  for (const source of rates.sources.filter(row => profile.sourceIds.includes(row.id))) {
    assert.ok(section.includes(source.url));
    assert.equal(source.checkedOn,'2026-11-19');
  }
  assert.equal(data.enrollmentRoutesReviewedOn,'2026-12-06');
  const origin='https://degreesteps.com';
  const [schema]=highSchoolGuideSchema(data,origin);
  assert.equal(schema.dateModified,data.modifiedOn);
  assert.ok(page.includes(JSON.stringify(schema)));
  assert.ok(page.includes('rel="canonical" href="'+origin+data.path+'"'));
  assert.ok(page.includes('<meta name="robots" content="noindex,follow">'));
  assert.ok(!read('dist/sitemap.xml').includes('<loc>'+origin+data.path+'</loc>'));
});

test('Liberty freezes tuition through spring 2028 and increases only the annual activity fee', () => {
  const pricing = data.libertyCampusPricing;
  assert.deepEqual(pricing.years.map(row=>row.fallYear),[2026,2027]);
  assert.equal(pricing.verifiedOn,'2026-12-28');
  for (const [fallYear,activity,total] of [[2026,920,26650],[2027,950,26680]]) {
    const rate = pricing.years.find(row => row.fallYear === fallYear);
    assert.equal(rate.tuitionPerSemester,12695);
    assert.equal(rate.annualActivity,activity);
    assert.equal(rate.annualHealth,340);
    for (const loads of [[12,18],[15,15],[18,12]]) {
      assert.deepEqual(campusYearCost(pricing,fallYear,loads),
        {tuition:25390,fees:activity+340,application:0,total});
      assert.deepEqual(campusYearCost(pricing,fallYear,loads,{completionApplication:true}),
        {tuition:25390,fees:activity+340,application:100,total:total+100});
    }
  }
  for (const loads of [[11,15],[12,19],[15],[15,15,7],[15,12.5]]) {
    assert.throws(()=>campusYearCost(pricing,2027,loads), /12–18/);
  }
  assert.throws(()=>campusYearCost(pricing,2028,[15,15]),/No verified/);
  assert.equal(campusYearCost(pricing,2026,[15,15]).fees,2*profile.feesPerTerm);
  assert.equal(campusSchedule(15).total,33470);
});

test('the guide comparison shows both years and separates the conditional application charge', () => {
  const html = renderHighSchoolGuide(data).split('id="liberty-campus-fees"')[1].split('Where high school fits')[0];
  for (const value of ['Fall 2026 and spring 2027','Fall 2027 and spring 2028',
    '$12,695 per semester','12–18 credits','$30 more','$26,650','$26,680',
    '$25,390 tuition + $920 activity + $340 health','$25,390 tuition + $950 activity + $340 health',
    '$100 if Liberty processes','$26,750 for 2026–27','$26,780 for 2027–28','December 28, 2026',
    'outside courses, housing, meals, books, other fees and financial aid',
    'https://www.liberty.edu/residential/tuition-and-fees/',
    'https://www.liberty.edu/student-financial-services/tuition-fees/']) {
    assert.ok(html.includes(value),value);
  }
});
