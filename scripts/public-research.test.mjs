import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateResearchContent,researchPath,researchDownloadPath,safeResearchToolHref,renderResearchHub,renderResearchReport,renderResearchChart,renderResearchTable,researchSchemas,renderResearchCSV,renderResearchJSON} from './public-research.mjs';
import {safeEditorialHref} from './public-editorial.mjs';

const fixture=()=>({reports:[{id:'sample-analysis',slug:'sample-analysis',title:'A reviewed sample',description:'A small synthetic report used to verify research publication and accessible data rendering.',publishedOn:'2026-11-28',updatedOn:'2026-11-29',dataPeriod:'2024–25 cohort',category:'Transfer research',readingMinutes:5,findings:[{label:'Share in this synthetic example',value:60,unit:'%',sourceId:'official-example'}],sections:[{id:'interpretation',title:'What this means',paragraphs:[{text:'The example describes this cohort, not an individual outcome.',sourceIds:['official-example']}]}],methods:[{text:'Divide the reported example count by its stated denominator.',sourceIds:['official-example']}],limitations:['This is a synthetic sample.'],sources:[{id:'official-example',title:'Official example data',publisher:'Example publisher',url:'https://example.edu/research?year=2024&view=all',publishedOn:'2026-11-01',accessedOn:'2026-11-29'}],dataset:{id:'sample-analysis-data',title:'Synthetic example dataset',description:'The selected values used in the synthetic example chart.',period:'2024–25',temporalCoverage:'2024/2025',columns:[{key:'group',label:'Group',type:'string'},{key:'share',label:'Share',type:'number',unit:'%'},{key:'count',label:'Count',type:'integer',nullable:true},{key:'derived',label:'Calculated',type:'boolean'}],rows:[{group:'Group A, "quoted"',share:60,count:6,derived:false,sourceIds:['official-example']},{group:'Group B',share:40,count:null,derived:true,sourceIds:['official-example']}],chart:{type:'bar',labelKey:'group',valueKey:'share',title:'Shares in the example cohort',description:'The two groups share the same denominator.',unit:'%'}}}]});
const validate=manifest=>validateResearchContent(manifest,{asOf:'2026-11-29'});

test('research validation rejects ungrounded rows, unsafe identifiers and misleading metadata',()=>{
 assert.equal(validate(fixture()).reports.length,1);
 for(const mutate of [
  data=>{data.reports[0].slug='../portal';},
  data=>{data.reports[0].updatedOn='2026-02-30';},
  data=>{data.reports[0].publishedOn='2026-12-01';},
  data=>{data.reports[0].sources[0].url='javascript:alert(1)';},
  data=>{data.reports[0].sources[0].publishedOn='2026-11-30';},
  data=>{data.reports[0].dataset.rows[0].sourceIds=['missing-source'];},
  data=>{delete data.reports[0].dataset.rows[0].count;},
  data=>{data.reports[0].dataset.rows[0].share=null;},
  data=>{data.reports[0].dataset.rows[0].share=Infinity;},
  data=>{data.reports[0].dataset.chart.max=50;},
  data=>{data.reports[0].findings[0].sourceId='missing-source';},
  data=>{data.reports[0].sections[0].id='sources';},
  data=>{data.reports[0].sections[0].id='behind-the-numbers';},
  data=>{data.reports[0].correctedOn='2026-11-29';}
 ]){const manifest=fixture();mutate(manifest);assert.throws(()=>validate(manifest));}
 const duplicate=fixture();duplicate.reports.push(structuredClone(duplicate.reports[0]));assert.throws(()=>validate(duplicate));
});

