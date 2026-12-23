// Reads NUPRC's gas production status reports: a workbook for each year from 2021 to 2024, and a PDF
// for each year from 2025. docs/refresh/nuprc-gas.md describes the files and what is odd in them.
import { formatPeriod, formatPeriods, monthNames, toPeriod } from '../../../src/shared/periods.ts';
import { readPdf, columnsOf, rowsOf, toGrid, type PdfText } from '../../lib/pdf.ts';
import { readWorkbook, type Cell } from '../../lib/workbook.ts';
import {
  compare,
  expectHeadings,
  expectLayout,
  LayoutError,
  readEach,
  readMonth,
  readNumber,
  roundTo,
  type Check,
  type ExtractedDocument,
  type ExtractedObservation,
  type Extractor,
  type InputFile,
  type Pair,
} from '../extractor.ts';

// ---------- The table ----------

/** The volumes, by the name of their file in data/series/. */
const volumes = {
  'gas-associated': 'AG PRODUCTION (MMSCF)',
  'gas-nonassociated': 'NAG PRODUCTION (MMSCF)',
  gas: 'TOTAL GAS PRODUCTION (MMSCF)',
  'gas-field-use': 'FIELD USE (MMSCF)',
  domestic: 'DOMESTIC SALES (MMSCF)',
  'gas-exports': 'EXPORT SALES (MMSCF)',
  'gas-utilised': 'TOTAL GAS UTILISED (MMSCF)',
  'gas-flared': 'TOTAL GAS FLARED (MMSCF)',
  'gas-shrinkage': 'GAS SHRINKAGE',
} as const;
/** The shares are not loaded, because they follow from the volumes. They confirm the volumes. */
const shares = { 'share utilised': '% UTILIZED', 'share flared': '% FLARED' } as const;

type Volume = keyof typeof volumes;
type Column = Volume | keyof typeof shares;
/** The columns after the month, from left to right, in every file so far. */
const columns = [
  'gas-associated',
  'gas-nonassociated',
  'gas',
  'gas-field-use',
  'domestic',
  'gas-exports',
  'gas-utilised',
  'share utilised',
  'gas-flared',
  'share flared',
  'gas-shrinkage',
] as const satisfies Column[];
const volumeColumns = columns.filter((column): column is Volume => column in volumes);
const headingOf: Record<Column, string> = { ...volumes, ...shares };
const headings = ['MONTHS', ...columns.map((column) => headingOf[column])];

/** Volumes in MMSCF and shares in percent. */
type Figures = Record<Column, number>;

interface Report {
  file: InputFile;
  kind: 'workbook' | 'PDF';
  /** Undefined when the file prints no year. */
  year: number | undefined;
  /** The published months, from January. The months after them are still to come. */
  months: Figures[];
  /** The total row. A share that the file could not calculate is absent. */
  total: Partial<Figures>;
  /** The months that the note calls provisional: 10 for October. */
  provisional: number[];
  /** How many decimals a PDF prints in each cell. */
  digits: Record<Column, number>[];
  releaseNotes: string[];
}

export default {
  title: 'NUPRC gas production status report, yearly workbook or PDF',

  async read(files) {
    const reports = await readEach(files, (file) =>
      file.bytes.subarray(0, 5).toString('latin1') === '%PDF-' ? readReport(file) : readYear(file),
    );
    const workbooks = reports.filter(({ kind }) => kind === 'workbook');
    const main: Dated[] = [];
    const confirmed: Check[] = [];
    for (const report of reports) {
      const workbook = report.kind === 'PDF' ? findWorkbook(report, workbooks) : undefined;
      if (workbook) confirmed.push(compareWith(workbook, report));
      else if (isDated(report)) main.push(report);
      else
        throw new LayoutError(
          `${report.file.name}: prints no year, so it cannot be loaded. It can only confirm the workbook of its year, given together with it`,
        );
    }
    return { documents: main.map(toDocument), checks: [...checkFigures(main), ...confirmed] };
  },
} satisfies Extractor;

