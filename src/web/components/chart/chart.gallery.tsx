import { withoutNoise, type MonthStatus } from '../../../shared/measures.ts';
import { addMonths } from '../../../shared/periods.ts';
import { dailyAverage } from '../../../shared/units.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import {
  factsheet,
  nuprcGas,
  nuprcOil,
  nuprcRigs,
  oil,
  petrolStock,
  rigs,
  type ExampleMonth,
} from '../../gallery/examples.ts';
import { Island } from '../island/island.tsx';
import type { ChartIslandProps } from './chart.island.tsx';
import type { ChartSource } from './citing.ts';
import { showMeasures, toChartMeasures, type Charted } from './figures.ts';
import { restOf, type BarsData } from './bars.ts';
import { summarize } from './words.ts';

// ---------- Figures for the examples ----------

const toSource = (id: string, source: { name: string; url: string }): ChartSource => ({
  ...{ id, ...source, title: source.name, readOn: '2026-12-01' },
  publisher: 'Example for this sheet',
});
const sources = [
  toSource('oil', nuprcOil),
  toSource('gas', nuprcGas),
  toSource('rigs', nuprcRigs),
  toSource('factsheet', factsheet),
];
const sourceOf = (measure: string) =>
  /^(combined|crude|condensate)$/.test(measure)
    ? 'oil'
    : /^(gas|domestic)/.test(measure)
      ? 'gas'
      : measure.startsWith('rigs')
        ? 'rigs'
        : 'factsheet';

const measure = (
  id: string,
  name: string,
  unit: string,
  digits: number,
  months: readonly ExampleMonth[],
  more: Partial<Charted> = {},
): Charted => ({
  ...{ id, name, shortName: name, unit, digits },
  months: months.map((month) => ({ ...month, sources: [sourceOf(id)] })),
  ...more,
});

/** Months from `start` on, each with its status. The last ones have none and are still to come. */
const row = (
  start: string,
  values: readonly number[],
  statusOf: (period: string) => MonthStatus,
  waiting = 0,
): ExampleMonth[] => [
  ...values.map((value, index) => {
    const period = addMonths(start, index);
    return { period, value, status: statusOf(period) };
  }),
  ...Array.from({ length: waiting }, (_, index): ExampleMonth => {
    return {
      period: addMonths(start, values.length + index),
      value: null,
      status: 'not_yet_published',
    };
  }),
];
const waiting = (period: string): ExampleMonth => ({
  ...{ period, value: null, status: 'not_yet_published' },
});

const combined = measure('combined', 'Oil and condensate', 'kb/d', 2, [...oil, waiting('2026-12')]);
const crude = measure(
  'crude',
  'Crude oil',
  'kb/d',
  2,
  row(
    '2024-01',
    [
      1426.574, 1322.208, 1230.518, 1281.478, 1251.494, 1276.159, 1306.657, 1351.689, 1324.293,
      1333.322, 1485.656, 1484.585, 1538.697, 1465.006, 1400.783, 1485.7, 1452.941, 1505.474,
      1507.418, 1434.384, 1389.808, 1401.171, 1436.005, 1421.96, 1459.24, 1313.69, 1382.84, 1488.54,
      1530.35, 1555.22, 1505.25, 1500.19, 1529.79, 1513.43, 1522.42,
    ],
    (period) => (period < '2026-01' ? 'reported' : 'provisional'),
    1,
  ),
);
const activeRigs = measure('rigs-active', 'Active rigs', 'rigs', 0, rigs);
const petrol = measure('petrol-stock-days', 'Petrol stock', 'days', 1, petrolStock);

/** Volumes of a month in MMSCF, shown as a daily average like those of shownMeasures(). */
const gas = (id: string, name: string, values: readonly number[]) =>
  measure(
    ...([id, name, 'Bscf/d', 3] as const),
    row('2025-01', values, (period) => (period < '2026-07' ? 'reported' : 'provisional'), 4).map(
      ({ value, ...month }) => ({
        ...month,
        value: value && withoutNoise(dailyAverage(value / 1000, month.period)),
      }),
    ),
    { published: { unit: 'MMSCF', digits: 2 } },
  );
