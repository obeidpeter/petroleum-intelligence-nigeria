// What a reader does with the calendar in a browser. What the worker writes is checked in
// tests/unit/web/pages/calendar.test.ts, and what holds for every page in every-page.spec.ts.
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Event {
  id: string;
  kind: string;
  title: string;
}
const events = readAll<Event>('calendar');
const levies = events.filter(({ kind }) => kind === 'levy');

const kind = (page: Page) => page.getByLabel('Kind of date');
const count = (page: Page) => page.locator('.live-form [role="status"]');
const next = (page: Page) => page.locator('#next .dated-list > li');

test('a kind leaves its own dates at once, and the address shows the same again', async ({
  page,
}) => {
  await page.goto('/calendar');
  await islandsAreReady(page);
  await kind(page).focus();
  await kind(page).selectOption('levy');
  await expect(count(page)).toHaveText(`${levies.length} of ${events.length} dates`);
  await expect(page).toHaveURL('/calendar?kind=levy');
  const titles = levies.map(({ title }) => title);
  for (const link of await next(page).getByRole('link').all())
    expect(titles).toContain(await link.textContent());
  await expect(kind(page)).toBeFocused();
  await page.reload();
  await expect(kind(page)).toHaveValue('levy');
  await expect(count(page)).toHaveText(`${levies.length} of ${events.length} dates`);
  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(count(page)).toHaveText(`${events.length} dates`);
});

test('the next date leads to everything about it, and from there to the rule', async ({ page }) => {
  await page.goto('/calendar');
  const link = next(page).first().getByRole('link');
  const title = (await link.textContent()) ?? '';
  await link.click();
  const id = new URL(page.url()).hash;
  const entry = page.locator(`#year ${id}`);
  await expect(entry).toBeInViewport();
  await expect(entry).toContainText(title);
  await page
    .locator('#year')
    .getByRole('link', { name: /^Guide: / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/guide\//);
});

test('a month leads to its dates', async ({ page }) => {
  await page.goto('/calendar');
  const months = page.getByRole('navigation', { name: 'Months' }).getByRole('link');
  await months.last().click();
  const last = page.locator('.calendar-month').last();
  await expect(last.getByRole('heading', { level: 3 })).toBeInViewport();
  await expectNoSidewaysScrolling(page);
});

test('a date is saved as a file for a calendar program', async ({ page }) => {
  await page.goto('/calendar');
  const link = page.getByRole('link', { name: /^Add to your calendar: / }).first();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toMatch(/^[a-z0-9-]+\.ics$/);
  const text = await readFile(await download.path(), 'utf8');
  expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  // One event or series, and the name of the program would hide a wrong one.
  const title = ((await link.getAttribute('aria-label')) ?? '').replace(/^[^:]+: /, '');
  expect(text.replace(/\r\n /g, '')).toContain(title.replace(/([,;])/g, '\\$1'));
});

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });

  test('the filter works with its button', async ({ page }) => {
    await page.goto('/calendar');
    await kind(page).selectOption('levy');
    await page.locator('.live-form').getByRole('button').click();
    await expect(page).toHaveURL(/\/calendar\?kind=levy/);
    await expect(count(page)).toHaveText(`${levies.length} of ${events.length} dates`);
  });
});
