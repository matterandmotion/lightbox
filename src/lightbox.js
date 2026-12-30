// @matterandmotion/lightbox: a small, accessible lightbox built on the native
// <dialog> element. MIT License. Copyright (c) Matter and Motion.
// Plain ESM with JSDoc types (see lightbox.d.ts); no build step.

/**
 * @typedef {import('./lightbox.js').Lightbox} Lightbox
 * @typedef {import('./lightbox.js').LightboxOptions} LightboxOptions
 * @typedef {import('./lightbox.js').LightboxLabels} LightboxLabels
 * @typedef {import('./lightbox.js').LightboxTarget} LightboxTarget
 */

/** @param {string} d */
const svg = (d) =>
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="' +
  d +
  '"/></svg>';

const ICONS = {
  close: svg('M6 6l12 12M18 6 6 18'),
  prev: svg('m15 18-6-6 6-6'),
  next: svg('m9 18 6-6-6-6'),
};

/** @type {Required<LightboxLabels>} */
const LABELS = {
  dialog: 'Image viewer',
  close: 'Close',
  prev: 'Previous image',
  next: 'Next image',
  counter: '{index} / {total}',
  status: 'Image {index} of {total}',
  error: 'This image could not be loaded.',
};

/**
 * @param {LightboxTarget} target
 * @param {LightboxOptions} [options]
 * @returns {Lightbox}
 */
