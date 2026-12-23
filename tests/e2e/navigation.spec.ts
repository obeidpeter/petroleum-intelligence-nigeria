import { test as plainTest } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { metric, monthName } from './site-data.ts';

test('the skip link moves the focus past the navigation', async ({ page }) => {
  await page.goto('/#sources');
  await expect(page.getByRole('heading', { level: 1, name: 'Sources & methods' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  // The address still names the page.
  await expect(page).toHaveURL(/#sources$/);
});

test('a change of page starts at the top with the focus on the content', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Overview | Petroleum Intelligence Nigeria');
  await page.getByRole('link', { name: 'Compare business routes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrepreneur hub' })).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveTitle('Entrepreneur hub | Petroleum Intelligence Nigeria');
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the briefing button keeps the focus, and another choice closes the briefing', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate briefing' }).press('Enter');
  const hide = page.getByRole('button', { name: 'Hide briefing' });
  await expect(hide).toBeFocused();
  await expect(hide).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Geography').selectOption({ label: 'State level' });
  await expect(page.getByRole('status')).toContainText('Comparable state data is unavailable');
  await page.getByLabel('Geography').selectOption({ label: 'Nigeria' });
  await expect(page.getByRole('button', { name: 'Generate briefing' })).toBeVisible();
});

test('the assistant opens the chart of its answer and remembers the question', async ({ page }) => {
  const [start, end] = metric('gas').observations.filter((row) => row.value !== null);
  const months = [start, end].map((row) => monthName(row?.period ?? '', 'long'));
  const question = `Chart gross gas production in ${months.join(' and ')}`;
  await page.goto('/#assistant');
  await page.getByLabel('Your question').fill(question);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByRole('button', { name: 'Open matching chart' }).click();
  await expect(page.getByLabel('Measure')).toHaveValue('gas');
  await expect(page.getByLabel('Compare from')).toHaveValue(start?.period ?? '');
  await expect(page.getByLabel('Compare to')).toHaveValue(end?.period ?? '');
  await page.goBack();
  await expect(page.getByLabel('Your question')).toHaveValue(question);
  await expect(page.getByRole('button', { name: 'Open matching chart' })).toBeVisible();
});

// The page logs what went wrong, so this one runs without the error check.
plainTest('a page that fails does not close the others', async ({ page }) => {
  await page.route('**/data/public.json', async (route) => {
    const response = await route.fetch();
    const { gis, ...others } = (await response.json()) as { gis: object };
    await route.fulfill({ json: { ...others, gis: { ...gis, assets: null } } });
  });
  await page.goto('/#atlas');
  await expect(page.getByRole('heading', { name: 'Data unavailable' })).toBeVisible();
  await page.getByRole('link', { name: 'Sources, coverage and methodology' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sources & methods' })).toBeVisible();
});

test('a boundary file in another form leaves out the map only', async ({ page }) => {
  await page.route('**/nigeria-adm1.geojson', (route) => route.fulfill({ json: {} }));
  await page.goto('/');
  await expect(page.getByText('Open the atlas to browse asset records.')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Petroleum Intelligence' }),
  ).toBeVisible();
});

// The browser logs the refused request as an error, so this one runs without the error check.
plainTest('without data the page offers to try again', async ({ page }) => {
  let available = false;
  await page.route('**/data/public.json', (route) =>
    available ? route.continue() : route.fulfill({ status: 503 }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Data unavailable' })).toBeVisible();
  available = true;
  await page.getByRole('button', { name: 'Refresh page' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Petroleum Intelligence' }),
  ).toBeVisible();
});
