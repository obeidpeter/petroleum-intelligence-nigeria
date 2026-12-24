// What a reader does with the pages about businesses in a browser. What the worker writes for each
// choice is checked in tests/unit/web/pages/business.test.ts, and what holds for every page in
// every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface FeeRef {
  table: string;
  row: string;
  /** How many times the fee is paid, such as twice for two years. */
  quantity?: number;
}
interface When {
  choice: string;
  option: string;
}
interface Route {
  id: string;
  name: string;
  choices?: {
    id: string;
    label: string;
    options: { id: string; label: string }[];
    start: string[];
  }[];
  permits: { id: string; title: string; when?: When }[];
  costs?: {
    id: string;
    label: string;
    basis: string;
    fee?: FeeRef;
    when?: When;
    optional?: true;
  }[];
}
interface FeeTable {
  id: string;
  rows: { id: string; amount?: number; currency?: string }[];
}
const routes = readAll<Route>('routes');
const tables = readAll<FeeTable>('fees');
const routeOf = (id: string) => {
  const route = routes.find((one) => one.id === id);
  if (!route) throw new Error(`No route ${id}`);
  return route;
};

/** The plant that refills cylinders has one choice of a size, and quotes for each. */
const plant = routeOf('lpg-refilling-plant');
const [size] = plant.choices ?? [];
if (!size) throw new Error('The plant has no choice');
const [first, second, third] = size.options;
if (!first || !second || !third) throw new Error('The plant has too few sizes');
/** The station and the workshop are boxes, of which one is ticked at the start. */
const cng = routeOf('cng-refuelling');

const applies = (when: When | undefined, option: string) => !when || when.option === option;
const naira = (amount: number) => `₦${amount.toLocaleString('en-GB')}`;

/** The naira fees that a plant of this size owes, added up by hand from the records. */
const feesOf = (option: string) =>
  (plant.costs ?? [])
    .filter((cost) => cost.basis === 'statutory' && !cost.optional && applies(cost.when, option))
    .reduce((sum, { fee }) => {
      const row = tables
        .find(({ id }) => id === fee?.table)
        ?.rows.find(({ id }) => id === fee?.row);
      if (row?.amount === undefined || row.currency !== 'NGN') throw new Error('No naira fee');
      return sum + row.amount * (fee?.quantity ?? 1);
    }, 0);
const stepsOf = (option: string) =>
  plant.permits.filter(({ when }) => applies(when, option)).map(({ title }) => title);
const quotesOf = (option: string) =>
  (plant.costs ?? []).filter(({ basis, when }) => basis === 'quote' && applies(when, option));

const answer = (page: Page) => page.locator('.business-answer .lede');
const steps = (page: Page) => page.locator('.steps h3');
const heard = (page: Page) => page.locator('.live-form [role="status"]');
const quotes = (page: Page) => page.locator('[data-island="business/quotes"]');
const fields = (page: Page) => quotes(page).getByRole('textbox');
const total = (page: Page) => quotes(page).locator('.cost-table-sum');

/** The table of the quotes starts when it comes near the screen. */
async function openQuotes(page: Page) {
  await quotes(page).scrollIntoViewIfNeeded();
  await expect(quotes(page)).toHaveAttribute('data-ready');
}

test('a reader says what they want to do and gets the page for it', async ({ page }) => {
  await page.goto('/business');
  await expect(page.locator('#tasks .link-list a').first()).toBeInViewport();
  await page
    .locator('#tasks')
    .getByRole('link', { name: 'Convert vehicles to run on CNG' })
    .click();
  await expect(page).toHaveURL('/business/cng-refuelling?business=workshop');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CNG');
  await expectNoSidewaysScrolling(page);
});

