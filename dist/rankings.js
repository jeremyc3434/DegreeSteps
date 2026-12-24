(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DegreeRankingsUI = api;
  if (typeof document !== 'undefined') api.start();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var PAGE_SIZE = 12;
  function Rep() { return (typeof globalThis !== 'undefined' && globalThis.DegreeReputation) || (typeof require === 'function' ? require('./reputation.js') : null); }
  function reputationEntry(item, options) { var R = Rep(), data = options && options.reputation; return (R && data && R.find(data,[item.id])) || item; }
  var REGIONAL_AGENCIES = {ACCJC:true,HLC:true,MSCHE:true,NECHE:true,NWCCU:true,SACSCOC:true,WSCUC:true};
  var STATES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',AS:'American Samoa',GU:'Guam',MP:'Northern Mariana Islands',PR:'Puerto Rico',VI:'U.S. Virgin Islands',FM:'Federated States of Micronesia',MH:'Marshall Islands',PW:'Palau'};
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); }
  function safeURL(value) { try { var url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch (_) { return ''; } }
  function yes(value) { return !!value && (value === true || /^(yes|verified|documented|reported|confirmed|available|present|known|campus|varsity|physical|physical-campus)$/i.test(String(value.status || value))); }
  function claimLabel(claim, fallback) { var text = claim && claim.label || fallback; return claim && claim.status === 'reported' && !/reported|2025/i.test(text) ? text + ' (reported 2025)' : text; }
  function publicName(item) { return (item && (item.displayName || item.name)) || ''; }
  function ipedsTitle(item) { return item && item.displayName && item.name && item.displayName !== item.name ? ' title="IPEDS directory name: ' + esc(item.ipedsName || item.name) + '"' : ''; }
  function accreditationInfo(item) {
    var record = item.accreditation || {}, agencies = (record.agencies || []).filter(function (agency) { return REGIONAL_AGENCIES[agency.code] && /^(reported-active|source-reviewed-institutional)$/.test(agency.status || record.status || ''); });
    var known = /^(reported-active|source-reviewed-institutional)$/.test(record.status || '') && agencies.length > 0 && (record.sourceIds || []).length > 0;
    return {known:known,agencies:agencies,status:record.status,checkedOn:record.checkedOn,scope:record.scope,reviewBasis:record.reviewBasis,sourceIds:record.sourceIds || []};
  }
  // College id -> /schools/<slug>/ (from the site build). Colleges without a school page keep the /school.html view.
  var schoolPagePaths = null, SCHOOL_PAGE = /^\/schools\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;
  function setSchoolPages(map) { schoolPagePaths = {}; Object.keys(map || {}).forEach(function (id) { if (SCHOOL_PAGE.test(map[id])) schoolPagePaths[id] = map[id]; }); }
  function schoolPages() { var copy = {}; Object.keys(schoolPagePaths || {}).forEach(function (id) { copy[id] = schoolPagePaths[id]; }); return copy; }
  function embeddedSchoolPages() {
    if (schoolPagePaths) return schoolPagePaths;
    var node = typeof document !== 'undefined' && document.getElementById ? document.getElementById('ds-school-pages') : null;
    try { setSchoolPages(node ? JSON.parse(node.textContent) : {}); } catch (_) { setSchoolPages({}); }
    return schoolPagePaths;
  }
  function schoolURL(item) { var pages = embeddedSchoolPages(); return Object.prototype.hasOwnProperty.call(pages, item.id) ? pages[item.id] : '/school.html?school=' + encodeURIComponent(item.id); }
  function availability(item) {
    var actions = item.actions || {}, ready = Number(actions.readyTemplates || 0), starting = Number(actions.startingPlans || 0);
    var brand = actions.programBrand === 'American Public University' ? 'APU ' : actions.programBrand ? actions.programBrand + ' ' : '';
    if (((item.rating || {}).scope || {}).level === 'doctorate') { var doctoral = doctoralProgram(item); return doctoral ? {label:'Doctoral plan', detail:doctoral.title, kind:'doctoral', href:doctoral.href} : {label:'Not researched yet', detail:'No doctoral program researched here yet', kind:'none'}; }
    return ready ? {label:'Complete plan', detail:ready + ' ' + brand + 'course-by-course plan' + (ready === 1 ? '' : 's'), kind:'ready'} : starting ? {label:'Starting plan', detail:starting + ' ' + brand + 'starting plan' + (starting === 1 ? '' : 's') + ' to review', kind:'starting'} : {label:'Create a plan', detail:'Start with an official degree link', kind:'create'};
  }
  function money(value) { return new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(value)); }
  // Doctorate cohort: show the researched doctoral program, never an undergraduate benchmark.
  function doctoralProgram(item) { var level = ((item.rating || {}).scope || {}).level; return level === 'doctorate' && (item.doctoralPrograms || [])[0] || null; }
  function tuition(item) {
    var value = item.tuition || {}, amount = value.amount;
    var level = ((item.rating || {}).scope || {}).level;
    if (level === 'doctorate') { var program = doctoralProgram(item), cost = program && program.typicalCost, time = program && program.typicalTime; return cost ? {amount:cost.low,value:money(cost.low) + (cost.low === cost.high ? '' : '–' + money(cost.high)) + ' estimated',detail:program.degree + (time ? ' at a realistic ' + (time.monthsLow === time.monthsHigh ? time.monthsLow : time.monthsLow + '–' + time.monthsHigh) + ' month pace' : '') + (program.fastest ? ' · ' + (program.fastest.label ? program.fastest.label.toLowerCase() : 'fastest documented') + ' ' + program.fastest.months + ' months, about ' + money(program.fastest.total) : '') + ' · planning estimate, not a quote'} : (program && program.fastest ? {amount:null,value:'No default pace',detail:program.degree + ' · the school publishes no typical time · ' + (program.fastest.label ? program.fastest.label.toLowerCase() : 'fastest documented') + ' ' + program.fastest.months + ' months, about ' + money(program.fastest.total) + ' · planning estimate, not a quote'} : {amount:null,value:'Program cost: not researched yet',detail:'Undergraduate rates do not apply to doctorates'}); }
    if (/^(graduate|master|doctorate|specialist)$/.test(level || '') && !/^(graduate|master|doctorate|specialist)$/.test(value.degreeLevel || '') && !(value.levels || []).some(function (entry) { return /^(graduate|master|doctorate|specialist)$/.test(entry); })) return {amount:null,value:'Tuition: not yet confirmed',detail:'Graduate tuition unknown; undergraduate rates do not apply'};
    if (amount == null || !Number.isFinite(Number(amount))) return {amount:null,value:'Tuition: not yet confirmed', detail:'Published tuition and fees unknown'};
    var period = value.period === 'credit' ? 'credit' : value.period === 'term' ? 'term' : value.period === 'month' ? 'month' : 'year';
    var formatted = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(amount));
    var basis = value.basis === 'annual-undergraduate-out-of-state' ? 'Out-of-state undergraduate tuition + required fees' : value.basis === 'annual-undergraduate-in-state' ? 'In-state undergraduate tuition + required fees' : value.basis || 'Published tuition + required fees';
    var year = value.academicYear || value.year;
    return {amount:Number(amount),value:formatted + ' / ' + period, detail:[year ? year + (period === 'year' ? ' annual benchmark' : '') : '', 'Institution-wide', basis, 'Program prices may differ'].filter(Boolean).join(' · ')};
  }
  function component(item, key) { return ((item.rating || {}).components || []).find(function (entry) { return entry.id === key; }) || ((item.generalRating || {}).components || []).find(function (entry) { return entry.id === key; }); }
  function reviewedTransferPolicy(item) {
    var policy = item.transferPolicy, scope = ((item.rating || {}).scope || (item.generalRating || {}).scope || {});
    if (!policy || !policy.label || !scope.level || !(policy.levels || []).some(function (level) { return level === scope.level || level !== 'doctorate' && scope.level !== 'doctorate' && /^(graduate|master|doctorate|specialist)$/.test(level) && /^(graduate|master|doctorate|specialist)$/.test(scope.level); })) return null;
    if (!Array.isArray(policy.modalities) || !policy.modalities.length || scope.modality !== 'any' && policy.modalities.indexOf(scope.modality) === -1) return null;
    if (!(policy.sourceIds || []).length || !policy.sourceIds.every(function (id) { return (item.sources || []).some(function (source) { return source.id === id && source.kind === 'official'; }); })) return null;
    var labels = {bachelor:'bachelor’s',associate:'associate',graduate:'graduate',master:'master’s',doctorate:'doctoral',specialist:'specialist'};
    return {label:/theoretical-bound/.test(policy.comparisonGroup || '') ? 'Program-specific transfer limits' : policy.label,originalLabel:policy.label,note:policy.note || '',scopeLabel:'Reviewed ' + policy.levels.map(function (level) { return labels[level] || level; }).join('/') + ' ' + policy.modalities.join('/') + ' policy',sourceIds:policy.sourceIds};
  }
  function evidenceText(value) {
    if (typeof value === 'string') return value;
    return value && (value.summary || value.description || value.text || value.label || value.value) || '';
  }
  function fact(item, key) {
    var entry = component(item, key);
    if (!entry || entry.status === 'unknown' || entry.score == null) { var policy = key === 'transfer' ? reviewedTransferPolicy(item) : null; return policy ? policy.label : key === 'transfer' ? transferUnknownLabel(item) : 'Not yet confirmed'; }
    return entry.summary || (entry.evidence || []).map(evidenceText).filter(Boolean)[0] || entry.note || entry.explanation || 'Policy evidence available';
  }
  var TIER_RANK_NOTE = 'Colleges with a published transfer limit come first, then school course tables, reviewed policy pages and provider-only listings. Rating orders colleges within each group, so a lower rating can rank above a higher one.';
  function transferEvidence(item) { return item.transferEvidence || {}; }
  function transferTier(item) { var tier = ((item.rating || {}).transferTier); return typeof tier === 'number' ? tier : 0; }
  function partialAppliesHere(item) { var level = ((item.rating || {}).scope || {}).level; return (transferEvidence(item).limits || []).some(function (limit) { return (limit.levels || []).indexOf(level) !== -1; }); }
  function transferUnknownLabel(item) { if (((item.rating || {}).scope || {}).level === 'doctorate') return 'Not researched yet'; var evidence = transferEvidence(item); if (evidence.state === 'not-researched') return 'Not researched yet'; if (evidence.state === 'partial' && partialAppliesHere(item)) return 'Partly confirmed'; return 'Not yet confirmed'; }
  function transferUnknownDetail(item) {
    if (((item.rating || {}).scope || {}).level === 'doctorate') return 'Doctoral transfer limits are program-specific and have not been researched for this college yet.';
    var evidence = transferEvidence(item);
    if (evidence.state === 'not-researched') return 'Only a provider (Sophia, Study.com or StraighterLine) lists this college. Its own transfer policy has not been reviewed.';
    if (evidence.partnerTable) return 'The college publishes a course table with a transfer partner, but no overall transfer limit is captured yet.';
    if (evidence.state === 'partial' && partialAppliesHere(item) && (evidence.limits || []).some(function (limit) { return limit.state === 'no-separate-limit-published'; })) return 'The college’s own catalog publishes no overall transfer cap. The rules shown still limit what counts.';
    if (evidence.state === 'partial' && partialAppliesHere(item)) return 'A related rule is published, but the overall transfer limit is not captured yet.';
    return 'We reviewed official pages but have not captured an overall transfer limit yet.';
  }
  function sourceFor(item, id) { return (item.sources || []).find(function (source) { return source.id === id; }); }
  function renderLimitQuotes(item, view) {
    var evidence = transferEvidence(item), limits = evidence.limits || [], tier = transferTier(item), note = '';
    if (view === 'military') return '';
    if (tier > 0) note = '<p class="rankings-tier-note">Transfer policy not confirmed: listed after colleges with a published limit. The rating uses a neutral 50 for transfer until it is.</p>';
    if (!limits.length) return note;
    return note + '<details class="rankings-limit-quotes"><summary>Published transfer limit and quote</summary><ul>' + limits.map(function (limit) {
      var source = sourceFor(item, limit.sourceId), url = source && safeURL(source.url);
      var programs = limit.programs ? '<small>Applies to ' + esc(limit.programs.count) + ' reviewed program' + (limit.programs.count === 1 ? '' : 's') + (limit.programs.examples && limit.programs.examples.length ? ', for example ' + esc(limit.programs.examples.join('; ')) : '') + '.</small>' : '';
      return '<li><strong>' + esc(limit.label) + '</strong><blockquote>“' + esc(limit.quote) + '”</blockquote>' + (limit.basis ? '<small>' + esc(limit.basis) + '</small>' : '') + programs + (source ? '<small>Source: ' + (url ? '<a href="' + esc(url) + '" rel="noopener">' + esc(source.title || url) + '</a>' : esc(source.title || 'Official source')) + (source.checkedOn ? ' · checked ' + esc(source.checkedOn) : '') + '</small>' : '') + '</li>';
    }).join('') + '</ul></details>';
  }
  function levelNoun(level) { return level === 'bachelor' ? 'bachelor’s-degree ' : level === 'associate' ? 'associate-degree ' : level === 'graduate' ? 'graduate-degree ' : level === 'doctorate' ? 'doctoral-degree ' : ''; }
  function countText(shown, matched, total, level) { return 'Showing ' + Number(shown).toLocaleString() + ' of ' + Number(matched).toLocaleString() + ' ' + levelNoun(level) + 'colleges' + (matched !== total ? ' · ' + Number(total).toLocaleString() + ' in the research set' : ''); }
  function ratingLabel(view) { return view === 'military' ? 'Provisional military support rating' : 'Provisional opportunity rating'; }
  function renderCard(item, index, options) {
    options = options || {};
    var rating = item.rating || {}, plan = availability(item), price = tuition(item), selected = (options.selected || []).indexOf(item.id) !== -1, doctoralView = (rating.scope || {}).level === 'doctorate';
    var transfer = component(item,'transfer'), policy = reviewedTransferPolicy(item), transferUnknown = !transfer || transfer.status === 'unknown' || transfer.score == null, transferDetail = policy && transferUnknown ? policy.scopeLabel + '; confirm your exact degree' : transferUnknown ? transferUnknownDetail(item) : 'Published limit, not a credit award. The college decides your credit awards';
    var campus = yes(item.campus), sports = yes(item.athletics), military = ((item.military || {}).badges || []).filter(function (badge) { return yes(badge); });
    var rank = Number(rating.coverage) >= 45 ? item.rank || item.cohortPosition || index + 1 : '—';
    var positionLabel = rank === '—' ? 'Position pending stronger evidence' : 'Rank ' + rank + ' in ' + (item.cohortLabel || 'selected degree cohort');
    var knownLabels = (rating.components || []).filter(function (entry) { return entry.status === 'known'; }).slice(0,3).map(function (entry) { var label = (entry.label || entry.id).toLowerCase(); return (rating.scope || {}).level === 'doctorate' ? ({'published tuition benchmark':'estimated program cost','transfer opportunity':'transfer limit'}[label] || label) : label; });
    var explanation = item.formatScopeNote || (knownLabels.length ? 'Rated on ' + knownLabels.join(', ') + '.' : 'Evidence is still developing. Unknown rating inputs use a neutral prior.');
    if (item.relevance && item.relevance.providerLeadOnly) explanation = 'Provider-published research lead; the college’s transfer acceptance and exact program still need confirmation.' + (item.formatScopeNote ? ' ' + item.formatScopeNote : '');
    var badges = (item.cohortLabel ? '<span class="rankings-badge rankings-badge--cohort">' + esc(item.cohortLabel) + '</span>' : '') + (campus ? '<span class="rankings-badge"' + (item.campus && item.campus.note ? ' title="' + esc(item.campus.note) + '"' : '') + '>' + esc(item.campus.status === 'reported' ? claimLabel(item.campus,'Not all programs fully online (2025)') : 'Teaching campus') + '</span>' : '') + (sports ? '<span class="rankings-badge rankings-badge--sport">' + esc(claimLabel(item.athletics,'Varsity athletics')) + '</span>' : '') + (options.view === 'military' ? military.slice(0,2).map(function (badge) { return '<span class="rankings-badge rankings-badge--military">' + esc(claimLabel(badge,'Military support reported (2025)')) + '</span>'; }).join('') : '');
    return '<article class="rankings-card" data-school-id="' + esc(item.id) + '"><div class="rankings-card-top"><span class="rankings-position" aria-label="' + esc(positionLabel) + '">' + esc(rank) + '</span><div class="rankings-identity"><p class="rankings-location">' + esc([item.city, item.state].filter(Boolean).join(', ') || 'Location not yet confirmed') + (Rep() ? ' · ' + Rep().controlInline(reputationEntry(item, options)) : '') + '</p><h3><a href="' + schoolURL(item) + '"' + ipedsTitle(item) + '>' + esc(publicName(item)) + '</a></h3><div class="rankings-badges">' + badges + '<span class="rankings-badge rankings-badge--plan">' + esc(plan.label) + '</span></div></div><div class="rankings-score"><strong>' + (rating.score == null ? '—' : esc(rating.score)) + '<span>/100</span></strong><span>' + (options.view === 'military' ? 'Support rating' : 'Opportunity rating') + '</span><small>Provisional</small></div></div><p class="rankings-explanation">' + esc(explanation) + '</p><dl class="rankings-facts"><div class="rankings-fact rankings-fact--tuition"><dt>' + (doctoralView ? 'Estimated program cost' : 'Published tuition benchmark') + '</dt><dd class="rankings-tuition-value">' + esc(price.value) + '</dd><dd class="rankings-fact-note"><small>' + esc(price.detail) + '</small></dd></div><div class="rankings-fact rankings-fact--transfer"><dt>' + (options.view === 'military' ? 'Military support evidence' : 'Transfer opportunity') + '</dt><dd class="rankings-fact-text">' + esc(options.view === 'military' ? (military.length ? military.length + ' sourced support signal' + (military.length === 1 ? '' : 's') : 'Not yet confirmed') : fact(item,'transfer')) + '</dd><dd class="rankings-fact-note"><small>' + (options.view === 'military' ? 'Confirm your program and individual eligibility' : esc(transferDetail)) + '</small></dd></div><div><dt>DegreeSteps plans</dt><dd>' + esc(plan.label) + '</dd><dd class="rankings-fact-note"><small>' + esc(plan.detail) + '</small></dd></div></dl>' + renderLimitQuotes(item, options.view) + (options.reputation && Rep() ? Rep().legalHTML(reputationEntry(item, options), options.reputation, {compact:true}) + Rep().sentimentHTML(reputationEntry(item, options), options.reputation, {compact:true}) : '') + '<div class="rankings-card-footer"><button type="button" class="rankings-source-button" data-rating-id="' + esc(item.id) + '">Rating &amp; sources <span>' + esc(rating.coverage == null ? 0 : rating.coverage) + '% evidence coverage</span></button><div class="rankings-card-actions"><button type="button" class="rankings-button rankings-button--secondary" data-compare-id="' + esc(item.id) + '" aria-pressed="' + selected + '" aria-label="' + (selected ? 'Remove ' : 'Compare ') + esc(publicName(item)) + (selected ? ' from comparison' : '') + '">' + (selected ? 'Added to compare' : 'Compare') + '</button><a class="rankings-button" href="' + esc(plan.href || schoolURL(item)) + '">' + (plan.kind === 'doctoral' ? 'See doctoral plan' : 'Explore degree plans') + '</a></div></div><div class="school-vote" data-school-vote data-vote-school="' + esc(item.id) + '"><p class="school-vote-summary" data-school-vote-summary>Be the first student to rate this school</p><div class="school-vote-actions"><button type="button" class="school-vote-btn" data-vote="up" aria-pressed="false">Recommend</button><button type="button" class="school-vote-btn" data-vote="down" aria-pressed="false">Flag concern</button></div><details class="school-vote-about"><summary>How student votes work</summary><p>One vote per browser. You can change or clear it. Votes never change a college rating, and no account is required.</p></details><p class="school-vote-status" role="status"></p></div></article>';
  }
  function renderCards(items, options) {
    options = options || {};
    var previous = null;
    return items.map(function (item,index) { var heading = ''; if (options.groupCohorts && item.cohortLabel !== previous) { heading = '<h3 class="rankings-cohort-heading">' + esc(item.cohortLabel || 'Degree cohort') + '<span>Compare ratings within this degree cohort.</span></h3>'; previous = item.cohortLabel; } return heading + renderCard(item,index,options); }).join('');
  }
  function sourcesHTML(sources) {
    var found = {};
    var rows = (sources || []).filter(function (entry) { var url = safeURL(entry.url); if (!url || found[url]) return false; found[url] = true; return true; });
    return rows.length ? '<ul class="rankings-sources">' + rows.map(function (source) { return '<li><a href="' + esc(safeURL(source.url)) + '" target="_blank" rel="noopener">' + esc(source.title || source.id || 'Official source') + '</a><span>' + esc([source.kind, source.version || source.release, source.checkedOn ? 'Checked ' + source.checkedOn : ''].filter(Boolean).join(' · ')) + '</span></li>'; }).join('') + '</ul>' : '<p>School-specific sources have not yet been recorded. Unknown facts remain unknown.</p>';
  }
  function renderAccreditation(item) {
    var info = accreditationInfo(item);
    if (!info.known) return '<h3>Institutional accreditation</h3><p>Regional institutional accreditation has not been confirmed in this dataset. An absent record is not a determination that the college is unaccredited. Verify current institutional and program requirements with the relevant agency.</p>';
    return '<h3>Institutional accreditation</h3><p><strong>' + (info.status === 'reported-active' ? 'Reported active in DAPIP' : 'Official institutional statement reviewed') + '</strong>' + (info.checkedOn ? ' · ' + esc(info.checkedOn) : '') + '. This evidence is separate from the rating and adds no prestige or recognition points.</p><ul class="rankings-accreditation-list">' + info.agencies.map(function (agency) { return '<li><strong>' + esc(agency.name || agency.code) + ' (' + esc(agency.code) + ')</strong>' + (agency.locationType ? '<span>Exact matched location: ' + esc(agency.locationName || item.name) + ' · ' + esc(agency.locationType) + '</span>' : '') + (safeURL(agency.url) ? '<a href="' + esc(safeURL(agency.url)) + '" target="_blank" rel="noopener">Official DAPIP record</a>' : '') + '</li>'; }).join('') + '</ul><p>' + esc(info.scope || 'Institutional accreditation for the exact matched institution or location; program accreditation and professional licensure are separate checks.') + (info.reviewBasis ? ' ' + esc(info.reviewBasis) : '') + '</p><p>Accreditation is not extended to another campus or a parent brand by assumption. Check the exact program’s accreditation and your jurisdiction’s professional licensure requirements separately.</p>';
  }
  function renderRelevance(item) {
    var relevance = item.relevance || {}, reasons = relevance.reasons || [];
    if (!reasons.length) return '';
    return '<h3>Why this college is included</h3><p>' + (relevance.providerLeadOnly ? 'This is a provider-published research lead. It does not confirm that the college will accept a particular course or apply it to your exact degree. Ask the college for its current policy and individual evaluation.' : 'The following sourced policy or study-format evidence makes this college relevant to transfer or accelerated-study research. Each reason has its own scope; inclusion does not establish every program’s policies.') + '</p><ul class="rankings-relevance-list">' + reasons.map(function (reason) { var ids = reason.sourceIds || [], sources = (item.sources || []).filter(function (source) { return ids.indexOf(source.id) !== -1; }); return '<li><strong>' + esc(reason.label || reason.kind) + '</strong>' + (reason.scope ? '<p>' + esc(reason.scope) + '</p>' : '') + sourcesHTML(sources) + '</li>'; }).join('') + '</ul>';
  }
  function renderTransferPolicy(item) {
    var policy = reviewedTransferPolicy(item);
    if (!policy) return '';
    var transfer = component(item,'transfer'), unscored = !transfer || transfer.status === 'unknown' || transfer.score == null;
    return '<h3>Reviewed transfer policy</h3><p><strong>' + esc(policy.originalLabel) + '</strong></p><p>' + esc(policy.note) + '</p><p>' + esc(policy.scopeLabel) + '. Your exact program, individual records and the college’s evaluation still determine credit awards.</p><p>' + (unscored ? '<strong>Comparable transfer rating input: unknown.</strong> This reviewed policy is available for planning, but is not converted into the rating’s comparable overall transfer input. Program-specific limits, source-category limits and institutional residency are different rules.' : 'The comparable transfer rating input is shown separately below. The reviewed policy is not an individual credit award.') + '</p>' + sourcesHTML((item.sources || []).filter(function (source) { return policy.sourceIds.indexOf(source.id) !== -1; }));
  }
  function renderProgramAvailability(item) {
    var scope = (item.rating || {}).scope || {};
    var notices = (item.programAvailabilityNotices || []).filter(function (notice) {
      return (!scope.level || scope.level === 'any' || (notice.levels || []).indexOf(scope.level) !== -1) && (!scope.modality || scope.modality === 'any' || (notice.modalities || []).indexOf(scope.modality) !== -1);
    });
    return notices.length ? '<section class="rankings-program-availability"><h3>Program availability</h3>' + notices.map(function (notice) {
      var sources = (item.sources || []).filter(function (source) { return (notice.sourceIds || []).indexOf(source.id) !== -1; });
      return '<p><strong>' + esc(notice.title) + '</strong></p><p>' + esc(notice.note) + '</p><p>Checked ' + esc(notice.checkedOn) + '. Excluded from current format ratings.</p>' + sourcesHTML(sources);
    }).join('') + '</section>' : '';
  }
  function renderEvidence(item, data, view, reputation) {
    var rating = item.rating || {}, interval = rating.interval || {}, components = rating.components || [];
    var ids = new Set(); components.forEach(function (entry) { (entry.sourceIds || []).forEach(function (id) { ids.add(id); }); });
    [item.campus,item.athletics,item.tuition].forEach(function (entry) { ((entry || {}).sourceIds || []).forEach(function (id) { ids.add(id); }); });
    var national = (data.sources || []).filter(function (source) { return ids.has(source.id); });
    return '<p class="rankings-dialog-context">' + esc(ratingLabel(view) + (item.cohortLabel ? ' · ' + item.cohortLabel : '')) + '</p><h2 id="rankings-evidence-title">' + esc(publicName(item)) + '</h2><p>A rating of <strong>' + esc(rating.score == null ? 'unknown' : rating.score) + '/100</strong> uses <strong>' + esc(rating.coverage == null ? 0 : rating.coverage) + '%</strong> of the weighted evidence. ' + esc(rating.confidence || 'Limited') + ' evidence confidence. The possible score range is <strong>' + esc(interval.min == null ? 'unknown' : interval.min) + '–' + esc(interval.max == null ? 'unknown' : interval.max) + '</strong>.</p><p>Missing evidence receives a neutral 50/100 prior. It is not proof of an average college, a zero cost, or a policy that does not exist. The range shows the possible effect of unresolved inputs, not a statistical confidence interval.</p>' + renderProgramAvailability(item) + renderRelevance(item) + renderTransferPolicy(item) + '<div class="rankings-component-list">' + components.map(function (entry) { var known = entry.score != null && entry.status !== 'unknown'; return '<div><div><strong>' + esc(entry.label || entry.id) + '</strong><span>' + esc(Number(entry.weight) <= 1 ? Math.round(Number(entry.weight) * 100) : entry.weight) + '% weight</span></div><span class="rankings-component-score">' + (known ? esc(entry.score) + '/100' : 'Unknown · neutral prior') + '</span><p>' + esc(entry.summary || entry.explanation || (entry.evidence || []).map(evidenceText).filter(Boolean).join(' ') || (known ? 'Supported by the sources listed below.' : 'Evidence has not yet been confirmed for this degree level and study mode.')) + '</p></div>'; }).join('') + '</div>' + renderAccreditation(item) + (Rep() ? Rep().controlDetailHTML(item, data, 3) + (reputation ? '<h3>Legal and regulatory record</h3>' + Rep().legalHTML(reputationEntry(item, {reputation:reputation}), reputation, {compact:false, showUnchecked:true}) + (Rep().sentimentHTML(reputationEntry(item, {reputation:reputation}), reputation, {compact:false}) ? '<h3>What students say online</h3>' + Rep().sentimentHTML(reputationEntry(item, {reputation:reputation}), reputation, {compact:false}) : '') : '') : '') + '<h3>Campus and athletics</h3><p>' + esc((item.campus || {}).label || 'Teaching campus: unknown') + '. ' + esc((item.athletics || {}).label || 'Varsity athletics: unknown') + '. Documented or nationally reported campus study and varsity athletics evidence are used only to order tied whole-number opportunity scores. Reporting years and campus access still need confirmation.</p><h3>Published price basis</h3><p>' + esc(tuition(item).value + ' · ' + tuition(item).detail) + '. This institution-wide undergraduate benchmark is not the selected program’s price; online prices may differ. It is separate from net price, living costs and a personalized cost to finish.</p>' + (view === 'military' ? '<p>These signals do not establish universal VA approval, benefit eligibility, Yellow Ribbon availability for every student, or guaranteed military-credit awards.</p>' : '') + '<h3>Sources and versions</h3>' + sourcesHTML([].concat(item.sources || [],national)) + '<p><a href="/rankings/methodology/">Read the complete ranking methodology</a> · <a href="/data/college-rankings.json">Download the ranking data</a></p>';
  }
  // Keep the selected study format and degree level only when this school
  // has a reviewed plan in that scope. Otherwise retain the school profile.
  function shortlistNext(item) {
    var scope = (item.rating || {}).scope || {}, actions = item.actions || {};
    var school = (actions.programBrand || publicName(item)).replace(/^The /i,'');
    var level = scope.level, format = scope.modality;
    var match = (actions.plans || []).some(function (plan) {
      return plan.kind === 'ready' && (!level || level === 'any' || plan.level === level) &&
        (!format || format === 'any' || (plan.modalities || []).indexOf(format) !== -1);
    });
    if (!match || !school) return '<a href="' + schoolURL(item) + '">Explore degree plans</a>';
    var href = '/start.html?school=' + encodeURIComponent(school) + '&confirm=0';
    if (level && level !== 'any') href += '&level=' + encodeURIComponent(level);
    if (format && format !== 'any') href += '&format=' + encodeURIComponent(format);
    return '<a href="' + esc(href) + '">Find matching degrees</a>';
  }
  function comparisonTable(items, view, reputation) {
    var rows = [
      ['Degree cohort',function (item) { return esc(item.cohortLabel || 'Degree scope not confirmed'); }],
      ['Regional institutional accreditation',function (item) { var info=accreditationInfo(item); return info.known ? info.agencies.map(function (agency) { return esc(agency.code); }).join(', ') + '<small>' + (info.status === 'reported-active' ? 'Reported active' : 'Official statement reviewed') + (info.checkedOn ? ' · ' + esc(info.checkedOn) : '') + ' · Institutional scope only</small>' : 'Not confirmed in this dataset; this is not an unaccredited finding'; }],
      ['Ownership (IPEDS 2025)',function (item) { var info = Rep() ? Rep().controlInfo(item) : {label:'Unknown'}; return esc(info.label); }],
      ['Official legal and regulatory record',function (item) { return reputation && Rep() ? esc(Rep().legalLabel(reputationEntry(item, {reputation:reputation}))) : 'Not loaded'; }],
      ['What students say online',function (item) { return reputation && Rep() ? esc(Rep().sentimentLabel(reputationEntry(item, {reputation:reputation}))) : 'Not loaded'; }],
      ['Provisional ' + (view === 'military' ? 'support' : 'opportunity') + ' rating',function (item) { return esc(item.rating.score) + '/100'; }],
      ['Evidence coverage',function (item) { return esc(item.rating.coverage) + '% · ' + esc(item.rating.confidence || 'limited'); }],
      ['Possible score range',function (item) { var range = item.rating.interval || {}; return esc(range.min) + '–' + esc(range.max); }],
      ['Published tuition benchmark',function (item) { var value = tuition(item); return esc(value.value) + '<small>' + esc(value.detail) + '</small>'; }],
      ['Transfer opportunity',function (item) { return esc(fact(item,'transfer')); }],
      ['Teaching campus',function (item) { return esc((item.campus || {}).label || 'Unknown'); }],
      ['Varsity athletics',function (item) { return esc((item.athletics || {}).label || 'Unknown'); }],
      ['Military evidence',function (item) { var badges = ((item.military || {}).badges || []).filter(yes); return badges.length ? badges.map(function (badge) { return esc(badge.label); }).join('<br>') : 'Not yet confirmed'; }],
      ['DegreeSteps plans',function (item) { var plan = availability(item); return esc(plan.label) + '<small>' + esc(plan.detail) + '</small>'; }]
    ];
    var mixed = new Set(items.map(function (item) { return item.cohortLabel; })).size > 1;
    return '<p class="rankings-dialog-context">Your college shortlist</p><h2 id="rankings-comparison-title">Compare your options</h2><p>Use evidence coverage alongside each provisional rating. Published prices can have different years and billing bases; they are not personal finish-price estimates.</p>' + (mixed ? '<p class="rankings-comparison-scope-note" role="note">These colleges are shown in different degree cohorts. Their scores and prices are scoped separately; they do not form a shared ranking.</p>' : '') + '<div class="rankings-table-scroll" tabindex="0" role="region" aria-label="College comparison table"><table class="rankings-comparison-table"><thead><tr><th scope="col">What matters</th>' + items.map(function (item) { return '<th scope="col"><a href="' + schoolURL(item) + '"' + ipedsTitle(item) + '>' + esc(publicName(item)) + '</a></th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (row) { return '<tr><th scope="row">' + esc(row[0]) + '</th>' + items.map(function (item) { return '<td>' + row[1](item) + '</td>'; }).join('') + '</tr>'; }).join('') + '<tr><th scope="row">Your next step</th>' + items.map(function (item) { return '<td>' + shortlistNext(item) + '</td>'; }).join('') + '</tr></tbody></table></div><p class="rankings-small">A complete or starting plan is a DegreeSteps research status. Plan counts never affect a college’s rating.</p>';
  }
  var WGU_TRANSFER_CAVEAT = 'WGU’s transfer ceiling is 75%, but some competencies in each degree cannot be transferred, and transfer work must be evaluated before the first term. The Project Management pathway lists 32 nontransferable competency units, so that degree’s limit is lower.';
  function planCount(item) { return Number((item.actions || {}).readyTemplates || 0); }
  function publishedLimit(item) {
    var limits = (transferEvidence(item).limits || []), level = ((item.rating || {}).scope || {}).level;
    return limits.find(function (limit) { return !level || level === 'any' || (limit.levels || []).indexOf(level) !== -1; }) || limits[0] || null;
  }
  function transferCreditNumber(item) {
    var group = ((item.transferPolicy || {}).comparisonGroup) || '';
    if (/theoretical-bound|residency/.test(group)) return null;
    var limit = publishedLimit(item), policy = reviewedTransferPolicy(item);
    var text = [(limit && limit.label) || '', (limit && limit.quote) || '', (policy && policy.originalLabel) || '', item.transferSummary || ''].join(' ');
    if (!text.trim() || /credits required/i.test(text) && !/up to \d+/i.test(text)) return null;
    var upTo = text.match(/up to\s+(\d{2,3})\b/i);
    if (upTo && !new RegExp('up to\\s+' + upTo[1] + '\\s*%', 'i').test(text)) return Number(upTo[1]);
    var ofTotal = text.match(/\b(\d{2,3})\s+of\s+\d{2,3}\b/i);
    if (ofTotal) return Number(ofTotal[1]);
    var creditMatch = text.match(/\b(\d{2,3})\s+(?:[A-Za-z\/-]+\s+){0,3}(?:semester |quarter )?(?:transfer )?credits?\b/i);
    return creditMatch ? Number(creditMatch[1]) : null;
  }
  function shortTransfer(item) {
    var credits = transferCreditNumber(item), policy = reviewedTransferPolicy(item), limit = publishedLimit(item);
    var label = (limit && limit.label) || (policy && policy.label) || item.transferSummary || fact(item, 'transfer');
    if (policy && /theoretical-bound/.test((item.transferPolicy || {}).comparisonGroup || '')) return 'Program-specific';
    if (credits != null) return credits + ' credits';
    if (/75%/.test(label)) return 'Up to 75%';
    if (/50%/.test(label)) return 'Up to 50%';
    if (/no overall transfer cap|no separate transfer cap|no overall cap/i.test(label)) return 'No overall cap';
    if (String(label).length > 28) return transferEvidence(item).state === 'published-limit' ? 'Limit published' : fact(item, 'transfer');
    return label;
  }
  function pacingLabel(item) {
    var modes = item.modalities || [], reasons = ((item.relevance || {}).reasons || []);
    var format = modes.indexOf('online') !== -1 && modes.indexOf('campus') !== -1 ? 'Online and campus' : modes.indexOf('online') !== -1 ? 'Online' : modes.indexOf('campus') !== -1 ? 'Campus' : 'Format not confirmed';
    var accel = reasons.some(function (reason) { return reason.kind === 'accelerated-format'; });
    return accel ? format + ' · Self-paced' : format;
  }
  function compareAction(item) {
    return {href: schoolURL(item), label: planCount(item) > 0 ? 'View plans' : 'See school'};
  }
  function voteHTML(item) {
    return '<div class="school-vote" data-school-vote data-vote-school="' + esc(item.id) + '"><p class="school-vote-summary" data-school-vote-summary>Be the first student to rate this school</p><div class="school-vote-actions"><button type="button" class="school-vote-btn" data-vote="up" aria-pressed="false">Recommend</button><button type="button" class="school-vote-btn" data-vote="down" aria-pressed="false">Flag concern</button></div><details class="school-vote-about"><summary>How student votes work</summary><p>One vote per browser. You can change or clear it. Votes never change a college rating, and no account is required.</p></details><p class="school-vote-status" role="status"></p></div>';
  }
  function compareDetails(item, options) {
    options = options || {};
    var price = tuition(item), limit = publishedLimit(item), quotes = renderLimitQuotes(item, 'general');
    var extra = (item.id === 'wgu' ? '<p>' + esc(WGU_TRANSFER_CAVEAT) + '</p>' : '') + (limit && limit.label ? '<p>' + esc(limit.label) + '</p>' : '') + (price.detail ? '<p>' + esc(price.value + ' · ' + price.detail) + '</p>' : '<p>' + esc(price.value) + '</p>');
    return '<details class="rankings-row-details"><summary>Notes</summary>' + extra + quotes + (options.reputation && Rep() ? Rep().legalHTML(reputationEntry(item, options), options.reputation, {compact:true}) + Rep().sentimentHTML(reputationEntry(item, options), options.reputation, {compact:true}) : '') + voteHTML(item) + '</details>';
  }
  function renderCompareRow(item, options) {
    options = options || {};
    var price = tuition(item), plans = planCount(item), action = compareAction(item), transfer = shortTransfer(item);
    var cost = price.amount == null ? 'Not confirmed' : price.value.replace(' / year', '/yr');
    var credits = transferCreditNumber(item), fill = credits == null ? '' : Math.max(4, Math.min(100, Math.round(credits / 120 * 100)));
    var transferCell = '<span class="rankings-transfer-label">' + esc(transfer) + '</span>' + (credits == null ? '' : '<span class="rankings-transfer-bar" aria-hidden="true"><span style="width:' + fill + '%"></span></span><span class="rankings-transfer-meter">' + credits + ' / 120 cr</span>');
    return '<tr class="rankings-compare-row" data-school-id="' + esc(item.id) + '"><th scope="row" data-label="School"><a href="' + schoolURL(item) + '"' + ipedsTitle(item) + '>' + esc(publicName(item)) + '</a></th><td data-label="Transfer credits" data-transfer-credits="' + (credits == null ? '' : credits) + '">' + transferCell + '</td><td data-label="Cost and pacing" data-tuition="' + (price.amount == null ? '' : price.amount) + '"><span class="rankings-compare-cost">' + esc(cost) + '</span><span class="rankings-pill">' + esc(pacingLabel(item)) + '</span></td><td data-label="Free plans" data-plan-count="' + plans + '">' + plans + '</td><td data-label="Next step"><a class="rankings-button" href="' + esc(action.href) + '">' + esc(action.label) + '</a>' + compareDetails(item, options) + '</td></tr>';
  }
  function renderCompareTable(items, options) {
    options = options || {};
    if (!items.length) return '<div class="rankings-empty"><h2>No colleges match these filters.</h2><p>Try a broader search or clear the filters.</p><button type="button" class="rankings-button" data-rankings-reset>Clear filters</button></div>';
    return '<div class="rankings-table-wrap"><table class="rankings-compare-table"><caption class="rankings-sr-only">College comparison</caption><thead><tr><th scope="col">School</th><th scope="col">Transfer credits</th><th scope="col">Cost and pacing</th><th scope="col">Free plans</th><th scope="col">Next step</th></tr></thead><tbody>' + items.map(function (item) { return renderCompareRow(item, options); }).join('') + '</tbody></table></div>';
  }
  function compareCountText(shown, total) { return 'Showing ' + Number(shown).toLocaleString() + ' of ' + Number(total).toLocaleString() + ' colleges'; }
  function startCompare(host) {
    var form = host.querySelector('[data-rankings-filters]'), list = host.querySelector('#rankings-results'), count = host.querySelector('[data-rankings-count]'), error = host.querySelector('[data-rankings-error]');
    var data, repData = null, inputTimer, shown = 40, matched = [];
    function field(key) { return form.elements.namedItem(key); }
    function readURL() {
      var params = new URLSearchParams(location.search);
      ['q','modality','transfer','plans','sort'].forEach(function (key) { var control = field(key); if (!control) return; var value = params.get(key); if (value != null) { control.value = value; if (control.tagName === 'SELECT' && control.selectedIndex === -1) control.selectedIndex = 0; } else control.value = control.getAttribute('data-default') || (key === 'q' ? '' : control.value); });
    }
    function updateURL() {
      var params = new URLSearchParams();
      if (field('q').value) params.set('q', field('q').value);
      if (field('modality').value && field('modality').value !== 'any') params.set('modality', field('modality').value);
      if (field('transfer').value && field('transfer').value !== 'any') params.set('transfer', field('transfer').value);
      if (field('plans').value && field('plans').value !== 'any') params.set('plans', field('plans').value);
      if (field('sort').value && field('sort').value !== 'transfer') params.set('sort', field('sort').value);
      var query = params.toString();
      history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + location.hash);
    }
    function rankedItems() {
      var modality = field('modality').value || 'any', pace = modality === 'self-paced' ? 'any' : modality;
      var result = window.DegreeCollegeRankings.rank(data, {query: field('q').value, level: 'bachelor', modality: pace, view: 'general'});
      var items = result.items || [];
      if (modality === 'self-paced') items = items.filter(function (item) { return ((item.relevance || {}).reasons || []).some(function (reason) { return reason.kind === 'accelerated-format'; }); });
      if (field('transfer').value === 'published') items = items.filter(function (item) { return transferEvidence(item).state === 'published-limit'; });
      if (field('plans').value === 'ready') items = items.filter(function (item) { return planCount(item) > 0; });
      var sort = field('sort').value || 'transfer';
      items = items.slice();
      if (sort === 'name') items.sort(function (a, b) { return publicName(a).localeCompare(publicName(b)); });
      else if (sort === 'tuition') items.sort(function (a, b) { var av = tuition(a).amount, bv = tuition(b).amount; return (av == null ? Infinity : av) - (bv == null ? Infinity : bv) || publicName(a).localeCompare(publicName(b)); });
      else if (sort === 'plans') items.sort(function (a, b) { return planCount(b) - planCount(a) || publicName(a).localeCompare(publicName(b)); });
      else items.sort(function (a, b) { var av = transferCreditNumber(a), bv = transferCreditNumber(b); return (bv == null ? -1 : bv) - (av == null ? -1 : av) || publicName(a).localeCompare(publicName(b)); });
      return items;
    }
    function render() {
      if (!data) return;
      matched = rankedItems();
      var items = matched.slice(0, shown);
      list.innerHTML = renderCompareTable(items, {reputation: repData});
      if (count) count.textContent = compareCountText(items.length, matched.length);
      var more = host.querySelector('[data-rankings-more]');
      if (more) more.hidden = items.length >= matched.length;
      var total = host.querySelector('[data-rankings-total]'); if (total) total.textContent = Number((data.schools || []).length).toLocaleString();
      updateURL();
      host.setAttribute('data-rankings-ready', 'true');
      if (window.DegreeCommunitySignals && typeof window.DegreeCommunitySignals.mountVotes === 'function') window.DegreeCommunitySignals.mountVotes(document);
    }
    function reset() { form.reset(); field('sort').value = 'transfer'; shown = 40; render(); }
    host.addEventListener('click', function (event) {
      if (event.target.closest('[data-rankings-reset]')) reset();
      if (event.target.closest('[data-rankings-more]')) { shown += 40; render(); }
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); shown = 40; render(); });
    form.addEventListener('change', function (event) { if (event.target && event.target.name === 'q') return; shown = 40; render(); });
    field('q').addEventListener('input', function () { clearTimeout(inputTimer); inputTimer = setTimeout(function () { shown = 40; render(); }, 180); });
    window.addEventListener('popstate', function () { readURL(); render(); });
    function load() {
      error.hidden = true; host.setAttribute('aria-busy', 'true');
      var reputationRequest = fetch('/data/school-reputation.json', {credentials: 'same-origin'}).then(function (response) { return response.ok ? response.json() : null; }).catch(function () { return null; });
      fetch('/data/college-rankings.json', {credentials: 'same-origin'}).then(function (response) { return reputationRequest.then(function (reputation) { repData = reputation && Array.isArray(reputation.schools) ? reputation : null; return response; }); }).then(function (response) { if (!response.ok) throw new Error('Data request failed'); return response.json(); }).then(function (payload) { if (!window.DegreeCollegeRankings || !Array.isArray(payload.schools)) throw new Error('Ranking data unavailable'); data = payload; render(); }).catch(function () { error.hidden = false; host.setAttribute('data-rankings-ready', 'error'); }).finally(function () { host.setAttribute('aria-busy', 'false'); });
    }
    host.querySelector('[data-rankings-retry]').addEventListener('click', load);
    readURL(); load();
  }
  function start() {
    var host = document.querySelector('[data-rankings-root]');
    if (!host) return;
    if ((host.getAttribute('data-rankings-view') || 'general') === 'general') { startCompare(host); return; }
    var form = host.querySelector('[data-rankings-filters]'), list = host.querySelector('#rankings-results'), more = host.querySelector('[data-rankings-more]'), count = host.querySelector('[data-rankings-count]'), error = host.querySelector('[data-rankings-error]');
    var data, repData = null, ranked = [], selected = [], shown = PAGE_SIZE, activeDialogTrigger, inputTimer;
    var view = host.getAttribute('data-rankings-view') || 'general';
    var fieldKeys = {q:'query',state:'state',level:'level',modality:'modality',sort:'sort',athletics:'athletics',military:'military',coverage:'coverage',plans:'plans',accreditation:'accreditation',ownership:'ownership',record:'record',discussion:'discussion'};
    function field(key) { return form.elements.namedItem(key); }
    function readURL() {
      var params = new URLSearchParams(location.search);
      Object.keys(fieldKeys).forEach(function (key) { var control = field(key); if (!control) return; var value = params.get(key); if (value == null && key === 'modality' && view === 'campus') value = 'campus'; if (value != null) { control.value = value; if (control.tagName === 'SELECT' && control.selectedIndex === -1) control.selectedIndex = 0; } else control.value = control.getAttribute('data-default') || ''; });
      var moreFilters = form.querySelector('.rankings-more-filters'); if (moreFilters && ['athletics','military','coverage','plans','accreditation','ownership','record','discussion'].some(function (key) { var value = params.get(key); return value && value !== 'any'; })) moreFilters.open = true;
      shown = Math.max(PAGE_SIZE,Math.min(10000,Number(params.get('show')) || PAGE_SIZE));
      selected = Array.from(new Set((params.get('compare') || '').split(',').filter(Boolean))).slice(0,3);
    }
    function paramsNow() {
      var params = new URLSearchParams(location.search);
      Object.keys(fieldKeys).forEach(function (key) { var control = field(key); if (!control) return; var value = control.value; if (key === 'level') { if (value && value !== 'bachelor') params.set(key,value); else params.delete(key); } else if (value && value !== 'any' && !(key === 'sort' && value === 'rating')) params.set(key,value); else params.delete(key); });
      if (shown > PAGE_SIZE) params.set('show',String(shown)); else params.delete('show');
      if (selected.length) params.set('compare',selected.join(',')); else params.delete('compare');
      return params;
    }
    function updateURL() {
      var params = paramsNow(), query = params.toString();
      history.replaceState(null,'',location.pathname + (query ? '?' + query : '') + location.hash);
      host.querySelectorAll('[data-rankings-view-link]').forEach(function (link) { var p = new URLSearchParams(params); p.delete('show'); if (link.getAttribute('data-rankings-view-link') === 'campus') p.set('modality','campus'); else if (view === 'campus' && p.get('modality') === 'campus') p.delete('modality'); link.href = link.getAttribute('data-view-path') + (p.toString() ? '?' + p.toString() : ''); });
    }
    function chosenItems() { return selected.map(function (id) { var shownItem = ranked.find(function (item) { return item.id === id; }); if (shownItem) return shownItem; var level = field('level').value || 'bachelor', raw = data.schools.find(function (item) { return item.id === id; }); if (raw && level !== 'any' && !(raw.levels || []).some(function (entry) { return entry === level || level === 'graduate' && /^(graduate|master|doctorate|specialist)$/.test(entry); })) level='any'; return window.DegreeCollegeRankings.profile(data,id,{level:level,modality:field('modality').value || 'any',view:view === 'military' ? 'military' : 'general'}); }).filter(Boolean); }
    function updateTray() {
      var tray = host.querySelector('[data-compare-tray]'), items = chosenItems();
      tray.hidden = !items.length;
      tray.querySelector('[data-compare-count]').textContent = items.length + ' of 3 colleges selected';
      tray.querySelector('[data-compare-names]').innerHTML = items.map(function (item) { return '<button type="button" data-remove-compare="' + esc(item.id) + '" aria-label="Remove ' + esc(publicName(item)) + ' from comparison">' + esc(publicName(item)) + '<span aria-hidden="true">×</span></button>'; }).join('');
      tray.querySelector('[data-open-comparison]').disabled = items.length < 2;
      list.querySelectorAll('[data-compare-id]').forEach(function (button) { var id = button.getAttribute('data-compare-id'), on = selected.indexOf(id) !== -1, name = button.closest('[data-school-id]').querySelector('h3').textContent; button.setAttribute('aria-pressed',String(on)); button.setAttribute('aria-label',(on ? 'Remove ' : 'Compare ') + name + (on ? ' from comparison' : '')); button.textContent = on ? 'Added to compare' : 'Compare'; button.disabled = selected.length >= 3 && !on; });
      host.classList.toggle('rankings-has-comparison',!!items.length);
    }
    function render(options) {
      if (!data) return;
      options = options || {};
      var result = window.DegreeCollegeRankings.rank(data,{query:field('q').value,state:field('state').value,level:field('level').value || 'bachelor',modality:field('modality').value || 'any',view:view === 'military' ? 'military' : 'general',minCoverage:Number(field('coverage').value) || 0,templateStatus:field('plans').value === 'create' ? 'any' : field('plans').value || 'any'});
      ranked = result.items || [];
      if (field('plans').value === 'create') ranked = ranked.filter(function (item) { return availability(item).kind === 'create'; });
      if (field('athletics').value === 'varsity') ranked = ranked.filter(function (item) { return yes(item.athletics); });
      if (field('accreditation') && field('accreditation').value === 'regional') ranked = ranked.filter(function (item) { return accreditationInfo(item).known; });
      if (field('ownership') && field('ownership').value && field('ownership').value !== 'any' && Rep()) ranked = ranked.filter(function (item) { return Rep().controlMatches(item, field('ownership').value); });
      if (field('record') && field('record').value && field('record').value !== 'any' && Rep() && repData) ranked = ranked.filter(function (item) { return Rep().legalMatches(reputationEntry(item, {reputation:repData}), field('record').value); });
      if (field('discussion') && field('discussion').value && field('discussion').value !== 'any' && Rep() && repData) ranked = ranked.filter(function (item) { return Rep().sentimentMatches(reputationEntry(item, {reputation:repData}), field('discussion').value); });
      if (field('military').value === 'documented') ranked = ranked.filter(function (item) { return ((item.military || {}).badges || []).some(yes); });
      if (field('military').value === 'credit') ranked = ranked.filter(function (item) { return ((item.military || {}).badges || []).some(function (badge) { return yes(badge) && /credit|jst|ccaf/i.test(badge.id + ' ' + badge.label); }); });
      if (field('military').value === 'benefits') ranked = ranked.filter(function (item) { return ((item.military || {}).badges || []).some(function (badge) { return yes(badge) && /benefit|yellow|veteran|tuition|va-/i.test(badge.id + ' ' + badge.label); }); });
      var sort = field('sort').value;
      var cohortOrder={bachelor:0,associate:1,graduate:2};
      function cohortDiff(a,b) { return field('level').value === 'any' ? (cohortOrder[a.rating.scope.level] || 0) - (cohortOrder[b.rating.scope.level] || 0) : 0; }
      if (sort === 'name') ranked.sort(function (a,b) { return cohortDiff(a,b) || a.name.localeCompare(b.name); });
      if (sort === 'coverage') ranked.sort(function (a,b) { return cohortDiff(a,b) || (b.rating.coverage || 0) - (a.rating.coverage || 0) || b.rating.score-a.rating.score || a.name.localeCompare(b.name); });
      if (sort === 'tuition') ranked.sort(function (a,b) { var av=tuition(a).amount,bv=tuition(b).amount; return cohortDiff(a,b) || (av == null ? Infinity : av) - (bv == null ? Infinity : bv) || a.name.localeCompare(b.name); });
      var items = ranked.slice(0,shown);
      list.innerHTML = items.length ? renderCards(items,{view:view,selected:selected,groupCohorts:field('level').value === 'any',reputation:repData}) : '<div class="rankings-empty"><h3>No included colleges match these filters.</h3><p>Try a broader search, another degree level, or include colleges whose evidence is still being researched.</p><button type="button" class="rankings-button" data-rankings-reset>Clear filters</button><p class="rankings-empty-next"><a href="/request-plan.html">Start a plan from another college’s degree link</a></p></div>';
      count.textContent = countText(items.length, ranked.length, (data.schools || []).length, field('level').value || 'bachelor');
      more.hidden = items.length >= ranked.length;
      more.textContent = 'Show ' + Math.min(PAGE_SIZE,Math.max(0,ranked.length-items.length)) + ' more colleges';
      var orderNote = sort === 'tuition' ? 'Sorted by annual tuition benchmark (institution-wide, historical; program prices may differ). Unknown prices last.' : sort === 'coverage' ? 'Sorted by evidence coverage, then rating.' : sort === 'name' ? 'Sorted by college name.' : view === 'military' ? 'Sorted by military support rating. Unknown support is not evidence of no support.' : 'Sorted by transfer evidence, then rating. ' + TIER_RANK_NOTE;
      host.querySelector('[data-rankings-order]').textContent = (field('level').value === 'any' ? 'Discovery by degree cohort: bachelor’s, associate, then graduate. Scores and positions compare colleges within each cohort. ' : '') + orderNote;
      host.querySelector('[data-rankings-total]').textContent = Number((data.schools || []).length).toLocaleString();
      updateURL(); updateTray();
      if (options.focusId) { var target = list.querySelector('[data-school-id="' + CSS.escape(options.focusId) + '"] h3 a'); if (target) target.focus(); }
      host.setAttribute('data-rankings-ready','true');
    }
    function openDialog(id,html,trigger) {
      var dialog = document.getElementById(id); if (!dialog) return;
      if (html) dialog.querySelector('[data-dialog-body]').innerHTML = html;
      activeDialogTrigger = trigger || document.activeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open','');
      dialog.querySelector('[data-dialog-close]').focus();
    }
    function closeDialog(dialog) { if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open'); if (activeDialogTrigger && document.contains(activeDialogTrigger)) activeDialogTrigger.focus(); }
    function reset() { form.reset(); if (view === 'campus') field('modality').value = 'campus'; shown = PAGE_SIZE; render(); }
    host.addEventListener('click',function (event) {
      var compare = event.target.closest('[data-compare-id]'), remove = event.target.closest('[data-remove-compare]'), evidence = event.target.closest('[data-rating-id]');
      if (compare || remove) { var id = (compare || remove).getAttribute(compare ? 'data-compare-id' : 'data-remove-compare'), index = selected.indexOf(id); if (index !== -1) selected.splice(index,1); else if (selected.length < 3) selected.push(id); updateURL(); updateTray(); host.querySelector('[data-comparison-status]').textContent = selected.length + ' of 3 colleges selected for comparison.'; }
      if (event.target.closest('[data-open-comparison]')) openDialog('rankings-comparison',comparisonTable(chosenItems(),view,repData),event.target.closest('[data-open-comparison]'));
      if (evidence) { var item = ranked.find(function (entry) { return entry.id === evidence.getAttribute('data-rating-id'); }); if (item) openDialog('rankings-evidence',renderEvidence(item,data,view,repData),evidence); }
      if (event.target.closest('[data-open-methodology]')) openDialog('rankings-methodology',null,event.target.closest('[data-open-methodology]'));
      if (event.target.closest('[data-rankings-reset]')) reset();
      if (event.target.closest('[data-clear-comparison]')) { selected = []; updateURL(); updateTray(); }
    });
    document.querySelectorAll('.rankings-dialog').forEach(function (dialog) { dialog.addEventListener('click',function (event) { if (event.target.closest('[data-dialog-close]') || event.target === dialog) closeDialog(dialog); }); dialog.addEventListener('cancel',function (event) { event.preventDefault(); closeDialog(dialog); }); dialog.addEventListener('close',function () { if (activeDialogTrigger && document.contains(activeDialogTrigger)) activeDialogTrigger.focus(); }); dialog.addEventListener('keydown',function (event) { if (event.key === 'Escape' && typeof dialog.close !== 'function') { event.preventDefault(); closeDialog(dialog); } }); });
    form.addEventListener('submit',function (event) { event.preventDefault(); clearTimeout(inputTimer); shown=PAGE_SIZE; render(); });
    form.addEventListener('change',function () { shown=PAGE_SIZE; render(); });
    field('sort').addEventListener('change',function () { shown=PAGE_SIZE; render(); });
    field('q').addEventListener('input',function () { clearTimeout(inputTimer); inputTimer=setTimeout(function () { shown=PAGE_SIZE; render(); },180); });
    more.addEventListener('click',function () { var next = ranked[shown]; shown+=PAGE_SIZE; render({focusId:next && next.id}); });
    window.addEventListener('popstate',function () { readURL(); render(); });
    function load() {
      error.hidden = true; host.setAttribute('aria-busy','true');
      var reputationRequest = fetch('/data/school-reputation.json',{credentials:'same-origin'}).then(function (response) { return response.ok ? response.json() : null; }).catch(function () { return null; });
      fetch('/data/college-rankings.json',{credentials:'same-origin'}).then(function (response) { return reputationRequest.then(function (reputation) { repData = reputation && Array.isArray(reputation.schools) ? reputation : null; return response; }); }).then(function (response) { if (!response.ok) throw new Error('Data request failed'); return response.json(); }).then(function (payload) { if (!window.DegreeCollegeRankings || !Array.isArray(payload.schools)) throw new Error('Ranking data unavailable'); data=payload; selected=selected.filter(function (id) { return payload.schools.some(function (item) { return item.id === id; }); }); render(); }).catch(function () { error.hidden=false; host.setAttribute('data-rankings-ready','error'); }).finally(function () { host.setAttribute('aria-busy','false'); });
    }
    host.querySelector('[data-rankings-retry]').addEventListener('click',load);
    readURL(); load();
  }
  return {countText:countText,tierRankNote:TIER_RANK_NOTE,transferUnknownLabel:transferUnknownLabel,start:start,esc:esc,safeURL:safeURL,yes:yes,schoolURL:schoolURL,setSchoolPages:setSchoolPages,schoolPages:schoolPages,states:STATES,renderCard:renderCard,renderCards:renderCards,renderCompareRow:renderCompareRow,renderCompareTable:renderCompareTable,compareCountText:compareCountText,planCount:planCount,transferCreditNumber:transferCreditNumber,shortTransfer:shortTransfer,pacingLabel:pacingLabel,renderEvidence:renderEvidence,renderProgramAvailability:renderProgramAvailability,renderTransferPolicy:renderTransferPolicy,reviewedTransferPolicy:reviewedTransferPolicy,renderRelevance:renderRelevance,renderAccreditation:renderAccreditation,accreditationInfo:accreditationInfo,comparisonTable:comparisonTable,availability:availability,tuition:tuition,sourcesHTML:sourcesHTML,ratingLabel:ratingLabel};
});
