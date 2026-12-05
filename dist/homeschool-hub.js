/* The homeschool checklist stays on this device. */
(function () {
  'use strict';

  const storageKey = 'degreesteps-homeschool-hub-v1';
  const goalIds = ['find-program', 'check-course', 'keep-records', 'plan-degree'];

  function init() {
    const controls = document.getElementById('hs-hub-goals');
    if (!controls) return;

    const journeys = new Map();
    for (const id of goalIds) {
      const button = controls.querySelector(`button[data-hs-goal="${id}"]`);
      const section = document.querySelector(`section[data-hs-journey="${id}"]`);
      if (!button || !section) continue;

      const steps = Array.from(section.querySelectorAll('input[type="checkbox"][data-hs-step]'));
      const progress = section.querySelector('[data-hs-progress]');
      journeys.set(id, { button, section, steps, progress });
    }
    if (!journeys.size) return;

    const status = document.getElementById('hs-hub-status');
    const storageNote = controls.querySelector('[data-hs-progress-storage]');
    let saved;
    try {
      saved = JSON.parse(window.localStorage.getItem(storageKey));
    } catch {
      if (storageNote) storageNote.hidden = true;
    }
    let activeGoal = journeys.has(saved?.goal) ? saved.goal : journeys.keys().next().value;

    function save() {
      const completed = Object.fromEntries(Array.from(journeys, ([id, { steps }]) => [
        id,
        steps.filter(step => step.checked).map(step => step.dataset.hsStep),
      ]));
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({ goal: activeGoal, completed }));
      } catch {
        if (storageNote) storageNote.hidden = true;
      }
    }

    function renderGoal() {
      for (const [id, { button, section }] of journeys) {
        const active = id === activeGoal;
        button.setAttribute('aria-pressed', String(active));
        section.hidden = !active;
      }
    }

    function renderProgress({ steps, progress }) {
      if (!progress) return;
      const completed = steps.filter(step => step.checked).length;
      progress.textContent = `${completed} of ${steps.length} steps complete`;
    }

    for (const [id, journey] of journeys) {
      const { button, steps } = journey;
      const completed = saved?.completed?.[id];
      for (const step of steps) {
        step.checked = Array.isArray(completed) && completed.includes(step.dataset.hsStep);
        step.disabled = false;
        step.addEventListener('change', () => {
          renderProgress(journey);
          save();
        });
      }
      renderProgress(journey);
      button.addEventListener('click', () => {
        if (id === activeGoal) return;
        activeGoal = id;
        renderGoal();
        save();
        if (status) status.textContent = `${button.textContent.trim()} checklist shown.`;
      });
    }

    renderGoal();
    controls.hidden = false;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
