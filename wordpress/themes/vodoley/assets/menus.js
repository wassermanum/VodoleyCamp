// Native disclosures work without script. Close them on outside interaction or Escape.
(() => {
  const branches = document.querySelectorAll('.vdt-links .vdt-sub');
  for (const branch of branches) {
    branch.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !branch.open) return;
      event.preventDefault();
      event.stopPropagation();
      branch.open = false;
      branch.querySelector('summary').focus();
    });
    branch.addEventListener('toggle', () => {
      if (!branch.open) {
        for (const sub of branch.querySelectorAll('.vdt-sub[open]')) sub.open = false;
      }
    });
  }
  function closeOthers(event) {
    for (const branch of branches) {
      if (branch.open && !branch.contains(event.target)) branch.open = false;
    }
  }
  document.addEventListener('focusin', closeOthers);
  document.addEventListener('pointerdown', closeOthers);
  document.addEventListener('click', event => {
    if (event.target.closest('.vdt-links a')) {
      for (const branch of branches) branch.open = false;
    }
  });
})();
