import assert from 'node:assert/strict';
import test from 'node:test';
import { averageOf, averageWords, yearlyAverages } from '../../../src/shared/averages.ts';
import { makeAllShown, makeShown } from '../../fixtures/shown.ts';

const gas = {
  from: '2025-01',
  unit: 'MMSCF',
  quantity: 'volume',
  perDay: { unit: 'Bscf/d', divisor: 1000 },
} as const;

test('a daily rate counts each month by its days', () => {
  const average = averageOf(makeShown({ from: '2025-01', rows: [1590, 1000] }));
  // (1,590 × 31 + 1,000 × 28) ÷ 59. The simple average would be 1,295.
  assert.equal(average?.value, 1310);
  assert.equal(average?.kind, 'by-days');
  assert.equal(average?.total, undefined);
});

test('a volume is the total divided by the days', () => {
  const average = averageOf(makeShown({ ...gas, rows: [31_000, 87_000] }));
  // 118,000 in 59 days.
  assert.equal(average?.value, 2);
  assert.deepEqual(
    [average?.unit, average?.total?.value, average?.total?.unit],
    ['Bscf/d', 118_000, 'MMSCF'],
  );
});

test('a share is the total of the part divided by the total of the whole', () => {
  const all = makeAllShown([
    // The shares of the months are 50% and 16.1%, and 29,500 of 118,000 are 25%.
    { id: 'domestic', ...gas, rows: [15_500, 14_000] },
    { id: 'gas', ...gas, rows: [31_000, 87_000] },
    // Condensate is 47 and 224. 47 × 31 + 224 × 28 is a tenth of 1,590 × 31 + 1,000 × 28.
    { id: 'combined', from: '2025-01', rows: [1590, 1000] },
    { id: 'crude', from: '2025-01', rows: [1543, 776] },
  ]);
  const shareOf = (id: string) => {
    const measure = all.get(id);
    return measure && averageOf(measure)?.value;
  };
  assert.equal(shareOf('domestic-share'), 25);
  assert.equal(shareOf('condensate-share'), 10);
});

test('everything else is a simple average, and one of whole things has a decimal', () => {
  const rigs = makeShown({
    from: '2025-01',
    rows: [30, 33, null, 31],
    unit: 'rigs',
    quantity: 'count',
    digits: 0,
  });
  const average = averageOf(rigs);
  assert.equal(average?.value, 31.3333333333);
  assert.equal(average?.digits, 1);
  assert.deepEqual(
    average?.months.map(({ period }) => period),
    ['2025-01', '2025-02', '2025-04'],
  );
  assert.equal(averageOf(rigs, rigs.months.slice(0, 2))?.value, 31.5);
  assert.equal(averageOf(rigs, rigs.months.slice(2, 3)), undefined);
  assert.equal(averageOf(rigs, []), undefined);
});

test('zero is a figure and not a gap', () => {
  const imports = makeShown({ from: '2025-01', rows: [0, 0] });
  assert.equal(averageOf(imports)?.value, 0);
});

test('each year has its own average, the newest first', () => {
  const measure = makeShown({
    from: '2024-01',
    // 2024 has all months, 2025 none, 2026 two.
    rows: [...Array<number>(12).fill(5), ...Array<null>(12).fill(null), 1590, 1000, null],
  });
  assert.deepEqual(
    yearlyAverages(measure).map(({ year, value, isWhole, months }) => [
      year,
      value,
      isWhole,
      months.length,
    ]),
    [
      [2026, 1310, false, 2],
      [2024, 5, true, 12],
    ],
  );
  assert.deepEqual(
    yearlyAverages(measure, measure.months.slice(0, 3)).map(({ year, isWhole }) => [year, isWhole]),
    [[2024, false]],
  );
});

test('every kind has words of its own', () => {
  const kinds = ['by-days', 'volume-by-days', 'total-by-total', 'simple'] as const;
  assert.equal(new Set(kinds.map(averageWords)).size, kinds.length);
});
