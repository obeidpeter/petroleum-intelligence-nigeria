import {
  addMonths,
  formatPeriod,
  formatPeriods,
  monthsBetween,
  periodRange,
} from '../../shared/periods.ts';
import type { PeriodValue, SeriesView } from '../contract.ts';

/**
 * The months that a period means for a measure, in order. They need not be published: "2026" is
 * twelve months, whatever has a figure, and "the last twelve months" of a measure with ten are the
 * ten and the two before them. So the coverage of a result says what is missing. Without a period,
 * it is every month the measure covers. Empty only when the measure has no figures.
 *
 * A span that is open at one end stops at the first or the latest published month. When all of it
 * lies outside of them, as in "since January 2027", it is the one month that the question names, so
 * that a reply can say why there is no figure.
 */
export function monthsAskedFor(period: PeriodValue | undefined, view: SeriesView): string[] {
  const { first, latest } = view;
  if (period?.form === 'unread')
    throw new Error('A period that was not read has no months. An intent must not use it');
  if (period?.form === 'month') return [period.month];
  if (!first || !latest) return [];
  switch (period?.form) {
    case 'latest':
      return [latest];
    case 'before-latest':
      return [monthBefore(latest, period.months)];
    case 'last':
      return view.months.length >= period.count
        ? view.months.slice(-period.count)
        : periodRange(monthBefore(latest, period.count - 1), latest);
    case 'span': {
      const from = period.from === 'first' ? first : period.from;
      const to = period.to === 'latest' ? latest : period.to;
      if (from <= to) return periodRange(from, to);
      return [period.from === 'first' ? to : from];
    }
    default:
      return periodRange(first, latest);
  }
}

/** There are no months before 2000. */
const monthBefore = (month: string, count: number) =>
  addMonths(month, -Math.min(count, monthsBetween('2000-01', month)));

/** Why a month has no figure. The data may call all of these "missing". */
export type Absence =
  /** The month has not ended yet, so there can be no figure for it. */
  | 'future'
  /** After the latest published month. */
  | 'not-yet'
  /** Before the first month here. */
  | 'before'
  /** Between published months: the source has no figure. */
  | 'gap';

export function whyAbsent(
  month: string,
  { first, latest, measure }: SeriesView,
  now: string,
): Absence {
  if (measure.months.some(({ period, status }) => period === month && status === 'missing'))
    return 'gap';
  if (!latest || month > latest) return month < now.slice(0, 7) ? 'not-yet' : 'future';
  return first && month < first ? 'before' : 'gap';
}

/** Why these months have no figure, in a sentence for each reason. They must be sorted. */
export function describeAbsence(
  months: readonly string[],
  view: SeriesView,
  now: string,
): string[] {
  const reasons = new Map<string, string[]>();
  for (const month of months) {
    const reason = month === now.slice(0, 7) ? 'running' : whyAbsent(month, view, now);
    reasons.set(reason, [...(reasons.get(reason) ?? []), month]);
  }
  return [...reasons].map(([reason, own]) => {
    const names = formatPeriods(own);
    switch (reason) {
      case 'running':
        return `${names} is not published yet, because the month has not ended.`;
      case 'future':
        return `${names} ${own.length > 1 ? 'are' : 'is'} still to come.`;
      case 'not-yet':
        return `${names} ${own.length > 1 ? 'are' : 'is'} not published yet.`;
      case 'before':
        return `The figures on this site start in ${formatPeriod(view.first as string)}, so there are none for ${names}.`;
      default:
        return `The source has no usable figure for ${names}.`;
    }
  });
}
