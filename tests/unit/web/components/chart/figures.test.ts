// What a chart shows: the figures as they are, as an index, and as a change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../../../src/data/dataset.ts';
import { loadData } from '../../../../../src/data/load.ts';
import { shownMeasures } from '../../../../../src/shared/shown.ts';
import {
  cutMeasure,
  monthsWithFigures,
  showMeasures,
  sourcesOf,
  toChartMeasure,
  toChartMeasures,
} from '../../../../../src/web/components/chart/figures.ts';
import { makeShown } from '../../../../fixtures/shown.ts';
import { charted, example, monthsFrom } from './examples.ts';

const data = siteData(await loadData('data'));

const valuesOf = (shown: ReturnType<typeof showMeasures>, index = 0) =>
  shown.measures[index]?.months.map(({ value }) => value);
const statusesOf = (shown: ReturnType<typeof showMeasures>, index = 0) =>
  shown.measures[index]?.months.map(({ status }) => status);

test('every month of every measure comes out as it went in', () => {
  for (const measure of shownMeasures(data).values()) {
    const [first] = measure.months;
    const last = measure.months.at(-1);
    assert.ok(first && last, measure.id);
    const shown = showMeasures([toChartMeasure(measure)], first.period, last.period).measures[0];
    assert.ok(shown);
    assert.deepEqual([shown.unit, shown.digits], [measure.unit, measure.digits]);
    const found = new Map(shown.months.map((month) => [month.period, month]));
    for (const { period, value, status, sources } of measure.months) {
      const month = found.get(period);
      assert.equal(month?.status, status, `${measure.id} ${period}`);
      if (value === null) assert.equal(month.value, null);
      else {
        assert.deepEqual(month.sources, sources);
        assert.ok(Math.abs((month.value ?? NaN) - value) <= Math.abs(value) * 1e-6, measure.id);
      }
    }
  }
});

test('a daily average says how it follows from the volume of the month', () => {
  const rows = [62_000, 58_000, null];
  const more = { from: '2024-01', rows, unit: 'MMSCF', digits: 3 };
  const perDay = { unit: 'Bscf/d', divisor: 1000 };
  const gas = toChartMeasure(makeShown({ ...more, quantity: 'volume', perDay }));
  // January has 31 days, and February had 29 in 2024.
  assert.deepEqual(gas.values, [2, 2, null]);
  assert.deepEqual([gas.unit, gas.digits], ['Bscf/d', 3]);
  assert.match(gas.method ?? '', /divided by its days/);
  // A measure that is a daily rate already is not divided again.
  const rate = toChartMeasure(makeShown({ ...more, quantity: 'rate' }));
  assert.deepEqual(rate.values, rows);
  assert.equal(rate.method, undefined);
});

test('two measures of one chart have different lines, and the first keeps its own', () => {
  const months = monthsFrom('2024-01', [1]);
  const lines = toChartMeasures([example('combined', months), example('price-crude', months)]);
  assert.equal(lines[0]?.line, 1);
  assert.notEqual(lines[1]?.line, 1);
});

test('each month without a figure says why', () => {
  const measure = charted('a', monthsFrom('2024-03', [5, 'missing', 6, 'not_yet_published']));
  const { months = [] } = showMeasures([measure], '2024-01', '2024-07').measures[0] ?? {};
  assert.deepEqual(
    months.map(({ value, why }) => value ?? why),
    [
      ...['before the first month on record', 'before the first month on record', 5],
      ...['no usable figure', 6, 'not published yet', 'not published yet'],
    ],
  );
});

test('an index is 100 in the first month that all measures have', () => {
  const both = [
    charted('a', monthsFrom('2024-01', [40, 50, 60, 75])),
    charted('b', monthsFrom('2024-02', [0, 8, [10, 'provisional']])),
  ];
  const shown = showMeasures(both, '2024-01', '2024-04', 'index');
  // February does not count, because nothing can be a percentage of zero.
  assert.equal(shown.base, '2024-03');
  assert.deepEqual(valuesOf(shown), [(40 / 60) * 100, (50 / 60) * 100, 100, 125].map(round));
  assert.deepEqual(valuesOf(shown, 1), [null, 0, 100, 125]);
  assert.deepEqual(statusesOf(shown, 1)?.slice(1), ['reported', 'reported', 'provisional']);
  // The units no longer matter.
  assert.equal(shown.plots.length, 1);
});
const round = (value: number) => Number(value.toPrecision(12));

