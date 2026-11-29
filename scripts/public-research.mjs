/** Reviewed public research: one dataset supplies its chart, table and downloads. */
import assert from 'node:assert/strict';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=value=>typeof value==='string'&&value.trim().length>0;
const id=value=>typeof value==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const sourceURL=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};
const idsOf=item=>item?.sourceIds||(item?.sourceId?[item.sourceId]:[]);
const paragraphOf=item=>typeof item==='string'?{text:item}:item;
const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const readableNumber=value=>numeric(value)?new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(value):String(value??'');
const chartSeries=chart=>chart.series||[{key:chart.valueKey,label:''}];

export function researchPath(report){assert(id(report?.slug),'Research report needs a safe slug.');return '/research/'+report.slug+'/';}
export function researchDownloadPath(report,format){assert(id(report?.dataset?.id)&&['csv','json'].includes(format),'Research download needs a safe dataset ID and supported format.');return '/research/data/'+report.dataset.id+'.'+format;}
export function safeResearchToolHref(value){
 if(typeof value!=='string'||value.length>200||!/^\/compare\/\?school=[a-z0-9]+(?:-[a-z0-9]+)*#compare-costs$/.test(value))return '';
 try{const url=new URL(value,'https://degreesteps.com');return url.origin==='https://degreesteps.com'&&!url.username&&!url.password&&url.pathname==='/compare/'&&url.hash==='#compare-costs'?url.pathname+url.search+url.hash:'';}catch{return '';}
}

/** Validation runs before any report or downloadable data is published. */
export function validateResearchContent(manifest,{asOf=new Date().toISOString().slice(0,10)}={}){
 assert(manifest&&Array.isArray(manifest.reports),'Research content needs a reports array.');
 if(manifest.methodologyUpdatedOn!==undefined)assert(date(manifest.methodologyUpdatedOn)&&manifest.methodologyUpdatedOn<=asOf,'Research standards need an actual update date.');
 const seenIds=new Set(),seenSlugs=new Set(),seenDatasets=new Set();
 for(const report of manifest.reports){
  assert(id(report.id)&&!seenIds.has(report.id),'Research IDs must be safe and unique.');seenIds.add(report.id);
  assert(id(report.slug)&&!['data','methodology'].includes(report.slug)&&!seenSlugs.has(report.slug),'Research slugs must be safe, unique and outside reserved paths.');seenSlugs.add(report.slug);
  for(const key of ['title','description','dataPeriod','category'])assert(text(report[key]),report.id+': '+key+' is required.');
  assert(date(report.publishedOn)&&date(report.updatedOn)&&report.publishedOn<=report.updatedOn&&report.updatedOn<=asOf,report.id+': publication and update dates must be real, ordered and no later than the review date.');
  if(report.reviewedOn)assert(date(report.reviewedOn)&&report.reviewedOn<=asOf,report.id+': invalid reviewedOn.');
  for(const [key,maxLength] of [['payoff',350],['displayDataPeriod',200],['previewTitle',180]])if(report[key]!==undefined)assert(text(report[key])&&report[key].length<=maxLength,report.id+': '+key+' needs short plain text.');
  if(report.readingMinutes!==undefined)assert(Number.isInteger(report.readingMinutes)&&report.readingMinutes>0&&report.readingMinutes<=120,report.id+': readingMinutes must be a positive bounded integer.');
  const sourceIds=new Set();assert(Array.isArray(report.sources)&&report.sources.length,report.id+': cite the source material.');
  for(const source of report.sources){
   assert(id(source.id)&&!sourceIds.has(source.id)&&text(source.title)&&text(source.publisher)&&sourceURL(source.url),report.id+': sources need unique IDs, titles, publishers and public HTTPS URLs.');sourceIds.add(source.id);
   assert(date(source.accessedOn)&&source.accessedOn<=asOf,report.id+': source accessedOn must be the actual review date.');
   if(source.publishedOn)assert(date(source.publishedOn)&&source.publishedOn<=source.accessedOn,report.id+': source publication date must precede access.');
  }
  const checkCitations=(item,required=false)=>{const references=idsOf(item);assert(Array.isArray(references)&&(!required||references.length>0)&&new Set(references).size===references.length&&references.every(value=>sourceIds.has(value)),report.id+': missing, duplicated or unresolved source citation.');};
  const checkParagraph=(item,required=false)=>{const paragraph=paragraphOf(item);assert(text(paragraph?.text),report.id+': research paragraphs need plain text.');checkCitations(paragraph,required);};
  assert(Array.isArray(report.findings)&&report.findings.length>0&&report.findings.length<=6,report.id+': provide one to six key findings.');
  for(const finding of report.findings){assert(text(finding.label)&&(text(finding.value)||numeric(finding.value)),report.id+': findings need a label and finite value.');checkCitations(finding,true);}
  if(report.toolLinks!==undefined){
   assert(Array.isArray(report.toolLinks)&&report.toolLinks.length<=3,report.id+': toolLinks must contain at most three contextual links.');
   const toolTargets=new Set();
   for(const link of report.toolLinks){assert(link&&typeof link==='object'&&!Array.isArray(link)&&Object.keys(link).every(key=>['label','href','description'].includes(key))&&text(link.label)&&link.label.length<=120&&text(link.description)&&link.description.length<=1000&&safeResearchToolHref(link.href)&&!toolTargets.has(link.href),report.id+': tool links need bounded plain-text labels and descriptions, and unique internal comparison destinations.');toolTargets.add(link.href);}
  }
  const sectionIds=new Set(['chart','data','methods','limitations','sources','corrections','downloads','tools','behind-the-numbers','research-evidence-title']);
  assert(Array.isArray(report.sections)&&report.sections.length,report.id+': include the interpretation.');
  for(const section of report.sections){assert(id(section.id)&&!sectionIds.has(section.id)&&text(section.title)&&Array.isArray(section.paragraphs)&&section.paragraphs.length,report.id+': sections need unique IDs, titles and paragraphs.');sectionIds.add(section.id);section.paragraphs.forEach(item=>checkParagraph(item));}
  for(const key of ['methods','limitations']){assert(Array.isArray(report[key])&&report[key].length,report.id+': '+key+' must be explicit.');report[key].forEach(item=>checkParagraph(item));}
  if(report.correctedOn)assert(date(report.correctedOn)&&report.correctedOn<=report.updatedOn,report.id+': a correction cannot postdate the update.');
  if(report.corrections!==undefined){assert(Array.isArray(report.corrections),report.id+': corrections must be a dated list.');for(const correction of report.corrections)assert(date(correction.date)&&correction.date>=report.publishedOn&&correction.date<=report.updatedOn&&text(correction.text),report.id+': correction entries need actual dates and explanations.');}
  if(report.correctedOn)assert(report.corrections?.some(item=>item.date===report.correctedOn),report.id+': correctedOn needs a matching explanation.');
  const dataset=report.dataset;
  assert(dataset&&id(dataset.id)&&!seenDatasets.has(dataset.id)&&text(dataset.title)&&text(dataset.description)&&text(dataset.period),report.id+': dataset metadata must be complete and its ID unique.');seenDatasets.add(dataset.id);
  if(dataset.temporalCoverage)assert(/^\d{4}(?:-\d{2}(?:-\d{2})?)?(?:\/\d{4}(?:-\d{2}(?:-\d{2})?)?)?$/.test(dataset.temporalCoverage),report.id+': use ISO dates or years for temporalCoverage.');
  assert(Array.isArray(dataset.columns)&&dataset.columns.length>=2,report.id+': dataset needs labeled columns.');
  const columnKeys=new Set();
  for(const column of dataset.columns){assert(typeof column.key==='string'&&/^[a-zA-Z][a-zA-Z0-9_]*$/.test(column.key)&&column.key!=='sourceIds'&&!columnKeys.has(column.key)&&text(column.label)&&['string','number','integer','boolean'].includes(column.type),report.id+': dataset columns need unique keys, labels and types.');columnKeys.add(column.key);}
  assert(Array.isArray(dataset.rows)&&dataset.rows.length>0&&dataset.rows.length<=500,report.id+': dataset must contain one to five hundred reviewed rows.');
  for(const row of dataset.rows){
   assert(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).every(key=>columnKeys.has(key)||key==='sourceIds')&&[...columnKeys].every(key=>Object.hasOwn(row,key)),report.id+': dataset rows must match the declared columns.');
   for(const column of dataset.columns){const value=row[column.key];assert(value===null&&column.nullable===true||column.type==='string'&&typeof value==='string'||column.type==='boolean'&&typeof value==='boolean'||column.type==='integer'&&Number.isSafeInteger(value)||column.type==='number'&&numeric(value),report.id+': dataset value does not match '+column.key+' type.');}
   checkCitations(row,true);
  }
  const chart=dataset.chart;
  assert(chart?.type==='bar'&&text(chart.title)&&text(chart.description)&&columnKeys.has(chart.labelKey),report.id+': chart must name its labeled data columns.');
  const series=chartSeries(chart);
  assert(Array.isArray(series)&&series.length>0&&series.length<=2&&new Set(series.map(item=>item.key)).size===series.length&&series.every(item=>columnKeys.has(item.key)&&(!chart.series||text(item.label))),report.id+': bar charts support one or two labeled numeric series.');
  assert(dataset.columns.find(column=>column.key===chart.labelKey).type==='string'&&series.every(item=>['number','integer'].includes(dataset.columns.find(column=>column.key===item.key).type)&&dataset.rows.every(row=>numeric(row[item.key])&&row[item.key]>=0)),report.id+': bar charts need text labels and nonnegative finite numeric values.');
  if(chart.max!==undefined)assert(numeric(chart.max)&&chart.max>0&&dataset.rows.every(row=>series.every(item=>row[item.key]<=chart.max)),report.id+': chart maximum must include every plotted value.');
 }
 return manifest;
}

