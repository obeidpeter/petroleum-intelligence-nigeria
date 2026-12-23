import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import { metrics, sources } from './site-data.ts';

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
