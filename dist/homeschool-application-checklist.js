(() => {
  const controls = document.getElementById('hs-application-controls');
  if (!controls) return;

  const stateSelect = document.getElementById('hs-application-state');
  const programSelect = document.getElementById('hs-application-program');
  const termSelect = document.getElementById('hs-application-term');
  const status = document.getElementById('hs-application-status');
  const states = new Map(Array.from(document.querySelectorAll('[data-hs-application-state]'),
    section => [section.dataset.hsApplicationState, section]));

  function updateOptions(select, choices, preferred) {
    select.replaceChildren(...choices);
    select.disabled = choices.length === 0;
    if (choices.some(option => option.value === preferred)) select.value = preferred;
  }

  function showSelection(announce) {
    for (const [code, section] of states) {
      section.hidden = code !== stateSelect.value;
      for (const program of section.querySelectorAll('[data-hs-application-program]')) {
        program.hidden = program.dataset.hsApplicationProgram !== programSelect.value;
        for (const term of program.querySelectorAll('[data-hs-application-term]')) {
          term.hidden = term.dataset.hsApplicationTerm !== termSelect.value;
        }
      }
    }
    if (announce) {
      status.textContent = stateSelect.value
        ? `Showing ${termSelect.selectedOptions[0].textContent} for ${programSelect.selectedOptions[0].textContent}.`
        : 'Choose a state to see an application checklist.';
    }
  }

  function updateTerms(preferred) {
    const programs = states.get(stateSelect.value)?.querySelectorAll('[data-hs-application-program]') ?? [];
    const program = Array.from(programs).find(item => item.dataset.hsApplicationProgram === programSelect.value);
    const terms = Array.from(program?.querySelectorAll('[data-hs-application-term]') ?? [],
      item => new Option(item.querySelector('h4').textContent, item.dataset.hsApplicationTerm));
    const term = terms.some(option => option.value === preferred) ? preferred : program?.dataset.defaultTerm;
    updateOptions(termSelect, terms, term);
  }

  function updatePrograms(preferredProgram, preferredTerm) {
    const programs = Array.from(states.get(stateSelect.value)?.querySelectorAll('[data-hs-application-program]') ?? [],
      item => new Option(item.querySelector('h3').textContent, item.dataset.hsApplicationProgram));
    updateOptions(programSelect, programs, preferredProgram);
    updateTerms(programSelect.value === preferredProgram ? preferredTerm : undefined);
  }

  const query = new URLSearchParams(window.location.search);
  const queryState = query.get('state')?.toUpperCase();
  const hasQueryState = states.has(queryState);
  const linkedState = Array.from(states.values()).find(section => '#' + section.id === window.location.hash);
  if (hasQueryState) {
    stateSelect.value = queryState;
  } else if (linkedState) {
    stateSelect.value = linkedState.dataset.hsApplicationState;
  } else {
    try {
      const savedState = localStorage.getItem('degreesteps-homeschool-state');
      if (states.has(savedState)) stateSelect.value = savedState;
    } catch {
      // State selection works when browser storage is unavailable.
    }
  }

  stateSelect.addEventListener('change', () => {
    updatePrograms();
    showSelection(true);
  });
  programSelect.addEventListener('change', () => {
    updateTerms();
    showSelection(true);
  });
  termSelect.addEventListener('change', () => showSelection(true));
  if (hasQueryState) updatePrograms(query.get('program'), query.get('term'));
  else updatePrograms();
  showSelection(false);
  document.getElementById('hs-application-nav').hidden = true;
  controls.hidden = false;
  for (const link of document.querySelectorAll('[data-hs-application-change]')) link.hidden = false;

  const linkedTerm = document.getElementById(window.location.hash.slice(1));
  if (hasQueryState && linkedTerm?.hasAttribute('data-hs-application-term') && !linkedTerm.closest('[hidden]')) {
    window.requestAnimationFrame(() => linkedTerm.scrollIntoView({block: 'start'}));
  }
})();
