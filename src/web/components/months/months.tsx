import { groupByStatus, statusWords, type CoveredMonth } from '../../../shared/coverage.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import {
  formatPeriods,
  formatPeriodSpan,
  monthsBetween,
  parsePeriod,
  periodRange,
} from '../../../shared/periods.ts';

const size = 8;
const height = 16;

interface Props {
  /** The months on record, in order. A month that is not listed stays empty. */
  months: readonly CoveredMonth[];
  /** The calendar of the strip. Strips below each other share it. */
  from: string;
  to: string;
}

/** Which months are on record: one block for each, in the form of its status. */
export function MonthsStrip({ months, from, to }: Props) {
  const statuses = new Map(months.map(({ period, status }) => [period, status]));
  const calendar = periodRange(from, to);
  const width = calendar.length * size;
  const newYears = calendar.filter((period) => period !== from && parsePeriod(period).month === 1);
  return (
    <svg
      class="months"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-label={describe(months)}
    >
      <path
        class="months-years"
        d={newYears.map((period) => `M${monthsBetween(from, period) * size} 0V${height}`).join('')}
      />
      {calendar.map((period, index) => {
        const status = statuses.get(period);
        return status && <Block status={status} x={index * size} key={period} />;
      })}
    </svg>
  );
}

function Block({ status, x }: { status: MonthStatus; x: number }) {
  if (status === 'reported') return <path class="months-full" d={`M${x + 1} 2h6v12h-6Z`} />;
  return (
    <>
      <path
        class="months-open"
        d={`M${x + 1.5} 2.5h5v11h-5Z`}
        {...(status === 'not_yet_published' ? { 'stroke-dasharray': '1.5 2' } : {})}
      />
      {status === 'revised' && <path class="months-full" d={`M${x + 1} 8h6v6h-6Z`} />}
      {status === 'missing' && <path class="months-open" d={`M${x + 1.5} 8h5`} />}
    </>
  );
}

/** "January 2024 to November 2026. Provisional: October and November 2026." */
function describe(months: readonly CoveredMonth[]): string {
  const [first] = months;
  const last = months.at(-1);
  if (!first || !last) return 'No month is on record';
  const others = groupByStatus(months).filter(({ status }) => status !== 'reported');
  return [
    formatPeriodSpan(first.period, last.period),
    ...others.map(({ status, periods }) => {
      const word = statusWords[status];
      return `${word.charAt(0).toUpperCase()}${word.slice(1)}: ${formatPeriods(periods)}`;
    }),
  ].join('. ');
}

const legend: Partial<Record<MonthStatus, string>> = {
  ...statusWords,
  missing: 'printed without a figure',
};

/** What the forms of the blocks mean. Pass the statuses that the strips show. */
export const MonthsLegend = ({
  statuses = ['reported', 'provisional', 'revised', 'missing'],
}: {
  statuses?: readonly MonthStatus[];
}) => (
  <ul class="months-legend" role="list">
    {statuses.map((status) => (
      <li key={status}>
        <svg
          class="months"
          viewBox={`0 0 ${size} ${height}`}
          width={size}
          height={height}
          aria-hidden="true"
        >
          <Block status={status} x={0} />
        </svg>
        {legend[status]}
      </li>
    ))}
  </ul>
);
