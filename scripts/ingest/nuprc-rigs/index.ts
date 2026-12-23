// NUPRC rig disposition statistics: how many rigs are active, on standby, stacked and moving, by
// month. The figures come from the workbook. The PDF of the same table confirms them.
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
  type Pair,
} from '../extractor.ts';
import { columnsOf, readPdf, toGrid } from '../../lib/pdf.ts';
import { readWorkbook, type Cell } from '../../lib/workbook.ts';
import { addMonths, formatPeriod, toPeriod } from '../../../src/shared/periods.ts';

/** The last three count vessels and barges, which the site does not show. */
const headings = [
  'Active',
  'Standby',
  'Stacked',
  'Rig Move',
  'Total',
  'Active',
  'Non-Active',
  'Total',
];
/** The series of the first five columns. */
const series = ['rigs-active', 'rigs-standby', 'rigs-stacked', 'rigs-moving', 'rigs-total'];

interface Month {
  period: string;
  /** One for each heading. Undefined when the file has a zero in every column. */
  counts: readonly number[] | undefined;
}

export default {
  title: 'NUPRC rig counts, yearly statistics workbook, and its PDF to compare with',

  async read(files) {
    const isPdf = ({ bytes }: InputFile) => bytes.subarray(0, 5).toString() === '%PDF-';
    const workbooks = await readEach(
      files.filter((file) => !isPdf(file)),
      (file) => describe(file, readStatistics(file)),
    );
    const copies = await readEach(files.filter(isPdf), readCopy);
    expectLayout(workbooks.length, 'none of the files is the workbook with the statistics');

    const months = workbooks.flatMap((workbook) => workbook.months);
    const published = months.flatMap(({ period, counts }) => (counts ? [{ period, counts }] : []));
    const sums = (parts: number[], total: number): Pair[] =>
      published.map(({ period, counts }) => ({
        at: period,
        found: parts.reduce((sum, column) => sum + (counts[column] ?? NaN), 0),
        expected: counts[total] ?? NaN,
      }));
    return {
      documents: workbooks.map(({ document }) => document),
      checks: [
        compare(
          'Active, standby, stacked and moving rigs make up the total',
          sums([0, 1, 2, 3], 4),
          0,
          {
            unit: 'rigs',
          },
        ),
        // Shows that no column was read as another one.
        compare('Active and other vessels make up their total', sums([5, 6], 7), 0, {
          unit: 'vessels',
        }),
        // Without a PDF there is nothing to compare, so the check is left out.
        ...(copies.length
          ? [
              compare(
                'The workbook and the PDF give the same counts',
                copies.flat().flatMap((copy) => pairUp(copy, months)),
                0,
                { unit: 'rigs or vessels' },
              ),
            ]
          : []),
      ],
    };
  },
} satisfies Extractor;

/** Each count of a month in the PDF with the one in the workbook. */
function pairUp({ period, counts }: Month, months: readonly Month[]): Pair[] {
  const own = months.find((month) => month.period === period);
  expectLayout(own, `the PDF has ${formatPeriod(period)}, and no workbook with it was given`);
  return headings.map((heading, column) => ({
    at: `${period}, ${column < series.length ? 'rigs' : 'vessels'}, ${heading}`,
    found: own.counts?.[column] ?? 0,
    expected: counts?.[column] ?? 0,
  }));
}

function describe(
  file: InputFile,
  months: Month[],
): { months: Month[]; document: ExtractedDocument } {
  const covered = months.filter(({ counts }) => counts).map(({ period }) => period);
  const [from, to] = [covered[0], covered.at(-1)];
  expectLayout(from && to, 'no month has a count');
  return {
    months,
    document: {
      file,
      release: {
        id: `nuprc-rigs-${to}`,
        source: 'nuprc-rig-disposition',
        title: `NUPRC rig disposition statistics, ${formatPeriod(from)} to ${formatPeriod(to)}`,
        covers: { from, to },
      },
      observations: months.flatMap(({ period, counts }) =>
        series.map((id, column) =>
          counts
            ? { series: id, period, value: counts[column] as number, status: 'reported' as const }
            : {
                series: id,
                period,
                value: null,
                status: 'not_yet_published' as const,
                note: 'NUPRC prints a zero in every column for this month, so there is no count yet.',
              },
        ),
      ),
    },
  };
}

// ---------- The workbook ----------

