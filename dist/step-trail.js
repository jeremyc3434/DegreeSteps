/* Step trail: a sticky, scroll-aware step bar built from a public page's own section headings.
 * Progressive enhancement only: without JS (or with fewer than three steps) the page is unchanged. */
(function () {
  'use strict';
  const main = document.querySelector('main');
  // Keep the guide save control, but do not render the slide-style progress bar.
  if (window.DegreeGuideSave && document.querySelector('[data-guide-save-title]')) {
    const bar = document.createElement('div');
    bar.className = 'guide-save-bar';
    bar.innerHTML = '<div class="step-trail-inner"></div>';
    const header = document.querySelector('body > header');
    if (header) header.after(bar); else document.body.prepend(bar);
    window.DegreeGuideSave.attach(bar);
  }
  return;
  // The homepage runs its own step journey; long filterable lists use their own sticky toolbar instead.
  if (!main || document.querySelector('[data-home-steps], [data-no-step-trail]')) return;

  const SKIP = 'nav, aside, footer, dialog, details:not([open]), [data-trail-skip]';
  const canSave = Boolean(window.DegreeGuideSave && main.querySelector('[data-guide-save-title]'));
  const isVisible = node => !node.closest('[hidden]') && node.getClientRects().length;
  const headings = [...main.querySelectorAll('h2')].filter(h => !h.closest(SKIP) &&
    (isVisible(h) || (canSave && h.closest('[data-hs-application-state]'))));
  if (headings.length < 3) return;

  const labelOf = (h, last) => {
    if (h.dataset.trailLabel) return h.dataset.trailLabel;
    if (last && h.closest('.final-cta')) return 'Your next step';
    const copy = h.cloneNode(true);
    copy.querySelectorAll('span, small, .sr-only').forEach(node => node.remove());
    const text = copy.textContent.replace(/\s+/g, ' ').trim().replace(/[.:]$/, '');
    return text.length > 42 ? text.slice(0, 40).replace(/\s+\S*$/, '') + '…' : text;
  };
  const steps = headings.map((heading, index) => {
    if (!heading.id) heading.id = 'step-' + (index + 1);
    return { heading, label: labelOf(heading, index === headings.length - 1) };
  });
  const total = steps.length;
  const pad = n => String(n).padStart(2, '0');
  const HIDDEN = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';

  const bar = document.createElement('nav');
  bar.className = 'step-trail';
  bar.setAttribute('aria-label', 'Steps on this page');
  bar.innerHTML =
    '<div class="step-trail-inner">' +
      '<p class="step-trail-now" aria-hidden="true"><span class="step-trail-count"></span><span class="step-trail-label"></span></p>' +
      '<ol class="step-trail-nodes"></ol>' +
    '</div>' +
    '<div class="step-trail-track" aria-hidden="true"><span class="step-trail-fill"></span></div>';
  const list = bar.querySelector('ol');
  const count = bar.querySelector('.step-trail-count');
  const label = bar.querySelector('.step-trail-label');
  const fill = bar.querySelector('.step-trail-fill');
  const items = steps.map((step, index) => {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = '#' + step.heading.id;
    link.className = 'step-trail-node';
    // The link is named by its own text (hidden position + visible label), so the name always contains what sighted users see.
    link.innerHTML = '<span class="step-trail-dot" aria-hidden="true">' + pad(index + 1) + '</span><span class="step-trail-pos" style="' + HIDDEN + '">Section ' + (index + 1) + ' of ' + total + ': </span><span class="step-trail-tip">' + step.label.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) + '</span>';
    link.addEventListener('click', event => {
      event.preventDefault();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const top = step.heading.getBoundingClientRect().top + window.scrollY - offset();
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
      step.heading.setAttribute('tabindex', '-1');
      step.heading.focus({ preventScroll: true });
      history.replaceState(null, '', '#' + step.heading.id);
    });
    li.appendChild(link);
    list.appendChild(li);
    return li;
  });
  bar.style.setProperty('--steps', String(total));
  // After the site header: keyboard users meet the logo and navigation first, then the page's sections.
  const header = document.querySelector('body > header');
  if (header) header.after(bar); else document.body.prepend(bar);
  document.body.classList.add('has-step-trail');
  window.DegreeGuideSave?.attach(bar);

  function offset() { return bar.offsetHeight + 24; }

  let frame = null, lastVisible = '', lastActive = -2;
  function update() {
    frame = null;
    const line = Math.min(window.innerHeight * 0.35, 320);
    const visible = steps.filter(step => isVisible(step.heading));
    const active = (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
      ? visible.length - 1
      : visible.findLastIndex(step => step.heading.getBoundingClientRect().top <= line);
    const pastHeader = header && header.getBoundingClientRect().bottom <= 0;
    bar.classList.toggle('is-visible', active >= 0 || (canSave && pastHeader) || bar.contains(document.activeElement));
    // Fill: whole steps reached plus the fraction of the way through the current section.
    let progress = 0;
    if (active >= 0) {
      const start = visible[active].heading.getBoundingClientRect().top;
      const next = visible[active + 1] ? visible[active + 1].heading.getBoundingClientRect().top : start + 1;
      const within = active === visible.length - 1 ? 1 : Math.min(1, Math.max(0, (line - start) / Math.max(1, next - start)));
      progress = (active + within) / visible.length;
    }
    fill.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    const visibleKey = visible.map(step => step.heading.id).join(' ');
    if (visibleKey === lastVisible && active === lastActive) return;
    lastVisible = visibleKey;
    lastActive = active;
    if (visible.length) {
      count.textContent = (Math.max(active, 0) + 1) + ' of ' + visible.length;
      label.textContent = visible[Math.max(active, 0)].label;
      bar.style.setProperty('--steps', String(visible.length));
    }
    items.forEach((item, index) => {
      const visibleIndex = visible.indexOf(steps[index]);
      const isCurrent = visibleIndex >= 0 && visibleIndex === active;
      item.hidden = visibleIndex < 0;
      item.classList.toggle('is-done', visibleIndex >= 0 && visibleIndex < active);
      item.classList.toggle('is-current', isCurrent);
      const link = item.firstChild;
      if (isCurrent) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current');
      if (visibleIndex >= 0) {
        link.querySelector('.step-trail-pos').textContent = 'Section ' + (visibleIndex + 1) + ' of ' + visible.length + ': ';
        link.querySelector('.step-trail-dot').textContent = pad(visibleIndex + 1);
      }
    });
  }
  const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(update); };
  // Keyboard: arrow keys, Home and End move between steps (one Tab stop still reaches each).
  list.addEventListener('keydown', event => {
    const links = items.filter(item => !item.hidden).map(item => item.firstChild), at = links.indexOf(document.activeElement);
    if (at < 0) return;
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: links.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); links[Math.max(0, Math.min(links.length - 1, next))].focus();
  });
  // When focused near the top of the page, sit below the site header instead of covering it.
  const placeBar = () => { const bottom = header ? header.getBoundingClientRect().bottom : 0; bar.style.top = bottom > 0 && bar.contains(document.activeElement) ? Math.round(bottom) + 'px' : ''; };
  bar.addEventListener('focusin', () => { bar.classList.add('is-visible'); placeBar(); });
  bar.addEventListener('focusout', () => setTimeout(placeBar, 0));
  window.addEventListener('scroll', placeBar, { passive: true });
  bar.addEventListener('focusout', schedule);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  if (canSave) main.addEventListener('change', schedule);
  update();
})();