type Dated = Report & { year: number };
const isDated = (report: Report): report is Dated => report.year !== undefined;

// ---------- The files ----------

/** One sheet, named after the year. The table may start in any row and column. */
function readYear(file: InputFile): Report {
  const [sheet, ...others] = readWorkbook(file.bytes).filter(({ hidden }) => !hidden);
  expectLayout(sheet && !others.length, 'the workbook should show one sheet');
  expectLayout(
    /^20\d\d$/.test(sheet.name.trim()),
    `the sheet is named "${sheet.name}", not after a year`,
  );
  const year = Number(sheet.name);

  const textOf = (cell: Cell | undefined) => String(cell?.value ?? '').trim();
  const isEmpty = (row: (Cell | undefined)[]) => row.every((cell) => cell === undefined);
  const top = sheet.rows.findIndex((row) => row.some((cell) => textOf(cell) === 'MONTHS'));
  expectLayout(top >= 0, 'there is no heading "MONTHS"');
  const [head = [], ...rest] = sheet.rows.slice(top);
  const left = head.findIndex((cell) => cell !== undefined);
  expectHeadings(head.slice(left).map(textOf), headings, `the sheet "${sheet.name}"`);

  const above = sheet.rows.slice(0, top).flat().map(textOf).join(' ');
  const printed = yearsIn(above);
  expectLayout(
    printed.every((item) => item === year),
    `the sheet is named ${year}, and its title says ${printed.join(' and ')}`,
  );

  const rows = rest.slice(0, 13).map((row) => ({
    name: textOf(row[left]),
    cells: columns.map((column, index): Printed => {
      const cell = row[left + 1 + index];
      if (!cell || cell.value === '-') return undefined;
      const where = `${headingOf[column]} in ${cell.at}`;
      const isShare = column in shares;
      if (isShare && cell.error) return undefined;
      expectLayout(typeof cell.value === 'number', `${where}: "${cell.value}" is not a number`);
      expectLayout(
        Boolean(cell.percentage) === isShare,
        `${where} should ${isShare ? '' : 'not '}be a percentage`,
      );
      return { value: isShare ? cell.value * 100 : cell.value, digits: 0 };
    }),
  }));
  const below = rest.slice(13).filter((row) => !isEmpty(row));
  for (const cell of below.flat())
    expectLayout(
      cell === undefined || typeof cell.value === 'string',
      `there is a figure under the table, in ${cell?.at}`,
    );
  return {
    file,
    kind: 'workbook',
    year,
    ...readTable(rows, year),
    provisional: readNotes(below.flat().filter(Boolean).map(textOf).join(' ')),
    releaseNotes: printed.length
      ? []
      : ['The year is the name of the worksheet. The table itself prints none.'],
  };
}

