/* School votes and verified credit-posting counts. Rankings never read these votes. */
(function (root, factory) {
  const client = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = client;
  if (root) root.DegreeCommunitySignals = client;
}(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const SESSION_KEY = 'degreesteps-school-vote-session';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const NAMED = ['meta-webindexer','meta-externalagent','oai-searchbot','chatgpt-user','gptbot','claudebot','perplexitybot','bytespider','googlebot','bingbot','applebot','curl','wget','python-requests','headless','playwright','puppeteer'];
  function voteSummaryText(item) {
    const up = Number(item?.up) || 0, down = Number(item?.down) || 0, total = up + down;
    if (total < 1) return 'Be the first student to rate this school';
    const parts = [];
    if (up) parts.push(up + ' recommend');
    if (down) parts.push(down + ' flag' + (down === 1 ? 's' : '') + ' a concern');
    return parts.join(' · ');
  }
  function creditSignalText(summary) {
    const posted = Number(summary?.posted) || 0;
    if (posted < 1) return '';
    return posted + ' student' + (posted === 1 ? '' : 's') + ' confirmed this credit posted';
  }
  function automatedClient() {
    try {
      if (root.navigator?.webdriver === true) return true;
      const ua = String(root.navigator?.userAgent || '');
      if (!ua.trim()) return true;
      const lower = ua.toLowerCase();
      return NAMED.some(name => lower.includes(name));
    } catch (_) { return false; }
  }
  function sessionId() {
    try {
      const existing = root.localStorage?.getItem(SESSION_KEY);
      if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
      const next = (root.crypto?.randomUUID && root.crypto.randomUUID()) || '';
      if (next) root.localStorage?.setItem(SESSION_KEY, next);
      return next;
    } catch (_) { return ''; }
  }
  async function api(path, options) {
    const opts = Object.assign({ credentials: 'same-origin', headers: { Accept: 'application/json' } }, options || {});
    opts.method = String(opts.method || 'GET').toUpperCase();
    const session = sessionId();
    opts.headers = Object.assign({}, opts.headers, session ? { 'X-School-Vote-Session': session } : {});
    if (opts.method !== 'GET') {
      opts.headers = Object.assign({}, opts.headers, { 'X-Community-Request': '1', 'Content-Type': 'application/json' });
      if (opts.body != null && typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
    }
    const response = await root.fetch('/api/community' + path, opts);
    let data = null;
    try { data = await response.json(); } catch (_) { data = null; }
    if (!response.ok || !data) {
      const error = new Error(data && data.error || 'Student votes are unavailable. Please try again.');
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function voteMarkup(schoolId) {
    return '<div class="school-vote" data-school-vote data-vote-school="' + esc(schoolId) + '">' +
      '<p class="school-vote-summary" data-school-vote-summary>Be the first student to rate this school</p>' +
      '<div class="school-vote-actions">' +
      '<button type="button" class="school-vote-btn" data-vote="up" aria-pressed="false">Recommend</button>' +
      '<button type="button" class="school-vote-btn" data-vote="down" aria-pressed="false">Flag concern</button>' +
      '</div>' +
      '<details class="school-vote-about"><summary>How student votes work</summary>' +
      '<p>One vote per browser. You can change or clear it. Votes never change a college rating, and no account is required.</p>' +
      '</details><p class="school-vote-status" role="status"></p></div>';
  }
  function applyVote(widget, item) {
    const summary = widget.querySelector('[data-school-vote-summary]');
    if (summary) summary.textContent = voteSummaryText(item);
    widget.querySelectorAll('[data-vote]').forEach(button => {
      const on = item && item.own === button.getAttribute('data-vote');
      button.setAttribute('aria-pressed', String(!!on));
      button.classList.toggle('is-selected', !!on);
    });
  }
  function bindVote(widget) {
    if (widget.dataset.bound === '1') return;
    widget.dataset.bound = '1';
    widget.querySelectorAll('[data-vote]').forEach(button => {
      button.addEventListener('click', async () => {
        const status = widget.querySelector('.school-vote-status');
        if (automatedClient()) { if (status) status.textContent = ''; return; }
        button.disabled = true;
        try {
          const result = await api('/school-votes', { method: 'POST', body: { schoolId: widget.dataset.voteSchool, vote: button.getAttribute('data-vote') } });
          applyVote(widget, result.item);
          if (status) status.textContent = result.item?.own ? 'Vote saved.' : 'Vote cleared.';
        } catch (error) {
          if (status) status.textContent = error.message;
        } finally { button.disabled = false; }
      });
    });
  }
  async function mountVotes(doc) {
    const rootDoc = doc || root.document;
    if (!rootDoc) return;
    const widgets = [...rootDoc.querySelectorAll('[data-school-vote]')];
    if (!widgets.length) return;
    const ids = [...new Set(widgets.map(widget => widget.dataset.voteSchool).filter(Boolean))];
    let payload = { items: [] };
    try { payload = await api('/school-votes?schoolIds=' + encodeURIComponent(ids.join(','))); } catch (_) { payload = { items: [] }; }
    const byId = new Map((payload.items || []).map(item => [item.schoolId, item]));
    for (const widget of widgets) {
      applyVote(widget, byId.get(widget.dataset.voteSchool) || { up: 0, down: 0, own: null });
      bindVote(widget);
    }
  }
  function applyCreditSignal(node, summary) {
    const text = creditSignalText(summary);
    if (!text) { node.hidden = true; node.textContent = ''; return; }
    node.hidden = false;
    node.textContent = text;
  }
  async function mountCreditSignals(doc) {
    const rootDoc = doc || root.document;
    if (!rootDoc) return;
    const nodes = [...rootDoc.querySelectorAll('[data-credit-post-signal]')];
    if (!nodes.length) return;
    for (const node of nodes) {
      const schoolId = node.dataset.schoolId;
      const keys = String(node.dataset.courseKeys || '').split(',').filter(Boolean);
      try {
        if (keys.length) {
          const payload = await api('/credit-posts/batch?schoolId=' + encodeURIComponent(schoolId) + '&courseKeys=' + encodeURIComponent(keys.join(',')));
          const posted = (payload.items || []).reduce((sum, item) => sum + (Number(item.summary?.posted) || 0), 0);
          applyCreditSignal(node, { posted });
        } else {
          const payload = await api('/credit-posts/school?schoolId=' + encodeURIComponent(schoolId));
          applyCreditSignal(node, payload.summary);
        }
      } catch (_) { applyCreditSignal(node, { posted: 0 }); }
    }
  }
  async function mount(doc) {
    await Promise.all([mountVotes(doc), mountCreditSignals(doc)]);
  }
  function watchRankings() {
    const list = root.document?.getElementById('rankings-results');
    if (!list || list.dataset.voteWatch === '1') return;
    list.dataset.voteWatch = '1';
    const observer = new MutationObserver(() => { mountVotes(root.document); });
    observer.observe(list, { childList: true });
  }
  if (root.document?.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', () => { watchRankings(); mount(); });
  else if (root.document) { watchRankings(); mount(); }
  return { voteSummaryText, creditSignalText, voteMarkup, mount, mountVotes, mountCreditSignals, sessionId };
}));
