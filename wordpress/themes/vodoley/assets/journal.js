(() => {
  const menu = document.querySelector('.compact-menu');
  if (menu) {
    menu.addEventListener('focusout', (event) => {
      if (!menu.contains(event.relatedTarget)) menu.open = false;
    });
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a')) menu.open = false;
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('pointerdown', (event) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
  }

  for (const card of document.querySelectorAll('.postcard[data-labels]')) {
    const stage = card.querySelector('.postcard-art');
    const slides = [...stage.querySelectorAll('.photo-trigger')];
    if (!slides.length) continue;
    const label = card.querySelector('[aria-live]');
    const labels = JSON.parse(card.dataset.labels);
    let at = 0;
    function move(step) {
      at = (at + step + slides.length) % slides.length;
      for (const [i, slide] of slides.entries()) slide.hidden = i !== at;
      stage.classList.toggle('wide-banner', Number(slides[at].dataset.ratio) > 2.25);
      label.textContent = labels[at];
    }
    move(0);
    stage.classList.add('ready');
    if (slides.length === 1) continue;
    const tools = card.querySelector('.postcard-turn');
    tools.hidden = false;
    tools.firstElementChild.addEventListener('click', () => move(-1));
    tools.lastElementChild.addEventListener('click', () => move(1));
    let start, swiped = false;
    stage.addEventListener('pointerdown', () => { swiped = false; });
    stage.addEventListener('touchstart', (event) => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchend', (event) => {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > Math.max(50, Math.abs(dy))) {
        swiped = true;
        move(dx < 0 ? 1 : -1);
      }
      start = null;
    });
    stage.addEventListener('click', (event) => {
      if (swiped && event.detail) event.stopPropagation();
    }, true);
  }

  for (const rail of document.querySelectorAll('.trip-gallery')) {
    const strip = rail.querySelector('.rail-photos');
    const tools = rail.querySelector('.rail-tools');
    if (!tools || strip.children.length < 2) continue;
    const [prev, next] = tools.querySelectorAll('button');
    function sync() {
      const first = strip.scrollLeft < 2;
      const last = strip.scrollWidth - strip.clientWidth - strip.scrollLeft < 2;
      tools.hidden = first && last;
      prev.setAttribute('aria-disabled', String(first));
      next.setAttribute('aria-disabled', String(last));
    }
    function step(direction, button) {
      if (button.getAttribute('aria-disabled') === 'true') return;
      const [a, b] = strip.children;
      strip.scrollBy({ left: (b.getBoundingClientRect().left - a.getBoundingClientRect().left) * direction });
    }
    prev.addEventListener('click', () => step(-1, prev));
    next.addEventListener('click', () => step(1, next));
    strip.addEventListener('scroll', sync, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(sync).observe(strip);
    else window.addEventListener('resize', sync);
    sync();
  }
})();
