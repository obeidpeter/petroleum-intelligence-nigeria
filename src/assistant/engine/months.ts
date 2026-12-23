import { formatPeriod, formatPeriods, periodRange } from '../../shared/periods.ts';
import type { PeriodValue, SeriesView } from '../contract.ts';

/**
 * The months that a period means for a measure, in order. They need not be published: "2026" is
 * twelve months, whatever has a figure. Without a period, it is every month the measure covers.
 * Empty when the measure has no figures, or none so late.
 */
export function monthsAskedFor(period: PeriodValue | undefined, view: SeriesView): string[] {
  const { first, latest } = view;
  switch (period?.form) {
    case 'month':
      return [period.month];
    case 'latest':
      return latest ? [latest] : [];
    case 'last':
      return view.months.slice(-period.count);
    case 'span': {
      const to = period.to === 'latest' ? latest : period.to;
      return to && period.from <= to ? periodRange(period.from, to) : [];
    }
    case 'unread':
      throw new Error('A period that was not read has no months. An intent must not use it');
    case 'all':
    case undefined:
      return first && latest ? periodRange(first, latest) : [];
  }
}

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

export function whyAbsent(month: string, { first, latest }: SeriesView, now: string): Absence {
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
        return `The source has no figure for ${names}.`;
    }
  });
}
