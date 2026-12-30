import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createLightbox } from '../../src/lightbox.js';

/** @type {import('../../src/lightbox.js').Lightbox[]} */
let instances = [];

/** @param {Parameters<typeof createLightbox>} args */
const make = (...args) => {
  const lightbox = createLightbox(...args);
  instances.push(lightbox);
  return lightbox;
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const $ = (/** @type {string} */ selector) => /** @type {HTMLElement} */ (document.querySelector(selector));
const $$ = (/** @type {string} */ selector) => /** @type {HTMLElement[]} */ ([...document.querySelectorAll(selector)]);
const dialog = () => /** @type {HTMLDialogElement} */ ($('dialog.lightbox'));
const key = (/** @type {string} */ k, init = {}) =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));

/** @param {Element} target @param {string} type @param {PointerEventInit} init */
const pointer = (target, type, init) =>
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: 'touch', ...init }));

const gallery = (/** @type {string} */ id, count = 3) =>
  `<div class="gallery" id="${id}">` +
  Array.from({ length: count }, (_, i) => `<a href="/${id}-${i + 1}.jpg"><img src="/${id}-${i + 1}-thumb.jpg" alt="${id} ${i + 1}"></a>`).join('') +
  '</div>';

beforeEach(() => {
  // happy-dom does not load images: decode() fails for URLs containing
  // "missing" and succeeds otherwise.
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(function () {
    return this.src.includes('missing') ? Promise.reject(new Error('broken')) : Promise.resolve();
  });
});

afterEach(() => {
  for (const lightbox of instances) lightbox.destroy();
  instances = [];
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('style');
  vi.restoreAllMocks();
});

describe('setup', () => {
  test('is safe when nothing matches', () => {
    for (const target of ['.nothing', null, undefined, [], document.querySelectorAll('.nothing')]) {
      const lightbox = make(target);
      expect(lightbox.items).toEqual([]);
      lightbox.open();
      lightbox.open(3);
      lightbox.next();
      lightbox.prev();
      lightbox.close();
      expect(lightbox.isOpen).toBe(false);
      lightbox.destroy();
    }
    expect(dialog()).toBeNull();
  });

  test('creates the dialog on first open, not before', async () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    expect(dialog()).toBeNull();
    lightbox.open();
    expect(dialog()).not.toBeNull();
    expect(dialog().open).toBe(true);
    expect(dialog().getAttribute('aria-label')).toBe('Image viewer');
    lightbox.close();
    lightbox.open(1);
    expect($$('dialog.lightbox')).toHaveLength(1);
  });

  test('accepts a selector, an element, a NodeList or an array', () => {
    document.body.innerHTML = gallery('a') + gallery('b');
    expect(make('.gallery').items).toHaveLength(6);
    expect(make($('#a')).items).toHaveLength(3);
    expect(make(document.querySelectorAll('#b a')).items).toHaveLength(3);
    expect(make([$('#a'), $('#b')]).items).toHaveLength(6);
  });

  test('items is a copy', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    /** @type {HTMLElement[]} */ (lightbox.items).length = 0;
    expect(lightbox.items).toHaveLength(3);
  });

  test('applies className, captionPosition and captionDelay to the dialog', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery', { className: 'dark  big', captionPosition: 'outside', captionDelay: 300 }).open();
    expect(dialog().className).toBe('lightbox dark  big');
    expect(dialog().dataset.captionPosition).toBe('outside');
    expect(dialog().style.getPropertyValue('--lightbox-caption-delay')).toBe('300ms');
  });
});

