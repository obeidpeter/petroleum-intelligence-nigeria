// Test files in the layout of NUPRC's production tables and annual report. Every name and every
// figure is made up.
import { daysInMonth, monthNames, toPeriod } from '../../../src/shared/periods.ts';
import { makePdf, printTable, type PrintedText } from '../../fixtures/pdf.ts';

/** The cells of one printed line. */
type Line = string[];

interface TableOptions {
  year?: number;
  /** How many months have figures. The others have dashes. */
  published?: number;
  title?: string;
  /** Changes the printed lines, to make a file that is wrong or that is laid out in another way. */
  edit?: (lines: Line[]) => void;
}

/** A row for each terminal and liquid. A figure is multiplied by 1.01 in January, 1.02 in February. */
const terminals: [name: string, liquid: string, figure: number][] = [
  // The name of a blend stands in the middle of its three rows, or beside another one.
  ['', 'Crude Oil', 210],
  ['ALDER', 'Condensate', 12],
  ['', 'Blend Total', 222],
  ['BIRCH (Main Terminal)', 'Crude Oil', 90],
  ['', 'Condensate', 0],
  ['', 'Blend Total', 90],
  ['CEDAR (Ex Old Terminal)', 'Crude Oil', 70],
  ['DAMSON', 'Crude Oil', 60],
  ['ELDER', 'Crude Oil', 50],
  ['FIR', 'Crude Oil', 40],
  ['GORSE', 'Crude Oil', 0],
  ['HAZEL', 'Condensate', 80],
  // The same terminal again: this condensate is not blended with its crude oil.
  ['BIRCH (Main Terminal)', 'Condensate', 5],
];
/** What the rows above add up to. */
export const national = { crude: 520, blended: 12, unblended: 85, total: 617 };

const blank = monthNames.map(() => '');
const inMonths = (published: number, print: (month: number) => string) =>
  monthNames.map((_, index) => (index < published ? print(index + 1) : '-'));
const whole = (value: number) => value.toLocaleString('en', { maximumFractionDigits: 0 });
const decimals = (value: number) =>
  value.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type Print = (figure: number, month: number) => string;

const printTerminals = (published: number, print: Print): Line[] =>
  terminals.flatMap(([name, liquid, figure]) => {
    // A terminal without output has a dash, and sometimes a zero.
    const cells = inMonths(published, (month) => (figure ? print(figure, month) : '-'));
    // A long name takes two lines, and the figures stand beside the second one.
    const [, start, end] = /^(CEDAR .+) (\S+)$/.exec(name) ?? [];
    return start && end
      ? [
          [start, '', ...blank],
          [end, liquid, ...cells],
        ]
      : [[name, liquid, ...cells]];
  });

/** The four national figures. Their label takes two lines, somewhere beside them. */
function printNational([start, end]: [string, string], published: number, print: Print): Line[] {
  const cells = (figure: number) => inMonths(published, (month) => print(figure, month));
  return [
    ['', 'Crude Oil', ...cells(national.crude)],
    ['', 'Blended', ...blank],
    [start, 'Condensate', ...cells(national.blended)],
    [end, 'Unblended', ...blank],
    ['', 'Condensate', ...cells(national.unblended)],
    ['', 'Total', ...cells(national.total)],
  ];
}

/** One more than the real files have, for a test. */
const columns = [30, 136, ...Array.from({ length: 13 }, (_, index) => 200 + index * 48)];
const watermark: PrintedText = { text: 'NUPRC', x: 300, y: 380, size: 90, angle: 45 };

