import assert from 'node:assert/strict';
import test from 'node:test';
import {
  absencesOf,
  describeCoverage,
  describeStatuses,
  describeYear,
  groupByStatus,
  type CoveredMonth,
} from '../../../src/shared/coverage.ts';
import { periodRange } from '../../../src/shared/periods.ts';

const months = (
  from: string,
  to: string,
  statusOf: (period: string) => CoveredMonth['status'] = () => 'reported',
) => periodRange(from, to).map((period) => ({ period, status: statusOf(period) }));

test('a year names its months only when some of them are missing', () => {
  assert.equal(describeYear(months('2023-01', '2023-12')), 'Reported');
  assert.equal(describeYear(months('2026-01', '2026-10')), 'Jan to Oct, reported');
  assert.equal(describeYear([]), 'No figures');
});

test('a year names the months that can still change', () => {
  const late = (period: string) => (period > '2025-09' ? 'provisional' : 'reported');
  assert.equal(describeYear(months('2025-01', '2025-12', late)), 'Oct to Dec provisional');
  assert.equal(
    describeYear(months('2026-01', '2026-11', () => 'provisional')),
    'Jan to Nov, provisional',
  );
  const summer = (period: string) =>
    period > '2026-08' ? 'not_yet_published' : period > '2026-06' ? 'provisional' : 'reported';
  assert.equal(
    describeYear(months('2026-01', '2026-12', summer)),
    'Jan to Aug, Jul and Aug provisional',
  );
});

test('a gap is not counted, and months of two years are refused', () => {
  const gap = (period: string) => (period === '2025-06' ? 'missing' : 'reported');
  assert.equal(
    describeYear(months('2025-01', '2025-12', gap)),
    'Jan to May and Jul to Dec, reported',
  );
  assert.throws(() => describeYear(months('2025-12', '2026-01')), RangeError);
});

test('months are grouped by status in the order in which the statuses appear', () => {
  const status = (period: string) => (period > '2025-12' ? 'provisional' : 'reported');
  assert.deepEqual(groupByStatus(months('2025-11', '2026-02', status)), [
    { status: 'reported', periods: ['2025-11', '2025-12'] },
    { status: 'provisional', periods: ['2026-01', '2026-02'] },
  ]);
});

test('a sentence says how final the months are', () => {
  const status = (period: string) => (period > '2025-12' ? 'provisional' : 'reported');
  assert.equal(
    describeStatuses(months('2025-11', '2026-01', status)),
    'reported for November and December 2025, provisional for January 2026',
  );
});

/** Figures from March to June 2026 with a gap in April, and three months that are only announced. */
const gappy = months('2026-02', '2026-09', (period) =>
  period === '2026-04'
    ? 'missing'
    : period < '2026-03' || period > '2026-06'
      ? 'not_yet_published'
      : 'reported',
);

test('each month without a figure has its reason', () => {
  const today = '2026-08-15';
  assert.deepEqual(absencesOf(gappy, today), [
    { reason: 'before', periods: ['2026-02'], start: '2026-03' },
    { reason: 'left-out', periods: ['2026-04'] },
    { reason: 'not-yet', periods: ['2026-07'] },
    { reason: 'running', periods: ['2026-08'] },
    { reason: 'to-come', periods: ['2026-09'] },
  ]);
  assert.equal(
    describeCoverage(gappy, today),
    [
      '3 of the 4 months from March to June 2026 have a figure.',
      'The figures on this site start in March 2026, so there are none for February 2026.',
      'The publisher gives no usable figure for April 2026.',
      'July 2026 is not published yet.',
      'August 2026 is not published yet, because the month has not ended.',
      'September 2026 is still to come.',
    ].join(' '),
  );
});

test('the reasons can be asked for a part of the months, and for others', () => {
  const today = '2026-08-15';
  assert.deepEqual(absencesOf(gappy, today, ['2026-05', '2026-06']), []);
  assert.deepEqual(absencesOf(gappy, today, periodRange('2025-12', '2026-03')), [
    { reason: 'before', periods: ['2025-12', '2026-01', '2026-02'], start: '2026-03' },
  ]);
  assert.deepEqual(absencesOf(gappy, today, periodRange('2026-06', '2026-12')).at(-1), {
    reason: 'to-come',
    periods: ['2026-09', '2026-10', '2026-11', '2026-12'],
  });
  assert.equal(
    describeCoverage(gappy, today, ['2026-05', '2026-06']),
    'May and June 2026 have a figure.',
  );
  assert.equal(describeCoverage(gappy, today, ['2026-05']), 'May 2026 has a figure.');
  assert.equal(
    describeCoverage(gappy, today, ['2026-04']),
    'No month has a figure. The publisher gives no usable figure for April 2026.',
  );
  // Without any figure there is no start to name.
  assert.deepEqual(absencesOf([], today, ['2026-07', '2026-08']), [
    { reason: 'not-yet', periods: ['2026-07'] },
    { reason: 'running', periods: ['2026-08'] },
  ]);
});
