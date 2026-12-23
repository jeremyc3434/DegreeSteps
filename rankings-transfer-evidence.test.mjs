import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const Engine=require('./dist/rankings-engine.js'),UI=require('./dist/rankings.js');
const data=JSON.parse(fs.readFileSync(new URL('./dist/data/college-rankings.json',import.meta.url),'utf8'));
const norm=text=>String(text||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
const byId=id=>data.schools.find(school=>school.id===id);
const expanded=Engine.rank(data,{level:'bachelor'}).items;

const captures=new Map();
for(const entry of JSON.parse(fs.readFileSync('content/rankings/transfer-limits/transfer-limits.json','utf8')).entries)captures.set(entry.source.id,entry.source.capture);
for(const dir of fs.readdirSync('content/pathway-kits')){
  const files=[`content/pathway-kits/${dir}/school.json`,...(fs.existsSync(`content/pathway-kits/${dir}/programs`)?fs.readdirSync(`content/pathway-kits/${dir}/programs`).map(file=>`content/pathway-kits/${dir}/programs/${file}`):[])];
  for(const file of files){if(!fs.existsSync(file))continue;const json=JSON.parse(fs.readFileSync(file,'utf8'));for(const source of json.sources||[])if(source.capture&&!captures.has(source.id))captures.set(source.id,source.capture);}
}
const captureFor=id=>captures.get(id);
test('every displayed transfer limit is a verbatim quote from a retained capture of an official source on the school’s own domain',()=>{
  const limits=data.schools.flatMap(school=>school.transferEvidence.limits.map(limit=>({school,limit})));
  assert(limits.length>=20,'program and school limits are wired');
  for(const {school,limit} of limits){
    const source=school.sources.find(item=>item.id===limit.sourceId);
    assert(source&&source.kind==='official',school.id+' '+limit.id+' has an official source');
    const sourceDomain=new URL(source.url).hostname.split('.').slice(-2).join('.'),reviewed=(school.reviewedOfficialDomains||[]).find(d=>d.domain===sourceDomain&&d.basis);
    if(!reviewed)assert.equal(sourceDomain,new URL(school.website).hostname.split('.').slice(-2).join('.'),school.id+' source is on the school domain');
    const capture=captureFor(limit.sourceId);
    const hit=capture&&norm(fs.readFileSync(capture,'utf8')).includes(norm(limit.quote));
    assert(hit,school.id+' '+limit.id+' quote is in a capture of '+source.url);
  }
});

test('the schools Jeremy named now show a published limit, with exact URLs for Excelsior 113 and Purdue Global 75%',()=>{
  for(const id of ['university-of-phoenix','gcu','regent','purdue-global','excelsior','umgc','apus','bellevue','champlain','columbia-southern']){
    const school=byId(id),item=expanded.find(entry=>entry.id===id);
    assert.equal(school.transferEvidence.state,'published-limit',id);
    assert.equal(item.rating.transferTier,0,id);
    assert.equal(item.rating.components.find(entry=>entry.id==='transfer').status,'known',id);
  }
  const excelsior=byId('excelsior').transferEvidence.limits[0],purdue=byId('purdue-global').transferEvidence.limits[0];
  assert.equal(excelsior.quote,'Transfer up to 113 Credits');
  assert.match(byId('excelsior').sources.find(source=>source.id===excelsior.sourceId).url,/^https:\/\/www\.excelsior\.edu\/program\//);
  assert.equal(purdue.quote,'for up to 75% of your undergraduate degree');
  assert.equal(byId('purdue-global').sources.find(source=>source.id===purdue.sourceId).url,'https://www.purdueglobal.edu/transfer-students/');
  assert.equal(byId('university-of-phoenix').transferEvidence.limits[0].quote,'The typical transfer credit limit is 90 credits for bachelor’s degrees, and 45 credits for associate degrees.');
  assert.equal(byId('odu').transferEvidence.state,'partial','ODU publishes a residency rule only');
});

test('researched-but-unconfirmed and never-researched colleges are different states, and provider-only listings are the lowest group',()=>{
  const states=new Set(data.schools.map(school=>school.transferEvidence.state));
  assert(states.has('not-researched'));
  for(const school of data.schools.filter(entry=>entry.transferEvidence.state==='not-researched'))assert.equal(school.relevance.providerLeadOnly,true,school.id+' is provider-only');
  const never=expanded.find(item=>item.transferEvidence.state==='not-researched'),reviewed=expanded.find(item=>item.transferEvidence.state==='reviewed-no-limit')||{...never,transferEvidence:{...never.transferEvidence,state:'reviewed-no-limit',tier:2}};// round 2 resolved every reviewed school, so the label is checked on a synthetic copy
  assert.equal(UI.transferUnknownLabel(never),'Not researched yet');
  assert.equal(UI.transferUnknownLabel(reviewed),'Not yet confirmed');
  assert(UI.renderCard(never,0,{view:'general'}).includes('Not researched yet'));
  assert(UI.renderCard(reviewed,0,{view:'general'}).includes('Not yet confirmed'));
});

test('the neutral 50 transfer prior cannot lift an unconfirmed college above a confirmed one, but the rating stays visible',()=>{
  const items=expanded;let seenUnconfirmed=false;
  for(const item of items){
    if(item.rating.transferTier>0)seenUnconfirmed=true;
    else assert(!seenUnconfirmed,'a confirmed college is never listed after an unconfirmed one: '+item.id);
    assert(Number.isFinite(item.rating.score),'the numeric rating is kept for '+item.id);
  }
  assert(items.some((item,index)=>index>0&&item.rating.transferTier>items[index-1].rating.transferTier&&item.rating.score>items[index-1].rating.score),'the tradeoff is real: a lower rating can rank above a higher one');
  const tiers=items.map(item=>item.rating.transferTier);
  assert.deepEqual(tiers,[...tiers].sort((a,b)=>a-b),'groups are ordered 0,1,2,3');
  const military=Engine.rank(data,{level:'bachelor',view:'military'}).items;
  assert(military.every(item=>item.rating.transferTier===0),'the military view is not ordered by transfer evidence');
});

test('school-hosted partner tables rank above provider-only listings of equal rating',()=>{
  const sample=structuredClone(data);
  const base=sample.schools.find(school=>school.transferEvidence.state==='not-researched');
  const one=structuredClone(base),two=structuredClone(base);
  one.id='hosted-table';one.name='Hosted Table College';one.transferEvidence={state:'reviewed-no-limit',tier:1,limits:[],partnerTable:{sourceId:'x',url:'https://example.edu/sophia.pdf',title:'t',hostedBy:'school'}};
  two.id='provider-only';two.name='Provider Only College';two.transferEvidence={state:'not-researched',tier:3,limits:[],partnerTable:null};
  sample.schools=[two,one];
  const ranked=Engine.rank(sample,{level:'bachelor'}).items;
  assert.deepEqual(ranked.map(item=>item.id),['hosted-table','provider-only']);
  const hosted=data.schools.filter(school=>school.transferEvidence.partnerTable);
  assert(hosted.length>=3&&hosted.every(school=>school.transferEvidence.tier<=1||school.transferEvidence.state==='published-limit'||school.transferEvidence.tier===0));
});

test('count text explains 93 bachelor’s-degree colleges inside a research set of 97',()=>{
  const bachelor=expanded.length,total=data.schools.length;
  assert(bachelor<total);
  assert.equal(UI.countText(12,bachelor,total,'bachelor'),`Showing 12 of ${bachelor} bachelor’s-degree colleges · ${total} in the research set`);
  assert.equal(UI.countText(5,total,total,'any'),`Showing 5 of ${total} colleges`);
  const page=fs.readFileSync('dist/rankings/index.html','utf8');
  assert(page.includes(UI.compareCountText(Math.min(40,bachelor),bachelor)));
  assert(page.includes('rankings-compare-table'));
  assert(page.includes('Transfer evidence groups')===false,'methodology wording lives on the methodology page');
  assert(fs.readFileSync('dist/rankings/methodology/index.html','utf8').includes('Transfer evidence groups order the list.'));
});

test('Liberty, SNHU, Cumberlands, Azusa Pacific and California Baptist show a published limit with a verbatim quote and source link',()=>{
  const needed={
    liberty:'With Liberty, you can transfer in up to 75% of your degree',
    snhu:'At SNHU, you can transfer in up to 90 credits',
    cumberlands:'Undergraduate Students may transfer up to 75 percent',
    'azusa-pacific':'no more than 70 units of coursework from a two-year institution',
    'california-baptist':'A maximum of 100 semester units may be accepted in transfer'
  };
  for(const [id,needle] of Object.entries(needed)){
    const school=byId(id);
    assert(school,id+' is in the rankings data');
    const quotes=(school.transferEvidence.limits||[]).filter(limit=>limit.quote);
    assert(quotes.length,id+' has a quoted transfer limit');
    const card=UI.renderCard(school,0,{view:'general'});
    assert(card.includes('rankings-limit-quotes'),id+' card has an expandable quote block');
    assert(norm(card).includes(norm(needle)),id+' card includes the official quote');
    const source=school.sources.find(item=>item.id===quotes[0].sourceId);
    assert(source&&source.url,id+' quote cites a source URL');
    assert(card.includes(source.url),id+' card links the official source');
  }
});

test('a missing tuition benchmark is labeled as tuition and visually separated from transfer evidence',()=>{
  const missing=data.schools.find(school=>school.id==='excelsior'||school.name.includes('Western States'));
  const excelsior=byId('excelsior'),western=byId('ipeds-210438');
  assert.equal(UI.tuition(excelsior).value,'Tuition: not yet confirmed');
  assert.equal(UI.tuition(western).value,'Tuition: not yet confirmed');
  assert.match(UI.tuition(excelsior).detail,/tuition/i);
  const card=UI.renderCard(excelsior,0,{view:'general'});
  assert(card.includes('rankings-fact--tuition'));
  assert(card.includes('rankings-fact--transfer'));
  assert(card.includes('Tuition: not yet confirmed'));
  assert(fs.readFileSync('dist/rankings.css','utf8').includes('.rankings-fact--tuition'));
  const priced=data.schools.find(school=>school.tuition&&Number.isFinite(school.tuition.amount));
  assert(!UI.tuition(priced).value.startsWith('Tuition: not yet confirmed'));
});
