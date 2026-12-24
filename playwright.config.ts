import { readFileSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const port = Number(process.env['E2E_PORT'] || 4173);
const ci = Boolean(process.env['CI']);
/** The pages and the browser show the day on which the data was checked, in every year. */
const { checkedOn } = JSON.parse(
  readFileSync(new URL('data/site.json', import.meta.url), 'utf8'),
) as { checkedOn: string };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: ci,
  reporter: ci ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: ci ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 900 } },
      testIgnore: /phone-.*\.spec\.ts/,
    },
    {
      name: 'phone',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    // Builds the site before serving it, so the tests always run against the current source.
    command: 'node scripts/dev.ts',
    url: `http://localhost:${port}`,
    env: { PORT: String(port), DEV_TODAY: checkedOn, DEV_PAGES: 'tests/fixtures/pages' },
    reuseExistingServer: false,
  },
});
