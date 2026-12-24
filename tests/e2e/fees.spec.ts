// What a reader does with the official fees in a browser. What the worker writes is checked in
// tests/unit/web/pages/fees.test.ts, and what holds for every page in every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Table {
  id: string;
  authority: string;
  rows: { id: string; item: string; amount: number | null }[];
}
const tables = readAll<Table>('fees');
const all = tables.flatMap(({ id, authority, rows }) =>
  rows.map((row) => ({ ...row, authority, place: `${id}-${row.id}` })),
);
const shortName = (authority: string) => /\(([^()]+)\)$/.exec(authority)?.[1] ?? authority;

/** A processing or service charge stands in the row of its fee. */
const isCharge = ({ id }: { id: string }) => /-(processing|service-charge)$/.test(id);
const shown = all.filter((row) => !isCharge(row));

/** The authority with the fewest fees, and one of its fees. */
const [fee] = [...tables]
  .sort((a, b) => a.rows.length - b.rows.length)
  .flatMap(({ id, rows }) =>
    all.filter(({ place }) => rows.some((row) => place === `${id}-${row.id}`)),
  );
if (!fee) throw new Error('No fees on record');
const own = shown.filter(({ authority }) => authority === fee.authority);

/** An amount that some fees have and most do not. */
const amount = all.find((row) => row.amount && row.amount >= 100_000)?.amount ?? 0;
const withAmount = shown.filter((row) => row.amount === amount);

const rows = (page: Page) => page.locator('#fees tbody tr[id]');
const row = (page: Page, place: string) => page.locator(`tr[id="${place}"]`);
const words = (page: Page) => page.getByLabel('Permit, business or amount');
const authority = (page: Page) => page.getByLabel('Authority');
const count = (page: Page) => page.locator('.live-form [role="status"]');

test('an amount from an invoice finds its fees, and the link to one marks it', async ({ page }) => {
  await page.goto('/business/fees');
  await expect(rows(page)).toHaveCount(shown.length);
  await islandsAreReady(page);
  await words(page).pressSequentially(amount.toLocaleString('en-GB'));
  await expect(count(page)).toHaveText(new RegExp(`^\\d+ of ${shown.length} fees$`));
  for (const { place } of withAmount) await expect(row(page, place)).toBeVisible();
  await expectNoSidewaysScrolling(page);

  const { place, item } = withAmount[0] ?? fee;
  const before = await row(page, place).evaluate((element) => getComputedStyle(element).boxShadow);
  await row(page, place).getByRole('link', { name: item, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#${place}$`));
  await expect(row(page, place)).not.toHaveCSS('box-shadow', before);
  await expect(row(page, place)).toBeInViewport();

  // The same address, sent to somebody else.
  await page.goto('/business');
  await page.goto(`/business/fees#${place}`);
  await expect(row(page, place)).toBeInViewport();
  await expect(row(page, place)).not.toHaveCSS('box-shadow', before);
});

test('the address of a processing fee marks the row of its fee', async ({ page }) => {
  const charge = all.find((item) => item.place.endsWith('-processing'));
  if (!charge) throw new Error('No processing fee on record');
  await page.goto(`/business/fees#${charge.place}`);
  const own = row(page, charge.place.replace(/-processing$/, ''));
  await expect(own).toBeInViewport();
  await expect(own).not.toHaveCSS('box-shadow', 'none');
});

test('an authority can be chosen with the keyboard, and one link undoes it', async ({ page }) => {
  await page.goto('/business/fees');
  await islandsAreReady(page);
  await words(page).focus();
  await page.keyboard.press('Tab');
  await expect(authority(page)).toBeFocused();
  await authority(page).selectOption(shortName(fee.authority).toLowerCase());
  await expect(rows(page)).toHaveCount(own.length);
  await expect(page).toHaveURL(
    `/business/fees?authority=${shortName(fee.authority).toLowerCase()}`,
  );
  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(rows(page)).toHaveCount(shown.length);
});

test('the businesses that pay a fee open below it, and Back returns to the same list', async ({
  page,
}) => {
  await page.goto('/business/fees');
  await islandsAreReady(page);
  const fold = page.locator('#fees details').first();
  await fold.locator('summary').click();
  const link = fold.getByRole('link').first();
  const name = (await link.innerText()).trim();
  await words(page).fill(name);
  await expect(count(page)).toHaveText(new RegExp(` of ${shown.length} fees$`));
  const found = await rows(page).count();
  expect(found).toBeLessThan(shown.length);
  const payers = rows(page).first().locator('.cost-table-source');
  if (await payers.locator('summary').count()) await payers.locator('summary').click();
  await payers.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/business(\/[a-z-]+)?$/);
  await page.goBack();
  await expect(words(page)).toHaveValue(name);
  await expect(rows(page)).toHaveCount(found);
});

test('nothing found leads on', async ({ page }) => {
  await page.goto('/business/fees');
  await words(page).fill('no-such-fee');
  await expect(page.getByText('No fee matches “no-such-fee”')).toBeVisible();
  await page.getByRole('link', { name: 'Search the whole site' }).click();
  await expect(page).toHaveURL('/search?q=no-such-fee');
});

test('a cost of a business leads to its fee', async ({ page }) => {
  await page.goto('/business');
  const [route = ''] = readAll<{ id: string }>('routes').map(({ id }) => id);
  await page.goto(`/business/${route}`);
  const link = page.locator('#first-year a[href^="/business/fees#"]').first();
  const place = ((await link.getAttribute('href')) ?? '').split('#')[1] ?? '';
  await link.click();
  await expect(page).toHaveURL(`/business/fees#${place}`);
  await expect(row(page, place)).toBeInViewport();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the button filters the fees', async ({ page }) => {
    await page.goto('/business/fees');
    await words(page).fill(fee.item);
    await authority(page).selectOption(shortName(fee.authority).toLowerCase());
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(row(page, fee.place)).toBeVisible();
    await expect(words(page)).toHaveValue(fee.item);
    expect(await rows(page).count()).toBeLessThanOrEqual(own.length);
  });
});
