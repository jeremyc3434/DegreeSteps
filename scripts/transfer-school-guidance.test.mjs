import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderSchoolLanding} from './school-landing.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../content/'+file,import.meta.url),'utf8'));
const render=id=>renderSchoolLanding(read('school-landing/'+id+'.json'),{asOf:'2026-12-12'});

test('East Texas A&M separates three tuition tiers and explains the conflicting degree breakdowns',()=>{
  const {body,schema}=render('east-texas-aandm');
  assert.match(body,/counties bordering Texas qualify/);
  assert.match(body,/Interior counties pay \$1,000 plus \$30 per credit hour/);
  assert.match(body,/Other nonresidents pay \$2,000 per term/);
  assert.match(body,/5 p.m. on Friday of week five/);
  const [cost,transfer]=schema[1].mainEntity.map(item=>item.acceptedAnswer.text);
  assert.match(cost,/exclude separate fees/);
  assert.match(cost,/includes its one-time \$60 enrollment fee/);
  assert.match(transfer,/42 core credits, 42 general elective credits and 6 upper-level elective credits/);
  assert.match(transfer,/48 professional development electives and 30 major credits/);
  assert.match(transfer,/66 elective and 12 applied credits/);
  assert.doesNotMatch(transfer,/guaranteed|transfer up to 90/i);
});

test('the YourPace calendar associates all six alternative deadlines with the right start, application and document dates',()=>{
  const {body,schema}=render('umpi');
  const table=body.match(/<table class="sl-table">([\s\S]*?)<\/table>/)[1];
  const rows=[...table.matchAll(/<tr>(.*?)<\/tr>/g)].map(r=>[...r[1].matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map(c=>c[1]));
  const [heading,...sessions]=rows;
  assert.equal(sessions.length,6);
  const fields=['Apply by 4 p.m. ET','Admission documents','Alternative credit due','Classes start'].map(label=>heading.indexOf(label));
  // Read in the university's published column order. The student page puts alternative credit first.
  const published=sessions.map(row=>[row[0],...fields.map(i=>new Date(row[i]+' 00:00 UTC').toISOString().slice(0,10))]);
  assert.deepEqual(published,[
    ['Spring 1','2026-12-07','2026-12-15','2026-12-28','2027-01-11'],
    ['Spring 2','2027-02-01','2027-02-09','2027-02-22','2027-03-08'],
    ['Summer 1','2027-04-05','2027-04-13','2027-04-26','2027-05-10'],
    ['Summer 2','2027-06-01','2027-06-08','2027-06-22','2027-07-06'],
    ['Fall 1','2027-07-26','2027-08-04','2027-08-16','2027-08-30'],
    ['Fall 2','2027-09-20','2027-09-29','2027-10-11','2027-10-25']
  ]);
  assert.match(body,/10 business days/);
  assert.match(body,/earlier date/);
  assert.match(body,/https:\/\/www\.umpi\.edu\/yourpace\//);
  assert.match(schema[1].mainEntity[0].acceptedAnswer.text,/combined 30-credit limit/);
});

test('South College surfaces the undergraduate exclusions before the planner and separates graduate CBE',()=>{
  const {body,schema}=render('south-college');
  const beforeStart=body.split('class="sl-hero-actions"')[0];
  assert.match(beforeStart,/75% of an undergraduate degree/);
  assert.match(beforeStart,/excludes Sophia Learning and StraighterLine/);
  assert.match(body,/grade of C or better/);
  assert.match(body,/older than seven years may be denied/);
  assert.match(body,/CBE list does not show a bachelor/);
  assert.doesNotMatch(body,/sl-deadlines/);
  assert.match(schema[1].mainEntity[0].acceptedAnswer.text,/does not establish approval for Study.com/);
  assert.match(schema[1].mainEntity[1].acceptedAnswer.text,/online DBA lists no transfer credit/);
  assert.match(read('seo/page-copy.json').pages['/schools/south-college/'].description,/undergraduate transfer credit/);
});
