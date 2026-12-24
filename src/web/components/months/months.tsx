import { groupByStatus, statusWords, type CoveredMonth } from '../../../shared/coverage.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriods, formatPeriodSpan, periodRange } from '../../../shared/periods.ts';
import { oncePer } from '../../../shared/once.ts';
import { upperFirst } from '../../../shared/words.ts';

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
  const places = placesIn(from, to);
  const placesOf = (periods: readonly string[]) =>
    periods.flatMap((period) => places.get(period) ?? []);
  const width = places.size * size;
  const newYears = placesOf([...places.keys()].filter((period) => period.endsWith('-01')));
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
        d={newYears.map((place) => (place ? `M${place * size} 0V${height}` : '')).join('')}
      />
      {groupByStatus(months).map(({ status, periods }) => {
        const own = placesOf(periods);
        return own.length > 0 && <Blocks status={status} places={own} key={status} />;
      })}
    </svg>
  );
}

let known = { from: '', to: '', places: new Map<string, number>() };

/**
 * How many months of the calendar stand before each one. A page has many strips with one calendar,
 * so the last one is kept.
 */
function placesIn(from: string, to: string): ReadonlyMap<string, number> {
  if (known.from !== from || known.to !== to)
    known = { from, to, places: new Map(periodRange(from, to).map((period, at) => [period, at])) };
  return known.places;
}

interface BlocksProps {
  status: MonthStatus;
  /** How many blocks stand before each one, in order. */
  places: readonly number[];
}

/**
 * All blocks of one form. They are drawn together, because a page can have a hundred strips: a run
 * of full blocks is one line with gaps in it.
 */
function Blocks({ status, places }: BlocksProps) {
  if (status === 'reported')
    return (
      <>
        {runsIn(places).map(([first, last]) => (
          <path
            class="months-run"
            d={`M${first * size + 1} 8H${last * size + 7}`}
            stroke-dasharray={`${size - 2} 2`}
            key={first}
          />
        ))}
      </>
    );
  const draw = (shape: string, left: number) =>
    places.map((place) => `M${place * size + left} ${shape}`).join('');
  return (
    <>
      <path
        class="months-open"
        d={draw('2.5h5v11h-5Z', 1.5)}
        {...(status === 'not_yet_published' ? { 'stroke-dasharray': '1.5 2' } : {})}
      />
      {status === 'revised' && <path class="months-full" d={draw('8h6v6h-6Z', 1)} />}
      {status === 'missing' && <path class="months-open" d={draw('8h5', 1.5)} />}
    </>
  );
}

/** Numbers that follow each other, as pairs of the first and the last. */
function runsIn(numbers: readonly number[]): [first: number, last: number][] {
  const runs: [number, number][] = [];
  for (const number of numbers) {
    const run = runs.at(-1);
    if (run && run[1] === number - 1) run[1] = number;
    else runs.push([number, number]);
  }
  return runs;
}

/**
 * "January 2024 to November 2026. Provisional: October and November 2026." It is kept for each
 * record, because a list with every measure would take longer to say this than to draw the strips.
 */
const describe = oncePer((months: readonly CoveredMonth[]): string => {
  const [first] = months;
  const last = months.at(-1);
  if (!first || !last) return 'No month is on record';
  const others = groupByStatus(months).filter(({ status }) => status !== 'reported');
  return [
    formatPeriodSpan(first.period, last.period),
    ...others.map(
      ({ status, periods }) => `${upperFirst(statusWords[status])}: ${formatPeriods(periods)}`,
    ),
  ].join('. ');
});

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
          <Blocks status={status} places={[0]} />
        </svg>
        {statusWords[status]}
      </li>
    ))}
  </ul>
);
