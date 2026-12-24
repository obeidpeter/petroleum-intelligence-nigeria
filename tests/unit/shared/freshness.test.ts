import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays,
  describeFreshness,
  describeNext,
  freshnessOf,
  latestPeriod,
  longestAgo,
  nextExpected,
  slowest,
} from '../../../src/shared/freshness.ts';

test('the next month is expected some days after it ends', () => {
  assert.deepEqual(nextExpected('2026-10', 20), { period: '2026-11', on: '2026-12-20' });
  assert.deepEqual(nextExpected('2026-11', 0), { period: '2026-12', on: '2026-12-31' });
  assert.deepEqual(nextExpected('2028-01', 1), { period: '2028-02', on: '2028-03-01' });
  assert.deepEqual(nextExpected('2026-12', 45), { period: '2027-01', on: '2027-03-17' });
});

const usual = { lagDays: 20 };

test('a month is due from the expected day, and late two weeks after it', () => {
  const state = (today: string) => freshnessOf('2026-10', usual, today).state;
  assert.deepEqual(
    ['2026-11-01', '2026-12-19', '2026-12-20', '2027-01-03', '2027-01-04', '2028-01-01'].map(state),
    ['up-to-date', 'up-to-date', 'due', 'due', 'late', 'late'],
  );
  assert.equal(freshnessOf('2026-10', usual, '2027-01-04').next.period, '2026-11');
});

test('a month without a usual day is worth a look one day, and never late', () => {
  const state = (today: string) => freshnessOf('2026-10', { lookAfterDays: 20 }, today).state;
  assert.deepEqual(['2026-12-19', '2026-12-20', '2028-01-01'].map(state), [
    'up-to-date',
    'due',
    'due',
  ]);
});

test('a figure that needs others comes with the slowest, and has no usual day if one has none', () => {
  assert.deepEqual(slowest([{ lagDays: 10 }, { lagDays: 20 }]), { lagDays: 20 });
  assert.deepEqual(slowest([{ lagDays: 30 }, { lookAfterDays: 20 }]), { lookAfterDays: 30 });
});

test('figures from several sources were read on the day of the oldest look', () => {
  assert.equal(longestAgo(['2026-12-23', '2026-11-30', '2026-12-01']), '2026-11-30');
  assert.equal(longestAgo([]), undefined);
});

test('days are counted across the end of a month, of a year and of a leap February', () => {
  assert.equal(addDays('2026-12-23', 30), '2027-01-22');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
});

test('the latest month is the last one with a figure', () => {
  const rows = [
    { period: '2026-01', value: 1 },
    { period: '2026-02', value: null },
    { period: '2026-03', value: 0 },
    { period: '2026-04', value: null },
  ];
  assert.equal(latestPeriod(rows), '2026-03');
  assert.equal(latestPeriod(rows.slice(1, 2)), undefined);
});

test('a sentence says when the next month comes', () => {
  const next = (today: string) => describeNext(freshnessOf('2026-10', usual, today), today);
  assert.deepEqual(['2026-12-19', '2026-12-20', '2027-01-04'].map(next), [
    'November 2026 is expected by 20 December 2026',
    'November 2026 is expected any day: it usually appears by 20 December 2026',
    'November 2026 is later than usual: it was expected by 20 December 2026',
  ]);
  assert.equal(
    describeFreshness('2026-10', freshnessOf('2026-10', usual, '2026-12-19'), '2026-12-19'),
    'October 2026 is the newest month with a figure. November 2026 is expected by 20 December 2026.',
  );
});

test('without a usual day the sentence names the day of the last look, and calls nothing late', () => {
  for (const today of ['2026-11-15', '2026-12-20', '2027-06-01'])
    assert.equal(
      describeNext(freshnessOf('2026-10', { lookAfterDays: 20 }, today), '2026-12-02'),
      'November 2026 was not out on 2 December 2026, and no usual day for it is known',
    );
});
