// The calculations. Plain arithmetic over the published figures: nothing here reads a question or
// knows a measure by name. Every result says which months it used and which it had to do without.
import { withoutNoise, type Quantity } from '../../shared/measures.ts';
import { addMonths, daysInMonth } from '../../shared/periods.ts';
import type { Calculation, Point, SeriesView } from '../contract.ts';
import { collect, joinAll, statusesOf } from './collect.ts';
import { totalUnit } from './totals.ts';

const nothingPublished = 'There is no published figure for the months asked for.';

const sumOf = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The figure of one month. */
export function point(view: SeriesView, month: string): Calculation {
  const basis = collect(view, [month]);
  const [only] = basis.points;
  return only
    ? { ...basis, value: only.value }
    : { ...basis, value: null, refusal: nothingPublished };
}

/** The latest published figure. */
export const newest = (view: SeriesView): Calculation =>
  view.latest
    ? point(view, view.latest)
    : { ...collect(view, []), value: null, refusal: nothingPublished };

// ---------- One of several months ----------

/** A result that is the figure of a certain month. */
export interface Placed extends Calculation {
  /** The month with this figure, or all of them when several are equal. */
  months: readonly string[];
}

type Order = 'highest' | 'lowest';

/** For sorting, from the highest or from the lowest. Equal ones stay in order of month. */
export const bySize = (order: Order) => (a: { value: number }, b: { value: number }) =>
  order === 'highest' ? b.value - a.value : a.value - b.value;

export const max = (view: SeriesView, months: readonly string[]) => nth(view, months, 1, 'highest');
export const min = (view: SeriesView, months: readonly string[]) => nth(view, months, 1, 'lowest');

/** The second highest month, for example. Refuses when there are fewer months than that. */
export function nth(
  view: SeriesView,
  months: readonly string[],
  place: number,
  order: Order,
): Placed {
  const basis = collect(view, months);
  const found = basis.points.toSorted(bySize(order))[place - 1];
  if (!found)
    return {
      ...basis,
      value: null,
      months: [],
      refusal: basis.points.length
        ? `Only ${basis.points.length} of the months asked for have a figure.`
        : nothingPublished,
    };
  const equal = basis.points.filter((item) => item.value === found.value);
  return { ...basis, value: found.value, months: equal.map((item) => item.month) };
}

export interface Ranking extends Placed {
  /** The first few months in order of size. */
  ranked: readonly Point[];
}

/** The top few months. The value is the first of them. */
export function rank(
  view: SeriesView,
  months: readonly string[],
  count: number,
  order: Order,
): Ranking {
  const ranked = collect(view, months).points.toSorted(bySize(order)).slice(0, count);
  return { ...nth(view, months, 1, order), ranked };
}

// ---------- One figure for several months ----------

/**
 * The average. A daily rate is weighted by the days in each month: it is the whole volume divided by
 * all days, which is what an average daily output means. Everything else is the simple average.
 */
export function mean(view: SeriesView, months: readonly string[]): Calculation {
  const basis = collect(view, months);
  const { points } = basis;
  if (!points.length) return { ...basis, value: null, refusal: nothingPublished };
  const weigh = (month: string) => (view.measure.quantity === 'rate' ? daysInMonth(month) : 1);
  const total = sumOf(points.map(({ month, value }) => value * weigh(month)));
  const value = withoutNoise(total / sumOf(points.map(({ month }) => weigh(month))));
  // Decimals behind a long number would look more exact than the source is.
  const decimals = value >= 100_000 ? 0 : view.measure.quantity === 'count' ? 1 : 2;
  return {
    ...basis,
    value,
    digits: Math.max(basis.digits, decimals),
    notes:
      points.length < 2
        ? []
        : [
            view.measure.quantity === 'rate'
              ? 'The average is weighted by the number of days in each month.'
              : 'This is the simple average of the monthly figures.',
          ],
  };
}

const notAdded: Partial<Record<Quantity, string>> = {
  price: 'Prices of different months cannot be added up.',
  count:
    'A count at different times cannot be added up, because the same ones may be counted again.',
  share: 'Percentages of different months cannot be added up.',
  days: 'Days of stock at different times cannot be added up.',
};

