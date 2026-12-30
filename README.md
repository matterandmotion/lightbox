# @matterandmotion/lightbox

A small, accessible image lightbox built on the native `<dialog>` element.

- **Native dialog.** `showModal()` provides focus trapping, Esc to close, an inert page behind it
  and the top layer, so there are no z-index fights. Focus goes back to the link that opened it.
- **Custom icons with no script tweaks.** Put your close, previous and next icons in the page as
  `<template data-lightbox-icon>` elements, or pass them as an option.
- **Styled with CSS custom properties**, plus a `className` option for the dialog.
- **Galleries** grouped by container or `data-gallery`, with buttons, arrow keys and touch swipes,
  an optional counter, looping, preloading of neighbouring images, and loading and error states.
- **Responsive images:** `data-srcset` and `data-sizes` on the link are used for the large image.
- **Accessible:** real buttons with translatable labels, live announcements, visible focus, and
  `prefers-reduced-motion` support.
- **Small, no dependencies, no build step:** plain ES modules, about 2.9 KB of JavaScript and 1.6 KB
  of CSS, minified and gzipped.

## Install

The package is not on npm yet. Until it is, install it from a commit on GitHub:

```sh
npm install github:matterandmotion/lightbox#<commit-sha>
# or
pnpm add github:matterandmotion/lightbox#<commit-sha>
```

This works because the repository holds the files that get shipped (`src/`); nothing has to be built.

Once it is published:

```sh
npm install @matterandmotion/lightbox
```

## Usage

Link each thumbnail to its full-size image. Without JavaScript the links still open the images.

```html
<div class="gallery">
  <figure>
    <a href="/photos/photo-1.jpg"><img src="/photos/photo-1-thumb.jpg" alt="A harbour at dawn" /></a>
    <figcaption>The harbour at dawn</figcaption>
  </figure>
  <figure>
    <a href="/photos/photo-2.jpg"><img src="/photos/photo-2-thumb.jpg" alt="Boats at the pier" /></a>
    <figcaption>Boats at the pier</figcaption>
  </figure>
</div>
```

```js
import { createLightbox } from '@matterandmotion/lightbox';
import '@matterandmotion/lightbox/lightbox.css';

const lightbox = createLightbox('.gallery');
```

`createLightbox` is safe to call on pages with no matching elements. It adds no nodes until the
first image opens. Ctrl, Cmd, Shift and middle clicks are left to the browser, so people can still
open an image in a new tab.

### Astro

A component renders the markup on the server, and a small client script turns it into a lightbox.

```astro
---
// src/components/Gallery.astro
import type { LightboxOptions } from '@matterandmotion/lightbox';
import '@matterandmotion/lightbox/lightbox.css';

interface Image {
  src: string; // full-size image
  thumb: string;
  alt: string;
  caption?: string;
  srcset?: string;
}

interface Props {
  images: Image[];
  options?: LightboxOptions;
}

const { images, options = {} } = Astro.props;
---

<div class="gallery" data-lightbox={JSON.stringify(options)}>
  {
    images.map((image) => (
      <figure>
        <a href={image.src} data-srcset={image.srcset} data-sizes="100vw">
          <img src={image.thumb} alt={image.alt} loading="lazy" decoding="async" />
        </a>
        {image.caption && <figcaption>{image.caption}</figcaption>}
      </figure>
    ))
  }
</div>

<script>
  import { createLightbox } from '@matterandmotion/lightbox';

  // Astro runs this once per page, however many galleries the page has.
  for (const el of document.querySelectorAll<HTMLElement>('[data-lightbox]')) {
    createLightbox(el, JSON.parse(el.dataset.lightbox || '{}'));
  }
</script>
```

```astro
<Gallery images={photos} options={{ captionsData: 'figcaption', loop: false }} />
```

With `<ClientRouter />` (view transitions), the page changes without a reload. Create the lightboxes
on each `astro:page-load` and destroy them before the next swap:

