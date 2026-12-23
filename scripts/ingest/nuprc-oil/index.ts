// The oil production tables of NUPRC, and the reconciled figures of its annual report.
// docs/refresh/nuprc-oil.md says which files to load together.
import { formatNumber } from '../../../src/shared/format.ts';
import { daysInMonth, formatPeriod, formatPeriods, toPeriod } from '../../../src/shared/periods.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { readPdf } from '../../lib/pdf.ts';
import {
  expectLayout,
  readEach,
  roundTo,
  type ExtractedDocument,
  type ExtractedObservation,
  type ExtractedTable,
  type Extractor,
} from '../extractor.ts';
import {
  checkAnnualReports,
  isAnnualReport,
  readAnnualReport,
  type AnnualReport,
} from './annual-report.ts';
import {
  checkMonthlyTables,
  isMonthlyTable,
  readMonthlyTable,
  shareOfLargest,
  type MonthlyTable,
} from './monthly.ts';

/** The first year in data/. */
const firstYear = 2024;

export default {
  title: 'NUPRC oil and condensate, monthly production table (PDF), and the annual report',

  async read(files) {
    const read = await readEach(files, async (file) => {
      const pages = await readPdf(file.bytes);
      if (isMonthlyTable(pages)) return { table: readMonthlyTable(file, pages) };
      expectLayout(
        isAnnualReport(pages),
        'is neither the monthly production table nor an annual report with a table of reconciled months',
      );
      return { report: readAnnualReport(file, pages) };
    });
    const tables = read
      .flatMap(({ table }) => table ?? [])
      .toSorted((a, b) => a.year - b.year || lastOf(a).localeCompare(lastOf(b)));
    const reports = read.flatMap(({ report }) => report ?? []);

    const newest = tables.at(-1);
    return {
      documents: [
        ...tables.map((table): ExtractedDocument => {
          const report = reports.find(({ year }) => year === table.year);
          const concentration = table === newest ? describeConcentration(tables) : undefined;
          return {
            file: table.file,
            release: describeRelease(table),
            observations: listObservations(table, report),
            ...(concentration && { tables: [concentration] }),
          };
        }),
        ...reports.map((report): ExtractedDocument => {
          const table = tables.findLast(({ year }) => year === report.year);
          expectLayout(
            table,
            `${report.file.name}: load it together with the monthly table for ${report.year}, which it is compared with`,
          );
          return {
            file: report.file,
            release: {
              id: `nuprc-annual-report-${report.year}`,
              source: `nuprc-annual-report-${report.year}`,
              title: `NUPRC annual report ${report.year}`,
              covers: yearOf(report.year),
            },
            tables: [compareWithReport(table, report)],
          };
        }),
      ],
      checks: [...checkMonthlyTables(tables), ...checkAnnualReports(reports)],
    };
  },
} satisfies Extractor;

const yearOf = (year: number) => ({ from: toPeriod(year, 1), to: toPeriod(year, 12) });
const publishedIn = ({ months }: MonthlyTable) => months.flatMap((month) => month ?? []);
/** The last month with figures. Every table has one. */
const lastOf = (table: MonthlyTable): string => publishedIn(table).at(-1)?.period ?? '';

function describeRelease(table: MonthlyTable): ExtractedDocument['release'] {
  const { year, isProvisional } = table;
  const periods = publishedIn(table).map(({ period }) => period);
  const to = lastOf(table);
  return {
    // A year that is complete needs no month.
    id: `nuprc-oil-${to === toPeriod(year, 12) ? year : to}`,
    // The tables of these two years have source records of their own.
    source: year === 2024 || year === 2025 ? `nuprc-oil-${year}` : 'oil',
    title: `NUPRC oil production, ${formatPeriods(periods)}`,
    covers: { from: periods[0] ?? '', to },
    ...(isProvisional && { notes: 'NUPRC heads this table “provisional”.' }),
  };
}

/** Condensate is not listed, because it is the difference between the two series. */
function listObservations(
  table: MonthlyTable,
  report: AnnualReport | undefined,
): ExtractedObservation[] {
  return table.months.flatMap((month, index): ExtractedObservation[] => {
    const period = toPeriod(table.year, index + 1);
    if (!month) {
      const status = period < lastOf(table) ? 'missing' : 'not_yet_published';
      return ['combined', 'crude'].map((series) => ({ series, period, value: null, status }));
    }
    const status = table.isProvisional ? 'provisional' : 'reported';
    const reconciled = report?.months[index]?.daily;
    const { crude, total } = month.daily;
    return [
      {
        series: 'combined',
        period,
        value: total,
        status,
        ...(reconciled && {
          note: `After reconciliation, NUPRC’s ${table.year} annual report gives ${formatNumber(reconciled.total)} kb/d for this month. It puts condensate at ${formatNumber(reconciled.condensate)} kb/d, against ${formatNumber(condensateOf(month.daily))} kb/d here.`,
        }),
      },
      { series: 'crude', period, value: crude, status },
    ];
  });
}

const condensateOf = ({ blended, unblended }: { blended: number; unblended: number }): number =>
  roundTo(blended + unblended, 3);

/** The monthly table beside the reconciled one, by month and for the year. */
function compareWithReport(table: MonthlyTable, report: AnnualReport): ExtractedTable {
  const { year } = report;
  const months = publishedIn(table);
  expectLayout(months.length === 12, `the monthly table for ${year} does not have twelve months`);
  const days = months.reduce((sum, month) => sum + month.days, 0);
  const average = (give: (month: (typeof months)[number]) => number) =>
    roundTo(months.reduce((sum, month) => sum + give(month) * month.days, 0) / days, 3);
  const toRow = (
    name: string,
    crude: number,
    condensate: number,
    total: number,
    { daily }: AnnualReport['whole'],
  ) => [
    name,
    crude,
    daily.crude,
    condensate,
    daily.condensate,
    roundTo((condensate / daily.condensate - 1) * 100, 1),
    total,
    daily.total,
  ];
  return {
    table: `oil-${year}-reconciled`,
    covers: yearOf(year),
    rows: [
      ...report.months.flatMap((reconciled, index) => {
        const month = months[index];
        if (!month) return [];
        const { daily, period } = month;
        return [
          toRow(formatPeriod(period), daily.crude, condensateOf(daily), daily.total, reconciled),
        ];
      }),
      toRow(
        `Year ${year}`,
        average(({ daily }) => daily.crude),
        average(({ daily }) => condensateOf(daily)),
        average(({ daily }) => daily.total),
        report.whole,
      ),
    ],
  };
}

/**
 * The share of the five largest terminals together, year by year. It needs the tables of all years,
 * because a table in data/ is replaced as a whole. With fewer files, the one in data/ stays.
 */
function describeConcentration(tables: readonly MonthlyTable[]): ExtractedTable | undefined {
  if (!tables.every(({ year }, index) => year === firstYear + index)) return undefined;
  const last = lastOf(tables.at(-1) as MonthlyTable);
  const monthsOf = (table: MonthlyTable) => {
    const periods = publishedIn(table).map(({ period }) => period);
    return formatPeriods(periods).replace(` ${table.year}`, '');
  };
  return {
    table: 'oil-terminal-concentration',
    asOf: `${last}-${daysInMonth(last)}`,
    rowFiles: tables.map(({ file }) => file),
    rows: tables.map((table): Entity.Table['rows'][number] => [
      table.year,
      monthsOf(table),
      shareOfLargest(table),
    ]),
  };
}