const gasExports = gas(
  'gas-exports',
  'Gas exports',
  [
    83476.39, 58985.16, 81524.33, 77036.65, 80337.02, 78540.78, 90337.36, 65732.24, 45434.99,
    88735.33, 90689.96, 101913.03, 96240.23, 86161.17, 97315.38, 95629.74, 91641.98, 89410.37,
    84967.96, 92410.74,
  ],
);
const gasFlared = gas(
  'gas-flared',
  'Gas flared',
  [
    18718.64, 15852.83, 16377.65, 17295.39, 17465.45, 17252.74, 18328.22, 16729.35, 17952.52,
    16699.77, 15846.89, 15445.19, 17166.08, 14085.55, 15575.1, 16517.95, 17644.56, 16636.4,
    15587.54, 18350.55,
  ],
);
const domesticGas = gas(
  'domestic',
  'Domestic gas',
  [
    64206.09, 58473.65, 64303.75, 70442.91, 72966.26, 69443.16, 70620.9, 71378.32, 64560.55,
    61893.38, 56240.13, 56085.69, 64765.46, 56925.03, 60728.67, 64718.89, 70320.67, 67577.97,
    65548.78, 66195,
  ],
);
const fieldUse = gas(
  'gas-field-use',
  'Field use of gas',
  [
    69649.56, 66191.65, 68896.17, 67996.12, 73417.8, 73513.99, 71383.68, 72899.51, 70185.57,
    53590.78, 49735.25, 39110.56, 59056.23, 59402.1, 67696.86, 64346.05, 71294.89, 69605.69,
    65883.44, 68482.84,
  ],
);

// Made up, because the sheet needs a long line and not its figures: a wave with a second one in it.
const longRecord = measure(
  ...(['price-crude', 'A made-up price', 'US$/barrel', 2] as const),
  Array.from({ length: 250 }, (_, index): ExampleMonth => {
    const wave = 70 + 34 * Math.sin(index / 21) + 9 * Math.sin(index / 3.7);
    return {
      period: addMonths('2006-01', index),
      value: Number(wave.toFixed(2)),
      status: index % 40 === 39 ? 'revised' : 'reported',
    };
  }),
);

// ---------- The props of an example ----------

const openedOn = '2026-12-23';

type Wish = Partial<Omit<ChartIslandProps, 'measures' | 'sources' | 'openedOn'>> & {
  from: string;
  to: string;
  measures: readonly Charted[];
  withoutLine?: string;
};

/** chartProps() makes the same from the records of the site. */
function props(id: string, { measures, withoutLine, ...wish }: Wish): ChartIslandProps {
  const { from, to, mode = 'value' } = wish;
  const own = toChartMeasures(measures).map((item) => ({
    ...item,
    ...(item.id === withoutLine ? { noLine: true } : {}),
  }));
  const title = measures.map(({ name }) => name).join(', ');
  return {
    ...{ id: `chart-${id}`, title, mode, measures: own, sources, openedOn },
    sentence: summarize(showMeasures(own, from, to, mode)),
    ...wish,
  };
}
/** Works its figures out only when the sheet is drawn, not when the worker starts. */
const chart = (id: string, wish: Wish) => () => (
  <Island of="chart/chart" when="visible" props={props(id, wish)} />
);

const all = { from: '2024-01', to: '2026-12' };
const both = { measures: [combined, crude], ...all };

/** The volume of June 2026 with its daily average, as partsProps() gives them. */
const inJune = (volume: number) => ({
  value: withoutNoise(dailyAverage(volume / 1000, '2026-06')),
  printed: volume,
});
const gasParts: BarsData = {
  ...{ title: 'Where the gas went, June 2026', of: 'Part', unit: 'Bscf/d', digits: 3 },
  printed: { unit: 'MMSCF', digits: 2 },
  bars: [
    { name: 'Field use of gas', ...inJune(69605.69), line: 2 },
    { name: 'Domestic gas', ...inJune(67577.97), line: 6 },
    { name: 'Gas exports', ...inJune(89410.37), line: 5 },
    { name: 'Gas flared', ...inJune(16636.4), line: 4, status: 'provisional' },
    { name: 'Gas shrinkage', ...inJune(2525.28), line: 1 },
  ],
  // The publisher prints 0.01 less. This sheet needs something that is left over.
  total: { name: 'Gross gas', ...inJune(245755.72) },
};
const leftOver = restOf(
  gasParts.bars.map(({ printed = 0 }) => printed),
  gasParts.total?.printed ?? 0,
  2,
);
const bars = (id: string, data: BarsData, source: string) => (
  <Island
    of="chart/bars"
    when="visible"
    props={{
      ...{ id: `chart-${id}`, data, openedOn },
      sources: sources.filter((item) => item.id === source),
    }}
  />
);

