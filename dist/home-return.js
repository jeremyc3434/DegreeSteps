/* Only the kind of work on this device determines the hero. Keep all content and links static. */
(function () {
  'use strict';
  const key = 'degreepath-guide-v3';
  const resume = document.getElementById('home-resume');
  const hero = resume?.closest('.home-goal-copy');
  const title = hero?.querySelector('#home-title');
  const lede = hero?.querySelector('.home-journey-lede');
  const search = hero?.querySelector('.home-journey-start');
  const later = typeof document.querySelector === 'function' ? document.querySelector('.home-search-later') : null;
  const input = typeof document.querySelector === 'function' ? document.querySelector('#home-search-q') : null;
  if (!title || !lede || !search) return;

  const original = {title:title.textContent, lede:lede.textContent};
  const destinations = {
    plan: {
      title:'Pick up where you left off',
      lede:'Open the plan on this device to see your next step.',
      label:'Continue my plan', href:'/plan.html#plan-next-action'
    },
    starter: {
      title:'Keep building your plan',
      lede:'Review the degree requirements and add course choices to your outline on this device.',
      label:'Continue my outline', href:'/plan.html'
    },
    courses: {
      title:'See where your courses fit',
      lede:'Compare degrees using the courses you added on this device.',
      label:'See matching degrees', href:'/start.html?sort=fit&fit=1'
    }
  };
  const record = item => item && typeof item === 'object' && !Array.isArray(item);
  const text = value => typeof value === 'string' ? value.trim() : '';
  function destination() {
    let draft;
    try { draft = JSON.parse(window.localStorage.getItem(key)); }
    catch { return null; }
    if (draft?.version !== 3 || !record(draft.profile) || !Array.isArray(draft.learning) ||
        draft.sheet?.isExample || (draft.sheet != null && !record(draft.sheet))) return null;
    const id = text(draft.selectedPathwayId) || text(draft.profile.pathwayId);
    if (id && /^[a-z0-9][a-z0-9_.:-]{0,199}$/i.test(id) && !['prototype','constructor','custom-target'].includes(id)) {
      const entry = Array.isArray(draft.customCurricula) && draft.customCurricula.find(item => item?.route?.id === id);
      if (entry?.model?.starterMode === true) return destinations.starter;
      if (!id.startsWith('student-audit-') || entry?.model?.id === id) return destinations.plan;
    }
    return draft.learning.some(item => record(item) && (text(item.title) || text(item.code))) ? destinations.courses : null;
  }

  const link = document.createElement('a');
  link.className = 'site-button';
  link.setAttribute('data-home-continue','');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Explore other degrees';
  function expand(open) {
    search.hidden = !open;
    if (later) later.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
  }
  toggle.addEventListener('click', () => {
    expand(search.hidden);
    if (!search.hidden && input) input.focus();
  });

  let current = null;
  function refresh() {
    const next = destination();
    if (next === current) return;
    const copy = next || original;
    title.textContent = copy.title;
    lede.textContent = copy.lede;
    if (next) {
      if (!search.id) search.id = 'home-degree-options';
      toggle.setAttribute('aria-controls',search.id);
      link.textContent = next.label;
      link.href = next.href;
      if (!current) {
        resume.replaceChildren(link,toggle);
        // Never hide a search in progress when another tab creates a plan.
        expand(search.contains(document.activeElement) || later?.contains(document.activeElement) || Boolean(input?.value));
      }
      resume.hidden = false;
    } else {
      const restoreFocus = resume.contains(document.activeElement);
      resume.hidden = true;
      resume.replaceChildren();
      search.hidden = false;
      if (later) later.hidden = false;
      if (restoreFocus && input) input.focus();
    }
    current = next;
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) refresh();
  });
  window.addEventListener('pageshow',refresh);
  refresh();
}());
