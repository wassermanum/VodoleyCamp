// An optional table of contents built from the sections available on this trip.
(() => {
  const page = document.querySelector('.expedition');
  if (!page) return;
  const nav = page.querySelector('.expedition-index');
  for (const section of page.querySelectorAll(':scope > section[id]')) {
    const heading = section.querySelector('h2');
    if (!heading) continue;
    const link = document.createElement('a');
    link.href = '#' + section.id;
    link.textContent = heading.textContent.trim();
    nav.append(link);
  }
  nav.hidden = nav.childElementCount < 2;
})();
