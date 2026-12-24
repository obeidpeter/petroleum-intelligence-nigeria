import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { loadData } from '../../../src/data/load.ts';
import { originOf, originOfSeries, originOfTable } from '../../../src/shared/origins.ts';

const data = await loadData(join(root, 'data'));
const sourceOf = (release: string) => data.releases.find(({ id }) => id === release)?.source;

test('the main source comes first, and each file is there once', () => {
  const [first, second] = data.releases;
  assert.ok(first && second);
  const { sources, releases } = originOf(data, 'main', [second.id, first.id, first.id, undefined]);
  assert.equal(sources[0], 'main');
  assert.deepEqual(releases, [first, second]);
  assert.deepEqual(originOf(data, 'main', []), { sources: ['main'], releases: [] });
});

test('a series is from every file that one of its months names', () => {
  for (const series of data.series) {
    const { sources, releases } = originOfSeries(data, series);
    const files = new Set(series.observations.flatMap(({ release }) => release ?? []));
    assert.deepEqual(new Set(releases.map(({ id }) => id)), files, series.id);
    assert.deepEqual(
      new Set(sources),
      new Set([series.source, ...[...files].map(sourceOf)]),
      series.id,
    );
  }
});

test('a table is also from the files of the series that it repeats, for its own months only', () => {
  const beside = data.tables.filter(({ columns }) => columns.some(({ series }) => series));
  assert.ok(beside.length);
  for (const table of beside) {
    const months = new Set(table.rows.map(([name]) => name));
    const { sources, releases } = originOfTable(data, table);
    assert.ok(sources.includes(table.source));
    const found = new Set(releases.map(({ id }) => id));
    for (const { series: id } of table.columns)
      for (const { period, release } of data.series.find((item) => item.id === id)?.observations ??
        [])
        if (release && months.has(period)) assert.ok(found.has(release), `${table.id}: ${release}`);
  }
});