function citations(item,report){
 const references=idsOf(item);if(!references.length)return '';
 return '<span class="research-citations">'+references.map(sourceId=>{const index=report.sources.findIndex(source=>source.id===sourceId);assert(index>=0,'Research citation is missing.');return '<a href="#source-'+esc(sourceId)+'" aria-label="Source '+(index+1)+': '+esc(report.sources[index].title)+'">['+(index+1)+']</a>';}).join(' ')+'</span>';
}
function paragraphs(items,report){return items.map(item=>{const paragraph=paragraphOf(item);return '<p>'+esc(paragraph.text)+' '+citations(paragraph,report)+'</p>';}).join('');}
function dateLabel(value){return new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));}
function time(value){return '<time datetime="'+esc(value)+'">'+esc(dateLabel(value))+'</time>';}
function measuredValue(value,unit){
 if(unit==='USD'&&numeric(value))return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(value).replace(/\.00$/,'');
 return readableNumber(value)+(unit==='%'||unit==='percent'?'%':unit?' '+unit:'');
}
function findingValue(finding){
 const currency=finding.unit==='USD',inline=finding.unit==='%'||finding.unit==='percent';
 return esc(currency?measuredValue(finding.value,'USD'):readableNumber(finding.value))+(finding.unit&&!currency?'<span class="research-finding-unit'+(inline?' research-finding-unit--inline':'')+'">'+(inline?'%':' '+esc(finding.unit))+'</span>':'');
}
function storySection(section,report){return '<section id="'+esc(section.id)+'" class="research-section research-story-section"><h2>'+esc(section.title)+'</h2>'+paragraphs(section.paragraphs,report)+'</section>';}
function renderFeatureProof(report){
 const {dataset}=report,chart=dataset.chart,series=chartSeries(chart),rows=dataset.rows.slice(0,2),unit=chart.unit||dataset.columns.find(column=>column.key===series[0].key).unit||'',largest=Math.max(...dataset.rows.flatMap(row=>series.map(item=>row[item.key])),1),max=chart.max||(unit==='%'||unit==='percent'?Math.max(100,largest):largest);
 return '<figure class="research-feature-proof"><figcaption>'+esc(report.previewTitle||'From this analysis')+'</figcaption><div class="research-preview-bars">'+rows.flatMap(row=>series.map(item=>'<div class="research-preview-row"><span class="research-preview-label">'+esc(row[chart.labelKey])+(item.label?' · '+esc(item.label):'')+'</span><strong>'+esc(measuredValue(row[item.key],unit))+'</strong><span class="research-preview-track" aria-hidden="true"><span style="--research-bar-size:'+(row[item.key]/max*100).toFixed(3)+'%"></span></span></div>')).join('')+'</div><a href="'+researchPath(report)+'#sources">Read the analysis and sources</a></figure>';
}

