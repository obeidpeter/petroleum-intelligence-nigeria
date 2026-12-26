// Exercise the real page and worker. Only the one deliberate network failure is intercepted.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';

const first = 'Crude oil production in January 2025?';
const short = 'And in April?';
const expanded = 'What is the figure for crude oil in April 2025?';
const field = (page: Page) => page.locator('#question');
const last = (page: Page) => page.locator('main .answer').last();

async function start(page: Page) {
  const requests: unknown[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/ask')) {
      expect(new URL(request.url()).search).toBe('');
      expect(request.method()).toBe('POST');
      requests.push(request.postDataJSON());
    }
  });
  await page.goto('/ask');
  await islandsAreReady(page);
  await ask(page, first);
  return requests;
}

async function ask(page: Page, question: string) {
  const titles = page.locator('main .answer-title');
  const count = await titles.count();
  await field(page).fill(question);
  await field(page).press('Enter');
  await expect(titles).toHaveCount(count + 1);
}

test('the composer previews a complete question and asks it with fresh citations', async ({
  page,
}) => {
  const requests = await start(page);
  await field(page).fill(short);
  await expect(page.locator('#question-hint')).toContainText(expanded);
  await ask(page, short);
  await expect(last(page).locator('.answer-question')).toContainText(expanded);
  await expect(last(page)).toContainText(short);
  await expect(last(page).getByLabel('Month', { exact: true })).toHaveValue('2025-04');
  await expect(last(page).locator('aside a').first()).toBeVisible();
  expect(decodeURIComponent(new URL(page.url()).hash)).toBe('#q=' + expanded);
  await ask(page, 'How about gas flaring?');
  await expect(last(page).getByLabel('Figure', { exact: true })).toHaveValue('gas-flared');
  await ask(page, 'Previous month?');
  await expect(last(page).getByLabel('Month', { exact: true })).toHaveValue('2025-03');
  await ask(page, 'Compare that with December 2024');
  await expect(last(page).getByLabel('Compared with')).toHaveValue('2024-12');
  await expectNoSidewaysScrolling(page);
  expect(requests).toEqual(
    [
      first,
      expanded,
      'What is the figure for gas flared in April 2025?',
      'What is the figure for gas flared in March 2025?',
      'How did gas flared change from December 2024 to March 2025?',
    ].map((question) => ({ question })),
  );
  // No single month to carry forward.
  await ask(page, short);
  expect(requests.at(-1)).toEqual({ question: short });
});

test('a cleared, restored or failed turn cannot supply a subject', async ({ page, pageErrors }) => {
  const requests = await start(page);
  await page.reload();
  await islandsAreReady(page);
  await ask(page, short);
  expect(requests.at(-1)).toEqual({ question: short });
  await ask(page, first);
  await page.getByRole('button', { name: 'Clear them from this page' }).click();
  await expect(page.locator('main .answer')).toHaveCount(0);
  await ask(page, short);
  expect(requests.at(-1)).toEqual({ question: short });

  await ask(page, first);
  await page.route('/api/ask', (route) => route.abort('internetdisconnected'), { times: 1 });
  await field(page).fill('Previous month?');
  await field(page).press('Enter');
  await expect(last(page).getByRole('alert')).toBeVisible();
  await ask(page, short);
  expect(requests.at(-1)).toEqual({ question: short });
  expect(pageErrors.splice(0).every((error) => /net::ERR_INTERNET/.test(error))).toBe(true);
});

test('crossing the start of a series keeps the source and reports the missing month', async ({
  page,
}) => {
  const requests = await start(page);
  await ask(page, 'January 2024?');
  await ask(page, 'Previous month?');
  expect(requests.at(-1)).toEqual({
    question: 'What is the figure for crude oil from NUPRC in December 2023?',
  });
  await expect(last(page).locator('.answer-title')).toContainText('no figure for December 2023');
  await ask(page, short);
  expect(requests.at(-1)).toEqual({ question: short });
});

test('follow-ups carry conversions, year boundaries and the operation through to the real records', async ({
  page,
}) => {
  const requests = await start(page);
  await ask(page, 'How much gas was flared in December 2024 in Bscf/d?');
  await ask(page, 'Now go forward two months.');
  await expect(last(page).locator('.answer-title')).toContainText('Bscf/d');
  await expect(last(page).getByLabel('Month', { exact: true })).toHaveValue('2025-02');
  await ask(page, 'What was its year-over-year percentage change?');
  await expect(last(page).locator('.answer-title')).toContainText('%');
  await expect(last(page).getByLabel('Compared with')).toHaveValue('year');
  expect(requests.at(-1)).toEqual({
    question:
      'What was the percentage change in gas flared from February 2024 to February 2025 in Bscf/d?',
  });

  await ask(page, 'Crude production in November 2025?');
  await ask(page, 'Add up that quarter');
  await expect(last(page).getByLabel('Show', { exact: true })).toHaveValue('sum');
  await expect(last(page).getByLabel('From', { exact: true })).toHaveValue('2025-10');
  await expect(last(page).getByLabel('To', { exact: true })).toHaveValue('2025-12');
  await ask(page, 'Petrol stock days in May 2026?');
  await ask(page, 'What about ATK instead?');
  await expect(last(page).getByLabel('Figure', { exact: true })).toHaveValue(
    'aviation-fuel-stock-days',
  );
  await ask(page, 'And the other fuel?');
  await expect(last(page).locator('.answer-title')).toContainText('Which figure');
  await expectNoSidewaysScrolling(page);
});
