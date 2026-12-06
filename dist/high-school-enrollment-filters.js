(function () {
  const filters = document.getElementById('hs-enrollment-filters');
  if (!filters) return;

  const collegeOnly = document.getElementById('hs-enrollment-college-only');
  const signature = document.getElementById('hs-enrollment-signature');
  const reset = document.getElementById('hs-enrollment-reset');
  const status = document.getElementById('hs-enrollment-status');
  const rows = document.querySelectorAll('[data-hs-enrollment-program]');

  function updatePrograms() {
    let visible = 0;
    for (const row of rows) {
      const matchesCredit = !collegeOnly.checked || row.dataset.collegeOnly === 'offered';
      const matchesSignature = !signature.value || row.dataset.schoolSignature === signature.value;
      row.hidden = !(matchesCredit && matchesSignature);
      if (!row.hidden) visible += 1;
    }

    if (!visible) {
      status.textContent = `Showing 0 of ${rows.length} programs. Clear one or both filters to see more options.`;
    } else {
      status.textContent = visible === rows.length
        ? `Showing all ${rows.length} programs.`
        : `Showing ${visible} of ${rows.length} programs.`;
    }
  }

  collegeOnly.addEventListener('change', updatePrograms);
  signature.addEventListener('change', updatePrograms);
  reset.addEventListener('click', function () {
    collegeOnly.checked = false;
    signature.value = '';
    updatePrograms();
  });

  const query = new URLSearchParams(window.location.search);
  collegeOnly.checked = query.get('credit') === 'college-only';
  const requestedSignature = query.get('signature');
  signature.value = ['not-required', 'required'].includes(requestedSignature) ? requestedSignature : '';
  updatePrograms();
  filters.hidden = false;
})();
