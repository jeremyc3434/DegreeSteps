(() => {
  const print = document.querySelector('[data-hs-print]');
  if (print) {
    print.hidden = false;
    print.addEventListener('click', () => window.print());
  }

  const worksheet = document.getElementById('homeschool-course-worksheet');
  if (!worksheet) return;
  const copy = document.querySelector('[data-hs-copy]');
  const email = document.getElementById('hs-worksheet-email-template');
  const status = document.querySelector('[data-hs-copy-status]');

  window.addEventListener('beforeprint', () => {
    for (const label of worksheet.querySelectorAll('.hs-worksheet-field')) {
      label.querySelector('.hs-worksheet-print-value').textContent = label.querySelector('input').value;
    }
    worksheet.setAttribute('data-hs-print-values', '');
  });

  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email.value);
      status.textContent = 'Email template copied.';
    } catch {
      email.focus();
      email.select();
      status.textContent = 'Email template selected. Use your device’s copy command.';
    }
  });
})();
