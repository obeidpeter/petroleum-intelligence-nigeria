import assert from 'node:assert/strict';
import test from 'node:test';
import { periodRange } from '../../../../../src/shared/periods.ts';
import {
  toPath,
  trendLine,
  trendWidth,
  type TrendMonth,
} from '../../../../../src/web/components/key-figures/trend-line.ts';

/** Twelve months of 2025. Null is a month without a figure. */
const year = (
  values: readonly (number | null)[],
  statusOf: (index: number) => TrendMonth['status'] = () => 'reported',
): TrendMonth[] =>
  periodRange('2025-01', '2025-12')
    .slice(0, values.length)
    .map((period, index) => {
      const value = values[index] ?? null;
      return { period, value, status: value === null ? 'missing' : statusOf(index) };
    });
const draw = (months: readonly TrendMonth[], from = '2025-01', to = '2025-12') =>
  trendLine(months, from, to);

test('a line runs from the first month to the newest, with the lowest at the bottom', () => {
  const line = draw(year([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]));
  assert.ok(line);
  assert.equal(line.parts.length, 1);
  assert.equal(line.parts[0]?.points.length, 12);
  assert.deepEqual(line.parts[0]?.points[0], [10, 47]);
  assert.deepEqual(line.end, { point: [230, 9], provisional: false, period: '2025-12' });
  assert.deepEqual(line.lowest, { period: '2025-01', value: 10 });
  assert.deepEqual(line.highest, { period: '2025-12', value: 120 });
  assert.equal(line.waits, false);
});

test('a month without a figure breaks the line and is never drawn as zero', () => {
  const line = draw(year([10, 12, 14, null, null, 12, 10]));
  assert.ok(line);
  assert.deepEqual(
    line.parts.map(({ points }) => points.length),
    [3, 2],
  );
  assert.deepEqual(line.lowest, { period: '2025-01', value: 10 });
});

test('a month between two gaps is a dot', () => {
  const line = draw(year([10, 12, null, 14, null, 12, 10]));
  assert.ok(line);
  assert.equal(line.alone.length, 1);
  assert.equal(line.alone[0]?.[0], (3.5 * trendWidth) / 12);
});

test('provisional months are a part of their own that joins the reported one', () => {
  const line = draw(
    year([10, 12, 14, 16, 18], (index) => (index > 2 ? 'provisional' : 'reported')),
  );
  assert.ok(line);
  assert.deepEqual(
    line.parts.map(({ provisional, points }) => [provisional, points.length]),
    [
      [false, 3],
      [true, 3],
    ],
  );
  assert.deepEqual(line.parts[0]?.points.at(-1), line.parts[1]?.points[0]);
  assert.equal(line.end.provisional, true);
  assert.equal(line.waits, true);
});

test('months outside the calendar are left out, and nothing to draw is nothing', () => {
  const months = year([10, 12, 14]);
  const line = draw(months, '2025-02', '2025-12');
  assert.deepEqual(line?.lowest, { period: '2025-02', value: 12 });
  assert.equal(draw(months, '2026-01', '2026-12'), undefined);
  assert.equal(draw(year([null, null])), undefined);
  assert.equal(draw([]), undefined);
});

test('a line without any change is level and in the middle', () => {
  const line = draw(year([5, 5, 5]));
  assert.deepEqual(
    line?.parts[0]?.points.map(([, y]) => y),
    [28, 28, 28],
  );
  assert.equal(toPath(line?.parts[0]?.points ?? []), 'M10 28L30 28L50 28');
});
