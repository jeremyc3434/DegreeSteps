/* One save control in the reading bar for guides that publish save targets. */
(function () {
  'use strict';
  const savedItems = window.DegreeSavedItems;

  function attach(bar) {
    if (!savedItems || !document.querySelector('[data-guide-save-title]')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-save-trigger';
    button.setAttribute('aria-label', 'Save a section');
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';
    bar.querySelector('.step-trail-inner').append(button);

    const dialog = document.createElement('dialog');
    dialog.className = 'guide-save-dialog';
    dialog.setAttribute('aria-labelledby', 'guide-save-title');
    dialog.innerHTML = `
      <form class="guide-save-form">
        <div class="guide-save-heading">
          <h2 id="guide-save-title">Save to your portal</h2>
          <button class="guide-save-close" type="button" aria-label="Close save panel">×</button>
        </div>
        <p class="guide-save-message" role="status"></p>
        <div data-guide-sign-in hidden>
          <p data-guide-sign-in-target></p>
          <a class="site-button">Sign in</a>
        </div>
        <div data-guide-controls hidden>
          <label for="guide-save-target">Section or program</label>
          <select id="guide-save-target"></select>
          <div class="guide-save-note" hidden>
            <label for="guide-save-note">Note</label>
            <textarea id="guide-save-note" rows="3" maxlength="1500"></textarea>
          </div>
          <div class="guide-save-actions">
            <button class="site-button" type="submit">Save</button>
            <button class="site-button secondary" type="button" data-guide-add-note>Add a note</button>
            <a href="/saved.html">View saved</a>
          </div>
        </div>
      </form>`;
    document.body.append(dialog);

    const toast = document.createElement('div');
    toast.className = 'guide-save-toast';
    toast.hidden = true;
    toast.innerHTML = '<span role="status"></span><a href="/saved.html">View saved</a>';
    document.body.append(toast);

    const chooser = dialog.querySelector('select');
    const noteField = dialog.querySelector('textarea');
    const notePanel = noteField.parentElement;
    const noteButton = dialog.querySelector('[data-guide-add-note]');
    const submit = dialog.querySelector('[type="submit"]');
    const message = dialog.querySelector('.guide-save-message');
    const controls = dialog.querySelector('[data-guide-controls]');
    const signIn = dialog.querySelector('[data-guide-sign-in]');
    const heading = dialog.querySelector('h2');
    let portal, pending = false, openSequence = 0, timer;

    function fillOptions(requestedHref) {
      chooser.replaceChildren();
      const candidates = [...document.querySelectorAll('[data-guide-save-title]')].flatMap(element => {
        const href = element.dataset.guideSaveHref || (element.id ? location.pathname + '#' + element.id : '');
        const title = element.dataset.guideSaveTitle;
        if (!element.getClientRects().length || !title || !savedItems.safeHref(href)) return [];
        return [{element, href, title}];
      });
      const groups = new Map();
      for (const {element, href, title} of candidates) {
        const heading = element.closest('.hs-section')?.querySelector('h2');
        if (!groups.has(heading)) {
          const group = document.createElement('optgroup');
          group.label = heading?.textContent.trim() || 'Guide';
          groups.set(heading, group);
          chooser.append(group);
        }
        const option = document.createElement('option');
        option.value = href;
        option.textContent = title;
        groups.get(heading).append(option);
      }
      const line = Math.min(window.innerHeight * .35, 320);
      const aboveBar = bar.getBoundingClientRect().bottom;
      let selected, distance = Infinity;
      for (const target of candidates) {
        const {top, bottom} = target.element.getBoundingClientRect();
        const gap = Math.max(top - line, line - bottom, 0);
        if (bottom > aboveBar && top < window.innerHeight && gap < distance) {
          selected = target;
          distance = gap;
        }
      }
      if (candidates.some(target => target.href === requestedHref)) chooser.value = requestedHref;
      else if (selected) chooser.value = selected.href;
    }

    function existingItem() {
      return portal?.items.find(item => item.href === chooser.value);
    }

    function paint() {
      const previous = existingItem();
      const editing = !notePanel.hidden;
      const ready = Boolean(portal && chooser.value && !document.hidden);
      controls.hidden = !ready;
      chooser.disabled = pending || !chooser.options.length;
      noteButton.disabled = pending || !ready;
      submit.disabled = pending || !ready || Boolean(previous && !editing);
      submit.textContent = previous && !editing ? 'Saved' : 'Save';
      if (chooser.selectedOptions.length) {
        submit.setAttribute('aria-label', submit.textContent + ' ' + chooser.selectedOptions[0].textContent);
      }
      noteButton.hidden = editing;
      noteButton.textContent = previous?.note ? 'Edit note' : 'Add a note';
    }

    function clearPortal() {
      portal = undefined;
      notePanel.hidden = true;
      noteField.value = '';
      paint();
    }

    function showSignIn() {
      clearPortal();
      const resume = new URL(chooser.value, location.origin);
      resume.searchParams.set('save', '1');
      const link = signIn.querySelector('a');
      link.href = '/account.html?returnTo=' + encodeURIComponent(resume.pathname + resume.search + resume.hash);
      signIn.querySelector('p').textContent = chooser.selectedOptions[0].textContent;
      heading.textContent = 'Sign in to save';
      message.textContent = '';
      signIn.hidden = false;
      link.focus();
    }

    async function open(requestedHref) {
      if (dialog.open) return;
      const sequence = ++openSequence;
      pending = false;
      clearPortal();
      signIn.hidden = true;
      heading.textContent = 'Save to your portal';
      fillOptions(requestedHref);
      message.textContent = chooser.options.length ? 'Opening your portal…' : 'Choose a visible section in the guide.';
      dialog.showModal();
      paint();
      if (!chooser.options.length) return;
      try {
        const current = await savedItems.list();
        if (sequence !== openSequence || !dialog.open) return;
        portal = current;
        message.textContent = '';
        paint();
        chooser.focus();
      } catch (error) {
        if (sequence !== openSequence || !dialog.open) return;
        if (error.status === 401) showSignIn();
        else message.textContent = 'Saved items are temporarily unavailable. Close this panel and try again.';
      }
    }
    button.addEventListener('click', () => open());
    dialog.querySelector('.guide-save-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', clearPortal);
    window.addEventListener('pagehide', () => {
      if (dialog.open) dialog.close();
      clearPortal();
      toast.hidden = true;
    });
    document.addEventListener('visibilitychange', async () => {
      if (!dialog.open || !portal) return;
      controls.hidden = true;
      if (document.hidden) return;
      const sequence = openSequence;
      try {
        await savedItems.verify(portal.scope);
        if (sequence === openSequence && dialog.open) paint();
      } catch (error) {
        if (sequence !== openSequence || !dialog.open) return;
        if (error.status === 401) showSignIn();
        else {
          clearPortal();
          message.textContent = 'Reopen this panel to access Saved.';
        }
      }
    });
    chooser.addEventListener('change', () => {
      notePanel.hidden = true;
      message.textContent = '';
      paint();
    });
    noteButton.addEventListener('click', () => {
      noteField.value = existingItem()?.note ?? '';
      notePanel.hidden = false;
      paint();
      noteField.focus();
    });
    dialog.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const sequence = openSequence;
      pending = true;
      const previous = existingItem();
      const note = notePanel.hidden ? undefined : noteField.value;
      const title = chooser.selectedOptions[0].textContent;
      message.textContent = 'Saving…';
      paint();
      try {
        await savedItems.save({href:chooser.value, title, note, revision:previous?.revision, scope:portal.scope});
        if (sequence !== openSequence || !dialog.open) return;
        dialog.close();
        clearTimeout(timer);
        toast.hidden = false;
        toast.querySelector('span').textContent = 'Saved to your portal';
        timer = setTimeout(() => { if (!toast.contains(document.activeElement)) toast.hidden = true; }, 8000);
      } catch (error) {
        if (sequence !== openSequence || !dialog.open) return;
        if (error.status === 401) showSignIn();
        else {
          if (error.code === 'account_changed') clearPortal();
          message.textContent = error.message || 'This item could not be saved. Please try again.';
        }
      } finally {
        if (sequence === openSequence && dialog.open) {
          pending = false;
          paint();
        }
      }
    });

    const resume = new URL(location.href);
    if (resume.searchParams.get('save') === '1') {
      resume.searchParams.delete('save');
      const href = resume.pathname + resume.search + resume.hash;
      history.replaceState(history.state, '', href);
      if (savedItems.safeHref(href)) window.requestAnimationFrame(() => open(href));
    }
  }

  window.DegreeGuideSave = {attach};
})();