/** One sheet with a line for each month from January, under two lines of headings. */
function readStatistics({ bytes }: InputFile): Month[] {
  const [sheet, ...others] = readWorkbook(bytes).filter(({ hidden }) => !hidden);
  expectLayout(sheet && !others.length, 'the workbook should show one sheet');
  const textOf = (cell: Cell | undefined) => String(cell?.value ?? '').trim();

  const start = sheet.rows.findIndex((row) => textOf(row[0]) === 'Month');
  expectLayout(start >= 0, 'there is no heading "Month" in column A');
  const [groups = [], names = [], ...rows] = sheet.rows.slice(start);
  // The merged cells hold their text in the first cell only.
  expectHeadings(
    Array.from({ length: 9 }, (_, column) => textOf(groups[column])),
    ['Month', 'Rig Count', '', '', '', '', 'Vessel/Barge Count', '', ''],
    'the first line of headings',
  );
  expectHeadings(names.slice(1).map(textOf), headings, 'the second line of headings');

  const months = rows.map((row, index): Month => {
    const [month, ...cells] = row;
    const line = start + index + 3;
    // Every line is a month. One that was skipped would drop out in silence.
    expectLayout(month?.date, `row ${line} should start with a month, not "${textOf(month)}"`);
    const period = month.date.slice(0, 7);
    expectLayout(
      cells.length === headings.length,
      `row ${line} has ${cells.length} counts, not ${headings.length}`,
    );
    const counts = headings.map((heading, column) => {
      const value = cells[column]?.value;
      return readCount(typeof value === 'number' ? value : NaN, `${heading} in ${period}`);
    });
    return { period, counts };
  });
  checkMonths(months);

  // The workbooks of 2024 and 2025 have a title with the months. The one of 2026 has none.
  const title = sheet.rows
    .slice(0, start)
    .flat()
    .map(textOf)
    .find((text) => /DISPOSITION/i.test(text));
  if (title !== undefined) {
    const [, first = '', last = '', year] = /; *([A-Z]+) TO ([A-Z]+) (20\d\d)$/i.exec(title) ?? [];
    const [from, to] = [readMonth(first), readMonth(last)];
    expectLayout(year && from && to, `the title "${title}" does not end in the months`);
    const named = `${toPeriod(Number(year), from)} to ${toPeriod(Number(year), to)}`;
    const found = `${months[0]?.period} to ${months.at(-1)?.period}`;
    expectLayout(named === found, `the title names ${named}, and the lines are ${found}`);
  }
  return withoutZeros(months);
}

// ---------- The PDF ----------

/** The same table on one page. The first column holds "Jan-25". */
async function readCopy({ bytes }: InputFile): Promise<Month[]> {
  const [page, ...others] = await readPdf(bytes);
  expectLayout(page && !others.length, 'the PDF should have one page');
  // Without watermarks, which are turned or have large letters.
  const texts = page.texts.filter(({ angle, size }) => angle === 0 && size < 30);
  const top = texts.find(({ text }) => text === 'Month')?.y;
  expectLayout(top !== undefined, 'there is no heading "Month"');
  const table = texts.filter(({ y }) => y > top - 2);
  const [names = [], ...rows] = toGrid(table, columnsOf(table));
  expectHeadings(names, ['Month', ...headings], 'the table of the PDF');
  const months = rows.map(([name = '', ...cells], index): Month => {
    const [, month = '', year] = /^([A-Z][a-z]{2})-(\d\d)$/.exec(name) ?? [];
    const number = readMonth(month);
    expectLayout(number && year, `line ${index + 1} of the PDF starts with "${name}", not a month`);
    const period = toPeriod(2000 + Number(year), number);
    const counts = cells.map((cell, column) => {
      const where = `${headings[column]} in ${period}`;
      return readCount(readNumber(cell, where), where);
    });
    return { period, counts };
  });
  checkMonths(months);
  return withoutZeros(months);
}

// ---------- Both ----------

function readCount(value: number, where: string): number {
  expectLayout(Number.isInteger(value) && value >= 0, `${where} is not a whole number`);
  return value;
}

/** The months of one year in order, from January. */
function checkMonths(months: readonly Month[]) {
  const [first] = months;
  expectLayout(first, 'the table has no months');
  months.forEach(({ period }, index) => {
    const expected = addMonths(`${first.period.slice(0, 4)}-01`, index);
    expectLayout(
      period === expected && index < 12,
      `line ${index + 1} of the table is for ${period}, not ${expected}`,
    );
  });
}

/**
 * A zero in every column stands for a month that is still to come. That can only be so after the
 * last month with a count. A zero in one column is a count.
 */
function withoutZeros(months: readonly Month[]): Month[] {
  const isEmpty = ({ counts }: Month) => counts?.every((count) => count === 0) ?? true;
  const last = months.findLastIndex((month) => !isEmpty(month));
  return months.map((month, index) => {
    if (!isEmpty(month)) {
      expectLayout(month.counts?.[4], `the total of rigs in ${month.period} is zero`);
      return month;
    }
    expectLayout(
      index > last,
      `${month.period} has a zero in every column, but a later month has counts; find out whether it was skipped`,
    );
    return { period: month.period, counts: undefined };
  });
}