/** One page. The headings run over two to five lines, and break in other places each year. */
async function readReport(file: InputFile): Promise<Report> {
  const [page, ...others] = await readPdf(file.bytes);
  expectLayout(page && !others.length, 'the report should have one page');
  // The watermark of 2025 is turned. Without this it would join the rows that it crosses.
  const upright = page.texts.filter(({ angle }) => angle === 0);
  const isTitle = ({ text }: PdfText) => /^GAS PRODUCTION STATUS REPORT/i.test(text);
  const title = upright.filter(isTitle);
  const texts = upright.filter((text) => !isTitle(text));

  const lineOf = (name: string) => {
    const line = texts.find(({ text }) => text.toUpperCase() === name)?.y;
    expectLayout(
      line !== undefined,
      `the table has no row "${name}"; NUPRC’s tables go from JANUARY to DECEMBER and end with a TOTAL`,
    );
    return line;
  };
  const first = lineOf('JANUARY');
  const last = lineOf('TOTAL');
  const table = texts.filter(({ y, size }) => y <= last + size / 2);
  const notes = rowsOf(texts.filter((text) => !table.includes(text)))
    .flat()
    .map(({ text }) => text)
    .join(' ');
  const years = [...new Set(yearsIn([...title.map(({ text }) => text), notes].join(' ')))];
  expectLayout(years.length < 2, `the title and the note name two years, ${years.join(' and ')}`);

  // Some headings stand beside their figures and not above them, so both make the columns.
  const spans = columnsOf(table);
  const isAbove = ({ y, size }: PdfText) => y < first - size / 2;
  const above = toGrid(table.filter(isAbove), spans);
  expectHeadings(
    spans.map((_, column) => above.map((row) => row[column]).join(' ')),
    headings,
    'the table',
  );

  const grid = toGrid(
    table.filter((text) => !isAbove(text)),
    spans,
  );
  const rows = grid.map(([name = '', ...cells]) => ({
    name,
    cells: columns.map((column, index): Printed => {
      const text = cells[index] ?? '';
      const isShare = column in shares;
      if (!text || text === '-' || (isShare && text === '#DIV/0!')) return undefined;
      const where = `${headingOf[column]} in ${name}`;
      const value = readNumber(text, where);
      expectLayout(
        text.includes('%') === isShare,
        `${where}: "${text}" should ${isShare ? '' : 'not '}be a percentage`,
      );
      return { value, digits: /\.(\d+)/.exec(text)?.[1]?.length ?? 0 };
    }),
  }));
  return {
    file,
    kind: 'PDF',
    year: years[0],
    ...readTable(rows, years[0]),
    provisional: readNotes(notes),
    releaseNotes: [],
  };
}

const yearsIn = (text: string) => [...text.matchAll(/\b20\d\d\b/g)].map(([year]) => Number(year));

/** A cell with a figure. Undefined stands for an empty cell, a dash and a share of nothing. */
type Printed = { value: number; digits: number } | undefined;

/** The rows from January to December and the total. */
function readTable(
  rows: { name: string; cells: Printed[] }[],
  year: number | undefined,
): Pick<Report, 'months' | 'total' | 'digits'> {
  const names = [...monthNames, 'TOTAL'].map((name) => name.toUpperCase());
  names.forEach((name, index) => {
    const found = rows[index]?.name ?? '';
    const isRight =
      name === 'TOTAL' ? found.toUpperCase() === name : readMonth(found) === index + 1;
    expectLayout(isRight, `row ${index + 1} of the table is "${found}", not ${name}`);
  });
  expectLayout(rows.length === names.length, `the table goes on after the row TOTAL`);

  const toRecord = <Value>(cells: Printed[], pick: (cell: NonNullable<Printed>) => Value) =>
    Object.fromEntries(
      columns.flatMap((column, index) => {
        const cell = cells[index];
        return cell ? [[column, pick(cell)]] : [];
      }),
    ) as Record<Column, Value>;
  const published = rows.slice(0, 12).filter(({ cells }) => cells.some(Boolean));
  expectLayout(published.length, 'the table has no figures');
  published.forEach(({ name, cells }, index) => {
    const where = `${monthNames[index]}${year ? ` ${year}` : ''}`;
    // A gap could be a month that was skipped or one that moved, and only a person can tell.
    expectLayout(
      readMonth(name) === index + 1,
      `there are figures for ${name} and none for ${where}`,
    );
    columns.forEach((column, at) => {
      const value = cells[at]?.value;
      expectLayout(value !== undefined, `there is no ${headingOf[column]} for ${where}`);
      if (column !== 'gas-shrinkage')
        expectLayout(value > 0, `${headingOf[column]} is ${value} in ${where}`);
    });
  });
  return {
    months: published.map(({ cells }) => toRecord(cells, ({ value }) => value)),
    digits: published.map(({ cells }) => toRecord(cells, ({ digits }) => digits)),
    total: toRecord(rows[12]?.cells ?? [], ({ value }) => value),
  };
}

/**
 * The months that a note calls provisional: "October, November & December data are "Provisional""
 * or "April to June data may change". A note with another message is an error, because it could
 * change what the figures mean.
 */
