// Reads the production table of NUPRC: one file for a year, with a row for each terminal and liquid
// and the national figures below them. The terminals are read only to check the national figures and
// to work out shares. No figure of a single terminal goes into data/.
import { rowsOf, toGrid, type PdfPage, type PdfText } from '../../lib/pdf.ts';
import { daysInMonth, formatPeriod, monthNames, toPeriod } from '../../../src/shared/periods.ts';
import {
  compare,
  expectHeadings,
  expectLayout,
  readNumber,
  roundTo,
  type Check,
  type InputFile,
} from '../extractor.ts';

const parts = ['crude', 'blended', 'unblended', 'total'] as const;
type Part = (typeof parts)[number];
type National = Record<Part, number>;

export interface MonthlyTable {
  file: InputFile;
  year: number;
  layout: Layout;
  /** The heading of the table says so. */
  isProvisional: boolean;
  /** Twelve. Undefined for a month without figures. */
  months: (Month | undefined)[];
  terminals: TerminalRow[];
  /** Terminals that print crude oil, condensate and the blend of both. */
  blends: { name: string; crude: Cells; condensate: Cells; total: Cells }[];
}

interface Month {
  period: string;
  days: number;
  /** The national daily averages, in thousand barrels a day. */
  daily: National;
  /** The barrels of the whole month, where the layout has them. */
  barrels?: National;
}

/** A row that counts towards the national figures. */
interface TerminalRow {
  name: string;
  part: Exclude<Part, 'total'>;
  /** In the unit of the layout. */
  cells: Cells;
}

/** Twelve figures. The file does not say what "-" means, so it is no figure and not a zero. */
type Cells = (number | undefined)[];

interface Layout {
  title: RegExp;
  /** The label beside the national barrels of the month. Only the older layout has them. */
  barrels?: string;
  /** The label beside the national daily averages. */
  daily: string;
  /** What makes thousand barrels a day of a daily average, and of a figure of a terminal. */
  perDay: number;
  toDaily: (value: number, days: number) => number;
  /** The unit of the terminals. */
  unit: string;
  /**
   * How far apart sums may be, because every figure is rounded: four national figures, about forty
   * rows, both in thousand barrels a day, and the three figures of a blend in the unit of the rows.
   */
  allowed: { national: number; rows: number; blend: number };
}

/** The label of each layout names its unit, so a table in another unit is not taken for one. */
const layouts: Layout[] = [
  {
    title: /^CRUDE OIL AND CONDENSATE PRODUCTION - (20\d\d)( \(PROVISIONAL\))?$/,
    barrels: 'Total Liquid (Barrels)',
    daily: 'Daily Average of Liquid (Bopd)',
    perDay: 1000,
    toDaily: (barrels, days) => barrels / days / 1000,
    unit: 'barrels',
    allowed: { national: 0.002, rows: 0.001, blend: 1 },
  },
  {
    title:
      /^(20\d\d): DAILY AVERAGE CRUDE OIL AND CONDENSATE PRODUCTION - THOUSAND BARRELS PER DAY( \(PROVISIONAL\))?$/,
    daily: 'Daily Average (Thousand Barrels per day)',
    perDay: 1,
    toDaily: (value) => value,
    unit: 'kb/d',
    allowed: { national: 0.02, rows: 0.05, blend: 0.01 },
  },
];

const headings = ['TERMINAL/STREAM', 'Liquid Type', ...monthNames];
const nationalLiquids = ['Crude Oil', 'Blended Condensate', 'Unblended Condensate', 'Total'];

const textOf = (row: readonly PdfText[]) => row.map(({ text }) => text).join(' ');
/** The large "NUPRC" across each page is turned. It would join the rows that it crosses. */
const withoutWatermark = ({ texts }: PdfPage) => texts.filter(({ angle }) => angle === 0);

/** The line that names the liquids and not yet the year or the unit. */
const findTitle = (page: PdfPage | undefined): string | undefined =>
  rowsOf(page ? withoutWatermark(page) : [])
    .map(textOf)
    .find((line) => line.includes('CRUDE OIL AND CONDENSATE PRODUCTION'));

export const isMonthlyTable = ([page]: readonly PdfPage[]): boolean =>
  findTitle(page) !== undefined;

