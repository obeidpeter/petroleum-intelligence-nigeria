import assert from 'node:assert/strict';
import test from 'node:test';
import { breakDown, describeParts } from '../../../src/shared/parts.ts';
import type { ShownMeasure } from '../../../src/shared/shown.ts';
import { makeAllShown } from '../../fixtures/shown.ts';

const gas = { from: '2025-01', unit: 'MMSCF', quantity: 'volume' } as const;
const perDay = { unit: 'Bscf/d', divisor: 1000 };
const all = makeAllShown([
  { id: 'whole', ...gas, perDay, rows: [62_000, 28_000, null] },
  { id: 'sold', ...gas, perDay, rows: [15_500, 21_000, 1], shortName: 'Gas sold' },
  { id: 'burnt', ...gas, perDay, rows: [31_000, 14_000, 1], shortName: 'Gas burnt' },
  // Too small for the larger unit, so pages show it as it is published.
  { id: 'lost', ...gas, rows: [3100, null, 1], shortName: 'Gas lost' },
  { id: 'oil', from: '2025-01', rows: [1, 1] },
]);
const get = (id: string) => all.get(id) as ShownMeasure;
const parts = ['sold', 'burnt', 'lost'].map(get);

test('each part has its share and the unit of the total, and the rest is what is left', () => {
  const january = breakDown(get('whole'), parts, '2025-01');
  assert.equal(january?.value, 2);
  assert.deepEqual(
    january?.parts.map(({ measure, value, percent }) => [measure.id, value, percent]),
    [
      ['sold', 0.5, 25],
      ['burnt', 1, 50],
      ['lost', 0.1, 5],
    ],
  );
  // 62,000 − 15,500 − 31,000 − 3,100 = 12,400.
  assert.deepEqual(january?.rest, { value: 0.4, percent: 20 });
});

test('parts can come to more than the total, and one without a figure says why', () => {
  const february = breakDown(get('whole'), parts, '2025-02');
  assert.deepEqual(february?.rest, { value: -0.25, percent: -25 });
  const lost = february?.parts[2];
  assert.deepEqual([lost?.value, lost?.percent, lost?.status], [null, null, 'missing']);
  assert.equal(describeParts(february?.parts ?? []), 'gas sold 75.0% and gas burnt 50.0%');
});

test('there are no parts without a total, and none in another unit', () => {
  assert.equal(breakDown(get('whole'), parts, '2025-03'), undefined);
  assert.equal(breakDown(get('whole'), parts, '2025-04'), undefined);
  assert.throws(() => breakDown(get('whole'), [get('oil')], '2025-01'), RangeError);
});

test('the largest part comes first, under the name that a page gives it', () => {
  const january = breakDown(get('whole'), parts, '2025-01');
  assert.equal(
    describeParts(january?.parts ?? []),
    'gas burnt 50.0%, gas sold 25.0% and gas lost 5.0%',
  );
  assert.equal(
    describeParts(january?.parts.slice(0, 1) ?? [], ({ id }) => `“${id}”`),
    '“sold” 25.0%',
  );
});
