import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addMonths,
  comparePeriods,
  daysInMonth,
  formatPeriod,
  formatPeriods,
  formatPeriodSpan,
  isPeriod,
  monthNames,
  monthsBetween,
  parsePeriod,
  periodRange,
  quarterOf,
  quarterPeriods,
  spanName,
  toPeriod,
  wholeSpans,
} from '../../../src/shared/periods.ts';

const notPeriods = [
  '',
  '2026',
  '2026-00',
  '2026-13',
  '2026-1',
  '2026-001',
  '1949-12',
  '2100-01',
  '2026-08-01',
  ' 2026-08',
  '2026-08\n',
  '2026/08',
  'August 2026',
];

test('a period is a month from 1950 to 2099', () => {
  for (const period of ['1950-01', '2000-01', '2026-08', '2099-12'])
    assert.equal(isPeriod(period), true);
  for (const text of notPeriods) assert.equal(isPeriod(text), false, JSON.stringify(text));
});

test('every function refuses text that is not a period', () => {
  for (const text of notPeriods)
    for (const call of [
      () => parsePeriod(text),
      () => formatPeriod(text),
      () => monthsBetween('2026-01', text),
      () => comparePeriods(text, '2026-01'),
      () => addMonths(text, 1),
      () => daysInMonth(text),
      () => periodRange(text, '2026-01'),
      () => quarterOf(text),
    ])
      assert.throws(call, RangeError, JSON.stringify(text));
});

test('a period is read and written', () => {
  assert.deepEqual(parsePeriod('2026-08'), { year: 2026, month: 8 });
  assert.equal(toPeriod(2026, 8), '2026-08');
  assert.equal(toPeriod(2026, 12), '2026-12');
  for (const [year, month] of [
    [2026, 0],
    [2026, 13],
    [2026, 1.5],
    [26, 8],
    [NaN, 1],
  ] as const)
    assert.throws(() => toPeriod(year, month), RangeError);
});

test('a period is shown with a long or short month name', () => {
  assert.equal(formatPeriod('2026-08'), 'August 2026');
  assert.equal(formatPeriod('2026-08', 'short'), 'Aug 2026');
  assert.equal(formatPeriod('2025-01', 'short'), 'Jan 2025');
  assert.equal(monthNames.length, 12);
});

test('months are added across years in both directions', () => {
  assert.equal(addMonths('2026-08', 0), '2026-08');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-08', -20), '2024-12');
  assert.equal(addMonths('2024-02', 24), '2026-02');
  assert.throws(() => addMonths('1950-01', -1), RangeError);
  assert.throws(() => addMonths('2099-12', 1), RangeError);
});

test('the distance between months carries a sign and sorts them', () => {
  assert.equal(monthsBetween('2025-11', '2026-02'), 3);
  assert.equal(monthsBetween('2026-02', '2025-11'), -3);
  assert.equal(monthsBetween('2026-02', '2026-02'), 0);
  assert.deepEqual(['2026-10', '2025-12', '2026-02'].sort(comparePeriods), [
    '2025-12',
    '2026-02',
    '2026-10',
  ]);
});

test('month lengths follow the calendar', () => {
  const lengths = periodRange('2026-01', '2026-12').map(daysInMonth);
  assert.deepEqual(lengths, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(daysInMonth('2000-02'), 29);
  assert.equal(daysInMonth('2025-02'), 28);
});

test('a range includes both ends', () => {
  assert.deepEqual(periodRange('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(periodRange('2026-08', '2026-08'), ['2026-08']);
  assert.throws(() => periodRange('2026-08', '2026-07'), /2026-08 is after 2026-07/);
});

test('quarters hold three months each', () => {
  assert.deepEqual(quarterPeriods('2026-Q2'), ['2026-04', '2026-05', '2026-06']);
  assert.deepEqual(quarterPeriods('2026-Q4'), ['2026-10', '2026-11', '2026-12']);
  for (const quarter of ['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4'])
    for (const period of quarterPeriods(quarter)) assert.equal(quarterOf(period), quarter);
  for (const text of ['', '2026-Q0', '2026-Q5', '2026Q1', '2026-q1', '1999-Q4'])
    assert.throws(() => quarterPeriods(text), RangeError, text);
});

test('several months become one phrase', () => {
  const phrases: [string[], string][] = [
    [[], ''],
    [['2026-06'], 'June 2026'],
    [['2026-07', '2026-08'], 'July and August 2026'],
    [periodRange('2026-01', '2026-11'), 'January to November 2026'],
    [periodRange('2025-11', '2026-02'), 'November 2025 to February 2026'],
    [['2025-12', '2026-01'], 'December 2025 and January 2026'],
    [
      ['2026-01', '2026-03', '2026-04', '2026-05', '2026-08'],
      'January, March to May and August 2026',
    ],
    [['2025-06', '2026-06'], 'June 2025 and June 2026'],
    // A run that ends in another year than it began always names that year.
    [
      [...periodRange('2024-08', '2025-09'), ...periodRange('2025-11', '2025-12')],
      'August 2024 to September 2025, November and December 2025',
    ],
  ];
  for (const [months, expected] of phrases) assert.equal(formatPeriods(months), expected);
});

test('the short style and the span name months in the same way', () => {
  assert.equal(formatPeriods(['2026-01', '2026-02', '2026-03'], 'short'), 'Jan to Mar 2026');
  assert.equal(formatPeriods(['2026-07', '2026-08'], 'short'), 'Jul and Aug 2026');
  assert.equal(formatPeriodSpan('2024-01', '2026-11'), 'January 2024 to November 2026');
  assert.equal(formatPeriodSpan('2026-11', '2026-11'), 'November 2026');
  assert.throws(() => formatPeriodSpan('2026-11', '2026-10'), RangeError);
  // It says the same as the list of all these months, for a long span too.
  for (const to of ['2006-01', '2006-02', '2006-12', '2007-01', '2026-11'])
    for (const style of ['long', 'short'] as const)
      assert.equal(
        formatPeriodSpan('2006-01', to, style),
        formatPeriods(periodRange('2006-01', to), style),
      );
});

test('whole years, halves and quarters have a name of their own', () => {
  const names: [string[], string][] = [
    [periodRange('2025-01', '2025-12'), '2025'],
    [periodRange('2025-07', '2025-12'), 'H2 2025'],
    [periodRange('2026-04', '2026-06'), 'Q2 2026'],
    // As long as a year, a half or a quarter, but not one of the calendar.
    [periodRange('2025-02', '2026-01'), 'February 2025 to January 2026'],
    [periodRange('2026-02', '2026-04'), 'February to April 2026'],
    [periodRange('2026-01', '2026-08'), 'January to August 2026'],
    [['2026-06'], 'June 2026'],
  ];
  for (const [months, expected] of names) assert.equal(spanName(months), expected);
});

test('the whole quarters and years that some months lie in', () => {
  assert.deepEqual(wholeSpans(['2026-02', '2026-03', '2026-08'], 3), [
    ['2026-01', '2026-02', '2026-03'],
    ['2026-07', '2026-08', '2026-09'],
  ]);
  assert.deepEqual(wholeSpans(['2025-12', '2026-01'], 12).map(spanName), ['2025', '2026']);
  assert.deepEqual(wholeSpans([], 3), []);
});
