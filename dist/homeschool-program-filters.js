(function () {
  const filters = document.getElementById('hs-program-filters');
  if (!filters) return;

  const ageSelect = document.getElementById('hs-program-filter-age');
  const gradeSelect = document.getElementById('hs-program-filter-grade');
  const nationwideOnly = document.getElementById('hs-program-filter-nationwide');
  const reset = document.getElementById('hs-program-filter-reset');
  const status = document.getElementById('hs-program-filter-status');
  const rows = Array.from(document.querySelectorAll('#hs-homeschool-program-table [data-hs-program]'));

  function updatePrograms() {
    const age = Number(ageSelect.value);
    const grade = Number(gradeSelect.value);
    let visible = 0;

    for (const row of rows) {
      const {minAge, maxAge, minGrade, nationwide} = row.dataset;
      const matchesAge = !age || ((!minAge || age >= Number(minAge)) && (!maxAge || age <= Number(maxAge)));
      const matchesGrade = !grade || !minGrade || grade >= Number(minGrade);
      const matchesAvailability = !nationwideOnly.checked || nationwide === 'true';
      row.hidden = !(matchesAge && matchesGrade && matchesAvailability);
      if (!row.hidden) visible += 1;
    }

    status.textContent = visible === rows.length
      ? `Showing all ${rows.length} programs.`
      : `Showing ${visible} of ${rows.length} programs.`;
  }

  ageSelect.addEventListener('change', updatePrograms);
  gradeSelect.addEventListener('change', updatePrograms);
  nationwideOnly.addEventListener('change', updatePrograms);
  reset.addEventListener('click', function () {
    ageSelect.value = '';
    gradeSelect.value = '';
    nationwideOnly.checked = false;
    updatePrograms();
  });
  nationwideOnly.checked = new URLSearchParams(window.location.search).get('scope') === 'nationwide';
  updatePrograms();
  filters.hidden = false;
})();