export default {
  title: 'Charts',
  about:
    'One to four measures. Those of one unit share a plot, and all plots share one calendar. Point at a month, or use the arrow keys.',
  wide: true,
  examples: [
    {
      name: 'Two measures, provisional months and one that is not published yet',
      content: chart('two', { ...both, explore: { s: 'combined,crude' } }),
    },
    {
      name: 'With a month that is compared, and a measure without a line of its own',
      content: chart('compared', {
        ...both,
        ...{ from: '2025-01', to: '2026-11', compared: '2025-11' },
        measures: [
          combined,
          crude,
          measure(
            ...(['condensate', 'Condensate, the gap between the lines', 'kb/d', 2] as const),
            combined.months.map(({ period, value, status }, index) => {
              const other = crude.months[index]?.value ?? null;
              const gap = value === null || other === null ? null : value - other;
              return { period, status, value: gap && Number(gap.toFixed(3)) };
            }),
          ),
        ],
        withoutLine: 'condensate',
      }),
    },
    {
      name: 'A missing figure, a line that starts later, and one that ends earlier',
      content: chart('units', {
        ...all,
        measures: [activeRigs, petrol],
      }),
    },
    {
      name: 'Four measures with four units',
      content: chart('four', {
        ...all,
        measures: [combined, gasFlared, activeRigs, petrol],
      }),
    },
    {
      name: 'Change from a year earlier',
      content: chart('yearly', { ...both, from: '2025-01', mode: 'yoy' }),
    },
    {
      name: 'Change from the month before',
      content: chart('monthly', { ...both, from: '2025-06', mode: 'mom' }),
    },
    {
      name: 'Index: the first month that all of them have is 100',
      content: chart('index', {
        ...all,
        measures: [combined, gasFlared, petrol],
        mode: 'index',
      }),
    },
    {
      name: 'Index without a month in common',
      content: chart('no-base', {
        ...{ from: '2024-01', to: '2024-12', mode: 'index' as const },
        measures: [combined, gasFlared],
      }),
    },
    {
      name: 'No figures at all in the chosen months',
      content: chart('empty', {
        ...{ from: '2024-01', to: '2024-09' },
        measures: [petrol],
      }),
    },
    {
      name: 'A long record with revised months',
      content: chart('long', {
        ...{ from: '2006-01', to: '2026-10' },
        measures: [longRecord],
      }),
    },
    {
      name: 'A few months',
      content: chart('few', { ...both, from: '2026-07', to: '2026-12' }),
    },
    {
      name: 'One month',
      content: chart('one', { ...both, from: '2026-11', to: '2026-11' }),
    },
    {
      name: 'A small plot for each measure',
      content: chart('panels', {
        ...{ from: '2025-01', to: '2026-12', panels: true },
        measures: [gasExports, domesticGas, fieldUse, gasFlared],
      }),
    },
    {
      name: 'Parts of a total',
      content: bars(
        'parts',
        {
          ...gasParts,
          // Too small for the decimals of a daily average.
          rest: { name: leftOver?.name ?? 'Left over', value: 0, printed: leftOver?.value ?? 0 },
        },
        'gas',
      ),
    },
    {
      name: 'Counts for years, one of them not complete',
      content: bars(
        'years',
        {
          ...{ title: 'Active rigs, yearly average', of: 'Year', unit: 'rigs', digits: 1 },
          bars: [
            { name: '2023', value: null, status: 'missing' },
            { name: '2024', value: 33.4, line: 5 },
            { name: '2025', value: 39.2, line: 5, note: 'January to October' },
            { name: '2026', value: 31, line: 5, status: 'provisional', note: 'January to March' },
          ],
        },
        'rigs',
      ),
    },
  ],
} satisfies GalleryEntry;
