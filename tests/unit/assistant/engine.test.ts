import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compare,
  describeAbsence,
  difference,
  newest,
  max,
  mean,
  min,
  monthsAskedFor,
  nth,
  overall,
  point,
  range,
  rank,
  ratio,
  shareIn,
  stepsOf,
  sumVolume,
  trend,
  viewOf,
  whyAbsent,
} from '../../../src/assistant/engine/index.ts';
import { periodRange } from '../../../src/shared/periods.ts';
import { makeView } from '../../fixtures/view.ts';

const now = '2025-07-10';
/** Published from January to May 2025, with a gap in March. June is late. */
const oil = makeView('rate', 'kb/d', '2025-01', [
  100,
  { value: 200, status: 'revised' },
  null,
  200,
  { value: 150, status: 'provisional' },
  { value: null, status: 'not_yet_published' },
]);
const gas = makeView('volume', 'MMSCF', '2025-01', [10, 30, 20, 40.5]);
const months = periodRange('2025-01', '2025-06');

test('a view holds the published months only', () => {
  assert.deepEqual(oil.months, ['2025-01', '2025-02', '2025-04', '2025-05']);
  assert.deepEqual([oil.first, oil.latest], ['2025-01', '2025-05']);
  assert.equal(viewOf(oil.measure), viewOf(oil.measure));
  const empty = makeView('rate', 'kb/d', '2025-01', [null]);
  assert.deepEqual([empty.first, empty.latest, empty.months], [undefined, undefined, []]);
});

test('a period becomes months, whether published or not', () => {
  assert.deepEqual(monthsAskedFor({ form: 'latest' }, oil), ['2025-05']);
  assert.deepEqual(monthsAskedFor({ form: 'month', month: '2025-06' }, oil), ['2025-06']);
  assert.deepEqual(monthsAskedFor({ form: 'last', count: 3 }, oil), [
    '2025-02',
    '2025-04',
    '2025-05',
  ]);
  const span = (from: string, to: string) => monthsAskedFor({ form: 'span', from, to }, oil);
  assert.deepEqual(span('2025-01', '2025-06'), months);
  assert.deepEqual(span('2025-04', 'latest'), ['2025-04', '2025-05']);
  assert.deepEqual(span('first', '2025-02'), ['2025-01', '2025-02']);
  // Outside of what is published, the month that was named says why there is nothing.
  assert.deepEqual(span('2025-07', 'latest'), ['2025-07']);
  assert.deepEqual(span('first', '2024-11'), ['2024-11']);
  const last = (count: number) => monthsAskedFor({ form: 'last', count }, oil);
  assert.deepEqual(last(5), periodRange('2025-01', '2025-05'));
  assert.deepEqual(last(12), periodRange('2024-06', '2025-05'));
  assert.equal(last(100_000)[0], '2000-01');
  const before = (count: number) => monthsAskedFor({ form: 'before-latest', months: count }, oil);
  assert.deepEqual([before(1), before(12)], [['2025-04'], ['2024-05']]);
  assert.deepEqual(before(100_000), ['2000-01']);
  assert.deepEqual(monthsAskedFor(undefined, oil), periodRange('2025-01', '2025-05'));
  assert.deepEqual(monthsAskedFor({ form: 'all' }, oil), periodRange('2025-01', '2025-05'));
  const empty = makeView('rate', 'kb/d', '2025-01', []);
  assert.deepEqual(monthsAskedFor(undefined, empty), []);
  assert.deepEqual(monthsAskedFor({ form: 'before-latest', months: 1 }, empty), []);
  assert.throws(() => monthsAskedFor({ form: 'unread' }, oil), /not read/);
});

test('a missing month has a reason', () => {
  const reasons = ['2024-12', '2025-03', '2025-06', '2025-07', '2025-09'].map((month) =>
    whyAbsent(month, oil, now),
  );
  assert.deepEqual(reasons, ['before', 'gap', 'not-yet', 'future', 'future']);
  assert.deepEqual(
    describeAbsence(['2024-12', '2025-03', '2025-06', '2025-07', '2025-08', '2025-09'], oil, now),
    [
      'The figures on this site start in January 2025, so there are none for December 2024.',
      'The source has no usable figure for March 2025.',
      'June 2025 is not published yet.',
      'July 2025 is not published yet, because the month has not ended.',
      'August and September 2025 are still to come.',
    ],
  );
});