export function readMonthlyTable(file: InputFile, pages: readonly PdfPage[]): MonthlyTable {
  const title = findTitle(pages[0]) ?? '';
  const layout = layouts.find((item) => item.title.test(title));
  expectLayout(layout, `the title "${title}" is not one that is known, so the unit is not certain`);
  const [, year, provisional] = layout.title.exec(title) ?? [];

  const rows = pages.flatMap((page) => readRows(page, page === pages.at(-1)));
  // The national figures are the last rows, in blocks of four.
  const daily = takeNational(rows, layout.daily);
  const barrels = layout.barrels === undefined ? undefined : takeNational(rows, layout.barrels);
  const { terminals, blends } = groupTerminals(rows);

  const months = monthNames.map((name, index): Month | undefined => {
    const period = toPeriod(Number(year), index + 1);
    // The file prints dashes for a month to come, and some of its cells have zeros in place of dashes.
    // A month in which the whole country produced nothing is not a figure.
    if (
      [...daily, ...(barrels ?? [])].every(({ cells }) => /^(-|0(\.0+)?)$/.test(cells[index] ?? ''))
    ) {
      const other = terminals.find(({ cells }) => cells[index]);
      expectLayout(!other, `${other?.name} has a figure for ${name}, and the country has none`);
      return undefined;
    }
    const read = (block: Row[], label: string): National => {
      const [crude = 0, blended = 0, unblended = 0, total = 0] = block.map(({ liquid, cells }) =>
        readNumber(cells[index] ?? '', `${label}, ${liquid}, ${formatPeriod(period)}`),
      );
      return { crude, blended, unblended, total };
    };
    const { crude, blended, unblended, total } = read(daily, layout.daily);
    const convert = (value: number) => (layout.perDay === 1 ? value : roundTo(value / 1000, 3));
    return {
      period,
      days: daysInMonth(period),
      daily: {
        crude: convert(crude),
        blended: convert(blended),
        unblended: convert(unblended),
        total: convert(total),
      },
      ...(barrels && { barrels: read(barrels, layout.barrels ?? '') }),
    };
  });
  expectLayout(months.some(Boolean), 'no month has a national figure');
  return {
    file,
    year: Number(year),
    layout,
    isProvisional: provisional !== undefined,
    months,
    terminals,
    blends,
  };
}

interface Row {
  /** Empty in a row that shares its name with another. */
  name: string;
  liquid: string;
  /** Twelve texts. */
  cells: string[];
}

/** The rows with figures of one page. */
function readRows(page: PdfPage, isLast: boolean): Row[] {
  const where = `page ${page.number}`;
  const texts = withoutWatermark(page).filter(({ text }) => !/^Page \d+ of \d+$/.test(text));
  const top = texts.find(({ text }) => text === headings[0])?.y;
  expectLayout(top !== undefined, `${where} has no heading "${headings[0]}"`);
  // The remarks stand below the last row. A dash that belongs to nothing stands among them.
  const end = isLast
    ? Math.max(0, ...texts.flatMap(({ text, y }) => (text === 'Total' ? y : [])))
    : page.height;
  expectLayout(end > top, `${where} has no row "Total" below the heading`);
  const [found = [], ...lines] = toGrid(texts.filter(({ y }) => y > top - 2 && y < end + 2));
  expectHeadings(found, headings, where);

  // A name or a liquid that takes two lines starts on a line of its own.
  const rows: Row[] = [];
  let names: string[] = [];
  let liquids: string[] = [];
  for (const [name = '', liquid = '', ...cells] of lines) {
    if (name) names.push(name);
    if (liquid) liquids.push(liquid);
    if (cells.every((cell) => cell === '')) continue;
    rows.push({ name: names.join(' '), liquid: liquids.join(' '), cells });
    names = [];
    liquids = [];
  }
  const rest = [...names, ...liquids].join(' ');
  expectLayout(!rest, `${where}: "${rest}" has no figures`);
  return rows;
}

/** Takes the last four rows off the list. The label stands on any of them. */
function takeNational(rows: Row[], label: string): Row[] {
  const block = rows.splice(-nationalLiquids.length);
  expectHeadings(
    block.map(({ liquid }) => liquid),
    nationalLiquids,
    `the rows of "${label}"`,
  );
  const found = joinNames(block);
  expectHeadings([found], [label], 'the label of the national figures');
  return block;
}

const joinNames = (rows: readonly Row[]) =>
  rows
    .map(({ name }) => name)
    .filter(Boolean)
    .join(' ');

/**
 * Tells the rows of a blend from single rows. The name of a blend stands on any of its three rows.
 * A terminal can have a blend and a row of condensate of its own: these are different liquids.
 */