export function renderResearchHub(reports,{intro='What counts toward your degree, what you might pay, and what to ask before you commit.'}={}){
 const [feature,...rest]=reports;
 const featureHTML=feature?'<article class="research-report-card research-feature-story"><div class="research-feature-copy"><p class="research-card-meta">'+esc(feature.category)+' · '+esc(feature.readingMinutes||6)+' min read</p><h2><a href="'+researchPath(feature)+'">'+esc(feature.title)+'</a></h2><p>'+esc(feature.payoff||feature.description)+'</p><a class="research-card-link" href="'+researchPath(feature)+'">Read the story</a></div>'+renderFeatureProof(feature)+'</article>':'';
 return '<section class="site-container research-hub-intro" data-no-step-trail><p class="research-kicker">DegreeSteps Research</p><h1>Before you make your next college move.</h1><p class="page-lede">'+esc(intro)+'</p></section><div class="site-container research-editorial-hub">'+featureHTML+(rest.length?'<section class="research-more-stories" aria-labelledby="research-reports-title"><h2 id="research-reports-title">More stories to help you decide</h2><div class="research-report-grid">'+rest.map(report=>'<article class="research-report-card"><p class="research-card-meta">'+esc(report.category)+' · '+esc(report.readingMinutes||6)+' min read</p><h3><a href="'+researchPath(report)+'">'+esc(report.title)+'</a></h3><p>'+esc(report.payoff||report.description)+'</p><a class="research-card-link" href="'+researchPath(report)+'">Read the story</a></article>').join('')+'</div></section>':'')+'<footer class="research-hub-footer"><p>Every story links to its sources and includes the data behind its charts.</p><a href="/degree-plans/">Explore degree plans</a><a href="/research/methodology/">How we check the numbers</a><a href="mailto:hello@degreesteps.com">Suggest a story or send a correction</a></footer></div>';
}