test('one month', () => {
  const found = point(oil, '2025-02');
  assert.deepEqual(
    [found.value, found.unit, found.used, found.missing, found.statuses],
    [200, 'kb/d', ['2025-02'], [], ['revised']],
  );
  const absent = point(oil, '2025-03');
  assert.deepEqual([absent.value, absent.missing], [null, ['2025-03']]);
  assert.match(absent.refusal ?? '', /no published figure/);
  assert.equal(newest(oil).value, 150);
  assert.equal(newest(makeView('rate', 'kb/d', '2025-01', [])).value, null);
});

test('highest, lowest and ranked months name every month with the figure', () => {
  assert.deepEqual(
    [max(oil, months).value, max(oil, months).months],
    [200, ['2025-02', '2025-04']],
  );
  assert.deepEqual([min(oil, months).value, min(oil, months).months], [100, ['2025-01']]);
  assert.deepEqual(max(oil, months).missing, ['2025-03', '2025-06']);
  assert.deepEqual(nth(oil, months, 3, 'highest').months, ['2025-05']);
  assert.equal(nth(oil, months, 5, 'highest').value, null);
  assert.match(nth(oil, months, 5, 'highest').refusal ?? '', /Only 4 of the months/);
  assert.equal(max(oil, ['2025-03']).value, null);
  assert.deepEqual(
    rank(oil, months, 3, 'highest').ranked.map((item) => item.month),
    ['2025-02', '2025-04', '2025-05'],
  );
});

test('the average of a daily rate is weighted by days, other averages are simple', () => {
  const rate = mean(oil, months);
  // The simple average of these four months would be 162.5.
  assert.equal(rate.value, (100 * 31 + 200 * 28 + 200 * 30 + 150 * 31) / (31 + 28 + 30 + 31));
  assert.match(rate.notes[0] ?? '', /weighted/);
  assert.deepEqual(rate.missing, ['2025-03', '2025-06']);
  const volume = mean(gas, gas.months);
  assert.equal(volume.value, 25.125);
  assert.match(volume.notes[0] ?? '', /simple average/);
  assert.deepEqual(mean(oil, ['2025-02']).notes, []);
  assert.equal(mean(oil, ['2025-03']).value, null);
});

test('an average has no more decimals than its size can carry', () => {
  const digitsOf = (quantity: 'rate' | 'count', values: number[]) => {
    const view = makeView(quantity, 'x', '2025-01', values);
    return mean({ ...view, measure: { ...view.measure, digits: 0 } }, view.months).digits;
  };
  assert.equal(digitsOf('rate', [1500, 1600]), 2);
  assert.equal(digitsOf('rate', [1_500_000, 1_600_001]), 0);
  assert.equal(digitsOf('count', [40, 41]), 1);
});

test('an average in single barrels has no hundredths of a barrel', () => {
  const months = ['2025-01', '2025-02'];
  const barrels = makeView('rate', 'barrels a day', '2025-01', [1_555_220, 1_716_740]);
  assert.equal(mean({ ...barrels, measure: { ...barrels.measure, digits: 0 } }, months).digits, 0);
  const rigs = makeView('count', 'rigs', '2025-01', [31, 22]);
  assert.equal(mean({ ...rigs, measure: { ...rigs.measure, digits: 0 } }, months).digits, 1);
});

test('a total is a volume, and refuses what cannot be added up', () => {
  const barrels = sumVolume(oil, ['2025-01', '2025-02']);
  assert.deepEqual([barrels.value, barrels.unit], [8.7, 'million barrels']);
  assert.match(barrels.notes[0] ?? '', /multiplied by the number of days/);
  assert.deepEqual(
    [sumVolume(gas, gas.months).value, sumVolume(gas, gas.months).unit],
    [100.5, 'MMSCF'],
  );
  const litres = makeView('rate', 'million litres a day', '2025-02', [2]);
  assert.deepEqual(
    [sumVolume(litres, litres.months).value, sumVolume(litres, litres.months).unit],
    [56, 'million litres'],
  );
  for (const quantity of ['price', 'count', 'share', 'days'] as const) {
    const view = makeView(quantity, 'x', '2025-01', [1, 2]);
    assert.equal(sumVolume(view, view.months).value, null);
    assert.match(sumVolume(view, view.months).refusal ?? '', /cannot be added up/);
  }
  const odd = makeView('rate', 'cargoes', '2025-01', [1]);
  assert.match(sumVolume(odd, odd.months).refusal ?? '', /cannot be turned into a total/);
});

