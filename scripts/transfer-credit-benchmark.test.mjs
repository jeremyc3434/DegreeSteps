import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {renderTransferCreditBenchmark,WGU_TRANSFER_CAVEAT} from './transfer-credit-benchmark.mjs';

const read=path=>readFileSync(new URL('../dist'+path,import.meta.url),'utf8');
const data=JSON.parse(read('/data/transfer-credit-benchmark.json'));
const paths=['/degree-plans/wgu-cloud-and-network-engineering-b-s-amazon-web-services/','/degree-plans/wgu-marketing/'];
const wgu=snapshot=>snapshot.schools.find(s=>s.school==='Western Governors University');
const intro=snapshot=>renderTransferCreditBenchmark(snapshot).body.split('</section>')[0];

test('the public comparison counts plans once and uses the receiving units in both linked degrees',()=>{
  const {path,body}=renderTransferCreditBenchmark(data);
  const page=read(path+'index.html');
  assert.ok(page.includes(body));
  assert.ok(page.includes('rel="canonical" href="https://degreesteps.com'+path+'"'));
  assert.ok(body.includes(WGU_TRANSFER_CAVEAT));
  assert.ok(read('/sitemap.xml').includes('<loc>https://degreesteps.com'+path+'</loc>'));
  assert.match(page,/<meta name="description" content="Can transfer credits cover half your degree/);
  assert.ok(page.includes('"@type":"Dataset"'));
  assert.ok(page.includes('"contentUrl":"https://degreesteps.com'+data.dataPath+'"'));
  assert.ok(body.includes('outside courses or exams'));
  const all=data.schools.flatMap(s=>s.plans);
  const qualifying=all.filter(p=>p.outside/p.total>=0.5).length;
  assert.ok(intro(data).includes(qualifying+' of '+all.length));
  const max=Math.max(...all.map(p=>p.outside/p.total));
  const leaders=all.filter(p=>p.outside/p.total===max).length;
  if(leaders>1)assert.ok(body.includes(leaders+' plans tie for the highest share'));
  const values=paths.map(url=>{
    const degree=read(url+'index.html');
    const model=JSON.parse(degree.match(/id="plan-progress-data"[^>]*>([^<]+)/)[1]);
    const credits=outside=>model.courses.filter(c=>c.outside===outside).reduce((sum,c)=>sum+c.credits,0);
    assert.equal(model.unit,'competency units');
    assert.equal(credits(true)+credits(false),model.total);
    assert.ok(intro(data).includes('href="'+url+'"'));
    assert.ok(intro(data).includes(credits(true)+' outside</strong> and '+credits(false)+' at WGU'));
    return {outside:credits(true),total:model.total};
  });
  assert.equal(values[0].total,values[1].total);
  assert.ok(intro(data).includes(values[0].total+' competency units each'));
  assert.ok(intro(data).includes((values[1].outside-values[0].outside)+' more units'));
  assert.ok(intro(data).includes('Latest check across WGU plans and transfer maps '+wgu(data).checkedOn));
  assert.ok(intro(data).includes('Your school decides each award'));
});

test('the halfway count includes exact halves and zero-outside plans without rounding',()=>{
  const school=wgu(data);
  const plans=[0,49.99,50,70].map((outside,i)=>({
    ...school.plans[0],path:'/degree-plans/example-'+i+'/',outside,total:100,university:100-outside
  }));
  const sample={...data,schoolCount:1,publishedPlanCount:4,schools:[{...school,publishedPlanCount:4,plans}]};
  assert.match(intro(sample),/2 of 4/);
  assert.doesNotMatch(intro(sample),/Two online WGU degrees/);
});

test('hide the WGU comparison if one of the two published plans changes scope',()=>{
  for(const change of [
    {path:'/degree-plans/different/'},{format:'On campus'},{unit:'semester credits'},
    {total:120,university:48},{university:39},{outside:30,university:82}
  ]){
    const snapshot=structuredClone(data);
    Object.assign(wgu(snapshot).plans.find(p=>p.path===paths[1]),change);
    assert.doesNotMatch(intro(snapshot),/Two online WGU degrees/);
  }
});
