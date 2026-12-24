import assert from 'node:assert/strict';
import test from 'node:test';
import {
  basisText,
  capacityText,
  isAhead,
  statusNames,
  statusText,
} from '../../../src/shared/asset-words.ts';

test('a status is written with its day, and one without a source as not stated', () => {
  assert.equal(
    statusText({ status: 'operating', statusAsOf: '2026-11-30' }),
    'Operating, as of 30 November 2026',
  );
  assert.equal(statusText({ status: 'not-stated' }), 'Status not stated');
  assert.equal(new Set(Object.values(statusNames)).size, 7);
});

test('a capacity keeps the decimals of its source', () => {
  assert.equal(
    capacityText({ value: 650_000, unit: 'barrels per day' }),
    '650,000 barrels per day',
  );
  assert.equal(capacityText({ value: 507.6, unit: 'MW' }), '507.6 MW');
});

test('a capacity says whose figure it is and from which day, once', () => {
  assert.equal(
    basisText({ basis: 'Design capacity stated by the operator', asOf: '2026-01-20' }),
    'Design capacity stated by the operator, as of 20 January 2026.',
  );
  assert.equal(
    basisText({ basis: 'Capacity on an undated page, read on this date', asOf: '2026-12-23' }),
    'Capacity on an undated page, read on 23 December 2026.',
  );
  // "Which has no date, as of 23 December" would contradict itself.
  assert.equal(
    basisText({ basis: 'As stated on the page, which has no date', asOf: '2026-12-23' }),
    'As stated on the page, which has no date. Read on 23 December 2026.',
  );
});

test('only a facility that is not finished has a planned capacity', () => {
  const ahead = Object.keys(statusNames).filter((status) =>
    isAhead({ status: status as keyof typeof statusNames }),
  );
  assert.deepEqual(ahead, ['under-construction', 'planned']);
});
