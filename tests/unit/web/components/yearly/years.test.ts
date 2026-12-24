import assert from 'node:assert/strict';
import test from 'node:test';
import { rangeRow, yearRows } from '../../../../../src/web/components/yearly/years.ts';
import { makeShown } from '../../../../fixtures/shown.ts';

const year = (value: number) => Array.from({ length: 12 }, () => value);
/** 2024 at 10, 2025 at 20 and two months of 2026 at 30. */
const long = makeShown({ from: '2024-01', rows: [...year(10), ...year(20), 30, 30] });
/** From July 2025 on, without a figure for August. */
const short = makeShown({ from: '2025-07', rows: [1, null, 1, 1, 1, 1, 4] });

test('there is a row for each year, the newest first, and each measure has its own months', () => {
  const rows = yearRows([long, short], '2024-01', '2026-02');
  assert.deepEqual(
    rows.map((row) => row.year),
    [2026, 2025, 2024],
  );
  const cells = rows.map(({ averages }) =>
    averages.map((average) => average && [Math.round(average.value), average.months.length]),
  );
  assert.deepEqual(cells, [
    [
      [30, 2],
      [4, 1],
    ],
    [
      [20, 12],
      [1, 5],
    ],
    [[10, 12], undefined],
  ]);
});

test('a year counts with all of its months, also those that are not shown', () => {
  const [row] = yearRows([long], '2025-06', '2025-07');
  assert.equal(row?.averages[0]?.months.length, 12);
});

test('the figure of an annual report stands in the row of its year, when it is another one', () => {
  const twice = makeShown({
    ...{ from: '2024-01', rows: [...year(10), ...year(20), 30, 30] },
    annual: { 2024: 10, 2025: 21 },
  });
  assert.deepEqual(
    yearRows([long, twice], '2024-01', '2026-02').map(({ reports }) =>
      reports.map((report) => report?.value),
    ),
    [
      [undefined, undefined],
      [undefined, 21],
      [undefined, undefined],
    ],
  );
  // A report says nothing about some of the months.
  assert.deepEqual(rangeRow([twice], '2025-01', '2025-12').reports, []);
});

test('a year in which no measure has a figure has no row', () => {
  assert.deepEqual(
    yearRows([short], '2020-01', '2026-12').map((row) => row.year),
    [2026, 2025],
  );
});

test('the row of the range has exactly the months shown', () => {
  const [first, second] = rangeRow([long, short], '2025-12', '2026-01').averages;
  assert.equal(first?.months.length, 2);
  assert.equal(second?.months.length, 2);
  assert.equal(rangeRow([short], '2025-08', '2025-08').averages[0], undefined);
});
