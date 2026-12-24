import { statusWords } from '../../../shared/coverage.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { Table, type Column } from '../table/table.tsx';
import type { ChartFigures } from './figures.ts';
import { describeRange, namesOf } from './words.ts';

interface Props {
  figures: ChartFigures;
  /** Instead of the names of the measures. */
  title?: string;
}

/**
 * The months of a chart as a table, the newest first. A long one scrolls in its own box. The word
 * for the status stands before the figure, so that the digits stay below each other. The word
 * for a reported figure is left out, because a table of all months would hardly fit into a page
 * with it.
 */
export function ChartTable({ figures, title = namesOf(figures) }: Props) {
  const { periods, measures } = figures;
  const rows = periods.map((_, index) => index).reverse();
  const columns = measures.map(({ name, unit, months, write }): Column<number> => ({
    head: unit ? `${name}, ${unit}` : name,
    number: true,
    cell: (index) => {
      const { value = null, status = 'missing', why } = months[index] ?? {};
      if (value === null) return <small>{why ?? statusWords[status]}</small>;
      if (status === 'reported') return write(value);
      return (
        <>
          <small>{statusWords[status]}</small> {write(value)}
        </>
      );
    },
  }));
  return (
    <div class="chart-table">
      <Table
        caption={`${title}, ${describeRange(figures)}. The newest month is first. A figure without a word beside it is ${statusWords.reported}.`}
        showCaption
        columns={[
          { head: 'Month', cell: (index) => formatPeriod(periods[index] ?? '') },
          ...columns,
        ]}
        rows={rows}
        rowId={(index) => periods[index] ?? ''}
        tight
      />
    </div>
  );
}
