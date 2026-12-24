// What a reader does with the start page in a browser. What the worker writes on other days and for
// other months is checked in tests/unit/web/pages/home.test.ts.
import type { Page, Response } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { read } from './site-data.ts';

interface Series {
  name: string;
  observations: { period: string; value: number | null }[];
}
const known = ({ observations }: Series) => observations.filter(({ value }) => value !== null);
const oil = known(read<Series>('series/combined.json'));
const [before, newest] = oil.slice(-2);

const write = (value: number | null | undefined) =>
  new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    value ?? NaN,
  );
const names = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'],
  ...['October', 'November', 'December'],
];
/** "2026-11" as a page writes it: "November 2026". */
const nameOf = (period = '') => `${names[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;

const chart = (page: Page) => page.locator('#oil');
const whole = { ratio: 1 };

test('the first screen has the finding, the exact figure, how fresh it is and three ways in', async ({
  page,
}) => {
  await page.goto('/');
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toContainText(nameOf(newest?.period));
  await expect(title).toBeInViewport(whole);
  await expect(page.locator('.lede')).toContainText(`${write(newest?.value)} kb/d`);
  await expect(page.locator('.lede')).toBeInViewport(whole);
  const ways = page.getByRole('complementary', { name: 'Where to start' }).getByRole('link');
  await expect(ways).toHaveCount(3);
  for (const way of await ways.all()) await expect(way).toBeInViewport(whole);
  await expect(page.locator('.freshness dd').first()).toBeInViewport(whole);
  await expectNoSidewaysScrolling(page);
});

test('a visit without scrolling loads less than 200 KB', async ({ page }) => {
  const responses: Response[] = [];
  page.on('response', (response) => responses.push(response));
  await page.goto('/', { waitUntil: 'networkidle' });
  const sizes = await Promise.all(responses.map(async (answer) => (await answer.body()).length));
  expect(sizes.length).toBeGreaterThan(3);
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(200_000);
});

test('a part far below loads its script when the reader comes near it', async ({ page }) => {
  const loaded: string[] = [];
  page.on('requestfinished', (request) => loaded.push(new URL(request.url()).pathname));
  const bars = () => loaded.filter((path) => path.includes('/bars.island'));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(bars()).toEqual([]);
  await page.locator('#gas').scrollIntoViewIfNeeded();
  await expect(page.locator('#gas [data-ready]')).toHaveCount(1);
  expect(bars()).toHaveLength(1);
});

test('the chart is read month by month with the keyboard and opens in the explorer', async ({
  page,
}) => {
  await page.goto('/');
  await chart(page).scrollIntoViewIfNeeded();
  await expect(chart(page).locator('[data-ready]')).toHaveCount(1);
  const readout = chart(page).locator('.chart-readout');
  await expect(readout).toContainText(write(newest?.value));
  await chart(page).getByRole('slider').press('ArrowLeft');
  await expect(readout).toContainText(nameOf(before?.period));
  await expect(readout).toContainText(write(before?.value));
  await chart(page).getByRole('link', { name: 'Open in the explorer' }).click();
  await expect(page.locator('#figures-title')).toContainText('Oil and condensate, crude oil');
});

test('a reader opens the months of a figure and comes back to the same place', async ({ page }) => {
  await page.goto('/');
  const rigs = read<Series>('series/rigs-active.json');
  const link = page.locator('.key-figures').getByRole('link', { name: rigs.name, exact: true });
  await link.click();
  await expect(page.locator('#figures-title')).toHaveText(rigs.name);
  await page.goBack();
  await expect(link).toBeInViewport();
});

test('a term in the table of figures answers to a finger and leads to its meaning', async ({
  page,
}) => {
  await page.goto('/');
  const terms = page.locator('.key-figures a[href^="/glossary/"]');
  const address = (await terms.last().getAttribute('href')) ?? '';
  // This fails if another link lies above it, however close they stand on a phone.
  for (const term of await terms.all()) await term.click({ trial: true });
  await terms.last().click();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the page has every figure, the months of the chart, the bars and the maps', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.lede')).toContainText(`${write(newest?.value)} kb/d`);
    await expect(page.getByText('The chart needs JavaScript.')).toBeVisible();
    await page.getByText('Table, files and citation').click();
    const month = chart(page).getByRole('row', { name: new RegExp(nameOf(newest?.period)) });
    await expect(month).toContainText(write(newest?.value));
    await expect(page.locator('#gas tbody tr').last()).toBeVisible();
    for (const map of await page.locator('#map svg[role="img"]').all())
      await expect(map).toBeVisible();
    await chart(page).getByRole('link', { name: 'Open in the explorer' }).click();
    await expect(page.locator('#figures-title')).toContainText('Oil and condensate, crude oil');
  });
});
