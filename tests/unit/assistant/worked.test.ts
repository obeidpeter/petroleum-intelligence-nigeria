import assert from 'node:assert/strict';
import test from 'node:test';
import { commonMonth, publishedMonths, workOut } from '../../fixtures/worked.ts';
import type { Facts } from '../../golden/lib/facts.ts';

const facts: Facts = {
  measures: {
    oil: {
      unit: 'kb/d',
      quantity: 'rate',
      values: new Map([
        ['2026-01', 100],
        ['2026-02', 200],
        ['2026-03', 300],
      ]),
    },
    'gas-exports': {
      unit: 'MMSCF',
      quantity: 'volume',
      values: new Map([
        ['2026-01', 310],
        ['2026-02', 560],
      ]),
    },
  },
  file: () => undefined,
};

test('figures are worked out as they are written', () => {
  const cases: [text: string, expected: number][] = [
    ['oil@2026-02', 200],
    ['oil@latest', 300],
    ['oil@2026-02 - oil@2026-01 * 2', 0],
    ['(oil@2026-02 - oil@2026-01) / oil@2026-01 * 100', 100],
    ['sum(gas-exports@2026-01..2026-02)', 870],
    ['mean(gas-exports@2026)', 435],
    ['vol(oil@2026-01..2026-02) / 1000', 8.7],
    ['day(oil@2026-01..2026-02)', 8700 / 59],
    ['day(gas-exports@2026-02)', 20],
    ['max(day(gas-exports@2026-01), oil@2026)', 300],
    ['min(oil@2026)', 100],
  ];
  for (const [text, expected] of cases)
    assert.ok(Math.abs(workOut(text, facts) - expected) < 1e-9, text);
  assert.equal(workOut('oil@latest', facts, '2026-02'), 200);
});

test('what cannot be worked out is an error', () => {
  for (const text of ['oil@2025', 'oil@2026', 'coal@2026-01', 'best(oil@2026)', 'oil@2026-01 2'])
    assert.throws(() => workOut(text, facts), text);
});

test('the months of a measure are the published ones', () => {
  assert.deepEqual(publishedMonths(facts, 'oil', '2026-02..2026-12'), ['2026-02', '2026-03']);
  assert.equal(commonMonth(facts, ['oil', 'gas-exports']), '2026-02');
});
