// The files are made up. They have the layout of the Central Bank, but none of its figures.
import assert from 'node:assert/strict';
import test from 'node:test';
import extractor from '../../../scripts/ingest/cbn-crude/index.ts';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { formatPeriod, parsePeriod, periodRange } from '../../../src/shared/periods.ts';

type Row = Record<string, unknown>;

/** The months in which the monthly and the daily prices of the real files disagree. */
const doubtful = [
  ...['2012-10', '2012-12', '2013-08', '2014-10', '2015-04', '2017-02'],
  ...['2018-03', '2018-10', '2018-12', '2019-10', '2021-12'],
];
const wrongDay = '2022-12';

/** The newest month comes first, and December 2025 has an id out of the order, as in the file. */
function monthlyRows(to = '2023-01'): Row[] {
  return periodRange('2006-01', to)
    .map((period, index): Row => {
      const { year, month } = parsePeriod(period);
      return {
        id: 1000 - index,
        tyear: year,
        tmonth: month,
        period: formatPeriod(period),
        crudeOilPrice: `${50 + (index % 7)}.50`,
        domProd: `1.${10 + (index % 5)}`,
        crudeOilExp: `0.${65 + (index % 5)}`,
      };
    })
    .reverse();
}

/** Fifteen days with the monthly price. The average is $4 higher in the months that disagree. */
function dailyRows(monthly: Row[], change: (period: string) => number = () => 0): Row[] {
  return monthly.flatMap(({ tyear, tmonth, crudeOilPrice }) => {
    const month = String(tmonth).padStart(2, '0');
    const period = `${String(tyear)}-${month}`;
    const extra = [...doubtful, wrongDay].includes(period) ? 4 : change(period);
    return Array.from({ length: 15 }, (_, day) => ({
      id: day,
      postDate: `${String(day + 1).padStart(2, '0')}/${month}/${String(tyear)}`,
      crudeOilPrice: (Number(crudeOilPrice) + extra).toFixed(4),
    }));
  });
}

const read = (...contents: (unknown[] | string)[]) =>
  extractor.read(
    contents.map((content, index) =>
      toInputFile(
        `file-${index}.json`,
        Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
      ),
    ),
  );
const readFirst = async (...contents: (unknown[] | string)[]) => {
  const [document] = (await read(...contents)).documents;
  assert.ok(document?.observations);
  return { ...document, observations: document.observations };
};

test('the months are put in order, with prices from 2006 and production from 2021', async () => {
  const { release, observations } = await readFirst(monthlyRows());
  assert.deepEqual(
    [release.id, release.source, release.covers],
    ['cbn-crude-oil-price-2023-01', 'cbn-crude-oil-price', { from: '2006-01', to: '2023-01' }],
  );
  const of = (id: string) => observations.filter(({ series }) => series === id);
  assert.deepEqual(
    of('price-crude').map(({ period }) => period),
    periodRange('2006-01', '2023-01'),
  );
  assert.deepEqual(
    of('crude-cbn').map(({ period }) => period),
    periodRange('2021-01', '2023-01'),
  );
  assert.deepEqual(of('price-crude').slice(0, 2), [
    { period: '2006-01', status: 'reported', series: 'price-crude', value: 50.5 },
    { period: '2006-02', status: 'reported', series: 'price-crude', value: 51.5 },
  ]);
  assert.deepEqual(of('crude-cbn')[0], {
    period: '2021-01',
    status: 'reported',
    series: 'crude-cbn',
    value: 1.1,
  });
});

test('the exports are never given, whether as a series or as a figure', async () => {
  const rows = monthlyRows();
  const { documents } = await read(rows, dailyRows(rows));
  const series = new Set(
    documents.flatMap(({ observations = [] }) => observations.map((row) => row.series)),
  );
  assert.deepEqual([...series].toSorted(), ['crude-cbn', 'price-crude']);
  assert.ok(documents.every(({ tables }) => tables === undefined));
  const exports = new Set(rows.map((row) => Number(row['crudeOilExp'])));
  for (const { observations = [] } of documents)
    for (const { period, value } of observations)
      assert.ok(value !== null && !exports.has(value), `${period} has a figure for exports`);
});

test('the daily prices confirm the monthly ones, and only the doubtful months get a note', async () => {
  const rows = monthlyRows();
  const { checks } = await read(rows, dailyRows(rows));
  assert.deepEqual(
    checks.map(({ compared, difference, ok, exceptions }) => [
      compared,
      difference,
      ok,
      exceptions.length,
    ]),
    [
      [205, 0, true, 0],
      [193, 0, true, 12],
    ],
  );
  const { observations } = await readFirst(dailyRows(rows), rows);
  const notes = observations.flatMap(({ period, note }) =>
    note === undefined ? [] : [[period, note]],
  );
  assert.deepEqual(
    notes.map(([period]) => period),
    doubtful,
  );
  assert.equal(
    notes[0]?.[1],
    'Doubtful: this is US$4.00 below the average of the Central Bank’s own daily prices for the month (US$58.50) and below every one of them.',
  );
});

