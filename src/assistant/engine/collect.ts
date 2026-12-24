import type { Calculation, Point, PublishedStatus, SeriesView } from '../contract.ts';

const statusOrder: readonly PublishedStatus[] = ['reported', 'revised', 'provisional'];

export const statusesOf = (points: readonly Point[]): PublishedStatus[] =>
  statusOrder.filter((status) => points.some((point) => point.status === status));

/** The figures of a measure for these months, and what a calculation says about where it is from. */
export function collect(
  { measure, points }: SeriesView,
  months: readonly string[],
): Omit<Calculation, 'value'> {
  const asked = [...new Set(months)].sort();
  const found = asked.flatMap((month) => points.get(month) ?? []);
  return {
    measures: [measure.id],
    unit: measure.unit,
    digits: measure.digits,
    asked,
    used: found.map((point) => point.month),
    missing: asked.filter((month) => !points.has(month)),
    points: found,
    statuses: statusesOf(found),
    notes: [],
  };
}

/** The same for a result that is worked out from two others. */
export function joinAll(a: Calculation, b: Calculation): Omit<Calculation, 'value'> {
  const months = (key: 'asked' | 'used' | 'missing') => [...new Set([...a[key], ...b[key]])].sort();
  const points = [...new Set([...a.points, ...b.points])].sort((x, y) =>
    x.month < y.month ? -1 : 1,
  );
  return {
    measures: [...new Set([...a.measures, ...b.measures])],
    unit: a.unit,
    digits: Math.max(a.digits, b.digits),
    asked: months('asked'),
    used: months('used'),
    missing: months('missing'),
    points,
    statuses: statusesOf(points),
    notes: [...new Set([...a.notes, ...b.notes])],
  };
}