describe('grouping', () => {
  test('each container is its own gallery', () => {
    document.body.innerHTML = gallery('a', 2) + gallery('b', 4);
    const lightbox = make('.gallery');
    lightbox.open($('#b a'));
    expect($('.lightbox__counter').textContent).toBe('1 / 4');
    lightbox.prev();
    expect($('.lightbox__counter').textContent).toBe('4 / 4');
  });

  test('links passed directly form one gallery', () => {
    document.body.innerHTML = gallery('a', 2) + gallery('b', 2);
    const lightbox = make('.gallery a');
    lightbox.open();
    expect($('.lightbox__counter').textContent).toBe('1 / 4');
  });

  test('data-gallery groups items across containers, or splits them', () => {
    document.body.innerHTML = `
      <div class="g"><a href="/1.jpg" data-gallery="x">1</a><a href="/2.jpg" data-gallery="y">2</a></div>
      <div class="g" data-gallery="x"><a href="/3.jpg">3</a></div>`;
    const lightbox = make('.g');
    /** @type {string[]} */
    const seen = [];
    lightbox.addEventListener('change', (event) => seen.push(event.detail.element.getAttribute('href') || ''));
    lightbox.open(0);
    expect($('.lightbox__counter').textContent).toBe('1 / 2');
    lightbox.next();
    expect(seen).toEqual(['/3.jpg']);
    lightbox.open($('a[data-gallery=y]'));
    expect($('.lightbox__counter').hidden).toBe(true);
    expect($('.lightbox__prev').hidden).toBe(true);
    expect($('.lightbox__next').hidden).toBe(true);
  });

  test('itemSelector picks the items inside containers', () => {
    document.body.innerHTML = `<div class="g"><a href="/1.jpg" class="zoom">1</a><a href="/page">not an image</a></div>`;
    expect(make('.g', { itemSelector: 'a.zoom' }).items).toHaveLength(1);
  });
});

describe('opening and closing', () => {
  test('a click opens the item and prevents navigation', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    const link = $$('#a a')[1];
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(lightbox.isOpen).toBe(true);
    expect($('.lightbox__counter').textContent).toBe('2 / 3');
  });

  test('modified and middle clicks are left to the browser', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
      $('#a a').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(lightbox.isOpen).toBe(false);
  });

  test('emits open and close once, with the detail', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    const open = vi.fn();
    const close = vi.fn();
    lightbox.addEventListener('open', open);
    lightbox.addEventListener('close', close);
    lightbox.open(2);
    lightbox.open(2);
    lightbox.close();
    lightbox.close();
    expect(open).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0].detail).toEqual({ index: 2, total: 3, element: $$('#a a')[2] });
    expect(close.mock.calls[0][0].detail.index).toBe(2);
  });

  test('closing the dialog natively (Esc) runs the same cleanup', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    const close = vi.fn();
    lightbox.addEventListener('close', close);
    lightbox.open();
    dialog().close();
    expect(lightbox.isOpen).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.overflow).toBe('');
  });

  test('focus returns to the link that opened it', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery');
    const link = $$('#a a')[1];
    link.click();
    $('.lightbox__close').focus();
    $('.lightbox__close').click();
    expect(document.activeElement).toBe(link);
  });

  test('focus returns to what was focused when opened from code', () => {
    document.body.innerHTML = gallery('a') + '<button id="show">Show</button>';
    const lightbox = make('.gallery');
    $('#show').focus();
    lightbox.open();
    lightbox.close();
    expect(document.activeElement).toBe($('#show'));
  });

  test('locks page scroll while open and restores inline styles', () => {
    document.body.innerHTML = gallery('a');
    document.documentElement.style.overflow = 'clip';
    const lightbox = make('.gallery');
    lightbox.open();
    expect(document.documentElement.style.overflow).toBe('hidden');
    lightbox.close();
    expect(document.documentElement.style.overflow).toBe('clip');
  });

  test('a click on the backdrop closes; a click on the image does not', async () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    lightbox.open();
    await flush();
    $('.lightbox__image').click();
    $('.lightbox__counter').click();
    expect(lightbox.isOpen).toBe(true);
    $('.lightbox__figure').click();
    expect(lightbox.isOpen).toBe(false);
    lightbox.open();
    dialog().click();
    expect(lightbox.isOpen).toBe(false);
  });

  test('closeOnBackdropClick: false keeps it open', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery', { closeOnBackdropClick: false });
    lightbox.open();
    dialog().click();
    expect(lightbox.isOpen).toBe(true);
  });

  test('opening another gallery while open switches to it', () => {
    document.body.innerHTML = gallery('a', 2) + gallery('b', 3);
    const lightbox = make('.gallery');
    const change = vi.fn();
    lightbox.addEventListener('change', change);
    lightbox.open(0);
    lightbox.open($$('#b a')[0]);
    expect(change).toHaveBeenCalledTimes(1);
    expect($('.lightbox__counter').textContent).toBe('1 / 3');
  });
});

