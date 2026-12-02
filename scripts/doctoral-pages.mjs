/** Public doctoral program pages (2026-12-01). One primary action per page: open the school's own program page. */
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeURL=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}};
const money=value=>'$'+Math.round(Number(value)).toLocaleString('en-US');
const list=v=>Array.isArray(v)?v:[];
export const STATE_LABELS=Object.freeze({'published':'Published','no-separate-limit':'No separate limit','does-not-affect-plan':'Does not affect the plan','student-choice':'Your choice','conflict':'Sources disagree','not-found':'Not published','not-researched':'Not researched yet'});
const FACT_ROWS=[['credits','Credits'],['courses','Courses'],['transfer','Transfer credit'],['session','Terms'],['concurrentCourses','Courses at a time'],['minimumPace','Minimum pace'],['residency','Residency'],['dissertation','Dissertation or project'],['minimumTime','Shortest time'],['schoolPace','School’s pace data'],['typicalTime','Typical time'],['maximumTime','Time limit'],['continuationFees','If it runs long'],['tuition','Tuition'],['fees','Fees'],['selfPaced','Study format'],['admission','Admission']];
const FORMAT_LABELS={'competency-based':'Online, competency-based','self-paced':'Online, self-paced','scheduled':'Online, scheduled courses'};
export const doctoralPath=program=>'/doctorates/'+program.id+'/';
const span=(a,b,fmt=String)=>a===b?fmt(a):fmt(a)+'–'+fmt(b);
const months=n=>n%12===0?(n/12)+' year'+(n===12?'':'s'):n+' months';