/**
 * The total volume. Each month of a daily rate is multiplied by its days first. Refuses for prices,
 * counts, shares and stock days, which have no total.
 */
export function sumVolume(view: SeriesView, months: readonly string[]): Calculation {
  const basis = collect(view, months);
  const { points } = basis;
  const { quantity, unit } = view.measure;
  if (!points.length) return { ...basis, value: null, refusal: nothingPublished };
  const refusal = notAdded[quantity];
  if (refusal) return { ...basis, value: null, refusal };
  if (quantity === 'volume')
    return { ...basis, value: withoutNoise(sumOf(points.map(({ value }) => value))) };
  const total = totalUnit(unit);
  if (!total)
    return {
      ...basis,
      value: null,
      refusal: `Daily rates in ${unit} cannot be turned into a total.`,
    };
  const value = withoutNoise(
    sumOf(points.map(({ month, value }) => value * daysInMonth(month))) * total.factor,
  );
  return {
    ...basis,
    value,
    unit: total.unit,
    digits: Math.abs(value) < 1e5 ? 2 : 0,
    notes: ['The daily rate of each month was multiplied by the number of days in it.'],
  };
}

// ---------- Movement over several months ----------

export interface Range extends Calculation {
  lowest: readonly string[];
  highest: readonly string[];
}

/** All figures of the months, with the lowest and the highest. The value is the gap between them. */
export function range(view: SeriesView, months: readonly string[]): Range {
  const [low, high] = [min(view, months), max(view, months)];
  return {
    ...low,
    value: low.value === null || high.value === null ? null : withoutNoise(high.value - low.value),
    lowest: low.months,
    highest: high.months,
  };
}

export type Direction = 'up' | 'down' | 'unchanged';

export interface Change extends Calculation {
  direction?: Direction;
  /** The change in percent of the earlier figure. Absent when that is zero. */
  percent?: number;
}

const directionOf = (change: number): Direction =>
  change > 0 ? 'up' : change < 0 ? 'down' : 'unchanged';

const changeBetween = (from: number, to: number): Pick<Change, 'direction' | 'percent'> => ({
  direction: directionOf(withoutNoise(to - from)),
  ...(from === 0 ? {} : { percent: withoutNoise(((to - from) / Math.abs(from)) * 100) }),
});

export interface Trend extends Change {
  /** The first and the last published figure in the span. */
  from?: Point;
  to?: Point;
  /** How often a figure was above or below the one before it. */
  rises: number;
  falls: number;
}

/** From the first to the last published month. The value is the change. Needs two months. */
export function trend(view: SeriesView, months: readonly string[]): Trend {
  const basis = collect(view, months);
  const { points } = basis;
  const steps = points.slice(1).map((item, index) => item.value - (points[index] as Point).value);
  const counts = {
    rises: steps.filter((step) => step > 0).length,
    falls: steps.filter((step) => step < 0).length,
  };
  const [from, to] = [points[0], points.at(-1)];
  if (!from || !to || from === to)
    return {
      ...basis,
      ...counts,
      value: null,
      refusal: from ? 'A trend needs at least two published months.' : nothingPublished,
    };
  return {
    ...basis,
    ...counts,
    from,
    to,
    value: withoutNoise(to.value - from.value),
    ...changeBetween(from.value, to.value),
  };
}

/** The change of a month against an earlier one. */
export interface Step extends Change {
  from: Point;
  to: Point;
}

/**
 * The change of each month against the calendar month before it, or so many months before it, which
 * may lie before the first of them. Where one of the two has no figure, there is none.
 */
export function stepsOf(view: SeriesView, months: readonly string[], back = 1): Step[] {
  return collect(view, months).points.flatMap((to) => {
    const from = to.month === view.first ? undefined : view.points.get(addMonths(to.month, -back));
    return from ? { ...compare(point(view, from.month), point(view, to.month)), from, to } : [];
  });
}

