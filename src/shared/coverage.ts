// Which months a figure covers, and how final each of them is, in words. Coverage and status belong
// to one measure, never to a row that mixes measures.
import type { MonthStatus } from './measures.ts';
import {
  formatPeriod,
  formatPeriods,
  formatPeriodSpan,
  monthsBetween,
  parsePeriod,
} from './periods.ts';

export interface CoveredMonth {
  /** YYYY-MM. */
  period: string;
  status: MonthStatus;
}

/** The words for each status. They stand beside a mark and in the middle of sentences. */
export const statusWords: Record<MonthStatus, string> = {
  reported: 'reported',
  provisional: 'provisional',
  revised: 'revised',
  missing: 'no usable figure',
  not_yet_published: 'not published yet',
};

/** What each status means, for a legend or an explanation. data/guide/methods-statuses.json has more. */
export const statusMeanings: Record<MonthStatus, string> = {
  reported: 'The publisher printed the figure and did not call it provisional.',
  provisional: 'The figure can still change.',
  revised: 'A later document of the publisher replaced an earlier figure.',
  missing: 'The publisher’s file covers the month and has no figure that can be used.',
  not_yet_published: 'The publisher has not published a figure for the month.',
};

const hasFigure = ({ status }: CoveredMonth) =>
  status !== 'missing' && status !== 'not_yet_published';

export interface StatusGroup {
  status: MonthStatus;
  /** In order. */
  periods: string[];
}

/** The months of each status, in the order in which the statuses first appear. */
export function groupByStatus(months: readonly CoveredMonth[]): StatusGroup[] {
  const groups = new Map<MonthStatus, string[]>();
  for (const { period, status } of months) {
    const periods = groups.get(status);
    if (periods) periods.push(period);
    else groups.set(status, [period]);
  }
  return [...groups].map(([status, periods]) => ({ status, periods }));
}

/**
 * The months behind the figure of one year, for a cell of a yearly table: "Reported",
 * "Oct to Dec provisional", or "Jan to Aug, Jul to Aug provisional" when the year is not complete.
 * The row names the year, so the text leaves it out.
 */
export function describeYear(months: readonly CoveredMonth[]): string {
  const counted = months.filter(hasFigure);
  const [first] = counted;
  if (!first) return 'No figures';
  const { year } = parsePeriod(first.period);
  if (counted.some(({ period }) => parsePeriod(period).year !== year))
    throw new RangeError('These months are not of one year');
  const withoutYear = (periods: readonly string[]) =>
    formatPeriods(periods, 'short').replace(/ \d{4}$/, '');
  const open = groupByStatus(counted).filter(({ status }) => status !== 'reported');
  const statuses = open.map(({ status, periods }) =>
    periods.length === counted.length ? status : `${withoutYear(periods)} ${status}`,
  );
  const parts = [
    ...(counted.length < 12 ? [withoutYear(counted.map(({ period }) => period))] : []),
    ...(open.length ? statuses : ['reported']),
  ];
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * How final the figures are: "reported for January 2024 to December 2025, provisional for January
 * to November 2026". The component StatusSummary shows the same with the marks.
 */
export const describeStatuses = (months: readonly CoveredMonth[]): string =>
  groupByStatus(months)
    .map(({ status, periods }) => `${statusWords[status]} for ${formatPeriods(periods)}`)
    .join(', ');

// ---------- Months without a figure ----------

export type AbsenceReason =
  /** The publisher's file covers the month and has no figure that can be used. */
  | 'left-out'
  /** The month is over and nothing has come out. */
  | 'not-yet'
  /** The month has not ended, so there can be no figure. */
  | 'running'
  /** The month has not begun. */
  | 'to-come'
  /** Before the first month here. */
  | 'before';

export interface Absence {
  reason: AbsenceReason;
  /** In order. */
  periods: string[];
  /** Only for "before": the first month here that has a figure. */
  start?: string;
}

/**
 * The months without a figure and why, in the order in which the reasons first appear. `months` are
 * all months of the measure. For a part of them, or for months that the measure does not have, pass
 * `periods`: every month from one to another. Today is a date (YYYY-MM-DD).
 */
export function absencesOf(
  months: readonly CoveredMonth[],
  today: string,
  periods: readonly string[] = months.map(({ period }) => period),
): Absence[] {
  const statuses = new Map(months.map(({ period, status }) => [period, status]));
  const start = months.find(hasFigure)?.period;
  const current = today.slice(0, 7);
  const reasonFor = (period: string): AbsenceReason | undefined => {
    const status = statuses.get(period);
    if (status === 'missing') return 'left-out';
    if (status && status !== 'not_yet_published') return undefined;
    if (start && period < start) return 'before';
    if (period === current) return 'running';
    return period > current ? 'to-come' : 'not-yet';
  };
  const reasons = new Map<AbsenceReason, string[]>();
  for (const period of periods) {
    const reason = reasonFor(period);
    if (reason) reasons.set(reason, [...(reasons.get(reason) ?? []), period]);
  }
  return [...reasons].map(([reason, own]) => ({
    reason,
    periods: own,
    ...(reason === 'before' && start ? { start } : {}),
  }));
}

/** One sentence: "September to November 2026 are not published yet." */
export function describeAbsence({ reason, periods, start = '' }: Absence): string {
  const names = formatPeriods(periods);
  const are = periods.length > 1 ? 'are' : 'is';
  switch (reason) {
    case 'left-out':
      return `The publisher gives no usable figure for ${names}.`;
    case 'not-yet':
      return `${names} ${are} not published yet.`;
    case 'running':
      return `${names} is not published yet, because the month has not ended.`;
    case 'to-come':
      return `${names} ${are} still to come.`;
    case 'before':
      return `The figures on this site start in ${formatPeriod(start)}, so there are none for ${names}.`;
  }
}

/**
 * Which months have a figure, and why the others have none: "Every month from January 2024 to
 * November 2026 has a figure. December 2026 is not published yet, because the month has not ended."
 * The arguments are those of absencesOf().
 */
export function describeCoverage(
  months: readonly CoveredMonth[],
  today: string,
  periods: readonly string[] = months.map(({ period }) => period),
): string {
  const absences = absencesOf(months, today, periods);
  const absent = new Set(absences.flatMap((absence) => absence.periods));
  const present = periods.filter((period) => !absent.has(period));
  return [countMonths(present), ...absences.map(describeAbsence)].filter(Boolean).join(' ');
}

function countMonths(present: readonly string[]): string {
  const [first] = present;
  const last = present.at(-1);
  if (!first || !last) return 'No month has a figure.';
  const names = formatPeriodSpan(first, last);
  const span = monthsBetween(first, last) + 1;
  if (present.length < span)
    return `${present.length} of the ${span} months from ${names} have a figure.`;
  if (span > 2) return `Every month from ${names} has a figure.`;
  return `${names} ${span > 1 ? 'have' : 'has'} a figure.`;
}
