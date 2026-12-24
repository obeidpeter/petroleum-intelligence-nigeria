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

test('the figure of a report for a whole year is shown like the months beside it', () => {
  // 2024 has 366 days.
  const volume = makeShown({ ...gas, rows: [62_000], annual: { 2024: 366_000, 2025: 730_000 } });
  assert.deepEqual(
    volume.annual?.map(({ value, published }) => [value, published]),
    [
      [1, 366_000],
      [2, 730_000],
    ],
  );
  const bank = makeShown({ from: '2025-01', rows: [1.5], unit: 'mb/d', annual: { 2025: 1.52 } });
  assert.deepEqual(
    bank.annual?.map(({ value, published }) => [value, published]),
    [[1520, undefined]],
  );
  const rate = makeShown({ from: '2025-01', rows: [1], annual: { 2025: 1.25 } });
  assert.deepEqual([rate.annual?.length, rate.annual?.[0]?.value], [1, 1.25]);
  assert.ok(!('annual' in makeShown({ from: '2025-01', rows: [1] })));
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
    // A volume that nobody shows for a day.
    ['cargoes', 'volume'],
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

test('measures of one kind have one unit, whatever their publishers print', () => {
  const show = (unit: string, value: number, digits: number) =>
    makeShown({ from: '2026-10', rows: [value], unit, digits });
  const bank = show('mb/d', 1.51, 2);
  assert.deepEqual([bank.unit, bank.digits, bank.months[0]?.value], ['kb/d', 0, 1510]);
  assert.deepEqual(bank.printed, { unit: 'mb/d', digits: 2, factor: 1000 });
  const gasOfNmdpra = show('billion cubic feet a day', 4.95, 3);
  assert.deepEqual([gasOfNmdpra.unit, gasOfNmdpra.digits], ['Bscf/d', 2]);
  assert.equal(gasOfNmdpra.months[0]?.value, 4.95);
  // Only written in a shorter way, so there is nothing to tell a reader.
  const petrol = show('million litres a day', 53.4, 1);
  assert.deepEqual([petrol.unit, petrol.months[0]?.value], ['m litres/d', 53.4]);
  assert.equal(petrol.printed, undefined);
  // A volume of gas without a wish of its own is shown like all other gas.
  const lost = makeShown({ from: '2021-01', rows: [3100], unit: 'MMSCF', quantity: 'volume' });
  assert.deepEqual(
    [lost.unit, lost.months[0]?.value, lost.published?.unit],
    ['Bscf/d', 0.1, 'MMSCF'],
  );
});

test('a measure has its short name everywhere, and is still found by the long one', () => {
  const [oil, rest] = [
    makeAllShown([
      { id: 'combined', from: '2025-01', rows: [1700] },
      {
        ...{ id: 'crude', shortName: 'Crude oil', from: '2025-01' },
        rows: [{ value: 1500, note: 'After reconciliation, 1,520 kb/d.' }],
      },
    ]),
  ].flatMap((all) => [all.get('crude'), all.get('condensate')]);
  assert.equal(oil?.name, 'Crude oil');
  assert.ok(oil?.aliases.includes('Crude oil in full'));
  // The note on a figure that is worked out names the measure in the same way.
  assert.equal(rest?.months[0]?.note, 'Crude oil: After reconciliation, 1,520 kb/d.');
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
