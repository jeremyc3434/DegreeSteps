/** Build a printable PLA portfolio packet from member workspace answers. */
const list=value=>Array.isArray(value)?value:[];
const text=value=>String(value??'').replace(/\s+/g,' ').trim();
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function plaGaps(portfolio){
  const gaps=[];
  if(!text(portfolio?.studentName))gaps.push('Add the name that should appear on the packet.');
  if(!text(portfolio?.program))gaps.push('Name the UMPI program this packet is for.');
  if(portfolio?.matriculated!==true)gaps.push('UMPI requires matriculation in an associate or bachelor’s program before Credit for Prior Learning.');
  if(portfolio?.enrolled!==true)gaps.push('The catalog requires enrollment in at least one UMPI course.');
  if(portfolio?.examOptionChecked!==true)gaps.push('UMPI asks students to use CLEP, DSST or a challenge exam when a test option is available.');
  const items=list(portfolio?.evidence);
  if(!items.length)gaps.push('Add at least one evidence item that shows college-level learning.');
  items.forEach((item,index)=>{
    const label='Evidence '+(index+1);
    if(!text(item.title))gaps.push(label+' needs a title.');
    if(!text(item.outcome))gaps.push(label+' needs the course outcome it is meant to show.');
    if(!text(item.description))gaps.push(label+' needs a short description of the work or training.');
  });
  return gaps;
}

export function exportPlaPacket(portfolio,policy){
  const gaps=plaGaps(portfolio);
  const evidence=list(portfolio?.evidence);
  const lines=[
    '# Prior Learning Assessment packet',
    '',
    'School: '+(policy?.school||'University of Maine at Presque Isle'),
    'Student: '+(text(portfolio?.studentName)||'Not entered'),
    'Program: '+(text(portfolio?.program)||'Not entered'),
    '',
    '## Published school rules used for this draft',
    ...(policy?.facts||[]).map(fact=>'- '+fact),
    '',
    '## Experience matched to course outcomes'
  ];
  if(!evidence.length)lines.push('No evidence items yet.');
  evidence.forEach((item,index)=>{
    lines.push('','### '+(index+1)+'. '+(text(item.title)||'Untitled evidence'));
    lines.push('- Type: '+(text(item.kind)||'Not entered'));
    lines.push('- Outcome: '+(text(item.outcome)||'Not entered'));
    lines.push('- Description: '+(text(item.description)||'Not entered'));
    if(text(item.dates))lines.push('- Dates: '+text(item.dates));
  });
  lines.push('','## Gaps to resolve before paying an assessment fee');
  if(!gaps.length)lines.push('No draft gaps were flagged. UMPI still decides eligibility and credit.');
  else gaps.forEach(gap=>lines.push('- '+gap));
  lines.push('','## Disclaimer',policy?.disclaimer||'The school determines eligibility for formal assessment and awards credit.');
  const markdown=lines.join('\n')+'\n';
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PLA portfolio packet</title><style>body{font:16px/1.5 Georgia,serif;max-width:720px;margin:32px auto;padding:0 16px;color:#1b2430}h1,h2,h3{line-height:1.2}li{margin:6px 0}</style></head><body><h1>Prior Learning Assessment packet</h1><p><strong>School:</strong> '+esc(policy?.school||'University of Maine at Presque Isle')+'</p><p><strong>Student:</strong> '+esc(text(portfolio?.studentName)||'Not entered')+'</p><p><strong>Program:</strong> '+esc(text(portfolio?.program)||'Not entered')+'</p><h2>Published school rules used for this draft</h2><ul>'+(policy?.facts||[]).map(fact=>'<li>'+esc(fact)+'</li>').join('')+'</ul><h2>Experience matched to course outcomes</h2>'+(evidence.length?evidence.map((item,index)=>'<h3>'+(index+1)+'. '+esc(text(item.title)||'Untitled evidence')+'</h3><ul><li>Type: '+esc(text(item.kind)||'Not entered')+'</li><li>Outcome: '+esc(text(item.outcome)||'Not entered')+'</li><li>Description: '+esc(text(item.description)||'Not entered')+'</li>'+(text(item.dates)?'<li>Dates: '+esc(text(item.dates))+'</li>':'')+'</ul>').join(''):'<p>No evidence items yet.</p>')+'<h2>Gaps to resolve before paying an assessment fee</h2>'+(gaps.length?'<ul>'+gaps.map(gap=>'<li>'+esc(gap)+'</li>').join('')+'</ul>':'<p>No draft gaps were flagged. UMPI still decides eligibility and credit.</p>')+'<p>'+esc(policy?.disclaimer||'The school determines eligibility for formal assessment and awards credit.')+'</p></body></html>';
  return{markdown,html,gaps,ready:gaps.length===0};
}
