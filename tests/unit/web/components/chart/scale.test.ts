import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublishedObservation } from '../../../../../src/shared/types.ts';
import {
  areaPath,
  chartScale,
  frame,
  hasRows,
  linePath,
  monthLabels,
  unbrokenRuns,
} from '../../../../../src/web/components/chart/scale.ts';

function series(values: Record<string, number>) {
  const rows = Object.entries(values).map(([period, value]): PublishedObservation => ({
    period,
    value,
    status: 'reported',
  }));
  assert.ok(hasRows(rows));
  return rows;
}

test('months are spaced by date and fill the width', () => {
  const { x } = chartScale(series({ '2025-11': 1, '2025-12': 2, '2026-03': 3 }));
  const width = frame.right - frame.left;
  assert.equal(x('2025-11'), frame.left);
  assert.equal(x('2025-12'), frame.left + width / 4);
  assert.equal(x('2026-03'), frame.right);
});

test('the value axis has round steps that enclose every figure', () => {
  const values = { '2026-01': 1483.95, '2026-02': 1627.46, '2026-03': 1716.74 };
  const { y, ticks } = chartScale(series(values));
  assert.deepEqual(ticks, [1440, 1500, 1560, 1620, 1680, 1740]);
  assert.equal(y(1440), frame.bottom);
  assert.ok(y(1740) > frame.top, 'the top grid line is inside the drawing');
  for (const value of Object.values(values))
    assert.ok(y(value) > frame.top && y(value) < frame.bottom);
  assert.ok(y(1716.74) < y(1483.95), 'a larger figure is drawn higher');
});

test('one month, equal figures and zero can be drawn', () => {
  for (const values of [{ '2026-01': 5 }, { '2026-01': 0 }, { '2026-01': 7, '2026-02': 7 }]) {
    const rows = series(values);
    const scale = chartScale(rows);
    assert.ok(scale.ticks.length > 0);
    assert.doesNotMatch(areaPath(rows, scale), /NaN|Infinity/);
  }
  assert.equal(hasRows([]), false);
});

test('a missing month breaks the line', () => {
  const rows = series({ '2025-12': 10, '2026-01': 20, '2026-03': 30, '2026-04': 10 });
  const runs = unbrokenRuns(rows);
  assert.deepEqual(
    runs.map((run) => run.map((row) => row.period)),
    [
      ['2025-12', '2026-01'],
      ['2026-03', '2026-04'],
    ],
  );
  const scale = chartScale(rows);
  const [run] = runs;
  assert.ok(run);
  assert.match(linePath(run, scale), /^M60\.0 [\d.]+ L196\.5 [\d.]+$/);
  assert.equal(areaPath(run, scale), `${linePath(run, scale)} L 196.5 200 L 60 200 Z`);
});

test('labels name the month, with the year and gaps once the chart spans years', () => {
  assert.deepEqual(monthLabels(series({ '2026-01': 1, '2026-02': 1 })), ['Jan', 'Feb']);
  assert.deepEqual(monthLabels(series({ '2025-12': 1, '2026-01': 1 })), ['Dec ’25', 'Jan ’26']);
  const twoYears = Object.fromEntries(
    Array.from({ length: 24 }, (_, index) => [
      `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`,
      index,
    ]),
  );
  const labels = monthLabels(series(twoYears));
  assert.equal(labels.length, 24);
  assert.deepEqual(labels.slice(0, 4), ['Jan ’25', undefined, undefined, 'Apr ’25']);
});
