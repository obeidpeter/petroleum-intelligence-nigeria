import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import { metric, monthName, sourceUrl, twoDecimals } from './site-data.ts';

test('a peak shows the highest month, the reporting unit and evidence', async ({ page }) => {
  await page.goto('/#assistant');
  await page.getByRole('button', { name: 'What was peak crude oil output?' }).click();
  const peak = metric('crude')
    .observations.filter((row) => row.value !== null)
    .sort((a, b) => Number(b.value) - Number(a.value))[0]!;
  const answer = page.locator('#answer');
  await expect(answer.locator('.answer-line').first()).toContainText(
    monthName(peak.period, 'long'),
  );
  await expect(answer).toContainText(twoDecimals(Number(peak.value)) + ' kb/d');
  await expect(answer.locator('a[href="' + sourceUrl('crude') + '"]')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('choose a measure without losing the month', async ({ page }) => {
  await page.goto('/#assistant');
  await page.getByLabel('Your question').fill('What was production in June 2026?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const answer = page.locator('#answer');
  await answer.getByRole('button', { name: /gross gas production in june 2026/i }).click();
  await expect(answer).toContainText('June 2026');
  await expect(answer).toContainText('MMSCF');
  await expect(answer.locator('a[href="' + sourceUrl('gas') + '"]')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('a business cost table opens the matching roadmap', async ({ page }) => {
  await page.goto('/#assistant');
  await page
    .getByRole('button', { name: /how much capital do i need for lpg distribution/i })
    .click();
  const answer = page.locator('#answer');
  await expect(answer.getByRole('table').first()).toContainText('Startup');
  await expect(answer).toContainText(/illustrative/i);
  await expectNoHorizontalOverflow(page);
  await answer.locator('a[href="#founders/lpg-distribution"]').click();
  await expect(page).toHaveURL(/#founders\/lpg-distribution$/);
});

test('unknown assets and unavailable data do not produce substitute figures', async ({ page }) => {
  await page.goto('/#assistant');
  const answer = page.locator('#answer');
  await page.getByLabel('Your question').fill('Show gas production for February 1997');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(answer).toContainText(/unavailable|outside/i);
  await expect(answer).not.toContainText('Open matching chart');
  await page.getByLabel('Your question').fill('Can I see Agbami oil field on your map?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(answer).toContainText(/no matching/i);
  await expect(answer).not.toContainText('Bonga');
  await expectNoHorizontalOverflow(page);
});