export function renderResearchMethodology(){return '<section class="site-container research-hub-intro" data-no-step-trail><h1>How we check the numbers.</h1><p class="page-lede">Every story links to its sources. Here is what we check before publishing, and what happens when something changes.</p></section><div class="site-container narrow-content research-body"><section class="research-section"><h2>Start with a useful question</h2><p>We focus on decisions students face: which credits count, what coursework remains, and how a college charges for it. A comparison of selected schools describes those schools, rather than every college.</p></section><section class="research-section"><h2>Say who and when the numbers describe</h2><p>A report published this year may describe students from an earlier year. We identify the group being measured, its data period, and the dates we checked each source. Different groups or follow-up periods should not be treated as the same result.</p></section><section class="research-section"><h2>Show the calculation</h2><p>We separate a publisher’s reported figure from a calculation we made. Each chart has a data table and CSV and JSON downloads. The methods explain the inputs, rounding and assumptions; the limitations explain what the result cannot tell you.</p></section><section class="research-section"><h2>Keep school decisions separate</h2><p>A published transfer policy is evidence for planning. Your school still evaluates your records and decides which credits satisfy your degree. Cost examples use their stated prices and assumptions; they are not personal quotes or graduation promises.</p></section><section class="research-section"><h2>Correct the record</h2><p>Stories are dated snapshots and do not refresh automatically. When we make a substantive change, we update the date. Corrections include an explanation on the story. Send a source, question or correction to <a href="mailto:hello@degreesteps.com">hello@degreesteps.com</a>.</p></section><section class="research-section"><h2>Use the work with its context</h2><p>When citing an analysis, include DegreeSteps, the story title, publication date and data period. Original source materials keep their own terms; our downloads do not grant a blanket license to them.</p></section><p><a href="/research/">Back to the stories</a> · <a href="/authors/">About the editorial team</a></p></div>';}

