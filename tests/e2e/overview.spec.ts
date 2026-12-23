import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import {
  assets,
  costRange,
  headline,
  latest,
  monthName,
  routes,
  sourceUrl,
  stateNames,
} from './site-data.ts';

test('overview shows the latest figures, the map and every business route', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Petroleum Intelligence' }),
  ).toBeVisible();

  for (const [id, label] of [
    ['combined', 'Oil and condensate'],
    ['crude', 'Crude oil only'],
    ['domestic', 'Domestic gas sales'],
  ] as const) {
    const card = page.getByRole('article').filter({ hasText: label });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(headline(id));
    await expect(card).toContainText(
      `${monthName(latest(id).period, 'short')} · ${latest(id).status}`,
    );
    await expect(card.getByRole('link')).toHaveAttribute('href', sourceUrl(id));
  }

  await expect(page.getByRole('img', { name: /monthly line chart/ })).toBeVisible();
  const map = page.getByRole('img', { name: /Nigeria map/ });
  await expect(map).toBeVisible();
  await expect(map.locator('path.state')).toHaveCount(stateNames.length);
  await expect(map.locator('.pin-group')).toHaveCount(assets.length);

  for (const route of routes) {
    const card = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: route.name, exact: true }),
    });
    await expect(card).toContainText(route.promise);
    await expect(card).toContainText(costRange(route.startup_ngn));
    await expect(card.getByRole('link')).toHaveAttribute('href', `#founders/${route.id}`);
  }
  await expectNoHorizontalOverflow(page);
});
