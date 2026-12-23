// Made-up counts in the layout of NUPRC's rig disposition statistics.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/nuprc-rigs/index.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { formatPeriod, toPeriod } from '../../../src/shared/periods.ts';
import { makePdf, printTable, type PrintedText } from '../../fixtures/pdf.ts';
import { makeWorkbook, monthCell, type FixtureCell } from '../../fixtures/workbook.ts';

/** Active, standby, stacked, moving, all rigs; then active, other and all vessels. */
type Counts = readonly number[];
const headings = 'Active ,Standby , Stacked ,Rig Move, Total,Active ,Non-Active ,Total'.split(',');
const january = [20, 9, 3, 2, 34, 5, 1, 6];
const february = [24, 6, 0, 4, 34, 5, 0, 5];
const zeros = [0, 0, 0, 0, 0, 0, 0, 0];
/** Two months with counts, and ten that are still to come. */
const year: Counts[] = [january, february, ...Array.from({ length: 10 }, () => zeros)];

interface Layout {
  year?: number;
  title?: string | undefined;
  groups?: string[];
  names?: string[];
  /** Changes a line, by its place. */
  lines?: Record<number, FixtureCell[]>;
  extraSheet?: boolean;
}

function makeStatistics(months: readonly Counts[], layout: Layout = {}): Buffer {
  const { year = 2031, lines = {}, extraSheet = false, names = headings } = layout;
  const title =
    'title' in layout
      ? layout.title
      : `RIG, INTERVENTION VESSELS, WORKOVER HOISTS & BARGES DISPOSITION; JANUARY TO DECEMBER ${year}`;
  const { groups = ['Month', 'Rig Count', '', '', '', '', 'Vessel/Barge Count'] } = layout;
  return makeWorkbook([
    // The yearly report of single rigs keeps old sheets out of sight, so this one may do so too.
    { name: 'OLD', hidden: true, rows: [['Month', 'Do not use']] },
    {
      name: 'Sheet1',
      rows: [
        ...(title === undefined ? [] : [[], [title], []]),
        groups,
        [null, ...names],
        ...months.map(
          (counts, index) =>
            lines[index] ?? [
              monthCell(toPeriod(year, index + 1)),
              ...counts.map((value, column) =>
                column === 4 ? { value, formula: 'SUM(B1:E1)' } : value,
              ),
            ],
        ),
      ],
      merged: ['B4:F4', 'G4:I4', 'A4:A5'],
    },
    ...(extraSheet ? [{ name: 'Sheet2', rows: [['More']] }] : []),
  ]);
}

function makeCopy(
  months: readonly Counts[],
  { year = 2031, names = headings, label = (period: string) => shortMonth(period) } = {},
): Buffer {
  const watermark: PrintedText = { text: 'NUPRC', x: 150, y: 400, size: 120, angle: 45 };
  const x = [105, 156, 210, 281, 351, 433, 492, 552, 648];
  const rows = months.map((counts, index) => [
    label(toPeriod(year, index + 1)),
    ...counts.map(String),
  ]);
  return makePdf([
    [
      watermark,
      { text: 'Rig Count', x: 287, y: 113, size: 11 },
      { text: 'Vessel/Barge Count', x: 534, y: 113, size: 11 },
      ...printTable([['Month', ...names.map((name) => name.trim())], ...rows], {
        x,
        y: 140,
        lineHeight: 26,
        size: 11,
      }),
    ],
  ]);
}
const shortMonth = (period: string) => formatPeriod(period, 'short').replace(/ (20)?/, '-');

const read = (...contents: Buffer[]) =>
  extractor.read(contents.map((bytes, index) => toInputFile(`file-${index}`, bytes)));

