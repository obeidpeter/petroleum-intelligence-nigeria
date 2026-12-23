import { expect, test } from './fixtures.ts';

test('the menu opens, closes with Escape and returns focus', async ({ page }) => {
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  // The button's label changes with its state, so find it by what it controls.
  const menu = page.locator('button[aria-controls="sidebar"]');
  await expect(menu).toHaveAccessibleName('Open navigation');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation).toBeHidden();

  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Overview' })).toBeInViewport({ ratio: 1 });

  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation).toBeHidden();
  await expect(menu).toBeFocused();
});

test('choosing a page in the menu opens it and closes the menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Entrepreneur hub' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrepreneur hub' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
});
