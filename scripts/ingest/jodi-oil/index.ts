// The Joint Organisations Data Initiative (JODI) has one CSV file for each year, with every country.
// The extractor takes Nigeria's crude oil production from them and compares it with the figures of
// NUPRC and the Central Bank, which it reads from data/series/crude.json and crude-cbn.json. The
// terms allow the difference from NUPRC, by docs/data-terms.md, so JODI's own monthly figures do not
// leave this file.
import {
  addMonths,
  daysInMonth,
  formatPeriod,
  isPeriod,
  periodRange,
} from '../../../src/shared/periods.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { isDataSeries, readDataSeries } from '../data-series.ts';
import {
  compare,
  expectHeadings,
  expectLayout,
  readEach,
  readNumber,
  roundTo,
  type ExtractedDocument,
  type Extractor,
  type InputFile,
  type Pair,
} from '../extractor.ts';

const headings = [
  'REF_AREA',
  'TIME_PERIOD',
  'ENERGY_PRODUCT',
  'FLOW_BREAKDOWN',
  'UNIT_MEASURE',
  'OBS_VALUE',
  'ASSESSMENT_CODE',
];
/** Four products, ten flows and five units. */
const rowsOfMonth = 4 * 10 * 5;
/** The table starts with the first month of NUPRC's files. */
const start = '2024-01';
/** Barrels are given whole. Spread over the days of a month, that moves the rate by less than this. */
const largestRounding = 0.02;

/** The series beside JODI's figures, with the unit each must have. */
const seriesUnits = { crude: 'kb/d', 'crude-cbn': 'mb/d' } as const;
type SeriesId = keyof typeof seriesUnits;

/** What a file of JODI says about production in Nigeria in one month. */
interface Month {
  period: string;
  /** Thousands of barrels a day. */
  crude: number;
  /** Thousands of barrels in the month. */
  barrels: number;
  /** Crude oil, natural gas liquids and other primary products, and their total. */
  parts: number;
  total: number;
}

export default {
  title: 'JODI-Oil, Nigerian crude oil production, with NUPRC and the Central Bank beside it',

  async read(files) {
    const contents = await readEach(files, (file) =>
      isDataSeries(file) ? readDataSeries(file, seriesUnits) : { file, months: readYear(file) },
    );
    const years = contents
      .filter((item) => 'months' in item)
      .toSorted((a, b) => startOf(a.months).localeCompare(startOf(b.months)));
    const months = years.flatMap((year) => year.months);
    months.forEach(({ period }, index) => {
      const expected = addMonths(start, index);
      expectLayout(
        period === expected,
        `the files of JODI should give each month from ${start} once; ${expected} is missing or ${period} is there twice`,
      );
    });
    const newest = years.at(-1);
    const earlier = years.slice(0, -1);
    const to = months.at(-1)?.period;
    expectLayout(newest && to, 'give the files of JODI for each year from 2024');

    const valuesOf = (id: SeriesId) => {
      const [series, ...others] = contents.filter((item) => 'id' in item && item.id === id);
      expectLayout(
        series && 'values' in series && !others.length,
        `give data/series/${id}.json as well`,
      );
      return series.values;
    };
    const [nuprc, bank] = [valuesOf('crude'), valuesOf('crude-cbn')];
    const rows = months.map(({ period, crude }): Entity.Table['rows'][number] => {
      const own = nuprc.get(period);
      expectLayout(
        own !== undefined,
        `data/series/crude.json has no figure for ${period}; load the file of NUPRC first`,
      );
      // The figures of NUPRC have at most three decimals.
      return [period, own, bank.get(period) ?? null, roundTo(crude - own, 3)];
    });

    /** Pairs figures in thousand barrels a day with those of NUPRC. */
    const besideNuprc = (give: (month: Month) => number | undefined): Pair[] =>
      months.flatMap((month) => {
        const [found, expected] = [give(month), nuprc.get(month.period)];
        return found !== undefined && expected !== undefined
          ? [{ at: month.period, found, expected }]
          : [];
      });
    const inThousands = (value: number | undefined) => value && value * 1000;
    const unit = { unit: 'kb/d' };
    return {
      documents: [
        ...earlier.map(describe),
        {
          ...describe(newest),
          tables: [
            {
              table: 'crude-sources-compared',
              covers: { from: start, to },
              rowFiles: years.flatMap(({ file, months }) => months.map(() => file)),
              rows,
            },
          ],
        },
      ],
      checks: [
        compare(
          'JODI: barrels in the month, by its days = barrels a day',
          months.map(({ period, crude, barrels }) => ({
            at: period,
            found: barrels / daysInMonth(period),
            expected: crude,
          })),
          largestRounding,
          unit,
        ),
        compare(
          'JODI: crude oil + gas liquids + other = total',
          months.map(({ period, parts, total }) => ({ at: period, found: parts, expected: total })),
          0,
          unit,
        ),
        // The text of the table says that both hold. A larger difference needs another text.
        compare(
          'Central Bank = NUPRC, rounded to 0.01 mb/d',
          besideNuprc(({ period }) => inThousands(bank.get(period))),
          5,
          unit,
        ),
        compare(
          'JODI is close to NUPRC',
          besideNuprc(({ crude }) => crude),
          25,
          unit,
        ),
      ],
    };
  },
} satisfies Extractor;

