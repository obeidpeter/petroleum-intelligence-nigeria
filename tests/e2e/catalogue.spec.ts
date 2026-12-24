// What a reader does with the catalogue in a browser. What the worker writes is checked in
// tests/unit/web/pages/catalogue.test.ts, and what holds for every page in every-page.spec.ts.
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Series {
  id: string;
  name: string;
  observations: { period: string; value: number | null }[];
}
const series = readAll<Series>('series');
const gas = series.find(({ id }) => id === 'gas');

const row = (page: Page, id: string) =>
  page.getByRole('row').filter({ has: page.locator(`th > a[href="/catalogue/${id}"]`) });

test('a reader goes to a group, opens a series and takes the file', async ({ page }) => {
  await page.goto('/catalogue');
  const groups = page.getByRole('navigation', { name: 'Groups' });
  await groups.getByRole('link', { name: 'Gas', exact: true }).click();
  await expect(page).toHaveURL('/catalogue#gas');
  await expect(page.getByRole('heading', { name: 'Gas', exact: true })).toBeInViewport();
  const link = row(page, 'gas').getByRole('rowheader').getByRole('link').first();
  const name = await link.innerText();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page
      .locator('.catalogue-take')
      .getByRole('link', { name: /spreadsheet/ })
      .click(),
  ]);
  expect(download.suggestedFilename()).toBe('gas.csv');
  const file = await readFile(await download.path(), 'utf8');
  const figures = gas?.observations.filter(({ value }) => value !== null) ?? [];
  expect(file).toContain(figures.at(-1)?.period);
});

for (const width of [390, 768, 1440])
  test(`a strip stands below its years on a screen of ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/catalogue');
    const strip = await row(page, 'gas').locator('svg.months').boundingBox();
    // A phone hides the head of the table and has the years above it.
    const place = width < 720 ? '.catalogue-years' : 'thead';
    const years = await page.locator(`#gas ${place} .year-scale`).boundingBox();
    expect(strip && years).not.toBeNull();
    // A block has to stand below its year, and above nothing else.
    expect(Math.abs((strip?.x ?? 0) - (years?.x ?? 0))).toBeLessThan(1.5);
    expect(Math.abs((strip?.width ?? 0) - (years?.width ?? 0))).toBeLessThan(1.5);
    await expectNoSidewaysScrolling(page);
  });

test('no line of a row covers another one on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/catalogue');
  const boxes = await row(page, 'gas').evaluate((element) =>
    [...element.querySelectorAll('svg.months, .table-below, .catalogue-files')].map((part) => {
      const { top, bottom, left, right } = part.getBoundingClientRect();
      return { top, bottom, left, right };
    }),
  );
  expect(boxes.length).toBeGreaterThan(4);
  for (const [index, a] of boxes.entries())
    for (const b of boxes.slice(index + 1)) {
      const isBeside = a.right <= b.left || b.right <= a.left;
      expect(isBeside || a.bottom <= b.top + 1 || b.bottom <= a.top + 1).toBe(true);
    }
});

test('the chart of a series leads to the explorer with the series in it', async ({ page }) => {
  await page.goto('/catalogue/gas');
  const link = page.getByRole('link', { name: 'Open in the explorer' });
  await expect(link).toHaveAttribute('href', /^\/explore\?.*\bgas\b/);
});

test('the earlier files of a publisher open with the keyboard', async ({ page }) => {
  await page.goto('/catalogue/petrol-imports');
  const fold = page.locator('#publisher-files details');
  await expect(fold.getByRole('table')).toBeHidden();
  await fold.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(fold.getByRole('table')).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the figures of every month can be read', async ({ page }) => {
    await page.goto('/catalogue/gas');
    await page.locator('.catalogue-volumes summary').click();
    const rows = page.locator('.catalogue-volumes tbody tr');
    await expect(rows).toHaveCount(gas?.observations.length ?? 0);
    await expect(rows.first()).toBeVisible();
  });
});
