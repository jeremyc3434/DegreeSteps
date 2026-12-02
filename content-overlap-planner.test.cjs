// The default plan generator prefers an equally good plan that does not repeat a subject through two different outside
// courses (the "Needs attention: two courses cover the same subject" notice). Only when the usual plan repeats a subject
// does it look again, and it accepts the new plan only with the same outside and school credits, no more unpriced
// providers, no higher modeled cost and no extra outside course at any provider (so no membership month, exam or
// purchase can be added under any pace). Otherwise the overlap stays and the notice still shows.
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

test('a repeated subject is kept when avoiding it would add an outside course at a provider already in the plan',()=>{
  // Study.com is already used for another requirement, so the modeled subscription price would not change, but one more
  // Study.com course can mean one more membership month at the published pace. The generator keeps the overlap.
  const model=synthetic();model.totalCredits=12;model.externalMaxCredits=9;
  model.requirements.splice(2,0,{id:'writing',title:'Writing',credits:3,category:'general',options:[opt('Study.com','ENG 101','English Composition I')]});
  model.requirements[1].options=[opt('Sophia','SOPH-0099','Principles of Microeconomics'),opt('Study.com','ECON 102','Macroeconomics')];
  const plan=P.generate(model,input);
  assert.equal(external(plan),9);
  assert.deepEqual(plan.rows.map(r=>r.option.code),['SOPH-0011','SOPH-0099','ENG 101','CAP']);
  assert.equal(P.contentOverlapCount(plan.rows),1);
});

test('baselines that repeated a subject avoid it with the same outside credits, known cost and courses per provider',()=>{
  const perProvider=plan=>{const seen=new Map();for(const r of plan.rows)if(r.option&&r.option.provider!=='University'&&r.status==='planned')seen.set(r.option.provider+'|'+r.option.code,r.option.provider);const c={};for(const p of seen.values())c[p]=(c[p]||0)+1;return c;};
  const expected={'curriculum-excelsior-bs-criminal-justice-no-concentration':[66,334,{Sophia:17,StraighterLine:2,'Study.com':3}],'curriculum-tesu-ba-liberal-studies':[87,834,{Sophia:17,'Study.com':10,'UPI Study':2}],'curriculum-wgu-catalog-19be0ad2d1922f49':[40,334,{Saylor:3,Sophia:9,'Study.com':1}]};
  for(const id of Object.keys(expected)){
    const m=modelById(id),plan=P.generate(m,baselineInput(m));
    assert.equal(O.overlaps(plan.rows).length,0,id);
    assert.equal(plan.validation.academicCountsValid,true,id);
    assert.deepEqual([external(plan),plan.costs.knownSubtotal,perProvider(plan)],expected[id],id);
  }
  const cj=P.generate(modelById('curriculum-excelsior-bs-criminal-justice-no-concentration'),baselineInput(modelById('curriculum-excelsior-bs-criminal-justice-no-concentration')));
  assert.equal(cj.rows.filter(r=>/statistics/i.test(r.option?.title||'')&&r.option.provider!=='University').length,1);
});

test('Excelsior Psychology keeps its repeated subject because avoiding it adds a Study.com course',()=>{
  const m=modelById('curriculum-excelsior-bs-psychology'),plan=P.generate(m,baselineInput(m));
  assert.equal(external(plan),78);
  assert.equal(P.contentOverlapCount(plan.rows),1);
  assert.equal(plan.validation.academicCountsValid,true);
});