/** The release record of one file. */
function describe({ file, months }: { file: InputFile; months: Month[] }): ExtractedDocument {
  const [from, to] = [startOf(months), months.at(-1)?.period ?? ''];
  return {
    file,
    release: {
      id: `jodi-oil-${to}`,
      source: 'jodi-oil-nigeria',
      title: `JODI-Oil primary products, ${formatPeriod(from)} to ${formatPeriod(to)}`,
      covers: { from, to },
      notes: 'A file with every country. The site uses only the crude oil production of Nigeria.',
    },
  };
}

const startOf = (months: Month[]): string => months[0]?.period ?? '';

/** The Nigerian months of a file, which has one year or the first months of it. */
function readYear({ bytes }: InputFile): Month[] {
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  expectHeadings((lines[0] ?? '').split(','), headings, 'the first line');
  // The rows are in the order of the countries, and Nigeria is not the last one.
  const last = lines.at(-2)?.split(',') ?? [];
  expectLayout(
    lines.at(-1) === '' && last.length === headings.length && last[0] !== 'NG',
    'ends in the middle; download it again',
  );

  const cells = new Map<string, { value: string; code: string }>();
  const counts = new Map<string, number>();
  for (const line of lines) {
    if (!line.startsWith('NG,')) continue;
    const row = line.split(',');
    const [, period = '', product, flow, unit, value = '', code = ''] = row;
    expectLayout(row.length === headings.length && isPeriod(period), `cannot read "${line}"`);
    const key = [period, product, flow, unit].join(' ');
    expectLayout(!cells.has(key), `gives ${key} twice`);
    cells.set(key, { value, code });
    counts.set(period, (counts.get(period) ?? 0) + 1);
  }
  const periods = [...counts.keys()].toSorted();
  const [from, to] = [periods[0], periods.at(-1)];
  expectLayout(from && to, 'has no rows for Nigeria (NG)');
  expectLayout(
    from.endsWith('-01') && from.slice(0, 4) === to.slice(0, 4),
    `goes from ${from} to ${to}; a file should have one year and start in January`,
  );
  return periodRange(from, to).map((period) => {
    const count = counts.get(period) ?? 0;
    expectLayout(
      count === rowsOfMonth,
      `has ${count} rows for Nigeria in ${period}, not ${rowsOfMonth}`,
    );
    const cell = (product: string, unit: string) => {
      const key = `${period} ${product} INDPROD ${unit}`;
      const found = cells.get(key);
      expectLayout(found, `has no row for ${key}`);
      return { ...found, number: readNumber(found.value, key) };
    };
    const crude = cell('CRUDEOIL', 'KBD');
    expectLayout(
      crude.code === '1',
      `JODI marks crude oil in ${period} with the code ${crude.code}, not 1; find out what it means and tell readers`,
    );
    return {
      period,
      crude: crude.number,
      barrels: cell('CRUDEOIL', 'KBBL').number,
      parts: crude.number + cell('NGL', 'KBD').number + cell('OTHERCRUDE', 'KBD').number,
      total: cell('TOTCRUDE', 'KBD').number,
    };
  });
}
