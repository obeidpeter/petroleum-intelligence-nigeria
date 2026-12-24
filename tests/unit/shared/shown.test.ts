import assert from 'node:assert/strict';
import test from 'node:test';
import { sharedMonths } from '../../../src/shared/shown.ts';
import { makeAllShown, makeShown } from '../../fixtures/shown.ts';

const gas = {
  from: '2025-01',
  unit: 'MMSCF',
  quantity: 'volume',
  perDay: { unit: 'Bscf/d', divisor: 1000 },
} as const;

test('a volume is shown as the average of a day, beside what was published', () => {
  const { unit, quantity, averageKind, published, months } = makeShown({
    ...gas,
    rows: [62_000, 42_000, null],
  });
  assert.deepEqual(
    { unit, quantity, averageKind },
    {
      unit: 'Bscf/d',
      quantity: 'rate',
      averageKind: 'volume-by-days',
    },
  );
  assert.equal(published?.unit, 'MMSCF');
  // 62,000 in 31 days and 42,000 in 28 days.
  assert.deepEqual(
    months.map(({ value, published: volume, weight }) => [value, volume, weight]),
    [
      [2, 62_000, 31],
      [1.5, 42_000, 28],
      [null, undefined, 31],
    ],
  );
});

test('other measures keep their unit and count their months in their own way', () => {
  const rate = makeShown({ from: '2025-01', rows: [1, 2] });
  assert.equal(rate.averageKind, 'by-days');
  assert.deepEqual(
    rate.months.map(({ weight }) => weight),
    [31, 28],
  );
  for (const [unit, quantity] of [
    ['rigs', 'count'],
    ['days', 'days'],
    ['US$/barrel', 'price'],
    // A volume that is not shown for a day.
    ['MMSCF', 'volume'],
  ] as const) {
    const measure = makeShown({ from: '2025-01', rows: [1, 2], unit, quantity });
    assert.equal(measure.unit, unit);
    assert.equal(measure.published, undefined);
    assert.equal(measure.averageKind, 'simple');
    assert.deepEqual(
      measure.months.map(({ weight }) => weight),
      [1, 1],
    );
  }
});

test('a share counts its months by the size of the whole, and comes with the later figure', () => {
  const all = makeAllShown([
    { id: 'domestic', ...gas, rows: [15_500, 14_000] },
    { id: 'gas', ...gas, rows: [31_000, 87_000] },
  ]);
  const share = all.get('domestic-share');
  assert.equal(share?.averageKind, 'total-by-total');
  assert.equal(share?.digits, 1);
  assert.deepEqual(
    share?.months.map(({ weight }) => weight),
    [31_000, 87_000],
  );
  assert.deepEqual(
    [...all.values()].map(({ id, cadence }) => [id, cadence]),
    [
      ['domestic', { lagDays: 10 }],
      ['gas', { lagDays: 20 }],
      ['domestic-share', { lagDays: 20 }],
    ],
  );
});

test('shared months are those in which every measure has a figure', () => {
  const one = makeShown({ from: '2025-01', rows: [1, null, 3, 4] });
  const two = makeShown({ from: '2025-02', rows: [1, 0, 3, 4] });
  assert.deepEqual(sharedMonths([one, two]), ['2025-03', '2025-04']);
  assert.deepEqual(sharedMonths([one]), ['2025-01', '2025-03', '2025-04']);
  assert.deepEqual(sharedMonths([]), []);
});
