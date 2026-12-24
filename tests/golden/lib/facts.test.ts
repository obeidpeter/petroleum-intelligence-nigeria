import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluate, readFacts, resolvePeriods, withDerived } from './facts.ts';
import { makeFacts } from './made-up.ts';
import type { PeriodRule, ValueRule } from './types.ts';

const facts = makeFacts();

test('period rules resolve to published months', () => {
  const rules: [PeriodRule, string[]][] = [
    ['latest', ['2025-05']],
    ['previous', ['2025-04']],
    ['2025-09', ['2025-09']],
    [
      ['2025-02', '2025-01'],
      ['2025-01', '2025-02'],
    ],
    [{ from: '2025-02', to: '2025-04' }, ['2025-02', '2025-04']],
    [{ from: '2025-04', to: 'latest' }, ['2025-04', '2025-05']],
    [{ year: 2025 }, ['2025-01', '2025-02', '2025-04', '2025-05']],
    [{ year: 2024 }, ['2024-12']],
    [{ quarter: '2025-Q1' }, ['2025-01', '2025-02']],
    [{ lastN: 2 }, ['2025-04', '2025-05']],
    [{ lastN: 999 }, ['2024-12', '2025-01', '2025-02', '2025-04', '2025-05']],
  ];
  for (const [rule, expected] of rules)
    assert.deepEqual(resolvePeriods(rule, 'oil', facts), expected, JSON.stringify(rule));
});

test('value rules compute from the figures', () => {
  const over = { year: 2025 };
  const at = (period: string): ValueRule => ({ fn: 'value', measure: 'oil', period });
  const rules: [ValueRule, number][] = [
    [at('2025-02'), 200],
    [at('latest'), 300],
    [at('previous'), 100],
    [{ fn: 'max', measure: 'oil', over }, 300],
    [{ fn: 'min', measure: 'oil', over }, 100],
    [{ fn: 'sum', measure: 'oil', over }, 760],
    // Weighted by 31, 28, 30 and 31 days. The simple average would be 190.
    [{ fn: 'mean', measure: 'oil', over }, (160 * 31 + 200 * 28 + 100 * 30 + 300 * 31) / 120],
    [{ fn: 'mean', measure: 'gas', over }, 60],
    [{ fn: 'nth', n: 2, order: 'desc', measure: 'oil', over }, 200],
    [{ fn: 'nth', n: 2, order: 'asc', measure: 'oil', over }, 160],
    [{ fn: 'diff', a: at('2025-04'), b: at('2025-02') }, -100],
    [{ fn: 'ratio', a: at('2025-04'), b: at('2025-02') }, 0.5],
    [{ fn: 'ratio', a: at('2025-04'), b: at('2025-02'), percent: true }, 50],
    [{ fn: 'scale', of: at('2025-02'), by: 0.001 }, 0.2],
    [{ fn: 'perDay', of: { fn: 'literal', value: 580 }, period: '2024-02' }, 20],
    [{ fn: 'perDay', of: { fn: 'literal', value: 560 }, period: '2025-02', by: 0.5 }, 10],
    [{ fn: 'data', file: 'routes/shop', path: 'costs.1.low' }, 7],
    [{ fn: 'literal', value: 37 }, 37],
  ];
  for (const [rule, expected] of rules)
    assert.equal(evaluate(rule, facts), expected, JSON.stringify(rule));
});

test('a rule that data/ cannot answer is an error', () => {
  const rules: [unknown, RegExp][] = [
    [{ fn: 'value', measure: 'rigs', period: 'latest' }, /no measure "rigs"/],
    [{ fn: 'value', measure: 'constructor', period: 'latest' }, /no measure/],
    [{ fn: 'value', measure: 'oil', period: '2025-03' }, /no figure for 2025-03/],
    [{ fn: 'value', measure: 'oil', period: 'June' }, /unknown period rule/],
    [{ fn: 'max', measure: 'oil', over: { year: 2019 } }, /no figures/],
    [{ fn: 'max', measure: 'oil', over: { decade: 2020 } }, /unknown period rule/],
    [{ fn: 'nth', n: 9, order: 'asc', measure: 'oil', over: { year: 2025 } }, /has 4 figures/],
    [{ fn: 'nth', n: 0, order: 'asc', measure: 'oil', over: { year: 2025 } }, /has 4 figures/],
    [{ fn: 'perDay', of: { fn: 'literal', value: 1 }, period: 'latest' }, /needs a month/],
    [{ fn: 'data', file: 'routes/shop', path: 'costs.9.low' }, /no number at costs\.9\.low/],
    [{ fn: 'data', file: 'routes/shop', path: 'name' }, /no number at name/],
    [{ fn: 'median', measure: 'oil', over: { year: 2025 } }, /unknown value rule/],
  ];
  for (const [rule, message] of rules)
    assert.throws(() => evaluate(rule as ValueRule, facts), message, JSON.stringify(rule));
});

test('derived measures cover the months both inputs have', () => {
  const series = (unit: string, quantity: string, values: [string, number][]) => ({
    unit,
    quantity,
    values: new Map(values),
  });
  const all = withDerived({
    combined: series('kb/d', 'rate', [
      ['2025-01', 200],
      ['2025-02', 300],
    ]),
    crude: series('kb/d', 'rate', [['2025-01', 150]]),
  });
  assert.deepEqual(all['condensate'], series('kb/d', 'rate', [['2025-01', 50]]));
  assert.deepEqual(all['condensate-share'], series('%', 'share', [['2025-01', 25]]));
  assert.equal(all['domestic-share'], undefined);
});

test('the real data can be read', () => {
  const real = readFacts(fileURLToPath(new URL('../../../data', import.meta.url)));
  for (const measure of ['combined', 'crude', 'gas', 'domestic', 'condensate', 'domestic-share'])
    assert.ok(evaluate({ fn: 'value', measure, period: 'latest' }, real) > 0, measure);
  const low = { fn: 'data', file: 'routes/lpg-distribution', path: 'startup.low' } as const;
  const high = { ...low, path: 'startup.high' };
  assert.ok(evaluate(low, real) < evaluate(high, real));
});

test('an assistant that is asked about some months is graded on those', () => {
  const folder = fileURLToPath(new URL('../../../data', import.meta.url));
  const all = readFacts(folder).measures;
  const some = readFacts(
    folder,
    (series, period) => series !== 'gas' && period >= '2026-03' && period <= '2026-04',
  ).measures;
  const months = (measure = '') => [...(some[measure]?.values.keys() ?? [])];
  assert.deepEqual(months('combined'), ['2026-03', '2026-04']);
  assert.deepEqual(months('condensate'), ['2026-03', '2026-04']);
  assert.deepEqual([months('gas'), months('domestic-share')], [[], []]);
  assert.equal(some['crude']?.values.get('2026-03'), all['crude']?.values.get('2026-03'));
  assert.ok((all['combined']?.values.size ?? 0) > 2);
});