function groupTerminals(rows: readonly Row[]): Pick<MonthlyTable, 'terminals' | 'blends'> {
  const terminals: TerminalRow[] = [];
  const blends: MonthlyTable['blends'] = [];
  const seen = new Set<string>();
  const add = (name: string, part: TerminalRow['part'], cells: Cells) => {
    const key = `${name}, ${part}`;
    expectLayout(!seen.has(key), `there are two rows for ${key}`);
    seen.add(key);
    terminals.push({ name, part, cells });
  };
  for (let index = 0; index < rows.length;) {
    const [first, second, third] = rows.slice(index, index + 3) as [Row, Row?, Row?];
    const isBlend = third?.liquid === 'Blend Total';
    const group = isBlend && second ? [first, second, third] : [first];
    const name = joinNames(group);
    const place = `row ${index + 1} of the terminals`;
    expectLayout(name, `${place} has no name`);
    const [one = [], two = [], three = []] = group.map(({ liquid, cells }) =>
      cells.map((cell, month) =>
        cell === '-' ? undefined : readNumber(cell, `${name}, ${liquid}, ${monthNames[month]}`),
      ),
    );
    if (isBlend) {
      expectHeadings(
        [first.liquid, second?.liquid],
        ['Crude Oil', 'Condensate'],
        `the ${name} blend`,
      );
      add(name, 'crude', one);
      add(name, 'blended', two);
      blends.push({ name, crude: one, condensate: two, total: three });
    } else {
      const part = { 'Crude Oil': 'crude', Condensate: 'unblended' }[first.liquid];
      expectLayout(part, `${place}, ${name}, is "${first.liquid}"`);
      add(name, part as TerminalRow['part'], one);
    }
    index += group.length;
  }
  return { terminals, blends };
}

/** Compares the figures of the tables with each other. The layouts differ in what is allowed. */
export function checkMonthlyTables(tables: readonly MonthlyTable[]): Check[] {
  return layouts.flatMap((layout) => {
    const own = tables.filter((table) => table.layout === layout);
    if (!own.length) return [];
    const { national, rows, blend } = layout.allowed;
    const inEachMonth = <Item>(
      give: (table: MonthlyTable, month: Month, index: number) => Item[],
    ) =>
      own.flatMap((table) =>
        table.months.flatMap((month, index) => (month ? give(table, month, index) : [])),
      );
    const name = (text: string) => `${text}, terminals in ${layout.unit}`;
    return [
      compare(
        name('National crude oil and condensate make up the total'),
        inEachMonth((_, { period, daily: { crude, blended, unblended, total } }) => [
          { at: period, found: crude + blended + unblended, expected: total },
        ]),
        national,
        { unit: 'kb/d' },
      ),
      compare(
        name('The rows of the terminals make up the national figures'),
        inEachMonth(({ terminals }, { period, days, daily }, index) =>
          parts.map((part) => ({
            at: `${period} ${part}`,
            found: terminals
              .filter((row) => part === 'total' || row.part === part)
              .reduce((sum, { cells }) => sum + layout.toDaily(cells[index] ?? 0, days), 0),
            expected: daily[part],
          })),
        ),
        rows,
        { unit: 'kb/d' },
      ),
      compare(
        name('Crude oil and condensate make up each blend'),
        inEachMonth(({ blends }, { period }, index) =>
          blends.map(({ name: terminal, crude, condensate, total }) => ({
            at: `${period} ${terminal}`,
            found: (crude[index] ?? 0) + (condensate[index] ?? 0),
            expected: total[index] ?? 0,
          })),
        ),
        blend,
        { unit: layout.unit },
      ),
      // Without the barrels of the month there is nothing to divide.
      ...(layout.barrels === undefined
        ? []
        : [
            compare(
              'National barrels divided by the days of the month give the daily average',
              inEachMonth((_, { period, days, daily, barrels }) =>
                parts.map((part) => ({
                  at: `${period} ${part}`,
                  found: (barrels?.[part] ?? 0) / days / 1000,
                  expected: daily[part],
                })),
              ),
              0.0005,
              { unit: 'kb/d' },
            ),
          ]),
    ];
  });
}

/** How many of the largest terminals are added up. A share of fewer would come close to naming one. */
const largest = 5;

/**
 * The share of the national crude oil that came from the five largest terminals together, in
 * percent. The five are those of the whole year, and condensate is not counted.
 */
export function shareOfLargest({ layout, months, terminals }: MonthlyTable): number {
  const published = months.flatMap((month, index) => (month ? [{ ...month, index }] : []));
  const volume = (give: (month: Month & { index: number }) => number) =>
    published.reduce((sum, month) => sum + give(month) * month.days, 0);
  const byTerminal = terminals
    .filter(({ part }) => part === 'crude')
    .map(({ cells }) => volume(({ index, days }) => layout.toDaily(cells[index] ?? 0, days)))
    .toSorted((a, b) => b - a);
  expectLayout(byTerminal.length > largest, `the table has only ${byTerminal.length} terminals`);
  const sum = byTerminal.slice(0, largest).reduce((a, b) => a + b, 0);
  return roundTo((sum / volume(({ daily }) => daily.crude)) * 100, 1);
}