export function renderResearchChart(report,{headingLevel=2}={}){
 assert([2,3].includes(headingLevel),'Research chart heading level must follow the page hierarchy.');
 const {dataset}=report,chart=dataset.chart,series=chartSeries(chart),unit=chart.unit||dataset.columns.find(column=>column.key===series[0].key).unit||'',maximum=Math.max(...dataset.rows.flatMap(row=>series.map(item=>row[item.key])),1),max=chart.max||(unit==='%'||unit==='percent'?Math.max(100,maximum):maximum),chartSources=[...new Set(dataset.rows.flatMap(row=>row.sourceIds))].map(sourceId=>report.sources.find(source=>source.id===sourceId));
 const sourceGroups=new Map();for(const source of chartSources){if(!sourceGroups.has(source.publisher))sourceGroups.set(source.publisher,[]);sourceGroups.get(source.publisher).push(source);}
 const chartSourceLinks=[...sourceGroups].map(([publisher,sources])=>esc(publisher)+' '+sources.map(source=>'<a href="'+esc(sourceURL(source.url))+'" aria-label="'+esc(source.title)+'" target="_blank" rel="noopener noreferrer">['+(report.sources.indexOf(source)+1)+']</a>').join(' ')).join('; ');
 return '<section id="chart" class="research-chart-section" aria-labelledby="research-chart-title"><figure class="research-chart"><figcaption><h'+headingLevel+' id="research-chart-title">'+esc(chart.title)+'</h'+headingLevel+'><p>'+esc(chart.description)+'</p></figcaption><div class="research-chart-bars">'+dataset.rows.flatMap(row=>series.map((item,index)=>'<div class="research-bar-row'+(index?' research-bar-row--secondary':'')+'"><div class="research-bar-label">'+esc(row[chart.labelKey])+(item.label?' · '+esc(item.label):'')+'</div><div class="research-bar-track" aria-hidden="true"><span class="research-bar-fill" style="--research-bar-size:'+Math.max(0,Math.min(100,row[item.key]/max*100)).toFixed(3)+'%"></span></div><div class="research-bar-value">'+esc(measuredValue(row[item.key],unit))+' '+citations(row,report)+'</div></div>')).join('')+'</div><p class="research-chart-note"><strong>Data period:</strong> '+esc(dataset.period)+'. Scale: 0 to '+esc(measuredValue(max,unit))+'. <a href="#data">See the data table</a>.</p><p class="research-chart-note"><strong>Sources:</strong> '+chartSourceLinks+'.</p></figure></section>';
}

export function renderResearchTable(report){
 const {dataset}=report;
 return '<details id="data" class="research-details research-data-disclosure"><summary>See the full data table <span>'+dataset.rows.length+' rows</span></summary><div><p>'+esc(dataset.description)+'</p><div class="research-table-wrap" tabindex="0" role="region" aria-label="'+esc(dataset.title)+' data table"><table class="research-data-table"><caption>'+esc(dataset.title)+' · '+esc(dataset.period)+'</caption><thead><tr>'+dataset.columns.map(column=>'<th scope="col">'+esc(column.label)+(column.unit?' ('+esc(column.unit)+')':'')+'</th>').join('')+'<th scope="col">Sources</th></tr></thead><tbody>'+dataset.rows.map(row=>'<tr>'+dataset.columns.map((column,index)=>'<'+(index?'td':'th scope="row"')+'>'+esc(row[column.key]===null?(column.missingLabel||'Not reported'):readableNumber(row[column.key]))+'</'+(index?'td':'th')+'>').join('')+'<td>'+citations(row,report)+'</td></tr>').join('')+'</tbody></table></div></div></details>';
}

