import { test as plainTest } from '@playwright/test';
import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';

test('assistant page offers the question form and sample questions', async ({ page }) => {
  await page.goto('/#assistant');
  await expect(page.getByRole('heading', { level: 1, name: 'Evidence assistant' })).toBeVisible();
  await expect(page.getByLabel('Your question')).toBeEditable();
  await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
  await expect(page.getByRole('complementary').getByRole('button')).not.toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

const unavailable = /^The assistant is unavailable\./;
for (const [what, reply, text] of [
  ['no connection', undefined, unavailable],
  ['a sign-in page', { contentType: 'text/html', body: '<html>Sign in' }, unavailable],
  ['an error of the host', { status: 502, contentType: 'text/html', body: '<html>' }, unavailable],
  ['a refusal', { status: 400, json: { error: 'Ask a shorter question.' } }, /^Ask a shorter/],
] as const)
  // The browser logs a failed request as an error, so these run without the error check.
  plainTest(`${what} is explained in a sentence for the visitor`, async ({ page }) => {
    await page.route('**/api/ask', (route) => (reply ? route.fulfill(reply) : route.abort()));
    await page.goto('/#assistant');
    await page.getByLabel('Your question').fill('Oil production');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.locator('#answer')).toHaveText(text);
  });
