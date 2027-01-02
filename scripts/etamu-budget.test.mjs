import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderSchoolLanding} from './school-landing.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const school=JSON.parse(read('content/school-landing/east-texas-aandm.json'));
const {body,schema}=renderSchoolLanding(school,{asOf:'2027-01-01'});

test('East Texas A&M prices the same credits over two or three terms in all three residency groups',()=>{
  const cost=school.sources.find(s=>s.id==='etamu-cost');
  assert.equal(cost.url,'https://www.etamu.edu/cbe/cost-and-aid/');
  assert(cost.checkedOn>='2026-12-30');
  const answer=school.faq.find(item=>item.question.includes('third seven-week term')).answer;
  const dollars=text=>[...text.matchAll(/\$([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
  const tuition=(rate,perCredit=0)=>[2,3].map(terms=>terms*rate+18*perCredit);
  assert.match(answer,/18 credits left/);
  assert.deepEqual(dollars(answer.match(/Texas or eligible border-county rate[^.]+/)[0]),tuition(1000));
  assert.deepEqual(dollars(answer.match(/standard out-of-state rate[^.]+/)[0]),tuition(2000));
  assert.deepEqual(dollars(answer.match(/interior county of Oklahoma, Arkansas or Louisiana[^.]+/)[0]),[18*30,30]);
  assert.deepEqual(dollars(answer.match(/That brings tuition[^.]+/)[0]),tuition(1000,30));
  assert.match(answer,/if the surcharge applies to all 18 credits/);
  assert.match(answer,/whether the \$30 surcharge applies to those extra credits/);
  assert.match(answer,/exclude separate fees and assume no aid/);
  assert.deepEqual(dollars(school.verdict),[1000,2000]);
});

test('the school page keeps the college claim separate from a personal award and renders the same FAQ in JSON-LD',()=>{
  const warning=school.cons.find(item=>item.sourceIds.includes('etamu-college'));
  assert(warning.sourceIds.includes('etamu-faq'));
  assert.match(warning.text,/84 transfer hours for each of its six programs/);
  assert.match(warning.text,/Ask which limit applies to your BAAS/);
  assert(body.includes('https://www.etamu.edu/college-of-innovation-and-design/'));
  assert.doesNotMatch(body,/\b(?:90|108)[ -](?:transfer|credits|hours)/i);
  const html=read('dist/schools/'+school.slug+'/index.html');
  assert(html.includes('rel="canonical" href="https://degreesteps.com/schools/'+school.slug+'/"'));
  const structured=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  for(const item of schema)assert.deepEqual(structured.find(s=>s['@type']===item['@type']),item);
  for(const {name,acceptedAnswer} of schema[1].mainEntity){
    const visible='<summary>'+name+'</summary><p>'+acceptedAnswer.text.replaceAll('&','&amp;')+'</p>';
    assert(body.includes(visible) && html.includes(visible));
  }
});
