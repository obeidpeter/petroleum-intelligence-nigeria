import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/world-bank-flaring/index.ts';
import { root } from '../../../scripts/lib/bundle.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { loadData } from '../../../src/data/load.ts';
import { makeWorkbook, type FixtureCell, type FixtureSheet } from '../../fixtures/workbook.ts';

interface Flare {
  country?: string;
  code?: string;
  id?: number;
  lat?: number;
  lon?: number;
  volume?: FixtureCell;
  type?: string;
}
// The years are made up too, because the figures of 2020 and 2021 are known to the extractor.
let nextId = 1;
const flare = (type: string, volume: FixtureCell, more: Flare = {}): Required<Flare> => ({
  country: 'Nigeria',
  code: 'NGA',
  id: nextId++,
  lat: 5,
  lon: 6,
  volume,
  type,
  ...more,
});
const abroad = flare('refinery', 9, { country: 'Exampleland', code: 'EXA', lat: 50, lon: 50 });

/** The layout of 2021: a page of remarks and one list of flares. */
const listOnly = (
  flares: readonly Required<Flare>[],
  {
    year = 2031,
    headings = ['Country', 'ISO Code', 'ID #', 'Latitude', 'Longitude', 'BCM #', 'Type'],
  } = {},
): FixtureSheet[] => [
  { name: 'ReadMe', rows: [['Flaring data is provided by flare type.']] },
  {
    name: `${year} Global Gas Flaring Volumes`,
    rows: [
      headings.map((text) => text.replace('#', String(year))),
      ...flares.map((row) => [
        row.country,
        row.code,
        row.id,
        row.lat,
        row.lon,
        row.volume,
        row.type,
      ]),
    ],
  },
];

const parts = ['upstream', 'midstream', 'oil downstream', 'gas downstream'] as const;
type Part = (typeof parts)[number];

/** The layout of 2020: four lists of flares, and four lists of countries with their totals. */
function withTotals(
  lists: Partial<Record<Part, Required<Flare>[]>>,
  totals: Partial<Record<Part, FixtureCell[]>>,
  year = 2030,
): FixtureSheet[] {
  const flares =
    'Country|ISO Code|Catalog ID|ID #|Latitude|Longitude|BCM #|Avg. temp., K|Ellipticity|Detection frequency #|Clear Obs.|Type';
  const heads = (text: string) => text.replaceAll('#', String(year)).split('|');
  return [
    ...parts.map((part) => ({
      name: `flare ${part}`,
      rows: [
        heads(flares),
        ...(lists[part] ?? []).map((row) => [
          ...[row.country, row.code, `${row.code}_${row.id}`, row.id, row.lat, row.lon],
          ...[row.volume, 1700, 1.5, 80, 120, row.type],
        ]),
      ],
    })),
    ...parts.map((part) => ({
      name: `countries ${part}`,
      rows: [
        heads('Country|ISO Code|BCM #|Flare count #'),
        ['Exampleland', 'EXA', 9, 1],
        ...(totals[part] ? [['Nigeria', 'NGA', ...totals[part]]] : []),
      ],
    })),
  ];
}

const read = (...workbooks: FixtureSheet[][]) =>
  extractor.read(
    workbooks.map((sheets, index) => toInputFile(`file-${index}`, makeWorkbook(sheets))),
  );
const rowsOf = async (...workbooks: FixtureSheet[][]) =>
  (await read(...workbooks)).documents.at(-1)?.tables?.[0]?.rows;

const upstream = () => [
  flare('upstream oil', 2.25),
  flare('upstream gas', 0.5),
  flare('upstream oil', 0),
];
const listFile = () =>
  listOnly([abroad, ...upstream(), flare('lng', 0.125), flare('refinery', 0.00004)]);
const totalsFile = (volume = 2.75, count = 3) =>
  withTotals(
    { upstream: upstream(), 'gas downstream': [flare('gpp', 0.25)], 'oil downstream': [abroad] },
    { upstream: [volume, count], 'gas downstream': [0.25, 1] },
  );

