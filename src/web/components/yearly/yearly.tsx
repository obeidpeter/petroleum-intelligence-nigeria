import type { Average } from '../../../shared/averages.ts';
import { formatCount, formatNumber, formatQuantity } from '../../../shared/format.ts';
import { formatPeriodSpan, monthsBetween } from '../../../shared/periods.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { YearCoverage } from '../average/average.tsx';
import { Table, type Column } from '../table/table.tsx';
import { TwoFiguresCell } from '../two-figures/two-figures.tsx';
import { rangeRow, yearRows, type YearRow } from './years.ts';

interface Props {
  /** From shownMeasures(), one to four. */
  measures: readonly ShownMeasure[];
  /** The table has every year from this month to the other: YYYY-MM. */
  from: string;
  to: string;
  caption: string;
  /** Adds a last row with the average of exactly these months. */
  withRange?: boolean;
}

/**
 * The averages of whole years, with the months behind each and their status in its own cell,
 * because two measures of one year can end in different months. Where an annual report has another
 * figure for the year, it stands below that of the months.
 */
export function YearlyTable({ measures, from, to, caption, withRange }: Props) {
  const rows = yearRows(measures, from, to);
  const length = monthsBetween(from, to) + 1;
  const columns = measures.map(({ shortName, unit }, index): Column<YearRow> => ({
    head: `${shortName}, ${unit}`,
    number: true,
    absent: 'no figure',
    cell: ({ averages, reports }) => {
      const [average, report] = [averages[index], reports[index]];
      if (!average) return undefined;
      const figure = formatNumber(average.value, average.digits);
      if (!report) return figure;
      const other = `${formatNumber(report.value, average.digits)} in the annual report`;
      return <TwoFiguresCell other={other}>{figure}</TwoFiguresCell>;
    },
    below: ({ year, averages }) => {
      const average = averages[index];
      return (
        average && (
          <>
            {year ? (
              <YearCoverage months={average.months} />
            ) : (
              <span class="yearly-line">{countMonths(average, length)}</span>
            )}
            {average.total && (
              <span class="yearly-line">
                {formatQuantity(average.total.value, average.total.unit, average.total.digits)} in
                all
              </span>
            )}
          </>
        )
      );
    },
  }));
  return (
    <div class="yearly">
      <Table
        caption={caption}
        columns={[
          {
            head: 'Year',
            cell: ({ year }) => year ?? formatPeriodSpan(from, to, 'short'),
            below: ({ year }) => (year ? undefined : 'the months shown'),
          },
          ...columns,
        ]}
        rows={rows}
        rowId={({ year }) => String(year)}
        {...(withRange ? { sum: rangeRow(measures, from, to) } : {})}
        tight
      />
    </div>
  );
}

/** "35 months", or "31 of 35 months" when some have no figure. */
const countMonths = ({ months }: Average, length: number) =>
  months.length === length
    ? formatCount(length, 'month')
    : `${months.length} of ${formatCount(length, 'month')}`;
