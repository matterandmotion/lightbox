import { expect, test } from '@playwright/test';

/**
 * @param {import('@playwright/test').Page} page
 * @param {Record<string, unknown>} [options]
 * @param {string} [extra] more query parameters
 */
async function load(page, options = {}, extra = '') {
  await page.goto(`/test/e2e/fixture.html?options=${encodeURIComponent(JSON.stringify(options))}${extra}`);
  await page.locator('body[data-ready]').waitFor({ state: 'attached' });
}

const thumb = (/** @type {import('@playwright/test').Page} */ page, /** @type {number} */ n) =>
  page.locator('#main a').nth(n);
const dialog = (/** @type {import('@playwright/test').Page} */ page) => page.locator('dialog.lightbox');
const counter = (/** @type {import('@playwright/test').Page} */ page) => page.locator('.lightbox__counter');
const activeClass = (/** @type {import('@playwright/test').Page} */ page) =>
  page.evaluate(() => document.activeElement?.className ?? '');

test.describe('dialog, focus and keyboard', () => {
  test('a click opens a modal dialog with focus on the close button', async ({ page }) => {
    await load(page);
    await thumb(page, 1).click();
    await expect(dialog(page)).toBeVisible();
    expect(await dialog(page).evaluate((d) => d.matches(':modal'))).toBe(true);
    expect(await activeClass(page)).toContain('lightbox__close');
    await expect(counter(page)).toHaveText('2 / 4');
    await expect(page.locator('.lightbox__caption')).toHaveText('Second caption, which is a little longer than the others');
  });

  test('Esc closes it and focus returns to the link', async ({ page }) => {
    await load(page);
    await thumb(page, 2).click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    expect(await thumb(page, 2).evaluate((a) => a === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => window.events)).toEqual(['open:2', 'close:2']);
  });

  test('keyboard only: Enter opens, the close button shows a focus ring, Enter on it closes', async ({ page }) => {
    await load(page);
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    const close = page.locator('.lightbox__close');
    await expect(close).toBeFocused();
    expect(await close.evaluate((b) => getComputedStyle(b).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeHidden();
    await expect(thumb(page, 0)).toBeFocused();
  });

  test('Tab moves between the buttons and never reaches the page behind', async ({ page }) => {
    await load(page);
    await thumb(page, 0).click();
    await expect(page.locator('.lightbox__close')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.lightbox__prev')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.lightbox__next')).toBeFocused();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const outside = await page.evaluate(
        () => document.activeElement !== document.body && !document.activeElement?.closest('dialog'),
      );
      expect(outside).toBe(false);
    }
  });

  test('arrow keys, the buttons and loop', async ({ page }) => {
    await load(page);
    await thumb(page, 0).click();
    await page.keyboard.press('ArrowRight');
    await expect(counter(page)).toHaveText('2 / 4');
    await page.locator('.lightbox__prev').click();
    await expect(counter(page)).toHaveText('1 / 4');
    await page.locator('.lightbox__prev').click();
    await expect(counter(page)).toHaveText('4 / 4');
    await page.keyboard.press('ArrowLeft');
    await expect(counter(page)).toHaveText('3 / 4');
    await expect(page.locator('.lightbox__status')).toHaveText('Image 3 of 4. Three');
    expect(await page.evaluate(() => window.events)).toEqual(['open:0', 'change:1', 'change:0', 'change:3', 'change:2']);
  });

  test('close() then open() in the same task leaves it open', async ({ page }) => {
    await load(page);
    await thumb(page, 0).click();
    await page.evaluate(() => {
      window.lightbox.close();
      window.lightbox.open(1);
    });
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.lightbox.isOpen)).toBe(true);
    await expect(dialog(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
    expect(await page.evaluate(() => window.events)).toEqual(['open:0', 'close:0', 'open:1']);
  });

  test('without loop, the end button is marked and keeps focus', async ({ page }) => {
    await load(page, { loop: false });
    await thumb(page, 2).click();
    const next = page.locator('.lightbox__next');
    await next.focus();
    await next.press('Enter');
    await expect(counter(page)).toHaveText('4 / 4');
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(next).toBeFocused();
    await next.press('Enter');
    await expect(counter(page)).toHaveText('4 / 4');
  });

  test('in a right-to-left page, ArrowLeft goes forward and the arrows are mirrored', async ({ page }) => {
    await load(page, {}, '&dir=rtl');
    await thumb(page, 0).click();
    await page.keyboard.press('ArrowLeft');
    await expect(counter(page)).toHaveText('2 / 4');
    const prev = await page.locator('.lightbox__prev').boundingBox();
    const next = await page.locator('.lightbox__next').boundingBox();
    expect(prev && next && prev.x > next.x).toBe(true);
  });
});

