/* The portal view for saved guides and private notes. */
(function () {
  'use strict';

  const main = document.getElementById('saved-main');
  const heading = main.querySelector('h1');
  const template = document.getElementById('saved-item-template');
  const list = document.getElementById('saved-items');
  const empty = document.getElementById('saved-empty');
  const status = document.getElementById('saved-status');
  const signIn = document.getElementById('saved-sign-in');
  const failure = document.getElementById('saved-load-failure');
  const loadError = document.getElementById('saved-error');
  let loadId = 0, displayedScope;

  function signInRequired(error) {
    return error?.status === 401 || error?.code === 'sign_in_required';
  }

  function showError(node, message) {
    node.textContent = message;
    node.hidden = !message;
  }

  function showEmptyState() {
    if (document.hidden) return;
    const hasItems = list.childElementCount > 0;
    list.hidden = !hasItems;
    empty.hidden = hasItems;
  }

  function itemView(initial, scope) {
    if (!window.DegreeSavedItems.safeHref(initial.href)) return null;

    let item = initial;
    const card = template.content.firstElementChild.cloneNode(true);
    const link = card.querySelector('[data-saved-link]');
    const note = card.querySelector('[data-saved-note]');
    const actions = card.querySelector('[data-saved-actions]');
    const edit = card.querySelector('[data-note-action]');
    const remove = card.querySelector('[data-remove-action]');
    const noteForm = card.querySelector('[data-note-form]');
    const removeForm = card.querySelector('[data-remove-form]');
    const entry = noteForm.elements.note;
    link.href = item.href;
    link.textContent = item.title;

    function displayNote() {
      note.textContent = item.note;
      note.hidden = !item.note;
      edit.textContent = item.note ? 'Edit note' : 'Add a note';
    }

    function openForm(form, focus) {
      showError(form.querySelector('[role="alert"]'), '');
      actions.hidden = true;
      form.hidden = false;
      focus.focus();
    }

    function closeForm(form, focus) {
      form.hidden = true;
      actions.hidden = false;
      focus.focus();
    }

    function handleSubmit(form, submit) {
      const error = form.querySelector('[role="alert"]');
      const controls = Array.from(form.querySelectorAll('button, textarea'));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (controls.some(control => control.disabled)) return;
        showError(error, '');
        controls.forEach(control => { control.disabled = true; });
        try {
          await submit();
        } catch (cause) {
          if (!card.isConnected) return;
          if (signInRequired(cause)) {
            ++loadId;
            showSignIn();
            signIn.querySelector('a').focus();
          } else if (['account_changed', 'owner_mismatch'].includes(cause?.code)) {
            heading.focus();
            load();
          } else showError(error, cause.message || 'This change could not be saved. Please try again.');
        } finally {
          controls.forEach(control => { control.disabled = false; });
        }
      });
    }

    edit.addEventListener('click', () => {
      entry.value = item.note;
      openForm(noteForm, entry);
    });
    remove.addEventListener('click', () => openForm(removeForm, removeForm.querySelector('[data-cancel]')));
    noteForm.querySelector('[data-cancel]').addEventListener('click', () => closeForm(noteForm, edit));
    removeForm.querySelector('[data-cancel]').addEventListener('click', () => closeForm(removeForm, remove));

    handleSubmit(noteForm, async () => {
      item = await window.DegreeSavedItems.save({ href: item.href, title: item.title, note: entry.value, revision: item.revision, scope });
      if (!card.isConnected) return;
      displayNote();
      closeForm(noteForm, edit);
      status.textContent = item.note ? 'Note saved.' : 'Note cleared.';
    });
    handleSubmit(removeForm, async () => {
      await window.DegreeSavedItems.remove({ href: item.href, revision: item.revision, scope });
      if (!card.isConnected) return;
      const neighbor = card.nextElementSibling || card.previousElementSibling;
      card.remove();
      showEmptyState();
      (neighbor?.querySelector('[data-saved-link]') || heading).focus();
      status.textContent = 'Item removed from Saved.';
    });

    displayNote();
    return card;
  }

  function clearItems() {
    displayedScope = undefined;
    list.replaceChildren();
    list.hidden = true;
    empty.hidden = true;
  }

  function showSignIn() {
    clearItems();
    failure.hidden = true;
    signIn.hidden = false;
    status.textContent = '';
  }

  async function load({ retainEditor = false } = {}) {
    const current = ++loadId;
    const editor = retainEditor && list.querySelector('form:not([hidden])');
    if (editor) list.hidden = true;
    else clearItems();
    signIn.hidden = true;
    failure.hidden = true;
    status.textContent = 'Opening Saved…';
    try {
      const { items, scope } = await window.DegreeSavedItems.list();
      if (current !== loadId) return;
      if (!editor || scope !== displayedScope) {
        list.replaceChildren(...items.map(item => itemView(item, scope)).filter(Boolean));
        displayedScope = scope;
      }
      showEmptyState();
    } catch (cause) {
      if (current !== loadId) return;
      if (signInRequired(cause)) showSignIn();
      else {
        clearItems();
        loadError.textContent = 'Saved items could not be opened. Please try again.';
        failure.hidden = false;
      }
    }
    if (current === loadId) status.textContent = '';
  }

  document.getElementById('saved-retry').addEventListener('click', () => { heading.focus(); load(); });
  window.addEventListener('degreepath:account', () => load());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      ++loadId;
      list.hidden = true;
    } else load({ retainEditor: true });
  });
  window.addEventListener('pagehide', () => { loadId++; clearItems(); });
  window.addEventListener('pageshow', event => { if (event.persisted) load(); });
  load();
}());
