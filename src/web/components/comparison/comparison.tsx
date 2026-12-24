import { formatChange, formatNumber, formatPercentChange } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { LineKey } from '../line-key/line-key.tsx';
import type { LineNumber } from '../line-key/lines.ts';
import { SiteLink } from '../link/site-link.tsx';
import { StatusWord } from '../status/status.tsx';
import { Table, type Column } from '../table/table.tsx';
import type { ComparedMeasure, ComparedMonth } from './rows.ts';

interface Props {
  /** From compareMeasures(). */
  rows: readonly ComparedMeasure[];
  /** YYYY-MM. */
  month: string;
  /** The month that it is compared with. Left out when there is none. */
  against?: string | undefined;
  /** "November 2026 against the same month a year earlier". Screen readers read it first. */
  caption: string;
  showCaption?: boolean;
  /** The line of each measure in the chart beside the table, in the order of the rows. */
  lines?: readonly LineNumber[];
}

/**
 * Some measures in one month and in another one, with the change. The name of a measure leads to
 * its page. compareMeasures() makes the rows from shownMeasures().
 */
export function Comparison({ rows, month, against, caption, showCaption, lines }: Props) {
  type Row = ComparedMeasure & { line?: LineNumber | undefined };
  const all = rows.map((row, index): Row => ({ ...row, line: lines?.[index] }));
  const monthColumn = (
    period: string,
    figure: (row: Row) => ComparedMonth | undefined,
  ): Column<Row> => ({
    head: formatPeriod(period),
    number: true,
    cell: (row) => <MonthCell {...row} figure={figure(row)} />,
    below: (row) => figure(row)?.volume,
  });
  // A difference of shares is in percentage points, and a percentage of it would mislead.
  const hasPercent = rows.some(({ unit }) => unit !== '%');
  return (
    <div class="comparison">
      <Table
        caption={caption}
        {...(showCaption ? { showCaption } : {})}
        phones="stack"
        rowId={({ id }) => id}
        rows={all}
        columns={[
          {
            head: 'Measure',
            oneLine: true,
            cell: ({ id, name, line }) => (
              <>
                {line && <LineKey line={line} />}
                <SiteLink to={`catalogue/${id}`} class="plain">
                  {name}
                </SiteLink>
              </>
            ),
          },
          monthColumn(month, ({ now }) => now),
          ...(against
            ? [
                monthColumn(against, ({ before }) => before),
                { head: 'Change', number: true, cell: ChangeCell },
                ...(hasPercent
                  ? [{ head: 'Change,\u00a0%', number: true, cell: PercentCell }]
                  : []),
              ]
            : []),
        ]}
      />
    </div>
  );
}

const MonthCell = ({
  unit,
  digits,
  figure,
}: Pick<ComparedMeasure, 'unit' | 'digits'> & { figure: ComparedMonth | undefined }) =>
  !figure || figure.value === null ? (
    <span class="comparison-none">{figure?.why}</span>
  ) : (
    <>
      <span class="nowrap">
        {formatNumber(figure.value, digits)}
        {unit !== '%' && ' '}
        <small>{unit}</small>
      </span>{' '}
      <small class="comparison-status">
        <StatusWord status={figure.status} />
      </small>
    </>
  );

function ChangeCell({ unit, digits, change }: ComparedMeasure) {
  if (!change || change.by === null) return <small>no figure to compare</small>;
  return (
    <span class="nowrap">
      {formatChange(change.by, digits)}
      {unit === '%' && <small> percentage points</small>}
    </span>
  );
}

function PercentCell({ unit, change }: ComparedMeasure) {
  if (!change || change.by === null) return <small>no figure to compare</small>;
  if (unit === '%') return <small>not for a share</small>;
  if (change.percent === undefined) return <small>the earlier figure is zero</small>;
  return formatPercentChange(change.percent);
}
