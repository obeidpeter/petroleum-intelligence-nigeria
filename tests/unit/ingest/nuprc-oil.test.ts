import assert from 'node:assert/strict';
import test from 'node:test';
import { LayoutError, type Extraction } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/nuprc-oil/index.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { makePdf } from '../../fixtures/pdf.ts';
import { makeBarrels, makeDaily, makeReport } from './nuprc-oil-files.ts';

type Edit = NonNullable<NonNullable<Parameters<typeof makeDaily>[0]>['edit']>;

const read = (...contents: Buffer[]): Promise<Extraction> =>
  extractor.read(contents.map((bytes, index) => toInputFile(`file-${index}`, bytes)));
const failed = ({ checks }: Extraction) =>
  checks.filter(({ ok }) => !ok).map(({ name, at }) => [name, at]);
const figure = ({ documents }: Extraction, series: string, period: string) =>
  documents
    .flatMap(({ observations = [] }) => observations)
    .find((row) => row.series === series && row.period === period);

/** Changes the cell of a month (1 to 12) in the first line that has this name and liquid. */
const setCell =
  (name: string, liquid: string, month: number, text: string): Edit =>
  (lines) => {
    const line = lines.find((item) => item[0] === name && item[1] === liquid);
    if (line) line[month + 1] = text;
  };
const replaceText =
  (from: string, to: string): Edit =>
  (lines) => {
    for (const line of lines)
      line.forEach((cell, index) => {
        if (cell === from) line[index] = to;
      });
  };

test('barrels of a month become thousand barrels a day', async () => {
  const result = await read(makeBarrels());
  assert.deepEqual(failed(result), []);
  const [document] = result.documents;
  assert.deepEqual(document?.release, {
    id: 'nuprc-oil-2024',
    source: 'nuprc-oil-2024',
    title: 'NUPRC oil production, January to December 2024',
    covers: { from: '2024-01', to: '2024-12' },
  });
  assert.equal(document.observations?.length, 24);
  // 617 x 101 x 300 barrels in 31 days, and 102 in the 29 days of February 2024.
  assert.deepEqual(document.observations.slice(0, 3), [
    { series: 'combined', period: '2024-01', value: 603.068, status: 'reported' },
    { series: 'crude', period: '2024-01', value: 508.258, status: 'reported' },
    { series: 'combined', period: '2024-02', value: 651.041, status: 'reported' },
  ]);
});

test('thousand barrels a day stay as printed, and a month of dashes is still to come', async () => {
  const result = await read(makeDaily());
  assert.deepEqual(failed(result), []);
  const [document] = result.documents;
  assert.deepEqual(document?.release, {
    id: 'nuprc-oil-2026-11',
    source: 'oil',
    title: 'NUPRC oil production, January to November 2026',
    covers: { from: '2026-01', to: '2026-11' },
    notes: 'NUPRC heads this table “provisional”.',
  });
  assert.deepEqual(document.observations?.slice(-4), [
    { series: 'combined', period: '2026-11', value: 684.87, status: 'provisional' },
    { series: 'crude', period: '2026-11', value: 577.2, status: 'provisional' },
    { series: 'combined', period: '2026-12', value: null, status: 'not_yet_published' },
    { series: 'crude', period: '2026-12', value: null, status: 'not_yet_published' },
  ]);
});

test('the heading decides whether the figures are provisional', async () => {
  const provisional = makeBarrels({
    title: 'CRUDE OIL AND CONDENSATE PRODUCTION - 2024 (PROVISIONAL)',
  });
  assert.equal(figure(await read(provisional), 'crude', '2024-05')?.status, 'provisional');
  const final = makeDaily({
    published: 12,
    title: '2026: DAILY AVERAGE CRUDE OIL AND CONDENSATE PRODUCTION - THOUSAND BARRELS PER DAY',
  });
  const result = await read(final);
  assert.equal(figure(result, 'crude', '2026-05')?.status, 'reported');
  assert.equal(result.documents[0]?.release.id, 'nuprc-oil-2026');
});

test('a month without a figure before the last one is missing', async () => {
  const skipMarch: Edit = (lines) => {
    for (const line of lines.slice(1)) if (line[4]) line[4] = '-';
  };
  const result = await read(makeDaily({ edit: skipMarch }));
  assert.deepEqual(figure(result, 'crude', '2026-03'), {
    series: 'crude',
    period: '2026-03',
    value: null,
    status: 'missing',
  });
});

