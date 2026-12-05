(() => {
  const selector = document.getElementById('hs-student-state');
  if (!selector) return;

  const storageKey = 'degreesteps-homeschool-state';
  const control = document.getElementById('hs-state-control');
  const storageNote = document.getElementById('hs-state-storage');
  const result = document.getElementById('hs-state-result');
  const title = document.getElementById('hs-state-result-title');
  const options = document.getElementById('hs-state-result-options');
  const status = document.getElementById('hs-state-status');
  const stateEntries = new Map(Array.from(document.querySelectorAll('[data-hs-state]'),
    entry => [entry.dataset.hsState, entry]));

  function showState(announce) {
    const entry = stateEntries.get(selector.value);
    result.hidden = !entry;
    options.replaceChildren();
    if (entry) {
      const stateName = selector.selectedOptions[0].textContent;
      title.textContent = 'Where to start in ' + stateName;
      const content = (entry.content ?? entry).querySelector('[data-hs-state-options]').cloneNode(true);
      content.removeAttribute('data-hs-state-options');
      options.append(content);
    } else {
      title.textContent = '';
    }
    if (announce) status.textContent = entry ? title.textContent : 'State selection cleared.';
  }

  try {
    const savedState = localStorage.getItem(storageKey);
    if (stateEntries.has(savedState)) selector.value = savedState;
  } catch {
    storageNote.hidden = true;
  }

  selector.addEventListener('change', () => {
    try {
      if (stateEntries.has(selector.value)) localStorage.setItem(storageKey, selector.value);
      else localStorage.removeItem(storageKey);
    } catch {
      storageNote.hidden = true;
    }
    showState(true);
  });

  showState(false);
  control.hidden = false;
})();
