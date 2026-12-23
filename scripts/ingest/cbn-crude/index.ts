// The Central Bank of Nigeria gives the monthly price of Bonny Light, crude oil production and
// exports as one JSON file. Its daily prices are a second file, and NUPRC's production in
// data/series/crude.json a third. These two are used for comparisons only.
import { addMonths, formatPeriod, monthNames, toPeriod } from '../../../src/shared/periods.ts';
import { isDataSeries, readDataSeries, type DataSeries } from '../data-series.ts';
import {
  compare,
  expectLayout,
  readEach,
  readNumber,
  roundTo,
  type ExtractedDocument,
  type Extractor,
  type InputFile,
} from '../extractor.ts';

const monthlyFields = 'id, tyear, tmonth, period, crudeOilPrice, domProd, crudeOilExp';
const dailyFields = 'id, postDate, crudeOilPrice';

/** The first month of the monthly file. */
const start = '2006-01';
/** Before this month the production column counts more than crude oil. */
const productionStart = '2021-01';
/** Million barrels a day. The export column is production less this amount, and no measurement. */
const fixedAmount = 0.45;
/** US$ a barrel. A monthly price further from the average of the daily prices is doubtful. */
const largestGap = 2;
/** A month with fewer daily prices is not compared. */
const fewestDays = 15;
/** From this month there are enough daily prices, except in the months after it. */
const dailyStart = '2009-12';
const fewDailyPrices = [
  ...['2010-04', '2010-05', '2010-06', '2013-09'],
  ...['2019-05', '2019-06', '2019-07'],
];
/** Million barrels a day. More than this between the bank and NUPRC is not rounding. */
const largestRounding = 0.005;

const doubtful = 'The monthly price is doubtful, and a note says so.';
/** The months in which the monthly price and the daily prices disagree. */
const disagreements: Record<string, string> = {
  '2012-10': doubtful,
  '2012-12': doubtful,
  '2013-08': doubtful,
  '2014-10': doubtful,
  '2015-04': doubtful,
  '2017-02': doubtful,
  '2018-03': doubtful,
  '2018-10': doubtful,
  '2018-12': doubtful,
  '2019-10': doubtful,
  '2021-12': doubtful,
  '2022-12': 'The daily price of 28 December looks wrong (28.11), not the monthly price.',
};

interface Month {
  period: string;
  price: number;
  production: number;
  exports: number;
}

/** The daily prices of each month, in the order of the file. */
type DailyPrices = Map<string, number[]>;

/** What one file holds. */
type Content = { file: InputFile; months: Month[] } | { daily: DailyPrices } | DataSeries;

type Row = Record<string, unknown>;

export default {
  title: 'Central Bank of Nigeria, monthly Bonny Light price and crude oil production',

  async read(files) {
    const contents = await readEach(files, (file): Content => {
      if (isDataSeries(file)) return readDataSeries(file, { crude: 'kb/d' });
      const rows = readRows(file);
      return isDaily(rows) ? { daily: readDaily(rows) } : { file, months: readMonths(rows) };
    });
    const [monthly, ...others] = contents.filter((item) => 'months' in item);
    const [daily, ...more] = contents.flatMap((item) => ('daily' in item ? [item.daily] : []));
    const [nuprc, ...rest] = contents.filter((item) => 'values' in item);
    expectLayout(
      monthly && !others.length && !more.length && !rest.length,
      'give one file with the monthly prices, and at most one with the daily prices and one data/series/crude.json',
    );
    const { file, months } = monthly;
    const checks = [
      compare(
        `Production less exports is always ${fixedAmount}`,
        months.map(({ period, production, exports }) => ({
          at: period,
          found: roundTo(production - exports, 2),
          expected: fixedAmount,
        })),
        0,
        { unit: 'mb/d' },
      ),
    ];
    if (nuprc) {
      const newest = months.at(-1)?.period ?? '';
      expectLayout(
        nuprc.values.has(newest),
        `data/series/crude.json has no figure for ${newest}, so nothing would test the production of that month; load the file of NUPRC first, or leave the series out`,
      );
      checks.push(
        compare(
          'Production = NUPRC, rounded to 0.01 mb/d',
          months.flatMap(({ period, production }) => {
            const own = nuprc.values.get(period);
            return own === undefined || period < productionStart
              ? []
              : [{ at: period, found: production, expected: own / 1000 }];
          }),
          largestRounding,
          { unit: 'mb/d' },
        ),
      );
    }
    if (daily) {
      expectDailyPrices(months, daily);
      checks.push(
        compare(
          'Monthly price = average of the daily prices',
          months.flatMap(({ period, price }) => {
            const average = averageOf(daily, period);
            return average === undefined ? [] : [{ at: period, found: price, expected: average }];
          }),
          largestGap,
          { unit: 'US$/barrel', except: disagreements },
        ),
      );
    }
    return { documents: [describe(file, months, daily)], checks };
  },
} satisfies Extractor;

/** Stops when a price would go untested without a word, such as with the daily file of last month. */
function expectDailyPrices(months: Month[], daily: DailyPrices) {
  const untested = months
    .map(({ period }) => period)
    .filter(
      (period) =>
        period >= dailyStart &&
        !fewDailyPrices.includes(period) &&
        averageOf(daily, period) === undefined,
    );
  const [first = ''] = untested;
  expectLayout(
    !untested.length,
    `the file with the daily prices has ${daily.get(first)?.length ?? 0} for ${first}${untested.length > 1 ? `, and too few for ${untested.length - 1} more` : ''}; the test of a monthly price needs ${fewestDays}. Download it again, or leave it out to load the prices untested`,
  );
}

