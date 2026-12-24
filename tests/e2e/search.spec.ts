// What a reader does with the search: the suggestions below the field, and the page of results. What
// is found for which words is checked in tests/unit/web/pages/search.test.ts.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Term {
  id: string;
  term: string;
  definition: string;
}
const terms = readAll<Term>('glossary');
const barrel = terms.find(({ id }) => id === 'barrel') as Term;

/** The field on the search page. The one in the header is hidden on a phone. */
const field = (page: Page) => page.locator('#search-words');
const options = (page: Page) => page.getByRole('option');
const chosen = (page: Page) => page.getByRole('option', { selected: true });
const suggestions = (page: Page) => page.locator('main .find-box-hits');

test('suggestions come while a reader types, and the arrows and Enter open one', async ({
  page,
}) => {
  await page.goto('/search');
  await field(page).pressSequentially('barrel');
  await expect(options(page).first()).toHaveText(`${barrel.term}Term`);
  await expect(options(page).last()).toHaveText('All results');
  await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('main .find-box [role="status"]')).toHaveText(/^\S+ suggestions?$/);
  await expect(chosen(page)).toHaveCount(0);
  await expectNoSidewaysScrolling(page);

  // Down to the first, up past the field to the last, and round to the first again.
  await page.keyboard.press('ArrowDown');
  await expect(chosen(page)).toHaveText(`${barrel.term}Term`);
  await expect(field(page)).toBeFocused();
  const id = await chosen(page).getAttribute('id');
  await expect(field(page)).toHaveAttribute('aria-activedescendant', id ?? '');
  await page.keyboard.press('ArrowUp');
  await expect(chosen(page)).toHaveCount(0);
  await expect(field(page)).not.toHaveAttribute('aria-activedescendant');
  await page.keyboard.press('ArrowUp');
  await expect(chosen(page)).toHaveText('All results');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/glossary/${barrel.id}`);

  await page.goBack();
  await expect(suggestions(page)).toBeHidden();
});

test('Enter without a choice leads to all results, and Escape keeps the words', async ({
  page,
}) => {
  await page.goto('/search');
  await field(page).pressSequentially('barrel');
  await expect(suggestions(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(suggestions(page)).toBeHidden();
  await expect(field(page)).toHaveValue('barrel');
  await expect(field(page)).toHaveAttribute('aria-expanded', 'false');
  // The arrow asks for them again.
  await page.keyboard.press('ArrowDown');
  await expect(suggestions(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/search?q=barrel');
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(barrel.term);
  await expect(field(page)).toHaveValue('barrel');
  await expect(suggestions(page)).toBeHidden();
  await expect(page.locator('body')).toBeFocused();
});

test('a suggestion can be pressed, and a press beside them closes them', async ({
  page,
  isMobile,
}) => {
  await page.goto('/search');
  const press = (name: string) => {
    const option = options(page).filter({ hasText: name }).first();
    return isMobile ? option.tap() : option.click();
  };
  await field(page).pressSequentially('barrel');
  await expect(suggestions(page)).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(suggestions(page)).toBeHidden();
  await field(page).fill('barrels');
  await press('All results');
  await expect(page).toHaveURL('/search?q=barrels');
  await field(page).fill('barrel');
  await press(barrel.term);
  await expect(page).toHaveURL(`/glossary/${barrel.id}`);
});

test('a request that is given up does not close the suggestions of the next one', async ({
  page,
}) => {
  await page.goto('/search');
  await field(page).fill('barrel');
  await expect(suggestions(page)).toBeVisible();
  // No answer comes for these words.
  await page.route('**/api/find?q=barrels', () => undefined);
  const asked = page.waitForRequest('**/api/find?q=barrels');
  await field(page).fill('barrels');
  await asked;
  const givenUp = page.waitForEvent('requestfailed');
  await field(page).fill('barrel');
  await givenUp;
  await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(options(page).first()).toContainText(barrel.term);
  await page.keyboard.press('ArrowDown');
  await expect(chosen(page)).toHaveCount(1);
});

test('suggestions come while a phone keyboard still composes the word', async ({ page }) => {
  await page.goto('/search');
  await field(page).focus();
  const keyboard = await page.context().newCDPSession(page);
  await keyboard.send('Input.imeSetComposition', {
    text: 'barrel',
    selectionStart: 6,
    selectionEnd: 6,
  });
  await expect(options(page).first()).toContainText(barrel.term);
});

test('a corrected spelling and an empty list are said in words', async ({ page }) => {
  await page.goto('/search');
  const note = page.locator('main .find-box-note');
  await field(page).pressSequentially('condesate');
  await expect(note).toHaveText('Suggestions for “condensate”');
  await expect(options(page).first()).toContainText('Condensate');
  await field(page).fill('kilishi');
  await expect(note).toHaveText('Nothing found for “kilishi” so far');
  await expect(options(page)).toHaveCount(0);
  await expect(field(page)).toHaveAttribute('aria-expanded', 'false');
  await field(page).fill('k');
  await expect(suggestions(page)).toBeHidden();
});

test('the field in the header does the same on every page', async ({ page, isMobile }) => {
  await page.goto('/glossary');
  if (isMobile) {
    await page.locator('header').getByRole('link', { name: 'Find' }).click();
    await expect(page).toHaveURL('/search');
    return;
  }
  const input = page.getByRole('search', { name: 'Find from any page' }).getByRole('combobox');
  await input.pressSequentially('barrel');
  await expect(options(page).first()).toContainText(barrel.term);
  // The list ends where the field ends, and stays on the screen.
  const [list, box] = await Promise.all([
    page.locator('header .find-box-hits').boundingBox(),
    input.boundingBox(),
  ]);
  expect((list?.x ?? 0) + (list?.width ?? 0)).toBeCloseTo((box?.x ?? 0) + (box?.width ?? 0), 0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/glossary/${barrel.id}`);
});