test('a choice changes the steps, the sums and the address together', async ({ page }) => {
  await page.goto(`/business/${plant.id}`);
  await islandsAreReady(page);
  await expect(answer(page)).toContainText(naira(feesOf(size.start[0] ?? '')));
  await page.getByText(third.label, { exact: true }).click();
  await expect(answer(page)).toContainText(naira(feesOf(third.id)));
  await expect(steps(page)).toHaveText(stepsOf(third.id));
  await expect(page.locator('#first-year .cost-table-sum').first()).toContainText(
    naira(feesOf(third.id)),
  );
  await expect(page).toHaveURL(`/business/${plant.id}?${size.id}=${third.id}`);
  await expect(heard(page)).toContainText(naira(feesOf(third.id)));
  await expectNoSidewaysScrolling(page);

  // The same address, opened by someone else.
  await page.reload();
  await expect(answer(page)).toContainText(naira(feesOf(third.id)));
  await page.getByRole('link', { name: 'Go back to the first choice' }).click();
  await expect(page).toHaveURL(`/business/${plant.id}`);
  await expect(answer(page)).toContainText(naira(feesOf(size.start[0] ?? '')));
});

test('quoted prices are added, and stay after a choice, a jump and a reload', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.goto(`/business/${plant.id}`);
  await openQuotes(page);
  const count = quotesOf(size.start[0] ?? '').length;
  await expect(fields(page)).toHaveCount(count);
  await expect(total(page)).toContainText(`${count} of ${count} quotes are missing`);

  await fields(page).first().fill('2,500,000');
  await fields(page).nth(1).fill('400000');
  const typed = 2_900_000;
  await expect(total(page)).toContainText(naira(feesOf(size.start[0] ?? '') + typed));
  await expect(total(page)).toContainText(`${count - 2} of ${count} quotes are missing`);
  // The fees by themselves stay as they are.
  await expect(answer(page)).toContainText(naira(feesOf(size.start[0] ?? '')));
  await expect(page).toHaveURL(/#quotes=[a-z-]+:2500000,[a-z-]+:400000$/);

  await page.getByText(second.label, { exact: true }).click();
  await expect(answer(page)).toContainText(naira(feesOf(second.id)));
  await openQuotes(page);
  await expect(fields(page).first()).toHaveValue('2,500,000');
  await expect(total(page)).toContainText(naira(feesOf(second.id) + typed));

  await page.locator('.business-facts').getByRole('link').first().click();
  await expect(page).toHaveURL(/#quotes=[a-z-]+:2500000,[a-z-]+:400000$/);
  await page.reload();
  await openQuotes(page);
  await expect(fields(page).nth(1)).toHaveValue('400,000');
  await expect(total(page)).toContainText(naira(feesOf(second.id) + typed));

  await page.getByRole('link', { name: 'Go back to the first choice' }).click();
  await expect(answer(page)).toContainText(naira(feesOf(size.start[0] ?? '')));
  await openQuotes(page);
  await expect(total(page)).toContainText(naira(feesOf(size.start[0] ?? '') + typed));

  await page.emulateMedia({ media: 'print' });
  await expect(quotes(page).locator('.print-only').first()).toHaveText('₦2,500,000');
  // No server gets to see a price.
  expect(asked.filter((url) => /2500000|2,500,000|400000/.test(url))).toEqual([]);
});

test('what is no amount is named when the reader leaves the field', async ({ page }) => {
  await page.goto(`/business/${plant.id}`);
  await openQuotes(page);
  const field = fields(page).first();
  await field.fill('two million');
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  await page.keyboard.press('Tab');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(quotes(page)).toContainText('It has to be a number from 0 to');
  await expect(total(page)).toContainText(naira(feesOf(size.start[0] ?? '')));
});

test('what is no amount is also said to a reader who stays in the field', async ({ page }) => {
  await page.goto(`/business/${plant.id}`);
  await openQuotes(page);
  const field = fields(page).first();
  const status = quotes(page).locator('[role="status"]');
  await field.fill('two million');
  await expect(status).toContainText('It has to be a number from 0 to');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('2000000');
  await expect(status).toContainText('Total so far');
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
});

test('prices in the address are on paper, also when nobody has scrolled', async ({ page }) => {
  const [cost] = quotesOf(size.start[0] ?? '');
  if (!cost) throw new Error('The plant has no quote');
  await page.goto(`/business/${plant.id}#quotes=${cost.id}:2500000`);
  await expect(quotes(page)).toHaveAttribute('data-ready');
  await expect(quotes(page)).not.toBeInViewport();
  await page.emulateMedia({ media: 'print' });
  await expect(quotes(page).locator('.print-only').first()).toHaveText('₦2,500,000');
  await expect(total(page)).toContainText(naira(feesOf(size.start[0] ?? '') + 2_500_000));
});

test('the last box can be unticked, and that is a choice like any other', async ({ page }) => {
  const [choice] = cng.choices ?? [];
  if (!choice) throw new Error('The route has no choice');
  const box = (id: string) =>
    page.getByRole('checkbox', {
      name: choice.options.find((option) => option.id === id)?.label ?? '',
    });
  await page.goto(`/business/${cng.id}`);
  await islandsAreReady(page);
  const [start = ''] = choice.start;
  await box(start).uncheck();
  await expect(page).toHaveURL(`/business/${cng.id}?${choice.id}=none`);
  await expect(answer(page)).toContainText('None of the permits is chosen');
  await page.reload();
  await expect(box(start)).not.toBeChecked();

  const other = choice.options.find(({ id }) => id !== start)?.id ?? '';
  await box(other).check();
  await expect(page).toHaveURL(`/business/${cng.id}?${choice.id}=${other}`);
  await expect(answer(page)).not.toContainText('None of the permits');
});

test('the keyboard alone is enough', async ({ page }) => {
  await page.goto(`/business/${plant.id}`);
  await islandsAreReady(page);
  await page.getByRole('radio', { name: first.label }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: second.label })).toBeFocused();
  await expect(answer(page)).toContainText(naira(feesOf(second.id)));
  // The new texts have not taken the reader away from the choice.
  await expect(page.getByRole('radio', { name: second.label })).toBeFocused();
  // The licence in the first answer leads to its step.
  const licence = page.locator('.business-facts').getByRole('link').first();
  for (let presses = 0; presses < 12; presses += 1) {
    await page.keyboard.press('Tab');
    if (await licence.evaluate((link) => link === document.activeElement)) break;
  }
  await expect(licence).toBeFocused();
  await page.keyboard.press('Enter');
  const target = (await licence.getAttribute('href')) ?? '';
  await expect(page.locator(target)).toBeInViewport();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the choice is a form with a button, and prices are for paper', async ({ page }) => {
    await page.goto(`/business/${plant.id}`);
    await page.getByText(second.label, { exact: true }).click();
    await page.getByRole('button', { name: 'Show the page for this choice' }).click();
    await expect(page).toHaveURL(`/business/${plant.id}?${size.id}=${second.id}`);
    await expect(answer(page)).toContainText(naira(feesOf(second.id)));
    await expect(steps(page)).toHaveText(stepsOf(second.id));
    await expect(fields(page)).toHaveCount(0);
    await expect(quotes(page).getByText('To be quoted', { exact: true }).nth(1)).toBeVisible();
  });

  test('no box ticked is an answer as well', async ({ page }) => {
    await page.goto(`/business/${cng.id}`);
    for (const box of await page.getByRole('checkbox', { checked: true }).all())
      await box.uncheck();
    await page.getByRole('button', { name: 'Show the page for this choice' }).click();
    await expect(answer(page)).toContainText('None of the permits is chosen');
    await page.getByRole('checkbox').last().check();
    await page.getByRole('button', { name: 'Show the page for this choice' }).click();
    await expect(answer(page)).not.toContainText('None of the permits');
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);
  });
});