describe('navigation', () => {
  test('next and prev loop by default and emit change', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    /** @type {number[]} */
    const seen = [];
    lightbox.addEventListener('change', (event) => seen.push(event.detail.index));
    lightbox.open();
    lightbox.prev();
    lightbox.next();
    lightbox.next();
    expect(seen).toEqual([2, 0, 1]);
  });

  test('loop: false stops at the ends and marks the buttons', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery', { loop: false });
    const change = vi.fn();
    lightbox.addEventListener('change', change);
    lightbox.open();
    expect($('.lightbox__prev').getAttribute('aria-disabled')).toBe('true');
    lightbox.prev();
    expect(change).not.toHaveBeenCalled();
    $('.lightbox__next').click();
    $('.lightbox__next').click();
    expect($('.lightbox__next').getAttribute('aria-disabled')).toBe('true');
    expect($('.lightbox__prev').getAttribute('aria-disabled')).toBe('false');
    lightbox.next();
    expect(change).toHaveBeenCalledTimes(2);
  });

  test('arrow keys, Home and End', () => {
    document.body.innerHTML = gallery('a', 5);
    const lightbox = make('.gallery');
    lightbox.open(2);
    const counter = $('.lightbox__counter');
    key('ArrowRight');
    expect(counter.textContent).toBe('4 / 5');
    key('ArrowLeft');
    key('ArrowLeft');
    expect(counter.textContent).toBe('2 / 5');
    key('End');
    expect(counter.textContent).toBe('5 / 5');
    key('Home');
    expect(counter.textContent).toBe('1 / 5');
    key('ArrowLeft', { altKey: true });
    expect(counter.textContent).toBe('1 / 5');
    lightbox.close();
    key('ArrowRight');
    expect(lightbox.isOpen).toBe(false);
  });

  test('next and prev do nothing while closed', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    lightbox.next();
    expect(lightbox.isOpen).toBe(false);
  });
});

describe('swipe', () => {
  /** @param {number} distance @param {PointerEventInit} [init] */
  const swipe = (distance, init = {}) => {
    const d = dialog();
    pointer(d, 'pointerdown', { clientX: 300, clientY: 200, ...init });
    pointer(d, 'pointermove', { clientX: 300 + distance / 2, clientY: 200, ...init });
    pointer(d, 'pointermove', { clientX: 300 + distance, clientY: 205, ...init });
    pointer(d, 'pointerup', { clientX: 300 + distance, clientY: 205, ...init });
    d.click(); // the click a browser may send after the gesture
  };

  test('a left swipe goes to the next image without closing', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    lightbox.open();
    swipe(-120);
    expect(lightbox.isOpen).toBe(true);
    expect($('.lightbox__counter').textContent).toBe('2 / 3');
    swipe(120);
    expect($('.lightbox__counter').textContent).toBe('1 / 3');
    expect($('.lightbox__figure').style.translate).toBe('');
    expect(dialog().hasAttribute('data-dragging')).toBe(false);
  });

  test('a short drag neither navigates nor closes', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery', { swipeThreshold: 80 });
    lightbox.open();
    swipe(-60);
    expect(lightbox.isOpen).toBe(true);
    expect($('.lightbox__counter').textContent).toBe('1 / 3');
  });

  test('the image follows the finger', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery').open();
    pointer(dialog(), 'pointerdown', { clientX: 300, clientY: 200 });
    pointer(dialog(), 'pointermove', { clientX: 260, clientY: 200 });
    expect($('.lightbox__figure').style.translate).toBe('-40px');
    expect(dialog().hasAttribute('data-dragging')).toBe(true);
    pointer(dialog(), 'pointercancel', {});
    expect($('.lightbox__figure').style.translate).toBe('');
  });

  test('mouse drags, vertical moves and pinches are not swipes', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    lightbox.open();
    const counter = $('.lightbox__counter');
    const d = dialog();
    swipe(-120, { pointerType: 'mouse' });
    expect(lightbox.isOpen).toBe(false);
    lightbox.open();

    pointer(d, 'pointerdown', { clientX: 300, clientY: 100 });
    pointer(d, 'pointermove', { clientX: 240, clientY: 300 });
    pointer(d, 'pointerup', { clientX: 240, clientY: 300 });
    expect(counter.textContent).toBe('1 / 3');

    pointer(d, 'pointerdown', { clientX: 300, clientY: 200 });
    pointer(d, 'pointerdown', { clientX: 500, clientY: 200, pointerId: 8, isPrimary: false });
    pointer(d, 'pointermove', { clientX: 100, clientY: 200 });
    pointer(d, 'pointerup', { clientX: 100, clientY: 200 });
    expect(counter.textContent).toBe('1 / 3');
  });
});

