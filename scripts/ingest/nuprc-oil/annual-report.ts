// Reads the table of reconciled production by month in the annual report of NUPRC.
import { columnsOf, rowsOf, toGrid, type PdfPage, type PdfText } from '../../lib/pdf.ts';
import { daysInMonth, monthNames, toPeriod } from '../../../src/shared/periods.ts';
import {
  compare,
  expectHeadings,
  expectLayout,
  readMonth,
  readNumber,
  type Check,
  type InputFile,
} from '../extractor.ts';

const liquids = ['crude', 'condensate', 'total'] as const;
type Figures = Record<(typeof liquids)[number], number>;

/** A month, or the whole year. */
interface Reconciled {
  period: string;
  days: number;
  barrels: Figures;
  /** Thousand barrels a day. */
  daily: Figures;
}

export interface AnnualReport {
  file: InputFile;
  year: number;
  /** Twelve. */
  months: Reconciled[];
  whole: Reconciled;
}

const headings = [
  'Month',
  'Oil (BBLS)',
  'Condensate (BBLS)',
  'Oil + Condensate (BBLS)',
  'Oil Average (BPD)',
  'Condensate Average (BPD)',
  'Oil + Condensate Average (BPD)',
];

/** A line of the list of tables ends in the number of the page, so it does not match. */
const title = /^Table \d+: (20\d\d) Monthly Reconciled Production$/;
const textOf = (row: readonly PdfText[]) => row.map(({ text }) => text).join(' ');
const findTitle = (page: PdfPage) => rowsOf(page.texts).find((row) => title.test(textOf(row)));

export const isAnnualReport = (pages: readonly PdfPage[]): boolean => pages.some(findTitle);

export function readAnnualReport(file: InputFile, pages: readonly PdfPage[]): AnnualReport {
  const found = pages.filter(findTitle);
  const [page] = found;
  expectLayout(page && found.length === 1, 'the table of reconciled months is there twice');
  const heading = findTitle(page) ?? [];
  const year = Number(title.exec(textOf(heading))?.[1]);
  const below = page.texts.filter(({ y }) => y > (heading[0]?.y ?? 0) + 2);

  const lineOf = (text: string) => {
    const line = below.find((item) => item.text === text)?.y;
    expectLayout(line !== undefined, `the table of reconciled months has no row "${text}"`);
    return line;
  };
  const [first, last] = [lineOf('January') - 2, lineOf('Total') + 2];
  const figures = below.filter(({ y }) => y > first && y < last);
  const columns = columnsOf(figures);
  // The headings take up to three lines.
  const lines = toGrid(
    below.filter(({ y }) => y < first),
    columns,
  );
  expectHeadings(
    columns.map((_, column) => lines.flatMap((line) => line[column] || []).join(' ')),
    headings,
    'the table of reconciled months',
  );

  const rows = toGrid(figures, columns);
  expectLayout(rows.length === 13, `the table has ${rows.length} rows, not 12 months and a total`);
  const [whole, ...months] = [rows.at(-1) ?? [], ...rows.slice(0, -1)].map(
    ([name = '', ...cells], index): Reconciled => {
      if (index)
        expectLayout(readMonth(name) === index, `row ${index} is "${name}", not a month in order`);
      const [crude = 0, condensate = 0, total = 0, ...averages] = cells.map((cell, column) =>
        readNumber(cell, `${headings[column + 1]}, ${name}`),
      );
      const [a = 0, b = 0, c = 0] = averages.map((value) => value / 1000);
      const periods = monthNames.map((_, month) => toPeriod(year, month + 1));
      return {
        period: periods[index - 1] ?? String(year),
        days: (index ? periods.slice(index - 1, index) : periods)
          .map(daysInMonth)
          .reduce((sum, days) => sum + days, 0),
        barrels: { crude, condensate, total },
        daily: { crude: a, condensate: b, total: c },
      };
    },
  );
  return { file, year, months, whole: whole as Reconciled };
}

export function checkAnnualReports(reports: readonly AnnualReport[]): Check[] {
  if (!reports.length) return [];
  const rows = reports.flatMap(({ months, whole }) => [...months, whole]);
  return [
    compare(
      'Reconciled oil and condensate make up the reconciled total',
      rows.map(({ period, barrels: { crude, condensate, total } }) => ({
        at: period,
        found: crude + condensate,
        expected: total,
      })),
      1,
      { unit: 'barrels' },
    ),
    compare(
      'The reconciled months make up the reconciled year',
      reports.flatMap(({ year, months, whole }) =>
        liquids.map((liquid) => ({
          at: `${year} ${liquid}`,
          found: months.reduce((sum, { barrels }) => sum + barrels[liquid], 0),
          expected: whole.barrels[liquid],
        })),
      ),
      // Each of the twelve months is rounded to a barrel.
      6,
      { unit: 'barrels' },
    ),
    compare(
      'Reconciled barrels divided by the days give the reconciled daily average',
      rows.flatMap(({ period, days, barrels, daily }) =>
        liquids.map((liquid) => ({
          at: `${period} ${liquid}`,
          found: barrels[liquid] / days / 1000,
          expected: daily[liquid],
        })),
      ),
      0.0005,
      { unit: 'kb/d' },
    ),
  ];
}