test('the workbook gives five counts for each month, and the PDF confirms them', async () => {
  const { documents, checks } = await read(makeStatistics(year), makeCopy(year));
  assert.deepEqual(
    checks.map(({ compared, difference, ok }) => [compared, difference, ok]),
    [
      [2, 0, true],
      [2, 0, true],
      [12 * 8, 0, true],
    ],
  );
  const [document, ...others] = documents;
  assert.equal(others.length, 0);
  assert.deepEqual(document?.release, {
    id: 'nuprc-rigs-2031-02',
    source: 'nuprc-rig-disposition',
    title: 'NUPRC rig disposition statistics, January 2031 to February 2031',
    covers: { from: '2031-01', to: '2031-02' },
  });
  assert.equal(document.observations?.length, 12 * 5);
  assert.deepEqual(
    document.observations.slice(0, 5).map(({ series, value }) => [series, value]),
    [
      ['rigs-active', 20],
      ['rigs-standby', 9],
      ['rigs-stacked', 3],
      ['rigs-moving', 2],
      ['rigs-total', 34],
    ],
  );
});

test('a zero in one column is a count, and a zero in every column is no figure', async () => {
  const { documents } = await read(makeStatistics(year));
  const rows = documents[0]?.observations ?? [];
  assert.deepEqual(
    rows.find(({ series, period }) => series === 'rigs-stacked' && period === '2031-02'),
    { series: 'rigs-stacked', period: '2031-02', value: 0, status: 'reported' },
  );
  const later = rows.filter(({ period }) => period > '2031-02');
  assert.equal(later.length, 10 * 5);
  for (const { value, status, note } of later) {
    assert.equal(value, null);
    assert.equal(status, 'not_yet_published');
    assert.match(note ?? '', /zero in every column/);
  }
});

test('a workbook of a part of the year may have no title', async () => {
  const { documents, checks } = await read(
    makeStatistics([january, february], { title: undefined }),
  );
  assert.equal(checks.length, 2);
  assert.equal(documents[0]?.observations?.length, 2 * 5);
});

test('several years are read together', async () => {
  const { documents } = await read(
    makeStatistics(year, { year: 2030 }),
    makeCopy(year),
    makeStatistics(year),
  );
  assert.deepEqual(
    documents.map(({ release }) => release.id),
    ['nuprc-rigs-2030-02', 'nuprc-rigs-2031-02'],
  );
});

test('a total that differs fails the check and names the month', async () => {
  const wrong = [24, 6, 0, 4, 35, 5, 0, 5];
  const { checks } = await read(makeStatistics([january, wrong], { title: undefined }));
  assert.deepEqual(
    checks.map(({ at, difference, ok }) => [at, difference, ok]),
    [
      ['2031-02', 1, false],
      ['2031-02', 0, true],
    ],
  );
});

test('a PDF with another count fails the check and names the column', async () => {
  const other = [23, 7, 0, 4, 34, 5, 0, 5];
  const { checks } = await read(makeStatistics(year), makeCopy([january, other, ...year.slice(2)]));
  assert.equal(checks[2]?.ok, false);
  assert.match(checks[2]?.at ?? '', /^2031-02, rigs, Standby/);
});

test('a PDF that has a count where the workbook has zeros fails the check', async () => {
  const { checks } = await read(
    makeStatistics(year),
    makeCopy([january, february, january, ...year.slice(3)]),
  );
  assert.equal(checks[2]?.ok, false);
});

const renamed = (column: number, name: string) =>
  headings.map((heading, index) => (index === column ? name : heading));
