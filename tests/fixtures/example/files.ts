// Test files in the layout that the example extractor knows, with made-up figures.
import { toPeriod } from '../../../src/shared/periods.ts';
import { makePdf, printTable, type PrintedText } from '../pdf.ts';
import { makeWorkbook, monthCell, type FixtureCell } from '../workbook.ts';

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

/** The same figures as a workbook, by month from January. `months` is what the first column holds. */
export function makeYear(
  figures: readonly (readonly [domestic: number, exports: number])[],
  { year = 2025, months = {} as Record<number, FixtureCell> } = {},
): Buffer {
  const rows = Array.from({ length: 12 }, (_, index): FixtureCell[] => {
    const month = index in months ? months[index] : monthCell(toPeriod(year, index + 1));
    const [domestic, exports] = figures[index] ?? [];
    if (domestic === undefined || exports === undefined) return [month];
    const total = domestic + exports;
    const share = {
      value: exports / total,
      format: '0%',
      formula: `C${index + 3}/D${index + 3}`,
    };
    return [month, domestic, exports, total, share];
  });
  return makeWorkbook([
    { name: 'OLD', hidden: true, rows: [['Do not use']] },
    {
      name: String(year),
      rows: [
        ['GAS SALES (MMSCF)'],
        ['Month', 'Domestic', ' Export', 'Total', '% exported'],
        ...rows,
      ],
    },
  ]);
}
