import { test as base, expect, type Page } from '@playwright/test';

/** Every test fails if the page logs an error or throws, whatever else it checks. */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`);
      });
      page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
      await use(errors);
      expect(errors, 'console and page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export async function expectNoHorizontalOverflow(page: Page) {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  // Compare with the configured width: a phone browser widens its own viewport to fit overflow.
  const width = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  expect(width, 'page width').toBeLessThanOrEqual(viewport?.width ?? 0);
}

export { expect };
