const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Progress=require('./dist/course-progress-labels.js');

test('Finished, Taking now, Planned and Considering are the only student-facing progress names',()=>{
 assert.deepEqual(Progress.options,[['earned','Finished'],['in-progress','Taking now'],['planned','Planned'],['saved','Considering']]);
 assert.equal(Progress.label('earned'),'Finished');
 assert.equal(Progress.label('in-progress'),'Taking now');
 assert.equal(Progress.label('planned'),'Planned');
 assert.equal(Progress.label('saved'),'Considering');
});

test('import, My courses and the worksheet use that same vocabulary and keep Planned distinct from Considering',()=>{
 const importJs=fs.readFileSync('dist/import-courses.js','utf8');
 const coursesJs=fs.readFileSync('dist/courses.js','utf8');
 const coursesHtml=fs.readFileSync('dist/courses.html','utf8');
 const importHtml=fs.readFileSync('dist/import-courses.html','utf8');
 const sheet=fs.readFileSync('dist/sheet.js','utf8');
 assert.match(importJs,/\['planned','Planned'\].*\['saved','Considering'\]/);
 assert.doesNotMatch(importJs,/\['planned','Not started'\]/);
 assert.match(importHtml,/>Planned<\/option>.*?>Considering<\/option>/s);
 assert.match(coursesJs,/statusNames=Progress\.labels/);
 assert.doesNotMatch(coursesJs,/progressValue=record=>record\.status==='planned'\?'saved'/);
 assert.match(coursesHtml,/id="course-edit-progress"[^>]*>[^<]*<option value="planned">Planned<\/option><option value="saved">Considering<\/option>/);
 assert.match(coursesHtml,/id="course-status"[^>]*>[^]*<option value="planned">Planned<\/option><option value="saved">Considering<\/option>/);
 assert.match(sheet,/select\('status','Status',\[\['earned','Finished'\],\['in-progress','Taking now'\],\['planned','Planned'\],\['saved','Considering'\]\]/);
 assert.match(sheet,/{earned:'Finished','in-progress':'Taking now',planned:'Planned',saved:'Considering'}/);
 assert.doesNotMatch(sheet,/Saved interest/);
 assert.doesNotMatch(sheet,/planned:'Not started',saved:'Not started'/);
 const account=fs.readFileSync('dist/account.js','utf8');
 const worth=fs.readFileSync('dist/credits-worth.js','utf8');
 const mine=fs.readFileSync('dist/my-courses.js','utf8');
 for(const [name,source] of [['account',account],['credits-worth',worth],['my-courses',mine]]){
  assert.match(source,/planned:'Planned',saved:'Considering'/,name);
  assert.match(source,/'in-progress':'Taking now'/,name);
 }
});