function readNotes(notes: string): number[] {
  const [, before] = /^(.*?)(?:provisional|\bmay change\b)/i.exec(notes) ?? [];
  if (before === undefined) {
    expectLayout(
      /^(Note:\s*All volumes are in MMSCF)?\.?$/i.test(notes.trim()),
      `the note under the table is new: "${notes}"`,
    );
    return [];
  }
  const named = [...before.matchAll(new RegExp(`\\b(${monthNames.join('|')})\\b`, 'gi'))];
  const months = named.flatMap(({ 0: name, index }, position): number[] => {
    const month = readMonth(name) as number;
    const next = named[position + 1];
    const between = before.slice(index + name.length, next?.index);
    if (!next || !/^\s*(to|-|–)\s*$/i.test(between)) return [month];
    const count = (readMonth(next[0]) as number) - month;
    return Array.from({ length: Math.max(1, count) }, (_, step) => month + step);
  });
  expectLayout(months.length, `the note names no month that is provisional: "${notes}"`);
  return months;
}

// ---------- What is loaded ----------

/** From here on, NUPRC's monthly file is a source of its own in data/sources/. */
const firstMonthlyYear = 2026;

function toDocument(report: Dated): ExtractedDocument {
  const { file, year, months } = report;
  const published = months.map((_, index) => toPeriod(year, index + 1));
  const [from, to] = [published[0] as string, published.at(-1) as string];
  const provisional = report.provisional.map((month) => toPeriod(year, month));
  for (const period of provisional)
    if (period > to)
      throw new LayoutError(
        `${file.name}: the note calls ${formatPeriod(period)} provisional, and it has no figures`,
      );
  const notes = [
    ...report.releaseNotes,
    ...(provisional.length ? [`Provisional: ${formatPeriods(provisional)}.`] : []),
  ];
  return {
    file,
    release: {
      id: `nuprc-gas-${to.endsWith('-12') ? year : to}`,
      source: year < firstMonthlyYear ? 'nuprc-gas-production-status' : 'gas',
      title: `NUPRC gas production, ${formatPeriods(published)}`,
      covers: { from, to },
      ...(notes.length ? { notes: notes.join(' ') } : {}),
    },
    observations: monthNames.flatMap((_, index) =>
      volumeColumns.map((series): ExtractedObservation => {
        const period = toPeriod(year, index + 1);
        const figures = months[index];
        if (!figures) return { series, period, value: null, status: 'not_yet_published' };
        const isProvisional = provisional.includes(period);
        const value = stored(figures[series]);
        const status = isProvisional ? 'provisional' : 'reported';
        return series === 'gas-shrinkage' && value < smallestShrinkage
          ? withoutShrinkage(file, period, value, isProvisional)
          : { series, period, value, status };
      }),
    ),
  };
}

/** NUPRC prints two decimals since 2024. The workbooks hold more, which its tables do not show. */
const stored = (value: number) => roundTo(value, 2) || 0;

/**
 * In some provisional months NUPRC prints next to nothing for shrinkage, which it works out as what
 * is left of the production. Less than this is no figure. The smallest real one so far is 10.14.
 */
const smallestShrinkage = 1;

function withoutShrinkage(
  file: InputFile,
  period: string,
  value: number,
  isProvisional: boolean,
): ExtractedObservation {
  if (!isProvisional || value <= -smallestShrinkage)
    throw new LayoutError(
      `${file.name}: shrinkage is ${value} in ${period}, ${isProvisional ? 'which is less than nothing' : 'and the note does not call the month provisional'}`,
    );
  const printed = value === 0 ? 'zero' : `almost zero (${value} MMSCF)`;
  return {
    series: 'gas-shrinkage',
    period,
    value: null,
    status: 'missing',
    note: `NUPRC’s table shows ${printed} for shrinkage in this provisional month, so no figure is given.`,
  };
}

// ---------- What is compared ----------