describe('content', () => {
  test('the big image uses href, data-srcset, data-sizes and the thumbnail alt', async () => {
    document.body.innerHTML = `<div class="g">
      <a href="/full.jpg" data-srcset="/cdn-cgi/image/width=800,quality=80/full.jpg 800w, /cdn-cgi/image/width=1600/full.jpg 1600w" data-sizes="90vw"><img src="/t.jpg" alt="A lake"></a>
      <a href="/two.jpg" data-alt="A mountain">Second photo</a></div>`;
    const lightbox = make('.g');
    lightbox.open();
    await flush();
    const image = /** @type {HTMLImageElement} */ ($('.lightbox__image'));
    expect(image.getAttribute('src')).toBe('/full.jpg');
    expect(image.getAttribute('srcset')).toBe('/cdn-cgi/image/width=800,quality=80/full.jpg 800w, /cdn-cgi/image/width=1600/full.jpg 1600w');
    expect(image.getAttribute('sizes')).toBe('90vw');
    expect(image.alt).toBe('A lake');
    expect(image.draggable).toBe(false);
    lightbox.next();
    await flush();
    expect(/** @type {HTMLImageElement} */ ($('.lightbox__image')).alt).toBe('A mountain');
    expect($$('.lightbox__image')).toHaveLength(1);
  });

  test('goes from loading to ready', async () => {
    document.body.innerHTML = gallery('a');
    make('.gallery').open();
    expect(dialog().dataset.state).toBe('loading');
    expect($('.lightbox__image')).toBeNull();
    await flush();
    expect(dialog().dataset.state).toBe('ready');
    expect($('.lightbox__image')).not.toBeNull();
  });

  test('a late load for an image no longer shown is ignored', async () => {
    document.body.innerHTML = gallery('a');
    /** @type {Record<string, () => void>} */
    const pending = {};
    vi.mocked(HTMLImageElement.prototype.decode).mockImplementation(function () {
      return new Promise((resolve) => (pending[new URL(this.src).pathname] = () => resolve()));
    });
    const lightbox = make('.gallery', { preload: 0 });
    lightbox.open(0);
    lightbox.next();
    pending['/a-2.jpg']();
    await flush();
    pending['/a-1.jpg']();
    await flush();
    expect($('.lightbox__image').getAttribute('src')).toBe('/a-2.jpg');
    expect($$('.lightbox__image')).toHaveLength(1);
  });

  test('a broken image shows the error state and emits error', async () => {
    document.body.innerHTML = `<div class="g"><a href="/missing.jpg"><img alt="x"></a><a href="/ok.jpg"><img alt="y"></a></div>`;
    const lightbox = make('.g', { labels: { error: 'Could not load.' } });
    const error = vi.fn();
    lightbox.addEventListener('error', error);
    lightbox.open();
    await flush();
    expect(dialog().dataset.state).toBe('error');
    expect($('.lightbox__error').textContent).toBe('Could not load.');
    expect($('.lightbox__status').textContent).toBe('Could not load.');
    expect(error).toHaveBeenCalledTimes(1);
    lightbox.next();
    await flush();
    expect(dialog().dataset.state).toBe('ready');
  });

  test('an image that cannot be decoded but has loaded is still shown', async () => {
    document.body.innerHTML = gallery('a');
    vi.mocked(HTMLImageElement.prototype.decode).mockRejectedValue(new Error('no decode'));
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800);
    make('.gallery').open();
    await flush();
    expect(dialog().dataset.state).toBe('ready');
  });

  test('preloads neighbours once the image is ready', async () => {
    document.body.innerHTML = gallery('a', 6);
    /** @type {string[]} */
    const requested = [];
    const descriptor = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'));
    vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (value) {
      requested.push(value);
      descriptor.set?.call(this, value);
    });
    const lightbox = make('.gallery', { preload: 2 });
    lightbox.open(0);
    expect(requested).toEqual(['/a-1.jpg']);
    await flush();
    expect(requested.sort()).toEqual(['/a-1.jpg', '/a-2.jpg', '/a-3.jpg', '/a-5.jpg', '/a-6.jpg']);
    lightbox.close();

    requested.length = 0;
    const plain = make('#a', { preload: false });
    plain.open(0);
    await flush();
    expect(requested).toEqual(['/a-1.jpg']);
  });

  test('announces the position and the alt text', () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery', { labels: { status: 'Bild {index} von {total}', counter: '{index}/{total}' } });
    lightbox.open(1);
    expect($('.lightbox__status').textContent).toBe('Bild 2 von 3. a 2');
    expect($('.lightbox__status').getAttribute('aria-live')).toBe('polite');
    expect($('.lightbox__counter').textContent).toBe('2/3');
    expect($('.lightbox__counter').getAttribute('aria-hidden')).toBe('true');
  });

  test('counter: false hides the counter', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery', { counter: false }).open();
    expect($('.lightbox__counter').hidden).toBe(true);
  });
});