test('the flares in Nigeria are added up by year, and each row names its file', async () => {
  // The order of the files does not matter.
  const { documents, checks } = await read(listFile(), totalsFile());
  assert.deepEqual(
    documents.map(({ release, tables }) => [release, tables?.length ?? 0]),
    [2030, 2031].map((year) => [
      {
        id: `wb-gas-flaring-${year}`,
        source: 'wb-gas-flaring-catalog',
        title: `World Bank gas flaring volumes, ${year}`,
        covers: { from: `${year}-01`, to: `${year}-12` },
      },
      year === 2031 ? 1 : 0,
    ]),
  );
  assert.deepEqual(documents[1]?.tables, [
    {
      table: 'flaring-satellite',
      covers: { from: '2030-01', to: '2031-12' },
      rowFiles: documents.map(({ file }) => file),
      rows: [
        [2030, 3, 2.75, 0.25, 4],
        [2031, 2.875, 2.75, 0.125, 5],
      ],
    },
  ]);
  assert.deepEqual(
    checks.map(({ compared, ok }) => [compared, ok]),
    [
      [1, true],
      [4, true],
      [4, true],
      [1, true],
      [2, true],
    ],
  );
});

test('a total or a number of flares that differs from the printed one fails', async () => {
  const results = async (workbook: FixtureSheet[]) =>
    (await read(workbook)).checks.map(({ ok }) => ok);
  assert.deepEqual(await results(totalsFile(2.76)), [true, false, true]);
  assert.deepEqual(await results(totalsFile(2.75, 2)), [true, true, false]);
  // Nigeria is not in the list of countries, and has flares all the same.
  assert.deepEqual(await results(withTotals({ upstream: upstream() }, {})), [true, false, false]);
});

test('a flare whose country and code differ fails the check', async () => {
  const { checks } = await read(
    totalsFile(),
    listOnly([...upstream(), flare('upstream oil', 0.5, { code: 'EXA' })]),
  );
  assert.deepEqual([checks[3]?.difference, checks[3]?.ok], [0.5, false]);
});

test('a hidden sheet is not read', async () =>
  assert.deepEqual(
    await rowsOf(totalsFile(), [...listFile(), { name: 'Draft', hidden: true, rows: [['x']] }]),
    await rowsOf(totalsFile(), listFile()),
  ));

const lastCheck = async (...workbooks: FixtureSheet[][]) =>
  (await read(...workbooks)).checks.at(-1);

test('without printed totals, a year far from the one before it fails', async () => {
  // Of 4 flares with 3 billion cubic metres in 2030.
  const like = (flares: number, volume: number) =>
    listOnly(Array.from({ length: flares }, () => flare('upstream oil', volume / flares)));
  const near = await lastCheck(totalsFile(), like(5, 2.4));
  assert.deepEqual([near?.ok, near?.difference], [true, 25]);
  // Half of the flares are gone.
  assert.equal((await lastCheck(totalsFile(), like(2, 3)))?.ok, false);
  // Billion cubic feet instead of metres.
  assert.equal((await lastCheck(totalsFile(), like(4, 3 * 35.3)))?.ok, false);
  await assert.rejects(
    read(listFile()),
    /^LayoutError: file-0: the file prints no totals, so give the file for 2030 too/,
  );
});

test('2020 and 2021 have to give what was added up by hand', async () => {
  const like = (year: number, count: number, volume: number) =>
    listOnly(
      Array.from({ length: count }, () => flare('upstream oil', volume / count)),
      { year },
    );
  const results = async (workbook: FixtureSheet[]) =>
    (await read(workbook)).checks.slice(1).map(({ ok }) => ok);
  assert.deepEqual(await results(like(2020, 197, 7.196122)), [true, true]);
  assert.deepEqual(await results(like(2021, 181, 6.637464)), [true, true]);
  assert.deepEqual(await results(like(2021, 182, 6.637464)), [true, false]);
  assert.deepEqual(await results(like(2021, 181, 6.637564)), [false, true]);
});