test('a price inside the range of the daily prices is not called lower than all of them', async () => {
  const rows = monthlyRows();
  const daily = dailyRows(rows);
  const day = daily.find(({ postDate }) => postDate === '15/12/2021');
  assert.ok(day);
  day['crudeOilPrice'] = '10.0000';
  const { observations } = await readFirst(rows, daily);
  const note = observations.find(({ period, note }) => period === '2021-12' && note)?.note;
  assert.match(note ?? '', /^Doubtful: this is US\$0\.\d\d below .+ \(US\$\d+\.\d\d\)\.$/);
});

test('without the daily prices there are no notes, so that those in data/ stay', async () => {
  const { observations } = await readFirst(monthlyRows());
  assert.ok(observations.every(({ note }) => note === undefined));
});

test('a new disagreement with the daily prices fails the check and names the month', async () => {
  const rows = monthlyRows();
  const { checks } = await read(
    rows,
    dailyRows(rows, (period) => (period === '2023-01' ? 2.5 : 0)),
  );
  assert.deepEqual(
    checks.map(({ at, difference, ok }) => [ok, difference, ok ? '' : at]),
    [
      [true, 0, ''],
      [false, 2.5, '2023-01'],
    ],
  );
});

/** The daily prices without the last of the fifteen days of a month, given as "/01/2023". */
const withoutLastDay = (rows: Row[], month: string) =>
  dailyRows(rows).filter(({ postDate }) => postDate !== `15${month}`);

test('a month that is known to have few daily prices is not compared', async () => {
  const rows = monthlyRows();
  const { checks } = await read(rows, withoutLastDay(rows, '/09/2013'));
  assert.deepEqual([checks[1]?.compared, checks[1]?.ok], [192, true]);
  // The daily prices of the bank start in October 2009.
  const late = dailyRows(rows).filter(({ postDate }) => Number(String(postDate).slice(6)) >= 2010);
  late.push(...dailyRows(rows).filter(({ postDate }) => /12\/2009$/.test(String(postDate))));
  assert.equal((await read(rows, late)).checks[1]?.ok, true);
});

test('daily prices that leave a monthly price untested stop the extractor', async () => {
  const rows = monthlyRows();
  const stops = (daily: Row[], message: RegExp) =>
    assert.rejects(read(rows, daily), { name: 'LayoutError', message });
  await stops(withoutLastDay(rows, '/01/2023'), /has 14 for 2023-01; the test .+ needs 15\./);
  // The daily file of last month.
  await stops(dailyRows(monthlyRows('2022-12')), /has 0 for 2023-01; /);
  await stops(dailyRows(monthlyRows('2022-10')), /has 0 for 2022-11, and too few for 2 more; /);
  await stops(withoutLastDay(rows, '/06/2016'), /has 14 for 2016-06; /);
});

/** NUPRC's series in data/, in thousand barrels a day, a little above the figure of the bank. */
const nuprcSeries = (rows: Row[], change: (period: string) => number = () => 0, id = 'crude') =>
  JSON.stringify({
    id,
    unit: 'kb/d',
    observations: rows
      .map(({ tyear, tmonth, domProd }) => {
        const period = `${String(tyear)}-${String(tmonth).padStart(2, '0')}`;
        return { period, value: Number(domProd) * 1000 + 4 + change(period) };
      })
      .filter(({ period }) => period >= '2022-01')
      .reverse(),
  });

test('production is compared with the series of NUPRC when that is given', async () => {
  const rows = monthlyRows();
  const { checks, documents } = await read(nuprcSeries(rows), rows);
  assert.deepEqual(
    [checks[1]?.name, checks[1]?.compared, checks[1]?.difference, checks[1]?.ok],
    ['Production = NUPRC, rounded to 0.01 mb/d', 13, 0.004, true],
  );
  assert.equal(documents.length, 1, 'the series gives no figures');

  // Production and exports are wrong together, which the check of the exports does not see.
  const wrong = rows.map((row) =>
    row['period'] === 'January 2023' ? { ...row, domProd: '1.90', crudeOilExp: '1.45' } : row,
  );
  const failed = (await read(nuprcSeries(rows), wrong)).checks;
  assert.deepEqual(
    failed.map(({ ok, at }) => [ok, ok ? '' : at]),
    [
      [true, ''],
      [false, '2023-01'],
    ],
  );
  const slightly = nuprcSeries(rows, (period) => (period === '2022-05' ? 1.5 : 0));
  assert.deepEqual((await read(rows, slightly)).checks[1]?.at, '2022-05');
});

