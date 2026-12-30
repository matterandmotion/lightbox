// Compile-time checks of the published types (run by `npm run typecheck`).
import { createLightbox, type Lightbox, type LightboxEvent } from '../src/lightbox.js';

const lightbox: Lightbox = createLightbox('.gallery', {
  captionsData: 'figcaption',
  captionPosition: 'outside',
  captionDelay: 200,
  icons: { close: '<svg></svg>', next: document.createElement('span') },
  labels: { status: 'Bild {index} von {total}' },
  preload: 2,
});
createLightbox(document.querySelectorAll('a'));
createLightbox([document.body]);
createLightbox(null);
createLightbox('.gallery', { captionsData: 'data-title' });

lightbox.open();
lightbox.open(2);
lightbox.open(document.body);
lightbox.next();
lightbox.prev();
lightbox.close();
lightbox.destroy();

lightbox.addEventListener('change', (event) => {
  const index: number = event.detail.index;
  const element: HTMLElement = event.detail.element;
  void index;
  void element;
});
lightbox.addEventListener('open', (event: LightboxEvent) => void event.detail.total);

const open: boolean = lightbox.isOpen;
const first: HTMLElement | undefined = lightbox.items[0];
void open;
void first;

// @ts-expect-error captionPosition is a closed set
createLightbox('.gallery', { captionPosition: 'left' });
// @ts-expect-error open takes a number or an element
lightbox.open('first');
// @ts-expect-error items is read-only
lightbox.items.push(document.body);
