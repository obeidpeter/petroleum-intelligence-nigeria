import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';
import { assets, latest, metric, monthName, sourceUrl, twoDecimals } from './site-data.ts';

test('an asset link opens that asset’s profile', async ({ page }) => {
  expect(assets.length).toBeGreaterThan(0);
  // The first visit loads the page; the others change the address of the open page.
  for (const asset of assets) {
    await page.goto(`/#atlas/${asset.id}`);
    const profile = page.getByRole('article', { name: 'Selected asset profile' });
    await expect(profile.getByRole('heading', { name: asset.name, exact: true })).toBeVisible();
    await expect(profile).toContainText(asset.description);
    await expect(profile.getByRole('link').first()).toHaveAttribute('href', asset.url);
    await expect(
      page.getByRole('region', { name: 'Asset directory' }).getByRole('button', { pressed: true }),
    ).toContainText(asset.name);
  }
  await expectNoHorizontalOverflow(page);
});

test('the assistant answers a question with the figure and its source', async ({ page }) => {
  const { period, value } = latest('combined');
  const month = monthName(period, 'long');
  await page.goto('/#assistant');
  await page.getByLabel('Your question').fill(`What was oil production in ${month}?`);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();

  const answer = page.locator('#answer');
  await expect(answer).toContainText(month);
  await expect(answer).toContainText(`${twoDecimals(value)} ${metric('combined').unit}`);
  await expect(answer.locator(`a[href="${sourceUrl('combined')}"]`)).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
