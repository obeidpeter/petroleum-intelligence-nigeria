// Units, parts and wholes: what the engine knows about measures besides their figures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  add,
  compositionsOf,
  isPartOf,
  mean,
  point,
  sumVolume,
  viewIn,
  viewOf,
  wholeOf,
} from '../../../src/assistant/engine/index.ts';
import type { SeriesView } from '../../../src/assistant/contract.ts';
import { shareOf } from '../../../src/shared/measures.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { makeView } from '../../fixtures/view.ts';

/** The unit, the decimals and the figures. */
const shown = (view: SeriesView | undefined) =>
  view && [
    view.measure.unit,
    view.measure.digits,
    ...[...view.points.values()].map(({ value }) => value),
  ];

const oil = makeView('rate', 'kb/d', '2025-01', [1555.22, null, 1716.74]);
const gas = makeView('volume', 'MMSCF', '2025-01', [240_250.5, 210_000]);
const petrol = makeView('rate', 'million litres a day', '2025-01', [46.9, 50]);

test('a measure in another unit keeps the digits that were published', () => {
  assert.deepEqual(shown(viewIn(oil, 'barrels a day')), ['barrels a day', 0, 1_555_220, 1_716_740]);
  assert.deepEqual(shown(viewIn(oil, 'million barrels a day')), [
    'million barrels a day',
    3,
    1.55522,
    1.71674,
  ]);
  assert.deepEqual(shown(viewIn(gas, 'Bscf')), ['Bscf', 1, 240.2505, 210]);
  // 46.9 has three digits, so the result has four: not 294,992.
  assert.deepEqual(shown(viewIn(petrol, 'barrels a day')), ['barrels a day', 0, 295_000, 314_500]);
  const tenths = makeView('rate', 'billion cubic feet a day', '2025-01', [0.9, 1.1]);
  assert.deepEqual(shown(viewIn(tenths, 'MMSCF/d')), ['MMSCF/d', 0, 900, 1100]);
});

test('a daily rate and a volume become each other with the days of each month', () => {
  const barrels = viewIn(oil, 'million barrels');
  assert.equal(barrels?.measure.quantity, 'volume');
  assert.deepEqual(shown(barrels), ['million barrels', 2, 48.21182, 53.21894]);
  // Added up, it is what the engine makes of the daily rate.
  const months = ['2025-01', '2025-03'];
  assert.equal(
    sumVolume(barrels as SeriesView, months).value?.toFixed(4),
    sumVolume(oil, months).value?.toFixed(4),
  );
  const daily = viewIn(gas, 'Bscf/d');
  assert.equal(daily?.measure.quantity, 'rate');
  assert.deepEqual(shown(daily), ['Bscf/d', 3, 7.7500161, 7.5]);
  // The average day of both months, and not the average of two averages.
  const days = 31 + 28;
  assert.equal(
    mean(daily as SeriesView, ['2025-01', '2025-02']).value?.toFixed(6),
    (450.2505 / days).toFixed(6),
  );
});

test('a view without an exact way into the unit is no view', () => {
  assert.equal(viewIn(oil, 'tonnes a day'), undefined);
  assert.equal(viewIn(gas, 'barrels'), undefined);
  assert.equal(viewIn(oil, 'kb/d'), oil);
});

test('parts and wholes follow the records', () => {
  const pairs: [part: string, whole: string, expected: boolean][] = [
    ['crude', 'combined', true],
    ['condensate', 'combined', true],
    ['combined', 'crude', false],
    ['gas-exports', 'gas-utilised', true],
    ['gas-exports', 'gas', true],
    ['gas-to-power', 'gas-supply', true],
    ['gas-to-power', 'gas', false],
    ['petrol-consumption', 'petrol-supply', false],
    ['gas', 'gas', false],
  ];
  for (const [part, whole, expected] of pairs)
    assert.equal(isPartOf(part, whole, realContext), expected, `${part} in ${whole}`);
  assert.deepEqual(
    compositionsOf('gas', realContext).map(({ parts }) => parts.length),
    [3, 2],
  );
  assert.deepEqual(compositionsOf('crude', realContext), []);
});

test('only different parts of one whole may be added up', () => {
  const cases: [ids: string[], whole: string | undefined, isComplete?: boolean][] = [
    [['petrol-imports', 'petrol-supply-domestic'], 'petrol-supply', true],
    [['crude', 'condensate'], 'combined', true],
    [['domestic', 'gas-exports'], 'gas-utilised', false],
    [['domestic', 'gas-exports', 'gas-field-use'], 'gas-utilised', true],
    [['domestic', 'gas-exports', 'gas-field-use', 'gas-flared', 'gas-shrinkage'], 'gas', true],
    [['gas-flared', 'gas-exports'], 'gas', false],
    [['gas-associated', 'gas-nonassociated'], 'gas', true],
    // Flared gas is associated gas as well.
    [['gas-flared', 'gas-associated'], undefined],
    [['crude', 'combined'], undefined],
    [['petrol-imports', 'diesel-imports'], undefined],
    // No balance says that the uses of gas are all of it.
    [['gas-to-power', 'gas-to-industry'], undefined],
    [['combined', 'gas'], undefined],
    [['gas'], undefined],
  ];
  for (const [ids, whole, isComplete] of cases) {
    const found = wholeOf(ids, realContext);
    assert.deepEqual([found?.whole, found?.isComplete], [whole, isComplete], ids.join(' + '));
  }
  assert.ok(wholeOf(['gas-associated', 'gas-nonassociated'], realContext)?.exceptions.length);
});

test('figures of several measures are added up', () => {
  const [one, two] = [1, 2.5].map((value) =>
    makeView('volume', 'MMSCF', '2025-01', [value], `m${value}`),
  );
  const result = add([one, two].map((view) => point(view as SeriesView, '2025-01')));
  assert.equal(result.value, 3.5);
  assert.deepEqual(result.measures, ['m1', 'm2.5']);
  assert.match(
    add([point(oil, '2025-01'), point(gas, '2025-01')]).refusal ?? '',
    /different units/,
  );
  assert.throws(() => add([]));
});

test('one measure in percent of another has a figure where both have one', () => {
  const part = makeView('rate', 'kb/d', '2025-01', [50, 60, 70], 'part');
  const whole = makeView('rate', 'kb/d', '2025-01', [200, null, 280], 'whole');
  const view = viewOf(
    shareOf(part.measure, whole.measure, { name: 'Part of whole', shortName: 'Part' }),
  );
  assert.deepEqual(shown(view), ['%', 2, 25, 25]);
  assert.deepEqual(view.months, ['2025-01', '2025-03']);
  assert.equal(view.measure.quantity, 'share');
});