test('an answer that comes late does not replace a newer one', async ({ page }) => {
  let release = () => {};
  const waiting = new Promise<void>((resolve) => (release = resolve));
  await page.route('/api/find?q=bar', async (route) => {
    await waiting;
    await route.continue().catch(() => {});
  });
  await page.goto('/search');
  await field(page).fill('bar');
  await page.waitForRequest('/api/find?q=bar');
  await field(page).fill('condensate');
  await expect(options(page).first()).toContainText('Condensate');
  release();
  await page.waitForTimeout(300);
  await expect(options(page).first()).toContainText('Condensate');
});

test('without an answer the field is an ordinary form', async ({ page, pageErrors }) => {
  await page.route('/api/find*', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.goto('/search');
  await field(page).pressSequentially('barrel');
  await page.waitForResponse('/api/find*');
  await expect(suggestions(page)).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/search?q=barrel');
  // The browser itself reports the refused request.
  expect(pageErrors.splice(0).every((error) => error.includes('503'))).toBe(true);
});

test('letters typed before the script arrives get their suggestions', async ({ page }) => {
  let release = () => {};
  const waiting = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/app-/, async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto('/search', { waitUntil: 'commit' });
  await field(page).pressSequentially('barrel');
  await expect(page.locator('[role="combobox"]')).toHaveCount(0);
  release();
  await expect(options(page).first()).toContainText(barrel.term);
});

test('only pages of this site can be suggested', async ({ page }) => {
  const results = [
    '//other.example/',
    'https://other.example/',
    'javascript:alert(1)',
    '/glossary',
  ].map((href) => ({ kind: 'Term', name: `<b>${href}</b>`, href }));
  await page.route('/api/find*', (route) => route.fulfill({ json: { results } }));
  await page.goto('/search');
  await field(page).pressSequentially('barrel');
  await expect(options(page)).toHaveText(['<b>/glossary</b>Term', 'All results']);
});

test('a reader narrows the results to one kind and comes back', async ({ page }) => {
  await page.goto('/search?q=gas');
  await page.getByRole('link', { name: /^Show all .*: terms$/ }).click();
  await expect(page).toHaveURL('/search?q=gas&kind=term');
  await expect(page.locator('#results h3')).toHaveCount(1);
  await expect(page.locator('#results h3')).toHaveText(/^Terms, \d+/);
  await expectNoSidewaysScrolling(page);
  await page.getByRole('link', { name: 'Show every kind' }).click();
  await expect(page).toHaveURL('/search?q=gas');
  expect(await page.locator('#results h3').count()).toBeGreaterThan(3);
});

for (const colorScheme of ['light', 'dark'] as const)
  test(`results and suggestions in the ${colorScheme} theme can be used by everybody`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const problems = async () => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      return violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`);
    };
    for (const words of ['condensate', 'dangoti refinery', 'petrol price', 'kilishi']) {
      await page.goto(`/search?q=${encodeURIComponent(words)}`);
      expect(await problems(), words).toEqual([]);
      await page.setViewportSize({ width: 320, height: 640 });
      await expectNoSidewaysScrolling(page);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      await page.setViewportSize({ width: 640, height: 640 });
      await expectNoSidewaysScrolling(page);
    }
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/search');
    await field(page).pressSequentially('condesate');
    await expect(options(page).first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    expect(await problems(), 'suggestions').toEqual([]);
    await expectNoSidewaysScrolling(page);
  });

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the form leads to the results', async ({ page }) => {
    await page.goto('/search');
    await field(page).fill('dangoti refinery');
    await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL('/search?q=dangoti+refinery');
    await expect(page.getByRole('main')).toContainText(
      'These are the results for “dangote refinery”.',
    );
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/^Dangote/);
  });
});
