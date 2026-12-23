import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import { costRange, routes } from './site-data.ts';

test('entrepreneur hub shows every business route in the cards and the table', async ({ page }) => {
  await page.goto('/#founders');
  await expect(page.getByRole('heading', { level: 1, name: 'Entrepreneur hub' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(routes.length);
  for (const route of routes) {
    const card = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: route.name, exact: true }),
    });
    await expect(card).toContainText(route.promise);
    await expect(card).toContainText(costRange(route.startup_ngn));
    const row = page.getByRole('row').filter({
      has: page.getByRole('link', { name: route.name, exact: true }),
    });
    await expect(row).toContainText(costRange(route.startup_ngn));
    await expect(row.getByRole('link')).toHaveAttribute('href', `#founders/${route.id}`);
  }
  await expectNoHorizontalOverflow(page);
});
