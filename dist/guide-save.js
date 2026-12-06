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
    button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><path d="M6 4h12v17l-6-4-6 4z"/></svg><span>Save</span>';
    bar.querySelector('.step-trail-inner').append(button);

    const dialog = document.createElement('dialog');
    dialog.className = 'guide-save-dialog';
    dialog.setAttribute('aria-labelledby', 'guide-save-title');
    dialog.innerHTML = `
      <form class="guide-save-form">
        <div class="guide-save-heading">
          <h2 id="guide-save-title">Save a section</h2>
          <button class="guide-save-close" type="button" aria-label="Close save panel">×</button>
        </div>
        <p class="guide-save-message" role="status"></p>
        <div id="guide-save-picker" hidden>
          <label for="guide-save-target">Section or program</label>
          <select id="guide-save-target"></select>
        </div>
        <div data-guide-sign-in hidden>
          <a class="site-button">Sign in to save</a>
        </div>
        <div data-guide-controls hidden>
          <div class="guide-save-note" hidden>
            <label for="guide-save-note">Note</label>
            <textarea id="guide-save-note" rows="3" maxlength="1500"></textarea>
          </div>
          <div class="guide-save-actions">
            <button class="site-button" type="submit">Save</button>
            <button class="site-button secondary" type="button" data-guide-add-note>Add a note</button>
            <a class="site-button" href="/saved.html" data-guide-view-saved hidden>View in Saved</a>
          </div>
        </div>
        <button class="guide-save-change" type="button" aria-controls="guide-save-picker" aria-expanded="false" hidden>Choose another section</button>
      </form>`;
    document.body.append(dialog);

    const toast = document.createElement('div');
    toast.className = 'guide-save-toast';
    toast.hidden = true;
    toast.innerHTML = '<span role="status"></span><a href="/saved.html">View saved</a>';
    document.body.append(toast);

    const chooser = dialog.querySelector('select');
    const picker = chooser.parentElement;
    const changeButton = dialog.querySelector('.guide-save-change');
    const noteField = dialog.querySelector('textarea');
    const notePanel = noteField.parentElement;
    const noteButton = dialog.querySelector('[data-guide-add-note]');
    const submit = dialog.querySelector('[type="submit"]');
    const message = dialog.querySelector('.guide-save-message');
    const controls = dialog.querySelector('[data-guide-controls]');
    const signIn = dialog.querySelector('[data-guide-sign-in]');
    const signInLink = signIn.querySelector('a');
    const viewSaved = dialog.querySelector('[data-guide-view-saved]');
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
      const aboveBar = bar.getBoundingClientRect().bottom;
      const line = Math.max(aboveBar, 0) + 56;
      let linked, selected, distance = Infinity;
      for (const target of candidates) {
        const {top, bottom} = target.element.getBoundingClientRect();
        if (bottom <= aboveBar || top >= window.innerHeight) continue;
        if (top >= aboveBar && location.hash && target.href.endsWith(location.hash)) linked = target;
        const gap = Math.max(top - line, line - bottom, 0);
        if (gap < distance) {
          selected = target;
          distance = gap;
        }
      }
      if (candidates.some(target => target.href === requestedHref)) chooser.value = requestedHref;
      else if (linked) chooser.value = linked.href;
      else if (selected) chooser.value = selected.href;
    }

    function existingItem() {
      return portal?.items.find(item => item.href === chooser.value);
    }

    function setPicker(open) {
      picker.hidden = !open;
      changeButton.setAttribute('aria-expanded', String(open));
    }

    function updateTarget() {
      heading.textContent = chooser.selectedOptions[0]?.textContent || 'Save a section';
      submit.setAttribute('aria-label', 'Save ' + heading.textContent);
      if (!signIn.hidden) {
        const resume = new URL(chooser.value, location.origin);
        resume.searchParams.set('save', '1');
        signInLink.href = '/account.html?returnTo=' + encodeURIComponent(resume.pathname + resume.search + resume.hash);
      }
    }

    function paint() {
      const previous = existingItem();
      const editing = !notePanel.hidden;
      const ready = Boolean(portal && chooser.value && !document.hidden);
      controls.hidden = !ready;
      chooser.disabled = pending || !chooser.options.length;
      noteButton.disabled = pending || !ready;
      changeButton.disabled = pending;
      changeButton.hidden = chooser.options.length < 2 || editing || (!ready && signIn.hidden);
      if (changeButton.hidden) setPicker(false);
      submit.disabled = pending || !ready || Boolean(previous && !editing);
      submit.hidden = Boolean(previous && !editing);
      viewSaved.hidden = !previous || editing;
      noteButton.hidden = editing;
      noteButton.textContent = previous?.note ? 'Edit note' : 'Add a note';
    }

    function focusAction() {
      const action = !signIn.hidden ? signInLink : submit.hidden ? viewSaved : submit;
      action.focus();
    }

    function clearPortal() {
      portal = undefined;
      notePanel.hidden = true;
      noteField.value = '';
      paint();
    }

    function showSignIn() {
      clearPortal();
      message.textContent = '';
      signIn.hidden = false;
      updateTarget();
      paint();
      signInLink.focus();
    }

    async function open(requestedHref) {
      if (dialog.open) return;
      const sequence = ++openSequence;
      pending = false;
      signIn.hidden = true;
      setPicker(false);
      clearPortal();
      fillOptions(requestedHref);
      updateTarget();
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
        focusAction();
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
    changeButton.addEventListener('click', () => {
      const open = picker.hidden;
      setPicker(open);
      if (open) chooser.focus();
    });
    chooser.addEventListener('change', () => {
      setPicker(false);
      updateTarget();
      paint();
      focusAction();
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
