// NUPRC's gas tables, rebuilt with made-up figures in the layout of its workbooks and PDFs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/nuprc-gas/index.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { makePdf, type PrintedText } from '../../fixtures/pdf.ts';
import { makeWorkbook, type FixtureCell } from '../../fixtures/workbook.ts';

const names =
  'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER';
const months = names.split(' ');

// ---------- Made-up figures ----------

/** A month in the order of the columns, without the shares. The volumes add up in every month. */
interface Month {
  associated: number;
  other: number;
  total: number;
  fieldUse: number;
  domestic: number;
  exports: number;
  utilised: number;
  flared: number;
  shrinkage: number;
}

const makeMonth = (index: number): Month => {
  const [associated, shrinkage] = [1200.25 + index * 10, 20.5];
  const [fieldUse, domestic, exports] = [500.125, 400, 700.5];
  const [other, utilised] = [900.5, fieldUse + domestic + exports];
  const total = associated + other;
  const flared = total - utilised - shrinkage;
  return { associated, other, total, fieldUse, domestic, exports, utilised, flared, shrinkage };
};
/** A number of months from January. An edit changes a month: 0 is January. */
const makeMonths = (count = 12, edits: Record<number, Partial<Month>> = {}): Month[] =>
  Array.from({ length: count }, (_, index) => ({ ...makeMonth(index), ...edits[index] }));
/** Shrinkage as it is printed when nothing was measured: flaring takes up what is left. */
const unmeasured = (index: number, shrinkage: number): Partial<Month> => {
  const { total, utilised } = makeMonth(index);
  return { shrinkage, flared: total - utilised - shrinkage };
};
const totalOf = (all: Month[]): Month =>
  Object.fromEntries(
    Object.keys(makeMonth(0)).map((key) => [
      key,
      all.reduce((sum, month) => sum + month[key as keyof Month], 0),
    ]),
  ) as unknown as Month;

// ---------- Files ----------

const headings = [
  'AG PRODUCTION (MMSCF)',
  'NAG PRODUCTION (MMSCF)',
  'TOTAL GAS PRODUCTION (MMSCF)',
  'FIELD USE (MMSCF)',
  'DOMESTIC SALES (MMSCF)',
  'EXPORT SALES (MMSCF)',
  'TOTAL GAS UTILISED (MMSCF)',
  '% UTILIZED',
  'TOTAL GAS FLARED (MMSCF)',
  '% FLARED',
  'GAS SHRINKAGE',
];

/** One sheet. The older ones start in column C and have no title. */
function makeYear(
  figures: Month[],
  {
    year = '2031',
    title = '',
    head = headings,
    notes = ['Note: All Volumes are in MMSCF'],
    names = months,
    total = totalOf(figures),
    percent = '0%',
    /** Texts and figures beside the table, by row and column: the headings are row 1. */
    beside = {} as Record<string, FixtureCell>,
  } = {},
): Buffer {
  const row = (name: string, month: Month | undefined): FixtureCell[] => {
    if (!month) return [null, null, name];
    const share = (part: number) => ({ value: part / month.total, format: percent });
    const { associated, other, fieldUse, domestic, exports, utilised, flared, shrinkage } = month;
    const [made, used] = [month.total, share(utilised)];
    const uses = [fieldUse, domestic, exports, utilised, used, flared, share(flared), shrinkage];
    return [null, null, name, associated, other, made, ...uses];
  };
  const rows = [
    [null, null, null, title || null],
    [null, null, 'MONTHS', ...head],
    ...names.map((name, index) => row(name, figures[index])),
    row('TOTAL', total),
    [],
    ...notes.map((note) => [null, null, note]),
  ];
  for (const [at, cell] of Object.entries(beside)) {
    const [line = 0, column = 0] = at.split(' ').map(Number);
    (rows[line] as FixtureCell[])[column] = cell;
  }
  return makeWorkbook([{ name: year, rows: rows.map((cells) => Array.from(cells)) }]);
}

