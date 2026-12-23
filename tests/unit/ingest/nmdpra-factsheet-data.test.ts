// What the general checks of data/ cannot know about the figures from the fact sheets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadData } from '../../../src/data/load.ts';

/** The published data. */
const folder = fileURLToPath(new URL('../../../data', import.meta.url));

test('in data/, only the newest month of each fuel series is provisional', async () => {
  const { series } = await loadData(folder);
  const own = series.filter(({ source }) => source === 'nmdpra-monthly-factsheet');
  assert.ok(own.length >= 22);
  const newest =
    own
      .map(({ observations }) => observations.at(-1)?.period)
      .toSorted()
      .at(-1) ?? '';
  for (const { id, observations } of own)
    assert.deepEqual(
      observations.filter(({ status }) => status === 'provisional').map(({ period }) => period),
      [newest],
      `${id}: load the newest issue together with the one before it`,
    );
});

test('in data/, the days of petrol stock tell where they cannot be compared', async () => {
  const { series } = await loadData(folder);
  const stock = series.find(({ id }) => id === 'petrol-stock-days');
  for (const month of ['2025-12', '2026-01', '2026-02'])
    assert.match(
      stock?.observations.find(({ period }) => period === month)?.note ?? '',
      /refinery/,
    );
});
