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
  /** School-page section. The school page may not have the ranking data, so this reads the separate reputation file. */
  function schoolSectionHTML(entry, data) {
    if (!entry) return '';
    // While ownership is the only signal, the section heading names it once; no repeated subheading.
    return '<section class="school-section school-card reputation-section" aria-labelledby="reputation-heading"><h2 id="reputation-heading">Ownership</h2>' + controlDetailHTML(entry, data, 3).replace(/^<h3>Ownership<\/h3>/, '') + '</section>';
  }
  return {CONTROL:CONTROL, CONTROL_FILTERS:CONTROL_FILTERS, INDEPENDENCE_NOTE:INDEPENDENCE_NOTE, find:find, controlInfo:controlInfo, controlMatches:controlMatches, controlInline:controlInline, controlDetailHTML:controlDetailHTML, schoolSectionHTML:schoolSectionHTML, esc:esc, safeURL:safeURL};
});
