import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';

test('assistant page offers the question form and sample questions', async ({ page }) => {
  await page.goto('/#assistant');
  await expect(page.getByRole('heading', { level: 1, name: 'Evidence assistant' })).toBeVisible();
  await expect(page.getByLabel('Your question')).toBeEditable();
  await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
  await expect(page.getByRole('complementary').getByRole('button')).not.toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});