function describe(
  file: InputFile,
  months: Month[],
  daily: DailyPrices | undefined,
): ExtractedDocument {
  const to = months.at(-1)?.period ?? start;
  return {
    file,
    release: {
      id: `cbn-crude-oil-price-${to}`,
      source: 'cbn-crude-oil-price',
      title: `CBN monthly crude oil price, ${formatPeriod(start)} to ${formatPeriod(to)}`,
      covers: { from: start, to },
      notes:
        'The site uses the price of every month, and production from January 2021. It does not use the export column, which is production less a fixed amount.',
    },
    // The exports go no further than this.
    observations: months.flatMap(({ period, price, production }) => {
      const note = daily && noteOn(period, price, daily);
      const row = { period, status: 'reported' as const };
      return [
        { ...row, series: 'price-crude', value: price, ...(note === undefined ? {} : { note }) },
        ...(period < productionStart ? [] : [{ ...row, series: 'crude-cbn', value: production }]),
      ];
    }),
  };
}

/** Tells readers how far a doubtful price is from the daily prices. */
function noteOn(period: string, price: number, daily: DailyPrices): string | undefined {
  const average = averageOf(daily, period);
  if (disagreements[period] !== doubtful || average === undefined) return undefined;
  const isBelow = price < average;
  const side = isBelow ? 'below' : 'above';
  const isOutside = daily.get(period)?.every((day) => (isBelow ? price < day : price > day));
  return [
    `Doubtful: this is US$${Math.abs(price - average).toFixed(2)} ${side} the average of the`,
    `Central Bank’s own daily prices for the month (US$${average.toFixed(2)})`,
    ...(isOutside ? [`and ${side} every one of them`] : []),
  ]
    .join(' ')
    .concat('.');
}

/** To the cent, like the monthly price. Undefined when the month has too few daily prices. */
function averageOf(daily: DailyPrices, period: string): number | undefined {
  const prices = daily.get(period) ?? [];
  if (prices.length < fewestDays) return undefined;
  // The prices have four decimals. In whole numbers, half a cent is always rounded up.
  const sum = prices.reduce((total, price) => total + Math.round(price * 10_000), 0);
  return Math.round(sum / prices.length / 100) / 100;
}

// ---------- The two files ----------

function readRows({ bytes }: InputFile): Row[] {
  const text = bytes.toString('utf8').trim();
  expectLayout(text.startsWith('[') && text.endsWith(']'), 'is not a whole JSON list of prices');
  const rows = JSON.parse(text) as unknown[];
  expectLayout(rows.length, 'holds no prices');
  return rows.map((row) => Object(row) as Row);
}

const isDaily = ([row = {}]: Row[]) => 'postDate' in row;

function expectFields(row: Row, fields: string, where: string) {
  const found = Object.keys(row).join(', ');
  expectLayout(found === fields, `${where} has the fields "${found}", not "${fields}"`);
}

/** What a figure can be. The files name no units; those are on the page that shows the table. */
interface Limits {
  digits: number;
  from: number;
  to: number;
  unit: string;
}

const priceLimits = { from: 5, to: 500, unit: 'US$ a barrel' };
const volumeLimits = { digits: 2, from: 0.1, to: 5, unit: 'million barrels a day' };

/** Each figure is a text with a fixed number of decimals. */
function readFigure(row: Row, field: string, at: string, { digits, from, to, unit }: Limits) {
  const text = row[field];
  const where = `${field} of ${at}`;
  expectLayout(
    typeof text === 'string' && /^\d+\.\d+$/.test(text) && text.split('.')[1]?.length === digits,
    `${where} is ${JSON.stringify(text)}, not a text with ${digits} decimals`,
  );
  const value = readNumber(text, where);
  expectLayout(
    value >= from && value <= to,
    `${where} is ${text}, which cannot be in ${unit}; see whether the unit changed or the month has no figure yet`,
  );
  return value;
}

/** The rows are not in the order of the months, and their ids do not help. */
function readMonths(rows: Row[]): Month[] {
  const months = rows
    .map((row, index) => {
      const place = `row ${index + 1}`;
      expectFields(row, monthlyFields, place);
      const [year, month] = [Number(row['tyear']), Number(row['tmonth'])];
      expectLayout(
        row['period'] === `${monthNames[month - 1] ?? '?'} ${year}`,
        `${place} is called "${String(row['period'])}", but it has the year ${year} and the month ${month}`,
      );
      const period = toPeriod(year, month);
      return {
        period,
        price: readFigure(row, 'crudeOilPrice', period, { digits: 2, ...priceLimits }),
        production: readFigure(row, 'domProd', period, volumeLimits),
        exports: readFigure(row, 'crudeOilExp', period, volumeLimits),
      };
    })
    .toSorted((a, b) => a.period.localeCompare(b.period));
  months.forEach(({ period }, index) => {
    const expected = addMonths(start, index);
    expectLayout(period >= expected, `${period} is there twice, or is before ${start}`);
    expectLayout(period === expected, `${expected} is missing`);
  });
  return months;
}

/** The dates are day/month/year. A few days have two prices, and both count. */
function readDaily(rows: Row[]): DailyPrices {
  const daily: DailyPrices = new Map();
  rows.forEach((row, index) => {
    const place = `row ${index + 1}`;
    expectFields(row, dailyFields, place);
    const date = String(row['postDate']);
    const [, day, month, year] =
      /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/(20\d\d)$/.exec(date) ?? [];
    expectLayout(day && month && year, `${place} has the date "${date}", not day/month/year`);
    const limits = { digits: 4, ...priceLimits };
    const price = readFigure(row, 'crudeOilPrice', `${year}-${month}-${day}`, limits);
    const period = `${year}-${month}`;
    daily.set(period, [...(daily.get(period) ?? []), price]);
  });
  return daily;
}
