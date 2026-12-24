// What holds for every type of page. A new page is tested here without being named: the dev server
// lists the pages and the tests open one address for each pattern.
import AxeBuilder from '@axe-core/playwright';
import { expect, expectNoSidewaysScrolling, islandsAreReady, pageTypes, test } from './fixtures.ts';

/** Runs a check on one address of each type, and names the address when it fails. */
async function onEachType(
  request: Parameters<typeof pageTypes>[0],
  check: (address: string) => Promise<void>,
) {
  for (const { examples } of await pageTypes(request))
    for (const address of examples) await test.step(address, () => check(address));
}

for (const colorScheme of ['light', 'dark'] as const)
  test(`pages in the ${colorScheme} theme have no accessibility problems`, async ({
    page,
    request,
  }) => {
    // The rules look at every element of every type of page, one address after the other.
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await onEachType(request, async (address) => {
      await page.goto(address);
      await islandsAreReady(page);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`),
        address,
      ).toEqual([]);
    });
  });

test('nothing scrolls sideways on a narrow screen or with large text', async ({
  page,
  request,
}) => {
  test.slow();
  await onEachType(request, async (address) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(address);
    await islandsAreReady(page);
    await expectNoSidewaysScrolling(page);
    await page.setViewportSize({ width: 640, height: 640 });
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await expectNoSidewaysScrolling(page);
  });
});

test('the security policy blocks nothing that a page needs', async ({ page, request }) => {
  // Kept in the page's own list, because some violations are reported there and not in the console.
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (event) =>
      blocked.push(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}`),
    );
  });
  await onEachType(request, async (address) => {
    const response = await page.goto(address);
    const policy = response?.headers()['content-security-policy'];
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("style-src 'self';");
    await islandsAreReady(page);
    const blocked = () => (window as unknown as { blocked: string[] }).blocked;
    expect(await page.evaluate(blocked), address).toEqual([]);
  });
});

test('a page takes no focus and does not scroll while it starts', async ({ page, request }) => {
  await page.addInitScript(() => {
    const moves: string[] = [];
    Object.assign(window, { moves });
    addEventListener('focusin', ({ target }) => moves.push(`focus ${(target as Element).tagName}`));
    addEventListener('scroll', () => moves.push('scroll'));
  });
  await onEachType(request, async (address) => {
    await page.goto(address);
    // Islands further down start as well, as they do when the page is read quickly.
    await page.evaluate(() => {
      for (const host of document.querySelectorAll('[data-island]'))
        host.dispatchEvent(new Event('pointerdown'));
    });
    await expect(page.locator('[data-island]:not([data-ready])')).toHaveCount(0);
    const moves = () => (window as unknown as { moves: string[] }).moves;
    expect(await page.evaluate(moves), address).toEqual([]);
  });
});

test('an island is drawn in the browser as the worker wrote it', async ({ page, request }) => {
  // The hosts are emptied before any script runs, so the browser has to draw everything itself.
  // Otherwise it would keep the elements of the worker, and a wrong attribute would go unnoticed.
  await page.addInitScript(() => {
    const written = new Map<Element, string>();
    const differences: string[] = [];
    Object.assign(window, { differences });
    // The browser keeps what is typed and chosen in properties, and the worker in attributes.
    const textOf = (host: Element) => {
      const copy = host.cloneNode(true) as Element;
      copy.normalize();
      for (const element of copy.querySelectorAll('input, option, textarea, select'))
        for (const name of ['value', 'checked', 'selected']) element.removeAttribute(name);
      const serializer = new XMLSerializer();
      return [...copy.childNodes].map((node) => serializer.serializeToString(node)).join('');
    };
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const host = target as HTMLElement;
        const before = written.get(host);
        if (before === undefined || !host.hasAttribute('data-ready')) continue;
        written.delete(host);
        const now = textOf(host);
        if (now !== before)
          differences.push(`${host.dataset['island']}\nworker:  ${before}\nbrowser: ${now}`);
      }
    });
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      for (const host of document.querySelectorAll('[data-island]')) {
        written.set(host, textOf(host));
        host.replaceChildren();
        observer.observe(host, { attributes: true, attributeFilter: ['data-ready'] });
      }
    });
  });
  await onEachType(request, async (address) => {
    await page.goto(address);
    await page.evaluate(() => {
      for (const host of document.querySelectorAll('[data-island]'))
        host.dispatchEvent(new Event('pointerdown'));
    });
    await expect(page.locator('[data-island]:not([data-ready])')).toHaveCount(0);
    const differences = () => (window as unknown as { differences: string[] }).differences;
    expect(await page.evaluate(differences), address).toEqual([]);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a page says the same and shows no control that cannot work', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    test.slow();
    const context = await browser.newContext({ javaScriptEnabled: true, baseURL: baseURL ?? '' });
    const scripted = await context.newPage();
    await onEachType(request, async (address) => {
      await page.goto(address);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page.locator('[data-needs-script]:visible')).toHaveCount(0);
      await expect(page.locator('[data-without-script]:not(:visible)')).toHaveCount(0);
      await scripted.goto(address);
      const headings = 'main :is(h1, h2, h3)';
      expect(await page.locator(headings).allInnerTexts()).toEqual(
        await scripted.locator(headings).allInnerTexts(),
      );
    });
    await context.close();
  });
});