test('a range and a trend describe the movement', () => {
  const spread = range(oil, months);
  assert.deepEqual(
    [spread.value, spread.lowest, spread.highest],
    [100, ['2025-01'], ['2025-02', '2025-04']],
  );
  const movement = trend(oil, months);
  assert.deepEqual(
    [movement.value, movement.direction, movement.percent, movement.rises, movement.falls],
    [50, 'up', 50, 1, 1],
  );
  assert.deepEqual([movement.from?.month, movement.to?.month], ['2025-01', '2025-05']);
  assert.match(trend(oil, ['2025-01', '2025-03']).refusal ?? '', /at least two/);
  assert.equal(trend(oil, ['2025-03']).value, null);
});

test('the change of every month is against the calendar month before it', () => {
  const all = stepsOf(oil, months);
  // There is no figure for March, so April has none to go by.
  assert.deepEqual(
    all.map(({ from, to, value, percent }) => [from.month, to.month, value, percent]),
    [
      ['2025-01', '2025-02', 100, 100],
      ['2025-04', '2025-05', -50, -25],
    ],
  );
  // The month before may lie outside.
  assert.deepEqual(
    stepsOf(oil, ['2025-02']).map(({ value }) => value),
    [100],
  );
  assert.deepEqual(stepsOf(oil, ['2025-01', '2025-03', '2030-01']), []);
});

test('two results can be compared, subtracted and divided', () => {
  const [january, february, april] = ['2025-01', '2025-02', '2025-04'].map((month) =>
    point(oil, month),
  ) as [ReturnType<typeof point>, ReturnType<typeof point>, ReturnType<typeof point>];
  const change = compare(february, january);
  assert.deepEqual([change.value, change.direction, change.percent], [-100, 'down', -50]);
  assert.equal(compare(february, april).direction, 'unchanged');
  assert.deepEqual(change.used, ['2025-01', '2025-02']);
  assert.equal(difference(february, january).value, 100);
  assert.equal(ratio(february, january).value, 2);
  assert.deepEqual(
    [ratio(january, february, { percent: true }).value, ratio(january, february).unit],
    [50, 'times'],
  );
  assert.match(compare(january, point(gas, '2025-01')).refusal ?? '', /different units/);
  assert.match(compare(january, point(oil, '2025-03')).refusal ?? '', /no published figure/);
  const zero = point(makeView('rate', 'kb/d', '2025-01', [0]), '2025-01');
  assert.equal(ratio(january, zero).value, null);
  assert.equal(compare(zero, january).percent, undefined);
});

test('a share over several months is total by total', () => {
  const part = makeView('rate', 'kb/d', '2025-01', [50, null, 10, 20], 'part');
  const result = shareIn(part, oil, months);
  // January and April have both figures.
  assert.equal(
    result.value,
    Number((((50 * 31 + 20 * 30) / (100 * 31 + 200 * 30)) * 100).toPrecision(12)),
  );
  assert.deepEqual(result.used, ['2025-01', '2025-04']);
  assert.deepEqual(result.missing, ['2025-02', '2025-03', '2025-05', '2025-06']);
  assert.deepEqual([result.unit, result.measures], ['%', ['part', 'test']]);
  assert.match(shareIn(gas, oil, months).refusal ?? '', /MMSCF/);
  assert.equal(shareIn(part, oil, ['2025-02']).value, null);
});

test('several months come to a total, an average or a share, as the measure needs it', () => {
  const measures = new Map([['whole', oil]]);
  const spring = ['2025-01', '2025-02'];
  assert.deepEqual(overall(gas, spring, { measures }), sumVolume(gas, spring));
  assert.deepEqual(overall(gas, spring, { measures }, 'mean'), mean(gas, spring));
  assert.deepEqual(overall(oil, spring, { measures }), mean(oil, spring));
  assert.deepEqual(overall(oil, spring, { measures }, 'sum'), sumVolume(oil, spring));

  // A percentage is one total divided by the other, and not the average of the percentages.
  const part = makeView('rate', 'kb/d', '2025-01', [50, 10], 'part');
  const percent = makeView('share', '%', '2025-01', [50, 5], 'percent');
  const derived = {
    ...percent,
    measure: {
      ...percent.measure,
      formula: { kind: 'share' as const, part: 'part', whole: 'whole' },
    },
  };
  measures.set('part', part);
  const result = overall(derived, spring, { measures });
  assert.equal(result.value, shareIn(part, oil, spring).value);
  assert.notEqual(result.value, mean(derived, spring).value);
  assert.deepEqual([result.measures, result.used], [['percent'], spring]);
});