/** Months in which the figures of the publisher do not add up. data/balances/ has them too. */
const typeFaults = {
  '2024-10': 'The total was typed in.',
  '2024-11': 'The total was typed in.',
};
const balanceFaults = Object.fromEntries(
  ['2023-02', '2023-03', '2023-04', '2023-05', '2023-06', '2023-11'].map((period) => [
    period,
    'The uses come to more than the production.',
  ]),
);
/** Up to four figures with two decimals each. */
const rounding = 0.02;

function checkFigures(reports: readonly Dated[]): Check[] {
  const months = reports.flatMap(({ year, months: all }) =>
    all.map((figures, index) => ({ at: toPeriod(year, index + 1), figures })),
  );
  const sum = (name: string, parts: Volume[], total: Volume, faults = {}) => {
    const pairs = months.map(({ at, figures }): Pair => ({
      at,
      found: parts.reduce((all, part) => all + stored(figures[part]), 0),
      expected: stored(figures[total]),
    }));
    // A fault of a year that is not in this run says nothing about these files.
    const except = Object.fromEntries(
      Object.entries<string>(faults).filter(([period]) => pairs.some(({ at }) => at === period)),
    );
    return compare(name, pairs, rounding, { unit: 'MMSCF', except });
  };
  const share = (column: keyof typeof shares, part: Volume, allowed: number) =>
    compare(
      `The printed ${column} follows from the volumes`,
      months.map(({ at, figures }) => ({
        at,
        found: figures[column],
        expected: (figures[part] / figures.gas) * 100,
      })),
      allowed,
      { unit: 'percentage points' },
    );
  if (!months.length) return [];
  return [
    sum(
      'Associated and non-associated gas make up the production',
      ['gas-associated', 'gas-nonassociated'],
      'gas',
      typeFaults,
    ),
    sum(
      'Field use, domestic sales and exports make up the gas utilised',
      ['gas-field-use', 'domestic', 'gas-exports'],
      'gas-utilised',
    ),
    sum(
      'Gas utilised, flared and shrinkage make up the production',
      ['gas-utilised', 'gas-flared', 'gas-shrinkage'],
      'gas',
      balanceFaults,
    ),
    // One decimal and two decimals, as the PDFs print them.
    share('share utilised', 'gas-utilised', 0.051),
    share('share flared', 'gas-flared', 0.0051),
    compare(
      'The months add up to the total row',
      reports.flatMap(({ year, months: all, total }) =>
        volumeColumns.map((column) => {
          const expected = total[column];
          if (expected === undefined)
            throw new LayoutError(`the total row of ${year} has no ${headingOf[column]}`);
          const found = all.reduce((result, figures) => result + figures[column], 0);
          return { at: `${column} ${year}`, found, expected };
        }),
      ),
      // The PDFs print whole totals of months with two decimals.
      0.6,
      { unit: 'MMSCF' },
    ),
  ];
}

/** What a PDF would print for a figure of the workbook. */
function pairsWith(workbook: Report, { months, digits }: Report): Pair[] {
  return months.flatMap((figures, index) =>
    columns.map((column) => ({
      at: `${column} ${toPeriod(workbook.year as number, index + 1)}`,
      found: figures[column],
      expected: roundTo(workbook.months[index]?.[column] ?? NaN, digits[index]?.[column] ?? 0),
    })),
  );
}

/**
 * The workbook that a PDF repeats. The PDFs of 2021 and 2023 print no year, and NUPRC lists one
 * under the wrong year, so an undated PDF is told by its figures.
 */
function findWorkbook(report: Report, workbooks: readonly Report[]): Report | undefined {
  if (isDated(report)) return workbooks.find(({ year }) => year === report.year);
  return workbooks.find((workbook) => {
    const pairs = pairsWith(workbook, report);
    return pairs.filter(({ found, expected }) => found === expected).length > pairs.length * 0.9;
  });
}

const compareWith = (workbook: Report, report: Report): Check =>
  compare(
    `${report.file.name} repeats the workbook of ${workbook.year}`,
    pairsWith(workbook, report),
    0,
    { unit: 'MMSCF or percentage points' },
  );
