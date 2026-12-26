(() => {
  const template = document.getElementById('vodoley-viewer');
  if (!template) return;

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('button.photo-trigger');
    if (!trigger) return;
    if (!window.HTMLDialogElement) {
      location.assign(trigger.dataset.src);
      return;
    }
    openViewer(trigger);
  });

  function openViewer(trigger) {
    const dialog = template.content.querySelector('dialog').cloneNode(true);
    const get = name => dialog.querySelector('.viewer-' + name);
    const image = get('image'), stage = get('stage'), retry = get('retry');
    const controller = new AbortController();
    const album = trigger.closest('.gallery-grid[data-endpoint]');
    const group = Array.from(document.querySelectorAll('.photo-trigger[data-group]'))
      .filter(el => el.dataset.group === trigger.dataset.group);
    const size = album ? Number(album.dataset.pageSize) : group.length;
    const page = album ? Number(album.dataset.page) : 1;
    const total = album ? Number(album.dataset.total) : size;
    const frames = group.map(el => ({
      src: el.dataset.src, ratio: Number(el.dataset.ratio),
      alt: el.querySelector('img')?.alt || 'Фотография', caption: el.dataset.caption,
    }));
    let position = (page - 1) * size + group.indexOf(trigger);
    const pending = new Map([[page, Promise.resolve(frames)]]);
    let busy = false;
    const reset = gestures(stage, image, get('reset'), total > 1 ? move : null, () => dialog.close());

    // Fetch only adjacent pages in large albums. A failed page can be retried.
    function load(n) {
      if (pending.has(n)) return pending.get(n);
      const url = new URL(album.dataset.endpoint);
      url.searchParams.set('pg', n);
      const request = fetch(url, { signal: controller.signal, cache: 'no-store' }).then(async response => {
        if (!response.ok) throw Error('Страница альбома недоступна');
        const result = await response.json();
        if (result.total !== total || result.page !== n || result.pageSize !== size || !Array.isArray(result.frames)) {
          throw Error('Состав альбома изменился');
        }
        return result.frames;
      });
      pending.set(n, request);
      request.catch(() => pending.delete(n));
      return request;
    }

    function fail(action) {
      retry.hidden = false;
      retry.onclick = () => {
        retry.hidden = true;
        get('close').focus({ preventScroll: true });
        action();
      };
    }

    function show(frame) {
      reset();
      retry.hidden = true;
      image.hidden = false;
      image.alt = frame.alt || 'Фотография';
      image.style.setProperty('--ratio', Number(frame.ratio) || 'auto');
      image.onerror = () => {
        image.hidden = true;
        fail(() => show(frame));
      };
      image.src = frame.src;
      get('count').textContent = (position + 1) + ' / ' + total;
      get('caption').textContent = frame.caption || '';
      const n = Math.floor(position / size) + 1;
      if (position % size >= size - 2 && n * size < total) load(n + 1);
      if (position % size < 2 && n > 1) load(n - 1);
    }

    async function move(step) {
      if (busy || total < 2) return;
      busy = true;
      retry.hidden = true;
      const target = (position + step + total) % total;
      const n = Math.floor(target / size) + 1;
      try {
        get('loading').hidden = n === page;
        const batch = await load(n);
        if (controller.signal.aborted) return;
        const frame = batch[target % size];
        if (!frame?.src) throw Error('Нет фотографии');
        position = target;
        show(frame);
      } catch {
        if (!controller.signal.aborted) fail(() => move(step));
      } finally {
        busy = false;
        get('loading').hidden = true;
      }
    }

    for (const [label, step] of [['prev', -1], ['next', 1]]) {
      const button = get(label);
      if (total < 2) button.remove();
      else button.onclick = () => move(step);
    }
    get('close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      controller.abort();
      pending.clear();
      dialog.remove();
      trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    document.body.append(dialog);
    show(frames[group.indexOf(trigger)]);
    dialog.showModal();
  }

  function gestures(stage, image, resetButton, move, close) {
    let view, start, multi, ignoreClick;
    const clamp = (n, limit) => Math.min(limit, Math.max(-limit, n));
    function paint(x, y, scale) {
      view = { x, y, scale };
      image.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')';
      image.style.cursor = scale > 1 ? 'move' : move ? 'pointer' : 'default';
      resetButton.hidden = scale <= 1;
    }
    function reset() {
      start = null;
      paint(0, 0, 1);
    }
    function gesture(touches) {
      const [a, b = a] = touches;
      return {
        x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      };
    }
    resetButton.onclick = () => {
      reset();
      stage.closest('dialog').querySelector('.viewer-close').focus({ preventScroll: true });
    };
    stage.addEventListener('touchstart', event => {
      multi = event.touches.length > 1;
      ignoreClick = multi || view.scale > 1;
      start = { touch: gesture(event.touches), view };
    }, { passive: true });
    stage.addEventListener('touchmove', event => {
      if (!start || !event.touches.length) return;
      const point = gesture(event.touches);
      const { touch, view: from } = start;
      const dx = point.x - touch.x, dy = point.y - touch.y;
      if (multi || Math.hypot(dx, dy) > 8) {
        ignoreClick = true;
        if (event.cancelable) event.preventDefault();
      }
      if (!touch.distance && from.scale === 1) return;
      const scale = touch.distance ? Math.min(4, Math.max(1, from.scale * point.distance / touch.distance)) : from.scale;
      // Keep the content beneath the pinch midpoint stationary.
      const area = stage.getBoundingClientRect();
      const change = scale / from.scale - 1;
      const x = from.x + dx + change * (from.x + area.left + area.width / 2 - touch.x);
      const y = from.y + dy + change * (from.y + area.top + area.height / 2 - touch.y);
      paint(clamp(x, image.offsetWidth * (scale - 1) / 2), clamp(y, image.offsetHeight * (scale - 1) / 2), scale);
    }, { passive: false });
    stage.addEventListener('touchcancel', () => { start = null; });
    stage.addEventListener('touchend', event => {
      if (!start) return;
      if (event.touches.length) {
        start = { touch: gesture(event.touches), view };
        return;
      }
      const initial = start;
      start = null;
      if (multi || initial.view.scale > 1 || view.scale > 1) return;
      const dx = event.changedTouches[0].clientX - initial.touch.x;
      const dy = event.changedTouches[0].clientY - initial.touch.y;
      if (dy > 75 && dy > Math.abs(dx) * 1.3) close();
      else if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) move?.(dx > 0 ? -1 : 1);
    });
    stage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') ignoreClick = false;
    });
    stage.addEventListener('click', event => {
      if (ignoreClick || view.scale > 1) return;
      if (event.target === stage) return close();
      if (event.target !== image || !move) return;
      const box = image.getBoundingClientRect();
      move(event.clientX < box.left + box.width / 2 ? -1 : 1);
    });
    return reset;
  }
})();
