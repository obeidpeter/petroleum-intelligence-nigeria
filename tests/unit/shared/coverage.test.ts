import assert from 'node:assert/strict';
import test from 'node:test';
import { describeYear, groupByStatus, type CoveredMonth } from '../../../src/shared/coverage.ts';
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
