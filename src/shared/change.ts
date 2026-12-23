// How far a figure is from an earlier one. Pages, charts and tables use this and have no formula of
// their own.
import { withoutNoise } from './measures.ts';
import { addMonths } from './periods.ts';

export interface Comparison {
  /** The month to compare with: YYYY-MM. */
  from: string;
  /**
   * The later figure minus the earlier one, in the unit of the measure. Null when one of the two
   * months has no figure.
   */
  by: number | null;
  /** The same as a percentage of the earlier figure. Absent when that is zero. */
  percent?: number;
}

/** A comparison of two months that both have a figure. */
export type Change = Comparison & { by: number };

interface Point {
  period: string;
  value: number | null;
}

/** The change from one month to another. */
export function compareMonths(months: readonly Point[], from: string, to: string): Comparison {
  const valueOf = (wanted: string) =>
    months.find((month) => month.period === wanted)?.value ?? null;
  const [now, before] = [valueOf(to), valueOf(from)];
  if (now === null || before === null) return { from, by: null };
  return {
    from,
    by: withoutNoise(now - before),
    ...(before === 0 ? {} : { percent: withoutNoise((now / before - 1) * 100) }),
  };
}

/**
 * The change of a month from an earlier one. Without a figure for either month there is no change to
 * show, and the result is undefined.
 */
export function changeSince(
  months: readonly Point[],
  period: string,
  monthsBefore: number,
): Change | undefined {
  const { by, ...rest } = compareMonths(months, addMonths(period, -monthsBefore), period);
  return by === null ? undefined : { ...rest, by };
}
