import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {renderEditorialSection,renderArticleFAQ} from './scripts/public-editorial.mjs';

test('campus budget includes an editable, sourced illustration and a useful no-script calculation',()=>{
 const html=renderEditorialSection({heading:'Compare your campus budget',calculator:'campus-finish'},0);
 assert.match(html,/data-campus-finish-calculator/);assert.match(html,/https:\/\/www\.ucumberlands\.edu\/tuition-aid\/tuition/);
 assert.match(html,/outside-course budget is illustrative/);assert.match(html,/<noscript>.*\$9,875.*\$9,300.*\$500/);
 assert.match(html,/not graduation dates/);assert.equal((html.match(/<input /g)||[]).length,5);
});

test('campus comparison computes entered costs, reports higher spending honestly, and never reads a student profile',async()=>{
 const input=value=>({value,disabled:true,addEventListener(name,fn){this[name]=fn;}});
 const fields=Object.fromEntries(Object.entries({tuition:'10000',living:'6000',outside:'1200',baseline:'4',finish:'1'}).map(([name,value])=>[name,input(value)]));
 const result={textContent:''},breakdown={textContent:''},events={};
 const calculator={querySelector(selector){if(selector==='[data-campus-cost-result]')return result;if(selector==='[data-campus-cost-breakdown]')return breakdown;return fields[selector.slice('[data-campus-cost-'.length,-1)];},addEventListener(name,fn){events[name]=fn;}};
 const document={querySelector(){return null;},querySelectorAll(selector){return selector==='[data-campus-finish-calculator]'?[calculator]:[];}};
 const script=await readFile(new URL('./dist/public-plan-preview.js',import.meta.url),'utf8');
 vm.runInNewContext(script,{document,Intl,localStorage:{getItem(){throw Error('Private profile read');},setItem(){throw Error('Private profile write');}},fetch(){throw Error('Unexpected network request');}});
 assert.match(result.textContent,/\$17,200/);assert.match(breakdown.textContent,/\$46,800(?:\.00)? less than/);assert(Object.values(fields).every(field=>field.disabled===false));
 fields.finish.value='2';fields.finish.input();assert.match(result.textContent,/\$33,200/);assert.match(breakdown.textContent,/\$30,800(?:\.00)? less than/);
 fields.finish.value='5';fields.finish.input();assert.match(result.textContent,/\$81,200/);assert.match(breakdown.textContent,/\$17,200(?:\.00)? more than/);
 fields.finish.value='4';fields.outside.value='0';fields.finish.input();assert.match(breakdown.textContent,/The same entered total/);
 for(const [name,value]of [['baseline','1.5'],['finish','0'],['outside','Infinity'],['tuition','-1'],['living',''],['baseline','9'],['outside','1000001']]){
  const prior=fields[name].value;fields[name].value=value;fields[name].input();assert.match(result.textContent,/Enter nonnegative costs/);assert.equal(breakdown.textContent,'');fields[name].value=prior;
 }
 let prevented=false;events.submit({preventDefault(){prevented=true;}});assert(prevented);
});

test('article FAQ structured data uses exactly the visible reviewed answers and rejects ambiguous duplicate questions',()=>{
 const items=[{question:'Can everyone finish in one campus year?',answer:'The exact remaining courses, prerequisites and term offerings determine the schedule.'},{question:'What if my notes contain <script> text?',answer:'A literal </script> string remains text.'}];
 const {html,schema}=renderArticleFAQ(items);
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.equal(schema['@type'],'FAQPage');
 assert.deepEqual(schema.mainEntity.map(item=>({question:item.name,answer:item.acceptedAnswer.text})),items);
 assert.equal((html.match(/<details>/g)||[]).length,2);assert.deepEqual(renderArticleFAQ(undefined),{html:'',schema:null});
 assert.throws(()=>renderArticleFAQ([...items,{...items[0],question:'  CAN EVERYONE FINISH IN ONE CAMPUS YEAR?  '}]),/unique questions/);
 assert.throws(()=>renderArticleFAQ([{question:'Question',answer:''}]),/nonempty/);
});