// ---------- Two results together ----------

/** Neither is a result, or their units differ. */
function mismatch(a: Calculation, b: Calculation): string | undefined {
  if (a.value === null || b.value === null) return a.refusal ?? b.refusal ?? nothingPublished;
  return a.unit === b.unit
    ? undefined
    : `The figures are in different units, ${a.unit} and ${b.unit}, so they cannot be set against each other.`;
}

/**
 * The change from an earlier result to a later one: two months, or two averages. The value is the
 * later one minus the earlier one.
 */
export function compare(earlier: Calculation, later: Calculation): Change {
  const basis = joinAll(earlier, later);
  const refusal = mismatch(earlier, later);
  const [from, to] = [earlier.value, later.value];
  if (refusal !== undefined || from === null || to === null)
    return { ...basis, value: null, refusal: refusal ?? nothingPublished };
  return { ...basis, value: withoutNoise(to - from), ...changeBetween(from, to) };
}

/** The first minus the second, for example crude oil minus condensate in the same month. */
export function difference(first: Calculation, second: Calculation): Calculation {
  const { value, refusal, ...basis } = compare(second, first);
  return {
    ...joinAll(first, second),
    digits: basis.digits,
    value,
    ...(refusal ? { refusal } : {}),
  };
}

/**
 * The figures of several measures together, for the same months. Only for measures that wholeOf()
 * finds a whole for: petrol imports and diesel imports have no sum.
 */
export function addUp(results: readonly Calculation[]): Calculation {
  const [first, ...others] = results;
  if (!first) throw new RangeError('There is nothing to add up');
  return others.reduce((sum, result): Calculation => {
    const basis = joinAll(sum, result);
    const refusal = mismatch(sum, result);
    if (refusal !== undefined) return { ...basis, value: null, refusal };
    return { ...basis, value: withoutNoise((sum.value as number) + (result.value as number)) };
  }, first);
}

/** The first divided by the second, or that in percent. */
export function ratio(
  first: Calculation,
  second: Calculation,
  { percent = false }: { percent?: boolean } = {},
): Calculation {
  const basis = { ...joinAll(first, second), unit: percent ? '%' : 'times', digits: 2 };
  const refusal =
    mismatch(first, second) ?? (second.value === 0 ? 'Nothing can be divided by zero.' : undefined);
  if (refusal !== undefined) return { ...basis, value: null, refusal };
  const result = (first.value as number) / (second.value as number);
  return { ...basis, value: withoutNoise(percent ? result * 100 : result) };
}

/**
 * What percentage one measure is of another over several months: total by total, not the average of
 * the monthly percentages. Uses the months in which both have a figure.
 */
export function shareIn(
  part: SeriesView,
  whole: SeriesView,
  months: readonly string[],
): Calculation {
  const [a, b] = [collect(part, months), collect(whole, months)];
  const both = a.used.filter((month) => b.used.includes(month));
  const points = [...a.points, ...b.points].filter(({ month }) => both.includes(month));
  const basis = {
    ...joinAll({ ...a, value: null }, { ...b, value: null }),
    unit: '%',
    digits: 2,
    used: both,
    missing: a.asked.filter((month) => !both.includes(month)),
    points,
    statuses: statusesOf(points),
  };
  if (part.measure.unit !== whole.measure.unit)
    return {
      ...basis,
      value: null,
      refusal: `One is in ${part.measure.unit} and the other in ${whole.measure.unit}.`,
    };
  const weigh = (month: string) => (part.measure.quantity === 'rate' ? daysInMonth(month) : 1);
  const total = (view: SeriesView) =>
    sumOf(both.map((month) => (view.points.get(month) as Point).value * weigh(month)));
  const wholeTotal = total(whole);
  if (!both.length || wholeTotal === 0) return { ...basis, value: null, refusal: nothingPublished };
  return {
    ...basis,
    value: withoutNoise((total(part) / wholeTotal) * 100),
    notes:
      both.length < 2
        ? []
        : ['The share is the total of one divided by the total of the other, over these months.'],
  };
}
