import test from 'node:test';
import assert from 'node:assert/strict';
import {relevant} from '../.github/public-pages-scope.mjs';
test('the public-pages scope matches GitHub-style path filters',()=>{
  for(const file of ['dist/week.js','dist/rankings.css','dist/rankings-engine.js','content/rankings/a/b.json','scripts/build-college-rankings.mjs','package.json','.github/workflows/editorial-browser.yml','.github/public-pages-paths.txt'])assert.equal(relevant([file]),true,file);
  for(const file of ['drizzle/0025_learning_reminders.sql','server/learning.mjs','dist/learn.js','docs/x.md','scripts/rankings/x.mjs','dist/rankings/x.html','dist/weekly.js'])assert.equal(relevant([file]),false,file);
  assert.equal(relevant([]),false);
});