const middles = [90, 160, 230, 300, 370, 440, 510, 575, 635, 695, 760];
const print = (value: number, digits: number) => {
  const text = value.toLocaleString('en', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return text === '-0.00' ? '(0.00)' : text;
};

/** One page. The headings break over several lines, and some stand left of their figures. */
function makeReport(
  figures: Month[],
  {
    head = headings,
    title = '',
    note = 'Note: All Volumes are in MMSCF',
    digits = 2,
    cells = {} as Record<string, string>,
    names = [...months, 'TOTAL'],
    watermark = true,
    /** Rows between the row TOTAL and the note. */
    below = [] as string[][],
  } = {},
): Buffer {
  const heading = head.flatMap((text, column): PrintedText[] => {
    const x = (middles[column] ?? 0) - 24;
    // "PRODUCTION" breaks inside the word, as in the PDF of 2023.
    const lines = text
      .replace('PRODUCTION', 'PRODUCTIO/N')
      .replace(' (MMSCF)', '/(MMSCF)')
      .split(/\/| (?=PROD|SALES|UTILISED)|(?<=GAS) (?=FLARED)/);
    return lines.map((line, index) => ({ text: line, x, y: 60 + index * 10, size: 7 }));
  });
  const cellsOf = (name: string): string[] => {
    const isTotal = name === 'TOTAL';
    const month = isTotal ? totalOf(figures) : figures[months.indexOf(name)];
    // A month to come has dashes where the publisher's sheet adds up nothing.
    if (!month) return ['', '', '-', '', '', '', '-', '#DIV/0!', '', '#DIV/0!', '-'];
    const { associated, other, total, fieldUse, domestic, exports, utilised, flared, shrinkage } =
      month;
    const isShort = isTotal && figures.length < 12;
    const share = (part: number, places: number) =>
      isShort ? '#DIV/0!' : `${print((part / total) * 100, digits && places)}%`;
    const volume = (value: number) => print(value, isTotal ? 0 : digits);
    return [
      ...[associated, other, total, fieldUse, domestic, exports, utilised].map(volume),
      share(utilised, 1),
      volume(flared),
      share(flared, 2),
      volume(shrinkage),
    ];
  };
  const rows = names.flatMap((name, index): PrintedText[] => {
    const y = 100 + index * 14;
    return [
      { text: name, x: 10, y, size: 8 },
      ...cellsOf(name).flatMap((text, column) => {
        const shown = cells[`${name} ${column}`] ?? text;
        return shown ? [{ text: shown, x: (middles[column] ?? 0) - 15, y, size: 7 }] : [];
      }),
    ];
  });
  const more = below.flatMap(([name = '', ...figures], index) =>
    [
      { text: name, x: 10 },
      ...figures.map((text, at) => ({ text, x: (middles[at] ?? 0) - 15 })),
    ].map((text) => ({ ...text, y: 280 + index * 9, size: 7 })),
  );
  return makePdf([
    [
      ...(title ? [{ text: title, x: 200, y: 30, size: 12 }] : []),
      { text: 'MONTHS', x: 10, y: 70, size: 7 },
      ...heading,
      ...rows,
      ...more,
      ...(watermark ? [{ text: 'NUPRC', x: 300, y: 280, size: 90, angle: 45 }] : []),
      { text: note, x: 10, y: 300, size: 8 },
    ],
  ]);
}

const provisional = (text: string) =>
  `Note: ${text} Data is "provisional" and may change slightly after Quarterly gas data reconciliation exercise for Q3 2032.`;
const read = (...contents: Buffer[]) =>
  extractor.read(contents.map((bytes, index) => toInputFile(`file-${index}`, bytes)));
const stops = (file: Buffer | Buffer[], message: RegExp) =>
  assert.rejects(read(...[file].flat()), (error) => {
    assert.ok(error instanceof LayoutError, String(error));
    assert.match(error.message, message);
    return true;
  });

// ---------- The layouts that are known ----------

test('a workbook gives nine volumes a month, rounded to two decimals', async () => {
  const { documents, checks } = await read(makeYear(makeMonths()));
  assert.equal(documents.length, 1);
  const { release, observations = [] } = documents[0]!;
  assert.deepEqual(release, {
    id: 'nuprc-gas-2031',
    source: 'gas',
    title: 'NUPRC gas production, January to December 2031',
    covers: { from: '2031-01', to: '2031-12' },
    notes: 'The year is the name of the worksheet. The table itself prints none.',
  });
  assert.equal(observations.length, 12 * 9);
  assert.deepEqual(
    observations.slice(0, 9).map(({ series, value }) => [series, value]),
    [
      ['gas-associated', 1200.25],
      ['gas-nonassociated', 900.5],
      ['gas', 2100.75],
      ['gas-field-use', 500.13],
      ['domestic', 400],
      ['gas-exports', 700.5],
      ['gas-utilised', 1600.63],
      ['gas-flared', 479.63],
      ['gas-shrinkage', 20.5],
    ],
  );
  assert.ok(observations.every(({ status }) => status === 'reported'));
  assert.deepEqual(
    checks.map(({ compared, ok }) => [compared, ok]),
    [
      [12, true],
      [12, true],
      [12, true],
      [12, true],
      [12, true],
      [9, true],
    ],
  );
});

test('a workbook with a title and the names of months in small letters', async () => {
  const names = months.map((name) => name.charAt(0) + name.slice(1).toLowerCase());
  const title = 'GAS PRODUCTION STATUS REPORT: JANUARY TO DECEMBER 2021';
  const { documents } = await read(makeYear(makeMonths(), { year: '2021', title, names }));
  assert.equal(documents[0]?.release.source, 'nuprc-gas-production-status');
  assert.equal(documents[0]?.release.notes, undefined);
});

test('a PDF gives the published months, and says which are to come', async () => {
  const figures = makeMonths(8, { 6: unmeasured(6, -0), 7: unmeasured(7, 0.21) });
  const { documents, checks } = await read(
    makeReport(figures, { note: provisional('July & August') }),
  );
  const { release, observations = [] } = documents[0]!;
  assert.deepEqual(release, {
    id: 'nuprc-gas-2032-08',
    source: 'gas',
    title: 'NUPRC gas production, January to August 2032',
    covers: { from: '2032-01', to: '2032-08' },
    notes: 'Provisional: July and August 2032.',
  });
  assert.ok(checks.every(({ ok }) => ok));
  const rows = (series: string) => observations.filter((row) => row.series === series);
  assert.deepEqual(rows('gas').slice(5, 9), [
    { series: 'gas', period: '2032-06', value: 2150.75, status: 'reported' },
    { series: 'gas', period: '2032-07', value: 2160.75, status: 'provisional' },
    { series: 'gas', period: '2032-08', value: 2170.75, status: 'provisional' },
    { series: 'gas', period: '2032-09', value: null, status: 'not_yet_published' },
  ]);
  assert.equal(rows('gas').length, 12);
  // Nothing measured is not zero.
  assert.deepEqual(rows('gas-shrinkage').slice(5, 8), [
    { series: 'gas-shrinkage', period: '2032-06', value: 20.5, status: 'reported' },
    {
      series: 'gas-shrinkage',
      period: '2032-07',
      value: null,
      status: 'missing',
      note: 'NUPRC’s table shows zero for shrinkage in this provisional month, so no figure is given.',
    },
    {
      series: 'gas-shrinkage',
      period: '2032-08',
      value: null,
      status: 'missing',
      note: 'NUPRC’s table shows almost zero (0.21 MMSCF) for shrinkage in this provisional month, so no figure is given.',
    },
  ]);
});

/** The provisional months that are read from a note under the figures of twelve months. */
const provisionalMonths = async (note: string) => {
  const title = 'GAS PRODUCTION STATUS REPORT: JANUARY TO DECEMBER 2032';
  const { documents } = await read(makeReport(makeMonths(), { title, note }));
  return documents[0]?.observations
    ?.filter(({ series, status }) => series === 'gas' && status === 'provisional')
    .map(({ period }) => Number(period.slice(5)));
};

const change = 'and may change slightly after';
const notes: [note: string, months: number[]][] = [
  // The wording of 2021 to 2023, of 2024, of 2025 and of 2026.
  ['Note: All Volumes are in MMSCF', []],
  [
    `Note: October, November & December data are "Provisional" ${change} Q4 gas data reconciliation exercise`,
    [10, 11, 12],
  ],
  [
    `Note:October, November & December 2032 Data is "provisional" ${change} Quarterly gas data reconciliation exercise for Q4 2032.`,
    [10, 11, 12],
  ],
  [
    `Note: July & August Data inlcuding shirnkage is "provisional" ${change} Quarterly gas data reconciliation exercise for Q3 2032.`,
    [7, 8],
  ],
  // The same sentence with one month, another spelling, and months from one to another.
  ['Note: May 2032 data is provisional.', [5]],
  ['Note: May and June data including shrinkage are provisional', [5, 6]],
  ['Note: April to June data is provisional and may change slightly', [4, 5, 6]],
  [
    'Note: October 2032 to December 2032 data is "provisional" and may change slightly',
    [10, 11, 12],
  ],
];
for (const [note, months] of notes)
  test(`the note is understood: ${note}`, async () =>
    assert.deepEqual(await provisionalMonths(note), months));

for (const note of [
  'Note: October, November & December 2032 data may be provisional.',
  'Note: Oct, Nov & December 2032 data is provisional.',
  'Note: January to June 2032 has been revised. July & August data is provisional.',
  'Note: September data revised, October to December 2032 data is provisional',
  'Note: Except for July & August 2032, all data is provisional',
  'Note: All 2032 data is final except July & August which is provisional.',
  'Note: All volumes are in BSCF. July & August 2032 data is provisional.',
  'Note: July & August 2032 data is provisional. Volumes exclude exports by pipeline.',
  'Note: January to June 2032 data is no longer provisional',
  'Note: December to October 2032 data is provisional',
  'Note: All 2032 data is provisional',
  'Note: Q3 2032 data is provisional',
  'Note: All Volumes are in BSCF',
])
  test(`the extractor stops at a note it does not know: ${note}`, () =>
    assert.rejects(provisionalMonths(note), {
      name: 'LayoutError',
      message: `file-0: the text under the table is new: "${note}"`,
    }));

// ---------- PDFs that repeat a workbook ----------

test('a PDF without a year confirms the workbook with its figures, whatever its name', async () => {
  const [first, second] = [makeMonths(), makeMonths(12, { 3: { ...makeMonth(9) } })];
  second.forEach((month) => (month.associated += 300));
  const other = second.map((month) => ({ ...month, total: month.total + 300, flared: 900 }));
  const { documents, checks } = await read(
    makeReport(first, { digits: 0 }),
    makeYear(other, { year: '2033' }),
    makeYear(first, { year: '2031' }),
  );
  assert.deepEqual(
    documents.map(({ release }) => release.id),
    ['nuprc-gas-2033', 'nuprc-gas-2031'],
  );
  const { name, compared, ok } = checks.at(-1)!;
  assert.deepEqual([name, compared, ok], ['file-0 repeats the workbook of 2031', 132, true]);
});

test('a PDF that differs from the workbook of its year fails the check', async () => {
  const figures = makeMonths();
  const title = 'GAS PRODUCTION STATUS REPORT: JANUARY TO DECEMBER 2031';
  const { documents, checks } = await read(
    makeYear(figures),
    makeReport(figures, { title, cells: { 'MARCH 4': '404.00' } }),
  );
  assert.equal(documents.length, 1);
  const { ok, at, difference } = checks.at(-1)!;
  assert.deepEqual([ok, at, difference], [false, 'domestic 2031-03', 4]);
});

test('a PDF without a year is refused alone, and next to a workbook with other figures', async () => {
  const report = makeReport(makeMonths());
  await stops(report, /^file-0: prints no year, so it cannot be loaded/);
  // An early version: the first three months are the same, and the others changed since.
  const early = makeMonths().map((month, index) =>
    index < 3 ? month : { ...month, associated: month.associated + 50, total: month.total + 50 },
  );
  await stops([makeYear(makeMonths()), makeReport(early)], /^file-1: prints no year/);
});

test('a table that ends in June is refused', () =>
  stops(
    makeReport(makeMonths(6), {
      names: months.slice(0, 6),
      note: 'Note: April to June data may change slightly next month after reconciliation',
    }),
    /^file-0: the table has no row "TOTAL"/,
  ));

// ---------- Checks ----------

const checkOf = async (figures: Month[], year = '2031') =>
  (await read(makeYear(figures, { year }))).checks;

test('volumes that do not add up fail a check, which names the month', async () => {
  const failed = async (edit: Partial<Month>) =>
    (await checkOf(makeMonths(12, { 4: edit })))
      .filter(({ ok }) => !ok)
      .map(({ name, at }) => `${name}: ${at}`);
  const { other, exports, shrinkage } = makeMonth(4);
  assert.deepEqual(await failed({ other: other + 1 }), [
    'Associated and non-associated gas make up the production: 2031-05',
  ]);
  assert.deepEqual(await failed({ exports: exports - 1 }), [
    'Field use, domestic sales and exports make up the gas utilised: 2031-05',
  ]);
  assert.deepEqual(await failed({ shrinkage: shrinkage + 1 }), [
    'Gas utilised, flared and shrinkage make up the production: 2031-05',
  ]);
});

test('shares and totals that do not follow from the volumes fail a check', async () => {
  const note = provisional('July');
  const failed = async (cells: Record<string, string>) =>
    (await read(makeReport(makeMonths(7), { note, cells }))).checks
      .filter(({ ok }) => !ok)
      .map(({ name, at }) => `${name}: ${at}`);
  assert.deepEqual(await failed({}), []);
  assert.deepEqual(await failed({ 'JUNE 7': '99.0%' }), [
    'The printed share utilised follows from the volumes: 2032-06',
  ]);
  assert.deepEqual(await failed({ 'JUNE 9': '1.00%' }), [
    'The printed share flared follows from the volumes: 2032-06',
  ]);
  assert.deepEqual(await failed({ 'TOTAL 4': '2,802' }), [
    'The months of 2032 add up to the total row: domestic 2032',
  ]);
});

test('a total may differ from its months by the rounding of the file, and no more', async () => {
  const total = async (file: Buffer) => {
    const { ok, at, allowed } = (await read(file)).checks.at(-1)!;
    return ok ? ['fits', allowed] : [at, allowed];
  };
  // Eight months with two decimals and a whole total: 0.5 for the total and 0.005 for each month.
  const note = provisional('August');
  const printed = (domestic: number, cell: string) =>
    makeReport(
      makeMonths(8, {
        0: {
          domestic,
          utilised: makeMonth(0).utilised + domestic - 400,
          flared: 879.625 - domestic,
        },
      }),
      { note, cells: { 'TOTAL 4': cell } },
    );
  assert.deepEqual(await total(printed(400.47, '3,200')), ['fits', 0.54]);
  // The months can come to 3200.51 before they are rounded, so nothing shows that this is wrong.
  assert.deepEqual(await total(printed(400.47, '3,201')), ['fits', 0.54]);
  assert.deepEqual(await total(printed(400.43, '3,201')), ['domestic 2032', 0.54]);
  // A total with decimals has to be closer.
  const all = makeMonths(8);
  const decimals = Object.fromEntries(
    Object.entries({
      0: 9882,
      1: 7204,
      2: 17086,
      3: 4001,
      4: 3200,
      5: 5604,
      6: 12805,
      8: 4117,
      10: 164,
    }).map(([column, value]) => [`TOTAL ${column}`, value.toFixed(2)]),
  );
  assert.deepEqual(await total(makeReport(all, { note, cells: decimals })), ['fits', 0.045]);

  const figures = makeMonths();
  const exact = totalOf(figures);
  const edited = (domestic: number) =>
    total(makeYear(figures, { total: { ...exact, domestic: exact.domestic + domestic } }));
  assert.deepEqual(await edited(0.005), ['fits', 0.01]);
  assert.deepEqual(await edited(0.5), ['domestic 2031', 0.01]);
});

test('two years with the same figures in a month are refused', async () => {
  const figures = makeMonths();
  const others = makeMonths().map((month) => ({
    ...month,
    other: month.other + 50,
    total: month.total + 50,
  }));
  const files = (second: Month[]) => [
    makeYear(figures, { year: '2031' }),
    makeYear(second, { year: '2032' }),
  ];
  assert.equal((await read(...files(others))).documents.length, 2);
  const message =
    /^file-1: (January|March) 2032 has the same figures as \1 2031 in file-0, so one of them has the wrong year$/;
  await stops(files(figures), message);
  await stops(files(others.with(2, makeMonth(2))), message);
});

test('the known faults of 2023 and 2024 are exceptions, and stop being ones when corrected', async () => {
  const faulty = makeMonths(12, {
    9: { other: makeMonth(9).other - 2.3 },
    10: { other: makeMonth(10).other + 54 },
  });
  const [types] = await checkOf(faulty, '2024');
  assert.deepEqual([types?.ok, types?.compared, types?.exceptions.length], [true, 10, 2]);
  const [corrected] = await checkOf(makeMonths(), '2024');
  assert.equal(corrected?.ok, false);
  assert.match(corrected?.exceptions[0] ?? '', /^2024-10: no longer differs$/);

  const above = { shrinkage: makeMonth(0).shrinkage + 20 };
  const months2023 = makeMonths(12, {
    1: above,
    2: above,
    3: above,
    4: above,
    5: above,
    10: above,
  });
  const balance = (await checkOf(months2023, '2023'))[2];
  assert.deepEqual([balance?.ok, balance?.exceptions.length], [true, 6]);
});

// ---------- Layouts that must stop it ----------

const swap = (at: number, heading: string) =>
  headings.map((text, index) => (index === at ? heading : text));
const layouts: [name: string, file: Buffer, message: RegExp][] = [
  [
    'a heading of a workbook has another name',
    makeYear(makeMonths(), { head: swap(4, 'DOMESTIC SUPPLY (MMSCF)') }),
    /the sheet "2031": column 6 is "DOMESTIC SUPPLY \(MMSCF\)", not "DOMESTIC SALES \(MMSCF\)"/,
  ],
  [
    'a workbook is in another unit',
    makeYear(makeMonths(), { head: swap(2, 'TOTAL GAS PRODUCTION (BSCF)') }),
    /column 4 is "TOTAL GAS PRODUCTION \(BSCF\)"/,
  ],
  [
    'a workbook has one more column',
    makeYear(makeMonths(), { head: [...headings, 'GAS VENTED (MMSCF)'] }),
    /expected 12 columns .* and found 13/,
  ],
  [
    'the sheet is not named after a year',
    makeYear(makeMonths(), { year: 'Sheet1' }),
    /the sheet is named "Sheet1", not after a year/,
  ],
  [
    'the title of a workbook has another year than its sheet',
    makeYear(makeMonths(), { title: 'GAS PRODUCTION STATUS REPORT: JANUARY TO JUNE 2030' }),
    /the sheet is named 2031, and the title or the note says 2030/,
  ],
  [
    'the note of a workbook has another year than its sheet',
    makeYear(makeMonths(), { notes: ['Note: December 2030 data is provisional'] }),
    /the sheet is named 2031, and the title or the note says 2030/,
  ],
  [
    'the text above a workbook is new',
    makeYear(makeMonths(), { title: 'ALL VOLUMES IN BSCF' }),
    /the text above the table is new: "ALL VOLUMES IN BSCF"/,
  ],
  [
    'a workbook has figures right of the table, without a heading',
    makeYear(makeMonths(), { beside: { '3 14': 123.45 } }),
    /"123.45" in O4 stands outside the 12 columns of the table/,
  ],
  [
    'a workbook has a figure left of the table',
    makeYear(makeMonths(), { beside: { '5 1': 99 } }),
    /"99" in B6 stands outside the 12 columns of the table/,
  ],
  [
    'a workbook has a figure beside the total row',
    makeYear(makeMonths(), { beside: { '14 15': 0 } }),
    /"0" in P15 stands outside the 12 columns of the table/,
  ],
  [
    'a workbook has a figure under the table',
    makeYear(makeMonths(), { beside: { '15 3': 5 } }),
    /there is a figure under the table, in D16/,
  ],
  [
    'a PDF has a second total row',
    makeReport(makeMonths(8), {
      note: provisional('August'),
      below: [['REVISED TOTAL', '9,882', '7,204', '17,086', '4,001', '3,200', '5,604']],
    }),
    /the text under the table is new: "REVISED TOTAL 9,882 7,204 17,086 4,001 3,200 5,604 Note: August/,
  ],
  [
    'a PDF has a row of averages under the total',
    makeReport(makeMonths(8), { note: provisional('August'), below: [['DAILY AVERAGE', '40.5']] }),
    /the text under the table is new: "DAILY AVERAGE 40.5 Note: August/,
  ],
  [
    'a month is missing from a workbook',
    makeYear(makeMonths(11), { names: months.filter((name) => name !== 'MARCH') }),
    /row 3 of the table is "APRIL", not MARCH/,
  ],
  [
    'a share of a workbook is not a percentage',
    makeYear(makeMonths(), { percent: '0.00' }),
    /% UTILIZED in K3 should be a percentage/,
  ],
  ['a table has no figures', makeYear([], { total: makeMonth(0) }), /the table has no figures/],
  [
    'a volume is zero',
    makeYear(makeMonths(12, { 7: { exports: 0 } })),
    /EXPORT SALES \(MMSCF\) is 0 in August 2031/,
  ],
  [
    'shrinkage is zero in a month that is not provisional',
    makeYear(makeMonths(12, { 7: unmeasured(7, 0) })),
    /shrinkage is 0 in 2031-08, and the note does not call the month provisional/,
  ],
  [
    'shrinkage is negative',
    makeReport(makeMonths(8, { 7: unmeasured(7, -30) }), {
      note: provisional('August'),
      cells: { 'AUGUST 10': '(30.00)' },
    }),
    /shrinkage is -30 in 2032-08, which is less than nothing/,
  ],
  [
    'a heading of a PDF has another name',
    makeReport(makeMonths(), { head: swap(5, 'LNG SALES (MMSCF)') }),
    /the table: column 7 is "LNG SALES \(MMSCF\) ?", not "EXPORT SALES \(MMSCF\)"/,
  ],
  [
    'a PDF has one column less',
    makeReport(makeMonths(), {
      head: headings.slice(0, 10),
      cells: Object.fromEntries([...months, 'TOTAL'].map((name) => [`${name} 10`, ''])),
    }),
    /expected 12 columns .* and found 11/,
  ],
  [
    'a cell of a published month is a dash',
    makeReport(makeMonths(8), { note: provisional('August'), cells: { 'MAY 10': '-' } }),
    /there is no GAS SHRINKAGE for May 2032/,
  ],
  [
    'a cell of a published month is an error',
    makeReport(makeMonths(8), { note: provisional('August'), cells: { 'MAY 3': '#REF!' } }),
    /FIELD USE \(MMSCF\) in MAY: "#REF!" is not a number/,
  ],
  [
    'a share stands in the column of a volume',
    makeReport(makeMonths(8), { note: provisional('August'), cells: { 'MAY 3': '7.10%' } }),
    /FIELD USE \(MMSCF\) in MAY: "7.10%" should not be a percentage/,
  ],
  [
    'the note says something new',
    makeReport(makeMonths(8), { note: 'Note: Figures for August 2032 are estimates' }),
    /the text under the table is new: "Note: Figures for August 2032 are estimates"/,
  ],
  [
    'the note calls a month without figures provisional',
    makeReport(makeMonths(8), { note: provisional('August & September') }),
    /the note calls September 2032 provisional, and it has no figures/,
  ],
  [
    'the title and the note name two years',
    makeReport(makeMonths(8), {
      title: 'GAS PRODUCTION STATUS REPORT: JANUARY TO AUGUST 2031',
      note: provisional('August'),
    }),
    /the title and the note name two years, 2031 and 2032/,
  ],
  ['a PDF is a scanned page', makePdf([[]]), /the table has no row "JANUARY"/],
  ['a PDF has two pages', makePdf([[], []]), /the report should have one page/],
];
for (const [name, file, message] of layouts)
  test(`the extractor stops when ${name}`, () => stops(file, message));

test('the extractor stops when a month in the middle has no figures', () => {
  const cells = Object.fromEntries(headings.map((_, column) => [`MAY ${column}`, '-']));
  return stops(
    makeReport(makeMonths(8), { note: provisional('August'), cells }),
    /there are figures for JUNE and none for May 2032/,
  );
});