describe('captions', () => {
  const html = `<div class="g">
    <figure><a href="/1.jpg" title="Link title" data-caption="  Data caption  "><img alt="Alt text" title="Image title"></a><figcaption>Figure caption</figcaption></figure>
    <figure><a href="/2.jpg"><img alt="Alt only"></a><figcaption> Second figure </figcaption></figure>
    <a href="/3.jpg"><img alt="Third alt"></a>
    <a href="/4.jpg"><img alt=""></a>
  </div>`;

  /** @param {import('../../src/lightbox.js').LightboxOptions} options */
  const captionsFor = (options) => {
    document.body.innerHTML = html;
    const lightbox = make('.g', options);
    /** @type {(string | null)[]} */
    const texts = [];
    lightbox.open(0);
    for (let i = 0; i < 4; i++) {
      const caption = $('.lightbox__caption');
      texts.push(caption.hidden ? null : caption.textContent);
      lightbox.next();
    }
    lightbox.destroy();
    return texts;
  };

  test('auto: data-caption, then figcaption, then alt', () => {
    expect(captionsFor({})).toEqual(['Data caption', 'Second figure', 'Third alt', null]);
  });

  test('figcaption', () => {
    expect(captionsFor({ captionsData: 'figcaption' })).toEqual(['Figure caption', 'Second figure', null, null]);
  });

  test('alt', () => {
    expect(captionsFor({ captionsData: 'alt' })).toEqual(['Alt text', 'Alt only', 'Third alt', null]);
  });

  test('title: the link first, then the image', () => {
    expect(captionsFor({ captionsData: 'title' })).toEqual(['Link title', null, null, null]);
    document.body.innerHTML = '<a class="x" href="/1.jpg"><img title="Image title"></a>';
    make('a.x', { captionsData: 'title' }).open();
    expect($('.lightbox__caption').textContent).toBe('Image title');
  });

  test('data-caption', () => {
    expect(captionsFor({ captionsData: 'data-caption' })).toEqual(['Data caption', null, null, null]);
  });

  test('captions: false', () => {
    expect(captionsFor({ captions: false })).toEqual([null, null, null, null]);
  });

  test('captions are text, never HTML', () => {
    document.body.innerHTML = `<a class="x" href="/1.jpg" data-caption="<img src=x onerror=alert(1)>">x</a>`;
    make('a.x').open();
    expect($('.lightbox__caption').textContent).toBe('<img src=x onerror=alert(1)>');
    expect($('.lightbox__caption').children).toHaveLength(0);
  });
});