test('a month of zeros is a month without a figure', async () => {
  const fill =
    (month: number, text: string, from = 1): Edit =>
    (lines) => {
      for (const line of lines.slice(from)) if (line[month + 1]) line[month + 1] = text;
    };
  const files: [file: Buffer, period: string, status: string][] = [
    [makeDaily({ edit: fill(12, '0.00') }), '2026-12', 'not_yet_published'],
    // The last lines of a page only, which are the national figures on page 2. The rest are dashes.
    [makeDaily({ edit: fill(12, '0.00', -6) }), '2026-12', 'not_yet_published'],
    [makeDaily({ edit: fill(3, '0.00') }), '2026-03', 'missing'],
    [makeBarrels({ published: 11, edit: fill(12, '0') }), '2024-12', 'not_yet_published'],
  ];
  for (const [file, period, status] of files) {
    const result = await read(file);
    assert.deepEqual(failed(result), []);
    for (const series of ['combined', 'crude'])
      assert.deepEqual(figure(result, series, period), { series, period, value: null, status });
  }
  const [december] = files.map(([file]) => file);
  assert.equal((await read(december!)).documents[0]?.release.id, 'nuprc-oil-2026-11');
});

test('the ways in which the files print a figure', async () => {
  const edit: Edit = (lines) => {
    // A figure with a space inside, and one with decimals among whole barrels.
    replaceText('6,363,000', '6 ,363,000')(lines);
    replaceText('1,836,000', '1,836,000.00')(lines);
    // A zero where other terminals have a dash.
    setCell('GORSE', 'Crude Oil', 4, '0.00')(lines);
  };
  assert.deepEqual(failed(await read(makeBarrels({ edit }))), []);
});

test('a terminal can be renamed, added or gone', async () => {
  const edit: Edit = (lines) => {
    replaceText('DAMSON', 'DAMSON / DOGWOOD')(lines);
    const gone = lines.findIndex(([name]) => name === 'GORSE');
    if (gone >= 0) lines.splice(gone, 1);
    const at = lines.findIndex(([name]) => name === 'HAZEL');
    if (at >= 0)
      lines.splice(at, 0, ['IVY', 'Crude Oil', ...Array.from({ length: 12 }, () => '-')]);
  };
  assert.deepEqual(failed(await read(makeDaily({ edit }))), []);
});

test('the national figure is the one that is printed, and not the sum of the rows', async () => {
  // The total is 0.02 above its parts, which rounding explains.
  const edit = setCell('', 'Total', 1, '623.19');
  const result = await read(makeDaily({ edit }));
  assert.deepEqual(failed(result), []);
  assert.equal(figure(result, 'combined', '2026-01')?.value, 623.19);
});

const wrongFigures: [name: string, file: Buffer, checks: string[][]][] = [
  [
    'a terminal does not fit the national figure',
    makeDaily({ edit: setCell('ELDER', 'Crude Oil', 2, '51.10') }),
    [
      [
        'The rows of the terminals make up the national figures, terminals in kb/d',
        '2026-02 total',
      ],
    ],
  ],
  [
    'the parts do not make up the total',
    makeDaily({ edit: setCell('', 'Total', 3, '635.61') }),
    [
      ['National crude oil and condensate make up the total, terminals in kb/d', '2026-03'],
      [
        'The rows of the terminals make up the national figures, terminals in kb/d',
        '2026-03 total',
      ],
    ],
  ],
  [
    'a blend is not the sum of its liquids',
    makeBarrels({ edit: setCell('', 'Blend Total', 1, '6,726,602') }),
    [['Crude oil and condensate make up each blend, terminals in barrels', '2024-01 ALDER']],
  ],
  [
    'the barrels do not fit the daily average',
    // The file for a year of 365 days, under the heading of a leap year.
    makeBarrels({ year: 2025, title: 'CRUDE OIL AND CONDENSATE PRODUCTION - 2024' }),
    [
      [
        'The rows of the terminals make up the national figures, terminals in barrels',
        '2024-02 total',
      ],
      ['National barrels divided by the days of the month give the daily average', '2024-02 total'],
    ],
  ],
];
for (const [name, file, checks] of wrongFigures)
  test(`a check fails when ${name}`, async () => {
    assert.deepEqual(failed(await read(file)), checks);
  });

