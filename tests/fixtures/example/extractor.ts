// An example of an extractor. A real one is scripts/ingest/<id>/index.ts and imports from
// '../extractor.ts', '../../lib/pdf.ts' and so on.
import {
  compare,
  expectHeadings,
  expectLayout,
  readEach,
  readMonth,
  readNumber,
  type ExtractedDocument,
  type Extractor,
  type InputFile,
} from '../../../scripts/ingest/extractor.ts';
import { readPdf, toGrid } from '../../../scripts/lib/pdf.ts';
import { readWorkbook } from '../../../scripts/lib/workbook.ts';
import { formatPeriod, toPeriod } from '../../../src/shared/periods.ts';

const headings = ['Month', 'Domestic', 'Export', 'Total'];

interface Month {
  period: string;
  /** Undefined when the file prints a dash, because the month is still to come. */
  figures: { domestic: number; exports: number; total: number } | undefined;
}

export default {
  title: 'Example gas sales, monthly PDF, and the yearly workbook to compare it with',

  async read(files) {
    const isPdf = ({ bytes }: InputFile) => bytes.subarray(0, 5).toString() === '%PDF-';
    const reports = await readEach(files.filter(isPdf), readReport);
    const workbooks = await readEach(
      files.filter((file) => !isPdf(file)),
      readYear,
    );
    expectLayout(reports.length, 'none of the files is the monthly PDF');

    const months = reports.flatMap((report) => report.months);
    const published = months.flatMap(({ period, figures }) =>
      figures ? [{ at: period, ...figures }] : [],
    );
    const inWorkbooks = new Map(workbooks.flat());
    return {
      documents: reports.map((report) => report.document),
      checks: [
        compare(
          'Domestic and exports make up the total',
          published.map(({ at, domestic, exports, total }) => ({
            at,
            found: domestic + exports,
            expected: total,
          })),
          0.01,
          { unit: 'MMSCF' },
        ),
        // Without a workbook there is nothing to compare, so the check is left out.
        ...(inWorkbooks.size
          ? [
              compare(
                'The PDF and the workbook give the same total',
                published.flatMap(({ at, total }) => {
                  const expected = inWorkbooks.get(at);
                  return expected === undefined ? [] : [{ at, found: total, expected }];
                }),
                0.005,
                { unit: 'MMSCF' },
              ),
            ]
          : []),
      ],
    };
  },
} satisfies Extractor;

/** The PDF: one table for a year, under a title with the year, and buyers by type below it. */
async function readReport(
  file: InputFile,
): Promise<{ months: Month[]; document: ExtractedDocument }> {
  const [page, ...others] = await readPdf(file.bytes);
  expectLayout(page && !others.length, 'the report should have one page');
  // The watermark is turned. Without this it would join the rows it crosses.
  const texts = page.texts.filter(({ angle }) => angle === 0);

  const title = texts.map(({ text }) => /^GAS SALES (20\d\d) \(MMSCF\)$/.exec(text)).find(Boolean);
  expectLayout(title, 'there is no title "GAS SALES <year> (MMSCF)", so the unit is not certain');
  const year = Number(title[1]);

  const lineOf = (text: string) => {
    const line = texts.find((item) => item.text === text)?.y;
    expectLayout(line !== undefined, `there is no "${text}"`);
    return line;
  };
  const [top, end] = [lineOf('Month'), lineOf('Buyers')];
  const [found = [], ...rows] = toGrid(texts.filter(({ y }) => y >= top && y < end));
  expectHeadings(found, headings, 'the table');
  expectLayout(rows.length === 12, `the table has ${rows.length} months, not 12`);

  const months = rows.map(([name = '', ...cells], index): Month => {
    const month = readMonth(name);
    expectLayout(month === index + 1, `row ${index + 1} of the table is "${name}"`);
    const period = toPeriod(year, month);
    // A dash means that the month is still to come. The publisher never prints it for zero.
    if (cells.every((cell) => cell === '-')) return { period, figures: undefined };
    const [domestic = 0, exports = 0, total = 0] = cells.map((cell, column) =>
      readNumber(cell, `${headings[column + 1]} in ${period}`),
    );
    return { period, figures: { domestic, exports, total } };
  });
  const covered = months.filter(({ figures }) => figures).map(({ period }) => period);
  const [from, to] = [covered[0], covered.at(-1)];
  expectLayout(from && to, 'the table has no figures');

  const [head = [], ...buyers] = toGrid(texts.filter(({ y }) => y >= end));
  expectHeadings(head, ['Buyers', 'Number'], 'the second table');
  return {
    months,
    document: {
      file,
      release: {
        id: `example-gas-sales-${to}`,
        source: 'gas',
        title: `Gas sales, ${formatPeriod(from)} to ${formatPeriod(to)}`,
        covers: { from, to },
      },
      observations: months.flatMap(({ period, figures }) =>
        (['domestic', 'gas-exports', 'gas'] as const).map((series) => {
          if (!figures)
            return { series, period, value: null, status: 'not_yet_published' as const };
          const value = {
            domestic: figures.domestic,
            'gas-exports': figures.exports,
            gas: figures.total,
          };
          // The publisher settles the newest month later.
          const status = period === to ? ('provisional' as const) : ('reported' as const);
          return { series, period, value: value[series], status };
        }),
      ),
      tables: [
        {
          table: 'gas-buyers',
          covers: { from, to },
          rows: buyers.map(([type = '', count = '']) => [type, readNumber(count, type)]),
        },
      ],
    },
  };
}

/**
 * The workbook: one sheet for a year, with the months as dates and empty cells for the months to
 * come. Gives the total of each month.
 */
function readYear({ bytes }: InputFile): [period: string, total: number][] {
  const [sheet, ...others] = readWorkbook(bytes).filter(({ hidden }) => !hidden);
  expectLayout(sheet && !others.length, 'the workbook should show one sheet');
  const start = sheet.rows.findIndex((row) => row[0]?.value === 'Month');
  const [found = [], ...rows] = sheet.rows.slice(start);
  expectHeadings(
    found.map((cell) => String(cell?.value ?? '')),
    [...headings, '% exported'],
    `the sheet "${sheet.name}"`,
  );
  expectLayout(rows.length === 12, `the sheet has ${rows.length} months, not 12`);
  return rows.flatMap(([month, ...figures], index) => {
    // Every row is a month. One that was skipped would drop out of the comparison in silence.
    expectLayout(
      month?.date && Number(month.date.slice(5, 7)) === index + 1,
      `row ${start + index + 2} should start with month ${index + 1}, not "${month?.value ?? ''}"`,
    );
    if (figures.every((cell) => cell === undefined)) return [];
    const [domestic, , total, share] = figures;
    expectLayout(share?.percentage && share.format === '0%', `${share?.at} should be a percentage`);
    expectLayout(
      typeof total?.value === 'number' && typeof domestic?.value === 'number',
      `there is no number in the row of ${month.date}`,
    );
    return [[month.date.slice(0, 7), total.value]];
  });
}
