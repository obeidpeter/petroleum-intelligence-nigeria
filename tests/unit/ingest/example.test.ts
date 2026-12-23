import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import { ingest } from '../../../scripts/lib/ingest.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import publications from '../../../src/data/publish/index.gen.ts';
import { publishFiles } from '../../../src/data/publish/publish.ts';
import { writeDataFiles } from '../../fixtures/data.ts';
import { makeExampleFiles } from '../../fixtures/example/data.ts';
import extractor from '../../fixtures/example/extractor.ts';
import publication from '../../fixtures/example/publication.ts';
import { makeReport, makeYear } from '../../fixtures/example/files.ts';

const figures = [
  ['50.25', '1,150', '1,200.25'],
  ['40', '1,170.5', '1,210.5'],
];
/** The same as numbers, for the workbook. */
const sold = [
  [50.25, 1150],
  [40, 1170.5],
] as const;
const read = (...contents: Buffer[]) =>
  extractor.read(contents.map((bytes, index) => toInputFile(`file-${index}`, bytes)));

test('the PDF gives each month, and the workbook confirms it', async () => {
  const { documents, checks } = await read(makeReport(figures), makeYear(sold));
  assert.deepEqual(
    checks.map(({ compared, difference, ok }) => [compared, difference, ok]),
    [
      [2, 0, true],
      [2, 0, true],
    ],
  );
  const [document] = documents;
  assert.deepEqual(document?.release, {
    id: 'example-gas-sales-2025-02',
    source: 'gas',
    title: 'Gas sales, January 2025 to February 2025',
    covers: { from: '2025-01', to: '2025-02' },
  });
  assert.deepEqual(document.observations?.slice(0, 4), [
    { series: 'domestic', period: '2025-01', value: 50.25, status: 'reported' },
    { series: 'gas-exports', period: '2025-01', value: 1150, status: 'reported' },
    { series: 'gas', period: '2025-01', value: 1200.25, status: 'reported' },
    { series: 'domestic', period: '2025-02', value: 40, status: 'provisional' },
  ]);
  assert.deepEqual(document.observations.at(-1), {
    series: 'gas',
    period: '2025-12',
    value: null,
    status: 'not_yet_published',
  });
});

test('a total that differs fails the check and names the month', async () => {
  const { checks } = await read(makeReport([figures[0]!, ['40', '1,170.5', '1,210.6']]));
  assert.deepEqual(checks, [
    {
      name: 'Domestic and exports make up the total',
      compared: 2,
      difference: 0.1,
      at: '2025-02',
      allowed: 0.01,
      unit: 'MMSCF',
      ok: false,
      exceptions: [],
    },
  ]);
});

const layouts: [name: string, file: Buffer, message: RegExp][] = [
  [
    'a heading has another name',
    makeReport(figures, { headings: ['Month', 'Domestic', 'Imports', 'Total'] }),
    /^file-0: the table: column 3 is "Imports", not "Export"$/,
  ],
  [
    'a column is missing',
    makeReport(
      figures.map((row) => row.slice(0, 2)),
      { headings: ['Month', 'Domestic', 'Total'] },
    ),
    /expected 4 columns \(Month \| Domestic \| Export \| Total\) and found \d/,
  ],
  [
    'a cell holds something else than a number',
    makeReport([['50.25', '#DIV/0!', '1,200.25']]),
    /Export in 2025-01: "#DIV\/0!" is not a number/,
  ],
  ['the file is empty', makeReport([]), /the table has no figures/],
  [
    'a month of the workbook is a text',
    makeYear(sold, { months: { 1: 'Feb' } }),
    /^file-0: row 4 should start with month 2, not "Feb"$/,
  ],
  [
    'a month of the workbook is missing, as in merged cells',
    makeYear(sold, { months: { 1: undefined } }),
    /^file-0: row 4 should start with month 2, not ""$/,
  ],
  [
    'a month of the workbook was never calculated',
    makeYear(sold, { months: { 1: { formula: 'EDATE(A3,1)', format: 'mmm-yy' } } }),
    /^file-0: holds a formula that was never calculated, in A4 of the sheet "2025"/,
  ],
  ['the file is damaged', makeYear([]).subarray(0, 200), /file-0: is not a ZIP archive/],
];
for (const [name, file, message] of layouts)
  test(`the extractor stops when ${name}`, () =>
    assert.rejects(read(file), (error) => {
      assert.ok(error instanceof LayoutError);
      assert.match(error.message, message);
      return true;
    }));

test('the command fills what was written by hand, and the site publishes it', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'example-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(folder, makeExampleFiles());
  const run = (contents: string[][], file: string, retrieved: string) =>
    ingest({
      folder,
      id: 'example',
      extractor,
      files: [toInputFile(file, makeReport(contents))],
      urls: [`https://publisher.example/${file}`],
      retrieved,
      today: '2025-05-01',
      write: true,
    });

  const first = await run(figures, 'february.pdf', '2025-04-02');
  assert.deepEqual(first.problems, []);
  const second = await run([...figures, ['50', '1,180', '1,230']], 'march.pdf', '2025-05-01');
  assert.deepEqual(second.problems, []);

  const data = await loadData(folder);
  assert.deepEqual(data.series.find(({ id }) => id === 'gas-exports')?.observations.slice(0, 4), [
    { period: '2025-01', value: 1150, status: 'reported', release: 'example-gas-sales-2025-02' },
    // February is no longer provisional, which the file of March says.
    {
      period: '2025-02',
      value: 1170.5,
      status: 'reported',
      release: 'example-gas-sales-2025-03',
    },
    {
      period: '2025-03',
      value: 1180,
      status: 'provisional',
      release: 'example-gas-sales-2025-03',
    },
    { period: '2025-04', value: null, status: 'not_yet_published' },
  ]);
  assert.deepEqual(data.tables[0]?.rows, [['Power', 4]]);
  assert.deepEqual(data.tables[0]?.covers, { from: '2025-01', to: '2025-03' });
  assert.deepEqual(
    data.releases.map(({ id, extractor: by, mediaType }) => [id, by, mediaType]),
    [
      ['example-gas-sales-2025-02', 'example', 'application/pdf'],
      ['example-gas-sales-2025-03', 'example', 'application/pdf'],
    ],
  );
  assert.equal(data.site.checkedOn, '2025-05-01');
  // What the site then serves: the figures as files, and the small file of the example.
  const files = publishFiles(siteData(data), { ...publications, 'gas-export-share': publication });
  assert.match(files.get('/data/v1/series/gas-exports.csv') ?? '', /"2025-03","1180","MMSCF"/);
  assert.deepEqual(JSON.parse(files.get('/data/v1/gas-export-share.json') ?? ''), {
    credit: 'Test publisher',
    rule: 'aggregates',
    unit: '%',
    months: [
      ['2025-01', 95.8],
      ['2025-02', 96.7],
      ['2025-03', 95.9],
    ],
  });
  assert.match(
    await readFile(join(folder, 'series/gas-exports.json'), 'utf8'),
    /^ {4}\{ "period": "2025-04", "value": null, "status": "not_yet_published" \}/m,
  );
});