test.describe('pointer and touch', () => {
  test('a click on the backdrop closes it; a click on the image does not', async ({ page }) => {
    await load(page);
    await thumb(page, 0).click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
    await page.locator('.lightbox__image').click();
    await expect(dialog(page)).toBeVisible();
    await page.mouse.click(30, 300);
    await expect(dialog(page)).toBeHidden();
  });

  test.describe('touch', () => {
    test.use({ hasTouch: true });

    /**
     * @param {import('@playwright/test').Page} page
     * @param {number} distance
     */
    async function swipe(page, distance) {
      const cdp = await page.context().newCDPSession(page);
      const y = 300;
      const x = 640;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= 8; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (distance * step) / 8, y: y + step }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    }

    test('swiping changes the image and never closes the dialog', async ({ page }) => {
      await load(page);
      await thumb(page, 0).click();
      await swipe(page, -250);
      await expect(counter(page)).toHaveText('2 / 4');
      await swipe(page, 250);
      await expect(counter(page)).toHaveText('1 / 4');
      await swipe(page, 250);
      await expect(counter(page)).toHaveText('4 / 4');
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page)).not.toHaveAttribute('data-dragging');
    });

    test('a short drag does nothing', async ({ page }) => {
      await load(page);
      await thumb(page, 0).click();
      await swipe(page, -30);
      await expect(dialog(page)).toBeVisible();
      await expect(counter(page)).toHaveText('1 / 4');
    });
  });
});

test.describe('page', () => {
  test('page scroll is locked without a layout shift, and restored', async ({ page }) => {
    await load(page);
    expect(
      await page.evaluate(() => innerWidth - document.documentElement.clientWidth),
      'the browser shows a classic scrollbar',
    ).toBeGreaterThan(0);
    // Page content, not the root's clientWidth: Chrome leaves the reserved
    // gutter out of that while overflow is hidden.
    const layout = () =>
      page.evaluate(() => [document.body.getBoundingClientRect().width, document.querySelector('#after')?.getBoundingClientRect().right]);
    const before = await layout();
    await thumb(page, 0).click();
    await expect(dialog(page)).toBeVisible();
    expect(await layout()).toEqual(before);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    const scrolled = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => [scrollY, document.documentElement.style.overflow])).toEqual([scrolled, '']);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled);
  });

  test('destroy() removes the dialog and gives links back to the browser', async ({ page }) => {
    await load(page);
    await thumb(page, 0).click();
    await page.evaluate(() => window.lightbox.destroy());
    await expect(dialog(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
    await thumb(page, 3).click();
    await expect(page).toHaveURL(/\/img\/four\.svg/);
  });
});

