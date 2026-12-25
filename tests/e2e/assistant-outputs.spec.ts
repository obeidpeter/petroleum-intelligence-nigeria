import { expect, test } from './fixtures.ts';

test('ask draws the requested period, opens the same chart and downloads matching evidence', async ({
  page,
}) => {
  await page.goto('/ask');
  const q = page.locator('#question');
  await q.fill('Show a chart of crude oil production from March to May 2026');
  await q.press('Enter');
  const a = page.locator('main .answer').first();
  await expect(a.locator('figure svg[role=img]')).toHaveCount(1);
  const link = a.getByRole('link', { name: /Open chart for/ });
  await expect(link).toHaveAttribute('href', '/explore?s=crude&from=2026-03&to=2026-05');
  const file = page.waitForEvent('download');
  await a.getByRole('link', { name: /Download CSV with sources/ }).click();
  const download = await file;
  expect(download.suggestedFilename()).toBe('crude-2026-03-2026-05.csv');
  const stream = await download.createReadStream();
  let csv = '';
  for await (const chunk of stream) csv += String(chunk);
  expect(csv.trim().split('\r\n')).toHaveLength(4);
  expect(csv).toContain('source_url');
  expect(csv).toContain('nuprc.gov.ng');
  await link.click();
  await expect(page).toHaveURL(/explore\?s=crude&from=2026-03&to=2026-05/);
});
