import assert from 'node:assert/strict';
import test from 'node:test';
import { comparedFigures } from '../../../../../src/web/pages/overview/comparison.ts';
import { makeData } from '../../../../fixtures/dataset.ts';

const { combined, domestic } = makeData().dataset.metrics;
const compared = (...[metric, months]: Parameters<typeof comparedFigures>) => {
  const { start, end } = comparedFigures(metric, months);
  return [start.period, end.period];
};

test('the two latest published months are compared until others are chosen', () => {
  assert.ok(combined && domestic);
  // March has no figure for oil.
  assert.deepEqual(compared(combined, {}), ['2025-01', '2025-02']);
  assert.deepEqual(compared(domestic, {}), ['2025-02', '2025-03']);
  assert.deepEqual(compared(domestic, { start: '2025-01' }), ['2025-01', '2025-03']);
  assert.deepEqual(compared(domestic, { start: '2025-03', end: '2025-01' }), [
    '2025-03',
    '2025-01',
  ]);
});

test('a month without a figure gives way to one of the latest', () => {
  assert.ok(combined);
  assert.deepEqual(compared(combined, { start: '2025-03', end: '2024-12' }), [
    '2025-01',
    '2025-02',
  ]);
});

test('a series with one figure is compared with itself', () => {
  assert.ok(domestic);
  const single = { ...domestic, rows: domestic.rows.slice(0, 1) };
  assert.deepEqual(compared(single, {}), ['2025-01', '2025-01']);
});
