import { formatPeriod, isPeriod, monthsBetween } from '../../../shared/periods.ts';
import {
  toPath,
  trendHeight,
  trendLine,
  trendWidth,
  type TrendMonth,
} from '../key-figures/trend-line.ts';
import { lineClass, lineOf } from '../line-key/lines.ts';
import type { ReadBlock } from './read.ts';
import { writeValue } from './values.ts';

interface Props {
  table: Extract<ReadBlock, { type: 'table' }>;
  series: string;
}

/** The same observations as the table directly below, including gaps in the calendar. */
export function MonthlyChart({ table: { columns, rows }, series }: Props) {
  const [date, measure, status] = columns;
  if (
    columns.length !== 3 ||
    date?.kind !== 'month' ||
    measure?.kind !== 'number' ||
    status?.label !== 'Status'
  )
    return null;
  const months: TrendMonth[] = [];
  for (const [period, value, state] of rows) {
    if (typeof period !== 'string' || !isPeriod(period) || period <= (months.at(-1)?.period ?? ''))
      return null;
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) return null;
    if (value === null) months.push({ period, value, status: 'missing' });
    else if (state === 'reported' || state === 'revised' || state === 'provisional')
      months.push({ period, value, status: state });
    else return null;
  }
  const first = months[0]?.period;
  const last = months.at(-1)?.period;
  const known = months.filter((m) => m.value !== null).length;
  if (!first || !last || known < 2) return null;
  const line = trendLine(months, first, last);
  if (!line) return null;
  const { lowest, highest, parts, alone, end } = line;
  const gap = monthsBetween(first, last) + 1 - known;
  const valueOf = (n: number) => writeValue(n, measure.unit, measure.digits);
  const extrema = (v: typeof lowest) => `${valueOf(v.value)} in ${formatPeriod(v.period, 'short')}`;
  const range =
    lowest.value === highest.value
      ? `Constant at ${valueOf(lowest.value)}`
      : `Low ${extrema(lowest)} · High ${extrema(highest)}`;
  const label = `${measure.label} from ${formatPeriod(first)} to ${formatPeriod(last)}. ${range}. ${known} observations. Monthly values and publication status follow in the table.`;
  return (
    <figure class="answer-chart">
      <figcaption>
        {measure.label}
        {measure.unit && ` (${measure.unit})`}
      </figcaption>
      <svg
        class={lineClass(lineOf(series))}
        viewBox={`0 0 ${trendWidth} ${trendHeight}`}
        role="img"
        aria-label={label}
      >
        {parts.map(({ points }) => (
          <path
            key={points[0]?.[0]}
            d={toPath(points)}
            stroke="currentColor"
            fill="none"
            vector-effect="non-scaling-stroke"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        ))}
        {[...alone, end.point].map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r="1.9" fill="currentColor" />
        ))}
      </svg>
      <div class="answer-chart-axis" aria-hidden="true">
        <span>{formatPeriod(first, 'short')}</span>
        <span>{formatPeriod(last, 'short')}</span>
      </div>
      <p aria-hidden="true">{range}</p>
      {gap > 0 && (
        <p>
          {gap} {gap === 1 ? 'month has' : 'months have'} no figure. Gaps are left blank.
        </p>
      )}
    </figure>
  );
}
