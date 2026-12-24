// Units, parts and wholes: what the engine knows about measures besides their figures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addUp,
  compositionsOf,
  groupOf,
  groupsBy,
  inAskedUnit,
  isPartOf,
  isVolume,
  mean,
  overall,
  overallFor,
  point,
  sumVolume,
  totalIn,
  viewIn,
  viewOf,
  wholeOf,
} from '../../../src/assistant/engine/index.ts';
import type { PeriodValue, SeriesView, UnitValue } from '../../../src/assistant/contract.ts';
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
  const result = addUp([one, two].map((view) => point(view as SeriesView, '2025-01')));
  assert.equal(result.value, 3.5);
  assert.deepEqual(result.measures, ['m1', 'm2.5']);
  assert.match(
    addUp([point(oil, '2025-01'), point(gas, '2025-01')]).refusal ?? '',
    /different units/,
  );
  assert.throws(() => addUp([]));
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

test('a measure is shown in the unit that a question asks for', () => {
  const price = makeView('price', 'US$/barrel', '2025-01', [75, 80]);
  const unitOf = (view: SeriesView, unit: string, isTotal = false) =>
    inAskedUnit(view, { unit }, isTotal)?.view.measure.unit;
  assert.equal(inAskedUnit(oil, undefined, false)?.view, oil);
  // "Barrels" for a daily rate are barrels a day.
  assert.equal(unitOf(oil, 'barrels'), 'barrels a day');
  assert.equal(unitOf(oil, 'million'), 'million barrels a day');
  assert.equal(unitOf(gas, 'Bscf/d'), 'Bscf/d');
  // Figures that would have nine digits are written in millions.
  assert.equal(unitOf(petrol, 'litres'), 'million litres a day');
  assert.equal(inAskedUnit(price, { unit: 'US$' }, false)?.view, price);
  assert.equal(inAskedUnit(price, { per: 'barrel' }, false)?.view, price);
  assert.equal(inAskedUnit(oil, { per: 'day' }, false)?.view, oil);
  for (const asked of [{ unit: 'tonnes' }, { unit: '₦' }, { per: 'well' }, { unsupported: 'x' }])
    assert.equal(inAskedUnit(oil, asked as UnitValue, false), undefined, JSON.stringify(asked));
  // The barrels of each month.
  assert.equal(
    inAskedUnit(oil, { unit: 'barrels' }, false, true)?.view.measure.unit,
    'million barrels',
  );
  // Nothing but zeros would be left.
  assert.equal(inAskedUnit(petrol, { unit: 'billion cubic metres' }, false), undefined);
  // A total stays a sum over the published unit, and is converted at the end.
  assert.deepEqual(inAskedUnit(oil, { unit: 'barrels' }, true), { view: oil, totalIn: 'barrels' });
  assert.equal(inAskedUnit(oil, { per: 'day' }, true), undefined);
  assert.equal(inAskedUnit(price, { unit: '₦' }, true), undefined);
});

test('a total is converted as one figure', () => {
  const total = sumVolume(gas, gas.months);
  const converted = totalIn(total, 'Bscf');
  assert.deepEqual([converted.value, converted.unit], [450.2505, 'Bscf']);
  assert.deepEqual(converted.used, total.used);
  // Many barrels are million barrels.
  assert.equal(totalIn(sumVolume(oil, ['2025-01']), 'barrels').unit, 'million barrels');
  assert.equal(totalIn(total, 'barrels'), total);
  // Long numbers have no decimals.
  const cubic = totalIn(sumVolume(petrol, ['2025-01']), 'cubic metres');
  assert.deepEqual([Math.round(cubic.value ?? 0), cubic.digits], [1_453_900, 0]);
});

test('a volume is an amount without a time and without money', () => {
  assert.deepEqual(
    ['barrels', 'Bscf', 'kb/d', 'litres a day', 'US$', '₦', 'US$/barrel', 'nothing'].filter(
      (unit) => isVolume({ unit }),
    ),
    ['barrels', 'Bscf'],
  );
  assert.equal(isVolume(), false);
});

test('months are put together into quarters and years', () => {
  const months = ['2025-02', '2025-03', '2025-04', '2026-01'];
  assert.deepEqual(groupsBy('quarter', months), [
    { label: 'Q1 2025', months: ['2025-02', '2025-03'], size: 3 },
    { label: 'Q2 2025', months: ['2025-04'], size: 3 },
    { label: 'Q1 2026', months: ['2026-01'], size: 3 },
  ]);
  assert.deepEqual(
    groupsBy('year', months).map(({ label, size }) => [label, size]),
    [
      ['2025', 12],
      ['2026', 12],
    ],
  );
  const span = (label?: string): PeriodValue => ({
    form: 'span',
    from: '2025-01',
    to: '2025-03',
    ...(label ? { label } : {}),
  });
  assert.deepEqual(groupOf(span('Q1 2025'), months), { label: 'Q1 2025', months, size: 3 });
  assert.deepEqual(groupOf(span('2025'), months), { label: '2025', months, size: 12 });
  // Any other time is known by its months, and is complete with the ones it has.
  assert.deepEqual(groupOf(span('last summer'), months), { label: '', months, size: 4 });
  assert.deepEqual(groupOf(undefined, months), { label: '', months, size: 4 });
});

test('the totals of several times have one unit', () => {
  const litres = overallFor(petrol, petrol.months, realContext, 'sum', 'litres');
  assert.deepEqual(
    [petrol.months, ['2025-01'], ['2025-02']].map((months) => litres(months).unit),
    ['billion litres', 'billion litres', 'billion litres'],
  );
  assert.equal(overallFor(petrol, petrol.months, realContext, 'mean')(['2025-01']).value, 46.9);
});

test('several months come to a total, an average or a share, as the measure has it', () => {
  const months = ['2026-01', '2026-02', '2026-03'];
  const of = (id: string, how?: 'mean' | 'sum') => {
    const view = realContext.measures.get(id) as SeriesView;
    const { value, unit } = overall(view, months, realContext, how);
    return [value, unit];
  };
  const valuesOf = (id: string) =>
    months.map((month) => realContext.measures.get(id)?.points.get(month)?.value as number);
  const add = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
  const near = ([value]: (string | number | null)[], expected: number) =>
    assert.ok(Math.abs((value as number) - expected) < 1e-6, `${value}, expected ${expected}`);

  near(of('gas'), add(valuesOf('gas')));
  near(of('gas', 'mean'), add(valuesOf('gas')) / 3);
  near(of('price-crude'), add(valuesOf('price-crude')) / 3);
  const [january = 0, february = 0, march = 0] = valuesOf('crude');
  near(of('crude'), (january * 31 + february * 28 + march * 31) / 90);
  near(of('crude', 'sum'), (january * 31 + february * 28 + march * 31) / 1000);
  // All gas flared as a part of all gas, and not the average of three percentages.
  near(of('gas-flared-share'), (add(valuesOf('gas-flared')) / add(valuesOf('gas'))) * 100);
  near(of('gas-flared-share', 'mean'), add(valuesOf('gas-flared-share')) / 3);
});