test('charts, tables and downloads retain the same values, citations and missing-data distinctions',()=>{
 const report=validate(fixture()).reports[0],chart=renderResearchChart(report),table=renderResearchTable(report),csv=renderResearchCSV(report),download=JSON.parse(renderResearchJSON(report));
 assert.match(chart,/Scale: 0 to 100%/);assert.match(chart,/--research-bar-size:60\.000%/);assert.match(chart,/--research-bar-size:40\.000%/);
 assert.match(chart,/href="#source-official-example"/);assert.match(chart,/href="https:\/\/example\.edu\/research\?year=2024&amp;view=all"/);
 assert.match(table,/<caption>Synthetic example dataset · 2024–25<\/caption>/);assert.match(table,/<th scope="row">Group A, &quot;quoted&quot;<\/th>/);assert.match(table,/Not reported/);
 assert.equal(csv,'group,share,count,derived,sourceIds\r\n"Group A, ""quoted""",60,6,false,official-example\r\nGroup B,40,,true,official-example\r\n');
 assert.deepEqual(download.dataset.rows,report.dataset.rows);assert.deepEqual(download.dataset.columns,report.dataset.columns);assert.deepEqual(download.sources,report.sources);assert.equal(download.report.dataPeriod,'2024–25 cohort');
 const grouped=fixture(),dataset=grouped.reports[0].dataset;dataset.columns.push({key:'otherShare',label:'Other share',type:'number'});dataset.rows.forEach(row=>{row.otherShare=row.share/2;});delete dataset.chart.valueKey;dataset.chart.series=[{key:'share',label:'Reported share'},{key:'otherShare',label:'Comparison share'}];validate(grouped);
 const groupedChart=renderResearchChart(grouped.reports[0]);assert.equal((groupedChart.match(/class="research-bar-row/g)||[]).length,4);assert.match(groupedChart,/Comparison share/);assert.match(groupedChart,/--research-bar-size:30\.000%/);
});

test('report prose is escaped and evidence, methods and correction history work without client code',()=>{
 const manifest=fixture(),report=manifest.reports[0];report.sections[0].paragraphs[0].text='<img src=x onerror=alert(1)>';report.correctedOn='2026-11-29';report.corrections=[{date:'2026-11-29',text:'Corrected the example label.'}];validate(manifest);
 const html=renderResearchReport(report),hub=renderResearchHub([report]);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(html,/<img src=x/);assert.doesNotMatch(html,/<script|localStorage|fetch\(/);
 for(const target of ['chart','interpretation','data','methods','limitations','sources','downloads'])assert(html.includes('id="'+target+'"'),target);
 assert.match(html,/<details id="methods"/);assert.match(html,/<details id="limitations"/);assert.match(html,/Corrected the example label\./);
 assert.match(html,/Data period:<\/strong> 2024–25 cohort/);assert.match(html,/datetime="2026-11-28"/);
 assert.match(html,/href="\/research\/data\/sample-analysis-data\.csv" download/);assert.match(hub,/href="\/research\/methodology\/"/);
 assert.equal(researchPath(report),'/research/sample-analysis/');assert.equal(researchDownloadPath(report,'json'),'/research/data/sample-analysis-data.json');
 assert.equal(safeEditorialHref('/research/sample-analysis/#methods'),'/research/sample-analysis/#methods');assert.equal(safeEditorialHref('/research/'),'/research/');assert.equal(safeEditorialHref('/research/data/private.json'),'');
});

test('Article and Dataset schema separate actual publication dates from data years',()=>{
 const report=validate(fixture()).reports[0],[article,dataset]=researchSchemas(report,{origin:'https://preview.example'});
 assert.deepEqual(article['@type'],['Article','Report']);assert.equal(article.datePublished,'2026-11-28');assert.equal(article.dateModified,'2026-11-29');assert.equal(dataset.temporalCoverage,'2024/2025');assert.equal(dataset.name,report.dataset.title);assert(!Object.hasOwn(dataset,'license'));
 assert.equal(article.hasPart['@id'],dataset['@id']);assert.deepEqual(dataset.distribution.map(item=>item.contentUrl),['https://preview.example/research/data/sample-analysis-data.csv','https://preview.example/research/data/sample-analysis-data.json']);assert.deepEqual(article.citation,report.sources.map(source=>source.url));
});

test('the story leads while proof, source access and downloads stay available without JavaScript',()=>{
 const manifest=fixture(),report=manifest.reports[0];
 report.sections.push({id:'next-question',title:'The next question to ask',paragraphs:[{text:'Check the remaining requirement before paying for another course.'}]});
 report.findings.push({label:'A secondary figure belongs with the evidence.',value:4,unit:'per full billing period',sourceId:'official-example'});
 validate(manifest);const html=renderResearchReport(report),header=html.match(/<header class="site-container research-header">([\s\S]*?)<\/header>/)[1];
 assert.match(html,/<nav class="research-story-footer"[^>]*><a href="\/degree-plans\/">Explore degree plans<\/a>/);assert.match(html,/<article class="research-report" data-no-step-trail>/);assert.doesNotMatch(header,/Research report|research-actions|research-findings|research-finding-value/);
 assert(html.indexOf('id="interpretation"')<html.indexOf('class="research-pullfact"'));
 assert(html.indexOf('class="research-pullfact"')<html.indexOf('id="next-question"'));
 assert(html.indexOf('id="next-question"')<html.indexOf('id="behind-the-numbers"'));
 assert(html.indexOf('id="behind-the-numbers"')<html.indexOf('id="chart"'));
 assert(html.indexOf('A secondary figure belongs with the evidence.')>html.indexOf('id="behind-the-numbers"'));
 assert.equal((html.match(/class="research-pullfact"/g)||[]).length,1);
 const toc=html.match(/<nav class="research-toc"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.deepEqual([...toc.matchAll(/href="#([^"]+)"/g)].map(match=>match[1]),['interpretation','next-question','behind-the-numbers']);
 const data=html.match(/<details id="data"([^>]*)>/)[1];assert(!/\bopen\b/.test(data),'The large table starts closed behind a native disclosure.');
 assert.match(html,/<summary>See the full data table/);assert.match(html,/<h3 id="research-chart-title">/);
 assert(html.indexOf('id="sources"')>html.indexOf('</details>',html.indexOf('id="limitations"')),'Inline source targets remain outside closed disclosures.');
 assert(html.indexOf('id="downloads"')<html.indexOf('id="data"'),'Downloads remain visible independently of the closed data table.');
 assert.match(html,/research-finding-unit--inline">%<\/span>/);assert.match(html,/<span class="research-finding-unit"> per full billing period<\/span>/);
});

test('the editorial hub previews actual rows and gives every story a headline and payoff',()=>{
 const manifest=fixture(),first=manifest.reports[0],second=structuredClone(first);
 first.previewTitle='Two real rows, with their stated values';second.id='second-analysis';second.slug='second-analysis';second.dataset.id='second-analysis-data';second.title='Another useful question';second.payoff='A short reason to read this story.';manifest.reports.push(second);validate(manifest);
 const html=renderResearchHub(manifest.reports),preview=html.match(/<figure class="research-feature-proof">([\s\S]*?)<\/figure>/)[1];
 assert.match(html,/<footer class="research-hub-footer">[\s\S]*href="\/degree-plans\/">Explore degree plans<\/a>/);assert.match(html,/data-no-step-trail/);assert.equal((html.match(/class="research-report-card(?: |")/g)||[]).length,2);
 assert.match(preview,/<figcaption>Two real rows, with their stated values<\/figcaption>/);assert.match(html,/research-feature-story/);assert.match(html,/A short reason to read this story\./);assert.doesNotMatch(html,/research-card-number|research-card-period|href="#source-/);
 for(const row of first.dataset.rows){assert(preview.includes(row.group.replaceAll('"','&quot;')));assert(preview.includes(row.share+'%'));}
 assert.match(preview,/href="\/research\/sample-analysis\/#sources"/);
 const currency=structuredClone(first);currency.dataset.chart.unit='USD';currency.dataset.rows[0].share=9452;currency.dataset.rows[1].share=9452;currency.dataset.chart.max=16000;
 const billedPreview=renderResearchHub([currency]);assert.equal((billedPreview.match(/<strong>\$9,452<\/strong>/g)||[]).length,2);
});

test('optional contextual tool links reuse only narrowly scoped internal tuition comparisons',()=>{
 const manifest=fixture(),report=manifest.reports[0],withoutTools=renderResearchReport(report);
 assert.doesNotMatch(withoutTools,/id="tools"|href="#tools"|Try the numbers for yourself/);
 report.toolLinks=[];validate(manifest);assert.equal(renderResearchReport(report),withoutTools,'An absent or empty field preserves existing report markup.');
 report.toolLinks=[{label:'Edit the UMPI tuition assumptions',href:'/compare/?school=umpi-yourpace#compare-costs',description:'Enter paid sessions and an outside-course budget. Most fees are excluded, so this is not the report’s tuition-plus-fees total.'},{label:'<script>escaped label</script>',href:'/compare/?school=tesu-standard#compare-costs',description:'<img src=x onerror=alert(1)> is plain text.'}];
 validate(manifest);const html=renderResearchReport(report);
 assert.equal((html.match(/id="tools"/g)||[]).length,1);assert.doesNotMatch(html,/href="#tools"/);assert.match(html,/href="\/compare\/\?school=umpi-yourpace#compare-costs"/);
 assert.match(html,/It excludes most fees\./);assert.match(html,/&lt;script&gt;escaped label&lt;\/script&gt;/);assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(html,/<script>|<img src=x/);
 assert(html.indexOf('id="tools"')>html.indexOf('id="interpretation"'));assert(html.indexOf('id="tools"')<html.indexOf('id="data"'));
 const unsafe=['https://degreesteps.com/compare/?school=umpi-yourpace#compare-costs','//degreesteps.com/compare/?school=umpi-yourpace#compare-costs','javascript:alert(1)','/compare/?school=umpi-yourpace&other=1#compare-costs','/compare/?school=umpi-yourpace&school=tesu-standard#compare-costs','/compare/?school=umpi-yourpace#other','/compare/?school=umpi-yourpace','/compare/?school=%75mpi-yourpace#compare-costs','/compare/?school=../portal#compare-costs','/research/?school=umpi-yourpace#compare-costs','/api/portal/profile'];
 for(const href of unsafe){assert.equal(safeResearchToolHref(href),'',href);const bad=fixture();bad.reports[0].toolLinks=[{label:'Comparison',href,description:'Tuition only.'}];assert.throws(()=>validate(bad),href);}
 for(const mutate of [
  data=>{data.reports[0].toolLinks=Array.from({length:4},()=>report.toolLinks[0]);},
  data=>{data.reports[0].toolLinks=[report.toolLinks[0],report.toolLinks[0]];},
  data=>{data.reports[0].toolLinks=[{...report.toolLinks[0],label:''}];},
  data=>{data.reports[0].toolLinks=[{...report.toolLinks[0],description:'x'.repeat(1001)}];},
  data=>{data.reports[0].toolLinks=[{...report.toolLinks[0],onclick:'alert(1)'}];},
  data=>{data.reports[0].sections[0].id='tools';}
 ]){const bad=fixture();mutate(bad);assert.throws(()=>validate(bad));}
});

test('published research manifest and built exports match their visible pages and sitemap dates',async()=>{
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8'),manifest=validateResearchContent(JSON.parse(await read('content/research/reports.json'))),sitemap=await read('dist/sitemap.xml');
 assert(manifest.reports.length>=2,'Launch includes multiple source-backed reports.');
 for(const report of manifest.reports){
  const path=researchPath(report),html=await read('dist'+path+'index.html');
  assert(html.includes('rel="canonical" href="https://degreesteps.com'+path+'"'));assert(html.includes('href="/research.css"'));assert(html.includes('<table class="research-data-table">'));
  assert(sitemap.includes('<loc>https://degreesteps.com'+path+'</loc><lastmod>'+report.updatedOn+'</lastmod>'));
  assert.equal(await read('dist'+researchDownloadPath(report,'csv')),renderResearchCSV(report));assert.equal(await read('dist'+researchDownloadPath(report,'json')),renderResearchJSON(report));
  const schemas=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));assert(schemas.some(schema=>schema['@type']==='Dataset'));assert(schemas.some(schema=>schema['@type']==='BreadcrumbList'));
  for(const source of report.sources)assert(html.includes('id="source-'+source.id+'"'));
 }
});