function renderResearchTools(report){
 if(!report.toolLinks?.length)return '';
 return '<section id="tools" class="research-section research-tools"><h2>Try the numbers for yourself</h2><p>Use your own pace and outside-course budget in the tuition comparison. It excludes most fees. Check its program and rate assumptions before comparing it with this story.</p><ul class="plain-list">'+report.toolLinks.map(link=>{const href=safeResearchToolHref(link.href);assert(href,'Research tool destination must be an internal comparison.');return '<li><a href="'+esc(href)+'">'+esc(link.label)+'</a><p>'+esc(link.description)+'</p></li>';}).join('')+'</ul></section>';
}

export function renderResearchReport(report,{author,contactEmail='hello@degreesteps.com'}={}){
 const authorName=author?.name||'DegreeSteps editorial team',authorHref=author&&id(author.id)?'/authors/'+author.id+'/':'/authors/degreesteps-editorial/';
 const toc=[...report.sections,{id:'behind-the-numbers',title:'Behind the numbers'}],first=report.sections[0],leadFinding=report.findings[0];
 const pullFact='<aside class="research-pullfact" aria-label="A finding from the analysis"><p class="research-finding-value">'+findingValue(leadFinding)+'</p><p class="research-finding-label">'+esc(leadFinding.label)+' '+citations(leadFinding,report)+'</p></aside>';
 const otherFindings=report.findings.length>1?'<div class="research-supporting-facts"><h3>Other figures in this story</h3><ul>'+report.findings.slice(1).map(finding=>'<li><strong>'+findingValue(finding)+'</strong> '+esc(finding.label)+' '+citations(finding,report)+'</li>').join('')+'</ul></div>':'';
 const sourceList='<section id="sources" class="research-sources"><h3>Sources</h3><ol class="research-source-list">'+report.sources.map(source=>'<li id="source-'+esc(source.id)+'"><a href="'+esc(sourceURL(source.url))+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+'</a><p class="research-source-meta">'+esc(source.publisher)+(source.publishedOn?' · Published '+time(source.publishedOn):' · Publication date not stated')+' · Accessed '+time(source.accessedOn)+'</p></li>').join('')+'</ol></section>';
 const downloads='<section id="downloads" class="research-downloads"><h3>Download the data</h3><p>These files contain the same rows as the chart and table, with source references in the JSON.</p><div class="research-actions"><a class="research-download-card" href="'+researchDownloadPath(report,'csv')+'" download>Download CSV</a><a class="research-download-card" href="'+researchDownloadPath(report,'json')+'" download>Download JSON</a></div></section>';
 const corrections='<details id="corrections" class="research-details research-corrections"><summary>Updates and corrections</summary><div>'+(report.corrections?.length?'<ul>'+report.corrections.map(item=>'<li>'+time(item.date)+': '+esc(item.text)+'</li>').join('')+'</ul>':'<p>No corrections have been recorded.</p>')+'<p>See something we should check? Email <a href="mailto:'+esc(contactEmail)+'">'+esc(contactEmail)+'</a>.</p></div></details>';
 return '<article class="research-report" data-no-step-trail><header class="site-container research-header"><div class="research-header-copy"><h1>'+esc(report.title)+'</h1><p class="page-lede">'+esc(report.description)+'</p><div class="research-meta"><span>By <a href="'+authorHref+'">'+esc(authorName)+'</a></span><span>Published '+time(report.publishedOn)+'</span>'+(report.updatedOn!==report.publishedOn?'<span>Updated '+time(report.updatedOn)+'</span>':'')+'<span>'+esc(report.readingMinutes||6)+' min read</span></div><p class="research-data-period"><strong>Data period:</strong> '+esc(report.displayDataPeriod||report.dataPeriod)+'</p></div></header><div class="site-container research-report-layout"><nav class="research-toc" aria-label="In this story"><h2>In this story</h2><ol>'+toc.map(item=>'<li><a href="#'+esc(item.id)+'">'+esc(item.title)+'</a></li>').join('')+'</ol></nav><div class="research-body"><div class="research-story">'+storySection(first,report)+pullFact+report.sections.slice(1).map(section=>storySection(section,report)).join('')+renderResearchTools(report)+'</div><section id="behind-the-numbers" class="research-evidence" aria-labelledby="research-evidence-title"><header><h2 id="research-evidence-title">Behind the numbers</h2><p>Check the comparison, follow the sources, or download the data.</p>'+(report.reviewedOn?'<p class="research-evidence-reviewed">Report reviewed '+time(report.reviewedOn)+'.</p>':'')+'</header>'+renderResearchChart(report,{headingLevel:3})+otherFindings+downloads+renderResearchTable(report)+'<details id="methods" class="research-details research-methods"><summary>How we worked it out</summary><div>'+paragraphs(report.methods,report)+'</div></details><details id="limitations" class="research-details"><summary>What this comparison can and cannot tell you</summary><div>'+paragraphs(report.limitations,report)+'</div></details>'+sourceList+corrections+'</section><nav class="research-story-footer" aria-label="Next steps and more research"><a href="/degree-plans/">Explore degree plans</a><a href="/research/">More stories</a><a href="/research/methodology/">How we check the numbers</a></nav></div></div></article>';
}

