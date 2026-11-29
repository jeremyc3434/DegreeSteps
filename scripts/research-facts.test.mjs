/** Curated November 2026 facts: cohort and credit-unit regressions must fail before publication. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateResearchContent} from './public-research.mjs';
const content=validateResearchContent(JSON.parse(readFileSync(new URL('../content/research/reports.json',import.meta.url),'utf8')));
const report=id=>{const found=content.reports.find(item=>item.id===id);assert(found,'Missing reviewed research report '+id);return found;};
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-9,actual+' differs from '+expected);

test('the returning-student extract retains one under-65 2024–25 denominator and labels its complement',()=>{
 const item=report('returning-to-college-2026'),rows=item.dataset.rows;
 assert.equal(rows.length,2);assert.equal(new Set(rows.map(row=>row.cohort)).size,1);
 for(const row of rows){assert.match(row.cohort,/Under-65/);assert.match(row.cohort,/2024–25/);assert.equal(row.sourceUrl,'https://nscresearchcenter.org/some-college-no-credential/');}
 assert.deepEqual(rows.map(row=>row.share),[34.4,65.6]);near(rows.reduce((sum,row)=>sum+row.share,0),100);
 assert.deepEqual(rows.map(row=>row.derived),[false,true]);assert.match(rows[1].calculation,/100.*34\.4.*65\.6/);
 assert(item.findings.some(f=>f.value==='37.77 million'));assert(item.findings.some(f=>f.value==='1.03 million'));
 assert.equal(item.publishedOn,'2026-11-29');assert.match(item.dataPeriod,/2024/);
});

test('the transfer funnel uses the original fall-2018 entry clock and never mixes the separate post-transfer cohort',()=>{
 const item=report('community-college-transfer-outcomes-2026'),rows=item.dataset.rows;
 assert.equal(rows.length,3);assert.equal(new Set(rows.map(row=>row.cohort)).size,1);
 for(const row of rows){assert.match(row.cohort,/First-time-ever fall 2018/);assert.match(row.cohort,/six years from entry/);}
 assert.deepEqual(rows.map(row=>row.share),[100,31.6,15.4]);assert.deepEqual(rows.map(row=>row.derived),[true,false,true]);
 near(rows[2].share,Math.round(31.6*48.7/100*10)/10);assert.match(rows[2].calculation,/round/);
 assert(!rows.some(row=>row.share===48.7||row.share===71.2||row.share===18));
 assert(item.findings.some(f=>f.value===48.7));
 const text=JSON.stringify(item.sections);assert.match(text,/71\.2/);assert.match(text,/2018[–-]19/);
});

test('selected-policy comparisons are seven options at six schools, with no inferred WGU semester conversion',()=>{
 const item=report('transfer-policy-caps-2026'),rows=item.dataset.rows;
 assert.equal(rows.length,7);assert.equal(new Set(rows.map(row=>row.institution)).size,6);
 const wgu=rows.find(row=>row.institution==='Western Governors University');assert(wgu);
 assert.equal(wgu.creditUnit,'competency unit');assert.equal(wgu.degreeUnits,110);assert.equal(wgu.overallMaxPercent,75);
 assert.equal(wgu.overallMaxUnits,null);assert.equal(wgu.minimumInstitutionUnits,null);assert.equal(wgu.sourceSpecificMaxUnits,null);
 for(const row of rows){assert.match(row.sourceUrl,/^https:\/\//);assert(row.conditions.length>20);if(row.overallMaxUnits!==null)near(row.overallMaxPercent,row.overallMaxUnits/row.degreeUnits*100);}
});

test('TESU residency-derived bounds keep the combined noncollegiate cap and APU keeps its smaller source cap',()=>{
 const rows=report('transfer-policy-caps-2026').dataset.rows,tesu=rows.filter(row=>row.institution==='Thomas Edison State University');
 assert.equal(tesu.length,2);assert.deepEqual(tesu.map(row=>row.overallMaxUnits),[105,114]);assert.deepEqual(tesu.map(row=>row.minimumInstitutionUnits),[15,6]);
 for(const row of tesu){assert.equal(row.sourceSpecificMaxUnits,90);assert.match(row.derivedFields,/overallMaxUnits/);assert.match(row.conditions,/not.*guarantee|not.*guaranteed/i);near(row.overallMaxUnits+row.minimumInstitutionUnits,row.degreeUnits);}
 const apu=rows.find(row=>row.institution==='American Public University');assert.equal(apu.overallMaxUnits,90);assert.equal(apu.sourceSpecificMaxUnits,60);assert.equal(apu.sourceSpecificCategory,'Nontraditional credit');
});

test('historical and current source dates are explicit and do not invent an exact WGU release date',()=>{
 const policy=report('transfer-policy-caps-2026'),catalog=policy.sources.find(source=>source.id==='wgu-november-catalog');assert(catalog);assert(!Object.hasOwn(catalog,'publishedOn'));
 const transfer=report('community-college-transfer-outcomes-2026'),gao=transfer.sources.find(source=>source.url==='https://www.gao.gov/products/gao-17-574');assert(gao);assert.equal(gao.publishedOn,'2017-08-14');
 const historical=[...transfer.sections.flatMap(section=>section.paragraphs),...transfer.methods,...transfer.limitations].filter(paragraph=>paragraph.sourceIds?.includes('gao-transfer-2017')).map(paragraph=>paragraph.text).join(' ');assert(historical);assert.match(historical,/historical/);assert.match(historical,/does not supply a current credit-loss rate/);if(/43\s*(?:%|percent)/.test(JSON.stringify(transfer)))assert.match(JSON.stringify(transfer),/2004(?:[–-]|\s+to\s+)(?:2009|09)/);
 for(const item of content.reports){assert.equal(item.publishedOn,'2026-11-29');assert.equal(item.updatedOn,'2026-11-29');assert(item.sources.every(source=>source.accessedOn<=item.publishedOn));}
});
