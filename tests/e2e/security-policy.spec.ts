import { expect, expectNoHorizontalOverflow, test } from './fixtures.ts';

test('the security policy blocks nothing the pages need', async ({ page }) => {
  // Kept in the page's own list, because some violations are reported there and not in the console.
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (event) =>
      blocked.push(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}`),
    );
  });
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("style-src 'self';");

  for (const address of ['#atlas', '#assistant', '#founders', '#sources', '#']) {
    await page.goto('/' + address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (address === '#atlas') {
      // The script sets these colours on the elements, which the policy allows.
      const colours = await page
        .locator('.swatch')
        .evaluateAll((dots) => dots.map((dot) => getComputedStyle(dot).backgroundColor));
      expect(new Set(colours).size).toBeGreaterThan(1);
      expect(colours).not.toContain('rgba(0, 0, 0, 0)');
    }
    expect(await page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual(
      [],
    );
  }
});

test('an unknown address shows a page that leads back', async ({ page, pageErrors }) => {
  // The second one looks like a file, but the browser says that a person opened it.
  for (const address of ['/nope', '/v1.2']) {
    const response = await page.goto(address);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    // The browser itself reports the status of the page, and nothing else may be wrong.
    expect(pageErrors.splice(0)).toEqual([expect.stringMatching(/status of 404/)]);
  }
  await page.getByRole('link', { name: 'Go to the overview' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Petroleum Intelligence' }),
  ).toBeVisible();
});
