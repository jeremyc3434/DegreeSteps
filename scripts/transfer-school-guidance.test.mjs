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

test('the YourPace calendar separates application, document, credit, registration and tuition dates for all six starts',()=>{
  const school=read('school-landing/umpi.json');
  const {body,schema}=renderSchoolLanding(school,{asOf:'2027-01-01'});
  const business=school.sources.find(s=>s.id==='umpi-business');
  assert.equal(business.url,'https://www.umpi.edu/yourpace/academic_programs/business-administration/');
  assert(business.checkedOn>='2026-12-30' && school.deadlines.sourceIds.includes(business.id));
  assert.match(body,/Registration and tuition dates come from the YourPace Business Administration calendar/);
  assert.match(body,/Spring 1 alternative-credit deadline was December 28, 2026.*register by January 5 and pay tuition by January 7/);
  assert.match(body,/role="region" tabindex="0" aria-label="YourPace sessions starting in 2027"/);
  const table=body.match(/<table class="sl-table">([\s\S]*?)<\/table>/)[1];
  const rows=[...table.matchAll(/<tr>(.*?)<\/tr>/g)].map(r=>[...r[1].matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map(c=>c[1]));
  const [heading,...sessions]=rows;
  assert.equal(sessions.length,6);
  assert.equal((table.match(/scope="row"/g)||[]).length,sessions.length);
  assert.equal((table.match(/scope="col"/g)||[]).length,7);
  assert.deepEqual(heading.filter(label=>label.includes('ET')),['Apply by 4 p.m. ET']);
  const fields=['Apply by 4 p.m. ET','Admission documents','Alternative credit due','Register by','Tuition due','Classes start'].map(label=>heading.indexOf(label));
  // Read in the university's published column order. The student page puts alternative credit first.
  const published=sessions.map(row=>[row[0],...fields.map(i=>new Date(row[i]+' 00:00 UTC').toISOString().slice(0,10))]);
  assert.deepEqual(published,[
    ['Spring 1','2026-12-07','2026-12-15','2026-12-28','2027-01-05','2027-01-07','2027-01-11'],
    ['Spring 2','2027-02-01','2027-02-09','2027-02-22','2027-03-02','2027-03-04','2027-03-08'],
    ['Summer 1','2027-04-05','2027-04-13','2027-04-26','2027-05-04','2027-05-06','2027-05-10'],
    ['Summer 2','2027-06-01','2027-06-08','2027-06-22','2027-06-30','2027-07-01','2027-07-06'],
    ['Fall 1','2027-07-26','2027-08-04','2027-08-16','2027-08-24','2027-08-26','2027-08-30'],
    ['Fall 2','2027-09-20','2027-09-29','2027-10-11','2027-10-19','2027-10-21','2027-10-25']
  ]);
  assert.match(body,/10 business days/);
  assert.match(body,/earlier date/);
  assert.match(body,/https:\/\/www\.umpi\.edu\/yourpace\//);
  assert.match(schema[1].mainEntity[0].acceptedAnswer.text,/combined 30-credit limit/);
});

test('YourPace first-session rules agree across the school FAQ, schema and business comparison',()=>{
  const school=read('school-landing/umpi.json');
  const {body,schema}=renderSchoolLanding(school,{asOf:'2026-12-25'});
  const answers=schema[1].mainEntity.map(item=>item.acceptedAnswer.text);
  for(const answer of answers)assert(body.includes(answer));
  const article=read('public-content.json').articles.find(item=>item.slug==='umpi-yourpace-vs-umass-global-mypath-business');
  assert.equal(read('seo/page-copy.json').pages['/blog/'+article.slug+'/'].description,article.description);
  assert.match(article.description,/historical UMass Global MyPath rates/);
  const subscription=read('public-content.json').articles.find(item=>item.slug==='plan-subscriptions-before-paying');
  assert.match(JSON.stringify(subscription.sections),/2025–26 tuition table listed .3,500 per 24-week.*November 27, 2026.*3,400 for six months.*historical/);
  assert.doesNotMatch(JSON.stringify(subscription),/current BBA page|live MyPath tuition/);
  const handoff=article.sections.find(section=>section.callout?.href==='/schools/'+school.slug+'/#sl-deadlines');
  assert(handoff && body.includes('id="sl-deadlines"'));
  for(const copy of [answers.join(' '),handoff.paragraphs.join(' ')]){
    assert.match(copy,/new student.*Spring 2027 catalog/i);
    assert.match(copy,/must receive alternative credit by the transcript deadline for your first session unless your program publishes an exception/);
    assert.match(copy,/general electives/i);
    assert.match(copy,/major only when the same GEC course/);
    assert.match(copy,/February 22, 2027/);
  }
  assert.match(answers.join(' '),/next session does not reset/);
  assert.match(handoff.paragraphs.join(' '),/preserved finalized evaluations/);
  assert.match(handoff.paragraphs.join(' '),/before May 1, 2025.*ended September 26, 2025/);
  assert.doesNotMatch(JSON.stringify(article),/inaccessible catalog page|don’t yet have course maps/);
  assert.match(JSON.stringify(article.sections),/November 27, 2026.*3,400.*historical/);
  assert.doesNotMatch(JSON.stringify(article.sections),/still advertises|still displays/);
  const catalog=school.sources.find(s=>s.url==='https://catalog.umpi.edu/content.php?catoid=13&navoid=677');
  assert(school.deadlines.sourceIds.includes(catalog.id));
  assert(body.includes(catalog.url.replace('&','&amp;')));
  for(const source of [catalog,school.sources.find(s=>s.id==='umpi-calendar')]){
    assert(article.sources.some(s=>s.url===source.url && s.checkedOn===source.checkedOn));
  }
});

test('official CLEP transcript processing is distinct from the course transcript estimate',()=>{
  const school=read('school-landing/umpi.json');
  const {body}=renderSchoolLanding(school,{asOf:'2026-12-25'});
  const source=school.sources.find(s=>s.id==='umpi-clep-timing');
  assert(school.deadlines.sourceIds.includes(source.id));
  const path='source-captures/umpi-transfers-2026-12-19/5f50c1e9eff091a9';
  const capture=read(path+'.json');
  assert.equal(source.url,capture.finalUrl);
  assert.equal(source.checkedOn,capture.fetchedAt.slice(0,10));
  const page=readFileSync(new URL('../content/'+path+'.txt',import.meta.url),'utf8');
  assert.match(page,/4-6 weeks from the date of request.*receive and process your scores/);
  assert.match(page,/permission may be required for CLEP/);
  const article=read('public-content.json').articles.find(a=>a.slug==='umpi-yourpace-vs-umass-global-mypath-business');
  assert(article.sources.some(s=>s.url===source.url && s.checkedOn===source.checkedOn));
  const table=body.match(/<section [^>]*id="sl-deadlines"[\s\S]*?<\/section>/)[0];
  assert.match(table,/10 business days for course transcripts/);
  for(const copy of [table,article.sections.flatMap(s=>s.paragraphs).join(' ')]){
    assert.match(copy,/official CLEP transcript/);
    assert.match(copy,/4–6 weeks from your request.*receipt and processing/);
    assert.match(copy,/which deadline applies/);
    assert.match(copy,/whether you need permission/);
  }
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
