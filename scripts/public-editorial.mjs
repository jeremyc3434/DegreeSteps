/** Structured editorial blocks and context-preserving actions for public resources. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list=value=>Array.isArray(value)?value:[];
export function safeEditorialHref(value){
 if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//')||value.length>2048||/[\\\u0000-\u001f\u007f]/.test(value))return '';
 const raw=value.split(/[?#]/,1)[0];if(/%|(?:^|\/)\.{1,2}(?:\/|$)/.test(raw))return '';
 try{const u=new URL(value,'https://degreesteps.com');if(u.origin!=='https://degreesteps.com'||u.hash&&!/^#[A-Za-z0-9_-]+$/.test(u.hash))return '';
  const allowed=/^\/(?:degree-plans|guides|blog|research|credit-sources|schools|authors)\/(?:[a-z0-9-]+\/)?$/.test(u.pathname)||/^\/(?:start|portal|courses|import-courses|compare-plans|programs|request-plan|degree-audit|community|school|campuses)\.html$/.test(u.pathname)||['/about/','/how-it-works/','/resources/','/compare/','/faq/','/privacy/'].includes(u.pathname);
  return allowed?u.pathname+u.search+u.hash:'';
 }catch{return '';}
}
export function articleAction(article){
 const supplied=article?.cta,href=safeEditorialHref(supplied?.href);
 if(href&&typeof supplied.label==='string'&&supplied.label.trim())return {label:supplied.label,href,description:String(supplied.description||'')};
 const actions={
  'organize-transcripts-and-credits':{label:'Upload my past courses',href:'/import-courses.html',description:'Bring a transcript or spreadsheet and review the courses together.'},
  'military-credit-jst-ccaf':{label:'Add my service learning',href:'/import-courses.html',description:'Keep military records and original course sources together.'},
  'degree-audit-and-what-if':{label:'Compare my degree options',href:'/compare-plans.html?from=courses',description:'Use the same course collection to compare available degrees.'},
  'switching-majors-with-transfer-credit':{label:'Compare where my courses fit',href:'/compare-plans.html?from=courses',description:'See which requirements change when the degree changes.'},
  'transfer-credit-for-campus-degrees':{label:'Explore a residential plan',href:'/degree-plans/liberty-business-residential/',description:'See an actual campus route with its outside coursework visible.'},
  'compare-transfer-credit-sources':{label:'Browse courses by provider',href:'/courses.html?tab=browse',description:'Compare available course choices and save the ones that interest you.'}
 };
 return actions[article?.slug]||{label:'Explore complete degree plans',href:'/degree-plans/',description:'See a researched route before making it your own.'};
}
export function sourceAction(source){
 const retired=['onlinedegree','uexcel','aleks'].includes(source?.id)||source?.status==='historical';
 if(retired||source?.id==='military-jst')return {label:retired?'Add my historical courses':'Add my military learning',href:'/import-courses.html',description:'Upload your original records and review the courses before adding them.'};
 const provider=({'study-com':'Study.com','modern-states':'CLEP','sophia':'Sophia','straighterline':'StraighterLine','clep':'CLEP','dsst':'DSST','saylor':'Saylor','coopersmith':'Coopersmith','davar':'Davar','tecep':'TECEP','christian-leaders':'Christian Leaders Institute','asu-ulc':'ASU Universal Learner','upi-study':'UPI Study'})[source?.id]||source?.id;
 const labels={sophia:'Browse Sophia courses','study-com':'Browse Study.com courses',straighterline:'Browse StraighterLine courses',clep:'Browse CLEP exams','modern-states':'Browse CLEP exams',dsst:'Browse DSST exams','asu-ulc':'Browse ASU courses','christian-leaders':'Browse Christian Leaders courses','upi-study':'Browse UPI Study courses'};
 return {label:labels[source?.id]||'Explore '+String(source?.name||'this source'),href:'/courses.html?provider='+encodeURIComponent(provider||''),description:'See available courses with this provider already selected.'};
}
export function renderActionCallout(action,title,description,extra=''){
 const href=safeEditorialHref(action?.href);if(!href)return '';
 return '<section class="site-container final-cta"><div><h2>'+esc(title||'Your next step')+'</h2><p>'+esc(description||action.description)+'</p></div><div><a class="site-button" href="'+esc(href)+'">'+esc(action.label)+'</a><p>Free to explore. Sign in to save your plan.</p>'+extra+'</div></section>';
}
export function renderSubscriptionCalculator(){return '<form class="article-subscription" data-subscription-calculator><h3>Try your own subscription budget</h3><p>Enter the fee and paid months you want to compare. The starting numbers are an illustration, not a quote.</p><label>Monthly provider fee ($)<input type="number" min="0" max="1000000" step="0.01" value="99" inputmode="decimal" data-calc-monthly disabled></label><label>Paid months<input type="number" min="1" max="60" step="1" value="1" inputmode="numeric" data-calc-months disabled></label><label>Extra provider charges ($)<input type="number" min="0" max="1000000" step="0.01" value="0" inputmode="decimal" data-calc-extras disabled></label><output data-calc-result aria-live="polite">$99 in entered provider charges</output><p>This is provider spending only. University tuition, financial aid and any unentered charges are separate. Paid months are your scenario; this does not predict course completion.</p><noscript><p>Example: a $99 monthly fee paid for two months is $198 before extra charges. Enable JavaScript to enter another scenario.</p></noscript></form>';}
export function renderCampusFinishCalculator(){
 const fields=[['tuition','Tuition per campus year ($)','9875','0','1000000','0.01','decimal'],['living','Housing and food per campus year ($)','9300','0','1000000','0.01','decimal'],['outside','Outside-course budget ($)','500','0','1000000','0.01','decimal'],['baseline','Campus years without this strategy','4','1','8','1','numeric'],['finish','Campus years in your transfer scenario','1','1','8','1','numeric']];
 return '<form class="article-subscription article-campus-budget" data-campus-finish-calculator><h3>What could less time on campus change?</h3><p>The starting example uses Cumberlands’ <a href="https://www.ucumberlands.edu/tuition-aid/tuition" target="_blank" rel="noopener noreferrer">published annual tuition and room and board</a>. The $500 outside-course budget is illustrative. Change the numbers for your situation.</p><div class="campus-budget-fields">'+fields.map(([name,label,value,min,max,step,mode])=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" inputmode="'+mode+'" data-campus-cost-'+name+' disabled></label>').join('')+'</div><output data-campus-cost-result aria-live="polite">$19,675 in the illustrated transfer scenario.</output><p data-campus-cost-breakdown>$19,175 in campus tuition, housing and food + $500 outside courses. This is $57,025 less than the four-year campus-only illustration.</p><p>This compares entered budgets, not graduation dates. Include fees and financial aid consistently; transfer scholarships and housing terms can change the comparison.</p><noscript><p>Enable JavaScript to change the example. The illustrated calculation is ($9,875 + $9,300) × 1 + $500, compared with ($9,875 + $9,300) × 4.</p></noscript></form>';
}
/** Visible questions and structured answers always come from the same reviewed text. */
export function renderArticleFAQ(faq){
 if(faq===undefined||Array.isArray(faq)&&faq.length===0)return {html:'',schema:null};
 if(!Array.isArray(faq)||faq.length>12)throw Error('Article FAQs must contain at most twelve reviewed questions.');
 const seen=new Set();
 for(const item of faq){
  if(typeof item?.question!=='string'||!item.question.trim()||item.question.length>240||typeof item.answer!=='string'||!item.answer.trim()||item.answer.length>3000||seen.has(item.question.trim().toLowerCase()))throw Error('Article FAQs need unique questions and nonempty, bounded answers.');
  seen.add(item.question.trim().toLowerCase());
 }
 return {html:'<section id="article-faq" class="article-faq"><h2>Common questions</h2>'+faq.map(item=>'<details><summary>'+esc(item.question)+'</summary><p>'+esc(item.answer)+'</p></details>').join('')+'</section>',schema:{'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq.map(item=>({'@type':'Question',name:item.question,acceptedAnswer:{'@type':'Answer',text:item.answer}}))}};
}
export function renderEditorialSection(section,index,{plans=[],renderPlanCard}={}){
 let body=list(section.paragraphs).map(text=>'<p>'+esc(text)+'</p>').join('');
 if(list(section.bullets).length)body+='<ul class="plain-list">'+section.bullets.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ul>';
 const table=section.table;
 if(table&&list(table.headers).length&&list(table.rows).length){
  const width=table.headers.length;if(!table.rows.every(row=>Array.isArray(row)&&row.length===width))throw Error('Editorial comparison rows must match their headers.');
  const stacked=table.responsive==='stacked';
  body+='<div class="article-comparison'+(stacked?' article-comparison--stacked':'')+'" tabindex="0" role="region" aria-label="'+esc(table.caption||'Comparison table')+'"><table'+(stacked?' role="table"':'')+'>'+(table.caption?'<caption>'+esc(table.caption)+'</caption>':'')+'<thead><tr>'+table.headers.map(text=>'<th scope="col">'+esc(text)+'</th>').join('')+'</tr></thead><tbody>'+table.rows.map(row=>'<tr>'+row.map((text,i)=>'<'+(i?'td':'th scope="row"')+(stacked&&i?' data-column-label="'+esc(table.headers[i])+'"':'')+'>'+esc(text)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</tbody></table></div>'+(table.note?'<p>'+esc(table.note)+'</p>':'');
 }
 if(section.callout){const c=section.callout,href=safeEditorialHref(c.href);body+='<aside class="article-callout">'+(c.title?'<h3>'+esc(c.title)+'</h3>':'')+'<p>'+esc(c.text)+'</p>'+(href&&c.label?'<a href="'+esc(href)+'">'+esc(c.label)+'</a>':'')+'</aside>';}
 if(section.planPreview){const plan=plans.find(plan=>plan.id===section.planPreview);if(!plan)throw Error('Editorial plan preview must reference a publication-ready route.');body+='<aside class="article-plan-preview" aria-label="Example degree route">'+renderPlanCard(plan).replaceAll('<h2>','<h3>').replaceAll('</h2>','</h3>')+'<p>This is the researched example route. It is separate from an individual student’s transcript and awards.</p></aside>';}
 if(section.calculator==='subscription')body+=renderSubscriptionCalculator();
 if(section.calculator==='campus-finish')body+=renderCampusFinishCalculator();
 return '<section id="section-'+(index+1)+'"><h2>'+esc(section.heading)+'</h2>'+body+'</section>';
}
export function articleAuthor(article,content){return list(content.authors).find(author=>author.id===article.authorId)||list(content.authors).find(author=>author.name===content.editorialByline)||null;}
export function authorPath(author){return author&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(author.id)?'/authors/'+author.id+'/':'';}
export function renderAuthorNote(author){const path=authorPath(author);if(!path)return '';return '<aside class="article-author"><h2>About this research</h2><p><strong><a href="'+esc(path)+'">'+esc(author.name)+'</a></strong>'+(author.role?' · '+esc(author.role):'')+'</p><details><summary>How we research</summary><p>'+esc(author.bio)+'</p></details></aside>';}
export function renderPlanLinks(links){const clean=list(links).map(link=>({...link,href:safeEditorialHref(link.href)})).filter(link=>link.href&&link.label);return clean.length?'<nav class="article-plan-links" aria-label="Relevant degree plans">'+clean.map(link=>'<a href="'+esc(link.href)+'">'+esc(link.label)+'</a>').join('')+'</nav>':'';}
