/**
 * @matterandmotion/lightbox: a small, accessible lightbox built on the native
 * `<dialog>` element. MIT License. Copyright (c) Matter and Motion.
 */

/**
 * What `createLightbox` attaches to: a CSS selector, one element, or a list of
 * elements. Each matched element is either an item itself (it matches
 * `itemSelector`, `a[href]` by default) or a container whose matching
 * descendants become the items.
 */
export type LightboxTarget =
  | string
  | Element
  | Iterable<Element>
  | ArrayLike<Element>
  | null
  | undefined;

/**
 * Where a caption comes from:
 * - `"auto"`: `data-caption`, then the nearest `<figcaption>`, then the
 *   thumbnail's `alt`.
 * - `"figcaption"`: the text of the `<figcaption>` in the nearest `<figure>`.
 * - any attribute name (`"alt"`, `"title"`, `"data-caption"`, ...): that
 *   attribute on the link, or else on the first `<img>` inside it.
 */
export type CaptionsData =
  | 'auto'
  | 'alt'
  | 'title'
  | 'data-caption'
  | 'figcaption'
  | (string & {});

/** Where the caption sits: over the image's bottom or top edge, or below it. */
export type CaptionPosition = 'bottom' | 'top' | 'outside';

/**
 * An icon: an HTML string (trusted markup such as an inline `<svg>`), or a
 * node that is cloned. A `<template>` element contributes its content.
 */
export type IconSource = string | Node;

export interface LightboxIcons {
  close?: IconSource;
  prev?: IconSource;
  next?: IconSource;
}

/**
 * Text for assistive technology and the counter. `{index}` and `{total}` are
 * replaced with the image's position (from 1) and the gallery's size.
 */
export interface LightboxLabels {
  /** The dialog's accessible name. Default `"Image viewer"`. */
  dialog?: string;
  /** Default `"Close"`. */
  close?: string;
  /** Default `"Previous image"`. */
  prev?: string;
  /** Default `"Next image"`. */
  next?: string;
  /** The visible counter. Default `"{index} / {total}"`. */
  counter?: string;
  /** Announced when the image changes. Default `"Image {index} of {total}"`. */
  status?: string;
  /** Shown and announced when an image fails to load. */
  error?: string;
}

export interface LightboxOptions {
  /** Which elements are items, inside containers. Default `"a[href]"`. */
  itemSelector?: string;
  /** Show captions. Default `true`. */
  captions?: boolean;
  /** Where captions come from. Default `"auto"`. */
  captionsData?: CaptionsData;
  /** Default `"bottom"`. */
  captionPosition?: CaptionPosition;
  /** Milliseconds between the image appearing and its caption fading in. Default `0`. */
  captionDelay?: number;
  /** Extra class names for the `<dialog>`. */
  className?: string;
  /** Show the "3 / 12" counter. Default `true`. */
  counter?: boolean;
  /** Go from the last image to the first and back. Default `true`. */
  loop?: boolean;
  /** How many neighbours to preload on each side. `0` or `false` turns it off. Default `1`. */
  preload?: number | boolean;
  /** Close when the overlay around the image is clicked. Default `true`. */
  closeOnBackdropClick?: boolean;
  /** Pixels a horizontal swipe must travel to change the image. Default `50`. */
  swipeThreshold?: number;
  /**
   * Icons for the buttons. These win over `<template data-lightbox-icon>`
   * elements, which win over the built-in icons.
   */
  icons?: LightboxIcons;
  /** Text overrides, for translation. */
  labels?: LightboxLabels;
}

export interface LightboxEventDetail {
  /** The image's position in its gallery, from 0. */
  index: number;
  /** How many images the gallery has. */
  total: number;
  /** The item (usually the `<a>`) for the image. */
  element: HTMLElement;
}

export type LightboxEvent = CustomEvent<LightboxEventDetail>;

export interface LightboxEventMap {
  /** The dialog opened. */
  open: LightboxEvent;
  /** The dialog closed (button, Esc, backdrop or `close()`). */
  close: LightboxEvent;
  /** Another image is shown while the dialog is open. */
  change: LightboxEvent;
  /** An image failed to load. */
  error: LightboxEvent;
}

export interface Lightbox extends EventTarget {
  /** Every item, in order. */
  readonly items: readonly HTMLElement[];
  /** Whether the dialog is open. */
  readonly isOpen: boolean;
  /**
   * Opens an item: a position in `items` (default `0`), or the item element.
   * Does nothing when there is no such item. If the dialog is already open,
   * switches to that item.
   */
  open(target?: number | Element): void;
  close(): void;
  next(): void;
  prev(): void;
  /** Closes the dialog, removes it and every listener. The instance is then inert. */
  destroy(): void;

  addEventListener<K extends keyof LightboxEventMap>(
    type: K,
    listener: (this: Lightbox, event: LightboxEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof LightboxEventMap>(
    type: K,
    listener: (this: Lightbox, event: LightboxEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void;
}

/**
 * Turns links to images into a lightbox gallery. Safe to call when nothing
 * matches. The dialog is created on first open.
 */
export function createLightbox(
  target: LightboxTarget,
  options?: LightboxOptions,
): Lightbox;