test('the series of NUPRC has to reach the newest month, and be the right one', async () => {
  const rows = monthlyRows();
  await assert.rejects(read(rows, nuprcSeries(monthlyRows('2022-12'))), {
    name: 'LayoutError',
    message: /^data\/series\/crude\.json has no figure for 2023-01, so nothing would test/,
  });
  await assert.rejects(read(rows, nuprcSeries(rows, undefined, 'combined')), {
    message: 'file-1.json: is not the series crude',
  });
  await assert.rejects(read(rows, nuprcSeries(rows).replace('kb/d', 'mb/d')), {
    message: 'file-1.json: the series crude is in mb/d, not kb/d',
  });
});

test('exports that are not production less 0.45 fail the check', async () => {
  const rows = monthlyRows();
  rows[0] = { ...rows[0], crudeOilExp: '0.90' };
  const { checks } = await read(rows);
  assert.deepEqual([checks[0]?.ok, checks[0]?.at], [false, '2023-01']);
});

/** The file with one field of the newest month changed. */
const withField = (field: string, value: unknown) => {
  const [first, ...rows] = monthlyRows();
  return [{ ...first, [field]: value }, ...rows];
};
const renamed = (from: string, to: string) =>
  monthlyRows().map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key === from ? to : key, value])),
  );
const daily = dailyRows(monthlyRows());

const layouts: [name: string, files: (unknown[] | string)[], message: RegExp][] = [
  [
    'a field has another name',
    [renamed('domProd', 'production')],
    /^file-0.json: row 1 has the fields "id, tyear, tmonth, period, crudeOilPrice, production, crudeOilExp", not/,
  ],
  [
    'there is a field more',
    [withField('grade', 'Forcados')],
    /row 1 has the fields .+, grade", not/,
  ],
  [
    'two fields have changed places',
    [monthlyRows().map(({ domProd, ...row }) => ({ ...row, domProd }))],
    /row 1 has the fields/,
  ],
  [
    'the name of a month does not match its number',
    [withField('tmonth', 2)],
    /row 1 is called "January 2023", but it has the year 2023 and the month 2/,
  ],
  [
    'a figure is a number and not a text',
    [withField('crudeOilPrice', 51.5)],
    /crudeOilPrice of 2023-01 is 51.5, not a text with 2 decimals/,
  ],
  [
    'a price has another number of decimals',
    [withField('crudeOilPrice', '51.5000')],
    /is "51.5000", not a text with 2 decimals/,
  ],
  ['a figure is a dash', [withField('domProd', '-')], /domProd of 2023-01 is "-", not a text/],
  [
    'a month to come has a zero',
    [withField('crudeOilPrice', '0.00')],
    /crudeOilPrice of 2023-01 is 0.00, which cannot be in US\$ a barrel; see whether .+ the month has no figure yet/,
  ],
  [
    'the price is in naira',
    [withField('crudeOilPrice', '78900.00')],
    /cannot be in US\$ a barrel; see whether the unit changed/,
  ],
  [
    'production is in thousand barrels a day',
    [withField('domProd', '1510.00')],
    /domProd of 2023-01 is 1510.00, which cannot be in million barrels a day/,
  ],
  [
    'a month is missing',
    [monthlyRows().filter(({ period }) => period !== 'May 2010')],
    /2010-05 is missing$/,
  ],
  ['the first month is missing', [monthlyRows().slice(0, -1)], /2006-01 is missing$/],
  [
    'a month is there twice',
    [[...monthlyRows(), monthlyRows()[5]]],
    /is there twice, or is before 2006-01$/,
  ],
  [
    'the file is cut off',
    [JSON.stringify(monthlyRows()).slice(0, -40)],
    /^file-0.json: is not a whole JSON list of prices$/,
  ],
  ['the file is empty', [[]], /holds no prices/],
  ['the file is an error of the server', ['{"status":500}'], /is not a whole JSON list of prices/],
  [
    'a daily date has the month first',
    [monthlyRows(), [{ ...daily[0], postDate: '01/31/2023' }]],
    /^file-1.json: row 1 has the date "01\/31\/2023", not day\/month\/year$/,
  ],
  [
    'only the daily prices are given',
    [daily],
    /^give one file with the monthly prices, and at most one with the daily prices and one data/,
  ],
  [
    'two monthly files are given',
    [monthlyRows(), monthlyRows('2022-12')],
    /^give one file with the monthly prices/,
  ],
];
for (const [name, files, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(read(...files), (error) => {
      assert.ok(error instanceof LayoutError);
      assert.match(error.message, message);
      return true;
    }));