function evidenceHTML(evidence,sources){
  const rows=list(evidence).map(e=>{const s=sources.find(x=>x.id===e.sourceId);if(!s)return '';return '<li><q>'+esc(e.quote)+'</q><a href="'+esc(safeURL(s.url))+'" target="_blank" rel="noopener">'+esc(s.title)+'</a></li>';}).join('');
  return rows?'<details class="doctoral-quote"><summary>Source quote</summary><ul>'+rows+'</ul></details>':'';
}
function factHTML(key,label,fact,sources){
  if(!fact)return '';
  const value=key==='fees'?list(fact.items).map(i=>esc(i.label)+': '+money(i.amount)+(i.per==='term'?' each term':' once')).join('<br>'):esc(fact.label);
  const evidence=key==='fees'?list(fact.items).flatMap(i=>list(i.evidence)):fact.evidence;
  return '<div class="doctoral-fact" data-fact="'+esc(key)+'"><dt>'+esc(label)+'</dt><dd>'+value+'<span class="doctoral-state doctoral-state--'+esc(fact.state)+'">'+esc(STATE_LABELS[fact.state]||fact.state)+'</span>'+evidenceHTML(evidence,sources)+'</dd></div>';
}
export function renderDoctoralProgram(program,{sources,accreditation}){
  const e=program.estimate,range=e.typicalRange,f=program.facts;
  const accreditors=list(accreditation?.accreditors).map(a=>a.code).join(', ');
  const headline=range?'<p class="doctoral-estimate-value">'+span(range.totalLow,range.totalHigh,money)+'</p><p class="doctoral-estimate-note">Estimated total at a realistic '+span(range.monthsLow,range.monthsHigh)+' month pace'+(range.note?'. '+esc(range.note):'.')+'</p>'+(e.fastest?'<p class="doctoral-estimate-note"><strong>'+esc(e.fastest.label||'Fastest documented')+': '+esc(months(e.fastest.months))+', about '+money(e.fastest.total)+'.</strong> '+esc(e.fastest.note||'')+'</p>':''):'';
  const rows=e.scenarios.map(s=>'<tr'+(s.basis==='published-maximum'?' class="doctoral-row-risk"':(/^realistic-/.test(s.basis)||program.realisticDefault&&(s.months===program.realisticDefault.monthsLow||s.months===program.realisticDefault.monthsHigh))?' class="doctoral-row-default"':'')+'><th scope="row">'+esc(s.label)+'<small>'+esc(months(s.months))+(s.terms?' · '+s.terms+(f.session?.weeks?' billing session':' term')+(s.terms===1?'':'s'):'')+'</small>'+(s.note?'<small class="doctoral-pace-note">'+esc(s.note)+'</small>':'')+'</th><td class="doctoral-col-detail">'+(s.tuition==null?'—':money(s.tuition))+'</td><td class="doctoral-col-detail">'+(s.fees==null?'—':money(s.fees))+'</td><td><strong>'+money(s.total)+'</strong>'+(s.capped?'<small class="doctoral-cap-total">'+money(s.capped.total)+' with cap*</small>':'')+'</td></tr>').join('');
  const risk='<div class="doctoral-risk" role="note"><h3>If your dissertation or project runs long</h3><p>'+esc(f.continuationFees.label)+'</p>'+(e.extraTerm?'<p><strong>Each extra '+(e.extraTerm.months?e.extraTerm.months+'-month term':e.extraTerm.weeks+'-week billing session')+': about '+money(e.extraTerm.cost)+'.</strong>'+(e.longest?' At the '+esc(months(e.longest.months))+' limit, the total would be about '+money(e.longest.total)+'.':'')+'</p>':'')+'</div>';
  const used=new Set([...Object.values(f).flatMap(x=>[...list(x.evidence),...list(x.capEvidence),...list(x.items).flatMap(i=>list(i.evidence))]).map(x=>x.sourceId)]);
  const sourceRows=sources.filter(s=>used.has(s.id)).map(s=>'<li><a href="'+esc(safeURL(s.url))+'" target="_blank" rel="noopener">'+esc(s.title)+'</a><small>'+esc([s.edition,'Accessed '+s.accessedOn,'Recheck by '+s.recheckBy,'Capture '+String(s.sha256).slice(0,12)].join(' · '))+'</small></li>').join('');
  return '<section class="site-container page-intro doctoral-intro"><p class="page-context">'+esc(program.school)+' · '+esc(FORMAT_LABELS[program.format]||'Online')+'</p><h1>'+esc(program.title)+'</h1><p class="page-lede">'+esc(program.summary)+'</p>'
    +(accreditors?'<p class="doctoral-accreditation">Regionally accredited by '+esc(accreditors)+' <a href="'+esc(safeURL(accreditation.sourceUrl))+'" target="_blank" rel="noopener">(U.S. Department of Education DAPIP, checked '+esc(accreditation.checkedOn)+')</a></p>':'')
    +'<a class="site-button" href="'+esc(safeURL(program.programUrl))+'" target="_blank" rel="noopener">Open the official program page</a></section>'
    +'<div class="site-container narrow-content article-body doctoral-body"><section class="doctoral-estimate"><h2>Time and cost by pace</h2>'+headline
    +'<div class="doctoral-table-wrap"><table class="doctoral-table"><caption class="visually-hidden">Estimated cost by pace</caption><thead><tr><th scope="col">Pace</th><th scope="col" class="doctoral-col-detail">Tuition</th><th scope="col" class="doctoral-col-detail">Fees</th><th scope="col">Total</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
    +(f.tuition?.cap?'<p class="doctoral-fine doctoral-cap"><strong>* Tuition cap, if you qualify:</strong> '+esc(f.tuition.capNote)+evidenceHTML(f.tuition.capEvidence,sources)+'</p>':'')+'<p class="doctoral-fine">'+esc(e.basis)+' Books, aid, discounts and future price changes are not included.</p>'+risk+'</section>'
    +'<section><h2>Program facts</h2><dl class="doctoral-facts">'+FACT_ROWS.map(([key,label])=>factHTML(key,label,f[key],sources)).join('')+'</dl></section>'
    +'<section id="sources"><h2>Sources</h2><ul class="source-list doctoral-sources">'+sourceRows+'</ul><p class="doctoral-fine">The school decides admission, transfer credit and your degree requirements. Program accreditation and licensure are separate from institutional accreditation.</p><p><a href="/rankings/?level=doctorate">Compare doctoral programs</a></p></section></div>';
}
export function renderDoctoralHub(data){
  const cards=data.programs.map(p=>{const r=p.estimate.typicalRange;return '<article class="doctoral-card"><p class="page-context">'+esc(p.school)+'</p><h2><a href="'+esc(doctoralPath(p))+'">'+esc(p.title)+'</a></h2><p>'+esc(FORMAT_LABELS[p.format]||'Online')+'</p><dl><div><dt>Estimated total</dt><dd>'+(r?span(r.totalLow,r.totalHigh,money):'Not researched yet')+'</dd></div><div><dt>Realistic time</dt><dd>'+(r?span(r.monthsLow,r.monthsHigh)+' months':esc(p.facts.typicalTime.label))+'</dd></div><div><dt>Transfer credit</dt><dd>'+esc(p.facts.transfer.label)+'</dd></div></dl></article>';}).join('');
  return '<section class="site-container page-intro"><p class="page-context">Doctoral programs</p><h1>Fast, affordable doctorates, with the evidence in view.</h1><p class="page-lede">Each program lists its credits, transfer limit, terms, dissertation structure and time limits from the school’s own catalog, with a cost estimate for each pace. Only regionally accredited schools are included.</p><a class="site-button" href="/rankings/?level=doctorate">Compare doctorates in Rankings</a></section><section class="site-container doctoral-grid">'+cards+'</section>';
}