export function researchSchemas(report,{origin='https://degreesteps.com',author}={}){
 const url=origin+researchPath(report),dataset=report.dataset,datasetId=url+'#dataset',byline={'@type':author?.type==='Person'?'Person':'Organization',name:author?.name||'DegreeSteps editorial team',url:origin+'/authors/'+(author&&id(author.id)?author.id:'degreesteps-editorial')+'/'};
 return [{'@context':'https://schema.org','@type':['Article','Report'],'@id':url+'#report',headline:report.title,description:report.description,url,mainEntityOfPage:url,datePublished:report.publishedOn,dateModified:report.updatedOn,author:byline,publisher:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'},image:origin+'/images/degreesteps-social.png',inLanguage:'en',articleSection:report.category,citation:report.sources.map(source=>source.url),hasPart:{'@id':datasetId}},{'@context':'https://schema.org','@type':'Dataset','@id':datasetId,name:dataset.title,description:dataset.description,url:url+'#data',creator:byline,datePublished:report.publishedOn,dateModified:report.updatedOn,...(dataset.temporalCoverage?{temporalCoverage:dataset.temporalCoverage}:{}),measurementTechnique:report.methods.map(item=>paragraphOf(item).text).join(' '),variableMeasured:dataset.columns.map(column=>({'@type':'PropertyValue',name:column.label,...(column.unit?{unitText:column.unit}:{})})),isBasedOn:report.sources.map(source=>({'@type':'CreativeWork',name:source.title,url:source.url,publisher:{'@type':'Organization',name:source.publisher},...(source.publishedOn?{datePublished:source.publishedOn}:{})})),distribution:['csv','json'].map(format=>({'@type':'DataDownload',encodingFormat:format==='csv'?'text/csv':'application/json',contentUrl:origin+researchDownloadPath(report,format)}))}];
}

export function renderResearchCSV(report){
 const escapeCSV=value=>{const string=String(value??'');return /[",\r\n]/.test(string)?'"'+string.replaceAll('"','""')+'"':string;};
 const headers=[...report.dataset.columns.map(column=>column.key),'sourceIds'];
 return [headers,...report.dataset.rows.map(row=>[...report.dataset.columns.map(column=>row[column.key]),row.sourceIds.join(';')])].map(row=>row.map(escapeCSV).join(',')).join('\r\n')+'\r\n';
}
export function renderResearchJSON(report){return JSON.stringify({report:{id:report.id,title:report.title,path:researchPath(report),publishedOn:report.publishedOn,updatedOn:report.updatedOn,...(report.reviewedOn?{reviewedOn:report.reviewedOn}:{}),...(report.correctedOn?{correctedOn:report.correctedOn}:{}),dataPeriod:report.dataPeriod,methods:report.methods,limitations:report.limitations,...(report.corrections?.length?{corrections:report.corrections}:{})},dataset:report.dataset,sources:report.sources},null,2)+'\n';}
