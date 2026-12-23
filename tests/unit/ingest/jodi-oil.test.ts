// The files are made up. They have the layout of JODI, but none of its figures.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/jodi-oil/index.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { loadData } from '../../../src/data/load.ts';
import { daysInMonth, periodRange } from '../../../src/shared/periods.ts';
import type { Entity } from '../../../src/shared/types.ts';

const products = ['CRUDEOIL', 'NGL', 'OTHERCRUDE', 'TOTCRUDE'];
const flows = [
  ...['CLOSTLV', 'DIRECUSE', 'INDPROD', 'OSOURCES', 'REFINOBS'],
  ...['STATDIFF', 'STOCKCH', 'TOTEXPSB', 'TOTIMPSB', 'TRANSBAK'],
];
const units = ['CONVBBL', 'KBBL', 'KBD', 'KL', 'KTONS'];
const heading =
  'REF_AREA,TIME_PERIOD,ENERGY_PRODUCT,FLOW_BREAKDOWN,UNIT_MEASURE,OBS_VALUE,ASSESSMENT_CODE';

/** Thousands of barrels a day in the made-up files: 1,000 in January 2024, then one more a month. */
const crudeIn = (period: string) => 1000 + periodRange('2024-01', period).length - 1;

/** What Nigeria's rows say. The tonnes are nonsense, as in the real file of 2024. */
function valueOf(period: string, product: string, flow: string, unit: string): [string, number] {
  if (flow !== 'INDPROD') return [unit === 'KBD' ? '777.0000' : '-', 3];
  if (unit === 'KTONS') return ['-6612.8430', 3];
  if (unit === 'KL' || unit === 'CONVBBL') return ['..', 3];
  const rate = { CRUDEOIL: crudeIn(period), NGL: 200, OTHERCRUDE: 0 }[product];
  const figure = rate ?? crudeIn(period) + 200;
  const value = unit === 'KBD' ? figure : figure * daysInMonth(period);
  return [value.toFixed(4), product === 'CRUDEOIL' ? 1 : 3];
}

type Edit = (lines: string[]) => string[];
/** A file with Angola before Nigeria and South Africa after it. */
function makeYear(from: string, to: string, edit: Edit = (lines) => lines): string {
  const nigeria = products.flatMap((product) =>
    flows.flatMap((flow) =>
      units.flatMap((unit) =>
        periodRange(from, to).map((period) =>
          ['NG', period, product, flow, unit, ...valueOf(period, product, flow, unit)].join(','),
        ),
      ),
    ),
  );
  const other = (country: string) => `${country},${from},CRUDEOIL,INDPROD,KBD,55.0000,1`;
  return [heading, ...edit([other('AO'), ...nigeria, other('ZA')]), ''].join('\n');
}

const crudeSeries = (to: string, change: (period: string) => number = () => 0, unit = 'kb/d') =>
  JSON.stringify({
    id: 'crude',
    unit,
    observations: periodRange('2024-01', to).map((period) => ({
      period,
      value: crudeIn(period) + 0.25 + change(period),
    })),
  });
const bankSeries = (to: string) =>
  JSON.stringify({
    id: 'crude-cbn',
    unit: 'mb/d',
    observations: periodRange('2021-01', to).map((period) => ({
      period,
      value: period < '2024-01' ? 1 : Number(((crudeIn(period) + 0.25) / 1000).toFixed(2)),
    })),
  });

const years = () => [makeYear('2024-01', '2024-12'), makeYear('2025-01', '2025-03')];
const read = (...contents: string[]) =>
  extractor.read(
    contents.map((content, index) => toInputFile(`file-${index}`, Buffer.from(content))),
  );

