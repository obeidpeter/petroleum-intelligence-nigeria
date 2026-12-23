import { directoryEntry, expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import {
  assets,
  costRange,
  headline,
  latest,
  metrics,
  monthName,
  routes,
  sources,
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

test('atlas draws every state and lists every asset', async ({ page }) => {
  await page.goto('/#atlas');
  await expect(page.getByRole('heading', { level: 1, name: 'Infrastructure atlas' })).toBeVisible();

  const map = page.getByRole('group', { name: /Nigeria map/ });
  await expect(map).toBeVisible();
  const shapes = map.locator('path.state');
  await expect(shapes).toHaveCount(stateNames.length);
  const drawn = await shapes.evaluateAll((paths) =>
    paths
      .filter((path) => {
        const box = path.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      })
      .map((path) => path.querySelector('title')?.textContent),
  );
  expect(drawn.toSorted()).toEqual(stateNames.toSorted());
  await expect(map.getByRole('button')).toHaveCount(assets.length);
  await expect(map.locator('path.route')).toHaveCount(assets.filter((asset) => asset.route).length);

  const directory = page.getByRole('region', { name: 'Asset directory' });
  await expect(directory.getByRole('button')).toHaveCount(assets.length);
  for (const asset of assets) {
    const entry = directoryEntry(page, asset.name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(asset.geography);
  }
  await expectNoHorizontalOverflow(page);
});

test('assistant page offers the question form and sample questions', async ({ page }) => {
  await page.goto('/#assistant');
  await expect(page.getByRole('heading', { level: 1, name: 'Evidence assistant' })).toBeVisible();
  await expect(page.getByLabel('Your question')).toBeEditable();
  await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
  await expect(page.getByRole('complementary').getByRole('button')).not.toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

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

test('sources page links every source and defines every series', async ({ page }) => {
  await page.goto('/#sources');
  await expect(page.getByRole('heading', { level: 1, name: 'Sources & methods' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(sources.length);
  for (const source of sources) {
    const heading = page.getByRole('heading', { name: source.title, exact: true });
    await expect(heading.getByRole('link')).toHaveAttribute('href', source.url);
  }
  for (const [id, metric] of Object.entries(metrics)) {
    await expect(page.getByRole('cell', { name: `${id} · ${metric.name}` })).toBeVisible();
  }
  await expectNoHorizontalOverflow(page);
});