export function createLightbox(target, options = {}) {
  const {
    itemSelector = 'a[href]',
    captions = true,
    captionsData = 'auto',
    captionPosition = 'bottom',
    captionDelay = 0,
    className = '',
    counter: showCounter = true,
    loop = true,
    preload = 1,
    closeOnBackdropClick = true,
    swipeThreshold = 50,
    icons = {},
  } = options;
  const labels = { ...LABELS, ...options.labels };
  const api = new EventTarget();

  /** @type {Element[]} */
  const roots =
    typeof target == 'string'
      ? [...document.querySelectorAll(target)]
      : target instanceof Element
        ? [target]
        : Array.from(target || []);

  /** @type {HTMLElement[]} */
  const all = [];
  /** Each item's gallery. @type {Map<Element, HTMLElement[]>} */
  const galleries = new Map();
  /** @type {Map<unknown, HTMLElement[]>} */
  const groups = new Map();
  // Items passed directly (not found inside a container) share one gallery.
  const loose = {};

  for (const root of roots) {
    const isItem = root.matches(itemSelector);
    for (const item of isItem ? [root] : root.querySelectorAll(itemSelector)) {
      const el = /** @type {HTMLElement} */ (item);
      if (galleries.has(el)) continue;
      const tagged = el.closest('[data-gallery]');
      const key = tagged ? tagged.getAttribute('data-gallery') : isItem ? loose : root;
      const list = groups.get(key) || [];
      groups.set(key, list);
      list.push(el);
      all.push(el);
      galleries.set(el, list);
      el.addEventListener('click', onItemClick);
    }
  }

  // Built on first open, so pages without a gallery get no extra nodes.
  /** @type {HTMLDialogElement | undefined} */
  let dialog;
  /** @type {HTMLElement} */
  let figure;
  /** @type {HTMLElement} */
  let frame;
  /** @type {HTMLElement} */
  let caption;
  /** @type {HTMLElement} */
  let counter;
  /** @type {HTMLElement} */
  let status;
  /** @type {HTMLButtonElement} */
  let prevButton;
  /** @type {HTMLButtonElement} */
  let nextButton;

  /** The open gallery. @type {HTMLElement[]} */
  let list = [];
  let index = -1;
  let isOpen = false;
  // Bumped on every image change and on close, so a late load is ignored.
  let token = 0;
  /** @type {HTMLElement | null} */
  let returnFocus = null;
  /** Images loaded or preloaded while open. @type {Map<HTMLElement, HTMLImageElement>} */
  const cache = new Map();
  /** @type {string[]} */
  let savedStyle = [];

  /** @type {number | null} */
  let pointer = null;
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dy = 0;
  // Set once a touch moves far enough to be a swipe: the click that may follow
  // must not close the dialog.
  let swiped = false;

  function build() {
    const d = document.createElement('dialog');
    d.className = ('lightbox ' + className).trim();
    d.setAttribute('aria-label', labels.dialog);
    d.dataset.captionPosition = captionPosition;
    if (captionDelay) d.style.setProperty('--lightbox-caption-delay', captionDelay + 'ms');
    d.innerHTML =
      '<figure class="lightbox__figure"><div class="lightbox__frame"><figcaption class="lightbox__caption"></figcaption></div></figure>' +
      '<div class="lightbox__loader" aria-hidden="true"></div><p class="lightbox__error"></p>' +
      '<p class="lightbox__counter" aria-hidden="true"></p>' +
      '<p class="lightbox__status" aria-live="polite" aria-atomic="true"></p>';
    /** @param {string} name */
    const part = (name) => /** @type {HTMLElement} */ (d.querySelector('.lightbox__' + name));
    figure = part('figure');
    frame = part('frame');
    caption = part('caption');
    counter = part('counter');
    status = part('status');
    part('error').textContent = labels.error;

    /**
     * @param {'close' | 'prev' | 'next'} name
     * @param {() => void} action
     */
    const button = (name, action) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lightbox__button lightbox__' + name;
      b.setAttribute('aria-label', labels[name]);
      const icon = document.createElement('span');
      icon.className = 'lightbox__icon';
      icon.setAttribute('aria-hidden', 'true');
      const source = icons[name] ?? findTemplate(name) ?? ICONS[name];
      if (typeof source == 'string') icon.innerHTML = source;
      else icon.append(source instanceof HTMLTemplateElement ? source.content.cloneNode(true) : source.cloneNode(true));
      b.append(icon);
      b.addEventListener('click', action);
      d.append(b);
      return b;
    };
    button('close', close).autofocus = true;
    prevButton = button('prev', prev);
    nextButton = button('next', next);

    // Ignore a queued "close" from before a reopen in the same task.
    d.addEventListener('close', () => isOpen && !d.open && finish());
    d.addEventListener('click', onDialogClick);
    d.addEventListener('pointerdown', onPointerDown);
    d.addEventListener('pointermove', onPointerMove);
    d.addEventListener('pointerup', onPointerEnd);
    d.addEventListener('pointercancel', onPointerEnd);
    document.body.append(d);
    return (dialog = d);
  }

  // A template inside the gallery, or a direct child of one of its ancestors:
  // next to the gallery, or in <body> for the whole site. Templates inside
  // another gallery are that gallery's own.
  /** @param {string} name */
  function findTemplate(name) {
    const selector = `template[data-lightbox-icon="${name}"]`;
    const seen = new Set();
    for (const root of roots) {
      let found = root.querySelector(selector);
      for (let el = root.parentElement; !found && el && !seen.has(el); el = el.parentElement) {
        seen.add(el);
        found = el.querySelector(':scope > ' + selector);
      }
      if (found) return found;
    }
  }

  /** @param {number | Element} [target] */
  function open(target = 0) {
    start(typeof target == 'number' ? all[target] : target, document.activeElement);
  }

  /**
   * @param {Element | undefined} el
   * @param {Element | null} focusAfter
   */
  function start(el, focusAfter) {
    const gallery = el && galleries.get(el);
    if (!el || !gallery) return;
    const d = dialog || build();
    const i = gallery.indexOf(/** @type {HTMLElement} */ (el));
    if (list != gallery) index = -1;
    list = gallery;
    if (isOpen) return go(i);
    returnFocus = /** @type {HTMLElement | null} */ (focusAfter);
    lockScroll();
    d.showModal();
    isOpen = true;
    // On the document, so the keys work wherever focus is.
    document.addEventListener('keydown', onKeyDown);
    show(i);
    emit('open');
  }

  function close() {
    if (!isOpen) return;
    dialog?.close();
    // Browsers fire "close" later; an engine that fires it during close() has
    // already run finish().
    if (isOpen) finish();
  }

  // Runs once per close, whether close() was called or the browser closed the
  // dialog (Esc).
  function finish() {
    isOpen = false;
    token++;
    cache.clear();
    document.removeEventListener('keydown', onKeyDown);
    unlockScroll();
    if (returnFocus?.isConnected) returnFocus.focus();
    returnFocus = null;
    emit('close');
  }

  /** @param {number} i */
  function go(i) {
    if (!isOpen) return;
    const n = list.length;
    i = loop ? ((i % n) + n) % n : Math.max(0, Math.min(i, n - 1));
    if (i == index) return;
    show(i);
    emit('change');
  }

  function next() {
    go(index + 1);
  }

  function prev() {
    go(index - 1);
  }

  /** @param {number} i */
  function show(i) {
    const d = /** @type {HTMLDialogElement} */ (dialog);
    const n = list.length;
    const el = list[i];
    /** @param {string} text */
    const fill = (text) => text.replaceAll('{index}', String(i + 1)).replaceAll('{total}', String(n));
    index = i;
    counter.textContent = fill(labels.counter);
    counter.hidden = !showCounter || n < 2;
    prevButton.hidden = nextButton.hidden = n < 2;
    // aria-disabled rather than disabled, so a focused button keeps focus.
    prevButton.setAttribute('aria-disabled', String(!loop && i == 0));
    nextButton.setAttribute('aria-disabled', String(!loop && i == n - 1));
    const text = captions ? captionOf(el) : '';
    caption.textContent = text;
    caption.hidden = !text;

    frame.querySelector('img')?.remove();
    d.dataset.state = 'loading';
    const image = load(el);
    status.textContent = [n > 1 && fill(labels.status), image.alt].filter(Boolean).join('. ');
    const current = ++token;
    const ready = () => {
      if (current != token) return;
      frame.prepend(image);
      d.dataset.state = 'ready';
      for (let k = 1; k <= +preload; k++) {
        for (const j of [i + k, i - k]) {
          const neighbour = list[loop ? ((j % n) + n) % n : j];
          if (neighbour) load(neighbour);
        }
      }
    };
    image.decode().then(ready, () => {
      // Some engines refuse to decode() images they can display (some SVGs).
      if (image.naturalWidth) return ready();
      if (current != token) return;
      cache.delete(el);
      d.dataset.state = 'error';
      status.textContent = labels.error;
      emit('error');
    });
  }

  /** @param {HTMLElement} el */
  function load(el) {
    let image = cache.get(el);
    if (!image) {
      image = new Image();
      image.className = 'lightbox__image';
      image.draggable = false;
      image.alt = el.dataset.alt ?? el.querySelector('img')?.alt ?? '';
      const { srcset, sizes } = el.dataset;
      if (sizes) image.sizes = sizes;
      if (srcset) image.srcset = srcset;
      image.src = el.getAttribute('href') || '';
      cache.set(el, image);
    }
    return image;
  }

  /** @param {HTMLElement} el */
  function captionOf(el) {
    const thumb = el.querySelector('img');
    /** @param {string} name */
    const attr = (name) => el.getAttribute(name) || thumb?.getAttribute(name);
    const figcaption = () => el.closest('figure')?.querySelector('figcaption')?.textContent;
    const text =
      captionsData == 'figcaption'
        ? figcaption()
        : captionsData == 'auto'
          ? attr('data-caption') || figcaption() || attr('alt')
          : attr(captionsData);
    return (text || '').trim();
  }

  // Hides the page's scrollbar while open. If it takes up space, its gutter
  // stays reserved so the page does not shift.
  function lockScroll() {
    const root = document.documentElement;
    const style = root.style;
    savedStyle = [style.overflow, style.scrollbarGutter];
    if (innerWidth > root.clientWidth) style.scrollbarGutter = 'stable';
    style.overflow = 'hidden';
  }

  function unlockScroll() {
    const style = document.documentElement.style;
    [style.overflow, style.scrollbarGutter] = savedStyle;
  }

  const rtl = () => !!dialog && getComputedStyle(dialog).direction == 'rtl';

  /** @param {MouseEvent} event */
  function onItemClick(event) {
    // Let modified clicks open the image in a new tab or window.
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    const el = /** @type {HTMLElement} */ (event.currentTarget);
    start(el, el);
  }

  /** @param {KeyboardEvent} event */
  function onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const key = event.key;
    const action =
      key == 'ArrowRight' || key == 'ArrowLeft'
        ? (key == 'ArrowRight') != rtl()
          ? next
          : prev
        : key == 'Home'
          ? () => go(0)
          : key == 'End'
            ? () => go(list.length - 1)
            : null;
    if (!action) return;
    event.preventDefault();
    action();
  }

  /** @param {MouseEvent} event */
  function onDialogClick(event) {
    if (swiped) {
      swiped = false;
      return;
    }
    if (closeOnBackdropClick && (event.target == dialog || event.target == figure)) close();
  }

  /** @param {PointerEvent} event */
  function onPointerDown(event) {
    swiped = false;
    // A second finger (a pinch) cancels the swipe; mice use the buttons.
    if (!event.isPrimary || event.pointerType == 'mouse') return endSwipe(false);
    pointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    dx = dy = 0;
  }

  /** @param {PointerEvent} event */
  function onPointerMove(event) {
    if (event.pointerId !== pointer) return;
    dx = event.clientX - startX;
    dy = event.clientY - startY;
    if (Math.abs(dx) > 10 && dialog) {
      swiped = true;
      dialog.dataset.dragging = '';
      figure.style.translate = dx + 'px';
    }
  }

  /** @param {PointerEvent} event */
  function onPointerEnd(event) {
    if (event.pointerId !== pointer) return;
    endSwipe(event.type == 'pointerup' && Math.abs(dx) > swipeThreshold && Math.abs(dx) > Math.abs(dy));
  }

  /** @param {boolean} commit */
  function endSwipe(commit) {
    pointer = null;
    if (!dialog) return;
    if (commit) {
      if (dx < 0 != rtl()) next();
      else prev();
      // Drop the drag offset before transitions come back, so the new image
      // does not slide in from the old one's position.
      figure.style.translate = '';
      void figure.offsetWidth;
    }
    delete dialog.dataset.dragging;
    figure.style.translate = '';
  }

  /** @param {string} type */
  function emit(type) {
    api.dispatchEvent(new CustomEvent(type, { detail: { index, total: list.length, element: list[index] } }));
  }

  function destroy() {
    close();
    for (const el of all) el.removeEventListener('click', onItemClick);
    dialog?.remove();
    dialog = undefined;
    all.length = 0;
    galleries.clear();
    list = [];
  }

  return /** @type {Lightbox} */ (
    Object.defineProperties(api, {
      open: { value: open },
      close: { value: close },
      next: { value: next },
      prev: { value: prev },
      destroy: { value: destroy },
      items: { get: () => [...all] },
      isOpen: { get: () => isOpen },
    })
  );
}