describe('icons and labels', () => {
  const iconOf = (/** @type {string} */ name) => $(`.lightbox__${name} .lightbox__icon`);

  test('built-in icons are inline SVG, hidden from assistive technology', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery').open();
    for (const name of ['close', 'prev', 'next']) {
      const button = $(`.lightbox__${name}`);
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(iconOf(name).getAttribute('aria-hidden')).toBe('true');
      expect(iconOf(name).querySelector('svg')?.getAttribute('stroke')).toBe('currentColor');
    }
    expect($('.lightbox__close').getAttribute('aria-label')).toBe('Close');
    expect($('.lightbox__prev').getAttribute('aria-label')).toBe('Previous image');
    expect($('.lightbox__next').getAttribute('aria-label')).toBe('Next image');
  });

  test('labels can be translated', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery', { labels: { dialog: 'Bildbetrachter', close: 'Schließen', prev: 'Zurück', next: 'Weiter' } }).open();
    expect(dialog().getAttribute('aria-label')).toBe('Bildbetrachter');
    expect($('.lightbox__close').getAttribute('aria-label')).toBe('Schließen');
    expect($('.lightbox__prev').getAttribute('aria-label')).toBe('Zurück');
    expect($('.lightbox__next').getAttribute('aria-label')).toBe('Weiter');
  });

  test('templates inside the gallery win over the defaults', () => {
    document.body.innerHTML = `<div class="g"><a href="/1.jpg">1</a>
      <template data-lightbox-icon="close"><svg class="mine"></svg></template></div>`;
    make('.g').open();
    expect(iconOf('close').querySelector('svg.mine')).not.toBeNull();
    expect(iconOf('next').querySelector('svg.mine')).toBeNull();
    expect($$('template')).toHaveLength(1);
  });

  test('a template next to the gallery, or in body, applies; one inside another gallery does not', () => {
    document.body.innerHTML = `
      <template data-lightbox-icon="next"><svg class="site"></svg></template>
      <section>
        <div class="one"><a href="/1.jpg">1</a><template data-lightbox-icon="close"><svg class="other"></svg></template></div>
        <div class="two"><a href="/2.jpg">2</a></div>
        <template data-lightbox-icon="prev"><svg class="sibling"></svg></template>
      </section>`;
    make('.two').open();
    expect(iconOf('next').querySelector('svg.site')).not.toBeNull();
    expect(iconOf('prev').querySelector('svg.sibling')).not.toBeNull();
    expect(iconOf('close').querySelector('svg.other')).toBeNull();
  });

  test('templates are found for links passed directly', () => {
    document.body.innerHTML = `<div><a class="x" href="/1.jpg">1</a><template data-lightbox-icon="close"><b class="mine">x</b></template></div>`;
    make('a.x').open();
    expect(iconOf('close').querySelector('b.mine')).not.toBeNull();
  });

  test('the icons option takes strings, nodes and templates, and wins over templates', () => {
    document.body.innerHTML = `<div class="g"><a href="/1.jpg">1</a>
      <template data-lightbox-icon="close"><svg class="template"></svg></template></div>`;
    const node = document.createElement('i');
    node.className = 'node';
    const template = document.createElement('template');
    template.innerHTML = '<svg class="from-template"></svg>';
    make('.g', { icons: { close: '<svg class="string"></svg>', prev: node, next: template } }).open();
    expect(iconOf('close').querySelector('svg.string')).not.toBeNull();
    expect(iconOf('prev').querySelector('i.node')).not.toBe(node);
    expect(iconOf('prev').querySelector('i.node')).not.toBeNull();
    expect(iconOf('next').querySelector('svg.from-template')).not.toBeNull();
  });
});

describe('destroy', () => {
  test('removes the dialog and every listener', async () => {
    document.body.innerHTML = gallery('a');
    const lightbox = make('.gallery');
    const close = vi.fn();
    lightbox.addEventListener('close', close);
    lightbox.open();
    lightbox.destroy();
    expect(close).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
    expect(lightbox.items).toEqual([]);

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    $('#a a').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    lightbox.open($('#a a'));
    lightbox.open(0);
    key('ArrowRight');
    expect(lightbox.isOpen).toBe(false);
    expect(dialog()).toBeNull();
    lightbox.destroy();
  });

  test('a new instance after destroy works (client-side navigation)', () => {
    document.body.innerHTML = gallery('a');
    make('.gallery').destroy();
    document.body.innerHTML = gallery('b');
    const lightbox = make('.gallery');
    $('#b a').click();
    expect(lightbox.isOpen).toBe(true);
    expect($$('dialog.lightbox')).toHaveLength(1);
  });
});
