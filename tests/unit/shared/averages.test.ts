import assert from 'node:assert/strict';
import test from 'node:test';
import {
  averageOf,
  averageWords,
  describeOpposed,
  opposedYears,
  yearlyAverages,
  yearsWithTwoFigures,
} from '../../../src/shared/averages.ts';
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

const twelve = (value: number) => Array.from({ length: 12 }, () => value);

test('a year has two figures when a reader can tell that of the report from that of the months', () => {
  const measure = makeShown({
    from: '2023-01',
    rows: [...twelve(10.5), ...twelve(20), ...twelve(30), 40],
    // The first one is the same with the one decimal that the months have.
    annual: { 2023: 10.54, 2024: 20.1, 2025: 29, 2026: 41 },
  });
  assert.deepEqual(
    yearsWithTwoFigures(measure).map(({ year, months, report }) => [
      ...[year, months.value, months.isWhole, report.value],
      report.cites,
    ]),
    [
      [2026, 40, false, 41, [{ source: 'report-2026', locator: 'Table of test' }]],
      [2025, 30, true, 29, [{ source: 'report-2025', locator: 'Table of test' }]],
      [2024, 20, true, 20.1, [{ source: 'report-2024', locator: 'Table of test' }]],
    ],
  );
  assert.deepEqual(yearsWithTwoFigures(makeShown({ from: '2025-01', rows: twelve(1) })), []);
});

test('two whole years in a row are opposed when the months fall and the reports rise', () => {
  const opposed = (annual: Record<number, number>, months: readonly number[]) =>
    opposedYears(makeShown({ from: '2024-01', rows: months, annual }));
  const falling = [...twelve(7.7), ...twelve(7.5)];
  const [found, ...others] = opposed({ 2024: 7.6, 2025: 7.9 }, falling);
  assert.deepEqual([found, others], [{ from: 2024, to: 2025, reports: 'up' }, []]);
  assert.equal(
    found && describeOpposed(found),
    'From 2024 to 2025 the figure rises in the annual reports and falls in the months.',
  );
  assert.deepEqual(opposed({ 2024: 7.9, 2025: 7.6 }, [...twelve(7.5), ...twelve(7.7)]), [
    { from: 2024, to: 2025, reports: 'down' },
  ]);
  // The same way, no change that a reader sees, one report only, and a year that has not ended.
  assert.deepEqual(opposed({ 2024: 7.9, 2025: 7.8 }, falling), []);
  assert.deepEqual(opposed({ 2024: 7.61, 2025: 7.64 }, falling), []);
  assert.deepEqual(opposed({ 2025: 7.9 }, falling), []);
  assert.deepEqual(opposed({ 2024: 7.6, 2025: 7.9 }, falling.slice(0, -1)), []);
});
