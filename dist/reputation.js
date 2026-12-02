/* DegreeSteps reputation signals: ownership, official legal and regulatory records, and student discussion themes.
 * These signals are informational. They are shown on school cards and used as optional filters only.
 * They are never read by the ranking engine and never change a rating, a rank number or the list order. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DegreeReputation = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var CONTROL = {
    'public': {label:'Public', sentence:'Public institution'},
    'private-nonprofit': {label:'Private nonprofit', sentence:'Private nonprofit institution'},
    'private-for-profit': {label:'Private for-profit', sentence:'Private for-profit institution'}
  };
  var CONTROL_FILTERS = [['any','All ownership types'],['public','Public'],['private-nonprofit','Private nonprofit'],['private-for-profit','Private for-profit']];
  var INDEPENDENCE_NOTE = 'Shown for your information only. It does not change any rating, rank or list order.';
  function list(value) { return Array.isArray(value) ? value : []; }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); }
  function safeURL(value) { try { var url = new URL(value); return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : ''; } catch (_) { return ''; } }
  function norm(value) { return String(value == null ? '' : value).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  var indexes = typeof WeakMap === 'function' ? new WeakMap() : null;
  function indexFor(data) {
    if (!data || typeof data !== 'object') return null;
    var index = indexes && indexes.get(data);
    if (index) return index;
    index = {};
    list(data.schools).forEach(function (entry) { [entry.id, entry.unitid, entry.name].concat(list(entry.aliases)).forEach(function (name) { var key = norm(name); if (key && !index[key]) index[key] = entry; }); });
    if (indexes) indexes.set(data, index);
    return index;
  }
  /** Finds a school's reputation entry by any of its ids, names or aliases. */
  function find(data, values) {
    var index = indexFor(data); if (!index) return null;
    var wanted = list(values); for (var i = 0; i < wanted.length; i++) { var key = norm(wanted[i]); if (key && index[key]) return index[key]; }
    return null;
  }
  function sourceById(data, id) { return list(data && data.sources).find(function (source) { return source.id === id; }) || null; }
  /** Ownership as reported to IPEDS. Accepts a reputation entry or a ranking item whose control is a plain string. */
  function controlInfo(entry) {
    var raw = entry && entry.control, value = raw && typeof raw === 'object' ? raw.value : raw, known = CONTROL[value];
    var dataYear = raw && typeof raw === 'object' && raw.dataYear || '2025';
    if (!known) return {known:false, value:'unknown', label:'Ownership not reported', sentence:'Ownership not reported', sourceLabel:'', dataYear:null, sourceIds:[]};
    return {known:true, value:value, label:known.label, sentence:known.sentence, sourceLabel:'IPEDS ' + dataYear, dataYear:dataYear, sourceIds:raw && typeof raw === 'object' ? list(raw.sourceIds) : ['nces-hd2025']};
  }
  function controlMatches(entry, wanted) { return !wanted || wanted === 'any' || controlInfo(entry).value === wanted; }
  /** One short line for a ranking card, e.g. "Private nonprofit (IPEDS 2025)". */
  function controlInline(entry) {
    var info = controlInfo(entry);
    if (!info.known) return '<span class="reputation-control reputation-control--unknown">Ownership not reported</span>';
    return '<span class="reputation-control" data-control="' + esc(info.value) + '">' + esc(info.label) + ' <span class="reputation-source-note">(' + esc(info.sourceLabel) + ')</span></span>';
  }
  function sourceLink(source) {
    if (!source) return '';
    var url = safeURL(source.url), title = source.title || 'Official source';
    return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a>' : esc(title);
  }
  /** Explanation used in the rating dialog and on the school page. */
  function controlDetailHTML(entry, data, headingLevel) {
    var info = controlInfo(entry), tag = headingLevel === 2 ? 'h2' : 'h3';
    var source = info.sourceIds.map(function (id) { return sourceById(data, id); }).filter(Boolean)[0];
    var body = info.known
      ? '<p><strong>' + esc(info.sentence) + '</strong>, as reported to the U.S. Department of Education’s IPEDS ' + esc(info.dataYear) + ' institutional directory.</p>'
      : '<p>Ownership was not reported in the IPEDS directory used here. This is not a finding about the college.</p>';
    return '<' + tag + '>Ownership</' + tag + '>' + body + '<p class="reputation-method">IPEDS “control” describes who operates the college: a public agency, a private nonprofit organization or a private for-profit company. Another agency, such as federal student aid, can classify a college differently. ' + esc(INDEPENDENCE_NOTE) + '</p>' + (source ? '<p class="reputation-method">Source: ' + sourceLink(source) + (source.checkedOn ? ' · checked ' + esc(source.checkedOn) : '') + '</p>' : '');
  }
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  /** Formats an ISO date the same way on the server and in every browser, e.g. "June 1, 2026". */
  function formatDate(iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return match ? MONTHS[Number(match[2]) - 1] + ' ' + Number(match[3]) + ', ' + match[1] : String(iso || '');
  }
  var STATUS_LABELS = {open:'Open', settled:'Settled', resolved:'Resolved', closed:'Closed'};
  var LEGAL_FILTERS = [['any','All records'],['no-open','No open official actions'],['none-found','None found in checked sources']];
  var LEGAL_CAVEAT = 'Official records only, from the agencies and courts linked here. A record is not a finding of wrongdoing unless the source says so. Many settlements state that the college did not admit wrongdoing.';
  var NONE_FOUND_NOTE = 'None found means nothing turned up in the sources listed. It does not mean no record exists.';
  /** Legal and regulatory record for one school, or a "not checked" placeholder. */
  function legalInfo(entry) {
    var legal = entry && entry.legal;
    if (!legal || !legal.state) return {state:'not-checked', openCount:0, entries:[], sourcesChecked:[], checkedOn:null};
    return {state:legal.state, openCount:legal.openCount || 0, entries:list(legal.entries), sourcesChecked:list(legal.sourcesChecked), checkedOn:legal.checkedOn || null};
  }
  function legalMatches(entry, wanted) {
    if (!wanted || wanted === 'any') return true;
    var state = legalInfo(entry).state;
    if (wanted === 'no-open') return state === 'records' || state === 'none-found';
    if (wanted === 'none-found') return state === 'none-found';
    return true;
  }
  function plural(count, word) { return count + ' ' + word + (count === 1 ? '' : 's'); }
  /** Short label for the collapsed record, e.g. "1 open · 4 records". */
  function legalLabel(entry) {
    var info = legalInfo(entry), total = info.entries.length;
    if (info.state === 'not-checked') return 'Not yet checked';
    if (info.state === 'none-found') return 'None found in checked sources';
    if (info.openCount) return info.openCount + ' open · ' + plural(total, 'record');
    return plural(total, 'record') + ', none open';
  }
  function legalSources(data) { return list(data && data.legal && data.legal.sources); }
  function legalSourceList(info, data) {
    var all = legalSources(data);
    var items = info.sourcesChecked.map(function (id) { return all.find(function (source) { return source.id === id; }); }).filter(Boolean);
    if (!items.length) return '';
    return '<p class="reputation-legal-sources-title">Sources checked</p><ul class="reputation-legal-sources">' + items.map(function (source) {
      var url = safeURL(source.url);
      return '<li>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(source.title) + '</a>' : esc(source.title)) + (source.publisher ? ' <span class="reputation-source-note">(' + esc(source.publisher) + ')</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function legalEntryHTML(item, compact) {
    var url = safeURL(item.url), statusURL = safeURL(item.statusUrl), relatedURL = safeURL(item.relatedUrl);
    var meta = '<span class="reputation-status reputation-status--' + esc(item.status) + '">' + esc(STATUS_LABELS[item.status] || item.status) + '</span>' + (item.older ? ' <span class="reputation-older">Older record</span>' : '') + ' <time datetime="' + esc(item.date) + '">' + esc(formatDate(item.date)) + '</time> · ' + esc(item.agency);
    var source = 'Source: ' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(item.sourceTitle) + '</a>' : esc(item.sourceTitle)) +
      (relatedURL ? ' · <a href="' + esc(relatedURL) + '" target="_blank" rel="noopener noreferrer">Related document</a>' : '') +
      (statusURL ? ' · <a href="' + esc(statusURL) + '" target="_blank" rel="noopener noreferrer">Current status page</a>' : '') +
      ' · Accessed ' + esc(formatDate(item.accessed)) + ' · Recheck by ' + esc(formatDate(item.recheckBy)) +
      (compact ? '' : ' · <span class="reputation-hash">SHA-256 <code>' + esc(String(item.sha256).slice(0, 12)) + '…</code></span>');
    return '<li class="reputation-legal-entry" data-status="' + esc(item.status) + '"' + (item.older ? ' data-older="true"' : '') + '>' +
      '<p class="reputation-legal-meta">' + meta + '</p>' +
      '<p class="reputation-legal-entry-title"><strong>' + esc(item.title) + '</strong></p>' +
      '<p>' + esc(item.summary) + '</p>' +
      '<p class="reputation-legal-status"><span class="reputation-label">Status:</span> ' + esc(item.statusDetail) + (item.amount ? ' <span class="reputation-label">Amount stated:</span> ' + esc(item.amount) + '.' : '') + '</p>' +
      '<blockquote class="reputation-quote"><p>“' + esc(item.quote) + '”</p></blockquote>' +
      (item.admission ? '<p class="reputation-admission"><span class="reputation-label">Admission of wrongdoing:</span> ' + esc(item.admission) + (item.admissionQuote ? ' The source says: “' + esc(item.admissionQuote) + '”' + (safeURL(item.admissionUrl) ? ' (<a href="' + esc(safeURL(item.admissionUrl)) + '" target="_blank" rel="noopener noreferrer">' + esc(item.admissionSource || 'source') + '</a>)' : '') : '') + '</p>' : '') +
      (!compact && item.reasonDescription ? '<p class="reputation-method">Federal Student Aid describes this reason as: “' + esc(item.reasonDescription) + '”</p>' : '') +
      (!compact && item.context ? '<p class="reputation-method">' + esc(item.context) + '</p>' : '') +
      '<p class="reputation-legal-source">' + source + '</p></li>';
  }
  /** Collapsed "Legal and regulatory record" section for cards, the rating dialog and school pages. */
  function legalHTML(entry, data, options) {
    options = options || {};
    var info = legalInfo(entry), compact = !!options.compact;
    if (info.state === 'not-checked' && !options.showUnchecked) return '';
    var body;
    if (info.state === 'not-checked') body = '<p>This college has not been checked yet.</p>';
    else if (info.state === 'none-found') body = '<p><strong>None found in checked sources</strong> as of ' + esc(formatDate(info.checkedOn)) + '. ' + esc(NONE_FOUND_NOTE) + '</p>';
    else body = '<ol class="reputation-legal-list">' + info.entries.map(function (item) { return legalEntryHTML(item, compact); }).join('') + '</ol>';
    var scope = data && data.legal && data.legal.window ? ' ' + data.legal.window : '';
    return '<details class="reputation-legal" data-legal-state="' + esc(info.state) + '"><summary><span class="reputation-legal-title">Legal and regulatory record</span> <span class="reputation-legal-count">' + esc(legalLabel(entry)) + '</span></summary><div class="reputation-legal-body">' +
      '<p class="reputation-method">' + esc(LEGAL_CAVEAT + scope) + '</p>' + body + legalSourceList(info, data) +
      '<p class="reputation-method">' + esc(INDEPENDENCE_NOTE) + ' <a href="/rankings/methodology/#context-signals">How this record is checked</a></p></div></details>';
  }

  var SENTIMENT_FILTERS = [['any','All colleges'],['has-themes','Has a student discussion summary']];
  var TONE_LABELS = {praise:'Often praised', concern:'Common concern', mixed:'Mixed views'};
  var SENTIMENT_CAVEAT = 'Recurring themes from public posts on Reddit and DegreeForum. These are self-selected posts, not a survey, and one person’s experience may not match yours. Themes are summaries with links, not scores.';
  function monthYear(iso) { var match = /^(\d{4})-(\d{2})/.exec(String(iso || '')); return match ? MONTHS[Number(match[2]) - 1] + ' ' + match[1] : ''; }
  /** Student discussion themes for one school, or a "not checked" placeholder. */
  function sentimentInfo(entry) {
    var value = entry && entry.sentiment;
    if (!value || !value.state) return {state:'not-checked', themes:[], threadsReviewed:0, dateRange:null, searched:[], checkedOn:null};
    return {state:value.state, themes:list(value.themes), threadsReviewed:value.threadsReviewed || 0, dateRange:value.dateRange || null, searched:list(value.searched), checkedOn:value.checkedOn || null};
  }
  function sentimentMatches(entry, wanted) {
    if (!wanted || wanted === 'any') return true;
    if (wanted === 'has-themes') return sentimentInfo(entry).state === 'themes';
    return true;
  }
  function sentimentLabel(entry) {
    var info = sentimentInfo(entry);
    if (info.state === 'not-checked') return 'Not yet checked';
    if (info.state === 'thin') return 'Not enough discussion found';
    return plural(info.themes.length, 'recurring theme') + ' · ' + plural(info.threadsReviewed, 'thread') + ' reviewed';
  }
  function sentimentSample(info) {
    var range = info.dateRange && info.dateRange.from ? (monthYear(info.dateRange.from) === monthYear(info.dateRange.to) ? ', from ' + monthYear(info.dateRange.from) : ', dated ' + monthYear(info.dateRange.from) + ' to ' + monthYear(info.dateRange.to)) : '';
    return 'Sample: ' + plural(info.threadsReviewed, 'public thread') + ' reviewed' + range + '. Checked ' + formatDate(info.checkedOn) + '.';
  }
  /** Collapsed "What students say online" section for cards, the rating dialog and school pages. Never a score. */
  function sentimentHTML(entry, data, options) {
    options = options || {};
    var info = sentimentInfo(entry);
    if (info.state === 'not-checked') return '';
    var caveat = (data && data.sentiment && data.sentiment.caveat) || SENTIMENT_CAVEAT, body;
    if (info.state === 'thin') body = '<p><strong>Not enough discussion found.</strong> ' + esc(sentimentSample(info)) + ' Looked in: ' + esc(info.searched.join('; ')) + '.</p>';
    else body = '<ol class="reputation-sentiment-list">' + info.themes.map(function (theme) {
      return '<li class="reputation-sentiment-theme" data-tone="' + esc(theme.tone) + '"><p><span class="reputation-tone reputation-tone--' + esc(theme.tone) + '">' + esc(TONE_LABELS[theme.tone] || theme.tone) + '</span> <strong>' + esc(theme.label) + '</strong></p><p>' + esc(theme.summary) + '</p><ul class="reputation-sentiment-threads">' + list(theme.threads).map(function (thread) {
        var url = safeURL(thread.url);
        return '<li><q>' + esc(thread.quote) + '</q> <span class="reputation-source-note">— ' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(thread.title) + '</a>' : esc(thread.title)) + ' (' + esc(thread.site) + (thread.date ? ', ' + esc(monthYear(thread.date)) : '') + ')</span></li>';
      }).join('') + '</ul></li>';
    }).join('') + '</ol><p class="reputation-method">' + esc(sentimentSample(info)) + '</p>';
    return '<details class="reputation-sentiment" data-sentiment-state="' + esc(info.state) + '"><summary><span class="reputation-sentiment-title">What students say online</span> <span class="reputation-legal-count">' + esc(sentimentLabel(entry)) + '</span></summary><div class="reputation-sentiment-body"><p class="reputation-method">' + esc(caveat) + '</p>' + body +
      '<p class="reputation-method">' + esc(INDEPENDENCE_NOTE) + ' <a href="/rankings/methodology/#student-discussion">How themes are gathered</a></p></div></details>';
  }
  /** School-page section. The school page may not have the ranking data, so this reads the separate reputation file. */
  function schoolSectionHTML(entry, data) {
    if (!entry) return '';
    var legal = legalHTML(entry, data, {compact:false}), sentiment = sentimentHTML(entry, data, {compact:false});
    if (!legal && !sentiment) return '<section class="school-section school-card reputation-section" aria-labelledby="reputation-heading"><h2 id="reputation-heading">Ownership</h2>' + controlDetailHTML(entry, data, 3).replace(/^<h3>Ownership<\/h3>/, '') + '</section>';
    return '<section class="school-section school-card reputation-section" aria-labelledby="reputation-heading"><h2 id="reputation-heading">Ownership and public record</h2>' + controlDetailHTML(entry, data, 3) + (legal ? '<h3>Legal and regulatory record</h3>' + legal : '') + (sentiment ? '<h3>What students say online</h3>' + sentiment : '') + '</section>';
  }
  return {CONTROL:CONTROL, CONTROL_FILTERS:CONTROL_FILTERS, LEGAL_FILTERS:LEGAL_FILTERS, STATUS_LABELS:STATUS_LABELS, LEGAL_CAVEAT:LEGAL_CAVEAT, INDEPENDENCE_NOTE:INDEPENDENCE_NOTE, find:find, controlInfo:controlInfo, controlMatches:controlMatches, controlInline:controlInline, controlDetailHTML:controlDetailHTML, legalInfo:legalInfo, legalMatches:legalMatches, legalLabel:legalLabel, legalHTML:legalHTML, formatDate:formatDate, schoolSectionHTML:schoolSectionHTML, SENTIMENT_FILTERS:SENTIMENT_FILTERS, SENTIMENT_CAVEAT:SENTIMENT_CAVEAT, TONE_LABELS:TONE_LABELS, sentimentInfo:sentimentInfo, sentimentMatches:sentimentMatches, sentimentLabel:sentimentLabel, sentimentHTML:sentimentHTML, esc:esc, safeURL:safeURL};
});
