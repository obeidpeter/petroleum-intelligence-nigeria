// The page of test builds with every component in every state: forced colours, narrow screens, large
// text, paper, the menu and the theme button. every-page.spec.ts checks it like any other page.
import { AxeBuilder } from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { importModule } from '../../scripts/lib/bundle.ts';
import { expect, pageTypes, test } from './fixtures.ts';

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

/** Figures and months that continue on a second line: "150,00" and "0". */
const broken = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const place = node.parentElement;
      // The head of a table with blocks for rows is for screen readers, like .sr.
      const unseen = place?.closest('thead, .sr');
      if (!place?.checkVisibility() || (unseen && unseen.clientWidth <= 1)) continue;
      // The 64 signs of a checksum may break anywhere.
      if (place.closest('.publisher-files-sum')) continue;
      const figure = /\d[\d,.]*|(Jan|Febr)uary|March|April|August|\p{Lu}[a-z]+ber/gu;
      for (const { index, 0: word } of (node.textContent ?? '').matchAll(figure)) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
        if (lines.size > 1) found.push(word);
      }
    }
    return found;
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

test('nothing stands out or is broken, at 320 px and with text of twice the size', async ({
  page,
}) => {
  await page.goto('/gallery');
  await onEveryWidth(page, async (size, width) => {
    expect(await standsOut(page), `${width} px wide, text of ${size} px`).toEqual([]);
    expect(await broken(page), `${width} px wide, text of ${size} px`).toEqual([]);
  });
});

test('a register of titles has a publisher below each, and short words in one line', async ({
  page,
}) => {
  await page.goto('/gallery');
  const row = page.getByRole('row', { name: /Petroleum Industry Act, 2021/ });
  const kind = row.getByRole('cell', { name: 'Laws and regulations' });
  const use = row.getByRole('cell', { name: 'Linked only' });
  const place = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return box ?? { x: 0, y: 0, width: 0, height: 0 };
  };
  await expect(row.locator('th a')).toHaveCSS('font-weight', '400');
  for (const width of [1440, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const range = await kind.evaluate((cell) => {
      const words = document.createRange();
      words.selectNodeContents(cell);
      return new Set([...words.getClientRects()].map(({ top }) => top)).size;
    });
    expect(range, `lines at ${width} px`).toBe(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const [title, publisher] = [
    await place(row.locator('th a')),
    await place(row.locator('.table-below')),
  ];
  expect(publisher.y).toBeGreaterThan(title.y + 10);
  expect((await place(use)).y).toBe((await place(kind)).y);
  expect((await place(kind)).y).toBeLessThan(publisher.y + 40);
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
  expect(await tooSmall(page)).toEqual([]);
});

test('a finger can hit every control on a tablet, on every page', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL: baseURL ?? '',
    viewport: { width: 1024, height: 1366 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const pages = await pageTypes(context.request);
  // These two have fields without the styles of a component. The gallery has the map as well.
  const real = pages.filter(({ id }) => id !== 'workshop' && id !== 'map-trial');
  for (const address of real.flatMap(({ examples }) => examples)) {
    await page.goto(address);
    expect(await tooSmall(page), address).toEqual([]);
    // Smaller text would make an iPhone enlarge the page when the reader goes to a field.
    const sizes = await page
      .locator('input:not([type="radio"], [type="checkbox"], [type="hidden"]), select, textarea')
      .evaluateAll((fields) => fields.map((field) => parseFloat(getComputedStyle(field).fontSize)));
    expect(Math.min(16, ...sizes), address).toBe(16);
  }
  await context.close();
});

/** Controls, and links that are no part of a sentence, that are lower than 44 px. */
const tooSmall = (page: Page) =>
  page
    .locator('button, select, summary, input:not([type="radio"], [type="checkbox"]), a')
    .evaluateAll((controls) =>
      controls
        .filter((control) => control.checkVisibility() && !control.closest('.skip, .sr'))
        // Several sources in one line are a sentence: "Sources: A; B."
        .filter((control) => !control.closest('.source-of-many'))
        .filter(
          (control) =>
            control.tagName !== 'A' ||
            control.closest('nav') ||
            control.parentElement?.textContent.trim() === control.textContent.trim(),
        )
        .map((control) => {
          const { height, width } = control.getBoundingClientRect();
          return { name: control.textContent.trim() || control.id, height, width };
        })
        // 44 px, of which the border round a segmented control takes two.
        .filter(({ height, width }) => height < 42 || width < 24),
    );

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

  // The focus is in the menu before the next key, however fast it comes.
  const focused = await button.evaluate((summary: HTMLElement) => {
    summary.click();
    return document.activeElement?.closest('details')?.open;
  });
  expect(focused).toBe(true);
  await page.keyboard.press('Escape');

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
  // The first lines say what the footer says, which could stand alone on a last sheet.
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await expect(page.getByText('not a government publication')).toBeVisible();
  // The address of a source is printed beside its name.
  expect(await standsOut(page)).toEqual([]);
});
