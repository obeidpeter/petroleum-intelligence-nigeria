// What a reader does with the guide in a browser. What the worker writes is checked in
// tests/unit/web/pages/guide.test.ts, and what holds for every page in every-page.spec.ts.
import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Topic {
  id: string;
  guide: string;
  title: string;
}
const topics = readAll<Topic>('guide');
const titleOf = (id: string) => topics.find((topic) => topic.id === id)?.title ?? '';
const flaring = titleOf('pia-gas-flaring');
const stocks = titleOf('pia-strategic-stocks');

test('a reader goes from a subject to its topic, and from there to another one', async ({
  page,
}) => {
  await page.goto('/guide');
  const contents = page.getByRole('navigation', { name: 'On this page' });
  await contents.getByRole('link', { name: 'Gas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gas', exact: true })).toBeInViewport();
  await page.getByRole('link', { name: flaring }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(flaring);

  // The other topics are one click away and out of the way until then.
  const other = page.getByRole('link', { name: stocks });
  await expect(other).toBeHidden();
  await page.getByText(/^All \d+ topics$/).click();
  await expectNoSidewaysScrolling(page);
  await other.click();
  await expect(page).toHaveURL('/guide/pia-strategic-stocks');
  const pager = page.getByRole('navigation', { name: 'Topics before and after' });
  await pager.getByRole('link', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(stocks);
});

test('the number of a section leads to its topic, with the keyboard alone', async ({ page }) => {
  await page.goto('/guide');
  const contents = page.getByRole('navigation', { name: 'On this page' });
  await contents.getByRole('link', { name: 'Topics by section number' }).focus();
  await page.keyboard.press('Enter');
  // The browser goes on from the place that the link led to.
  await page.keyboard.press('Tab');
  await expect(page.locator('summary', { hasText: 'Topics by section number' })).toBeFocused();
  await page.keyboard.press('Enter');
  const row = page
    .locator('.guide-sections > div')
    .filter({ has: page.getByText(/^104\b/) })
    .filter({ hasText: flaring });
  const link = row.getByRole('link', { name: flaring });
  await expect(link).toBeVisible();
  await expectNoSidewaysScrolling(page);
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/guide/pia-gas-flaring');
  await expect(page.getByText('section 104(1)').first()).toBeVisible();
});

test('a word of a topic leads to its meaning, and the browser comes back', async ({ page }) => {
  await page.goto('/guide/pia-gas-flaring');
  const [term] = await page.locator('.guide-text .cited-text > p a').all();
  await term?.click();
  await expect(page).toHaveURL(/\/glossary\//);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(flaring);
});
