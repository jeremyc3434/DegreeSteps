// The default plan generator prefers an equally good plan that does not repeat a subject through two different outside
// courses (the "Needs attention: two courses cover the same subject" notice). It never trades away outside credits,
// provider pricing or known cost for this; when no equal alternative exists the overlap stays and the notice still shows.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('./dist/planner.js'),O=require('./dist/content-overlap.js');
const registry=require('./dist/data/curriculum-registry.json');
function modelById(id){for(const entry of registry.models){const data=require(path.join(__dirname,'dist',entry.path));for(const m of Array.isArray(data)?data:data.models||[data])if(m.id===id)return m;}throw new Error('missing model '+id);}
const baselineInput=m=>({providers:[...new Set(m.requirements.flatMap(r=>r.options.map(o=>o.provider)))].filter(p=>p&&p!=='University'),allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:12000});
const external=plan=>plan.rows.filter(r=>r.option&&r.option.provider!=='University').reduce((s,r)=>s+r.credits,0);
const groups=rows=>O.overlaps(rows).reduce((n,g)=>n+new Set(g.items.map(i=>i.provider.toLowerCase()+'|'+String(i.code||'').toUpperCase())).size-1,0);

test('the planner uses the same subject key as the Needs attention notice',()=>{
  const planner=fs.readFileSync(path.join(__dirname,'dist/planner.js'),'utf8'),overlap=fs.readFileSync(path.join(__dirname,'dist/content-overlap.js'),'utf8');
  const grab=(src,name)=>{const m=src.match(new RegExp('const '+name+'=([^\\n]+);'));assert(m,name);return m[1];};
  assert.equal(grab(planner,'overlapFiller'),grab(overlap,'filler'));
  assert.equal(grab(planner,'overlapGeneric'),grab(overlap,'generic'));
  assert.equal(grab(planner,'overlapNumerals'),grab(overlap,'numerals'));
  const o=(provider,code,title,extra={})=>({requirementId:code,option:{provider,code,title,...extra}});
  const cases=[
    [o('Saylor','ECON101','Principles of Microeconomics'),o('Sophia','SOPH-0011','Microeconomics')],
    [o('Sophia','SOPH-0011','Microeconomics'),o('Sophia','SOPH-0012','Macroeconomics')],
    [o('Sophia','SOPH-0011','Microeconomics'),o('Sophia','SOPH-0011','Microeconomics')],
    [o('StraighterLine','OOSL-0070','Introduction to Statistics'),o('Sophia','SOPH-0005','Introduction to Statistics'),o('Study.com','STAT 101','Statistics 101: Principles of Statistics')],
    [o('University','STA201','Introduction to Statistics'),o('Sophia','SOPH-0005','Introduction to Statistics')],
    [o('Sophia','A','Elective'),o('Study.com','B','Elective')],
    [o('Sophia','SOPH-0001','Composition I'),o('Study.com','ENG 101','English Composition 1'),o('CLEP','CC','College Composition',{receivingCourseRepeatable:true})]];
  for(const rows of cases)assert.equal(P.contentOverlapCount(rows),groups(rows),JSON.stringify(rows.map(r=>r.option.title)));
});

const opt=(provider,code,title)=>({id:provider+'-'+code,provider,code,title,credits:3,creditSystem:'semester',evidence:'published',sourceIds:['s']});
// One Sophia subscription prices both choices the same, so only the subject overlap separates them. The repeated subject
// is listed first: the previous generator kept it.
function synthetic(){
  return{id:'overlap-synthetic',school:'Example University',title:'Overlap test',level:'bachelor',format:'Online',creditSystem:'semester',totalCredits:9,institutionMinCredits:3,upperMinCredits:0,externalMaxCredits:6,sources:[{id:'s',url:'https://example.edu/catalog'}],
    requirements:[
      {id:'econ',title:'Economics',credits:3,category:'general',options:[opt('Sophia','SOPH-0011','Microeconomics')]},
      {id:'social',title:'Social science',credits:3,category:'general',options:[opt('Sophia','SOPH-0099','Principles of Microeconomics'),opt('Sophia','SOPH-0012','Macroeconomics')]},
      {id:'capstone',title:'Capstone',credits:3,category:'major',options:[opt('University','CAP','Capstone')],institutionalOnly:true}]};
}
const input={providers:['Sophia','Saylor','Study.com'],priority:'transfer',completed:[],universityRate:100,fees:0};

test('an avoidable repeated subject is replaced by an equally good course on a different subject',()=>{
  const plan=P.generate(synthetic(),input);
  assert.equal(external(plan),6);
  assert.deepEqual(plan.rows.map(r=>r.option.code),['SOPH-0011','SOPH-0012','CAP']);
  assert.equal(O.overlaps(plan.rows).length,0);
});

test('an unavoidable repeated subject is kept, never traded for fewer outside credits, and still flagged',()=>{
  const model=synthetic();model.requirements[1].options=[opt('Sophia','SOPH-0099','Principles of Microeconomics'),opt('University','SOC101','Introduction to Sociology')];
  const plan=P.generate(model,input);
  assert.equal(external(plan),6);
  assert.deepEqual(plan.rows.map(r=>r.option.code),['SOPH-0011','SOPH-0099','CAP']);
  assert.equal(O.overlaps(plan.rows).length,1);
  assert.equal(P.contentOverlapCount(plan.rows),1);
});

test('avoiding a repeated subject never adds a provider purchase or known cost',()=>{
  const model=synthetic();model.requirements[1].options=[opt('Sophia','SOPH-0099','Principles of Microeconomics'),opt('Study.com','ECON 102','Macroeconomics')];
  const before=P.generate(model,Object.assign({},input,{providers:['Sophia']}));
  const plan=P.generate(model,input);
  assert.equal(external(plan),6);
  assert.deepEqual(plan.rows.map(r=>r.option.code),['SOPH-0011','SOPH-0099','CAP']);
  assert.equal(plan.costs.knownSubtotal,before.costs.knownSubtotal);
});

test('baselines that repeated a subject now avoid it with the same outside credits and known cost',()=>{
  for(const id of ['curriculum-excelsior-bs-criminal-justice-no-concentration','curriculum-excelsior-bs-psychology','curriculum-tesu-ba-liberal-studies','curriculum-wgu-catalog-19be0ad2d1922f49']){
    const m=modelById(id),plan=P.generate(m,baselineInput(m));
    assert.equal(O.overlaps(plan.rows).length,0,id);
    assert.equal(plan.validation.academicCountsValid,true,id);
    const expected={'curriculum-excelsior-bs-criminal-justice-no-concentration':[66,334],'curriculum-excelsior-bs-psychology':[78,334],'curriculum-tesu-ba-liberal-studies':[87,834],'curriculum-wgu-catalog-19be0ad2d1922f49':[40,334]}[id];
    assert.deepEqual([external(plan),plan.costs.knownSubtotal],expected,id);
  }
  const cj=P.generate(modelById('curriculum-excelsior-bs-criminal-justice-no-concentration'),baselineInput(modelById('curriculum-excelsior-bs-criminal-justice-no-concentration')));
  assert.equal(cj.rows.filter(r=>/statistics/i.test(r.option?.title||'')&&r.option.provider!=='University').length,1);
});
