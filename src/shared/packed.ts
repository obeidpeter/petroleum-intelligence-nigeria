// A measure in a short form for the browser: with everything that shownMeasures() knows about it,
// and without a name beside every value. A page sends some of them as props, and the files under
// /data/v1/shown/ have each of them for a reader who chooses another one.
import type { MonthStatus } from './measures.ts';
import { addMonths, daysInMonth, periodRange } from './periods.ts';
import { fromRuns, toRuns, type Runs } from './runs.ts';
import type { AverageKind, ShownMeasure, ShownMonth } from './shown.ts';

/** What is said about one month. */
type NotedMonth = Pick<ShownMonth, 'period' | 'note' | 'revisionNote'>;

export interface PackedMeasure extends Omit<ShownMeasure, 'months'> {
  /** The month of the first value: YYYY-MM. */
  start: string;
  /** One for each month. Null without a figure. */
  values: readonly (number | null)[];
  /** Null for a month that was never expected to have a figure. */
  statuses: Runs<MonthStatus | null>;
  /** The ids of the sources of each month, joined with a space. */
  origins: Runs<string>;
  /** The figures that the publisher prints, when the values are worked out from them. */
  volumes?: readonly (number | null)[];
  /** How much each month counts in an average, when its days do not say it. */
  weights?: readonly number[];
  noted: readonly NotedMonth[];
}

/** Where the site publishes a measure in this form. */
export const packedFile = (id: string): `/${string}` => `/data/v1/shown/${id}.json`;

/** What a month counts in an average, unless each has a weight of its own. */
const weightOf = (kind: AverageKind, period: string) =>
  kind === 'simple' ? 1 : daysInMonth(period);

export function packMeasure({ months, ...about }: ShownMeasure): PackedMeasure {
  const known = new Map(months.map((month) => [month.period, month]));
  const [first] = months;
  const last = months.at(-1);
  if (!first || !last) throw new RangeError(`${about.id} has no months`);
  const all = periodRange(first.period, last.period).map((period) => known.get(period));
  return {
    ...about,
    start: first.period,
    values: all.map((month) => month?.value ?? null),
    statuses: toRuns(all.map((month) => month?.status ?? null)),
    origins: toRuns(all.map((month) => month?.sources.join(' ') ?? '')),
    ...(about.published ? { volumes: all.map((month) => month?.published ?? null) } : {}),
    ...(about.averageKind === 'total-by-total'
      ? { weights: all.map((month) => month?.weight ?? 0) }
      : {}),
    noted: months.flatMap(({ period, note, revisionNote }) =>
      note || revisionNote
        ? [{ period, ...(note ? { note } : {}), ...(revisionNote ? { revisionNote } : {}) }]
        : [],
    ),
  };
}

/** The measure as shownMeasures() gives it. */
export function unpackMeasure(packed: PackedMeasure): ShownMeasure {
  const { start, values, statuses, origins, volumes, weights, noted, ...about } = packed;
  const notes = new Map(noted.map((month) => [month.period, month]));
  const all = { statuses: fromRuns(statuses), origins: fromRuns(origins) };
  const months = values.flatMap((value, index): ShownMonth[] => {
    const status = all.statuses[index];
    if (!status) return [];
    const period = addMonths(start, index);
    const volume = volumes?.[index] ?? null;
    return [
      {
        ...{ period, value, status, sources: all.origins[index]?.split(' ') ?? [] },
        ...notes.get(period),
        weight: weights?.[index] ?? weightOf(about.averageKind, period),
        ...(volume === null ? {} : { published: volume }),
      },
    ];
  });
  return { ...about, months };
}