function printPages(title: string, lines: Line[], edit: TableOptions['edit']): Buffer {
  const months = monthNames.map((name) => name.toUpperCase());
  const pages = [lines.slice(0, 8), lines.slice(8)].map((part) => [
    ['TERMINAL/STREAM', 'Liquid Type', ...months],
    ...part,
  ]);
  pages.forEach((page) => edit?.(page));
  const [first = [], second = []] = pages;
  const look = { x: columns, size: 6.5, lineHeight: 11 };
  return makePdf([
    [
      { text: title, x: 100, y: 60, size: 9, font: 'Helvetica-Bold' },
      watermark,
      ...printTable(first, { ...look, y: 80 }),
    ],
    [
      watermark,
      ...printTable(second, { ...look, y: 60 }),
      { text: 'Remarks on the last month:', x: 40, y: 440, size: 8 },
      { text: '1. The average was 95% of a quota of 1.5 million barrels', x: 40, y: 454, size: 8 },
      // The real files have a dash here that belongs to nothing.
      { text: '-', x: 660, y: 454, size: 8 },
      { text: 'Page 2 of 2', x: 380, y: 580, size: 6 },
    ],
  ]);
}

/** The table for 2024 and 2025: terminals in barrels a month, and national figures in two units. */
export function makeBarrels({
  year = 2024,
  published = 12,
  title = `CRUDE OIL AND CONDENSATE PRODUCTION - ${year}`,
  edit,
}: TableOptions = {}): Buffer {
  const barrels = (figure: number, month: number) => figure * (100 + month) * 300;
  const inMonth: Print = (figure, month) => whole(barrels(figure, month));
  const inDay: Print = (figure, month) =>
    whole(barrels(figure, month) / daysInMonth(toPeriod(year, month)));
  return printPages(
    title,
    [
      ...printTerminals(published, inMonth),
      ...printNational(['Total Liquid', '(Barrels)'], published, inMonth),
      ...printNational(['Daily Average of Liquid', '(Bopd)'], published, inDay),
    ],
    edit,
  );
}

/** The table since 2026: every figure in thousand barrels a day. */
export function makeDaily({
  year = 2026,
  published = 11,
  title = `${year}: DAILY AVERAGE CRUDE OIL AND CONDENSATE PRODUCTION - THOUSAND BARRELS PER DAY (PROVISIONAL)`,
  edit,
}: TableOptions = {}): Buffer {
  const print: Print = (figure, month) => decimals((figure * (100 + month)) / 100);
  return printPages(
    title,
    [
      ...printTerminals(published, print),
      ...printNational(['Daily Average', '(Thousand Barrels per day)'], published, print),
    ],
    edit,
  );
}

/**
 * The annual report: a list of tables, and the table of reconciled months among other text. In a
 * month there are 100 more barrels of crude oil for each day of the year so far, and a tenth of
 * that of condensate.
 */
export function makeReport({
  year = 2025,
  edit,
}: Pick<TableOptions, 'year' | 'edit'> = {}): Buffer {
  const title = `Table 13: ${year} Monthly Reconciled Production`;
  const row = (name: string, days: number, crude: number): Line => {
    const condensate = crude / 10;
    const volumes = [crude, condensate, crude + condensate];
    return [name, ...volumes.map(whole), ...volumes.map((volume) => whole(volume / days))];
  };
  const days = monthNames.map((_, index) => daysInMonth(toPeriod(year, index + 1)));
  const crude = days.map((count, index) => count * (15000 + index * 10) * 100);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const lines = [
    ['', '', '', '', '', '', 'Oil +'],
    ['', '', '', 'Oil +', 'Oil', 'Condensate', 'Condensate'],
    ['', '', 'Condensate', 'Condensate', 'Average', 'Average', 'Average'],
    ['Month', 'Oil (BBLS)', '(BBLS)', '(BBLS)', '(BPD)', '(BPD)', '(BPD)'],
    ...monthNames.map((name, index) => row(name, days[index] ?? 0, crude[index] ?? 0)),
    row('Total', sum(days), sum(crude)),
  ];
  edit?.(lines);
  return makePdf([
    [{ text: `${title} ........ 2`, x: 60, y: 80 }],
    [
      { text: title, x: 60, y: 60 },
      ...printTable(lines, { x: [60, 130, 210, 290, 370, 450, 530], y: 80 }),
      { text: `${year} Oil Average Trend (BPD)`, x: 200, y: 420 },
      { text: '1,600,000', x: 95, y: 440 },
    ],
  ]);
}
