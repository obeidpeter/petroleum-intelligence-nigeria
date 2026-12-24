import { expect, islandsAreReady, pageTypes, test } from './fixtures.ts';

/** Functions that came after the oldest supported browsers, which docs/architecture.md names. */
const newer: Record<string, string[]> = {
  URL: ['canParse', 'parse'],
  Object: ['groupBy'],
  Map: ['groupBy'],
  Promise: ['withResolvers', 'try'],
  AbortSignal: ['any', 'timeout'],
  'Array.prototype': ['findLast', 'findLastIndex', 'toReversed', 'toSorted', 'toSpliced', 'with'],
  'String.prototype': ['isWellFormed', 'toWellFormed'],
  'Set.prototype': ['union', 'intersection', 'difference', 'isSubsetOf'],
};

test('every page works without functions that the oldest supported browsers lack', async ({
  page,
  request,
}) => {
  await page.addInitScript((names) => {
    for (const [path, functions] of Object.entries(names)) {
      const owner = path
        .split('.')
        .reduce<object>((value, key) => Reflect.get(value, key) as object, window);
      for (const name of functions) Reflect.deleteProperty(owner, name);
    }
    Reflect.deleteProperty(window, 'structuredClone');
  }, newer);
  for (const { examples } of await pageTypes(request))
    for (const address of examples) {
      await page.goto(address);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await islandsAreReady(page);
      await expect(page.locator('[data-failed]')).toHaveCount(0);
    }
  expect(await page.evaluate(() => 'canParse' in URL)).toBe(false);
});

test('the styles use nothing that the oldest supported browsers lack', async ({
  page,
  request,
}) => {
  const paths = new Set<string>();
  for (const { examples } of await pageTypes(request)) {
    await page.goto(examples[0] ?? '/');
    for (const link of await page.locator('link[rel="stylesheet"]').all())
      paths.add((await link.getAttribute('href')) ?? '');
  }
  expect(paths.size).toBeGreaterThan(1);
  const sheets = await Promise.all(
    [...paths].map(async (path) => (await request.get(path)).text()),
  );
  const all = sheets.join('\n');
  // What stands in @supports is read only by browsers that have it.
  const styles = all.replace(/@supports[^{]*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, '');
  expect(styles.length).toBeGreaterThan(500);
  // One unknown selector in a list makes such a browser drop the whole rule.
  const found =
    /@layer|@container|@scope|:has\(|[\d.](?:[dsl]v[hw]|cq[wh])\b|color-mix\(|&[\s.:#[>]/.exec(
      styles,
    );
  expect(found?.[0]).toBeUndefined();
});
