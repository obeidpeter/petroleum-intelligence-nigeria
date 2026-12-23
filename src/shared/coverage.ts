// Which months a figure covers, and how final each of them is, in words. Coverage and status belong
// to one measure, never to a row that mixes measures.
import type { MonthStatus } from './measures.ts';
import { formatPeriods, parsePeriod } from './periods.ts';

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
  missing: 'no figure printed',
  not_yet_published: 'not published yet',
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