test('the table has one row for each month, whatever the order of the files', async () => {
  const [first, second] = years() as [string, string];
  const files = [second, crudeSeries('2025-04'), first, bankSeries('2025-02')];
  const { documents, checks } = await read(...files);
  assert.equal(documents.length, 1);
  const [document] = documents;
  assert.equal(document?.file.name, 'file-0');
  assert.deepEqual(document.release, {
    id: 'jodi-oil-2025-03',
    source: 'jodi-oil-nigeria',
    title: 'JODI-Oil primary products, January 2025 to March 2025',
    covers: { from: '2025-01', to: '2025-03' },
    notes: 'A file with every country. The site uses only the crude oil production of Nigeria.',
  });
  assert.ok(!('observations' in document));
  const [table] = document.tables ?? [];
  assert.deepEqual([table?.table, table?.asOf], ['crude-sources-compared', '2025-03-31']);
  assert.equal(table?.rows.length, 15);
  assert.deepEqual(table.rows[0], ['2024-01', 1000.25, 1, 1000]);
  // The Central Bank has no figure for March yet.
  assert.deepEqual(table.rows.slice(-2), [
    ['2025-02', 1013.25, 1.01, 1013],
    ['2025-03', 1014.25, null, 1014],
  ]);
  assert.deepEqual(
    checks.map(({ compared, difference, ok }) => [compared, difference, ok]),
    [
      [15, 0, true],
      [15, 0, true],
      [14, 4.75, true],
      [15, 0.25, true],
    ],
  );
});

test('a figure far from the one of NUPRC fails the check and names the month', async () => {
  const change = (period: string) => (period === '2024-07' ? -30 : 0);
  const { checks } = await read(...years(), crudeSeries('2025-03', change), bankSeries('2025-03'));
  assert.deepEqual(
    checks.map(({ ok, at }) => [ok, ok ? '' : at]),
    [
      [true, ''],
      [true, ''],
      [false, '2024-07'],
      [false, '2024-07'],
    ],
  );
});

/** Changes the rows of Nigeria that contain a text. */
const replace =
  (row: string, from: string, to: string): Edit =>
  (lines) =>
    lines.map((line) => (line.includes(row) ? line.replace(from, to) : line));
const february = 'NG,2025-02,CRUDEOIL,INDPROD,KBD';
const year2025 = (edit: Edit) => makeYear('2025-01', '2025-03', edit);

test('barrels that do not fit the daily rate fail the check', async () => {
  const wrong = year2025(replace('NG,2025-02,CRUDEOIL,INDPROD,KBBL', ',28', ',29'));
  const { checks } = await read(years()[0]!, wrong, crudeSeries('2025-03'), bankSeries('2025-03'));
  assert.deepEqual([checks[0]?.ok, checks[0]?.at], [false, '2025-02']);
});

