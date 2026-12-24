// What a reader does with the changes in a browser. What the worker writes is checked in
// tests/unit/web/pages/changes.test.ts, and what holds for every page in every-page.spec.ts.
import { expect, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Change {
  id: string;
  title: string;
  kind: string;
  links?: string[];
}
const changes = readAll<Change>('changes');

test('a link from the feed or the home page leads to its change', async ({ page }) => {
  for (const { id, title } of changes) {
    await page.goto(`/changes#${id}`);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeInViewport();
  }
});

test('a correction is one step away from the top', async ({ page }) => {
  const correction = changes.find(({ kind }) => kind === 'correction');
  test.skip(!correction, 'There is no correction among the changes.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/changes');
  const link = page.getByRole('complementary').getByRole('link', { name: correction?.title ?? '' });
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(`/changes#${correction?.id}`);
  await expect(page.getByRole('heading', { name: correction?.title ?? '' })).toBeInViewport();
});

test('the feed that the page offers is one', async ({ page, request }) => {
  await page.goto('/changes');
  const address = await page.getByRole('link', { name: 'Feed of changes' }).getAttribute('href');
  const feed = await request.get(address ?? '');
  expect(feed.ok()).toBe(true);
  expect(await feed.text()).toContain('<feed');
});
