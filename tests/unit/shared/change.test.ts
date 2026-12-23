import assert from 'node:assert/strict';
import test from 'node:test';
import { changeSince, compareMonths } from '../../../src/shared/change.ts';

const months = [
  { period: '2025-11', value: 1599.05 },
  { period: '2025-12', value: null },
  { period: '2026-09', value: 0 },
  { period: '2026-10', value: 1687.71 },
  { period: '2026-11', value: 1716.74 },
];

test('a change names the month it starts from', () => {
  const change = changeSince(months, '2026-11', 1);
  assert.equal(change?.from, '2026-10');
  assert.equal(change?.by, 29.03);
  assert.ok(Math.abs((change?.percent ?? 0) - (29.03 / 1687.71) * 100) < 1e-9);
  assert.equal(changeSince(months, '2026-11', 12)?.from, '2025-11');
});

test('there is no change without both figures', () => {
  assert.equal(changeSince(months, '2026-10', 10), undefined); // The month has no figure.
  assert.equal(changeSince(months, '2026-11', 3), undefined); // The month is not listed.
  assert.equal(changeSince(months, '2026-12', 1), undefined);
});

test('a change from zero has no percentage', () => {
  assert.deepEqual(changeSince(months, '2026-10', 1), { from: '2026-09', by: 1687.71 });
});

test('a comparison without both figures still names the month', () => {
  assert.deepEqual(compareMonths(months, '2025-12', '2026-11'), { from: '2025-12', by: null });
  assert.deepEqual(compareMonths(months, '2025-11', '2026-12'), { from: '2025-11', by: null });
  assert.deepEqual(compareMonths(months, '2026-10', '2026-11'), changeSince(months, '2026-11', 1));
  // Backwards works too: 0 is all of 1,687.71 less.
  assert.deepEqual(compareMonths(months, '2026-10', '2026-09'), {
    from: '2026-10',
    by: -1687.71,
    percent: -100,
  });
});