const plain = { title: undefined };
const layouts: [name: string, files: Buffer[], message: RegExp][] = [
  [
    'a heading has another name',
    [makeStatistics(year, { names: renamed(1, 'Idle') })],
    /^file-0: the second line of headings: column 2 is "Idle", not "Standby"$/,
  ],
  [
    'two headings changed places',
    [makeStatistics(year, { names: renamed(4, 'Rig Move').with(3, 'Total') })],
    /column 4 is "Total", not "Rig Move"/,
  ],
  [
    'a column is new',
    [makeStatistics(year, { names: [...headings, 'Barges'] })],
    /expected 8 columns .* and found 9/,
  ],
  [
    'the first group counts something else',
    [
      makeStatistics(year, {
        groups: ['Month', 'Well Count', '', '', '', '', 'Vessel/Barge Count'],
      }),
    ],
    /the first line of headings: column 2 is "Well Count", not "Rig Count"/,
  ],
  ['there are no headings', [makeStatistics(year, { groups: ['Period'] })], /no heading "Month"/],
  [
    'a month is a text',
    [makeStatistics(year, { lines: { 1: ['Feb', ...february] } })],
    /^file-0: row 7 should start with a month, not "Feb"$/,
  ],
  [
    'a line has counts and no month',
    [makeStatistics(year, { lines: { 1: [null, ...february] } })],
    /row 7 should start with a month, not ""/,
  ],
  [
    'a month was skipped',
    [
      makeStatistics([january, february], {
        ...plain,
        lines: { 1: [monthCell('2031-03'), ...february] },
      }),
    ],
    /line 2 of the table is for 2031-03, not 2031-02/,
  ],
  [
    'the first month is not January',
    [makeStatistics([february], { ...plain, lines: { 0: [monthCell('2031-02'), ...february] } })],
    /line 1 of the table is for 2031-02, not 2031-01/,
  ],
  [
    'a count is missing',
    [makeStatistics(year, { lines: { 0: [monthCell('2031-01'), 20, null, ...january.slice(2)] } })],
    /Standby in 2031-01 is not a whole number/,
  ],
  [
    'the last count is missing',
    [makeStatistics(year, { lines: { 0: [monthCell('2031-01'), ...january.slice(0, 7)] } })],
    /row 6 has 7 counts, not 8/,
  ],
  [
    'a count is a text or a fraction',
    [makeStatistics([[20.5, ...january.slice(1)]], plain)],
    /Active in 2031-01 is not a whole number/,
  ],
  [
    'a month with zeros comes before one with counts',
    [makeStatistics([january, zeros, february], plain)],
    /2031-02 has a zero in every column, but a later month has counts/,
  ],
  [
    'the vessels are counted and the rigs are all zero',
    [makeStatistics([january, [0, 0, 0, 0, 0, 5, 0, 5]], plain)],
    /the total of rigs in 2031-02 is zero/,
  ],
  ['no month has a count', [makeStatistics([zeros, zeros], plain)], /no month has a count/],
  [
    'the title names other months',
    [makeStatistics([january, february], { title: 'RIG DISPOSITION; JANUARY TO MARCH 2031' })],
    /the title names 2031-01 to 2031-03, and the lines are 2031-01 to 2031-02/,
  ],
  [
    'the title names no months',
    [makeStatistics(year, { title: 'RIG DISPOSITION 2031' })],
    /the title "RIG DISPOSITION 2031" does not end in the months/,
  ],
  [
    'the workbook shows a second sheet',
    [makeStatistics(year, { extraSheet: true })],
    /the workbook should show one sheet/,
  ],
  ['only the PDF is given', [makeCopy(year)], /none of the files is the workbook/],
  [
    'the PDF is of another year',
    [makeStatistics(year), makeCopy(year, { year: 2030 })],
    /the PDF has January 2030, and no workbook with it was given/,
  ],
  [
    'a heading of the PDF has another name',
    [makeStatistics(year), makeCopy(year, { names: renamed(3, 'Moving') })],
    /^file-1: the table of the PDF: column 5 is "Moving", not "Rig Move"$/,
  ],
  [
    'a month of the PDF has another form',
    [makeStatistics(year), makeCopy(year, { label: (period) => period })],
    /line 1 of the PDF starts with "2031-01", not a month/,
  ],
];
for (const [name, files, message] of layouts)
  test(`the rig extractor stops when ${name}`, () =>
    assert.rejects(read(...files), (error) => {
      assert.ok(error instanceof LayoutError, String(error));
      assert.match(error.message, message);
      return true;
    }));
