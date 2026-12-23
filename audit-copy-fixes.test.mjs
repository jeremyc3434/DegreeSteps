// Dec 2026 audit fixes: doctorate actions, Course help copy and nav.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const dist=path.join(path.dirname(new URL(import.meta.url).pathname),'dist');
const read=file=>fs.readFileSync(path.join(dist,file),'utf8');

test('doctorate pages keep a Compare doctorates action and the shared student header',()=>{
  const dirs=fs.readdirSync(path.join(dist,'doctorates'),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>'doctorates/'+d.name+'/index.html');
  assert(dirs.length>0,'doctorate pages were built');
  for(const file of ['doctorates/index.html',...dirs]){
    const html=read(file);
    assert.match(html,/href="\/rankings\/\?level=doctorate">Compare doctorates</,file);
    assert.match(html,/data-header-destination="degrees">Degree plans</,file);
    assert.doesNotMatch(html,/nav-cta" href="\/start.html"/,file);
  }
  for(const file of dirs)assert.match(read(file),/Official program page <span aria-hidden="true">↗/,file);
  assert.match(read('rankings/index.html'),/data-header-destination="plan"/);
});

test('Course help greets new visitors with the coach line and keeps the legacy note hidden by default',()=>{
  const html=read('learn.html');
  assert.match(html,/<p id="learning-coach-line">You write, we coach: hints, explanations and feedback on your draft.<\/p>/);
  assert.match(html,/id="learning-retired-notice"[^>]*hidden>Course help no longer writes papers/);
  const js=read('learn.js');
  assert.match(js,/notice\.hidden=!\(draftsRetired\(\)&&legacyDrafts\(\)\)/);
});

test('Course help does not highlight This week in the app shell',()=>{
  assert.match(read('app-shell.js'),/const active = page === 'learn.html' \? 'learn' : \['week.html','assignment.html'\]/);
});
