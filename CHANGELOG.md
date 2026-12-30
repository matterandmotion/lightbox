# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-31

### Added

- `createLightbox(target, options)`: a lightbox built on the native `<dialog>` element, with
  `open()`, `close()`, `next()`, `prev()` and `destroy()`, the `items` and `isOpen` properties, and
  `open`, `change`, `close` and `error` events.
- Galleries grouped by container or `data-gallery`.
- Navigation with buttons, arrow keys (mirrored for right-to-left pages), Home and End, and touch
  swipes; an optional counter; `loop`; preloading of neighbouring images; loading and error states.
- Captions from `data-caption`, `<figcaption>`, `alt`, `title` or any attribute (`captionsData`),
  with `captionPosition` (`bottom`, `top`, `outside`), `captionDelay`, and a `captions` switch.
- Responsive large images from `data-srcset` and `data-sizes` on the link.
- Custom icons from `<template data-lightbox-icon>` elements or the `icons` option; built-in inline
  SVG icons.
- Styling through `--lightbox-*` custom properties and the `className` option.
- Accessibility: focus return, real buttons with translatable `labels`, live announcements,
  two-tone focus rings, and `prefers-reduced-motion` support.
- Page scroll lock that keeps the scrollbar gutter, so the page does not shift.
- TypeScript declarations.

[0.1.0]: https://github.com/matterandmotion/lightbox/releases/tag/v0.1.0
