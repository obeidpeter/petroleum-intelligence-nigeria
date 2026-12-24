import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import test from 'node:test';
import { root } from '../../../../../scripts/lib/bundle.ts';
import {
  lineOf,
  linesOf,
  measuresOfLine,
} from '../../../../../src/web/components/line-key/lines.ts';

test('a measure has the same line everywhere', () => {
  assert.equal(lineOf('combined'), 1);
  assert.equal(lineOf('crude'), 2);
  assert.equal(lineOf('gas'), 3);
  assert.equal(lineOf('a measure that was added yesterday'), 1);
});

test('two measures of one chart never share a line', () => {
  assert.deepEqual(linesOf(['combined', 'crude', 'gas']), [1, 2, 3]);
  // Both have line 1 of their own. The second takes the next one that is free.
  assert.deepEqual(linesOf(['combined', 'price-crude']), [1, 2]);
  assert.deepEqual(linesOf(['crude', 'combined', 'price-crude']), [2, 1, 3]);
  const six = linesOf(['petrol-supply', 'petrol-stock-days', 'gas-flared', 'crude', 'x', 'y']);
  assert.equal(new Set(six).size, 6);
});

test('measures that belong in one chart have lines of their own', () => {
  const charts = [
    ['combined', 'crude', 'condensate', 'crude-cbn', 'crude-to-refineries'],
    ['gas', 'gas-field-use', 'domestic', 'gas-exports', 'gas-flared', 'gas-shrinkage'],
    ['gas-supply', 'gas-to-power', 'gas-to-industry', 'gas-to-commercial'],
    ['rigs-total', 'rigs-active', 'rigs-standby', 'rigs-moving', 'rigs-stacked'],
    ['petrol-supply', 'diesel-supply', 'aviation-fuel-supply', 'lpg-supply'],
    ['petrol-stock-days', 'diesel-stock-days', 'aviation-fuel-stock-days', 'lpg-stock-days'],
    ['petrol-consumption', 'diesel-consumption', 'aviation-fuel-consumption'],
    ['petrol-supply', 'petrol-supply-domestic', 'petrol-imports', 'petrol-consumption'],
    ['diesel-supply', 'diesel-supply-domestic', 'diesel-imports', 'diesel-consumption'],
    ['lpg-supply', 'lpg-supply-domestic', 'lpg-imports'],
  ];
  for (const chart of charts) assert.equal(new Set(chart.map(lineOf)).size, chart.length);
});

test('every measure on record has been given its line, and only one', async () => {
  const listed = Object.values(measuresOfLine).flat();
  assert.equal(new Set(listed).size, listed.length);
  const files = await readdir(join(root, 'data/series'), { recursive: true });
  const measures = files
    .filter((path) => path.endsWith('.json'))
    .map((path) => basename(path, '.json'));
  assert.ok(measures.length > 0);
  assert.deepEqual(
    measures.filter((id) => !listed.includes(id)),
    [],
  );
});
