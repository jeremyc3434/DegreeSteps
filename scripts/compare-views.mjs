/** Shared switcher so Schools, Rankings, and the Transfer Credit Benchmark stay distinct. */
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

const VIEWS=[
  ['schools','/schools/','Schools directory','Pick a school'],
  ['rankings','/rankings/','Rankings','Compare top transfer-friendly schools'],
  ['benchmark','/transfer-credit-benchmark/','Transfer Credit Benchmark','Full 13-school data table']
];

export function compareViewsNav(current){
  return '<nav class="compare-views" aria-label="School comparison views">'+VIEWS.map(([id,href,label,hint])=>'<a href="'+esc(href)+'"'+(current===id?' aria-current="page"':'')+'><strong>'+esc(label)+'</strong><span>'+esc(hint)+'</span></a>').join('')+'</nav>';
}
