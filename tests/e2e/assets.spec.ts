// What a reader does with the page of a facility in a browser. What the worker writes is checked in
// tests/unit/web/pages/assets.test.ts, and what holds for every page in every-page.spec.ts.
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Asset {
  id: string;
  name: string;
  layer: string;
  states: string[];
  offshore: boolean;
  evidence: unknown[];
}
const assets = readAll<Asset>('assets');
const longest = assets.reduce((a, b) => (b.name.length > a.name.length ? b : a));
const best = assets.reduce((a, b) => (b.evidence.length > a.evidence.length ? b : a));

test('the table of the evidence is readable on a phone, also with large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const { id, evidence } of [longest, best]) {
    await page.goto(`/assets/${id}`);
    const rows = page.locator('#evidence tbody tr');
    expect(await rows.count()).toBeGreaterThanOrEqual(evidence.length);
    await expect(rows.first().getByRole('link', { name: 'About this source' })).toBeVisible();
    await expectNoSidewaysScrolling(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await expectNoSidewaysScrolling(page);
  }
});

test('a record can be cited, and leads to the large map with itself chosen', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/assets/${best.id}`);
  await page.getByRole('button', { name: 'Copy the citation' }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(`record of ${best.name}, checked on`);
  expect(copied).toContain(`/assets/${best.id}`);
  await page.getByRole('link', { name: 'Open on the map' }).click();
  await expect(page).toHaveURL(new RegExp(`^[^?]*/map[?/].*${best.id}`));
  await expect(page.getByRole('heading', { name: best.name }).first()).toBeVisible();
});

test('the address of the facilities without a name leads to their list', async ({ page }) => {
  await page.goto('/assets');
  await expect(page).toHaveURL(/\/map\?view=list/);
});

test('the name of a facility in a list is easy to press on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The record with the most to say can be at sea, and then it has no state.
  const [state] = assets.flatMap(({ states }) => states);
  for (const address of ['/map?view=list', `/states/${state}`]) {
    await page.goto(address);
    const names = page.locator('main th .layer-shape a');
    expect(await names.count(), address).toBeGreaterThan(0);
    const heights = await names.evaluateAll((all) =>
      all.map((one) => one.getBoundingClientRect().height),
    );
    expect(Math.min(...heights), address).toBeGreaterThanOrEqual(43.5);
  }
});
