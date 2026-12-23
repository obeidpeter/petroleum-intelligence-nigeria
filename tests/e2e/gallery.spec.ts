// The page of test builds with every component in every state: forced colours, narrow screens, large
// text, paper, the menu and the theme button. every-page.spec.ts checks it like any other page.
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { importModule } from '../../scripts/lib/bundle.ts';
import { expect, test } from './fixtures.ts';

const violations = async (page: Page) => {
  const { violations: found } = await new AxeBuilder({ page }).analyze();
  return found.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`));
};

/** What stands out of the page on the right. Content that scrolls in its own box does not count. */
const standsOut = (page: Page) =>
  page.evaluate(() => {
    const { clientWidth } = document.documentElement;
    const scrolls = (element: Element) => {
      for (let box = element.parentElement; box; box = box.parentElement)
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(box).overflowX)) return true;
      return false;
    };
    return [...document.body.querySelectorAll('*')]
      .filter((element) => element.getBoundingClientRect().right > clientWidth + 0.5)
      .filter((element) => !scrolls(element))
      .map((element) => `${element.tagName} ${element.getAttribute('class') ?? ''}`);
  });

test('every component is accessible in the colours that a reader forces', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/gallery');
  expect(await violations(page)).toEqual([]);
  // A browser puts the colour of the page behind every text, so text in that colour is not seen.
  const unseen = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'Canvas';
    const { color: canvas } = getComputedStyle(probe);
    probe.remove();
    return [...document.body.querySelectorAll('a, button, p, span')]
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.color === canvas && style.getPropertyValue('forced-color-adjust') !== 'none';
      })
      .map(({ textContent }) => textContent);
  });
  expect(unseen).toEqual([]);
});

/** Runs a check on every width, with text of the usual size and of twice that size. */
async function onEveryWidth(page: Page, check: (size: number, width: number) => Promise<void>) {
  // The setting of the browser, which readers use. Breakpoints in em follow it.
  const browser = await page.context().newCDPSession(page);
  for (const size of [16, 32]) {
    await browser.send('Page.setFontSizes', { fontSizes: { standard: size } });
    await expect(page.locator('html')).toHaveCSS('font-size', `${size}px`);
    for (const width of [1440, 1280, 1000, 720, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await check(size, width);
    }
  }
}

test('nothing stands out of the page, at 320 px and with text of twice the size', async ({
  page,
}) => {
  await page.goto('/gallery');
  await onEveryWidth(page, async (size, width) => {
    expect(await standsOut(page), `${width} px wide, text of ${size} px`).toEqual([]);
  });
});

test('the header has room for every page of the design', async ({ page }) => {
  const { drawHeader } = await importModule<typeof import('../fixtures/web-parts.ts')>(
    'tests/fixtures/web-parts.ts',
  );
  const names = ['explore', 'map', 'business', 'ask', 'licensing'];
  const more = ['calendar', 'guide', 'glossary', 'sources'];
  const toItem = (to: string, place: 'bar' | 'menu') => ({
    to,
    place,
    label: to[0]?.toUpperCase() + to.slice(1),
  });
  const header = drawHeader({
    navigation: [
      ...names.map((to) => toItem(to, to === 'licensing' ? 'menu' : 'bar')),
      ...more.map((to) => toItem(to, 'menu')),
    ],
    canSearch: true,
  });
  await page.goto('/about');
  await page.locator('body > header').evaluate((old, html) => {
    const { body } = new DOMParser().parseFromString(html, 'text/html');
    old.replaceWith(...body.childNodes);
  }, header);
  await onEveryWidth(page, async (size, width) => {
    expect(await standsOut(page), `${width} px wide, text of ${size} px`).toEqual([]);
    // One row, or two on a small screen: the name and the search, then the pages and the menu.
    const box = await page.locator('body > header').boundingBox();
    if (size === 16) expect(box?.height, `${width} px`).toBe(width < 1000 ? 89 : 57);
  });
});

test('a finger can hit every control on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gallery');
  const small = await page
    .locator('button, select, summary, input:not([type="radio"], [type="checkbox"]), nav a')
    .evaluateAll((controls) =>
      controls
        .filter((control) => control.checkVisibility())
        .map((control) => {
          const { height, width } = control.getBoundingClientRect();
          return { name: control.textContent.trim() || control.id, height, width };
        })
        // 44 px, of which the border round a segmented control takes two.
        .filter(({ height, width }) => height < 42 || width < 24),
    );
  expect(small).toEqual([]);
});

test('the menu takes the focus, and Escape or a press elsewhere closes it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gallery');
  const menu = page.locator('details[data-menu]');
  const button = menu.locator('summary');
  const all = page.getByRole('navigation', { name: 'All pages' });
  await expect(all).toBeHidden();

  await button.press('Enter');
  await expect(all.getByRole('link').first()).toBeFocused();
  await expect(all.getByRole('link').last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(all).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await expect(all).toBeVisible();
  await page.mouse.click(195, 820);
  await expect(all).toBeHidden();

  // The focus never stays behind the open menu.
  await button.click();
  await all.getByRole('link').first().press('Shift+Tab');
  await expect(button).toBeFocused();
  await expect(all).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(all).toBeHidden();
});

test('the theme button changes the theme, and the next page keeps it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/gallery');
  const paper = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await paper();
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
  const dark = await paper();
  expect(dark).not.toBe(light);
  await page.reload();
  expect(await paper()).toBe(dark);
  await page.getByRole('button', { name: 'Switch to the light theme' }).click();
  expect(await paper()).toBe(light);
  // What the reader has picked counts more than the system.
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await paper()).toBe(light);
});

test('paper is light, has no controls and shows what is folded', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/gallery');
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 794, height: 1123 }); // A4
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
    'rgb(255, 255, 255)',
  );
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.locator('#fold .fold-content').first()).toBeVisible();
  // The address of a source is printed beside its name.
  expect(await standsOut(page)).toEqual([]);
});
