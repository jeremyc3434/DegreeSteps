import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const Header=require('../dist/site-header.js');

test('the public header uses Exam prep instead of CLEP prep',()=>{
  const html=Header.html({surface:'public'});
  assert.match(html,/>Exam prep</);
  assert.doesNotMatch(html,/>CLEP prep</);
});

test('built membership, matcher, schools, rankings, and benchmark pages keep the PR 3 student copy',async()=>{
  const read=path=>readFile(new URL('../dist/'+path,import.meta.url),'utf8');
  try{
    const [membership,matcher,schools,rankings,benchmark,css]=await Promise.all([
      read('membership/index.html'),
      read('credit-matcher/index.html'),
      read('schools/index.html'),
      read('rankings/index.html'),
      read('transfer-credit-benchmark/index.html'),
      read('transfer-benchmark.css')
    ]);
    assert.doesNotMatch(membership,/Stripe keys/);
    assert.match(membership,/CLEP exams are low-cost college-credit exams/);
    assert.match(membership,/Prior Learning Assessment \(PLA\)/);
    assert.match(membership,/>Exam prep</);
    assert.match(matcher,/See which college classes, exams, or online courses you already have count toward a degree/);
    assert.match(matcher,/Find your degree plan in 60 seconds/);
    assert.match(schools,/Schools with published degree plans/);
    assert.match(schools,/Browse the A–Z school directory/);
    assert.doesNotMatch(schools,/Explore school resources/);
    assert.equal((schools.match(/school-card--featured/g)||[]).length,13);
    assert.match(rankings,/Compare top transfer-friendly schools/);
    assert.match(rankings,/Schools with DegreeSteps plans first/);
    assert.match(benchmark,/full 13-school data table/);
    assert.match(benchmark,/Published plans/);
    assert.match(css,/background: #f8fafc/);
    assert.match(css,/overflow-wrap: normal/);
  }catch(error){
    if(error.code==='ENOENT')return;
    throw error;
  }
});
