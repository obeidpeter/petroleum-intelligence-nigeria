// What the general checks of data/ cannot know about the figures from the fact sheets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadData } from '../../../src/data/load.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';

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

test('in data/, a revised figure names the issue that it links to', async () => {
  const { series } = await loadData(folder);
  const revised = series
    .filter(({ source }) => source === 'nmdpra-monthly-factsheet')
    .flatMap(({ id, observations }) => observations.map((row) => ({ id, ...row })))
    .filter(({ status }) => status === 'revised');
  assert.ok(revised.length);
  for (const { id, period, release = '', revisionNote = '' } of revised) {
    const issue = formatPeriod(release.replace('nmdpra-factsheet-', ''));
    assert.ok(revisionNote.includes(`${issue} issue`), `${id} ${period}: ${revisionNote}`);
    // The command keeps the first figure over later revisions when the note starts like this.
    assert.match(revisionNote, /^First published as \S+ .+?\. /, `${id} ${period}`);
  }
});

test('in data/, a figure links to the first issue that prints it', async () => {
  const { series } = await loadData(folder);
  const releaseOf = (id: string, period: string) =>
    series
      .find((item) => item.id === id)
      ?.observations.find((row) => row.period === period)
      ?.release?.replace('nmdpra-factsheet-', '');
  // Read from the pictures of the older issues: the first that prints the figure in data/.
  for (const [id, period, issue] of [
    ['gas-supply', '2026-01', '2026-07'],
    ['gas-supply', '2026-02', '2026-04'],
    ['gas-supply', '2026-03', '2026-07'],
    ['gas-supply', '2026-04', '2026-07'],
    ['petrol-consumption', '2025-09', '2025-11'],
    ['petrol-imports', '2025-10', '2025-11'],
    ['petrol-stock-days', '2024-10', '2025-11'],
    ['petrol-stock-days', '2025-09', '2025-11'],
    ['petrol-stock-days', '2025-11', '2025-11'],
    ['petrol-stock-days', '2026-05', '2026-05'],
    ['petrol-stock-days', '2026-06', '2026-06'],
    ['petrol-supply', '2026-01', '2026-01'],
    ['petrol-supply-domestic', '2025-11', '2025-11'],
    ['petrol-supply-domestic', '2026-01', '2026-01'],
    ['diesel-supply-domestic', '2025-12', '2025-12'],
    ['lpg-imports', '2025-12', '2025-12'],
  ] as const)
    assert.equal(releaseOf(id, period), issue, `${id} ${period}`);
});
