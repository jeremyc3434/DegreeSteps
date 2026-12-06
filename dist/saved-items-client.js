/* Saved guide sections belong to the signed-in portal, or to the guest portal. */
(function () {
  'use strict';
  const storageKey = 'degreesteps-guest-saved-items-v1';
  const pathPattern = /^\/(?:high-school|homeschool)\/(?:[a-z0-9-]+\/)*(?:\?[A-Za-z0-9_-]+=[A-Za-z0-9_-]+(?:&[A-Za-z0-9_-]+=[A-Za-z0-9_-]+)*)?#[A-Za-z0-9_-]+$/;
  const account = window.DegreeAccount;

  function safeHref(href) {
    return typeof href === 'string' && href.length <= 500 && !/\s/.test(href) && pathPattern.test(href);
  }

  function checkedItem(item) {
    if (!safeHref(item?.href) || typeof item.title !== 'string' || !item.title.trim()
        || typeof item.note !== 'string' || !Number.isSafeInteger(item.revision) || item.revision < 1) {
      throw new Error('A saved item could not be opened. Please try again.');
    }
    return item;
  }

  function guestItems() {
    const saved = localStorage.getItem(storageKey);
    const items = saved === null ? [] : JSON.parse(saved);
    if (!Array.isArray(items)) throw new Error('Guest saves could not be opened.');
    return items.map(checkedItem);
  }

  async function currentPortal(expectedScope) {
    const {user} = await account.session(true);
    const scope = user ? 'account:' + user.id : 'guest';
    if (expectedScope !== undefined && expectedScope !== scope) {
      throw new Error('Your portal changed. Reopen Saved and try again.');
    }
    return scope;
  }

  function guestWrite(change) {
    function write() {
      const items = guestItems();
      const result = change(items);
      localStorage.setItem(storageKey, JSON.stringify(items));
      return result;
    }
    return navigator.locks ? navigator.locks.request(storageKey, write) : write();
  }

  function checkRevision(previous, revision) {
    if (!previous || previous.revision !== revision) {
      throw new Error('This saved item changed. Reopen it before saving or removing it.');
    }
  }

  async function list() {
    const scope = await currentPortal();
    const items = scope === 'guest'
      ? guestItems()
      : (await account.api('/saved-items', {expectedOwnerId:scope.slice('account:'.length)})).items.map(checkedItem);
    return {items, scope, account: scope !== 'guest'};
  }

  async function save({href, title, note, revision, scope: expectedScope}) {
    if (!safeHref(href)) throw new Error('Choose a guide section to save.');
    title = typeof title === 'string' ? title.trim() : '';
    if (!title || Array.from(title).length > 180) throw new Error('This section’s title could not be saved.');
    if (note !== undefined && (typeof note !== 'string' || Array.from(note).length > 1500)) {
      throw new Error('Keep your note to 1,500 characters.');
    }
    const scope = await currentPortal(expectedScope);
    if (scope !== 'guest') {
      const {item} = await account.api('/saved-items', {method:'POST', body:{href, title, note, revision}, expectedOwnerId:scope.slice('account:'.length)});
      return checkedItem(item);
    }
    return guestWrite(items => {
      const index = items.findIndex(item => item.href === href);
      const previous = items[index];
      if (revision !== undefined) checkRevision(previous, revision);
      if (previous && revision === undefined) return previous;
      if (!previous && items.length >= 100) throw new Error('Remove a saved item before adding another.');
      const stamp = new Date().toISOString();
      const item = {
        href, title, note:note?.trim() ?? previous?.note ?? '',
        revision:(previous?.revision ?? 0) + 1,
        createdAt:previous?.createdAt ?? stamp,
        updatedAt:stamp
      };
      if (previous) items.splice(index, 1);
      items.unshift(item);
      return item;
    });
  }

  async function remove({href, revision, scope: expectedScope}) {
    if (!safeHref(href)) throw new Error('Choose a saved item to remove.');
    const scope = await currentPortal(expectedScope);
    if (scope !== 'guest') {
      await account.api('/saved-items', {method:'DELETE', body:{href, revision}, expectedOwnerId:scope.slice('account:'.length)});
      return;
    }
    await guestWrite(items => {
      const index = items.findIndex(item => item.href === href);
      checkRevision(items[index], revision);
      items.splice(index, 1);
    });
  }

  window.DegreeSavedItems = Object.freeze({list, save, remove, safeHref});
})();