```astro
<script>
  import { createLightbox } from '@matterandmotion/lightbox';

  document.addEventListener('astro:page-load', () => {
    const lightboxes = [...document.querySelectorAll<HTMLElement>('[data-lightbox]')].map((el) =>
      createLightbox(el, JSON.parse(el.dataset.lightbox || '{}')),
    );
    document.addEventListener('astro:before-swap', () => lightboxes.forEach((l) => l.destroy()), {
      once: true,
    });
  });
</script>
```

To use the same icons on every page, put the templates in your layout, as direct children of
`<body>` (see [Icons](#icons)). Here `Icon` stands for your project's icon component:

```astro
<body>
  <slot />
  <template data-lightbox-icon="close"><Icon name="close" /></template>
  <template data-lightbox-icon="prev"><Icon name="arrow-left" /></template>
  <template data-lightbox-icon="next"><Icon name="arrow-right" /></template>
</body>
```

## Galleries and items

`createLightbox(target, options)` takes a CSS selector, an element, or a list of elements (a
`NodeList` or an array).

- If a matched element is an item itself (it matches `itemSelector`, `a[href]` by default), it is
  used directly. All such items form **one** gallery.
- Otherwise the element is a **container**: the items inside it form a gallery, and each container
  is a separate gallery.
- A `data-gallery="name"` attribute on an item or any of its ancestors overrides both rules. Items
  with the same name share a gallery, even across containers.

```js
createLightbox('.gallery'); // each .gallery is its own gallery
createLightbox('.article a.zoom'); // all the matched links are one gallery
```

```html
<!-- Two separate lists, one gallery -->
<div class="gallery" data-gallery="trip">…</div>
<p>Some text in between.</p>
<div class="gallery" data-gallery="trip">…</div>
```

The items are read when `createLightbox` runs. If the markup changes, call `destroy()` and create
the lightbox again.

## Captions

| `captionsData`   | Caption                                                                       |
| ---------------- | ----------------------------------------------------------------------------- |
| `'auto'`         | The default: `data-caption`, else the nearest `<figcaption>`, else the thumbnail's `alt`. |
| `'figcaption'`   | The text of the `<figcaption>` in the link's nearest `<figure>`.               |
| `'alt'`          | The thumbnail's `alt`.                                                         |
| `'title'`        | The link's `title`, else the thumbnail's.                                      |
| `'data-caption'` | The link's `data-caption`, else the thumbnail's.                               |
| any attribute    | That attribute on the link, else on the thumbnail.                             |

Captions are always inserted as text, never as HTML. Turn them off with `captions: false`. Set
`captionPosition` to `'bottom'` (over the image's lower edge, the default), `'top'`, or `'outside'`
(below the image, which shrinks to make room). `captionDelay` sets how many milliseconds after the
image appears the caption fades in. Options apply to everything one `createLightbox` call covers;
use separate calls for galleries that need different settings.

The large image's `alt` is the thumbnail's `alt`, or the link's `data-alt` when there is no
thumbnail (for example, a text link).

## Responsive images

The link's `href` is the full image. Add `data-srcset` and, optionally, `data-sizes` to the link and
they are used on the large `<img>`, so the browser chooses a size that fits the screen:

```html
<a
  href="/cdn-cgi/image/width=1600/photos/photo-1.jpg"
  data-srcset="/cdn-cgi/image/width=800/photos/photo-1.jpg 800w,
               /cdn-cgi/image/width=1600/photos/photo-1.jpg 1600w,
               /cdn-cgi/image/width=2400,quality=80/photos/photo-1.jpg 2400w"
  data-sizes="100vw"
>
  <img src="/cdn-cgi/image/width=400/photos/photo-1.jpg" alt="…" />
</a>
```

Commas inside a URL (as in Cloudflare's `width=2400,quality=80`) are fine; candidates are separated
by a comma followed by whitespace. Without `data-sizes`, the browser assumes `100vw`.

## Icons

The built-in icons are inline SVGs drawn with `currentColor`. To use your own, write them in the
page as `<template>` elements. The browser does not render template content, so the icons don't show
up on the page, don't add to the accessibility tree, and don't duplicate any IDs. They can still
come from your usual server-side icon components:

```html
<div class="gallery">
  <a href="/photos/photo-1.jpg"><img src="/photos/photo-1-thumb.jpg" alt="…" /></a>
  <template data-lightbox-icon="close"><svg>…</svg></template>
  <template data-lightbox-icon="prev"><svg>…</svg></template>
  <template data-lightbox-icon="next"><svg>…</svg></template>
</div>
```

For each icon (`close`, `prev`, `next`), the lightbox uses the first match from this list:

1. The `icons` option: `{ close, prev, next }`, each an HTML string, a node (cloned) or a
   `<template>` element.
2. A `<template data-lightbox-icon="…">` inside one of the elements passed to `createLightbox`.
3. A `<template data-lightbox-icon="…">` that is a direct child of an ancestor of one of those
   elements. That covers a template next to the gallery, and site-wide templates placed directly in
   `<body>`. Templates inside a different gallery belong to that gallery.
4. The built-in icon.

Icons sit inside the buttons in a `<span class="lightbox__icon" aria-hidden="true">`. The buttons
carry the accessible names (see `labels`). `<svg>` and `<img>` icons are sized by
`--lightbox-icon-size`; in right-to-left pages the arrows are mirrored.

## Options

| Option                 | Default      | Description                                                              |
| ---------------------- | ------------ | ------------------------------------------------------------------------ |
| `itemSelector`         | `'a[href]'`  | Which elements inside containers are items.                              |
| `captions`             | `true`       | Show captions.                                                           |
| `captionsData`         | `'auto'`     | Where captions come from (see [Captions](#captions)).                    |
| `captionPosition`      | `'bottom'`   | `'bottom'`, `'top'` or `'outside'`.                                      |
| `captionDelay`         | `0`          | Milliseconds before the caption fades in.                                |
| `className`            | `''`         | Extra classes for the `<dialog>`, for example to scope custom properties. |
| `counter`              | `true`       | Show the "3 / 12" counter (hidden for single images).                    |
| `loop`                 | `true`       | Wrap from the last image to the first and back.                          |
| `preload`              | `1`          | How many neighbours to preload on each side; `0` or `false` turns it off. |
| `closeOnBackdropClick` | `true`       | Close when the area around the image is clicked.                         |
| `swipeThreshold`       | `50`         | Pixels a horizontal swipe must travel to change the image.               |
| `icons`                | `{}`         | `{ close, prev, next }`: HTML strings, nodes or templates.               |
| `labels`               | see below    | Text for the dialog, buttons, counter and announcements.                 |

### Labels

Override any of these for translation. In `counter` and `status`, `{index}` and `{total}` are
replaced with the image's position (from 1) and the gallery's size.

```js
createLightbox('.gallery', {
  labels: {
    dialog: 'Image viewer', // the dialog's accessible name
    close: 'Close',
    prev: 'Previous image',
    next: 'Next image',
    counter: '{index} / {total}', // visible counter
    status: 'Image {index} of {total}', // announced on change, followed by the image's alt
    error: 'This image could not be loaded.',
  },
});
```

## Styling

Set these custom properties on `:root`, on any ancestor, or on the dialog through `className`:

| Property                              | Default                      |
| ------------------------------------- | ---------------------------- |
| `--lightbox-overlay-color`            | `#000`                       |
| `--lightbox-overlay-opacity`          | `0.9`                        |
| `--lightbox-color`                    | `#fff` (buttons and counter) |
| `--lightbox-button-background`        | `rgb(0 0 0 / 0.4)`           |
| `--lightbox-button-hover-background`  | `rgb(0 0 0 / 0.7)`           |
| `--lightbox-button-size`              | `3rem`                       |
| `--lightbox-button-radius`            | `50%`                        |
| `--lightbox-icon-size`                | `1.75rem`                    |
| `--lightbox-focus-color`              | the button's colour          |
| `--lightbox-focus-contrast`           | `#000` (inner ring)          |
| `--lightbox-focus-width`              | `3px`                        |
| `--lightbox-gap`                      | `clamp(0.5rem, 3vmin, 2rem)` (space around the image) |
| `--lightbox-image-max-width`          | the space inside the gap     |
| `--lightbox-image-max-height`         | the space inside the gap     |
| `--lightbox-caption-color`            | `#fff`                       |
| `--lightbox-caption-background`       | `rgb(0 0 0 / 0.7)` (none when outside) |
| `--lightbox-caption-font-size`        | `0.95rem`                    |
| `--lightbox-caption-delay`            | `0ms` (set by `captionDelay`) |
| `--lightbox-duration`                 | `200ms` (dialog fade, buttons) |
| `--lightbox-image-duration`           | `200ms` (image fade, caption fade, swipe snap-back) |

```css
.lightbox.warm {
  --lightbox-overlay-color: #2b1a0e;
  --lightbox-overlay-opacity: 0.95;
  --lightbox-color: #ffe7c2;
  --lightbox-button-radius: 0.5rem;
}
```

```js
createLightbox('.gallery', { className: 'warm' });
```

Two things are deliberately not custom properties:

- **Caption position** is the `captionPosition` option, which sets `data-caption-position` on the
  dialog. Switching between overlay and below-the-image layouts changes the layout itself, and a
  custom property can't do that reliably in every browser.
- **z-index** has no property, because a modal `<dialog>` is in the browser's top layer, above
  every z-index on the page.

The markup uses BEM-style classes (`.lightbox`, `.lightbox__figure`, `.lightbox__image`,
`.lightbox__caption`, `.lightbox__counter`, `.lightbox__button`, `.lightbox__close`,
`.lightbox__prev`, `.lightbox__next`, `.lightbox__loader`, `.lightbox__error`). The dialog has
`data-state="loading" | "ready" | "error"`, so anything beyond the properties can be styled with
plain CSS.

## API

```js
const lightbox = createLightbox(target, options);

lightbox.open(); // the first item
lightbox.open(3); // the fourth item in lightbox.items
lightbox.open(linkElement); // a specific item; switches galleries if already open
lightbox.next();
lightbox.prev();
lightbox.close();
lightbox.destroy(); // closes, removes the dialog and every listener

lightbox.items; // every item (a copy), in order
lightbox.isOpen; // boolean
```

The lightbox is an `EventTarget`. Each event is a `CustomEvent` whose `detail` is
`{ index, total, element }`: the image's position in its gallery (from 0), the gallery's size, and
the item element.

| Event    | When                                                      |
| -------- | --------------------------------------------------------- |
| `open`   | The dialog opened.                                        |
| `change` | Another image is shown while open (not on the first image). |
| `close`  | The dialog closed, by any means (button, Esc, backdrop, `close()`). |
| `error`  | An image failed to load.                                  |

```js
lightbox.addEventListener('change', (event) => {
  console.log(`Image ${event.detail.index + 1} of ${event.detail.total}`);
});
```

TypeScript types ship with the package (`src/lightbox.d.ts`).

## Accessibility

- The viewer is a modal `<dialog>` named by `labels.dialog`. Focus moves to the close button,
  Tab stays inside the dialog, the page behind is inert, and Esc closes it. On close, focus returns
  to the link that opened it, or to whatever was focused when `open()` was called.
- Close, previous and next are real `<button type="button">` elements with `aria-label`s from
  `labels`. Their icons are hidden from assistive technology.
- At the ends of a gallery without `loop`, the buttons get `aria-disabled="true"` rather than
  `disabled`, so a focused button keeps focus.
- A polite live region announces "Image 3 of 12" and the image's alt text when the image changes,
  and the error message when one fails. The visible counter is hidden from assistive technology,
  so it isn't read twice.
- Left and Right arrows change the image (mirrored in right-to-left pages); Home and End jump to
  the first and last.
- Buttons have a two-tone focus ring that stays visible over light and dark images.
- With `prefers-reduced-motion: reduce`, the fades and the swipe snap-back are turned off, and the
  loading spinner pulses instead of spinning.
- Pinch-zoom stays available on touch screens.
- Page scroll is locked while the dialog is open. If the page has a classic scrollbar, its gutter
  stays reserved, so the layout behind does not shift.

## Browser support

Browsers from roughly the last two years: Chrome and Edge 122+, Firefox 128+, Safari 17.4+. The
lightbox relies on `<dialog>`, container query units and `::backdrop` inheriting custom properties.
Older or partial support degrades without breaking anything:

- Firefox closes the dialog without the fade-out, because it can't transition the `overlay`
  property. Firefox 128 also opens it without the fade-in (`@starting-style` arrived in 129).
- Safari before 18.2 doesn't reserve the scrollbar gutter. That only matters when classic
  scrollbars are switched on, where the page may shift slightly when the lightbox opens.

The automated browser tests run in Chromium.

## Differences from simplelightbox

This library was inspired by [simplelightbox](https://github.com/andreknieriem/simplelightbox) by
Andre Rinas (MIT), and written from scratch. The main differences:

- **Native `<dialog>`** instead of custom overlay markup: focus trapping, Esc, the inert background
  and the top layer come from the browser.
- **Icons from markup or an option.** In simplelightbox, custom icons had to be swapped in with
  `innerHTML` after the lightbox opened. Here you use `<template data-lightbox-icon>` or the `icons`
  option.
- **Styling through CSS custom properties** instead of options.
- **Captions are text**, never HTML.
- **No history, zoom, slideshow, fullscreen or video.** Pinch-zoom is the browser's own.
- **Events** are standard DOM events on the returned object: `open`, `change`, `close` and `error`.
- **Grouping** uses containers and `data-gallery` (simplelightbox used one gallery per call, or `rel`).

| simplelightbox      | here                                                               |
| ------------------- | ------------------------------------------------------------------ |
| `overlayOpacity`    | `--lightbox-overlay-opacity` (and `--lightbox-overlay-color`)      |
| `captions`          | `captions`                                                         |
| `captionsData`      | `captionsData`, plus `'auto'` and `'figcaption'`                   |
| `captionPosition`   | `captionPosition` (`'top'`, `'bottom'`, `'outside'`)               |
| `captionDelay`      | `captionDelay` (milliseconds)                                      |
| `className`         | `className` (added to the `<dialog>`)                              |
| `closeText`, `navText` | `<template data-lightbox-icon>` or `icons`                      |

## Development

Use Node 24 (see `.node-version`).

```sh
npm ci
npm run demo        # http://127.0.0.1:4390/demo/
npm run typecheck   # tsc over the JSDoc-typed source and the type declarations
npm test            # unit tests: Vitest with happy-dom
npx playwright install chromium   # once
npm run test:e2e    # browser tests: Playwright in Chromium
npm run size        # minified and gzipped size; fails over 6 KB of JavaScript
npm run check       # all of the above
```

The source is `src/lightbox.js` (plain ES module with JSDoc types), `src/lightbox.css` and the
hand-written `src/lightbox.d.ts`. No build step: those files are what gets published.

## Releasing

Releases are published to npm by `.github/workflows/release.yml` when a `v*` tag is pushed. The
workflow uses [npm trusted publishing](https://docs.npmjs.com/trusted-publishers): GitHub Actions
proves its identity to npm with OIDC, so no npm token is stored anywhere, and npm adds a provenance
attestation.

Before the first tag:

1. On npmjs.com, open the package settings for `@matterandmotion/lightbox` and add a trusted
   publisher: GitHub Actions, organization or user `matterandmotion`, repository `lightbox`,
   workflow filename `release.yml`, no environment. If npm only offers this for packages that
   already exist, publish the first version once by hand (`npm publish --access public` from a
   clean checkout of the tag, with two-factor authentication), then add the trusted publisher.
   Once it works, set the package to require trusted publishing and disallow tokens.
2. Make sure the `matterandmotion` npm scope exists and you can publish to it.

For each release:

1. Update `version` in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then tag and push: `git tag v0.2.0 && git push origin v0.2.0`.
3. The workflow runs CI, checks that the tag matches `package.json`, and publishes.

## License

[MIT](LICENSE) © Matter and Motion
