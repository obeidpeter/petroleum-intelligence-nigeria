// Test files in the layout that the example extractor knows, with made-up figures.
import { makePdf, printTable, type PrintedText } from '../pdf.ts';
import { makeWorkbook, monthCell } from '../workbook.ts';

type Row = readonly string[];

/** A year of gas sales. Each row holds domestic sales, exports and the total, as printed. */
export function makeReport(
  figures: readonly Row[],
  {
    year = 2025,
    headings = ['Month', 'Domestic', 'Export', 'Total'],
    buyers = [['Power', '4']],
  } = {},
): Buffer {
  const names = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
  const rows = names.map((name, index) => [
    name,
    ...(figures[index] ?? headings.slice(1).map(() => '-')),
  ]);
  const watermark: PrintedText = { text: 'DRAFT', x: 60, y: 250, size: 90, angle: 45 };
  return makePdf([
    [
      { text: `GAS SALES ${year} (MMSCF)`, x: 200, y: 40, size: 12, font: 'Helvetica-Bold' },
      watermark,
      ...printTable([headings, ...rows], { x: [40, 120, 200, 280], y: 70 }),
      ...printTable([['Buyers', 'Number'], ...buyers], { x: [40, 200], y: 300 }),
    ],
  ]);
}

/** The same figures as a workbook. */
export const makeYear = (
  months: readonly (readonly [period: string, domestic: number, exports: number])[],
): Buffer =>
  makeWorkbook([
    { name: 'OLD', hidden: true, rows: [['Do not use']] },
    {
      name: '2025',
      rows: [
        ['GAS SALES (MMSCF)'],
        ['Month', 'Domestic', ' Export', 'Total', '% exported'],
        ...months.map(([period, domestic, exports], index) => [
          monthCell(period),
          domestic,
          exports,
          domestic + exports,
          {
            value: exports / (domestic + exports),
            format: '0%',
            formula: `C${index + 3}/D${index + 3}`,
          },
        ]),
      ],
    },
  ]);
