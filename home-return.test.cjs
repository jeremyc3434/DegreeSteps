'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('dist/home-return.js','utf8');
const key = 'degreepath-guide-v3';
const draft = {version:3,profile:{school:'Private school',degree:'Private degree'},learning:[]};
const plan = {...draft,selectedPathwayId:'tesu-general-management',sheet:{isExample:false}};
const courses = {...draft,profile:{},learning:[{id:'private-id',title:'Private course'}]};

// Model the shipped controls and only the browser capabilities this enhancement needs.
function mount(initial,blocked=false) {
  const document = {activeElement:null};
  function element(textContent='') {
    return {
      textContent,children:[],hidden:false,attributes:{},events:{},
      addEventListener(type,fn){this.events[type]=fn;},
      setAttribute(name,value){this.attributes[name]=value;},
      replaceChildren(...children){this.children=children;},
      contains(node){return this.children.includes(node);},
      focus(){document.activeElement=this;}
    };
  }
  const title=element('Find your degree'),lede=element('Ordinary search'),input=element(),resume=element(),search=element(),later=element();
  resume.hidden=true;
  const copy={'#home-title':title,'.home-journey-lede':lede,'.home-journey-start':search};
  resume.closest=selector=>selector==='.home-goal-copy'?{querySelector:name=>copy[name]}:null;
  search.querySelector=selector=>selector==='#home-search-q'?input:null;
  later.replaceChildren(input);
  document.getElementById=id=>id==='home-resume'?resume:null;
  document.querySelector=selector=>selector==='#home-search-q'?input:selector==='.home-search-later'?later:null;
  document.createElement=()=>element();
  let current=initial;
  const calls=[];
  const window=element();
  window.localStorage={
    getItem(name) {
      calls.push(name);
      if (blocked) throw Error('storage unavailable');
      return typeof current==='string'?current:JSON.stringify(current);
    },
    setItem(){calls.push('write');},removeItem(){calls.push('delete');}
  };
  window.fetch=()=>calls.push('network');
  vm.runInNewContext(source,{window,document,fetch:window.fetch});
  return {document,window,title,lede,input,resume,search,later,calls,
    change(next,eventKey=key){current=next;window.events.storage({key:eventKey});},
    restore(next){current=next;window.events.pageshow({persisted:true});}
  };
}

test('new, invalid, sample and inaccessible drafts leave the normal homepage alone',()=>{
  for(const value of [null,'{',{},draft,{...plan,version:2},{...plan,learning:null},{...plan,profile:[]},
    {...plan,sheet:{isExample:true}}, {...courses,sheet:{isExample:true}},
    {...plan,selectedPathwayId:'custom-target'}, {...plan,selectedPathwayId:'student-audit-missing'},
    {...plan,selectedPathwayId:'https://example.test'}, {...draft,learning:[{},null,{title:' '}]}
  ]) {
    const f=mount(value);
    assert.equal(f.title.textContent,'Find your degree');
    assert.equal(f.lede.textContent,'Ordinary search');
    assert.equal(f.search.hidden,false);
    assert.equal(f.later.hidden,false);
    assert.equal(f.resume.hidden,true);
    assert.equal(f.resume.children.length,0);
    assert.deepEqual(f.calls,[key]);
  }
  assert.equal(mount(plan,true).search.hidden,false);
  assert.doesNotThrow(()=>vm.runInNewContext(source,{document:{getElementById:()=>null}}));
});

test('only static copy and fixed destinations reach the hero',()=>{
  const id='student-audit-private';
  const starter={...courses,selectedPathwayId:id,customCurricula:[{route:{id},model:{id,starterMode:true}}]};
  for(const [state,url,label] of [
    [plan,'/plan.html#plan-next-action','Continue my plan'],
    [{...courses,profile:{pathwayId:'liberty-criminal-justice-online'}},'/plan.html#plan-next-action','Continue my plan'],
    [courses,'/start.html?sort=fit&fit=1','See matching degrees'],
    [starter,'/plan.html','Continue my outline']
  ]) {
    const f=mount(state);
    assert.equal(f.resume.hidden,false);
    assert.equal(f.search.hidden,true);
    assert.equal(f.later.hidden,true);
    const [link,toggle]=f.resume.children;
    assert.equal(link.href,url);
    assert.equal(link.textContent,label);
    assert.doesNotMatch(JSON.stringify([f.title,f.lede,link,toggle]),/private|saved|tesu|liberty|signed in/i);
    assert.deepEqual(f.calls,[key]);
  }
});

test('the disclosure keeps the original search input, text and keyboard focus',()=>{
  const f=mount(plan),toggle=f.resume.children[1];
  assert.equal(toggle.type,'button');
  assert.equal(toggle.attributes['aria-controls'],f.search.id);
  assert.equal(toggle.attributes['aria-expanded'],'false');
  toggle.events.click();
  assert.equal(toggle.attributes['aria-expanded'],'true');
  assert.equal(f.search.hidden,false);
  assert.equal(f.later.hidden,false);
  assert.equal(f.document.activeElement,f.input);
  f.input.value='business';
  f.restore(plan);
  assert.equal(f.search.hidden,false);
  toggle.focus();
  toggle.events.click();
  assert.equal(f.search.hidden,true);
  assert.equal(f.later.hidden,true);
  toggle.events.click();
  assert.equal(f.later.children[0],f.input);
  assert.equal(f.input.value,'business');
});

test('storage events and browser back keep relevant actions without interrupting an active search',()=>{
  const f=mount(null);
  f.change(plan,'unrelated-key');
  assert.deepEqual(f.calls,[key]);
  f.input.focus();
  f.change(courses);
  assert.equal(f.search.hidden,false);
  assert.equal(f.later.hidden,false);
  assert.equal(f.document.activeElement,f.input);
  const link=f.resume.children[0];
  f.restore(plan);
  assert.equal(link.href,'/plan.html#plan-next-action');
  link.focus();
  f.change(null,null);
  assert.equal(f.resume.hidden,true);
  assert.equal(f.title.textContent,'Find your degree');
  assert.equal(f.search.hidden,false);
  assert.equal(f.later.hidden,false);
  assert.equal(f.document.activeElement,f.input);
  assert.deepEqual(f.calls,[key,key,key,key]);
});
