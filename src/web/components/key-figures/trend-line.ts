// The geometry of the small trend lines beside the key figures. Every line of a table has the same
// calendar and a scale of its own, so readers compare shapes and not heights.
import type { MeasureMonth } from '../../../shared/measures.ts';
import { monthsBetween, periodRange } from '../../../shared/periods.ts';

export const trendWidth = 240;
export const trendHeight = 56;
const [top, bottom] = [9, 47];

export type TrendMonth = Pick<MeasureMonth, 'period' | 'value' | 'status'>;
export type TrendPoint = readonly [x: number, y: number];

interface Extreme {
  period: string;
  value: number;
}

export interface TrendLine {
  /** The parts of the line: a month without a figure breaks it, and so does a change of status. */
  parts: { provisional: boolean; points: TrendPoint[] }[];
  /** Months with a figure that have no neighbour to draw a line to. */
  alone: TrendPoint[];
  /** The newest figure. */
  end: { point: TrendPoint; provisional: boolean; period: string };
  /** True when there is room to show that the rest of the calendar is still to come. */
  waits: boolean;
  first: string;
  lowest: Extreme;
  highest: Extreme;
}

/** Returns undefined when no month from `from` to `to` has a figure. */
export function trendLine(
  months: readonly TrendMonth[],
  from: string,
  to: string,
): TrendLine | undefined {
  const known = new Map(months.map((month) => [month.period, month]));
  const calendar = periodRange(from, to);
  const drawn = calendar.flatMap((period) => {
    const month = known.get(period);
    return month && month.value !== null ? [{ ...month, value: month.value }] : [];
  });
  const [first] = drawn;
  const last = drawn.at(-1);
  if (!first || !last) return undefined;

  const lowest = drawn.reduce((a, b) => (b.value < a.value ? b : a));
  const highest = drawn.reduce((a, b) => (b.value > a.value ? b : a));
  const range = highest.value - lowest.value;
  const pointOf = ({ period, value }: Extreme): TrendPoint => [
    round(((monthsBetween(from, period) + 0.5) * trendWidth) / calendar.length),
    round(range ? bottom - ((value - lowest.value) / range) * (bottom - top) : (top + bottom) / 2),
  ];

  const parts: TrendLine['parts'] = [];
  const alone: TrendPoint[] = [];
  drawn.forEach((month, index) => {
    const [before, after] = [drawn[index - 1], drawn[index + 1]];
    const joinsBefore = before && monthsBetween(before.period, month.period) === 1;
    const joinsAfter = after && monthsBetween(month.period, after.period) === 1;
    if (!joinsBefore) {
      if (!joinsAfter && month !== last) alone.push(pointOf(month));
      return;
    }
    // A step belongs to the month that it leads to.
    const provisional = month.status === 'provisional';
    const part = parts.at(-1);
    const [x, y] = pointOf(before);
    const end = part?.points.at(-1);
    if (part?.provisional === provisional && end?.[0] === x && end[1] === y)
      part.points.push(pointOf(month));
    else parts.push({ provisional, points: [pointOf(before), pointOf(month)] });
  });

  const extreme = ({ period, value }: Extreme): Extreme => ({ period, value });
  return {
    parts,
    alone,
    end: {
      point: pointOf(last),
      provisional: last.status === 'provisional',
      period: last.period,
    },
    waits: monthsBetween(last.period, to) > 1,
    first: first.period,
    lowest: extreme(lowest),
    highest: extreme(highest),
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

export const toPath = (points: readonly TrendPoint[]): string =>
  `M${points.map((point) => point.join(' ')).join('L')}`;
