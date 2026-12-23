// What a reader does with the glossary in a browser. What the worker writes is checked in
// tests/unit/web/pages/glossary.test.ts, and what holds for every page in every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Term {
  id: string;
  term: string;
  category: string;
}
const terms = readAll<Term>('glossary');
const inGas = terms.filter(({ category }) => category === 'gas');

const list = (page: Page) => page.locator('#terms dt');
const count = (page: Page) => page.locator('.live-form [role="status"]');
const words = (page: Page) => page.getByLabel('Term or abbreviation');
const subject = (page: Page) => page.getByLabel('Subject');
const converter = (page: Page) => page.locator('#converter');
const amount = (page: Page) => converter(page).getByLabel('Amount');
const unit = (page: Page) => converter(page).getByLabel('Unit', { exact: true });
const result = (page: Page, name: string) =>
  converter(page)
    .locator('dl > div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .locator('dd');

/** The converter starts when it comes near the screen. */
async function openConverter(page: Page, address = '/glossary') {
  await page.goto(address);
  await converter(page).scrollIntoViewIfNeeded();
  await expect(converter(page).locator('[data-island]')).toHaveAttribute('data-ready');
}

test('a reader finds a term while typing, opens it and comes back to the list', async ({
  page,
}) => {
  await page.goto('/glossary');
  await expect(list(page)).toHaveCount(terms.length);
  await words(page).pressSequentially('barrel');
  await expect(count(page)).toHaveText(new RegExp(`^\\d+ of ${terms.length} terms$`));
  await expect(list(page).first()).toHaveText('Barrel');
  await expect(page).toHaveURL('/glossary?q=barrel');
  await list(page).first().getByRole('link').click();
  await expect(page).toHaveURL('/glossary/barrel');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Barrel');
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
  await expectNoSidewaysScrolling(page);
  await page.goBack();
  await expect(words(page)).toHaveValue('barrel');
  await expect(list(page).first()).toHaveText('Barrel');
});

test('a subject can be chosen with the keyboard, and the link to all terms undoes it', async ({
  page,
}) => {
  await page.goto('/glossary');
  await islandsAreReady(page);
  await words(page).focus();
  await page.keyboard.press('Tab');
  await expect(subject(page)).toBeFocused();
  await subject(page).selectOption('gas');
  await expect(list(page)).toHaveCount(inGas.length);
  await expect(page).toHaveURL('/glossary?category=gas');
  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(list(page)).toHaveCount(terms.length);
});

test('nothing found leads on', async ({ page }) => {
  await page.goto('/glossary?category=units');
  await words(page).fill('flare');
  await expect(page.getByText('No term about “Units” matches “flare”')).toBeVisible();
  await page.getByRole('link', { name: 'Look in all subjects' }).click();
  await expect(page).toHaveURL('/glossary?q=flare');
  await expect(list(page)).not.toHaveCount(0);
});

test('a letter leads to its terms', async ({ page }) => {
  await page.goto('/glossary');
  const letters = page.getByRole('navigation', { name: 'Letters' });
  await letters.getByRole('link', { name: 'R', exact: true }).click();
  await expect(page).toHaveURL('/glossary#letter-r');
  await expect(page.getByRole('heading', { name: 'R', exact: true })).toBeInViewport();
});

test('the converter follows the keys, and its address shows the same again', async ({ page }) => {
  await openConverter(page);
  await expect(result(page, 'litres')).toHaveText('about 159');
  await amount(page).focus();
  await page.keyboard.type('1,716.74');
  await page.keyboard.press('Tab');
  await expect(unit(page)).toBeFocused();
  await unit(page).selectOption('thousand-barrels');
  await expect(converter(page)).toContainText('1,716.74 thousand barrels (kb) in other units:');
  await expect(result(page, 'barrels')).toHaveText('1.71674 million');
  await expect(result(page, 'litres')).toHaveText('about 273 million');
  // Two of the results are enough for the ear.
  await expect(converter(page).getByRole('status')).toHaveText(
    '1,716.74 thousand barrels (kb): 1.71674 million barrels, or about 273 million litres.',
  );
  await expect(page).toHaveURL('/glossary?amount=1,716.74&unit=thousand-barrels');
  await expectNoSidewaysScrolling(page);

  await openConverter(page, page.url());
  await expect(amount(page)).toHaveValue('1,716.74');
  await expect(unit(page)).toHaveValue('thousand-barrels');
  await expect(result(page, 'litres')).toHaveText('about 273 million');
});

test('the note says what is only a rule of thumb for the unit', async ({ page }) => {
  await openConverter(page);
  await expect(converter(page)).toContainText('Tonnes are only a rule of thumb.');
  await unit(page).selectOption('bscf');
  await expect(converter(page)).toContainText('Barrels of oil equivalent are only a rule of thumb');
  await expect(converter(page)).not.toContainText('Tonnes are only a rule of thumb.');
  await expect(result(page, 'barrels of oil equivalent')).toHaveText('about 167,000');
});

test('an amount that is no number is named beside the field', async ({ page }) => {
  await openConverter(page);
  await amount(page).fill('12 barrels');
  await expect(amount(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(amount(page)).toHaveAccessibleDescription(
    /^It has to be a number from 0 to 1 trillion/,
  );
  await expect(converter(page).getByRole('status')).toHaveText(/^It has to be a number/);
  await expect(converter(page).locator('dl')).toHaveCount(0);
  await amount(page).fill('12');
  await expect(amount(page)).not.toHaveAttribute('aria-invalid');
  await expect(result(page, 'litres')).toHaveText('about 1,910');
});

test('a number that is half typed is no mistake yet', async ({ page }) => {
  await openConverter(page);
  await amount(page).focus();
  const shown: string[] = [];
  for (const key of '1,716.74') {
    await page.keyboard.type(key);
    shown.push(await converter(page).locator('dl').innerText());
    await expect(amount(page)).not.toHaveAttribute('aria-invalid');
  }
  // While it is no number, the results of the last one stay, under its own name.
  expect(new Set(shown).size).toBe(4);
  await expect(converter(page)).toContainText('1,716.74 barrels in other units:');
  // Leaving the field ends the number.
  await amount(page).fill('1,7');
  await page.keyboard.press('Tab');
  await expect(amount(page)).toHaveAttribute('aria-invalid', 'true');
});

test('the converter still works as a form when its own script does not load', async ({
  page,
  pageErrors,
}) => {
  await page.route(/converter\.island/, (route) => route.abort());
  await page.goto('/glossary');
  await converter(page).scrollIntoViewIfNeeded();
  await expect(converter(page)).toContainText('did not load');
  await amount(page).fill('500');
  await converter(page).getByRole('button', { name: 'Convert' }).click();
  await expect(page).toHaveURL(/amount=500/);
  await expect(result(page, 'litres')).toHaveText('about 79,500');
  expect(pageErrors.splice(0).length).toBeGreaterThan(0);
});

test('a value that the page does not have is gone from the address after a change', async ({
  page,
}) => {
  await page.goto('/glossary?category=foo&unit=bar&amount=5');
  const notices = page.locator('[data-notices] p');
  await expect(notices).toHaveCount(2);
  await subject(page).selectOption('gas');
  await expect(list(page)).toHaveCount(inGas.length);
  await expect(page).toHaveURL('/glossary?category=gas&amount=5&unit=barrels');
  // The other one is about the converter.
  await expect(notices).toHaveText([/asks for the unit “bar”/]);
  await notices.getByRole('link', { name: 'Go to the converter' }).click();
  await expect(converter(page).locator('[data-island]')).toHaveAttribute('data-ready');
  await unit(page).selectOption('litres');
  await expect(page).toHaveURL('/glossary?amount=5&unit=litres&category=gas#converter');
  await expect(notices).toHaveCount(0);
});

test('the filters and the converter share the address', async ({ page }) => {
  await openConverter(page, '/glossary?amount=5');
  await subject(page).selectOption('gas');
  await expect(list(page)).toHaveCount(inGas.length);
  await expect(page).toHaveURL('/glossary?category=gas&amount=5');
  await amount(page).fill('6');
  await expect(page).toHaveURL('/glossary?amount=6&category=gas');
  await subject(page).selectOption('');
  await expect(page).toHaveURL('/glossary?amount=6');
  await expect(amount(page)).toHaveValue('6');
});

test('below the list, the converter has a link at the top of the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/glossary');
  await page.getByRole('main').getByRole('link', { name: 'Convert units' }).click();
  await expect(page).toHaveURL('/glossary#converter');
  await expect(amount(page)).toBeInViewport();
});

test('beside the list, the keyboard reaches the converter without every term', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/glossary');
  const jump = page.getByRole('main').getByRole('link', { name: 'Convert units' });
  expect((await jump.locator('..').boundingBox())?.height).toBe(1);
  await page.getByRole('link', { name: 'Skip to the page' }).press('Enter');
  await page.keyboard.press('Tab');
  await expect(jump).toBeFocused();
  expect((await jump.boundingBox())?.height).toBeGreaterThan(20);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(amount(page)).toBeFocused();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the filters and the converter are forms, and each keeps the values of the other', async ({
    page,
  }) => {
    await page.goto('/glossary');
    await subject(page).selectOption('gas');
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(list(page)).toHaveCount(inGas.length);
    await amount(page).fill('8.19');
    await unit(page).selectOption('bscf');
    await converter(page).getByRole('button', { name: 'Convert' }).click();
    await expect(result(page, 'barrels of oil equivalent')).toHaveText('about 1.37 million');
    await expect(list(page)).toHaveCount(inGas.length);
    await words(page).fill('flare');
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(amount(page)).toHaveValue('8.19');
    await expect(list(page)).not.toHaveCount(inGas.length);
  });
});