test('an index without a month in common has no figures', () => {
  const both = [
    charted('a', monthsFrom('2024-01', [40, 50])),
    charted('b', monthsFrom('2024-03', [8, 9])),
  ];
  const shown = showMeasures(both, '2024-01', '2024-04', 'index');
  assert.equal(shown.base, undefined);
  assert.deepEqual(valuesOf(shown), [null, null, null, null]);
});

test('a change is a percentage of the earlier figure, and as final as the less final of both', () => {
  const year = monthsFrom('2024-01', [
    [100, 'provisional'],
    ...[0, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 110, 3, 40],
  ]);
  const shown = showMeasures([charted('a', year)], '2024-12', '2025-04', 'yoy');
  assert.deepEqual(valuesOf(shown), [null, 10, null, -20, null]);
  assert.deepEqual(
    shown.measures[0]?.months.map(({ why }) => why),
    [
      'no figure to compare',
      undefined,
      'the earlier figure is zero',
      undefined,
      'not published yet',
    ],
  );
  assert.equal(statusesOf(shown)?.[1], 'provisional');
  assert.equal(shown.measures[0]?.writeFull(10), '+10.0%');

  const month = showMeasures([charted('a', year)], '2025-01', '2025-03', 'mom');
  assert.deepEqual(valuesOf(month), [120, round((3 / 110 - 1) * 100), round((40 / 3 - 1) * 100)]);
});

test('the change of a share is in percentage points and has a plot of its own', () => {
  const months = monthsFrom('2024-01', [10, 12.5]);
  const both = [charted('a', months), charted('b', months, { unit: '%' })];
  const shown = showMeasures(both, '2024-01', '2024-02', 'mom');
  assert.deepEqual(valuesOf(shown, 0), [null, 25]);
  assert.deepEqual(valuesOf(shown, 1), [null, 2.5]);
  assert.equal(shown.measures[1]?.writeFull(2.5), '+2.5 percentage points');
  assert.equal(shown.plots.length, 2);
});

test('the oldest months have no month before them', () => {
  const measure = charted('a', monthsFrom('2000-01', [10, 20]));
  assert.deepEqual(valuesOf(showMeasures([measure], '2000-01', '2000-02', 'mom')), [null, 100]);
});

test('measures of one unit share a plot, and one without a line has none', () => {
  const months = monthsFrom('2024-01', [1]);
  const list = [
    charted('a', months),
    charted('b', months, { unit: 'rigs' }),
    charted('c', months),
    { ...charted('d', months, { unit: 'days' }), noLine: true },
  ];
  const { plots } = showMeasures(list, '2024-01', '2024-01');
  assert.deepEqual(
    plots.map(({ unit, measures: own }) => [unit, own.map(({ id }) => id).join()]),
    [
      ['kb/d', 'a,c'],
      ['rigs', 'b'],
    ],
  );
});

test('a chart that gets only the months it needs shows the same', () => {
  const months = monthsFrom('2023-01', [
    ...Array.from({ length: 30 }, (_, index) => 10 + (index % 7)),
    'missing',
    [4, 'provisional'],
    'not_yet_published',
  ]);
  const whole = charted('a', months);
  for (const mode of ['value', 'index', 'yoy', 'mom'] as const) {
    const cut = cutMeasure(whole, '2024-06', '2025-09', mode);
    assert.ok(cut.values.length < whole.values.length);
    const strip = (shown: ReturnType<typeof showMeasures>) => shown.measures[0]?.months;
    assert.deepEqual(
      strip(showMeasures([cut], '2024-06', '2025-09', mode)),
      strip(showMeasures([whole], '2024-06', '2025-09', mode)),
      mode,
    );
  }
});

test('the sources are those of the months shown, and of the months compared with', () => {
  const measure = charted('a', [
    ...monthsFrom(
      '2024-01',
      Array.from({ length: 12 }, () => 1),
      'old',
    ),
    ...monthsFrom('2025-01', [2, 'missing'], 'new'),
  ]);
  const ids = (mode: 'value' | 'yoy', from = '2025-01') =>
    sourcesOf(showMeasures([measure], from, '2025-02', mode));
  assert.deepEqual(ids('value'), ['new']);
  assert.deepEqual(ids('yoy'), ['new', 'old']);
  // A month without a figure relies on nothing.
  assert.deepEqual(ids('value', '2025-02'), []);
});

test('the months with figures leave out what is empty at both ends', () => {
  const one = charted('a', monthsFrom('2024-01', ['missing', 3, 'missing', 4, 'missing']));
  const none = charted('b', monthsFrom('2020-01', ['missing']));
  assert.deepEqual(monthsWithFigures([one, none]), { first: '2024-02', last: '2024-04' });
  assert.equal(monthsWithFigures([none]), undefined);
});