const layouts: [name: string, files: Buffer[], message: RegExp][] = [
  [
    'the title names no unit that is known',
    [
      makeDaily({
        title: '2026: DAILY AVERAGE CRUDE OIL AND CONDENSATE PRODUCTION - MILLION BARRELS PER DAY',
      }),
    ],
    /^file-0: the title "2026: .+ MILLION BARRELS PER DAY" is not one that is known/,
  ],
  [
    'the title has no year',
    [makeBarrels({ title: 'CRUDE OIL AND CONDENSATE PRODUCTION' })],
    /the title "CRUDE OIL AND CONDENSATE PRODUCTION" is not one that is known/,
  ],
  [
    'the older layout has the label of another unit',
    [makeBarrels({ edit: replaceText('(Bopd)', '(Kbopd)') })],
    /the label of the national figures: column 1 is "Daily Average of Liquid \(Kbopd\)"/,
  ],
  [
    'the newer layout stands under the title of the older one',
    [makeDaily({ title: 'CRUDE OIL AND CONDENSATE PRODUCTION - 2026' })],
    /is "Daily Average \(Thousand Barrels per day\)", not "Daily Average of Liquid \(Bopd\)"/,
  ],
  [
    'a month has another heading',
    [makeDaily({ edit: replaceText('MARCH', 'Q1') })],
    /page 1: column 5 is "Q1", not "March"/,
  ],
  [
    'there is a column more',
    [
      makeDaily({
        edit: (lines) => {
          for (const line of lines) line.push(line[2] ? '1.00' : '');
        },
      }),
    ],
    /page 1: expected 14 columns .+ and found 15/,
  ],
  [
    'a page has no headings',
    [makeDaily({ edit: replaceText('TERMINAL/STREAM', 'FACILITY') })],
    /page 1 has no heading "TERMINAL\/STREAM"/,
  ],
  [
    'the national total has another name',
    [makeDaily({ edit: replaceText('Total', 'Grand Total') })],
    /page 2 has no row "Total" below the heading/,
  ],
  [
    'a national row is gone',
    [
      makeDaily({
        edit: (lines) => {
          const at = lines.findIndex(([name]) => name === 'Daily Average');
          if (at >= 0) lines.splice(at - 1, 2);
        },
      }),
    ],
    /the rows of "Daily Average \(Thousand Barrels per day\)": column 1 is/,
  ],
  [
    'there is a new kind of liquid',
    [
      makeDaily({
        edit: (lines) => {
          const line = lines.find(([name]) => name === 'HAZEL');
          if (line) line[1] = 'NGL';
        },
      }),
    ],
    /row \d+ of the terminals, HAZEL, is "NGL"/,
  ],
  [
    'a row has no name',
    [makeDaily({ edit: replaceText('ELDER', '') })],
    /row 9 of the terminals has no name/,
  ],
  [
    'a row is there twice',
    [makeDaily({ edit: replaceText('ELDER', 'DAMSON') })],
    /there are two rows for DAMSON, crude/,
  ],
  [
    'a cell holds something else than a number',
    [makeDaily({ edit: setCell('ELDER', 'Crude Oil', 2, 'N/A') })],
    /ELDER, Crude Oil, February: "N\/A" is not a number/,
  ],
  [
    'a cell is empty',
    [makeDaily({ edit: setCell('ELDER', 'Crude Oil', 2, '') })],
    /ELDER, Crude Oil, February: "" is not a number/,
  ],
  [
    'a national figure is absent',
    [makeDaily({ edit: setCell('', 'Total', 2, '-') })],
    /Daily Average .+, Total, February 2026: "-" is not a number/,
  ],
  [
    'a terminal has a figure and the country has none',
    [makeDaily({ edit: setCell('ELDER', 'Crude Oil', 12, '50.00') })],
    /ELDER has a figure for December, and the country has none/,
  ],
  ['no month has a figure', [makeDaily({ published: 0 })], /no month has a national figure/],
  [
    'the file is another report',
    [makePdf([[{ text: 'GAS PRODUCTION 2026', x: 60, y: 60 }]])],
    /is neither the monthly production table nor an annual report/,
  ],
  ['the file is a scanned page', [makePdf([[]])], /is neither the monthly production table/],
  [
    'the annual report comes without the monthly table of its year',
    [makeBarrels(), makeReport()],
    /file-1: load it together with the monthly table for 2025/,
  ],
  [
    'the monthly table for the annual report is not complete',
    [makeBarrels({ year: 2025, published: 11 }), makeReport()],
    /the monthly table for 2025 does not have twelve months/,
  ],
  [
    'the reconciled table has another heading',
    [makeBarrels({ year: 2025 }), makeReport({ edit: replaceText('Oil (BBLS)', 'Oil (MMBBLS)') })],
    /^file-1: the table of reconciled months: column 2 is "Oil \(MMBBLS\)", not "Oil \(BBLS\)"/,
  ],
  [
    'the reconciled table lacks a month',
    [
      makeBarrels({ year: 2025 }),
      makeReport({
        edit: (lines) =>
          void lines.splice(
            lines.findIndex(([name]) => name === 'May'),
            1,
          ),
      }),
    ],
    /the table has 12 rows, not 12 months and a total/,
  ],
  [
    'the reconciled months are out of order',
    [
      makeBarrels({ year: 2025 }),
      makeReport({ edit: (lines) => ([lines[5], lines[6]] = [lines[6]!, lines[5]!]) }),
    ],
    /row 2 is "March", not a month in order/,
  ],
];
for (const [name, files, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(read(...files), (error) => {
      assert.ok(error instanceof LayoutError);
      assert.match(error.message, message);
      return true;
    }));

test('the annual report gives a table of both sets of figures, and notes', async () => {
  const result = await read(makeBarrels({ year: 2025 }), makeReport());
  assert.deepEqual(failed(result), []);
  const [monthly, report] = result.documents;
  assert.equal(monthly?.tables, undefined);
  assert.deepEqual(report?.release, {
    id: 'nuprc-annual-report-2025',
    source: 'nuprc-annual-report-2025',
    title: 'NUPRC annual report 2025',
    covers: { from: '2025-01', to: '2025-12' },
  });
  assert.equal(report.observations, undefined);
  const [table] = report.tables ?? [];
  assert.equal(table?.table, 'oil-2025-reconciled');
  assert.deepEqual(table.covers, { from: '2025-01', to: '2025-12' });
  assert.equal(table.rows.length, 13);
  assert.deepEqual(table.rows[0], [
    'January 2025',
    508.258,
    1500,
    94.81,
    150,
    -36.8,
    603.068,
    1650,
  ]);
  assert.equal(table.rows[12]?.[0], 'Year 2025');
  assert.equal(
    figure(result, 'combined', '2025-01')?.note,
    'NUPRC’s 2025 annual report gives reconciled figures for each month of 2025, which differ from these. The table “Reconciled oil figures for 2025” shows both.',
  );
  assert.equal(figure(result, 'crude', '2025-01')?.note, undefined);
});

test('a reconciled figure that does not add up fails its check', async () => {
  const wrong = makeReport({
    edit: (lines) => {
      const january = lines.find(([name]) => name === 'January');
      if (january) january[2] = '4,650,010';
    },
  });
  assert.deepEqual(failed(await read(makeBarrels({ year: 2025 }), wrong)), [
    ['Reconciled oil and condensate make up the reconciled total', '2025-01'],
    ['The reconciled months make up the reconciled year', '2025 condensate'],
  ]);
});

test('the share of the five largest terminals needs the tables of every year', async () => {
  const [first, second, third] = [makeBarrels(), makeBarrels({ year: 2025 }), makeDaily()];
  const tablesOf = async (...files: Buffer[]) =>
    (await read(...files)).documents.flatMap(({ release, tables = [] }) =>
      tables.map(({ rowFiles = [], ...table }) => ({
        release: release.id,
        ...table,
        files: rowFiles.map(({ bytes }) => files.findIndex((file) => file.equals(bytes))),
      })),
    );
  // The order of the files does not matter. (210 + 90 + 70 + 60 + 50) / 520 is 92.3%.
  assert.deepEqual(await tablesOf(third, first, second), [
    {
      release: 'nuprc-oil-2026-11',
      table: 'oil-terminal-concentration',
      asOf: '2026-11-30',
      rows: [
        [2024, 'January to December', 92.3],
        [2025, 'January to December', 92.3],
        [2026, 'January to November', 92.3],
      ],
      // Each year has its own file, of those given above.
      files: [1, 2, 0],
    },
  ]);
  assert.deepEqual(await tablesOf(second, third), []);
  assert.deepEqual(await tablesOf(first, third), []);
});

test('nothing that goes into data/ names a terminal', async () => {
  const { documents } = await read(
    makeBarrels(),
    makeBarrels({ year: 2025 }),
    makeDaily(),
    makeReport(),
  );
  const given = JSON.stringify(
    documents.map(({ release, observations, tables }) => ({ release, observations, tables })),
  );
  assert.doesNotMatch(given, /ALDER|BIRCH|CEDAR|DAMSON|ELDER|FIR|GORSE|HAZEL/);
});
