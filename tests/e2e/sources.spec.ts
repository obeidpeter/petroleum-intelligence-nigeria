// What a reader does with the sources in a browser. What the worker writes is checked in
// tests/unit/web/pages/sources.test.ts, and what holds for every page in every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Source {
  id: string;
  title: string;
  kind: string;
  publisherId: string;
}
const sources = readAll<Source>('sources');
const laws = sources.filter(({ kind }) => kind === 'legal');

const list = (page: Page) => page.locator('#sources tbody tr');
const count = (page: Page) => page.locator('.live-form [role="status"]');
const words = (page: Page) => page.getByLabel('Title or publisher');
const kind = (page: Page) => page.getByLabel('Kind');
const parts = (page: Page) => page.getByRole('navigation', { name: 'Pages of the list' });

test('a reader finds a document while typing, opens it and comes back to the list', async ({
  page,
}) => {
  await page.goto('/sources');
  await expect(count(page)).toHaveText(`${sources.length} sources`);
  await words(page).pressSequentially('petroleum industry act');
  await expect(list(page).first()).toContainText('Petroleum Industry Act, 2021');
  await expect(page).toHaveURL('/sources?q=petroleum+industry+act');
  await list(page).first().getByRole('link').click();
  await expect(page).toHaveURL('/sources/pia-2021');
  await expect(page.getByRole('link', { name: 'Open the source' })).toBeInViewport();
  // What relies on it is there, and a long part of it opens on demand.
  const terms = page.locator('#supports details').filter({ hasText: 'Glossary' });
  await expect(terms.getByRole('table')).toBeHidden();
  await terms.locator('summary').click();
  await expect(terms.getByRole('link', { name: 'Royalty', exact: true })).toBeVisible();
  await expectNoSidewaysScrolling(page);
  await page.goBack();
  await expect(words(page)).toHaveValue('petroleum industry act');
});

test('the next part of the list keeps the kind, and a new kind begins at the first part', async ({
  page,
}) => {
  await page.goto('/sources');
  await kind(page).selectOption('reference');
  await expect(page).toHaveURL('/sources?kind=reference');
  await parts(page).getByRole('link', { name: /^Next/ }).click();
  await expect(page).toHaveURL('/sources?kind=reference&part=2');
  await expect(page.locator('.sources-parts')).toContainText('This is page 2 of');
  await kind(page).selectOption('legal');
  await expect(page).toHaveURL('/sources?kind=legal');
  await expect(count(page)).toHaveText(`${laws.length} of ${sources.length} sources`);
  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(count(page)).toHaveText(`${sources.length} sources`);
  await expect(page).toHaveURL('/sources');
});

test('nothing found leads on', async ({ page }) => {
  await page.goto('/sources?kind=geodata');
  await words(page).fill('nuprc');
  await expect(page.getByText('No source of the kind “Map data” matches “nuprc”')).toBeVisible();
  await page.getByRole('link', { name: 'Look in all kinds' }).click();
  await expect(page).toHaveURL('/sources?q=nuprc');
  const own = sources.filter(({ publisherId }) => publisherId === 'nuprc');
  expect(await list(page).count()).toBeGreaterThanOrEqual(Math.min(own.length, 50));
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the filters are a form, and the list has its parts', async ({ page }) => {
    await page.goto('/sources?part=2');
    await kind(page).selectOption('legal');
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(page).toHaveURL(/\/sources\?(q=&)?kind=legal$/);
    await expect(count(page)).toHaveText(`${laws.length} of ${sources.length} sources`);
    await list(page).first().getByRole('link').click();
    await expect(
      page.getByRole('heading', { name: 'What it supports on this site' }),
    ).toBeVisible();
  });
});