test.describe('images', () => {
  test('the big image uses data-srcset and data-sizes', async ({ page }) => {
    await load(page);
    await thumb(page, 1).click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
    const src = await page.locator('.lightbox__image').evaluate((img) => /** @type {HTMLImageElement} */ (img).currentSrc);
    expect(src).toContain('w=1600');
  });

  test('neighbours are preloaded once the image is ready', async ({ page }) => {
    await load(page);
    /** @type {string[]} */
    const requested = [];
    page.on('request', (request) => requested.push(new URL(request.url()).pathname));
    await thumb(page, 0).click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
    await expect.poll(() => requested.sort()).toEqual(['/img/four.svg', '/img/one.svg', '/img/two.svg']);
  });

  for (const reducedMotion of /** @type {const} */ (['no-preference', 'reduce'])) {
    test(`a slow image shows a spinner after a moment, then the image (${reducedMotion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await load(page);
      const loader = page.locator('.lightbox__loader');
      const opacity = () => loader.evaluate((el) => Number(getComputedStyle(el).opacity));
      await thumb(page, 2).click();
      await expect(dialog(page)).toHaveAttribute('data-state', 'loading');
      await expect(page.locator('.lightbox__image')).toHaveCount(0);
      expect(await opacity(), 'no spinner flash for fast loads').toBe(0);
      await expect.poll(opacity).toBeGreaterThan(0.25);
      expect(await loader.evaluate((el) => getComputedStyle(el).animationName)).toBe(
        reducedMotion === 'reduce' ? 'lightbox-pulse' : 'lightbox-spin',
      );
      await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
      await expect(page.locator('.lightbox__image')).toBeVisible();
      await expect.poll(opacity).toBe(0);
    });
  }

  test('a missing image shows the error state', async ({ page }) => {
    await load(page);
    await page.locator('#broken a').click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'error');
    await expect(page.locator('.lightbox__error')).toBeVisible();
    await expect(page.locator('.lightbox__error')).toHaveText('This image could not be loaded.');
    await expect(page.locator('.lightbox__status')).toHaveText('This image could not be loaded.');
    await expect(counter(page)).toBeHidden();
    await expect(page.locator('.lightbox__next')).toBeHidden();
    expect(await page.evaluate(() => window.events)).toEqual(['open:0', 'error:0']);
  });
});

test.describe('layout', () => {
  /**
   * @param {import('@playwright/test').Page} page
   * @param {string} position
   * @param {number} n
   */
  async function boxes(page, position, n) {
    await load(page, { captionPosition: position });
    await thumb(page, n).click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
    const image = await page.locator('.lightbox__image').boundingBox();
    const caption = await page.locator('.lightbox__caption').boundingBox();
    const viewport = page.viewportSize();
    if (!image || !caption || !viewport) throw new Error('missing box');
    return { image, caption, viewport };
  }

  for (const n of [0, 2, 3]) {
    test(`bottom caption covers the image's lower edge, as wide as the image (image ${n + 1})`, async ({ page }) => {
      const { image, caption, viewport } = await boxes(page, 'bottom', n);
      expect(Math.abs(caption.x - image.x)).toBeLessThan(1);
      expect(Math.abs(caption.width - image.width)).toBeLessThan(1);
      expect(Math.abs(caption.y + caption.height - (image.y + image.height))).toBeLessThan(1);
      expect(image.y + image.height).toBeLessThanOrEqual(viewport.height);
      expect(image.x + image.width).toBeLessThanOrEqual(viewport.width);
    });

    test(`outside caption sits below the image, both on screen (image ${n + 1})`, async ({ page }) => {
      const { image, caption, viewport } = await boxes(page, 'outside', n);
      expect(caption.y).toBeGreaterThanOrEqual(image.y + image.height - 0.5);
      expect(caption.y + caption.height).toBeLessThanOrEqual(viewport.height);
    });
  }

  test('top caption covers the upper edge', async ({ page }) => {
    const { image, caption } = await boxes(page, 'top', 0);
    expect(Math.abs(caption.y - image.y)).toBeLessThan(1);
  });

  test('a long caption wraps inside the image width', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 800 });
    const { image, caption } = await boxes(page, 'bottom', 1);
    expect(caption.width).toBeLessThanOrEqual(image.width + 0.5);
    expect(caption.height).toBeGreaterThan(40);
  });
});

test.describe('motion', () => {
  test('transitions run by default and are off with prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await load(page);
    await thumb(page, 0).click();
    await expect(dialog(page)).toHaveAttribute('data-state', 'ready');
    const durations = () =>
      page.evaluate(() => {
        const d = /** @type {HTMLElement} */ (document.querySelector('dialog.lightbox'));
        const figure = /** @type {HTMLElement} */ (document.querySelector('.lightbox__figure'));
        return [getComputedStyle(d).transitionDuration, getComputedStyle(figure).transitionDuration];
      });
    expect(await durations()).toEqual(['0.2s, 0.2s, 0.2s', '0.2s']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await durations()).toEqual(['0s, 0s, 0s', '0s']);
  });

  test('the dialog fades in', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await load(page);
    await thumb(page, 0).click();
    const opacity = Number(await dialog(page).evaluate((d) => getComputedStyle(d).opacity));
    expect(opacity).toBeLessThan(1);
    await expect(dialog(page)).toHaveCSS('opacity', '1');
  });
});

test('the demo page works', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/demo/');
  await page.locator('#basic a').first().click();
  await expect(page.locator('dialog.lightbox[data-state=ready]')).toBeVisible();
  await expect(page.locator('dialog.lightbox[open] .lightbox__counter')).toHaveText('1 / 4');
  await page.keyboard.press('Escape');
  await page.locator('#custom a').first().click();
  await expect(page.locator('dialog.lightbox.warm .lightbox__close svg rect')).toHaveCount(2);
  expect(errors).toEqual([]);
});
