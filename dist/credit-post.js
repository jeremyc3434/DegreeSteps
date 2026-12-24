/* One-tap student posting reports. Official plan status is never read or changed here. */
(function (root, factory) {
  const client = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = client;
  if (root) root.DegreeCreditPost = client;
}(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const courseKey = (provider, code) => {
    const key = slug(provider) + ':' + String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
    return /^[a-z0-9][a-z0-9-]{0,79}:[a-z0-9]{1,40}$/.test(key) ? key : '';
  };
  const monthYear = stamp => {
    const date = new Date(Number(stamp));
    return Number.isFinite(date.getTime()) ? date.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  };
  function summaryText(summary) {
    const count = Number(summary?.reportCount) || 0;
    if (count < 1) return 'Be the first to say if this posted.';
    const last = monthYear(summary.latestAt);
    const posted = Number(summary.posted) || 0, partial = Number(summary.partial) || 0, notPosted = Number(summary.notPosted) || 0;
    if (posted && !partial && !notPosted) return posted + ' student' + (posted === 1 ? '' : 's') + ' reported this posted' + (last ? ', last ' + last : '') + '.';
    const parts = [];
    if (posted) parts.push(posted + ' posted');
    if (partial) parts.push(partial + ' partial');
    if (notPosted) parts.push(notPosted + ' did not post');
    return parts.join(', ') + (last ? ', last ' + last : '') + '.';
  }
  const seasons = [['fall', 'Fall'], ['spring', 'Spring'], ['summer', 'Summer']];
  function termChoices(year) {
    return seasons.map(([value, label]) => ({ season: value, year, label: label + ' ' + year }))
      .concat(seasons.map(([value, label]) => ({ season: value, year: year - 1, label: label + ' ' + (year - 1) })))
      .concat([{ season: 'other', year, label: 'Other term' }]);
  }
  async function api(path, options) {
    const opts = Object.assign({ credentials: 'same-origin', headers: { Accept: 'application/json' } }, options || {});
    opts.method = String(opts.method || 'GET').toUpperCase();
    if (opts.method !== 'GET') {
      opts.headers = Object.assign({}, opts.headers, { 'X-Community-Request': '1', 'Content-Type': 'application/json' });
      if (opts.body != null && typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
    }
    const response = await root.fetch('/api/community' + path, opts);
    let data = null;
    try { data = await response.json(); } catch (_) { data = null; }
    if (!response.ok || !data) {
      const error = new Error(data && data.error || 'Student reports are unavailable. Please try again.');
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function signinHref() {
    const current = root.location;
    const destination = (current?.pathname || '') + (current?.search || '') + (current?.hash || '');
    const Return = root.DegreeAccountReturn;
    const safe = Return?.normalize(destination, current?.origin) || (current?.pathname === '/plan.html' ? '/plan.html' : null);
    return safe ? '/account.html?returnTo=' + encodeURIComponent(safe) : '/account.html';
  }
  const widgetId = target => 'credit-post-' + target.schoolId + '-' + String(target.routeId || target.requirementId || target.courseKey || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 80);
  function widgetHTML(target, state, compact) {
    const summary = state?.summary || { reportCount: 0 };
    const own = state?.own;
    const id = widgetId(target);
    const body =
      '<p class="credit-post-summary" data-credit-post-summary>' + esc(summaryText(summary)) + '</p>' +
      '<p class="credit-post-note">The school decides transfer credit.</p>' +
      (own ? '<p class="credit-post-own">Your report: ' + esc(own.outcome === 'posted' ? 'Posted' : own.outcome === 'partial' ? 'Partial' : 'Did not post') + ', ' + esc(own.termLabel) + '.</p>' : '') +
      '<button type="button" class="credit-post-open" data-credit-post-open>' + (own ? 'Change your report' : 'Did this credit post?') + '</button>' +
      '<div class="credit-post-form" data-credit-post-form hidden></div>';
    if (compact) {
      return '<details class="credit-post credit-post--compact" id="' + esc(id) + '" data-credit-post data-credit-post-compact data-school-id="' + esc(target.schoolId) + '" data-course-key="' + esc(target.courseKey) + '">' +
        '<summary>Report if this credit posted</summary>' + body + '</details>';
    }
    return '<div class="credit-post" id="' + esc(id) + '" data-credit-post data-school-id="' + esc(target.schoolId) + '" data-course-key="' + esc(target.courseKey) + '">' +
      '<p class="credit-post-kicker">Student reports</p>' + body + '</div>';
  }
  function formHTML(target, own) {
    const year = new Date().getUTCFullYear();
    return '<form class="credit-post-fields">' +
      '<fieldset><legend>Did this credit post?</legend><div class="credit-post-choices">' +
      [['posted', 'Yes'], ['not_posted', 'No'], ['partial', 'Partial']].map(([value, label]) =>
        '<button type="button" class="credit-post-choice' + (own && own.outcome === value ? ' is-selected' : '') + '" data-outcome="' + value + '" aria-pressed="' + String(!!(own && own.outcome === value)) + '">' + label + '</button>'
      ).join('') + '</div></fieldset>' +
      '<fieldset data-credit-post-terms hidden><legend>When did it post?</legend><div class="credit-post-choices">' +
      termChoices(year).map(term => '<button type="button" class="credit-post-choice" data-term-season="' + term.season + '" data-term-year="' + term.year + '">' + esc(term.label) + '</button>').join('') +
      '</div><label class="credit-post-other" data-credit-post-other hidden><span>Other term</span><input name="termOther" maxlength="40" placeholder="Winter 2026"></label></fieldset>' +
      '<details class="credit-post-details"><summary>Add a note</summary><label><span class="sr-only">Optional note</span><textarea name="note" maxlength="280" rows="3" placeholder="Optional. Leave names and student IDs out.">' + esc(own && own.note || '') + '</textarea></label></details>' +
      '<button type="submit" class="credit-post-save" disabled>Save report</button>' +
      '<p class="credit-post-status" role="status"></p></form>';
  }
  function bindWidget(rootEl, target, state) {
    const open = rootEl.querySelector('[data-credit-post-open]');
    const panel = rootEl.querySelector('[data-credit-post-form]');
    if (!open || !panel) return;
    open.onclick = async () => {
      try {
        const session = await api('/session');
        if (!session.user) {
          root.location.assign(signinHref());
          return;
        }
      } catch (_) {
        root.location.assign(signinHref());
        return;
      }
      panel.hidden = false;
      panel.innerHTML = formHTML(target, state?.own);
      const form = panel.querySelector('form');
      let outcome = state?.own?.outcome || '';
      let termSeason = state?.own?.termSeason || '';
      let termYear = state?.own?.termYear || new Date().getUTCFullYear();
      const save = form.querySelector('.credit-post-save');
      const status = form.querySelector('.credit-post-status');
      const terms = form.querySelector('[data-credit-post-terms]');
      const other = form.querySelector('[data-credit-post-other]');
      const refresh = () => { save.disabled = !(outcome && termSeason && (termSeason !== 'other' || form.elements.termOther.value.trim())); };
      form.querySelectorAll('[data-outcome]').forEach(button => {
        button.onclick = () => {
          outcome = button.dataset.outcome;
          form.querySelectorAll('[data-outcome]').forEach(item => { item.classList.toggle('is-selected', item === button); item.setAttribute('aria-pressed', String(item === button)); });
          terms.hidden = false;
          refresh();
        };
      });
      form.querySelectorAll('[data-term-season]').forEach(button => {
        button.onclick = () => {
          termSeason = button.dataset.termSeason;
          termYear = Number(button.dataset.termYear);
          form.querySelectorAll('[data-term-season]').forEach(item => item.classList.toggle('is-selected', item === button));
          other.hidden = termSeason !== 'other';
          refresh();
        };
      });
      form.elements.termOther?.addEventListener('input', refresh);
      if (outcome) terms.hidden = false;
      refresh();
      form.onsubmit = async event => {
        event.preventDefault();
        save.disabled = true;
        status.textContent = 'Saving your report…';
        try {
          const body = { schoolId: target.schoolId, courseKey: target.courseKey, outcome, termSeason, termYear };
          if (termSeason === 'other') body.termOther = form.elements.termOther.value.trim();
          const note = form.elements.note.value.trim();
          if (note) body.note = note;
          const next = await api('/credit-posts', { method: 'POST', body });
          const id = rootEl.id || widgetId(target);
          rootEl.outerHTML = widgetHTML(target, next, rootEl.hasAttribute('data-credit-post-compact')).replace('id="' + widgetId(target) + '"', 'id="' + id + '"');
          const replaced = root.document.getElementById(id);
          if (replaced) bindWidget(replaced, target, next);
        } catch (error) {
          status.textContent = error.message;
          save.disabled = false;
        }
      };
    };
  }
  async function mountTransfer(doc) {
    const host = (doc || root.document).querySelector('[data-transfer-course]');
    if (!host) return;
    const widgets = [...(doc || root.document).querySelectorAll('[data-credit-post]')];
    if (!widgets.length) return;
    const courseKeyValue = widgets[0].dataset.courseKey;
    let payload = { items: [] };
    try { payload = await api('/credit-posts/course?courseKey=' + encodeURIComponent(courseKeyValue)); } catch (_) { payload = { items: [] }; }
    const bySchool = new Map((payload.items || []).map(item => [item.schoolId, item]));
    for (const widget of widgets) {
      const target = { schoolId: widget.dataset.schoolId, courseKey: widget.dataset.courseKey, routeId: widget.dataset.routeId || '' };
      const state = bySchool.get(target.schoolId) || { summary: { reportCount: 0 }, own: null };
      const id = widget.id;
      widget.outerHTML = widgetHTML(target, state, widget.hasAttribute('data-credit-post-compact')).replace('id="' + widgetId(target) + '"', 'id="' + id + '"');
      const mounted = (doc || root.document).getElementById(id);
      if (mounted) bindWidget(mounted, target, state);
    }
    const hash = (root.location?.hash || '').replace(/^#/, '');
    if (hash) (doc || root.document).getElementById(hash)?.scrollIntoView({ block: 'center' });
  }
  async function mountPlanner(container, targets) {
    if (!container || !targets.length) return;
    const schoolId = targets[0].schoolId;
    const keys = [...new Set(targets.map(item => item.courseKey))];
    let payload = { items: [] };
    try { payload = await api('/credit-posts/batch?schoolId=' + encodeURIComponent(schoolId) + '&courseKeys=' + encodeURIComponent(keys.join(','))); } catch (_) { payload = { items: [] }; }
    const byKey = new Map((payload.items || []).map(item => [item.courseKey, item]));
    for (const target of targets) {
      const selector = target.requirementId
        ? '[data-credit-post][data-requirement="' + target.requirementId + '"]'
        : '[data-credit-post][data-course-key="' + target.courseKey + '"]';
      const host = container.querySelector(selector);
      if (!host) continue;
      const state = byKey.get(target.courseKey) || { summary: { reportCount: 0 }, own: null };
      host.outerHTML = widgetHTML(target, state, true).replace('data-credit-post ', target.requirementId ? 'data-credit-post data-requirement="' + esc(target.requirementId) + '" ' : 'data-credit-post ');
    }
    for (const target of targets) {
      const selector = target.requirementId
        ? '[data-credit-post][data-requirement="' + target.requirementId + '"]'
        : '[data-credit-post][data-course-key="' + target.courseKey + '"]';
      const mounted = container.querySelector(selector);
      if (mounted) bindWidget(mounted, target, byKey.get(target.courseKey) || { summary: { reportCount: 0 }, own: null });
    }
  }
  function placeholder(target, compact) {
    return widgetHTML(target, { summary: { reportCount: 0 }, own: null }, compact === true);
  }
  async function moderate() {
    const modal = root.document.createElement('dialog');
    modal.className = 'credit-post-moderation';
    modal.innerHTML = '<form method="dialog"><button type="submit" aria-label="Close posting report review">Close</button></form><h2>Review posting reports</h2><p>Student reports stay separate from official transfer listings. Hide a flagged report to remove it from public counts.</p><div data-credit-post-queue role="status">Loading posting reports…</div>';
    root.document.body.append(modal);
    modal.showModal();
    modal.addEventListener('close', () => modal.remove());
    const queue = modal.querySelector('[data-credit-post-queue]');
    try {
      const result = await api('/moderation/credit-posts?limit=20');
      const items = result.items || [];
      queue.innerHTML = items.length ? items.map(item => '<article class="credit-post-review" data-report-id="' + esc(item.id) + '"><p><strong>' + esc(item.schoolId) + '</strong> · ' + esc(item.courseKey) + '</p><p>' + esc(item.outcome) + ' · ' + esc(item.termLabel) + '</p>' + (item.note ? '<p>' + esc(item.note) + '</p>' : '') + '<p>' + esc(item.flagCount || 0) + ' open flag' + ((item.flagCount || 0) === 1 ? '' : 's') + '</p><div><button type="button" data-review="visible">Keep visible</button> <button type="button" data-review="hidden">Hide report</button></div><p class="credit-post-status" role="status"></p></article>').join('') : '<p>No flagged posting reports are waiting.</p>';
      queue.querySelectorAll('[data-report-id]').forEach(card => {
        card.querySelectorAll('[data-review]').forEach(button => {
          button.onclick = async () => {
            button.disabled = true;
            try {
              await api('/credit-posts/' + encodeURIComponent(card.dataset.reportId) + '/review', { method: 'PATCH', body: { status: button.dataset.review } });
              card.remove();
            } catch (error) {
              card.querySelector('.credit-post-status').textContent = error.message;
              button.disabled = false;
            }
          };
        });
      });
    } catch (error) {
      queue.innerHTML = '<p>' + esc(error.message) + '</p>';
    }
  }
  if (root.document?.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', () => { if (root.document.querySelector('[data-transfer-course]')) mountTransfer(); });
  else if (root.document?.querySelector('[data-transfer-course]')) mountTransfer();
  return { courseKey, summaryText, placeholder, mountTransfer, mountPlanner, moderate, api };
}));