const only = (type: string, volume: FixtureCell, more?: Flare) => () => [
  listOnly([flare(type, volume, more)]),
];
const layouts: [name: string, files: () => FixtureSheet[][], message: RegExp][] = [
  [
    'a heading has another name',
    () => [
      listOnly(upstream(), {
        headings: ['Country', 'ISO Code', 'ID #', 'Latitude', 'Longitude', 'BCM #', 'Kind'],
      }),
    ],
    /^file-0: the sheet "2031 Global Gas Flaring Volumes": column 7 is "Kind", not "Type"$/,
  ],
  [
    'a column is missing',
    () => [
      listOnly(upstream(), {
        headings: ['Country', 'ISO Code', 'ID #', 'Latitude', 'BCM #', 'Type'],
      }),
    ],
    /expected 7 columns .* and found 6/,
  ],
  [
    'the unit is another one',
    () => [
      listOnly(upstream(), {
        headings: ['Country', 'ISO Code', 'ID #', 'Latitude', 'Longitude', 'MMSCFD #', 'Type'],
      }),
    ],
    /no sheet has a heading "BCM <year>", so the year and the unit are not certain$/,
  ],
  [
    'the headings give two years',
    () => [[...listFile(), ...totalsFile()]],
    /the headings give several years: 2031, 2030$/,
  ],
  [
    'a sheet is new',
    () => [[...listFile(), { name: 'Notes', rows: [['x']] }]],
    /these sheets are not those of 2020 or 2021: ReadMe, .*, Notes$/,
  ],
  ['a sheet is missing', () => [totalsFile().slice(0, -1)], /these sheets are not those of/],
  [
    'the type of a flare is new',
    only('offshore', 1),
    /row 2: "offshore" is not a known type of flare$/,
  ],
  ['a row has no country', only('lng', 1, { country: '' }), /row 2: there is no country$/],
  ['a flare has no volume', only('lng', null), /row 2: there is no volume$/],
  ['a volume is a text', only('lng', 'n/a'), /row 2: there is no volume$/],
  ['a volume is below zero', only('lng', -1), /row 2: there is no volume$/],
  [
    'latitude and longitude have changed places',
    only('upstream oil', 1, { lat: 6, lon: 1.5 }),
    /row 2: the flare is not in Nigeria or its waters$/,
  ],
  [
    'a flare is listed twice',
    () => [listOnly([flare('lng', 1, { id: 7 }), flare('gpp', 1, { id: 7 })])],
    /row 3: the flare is listed twice$/,
  ],
  ['there is no flare in Nigeria', () => [listOnly([abroad])], /there are no flares in Nigeria$/],
  [
    'the total of the country is a text',
    () => [withTotals({ upstream: upstream() }, { upstream: ['n/a', 3] })],
    /the sheet "countries upstream": there is no figure for Nigeria$/,
  ],
  [
    'two files are for the same year',
    () => [listFile(), listOnly(upstream())],
    /^file-0 and file-1 are both for 2031$/,
  ],
  [
    'a year between two files is missing',
    () => [totalsFile(), listOnly(upstream(), { year: 2032 })],
    /^there is no file for 2031$/,
  ],
];
for (const [name, files, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(read(...files()), (error) => {
      assert.ok(error instanceof LayoutError);
      assert.match(error.message, message);
      return true;
    }));

test('the note that compares 2021 with NUPRC agrees with the series and with the table', async (t) => {
  const { tables, series } = await loadData(join(root, 'data'));
  const table = tables.find(({ id }) => id === 'flaring-satellite');
  const note = table?.notes.find((text) => text.includes('MMSCF')) ?? '';
  const [, printed = '', metres, percent] =
    /up to ([\d,]+) MMSCF, about ([\d.]+) billion .* about (\d+)% lower/.exec(note) ?? [];
  const volume = Number(printed.replaceAll(',', ''));
  const reported = (volume * 28_316.846592) / 1e9;
  assert.equal(reported.toFixed(2), metres);
  const seen = Number(table?.rows.find(([year]) => year === 2021)?.[1]);
  assert.equal(((1 - seen / reported) * 100).toFixed(0), percent);

  const flared = series.find(({ id }) => id === 'gas-flared');
  if (!flared) return t.skip('the series gas-flared is not loaded yet');
  const months = flared.observations.filter(({ period }) => period.startsWith('2021-'));
  assert.equal(months.length, 12);
  assert.equal(Math.round(months.reduce((sum, { value }) => sum + (value ?? 0), 0)), volume);
});

test('each published year names the file of that year', async () => {
  const { tables, releases } = await loadData(join(root, 'data'));
  const table = tables.find(({ id }) => id === 'flaring-satellite');
  assert.deepEqual(
    table?.rowReleases?.map((id) => releases.find((item) => item.id === id)?.covers.from),
    table?.rows.map(([year]) => `${year}-01`),
  );
});
