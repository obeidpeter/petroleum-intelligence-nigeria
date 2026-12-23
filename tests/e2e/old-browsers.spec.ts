import { expect, test } from './fixtures.ts';
import { assets, routes } from './site-data.ts';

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
}) => {
  await page.addInitScript((names) => {
    for (const [path, functions] of Object.entries(names)) {
      const owner = path
        .split('.')
        .reduce<object>((value, key) => Reflect.get(value, key) as object, window);
      for (const name of functions) Reflect.deleteProperty(owner, name);
    }
  }, newer);
  for (const [address, title] of [
    ['', 'Petroleum Intelligence'],
    ['#atlas', 'Infrastructure atlas'],
    [`#atlas/${assets[0]?.id}`, 'Infrastructure atlas'],
    ['#assistant', 'Evidence assistant'],
    ['#founders', 'Entrepreneur hub'],
    [`#founders/${routes[0]?.id}`, routes[0]?.name],
    ['#sources', 'Sources & methods'],
  ] as const) {
    await page.goto('about:blank');
    await page.goto('/' + address);
    await expect(page.getByRole('heading', { level: 1, name: title ?? '' })).toBeVisible();
  }
  expect(await page.evaluate(() => 'canParse' in URL)).toBe(false);
});
