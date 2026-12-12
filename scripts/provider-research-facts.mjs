/** Public research context only: never awards or removes a student's credits. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const https=value=>{try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}throw Error('Provider research needs an official HTTPS source.');};

export function recommendationWindowStatus(record,{asOf,completedOn,plannedCompletionOn}={}){
 if(!iso(asOf)||!iso(record?.recommendationStart)||!iso(record?.recommendationEnd)||record.recommendationStart>record.recommendationEnd)throw Error('Use exact reviewed recommendation dates.');
 for(const date of [completedOn,plannedCompletionOn])if(date!==undefined&&!iso(date))throw Error('Use an exact completion date.');
 const inside=date=>date>=record.recommendationStart&&date<=record.recommendationEnd;
 // Completion dates identify versions. The review clock never revokes an
 // existing university award, converts source credits, or upgrades a version.
 if(completedOn)return {status:inside(completedOn)?'completed-in-reviewed-window':'match-historical-version',studentRecordsChanged:false};
 if(plannedCompletionOn)return {status:inside(plannedCompletionOn)?'planned-in-reviewed-window':'future-window-not-verified',studentRecordsChanged:false};
 return {status:asOf>record.recommendationEnd?'renewal-not-verified':asOf<record.recommendationStart?'not-yet-effective':'reviewed-window',studentRecordsChanged:false};
}

// A registry can repeat an issuer's record under its learning platform.
// Never total multiple versions or grant credit from the registry alone.
export function recommendationsOn(records, completionDate) {
 const matches=new Map();
 for(const record of records){
  if(recommendationWindowStatus(record,{asOf:completionDate}).status!=='reviewed-window')continue;
  const key=record.aceId+'@'+record.version;
  const prior=matches.get(key);
  if(prior){
   const facts=({url,...data})=>JSON.stringify(data);
   if(facts(prior)!==facts(record))throw Error('Conflicting ACE records need review.');
  }else matches.set(key,record);
 }
 return [...matches.values()];
}

function recommendationRow(record){
 if(!record.aceId||!record.title||!Number.isSafeInteger(record.version)||record.version<1||!Number.isFinite(record.sourceCredits)||record.sourceCredits<=0||record.sourceCreditSystem!=='semester')throw Error('Keep exact ACE identity, version and original semester credits.');
 if(record.subjects){
  const valid=Array.isArray(record.subjects)&&record.subjects.length>0&&record.subjects.every(s=>s.subject&&Number.isFinite(s.sourceCredits)&&s.sourceCredits>0);
  if(!valid||record.subjects.reduce((sum,s)=>sum+s.sourceCredits,0)!==record.sourceCredits)throw Error('ACE subject credits must match the certificate total.');
 }
 const subjects=record.subjects?.map(s=>esc(s.subject)+' ('+s.sourceCredits+')').join(', ');
 return '<tr><th scope="row"><a href="'+esc(https(record.url))+'" target="_blank" rel="noopener">'+esc(record.aceId)+'</a><br>'+esc(record.title)+'</th><td>'+record.version+'</td><td>'+record.sourceCredits+' semester credits'+(subjects?'<br>'+esc(record.level)+'<br>'+subjects:'')+'</td><td>'+esc(record.recommendationStart)+' to '+esc(record.recommendationEnd)+'</td></tr>';
}

function recommendationTable(records,label){
 return '<div class="student-example-table" tabindex="0" role="region" aria-label="'+esc(label)+'"><table><thead><tr><th scope="col">Certificate</th><th scope="col">Version</th><th scope="col">Source recommendation</th><th scope="col">Reviewed completion window</th></tr></thead><tbody>'+records.map(recommendationRow).join('')+'</tbody></table></div>';
}

export function renderProviderResearchFacts(source){
 const review=source.recommendationReview;
 if(!review)return '';
 if(!iso(review.checkedOn)||!Array.isArray(review.records)||!review.records.length)throw Error('A recommendation review needs dated, exact records.');
 const active=recommendationsOn(review.records,review.checkedOn);
 const ended=review.records.filter(record=>record.recommendationEnd<review.checkedOn);
 const future=review.records.filter(record=>record.recommendationStart>review.checkedOn);
 const notice=ended.length===review.records.length?'<aside class="callout"><h3>These reviewed recommendation periods have ended</h3><p>For a new completion, use a verified recommendation covering your completion date before counting this learning toward a plan. An earlier completion or university award is not revoked by this notice.</p></aside>':'';
 const primary=active.length?recommendationTable(active,'Reviewed ACE certificate versions'):'';
 const previous=ended.length?recommendationTable(ended,'Earlier ACE certificate versions'):'';
 const history=active.length&&previous?'<details class="student-provider-details"><summary>See earlier certificate versions</summary>'+previous+'</details>':previous;
 const upcoming=future.length?'<h3>Upcoming recommendation periods</h3>'+recommendationTable(future,'Upcoming ACE certificate versions'):'';
 return '<section class="site-container narrow-content article-body" aria-labelledby="source-recommendation-windows"><h2 id="source-recommendation-windows">Which version covers your completion date?</h2><p>'+esc(review.renewalNote)+'</p><p>These are ACE source recommendations, not the credits a particular college awards.</p>'+notice+primary+upcoming+
  (review.overlapNote?'<h3>Will two certificates count in full?</h3><p>'+esc(review.overlapNote)+'</p>':'')+
  '<p>'+esc(review.historicalNote)+'</p>'+history+'<p><a href="/guides/ace-nccrs-and-accreditation/">Understand recommendation dates and transfer credit</a></p><p class="reviewed-note">Certificate records checked '+esc(review.checkedOn)+'.</p></section>';
}
