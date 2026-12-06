/* Saved guide sections belong to the signed-in portal. */
(function () {
  'use strict';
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

  async function currentPortal(expectedOwnerId) {
    const {user} = await account.session(true);
    if (!user?.id) {
      throw Object.assign(new Error('Sign in to open Saved.'), {status:401, code:'sign_in_required'});
    }
    if (expectedOwnerId !== undefined && expectedOwnerId !== user.id) {
      throw Object.assign(new Error('Your portal changed. Reopen Saved and try again.'), {status:409, code:'account_changed'});
    }
    return user.id;
  }

  async function list() {
    const scope = await currentPortal();
    const {items} = await account.api('/saved-items', {expectedOwnerId:scope});
    return {items:items.map(checkedItem), scope};
  }

  async function save({href, title, note, revision, scope: expectedScope}) {
    if (!safeHref(href)) throw new Error('Choose a guide section to save.');
    title = typeof title === 'string' ? title.trim() : '';
    if (!title || Array.from(title).length > 180) throw new Error('This section’s title could not be saved.');
    if (note !== undefined && (typeof note !== 'string' || Array.from(note).length > 1500)) {
      throw new Error('Keep your note to 1,500 characters.');
    }
    const expectedOwnerId = await currentPortal(expectedScope);
    const {item} = await account.api('/saved-items', {method:'POST', body:{href, title, note, revision}, expectedOwnerId});
    return checkedItem(item);
  }

  async function remove({href, revision, scope: expectedScope}) {
    if (!safeHref(href)) throw new Error('Choose a saved item to remove.');
    const expectedOwnerId = await currentPortal(expectedScope);
    await account.api('/saved-items', {method:'DELETE', body:{href, revision}, expectedOwnerId});
  }

  window.DegreeSavedItems = Object.freeze({list, save, remove, safeHref, verify:currentPortal});
})();
