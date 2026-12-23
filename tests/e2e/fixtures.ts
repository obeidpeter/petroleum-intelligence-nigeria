import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { today } from './site-data.ts';

interface Fixtures {
  /**
   * Every test fails if the page logs an error or throws, whatever else it checks. A test that
   * expects errors takes them out of this list.
   */
  pageErrors: string[];
}

export const test = base.extend<Fixtures>({
  page: async ({ page }, use) => {
    // Timers run as usual. The clock shows the day for which the worker writes the pages.
    await page.clock.setFixedTime(new Date(`${today}T11:00:00Z`));
    await use(page);
  },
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

export async function expectNoSidewaysScrolling(page: Page) {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  // Compare with the configured width: a phone browser widens its own viewport to fit overflow.
  const width = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  expect(width, 'page width').toBeLessThanOrEqual(viewport?.width ?? 0);
}

/** Resolves when every island near the screen has started, or has failed. */
export const islandsAreReady = (page: Page) =>
  expect(
    page.locator('[data-island][data-when="now"]:not([data-ready]):not([data-failed])'),
  ).toHaveCount(0);

export interface PageType {
  id: string;
  /** One address for each pattern of the page that has any. */
  examples: string[];
}

/** Every type of page. The ones for tests of the frame are among them, except the broken one. */
export async function pageTypes(request: APIRequestContext): Promise<PageType[]> {
  const response = await request.get('/__qa/pages');
  const pages = (await response.json()) as { id: string; paths: string[]; addresses: string[] }[];
  return pages
    .filter(({ id }) => id !== 'faulty')
    .map(({ id, paths, addresses }) => ({
      id,
      examples: paths.flatMap((path) => {
        const shape = new RegExp(`^${path.replace(/:[a-z]+/g, '[^/]+')}$`);
        const fitting = addresses.filter((address) => shape.test(address));
        // The one in the middle, because the first is often a short or a special one.
        return fitting.slice(fitting.length >> 1).slice(0, 1);
      }),
    }));
}

export { expect };