const layouts: [name: string, changed: string, message: RegExp][] = [
  [
    'a heading has another name',
    years()[1]!.replace('OBS_VALUE', 'VALUE'),
    /^file-1: the first line: column 6 is "VALUE", not "OBS_VALUE"$/,
  ],
  [
    'a column is missing',
    years()[1]!.replace(',ASSESSMENT_CODE', ''),
    /expected 7 columns .+ and found 6/,
  ],
  [
    'the file is cut off in a line',
    years()[1]!.slice(0, -10),
    /^file-1: ends in the middle; download it again$/,
  ],
  [
    'the file is cut off among the rows of Nigeria',
    year2025((lines) => lines.slice(0, 300)),
    /ends in the middle/,
  ],
  [
    'Nigeria is not in the file',
    year2025((lines) => lines.filter((line) => !line.startsWith('NG'))),
    /has no rows for Nigeria/,
  ],
  [
    'a row is missing',
    year2025((lines) => lines.filter((line) => !line.startsWith(february))),
    /has 199 rows for Nigeria in 2025-02, not 200/,
  ],
  [
    'a month in the middle is missing',
    year2025((lines) => lines.filter((line) => !line.startsWith('NG,2025-02'))),
    /has 0 rows for Nigeria in 2025-02, not 200/,
  ],
  [
    'a row is there twice',
    year2025((lines) =>
      lines.flatMap((line) => (line.startsWith(february) ? [line, line] : [line])),
    ),
    /gives 2025-02 CRUDEOIL INDPROD KBD twice/,
  ],
  [
    'the unit has another name',
    year2025(replace(february, 'KBD', 'KBPD')),
    /has no row for 2025-02 CRUDEOIL INDPROD KBD/,
  ],
  [
    'the product has another name',
    year2025(replace(february, 'CRUDEOIL', 'CRUDE')),
    /has no row for 2025-02 CRUDEOIL INDPROD KBD/,
  ],
  [
    'the figure is a dash',
    year2025(replace(february, '1013.0000', '-')),
    /2025-02 CRUDEOIL INDPROD KBD: "-" is not a number/,
  ],
  ['the figure is an x', year2025(replace(february, '1013.0000', 'x')), /"x" is not a number/],
  [
    'JODI marks the figure with another code',
    year2025(replace(february, ',1013.0000,1', ',1013.0000,2')),
    /marks crude oil in 2025-02 with the code 2, not 1/,
  ],
  [
    'a month has another form',
    year2025(replace(february, '2025-02', '2025M02')),
    /cannot read "NG,2025M02,/,
  ],
  [
    'a file has parts of two years',
    makeYear('2024-12', '2025-03'),
    /goes from 2024-12 to 2025-03; a file should have one year/,
  ],
  ['a file starts after January', makeYear('2025-02', '2025-03'), /goes from 2025-02 to 2025-03/],
  [
    'a year is left out',
    makeYear('2026-01', '2026-03'),
    /^the files of JODI should give each month from 2024-01 once; 2025-01 is missing/,
  ],
  ['a year is given twice', years()[0]!, /2025-01 is missing or 2024-01 is there twice/],
];
for (const [name, changed, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(
      read(years()[0]!, changed, crudeSeries('2026-03'), bankSeries('2026-03')),
      (error) => {
        assert.ok(error instanceof LayoutError);
        assert.match(error.message, message);
        return true;
      },
    ));

test('the extractor stops when a series is missing, has no figure or is in another unit', async () => {
  const stops = async (files: string[], message: RegExp) =>
    assert.rejects(read(...years(), ...files), { name: 'LayoutError', message });
  await stops([crudeSeries('2025-03')], /^give data\/series\/crude-cbn.json as well$/);
  await stops([bankSeries('2025-03')], /^give data\/series\/crude.json as well$/);
  await stops(
    [crudeSeries('2025-02'), bankSeries('2025-03')],
    /^data\/series\/crude.json has no figure for 2025-03; load the file of NUPRC first$/,
  );
  await stops(
    [crudeSeries('2025-03', undefined, 'mb/d'), bankSeries('2025-03')],
    /^file-2: the series crude is in mb\/d, not kb\/d$/,
  );
  await stops(
    [crudeSeries('2025-03').replace('"crude"', '"combined"'), bankSeries('2025-03')],
    /^file-2: is not one of the series crude and crude-cbn$/,
  );
  await assert.rejects(read(crudeSeries('2025-03'), bankSeries('2025-03')), {
    message: 'give the files of JODI for each year from 2024',
  });
});

test('the published table has the same figures as the series beside it', async () => {
  const { series, tables } = await loadData(join(root, 'data'));
  const table = tables.find(({ id }) => id === 'crude-sources-compared');
  assert.ok(table);
  // docs/refresh/jodi-oil.md says how to load the table again when a series has changed.
  for (const [id, column] of [
    ['crude', 1],
    ['crude-cbn', 2],
  ] as const) {
    const observations = series.find((item) => item.id === id)?.observations ?? [];
    const from = observations[0]?.period ?? '';
    const rows: Entity.Table['rows'] = table.rows.filter(([period]) => String(period) >= from);
    assert.ok(rows.length >= 10, `${id} and the table have too few months in common`);
    for (const row of rows) {
      const own: Entity.Observation | undefined = observations.find(
        ({ period }) => period === row[0],
      );
      assert.equal(row[column], own?.value ?? null, `${id} in ${row[0]}`);
    }
  }
});
