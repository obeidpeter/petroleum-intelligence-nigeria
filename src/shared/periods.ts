// A period is a calendar month written as YYYY-MM, from 2000-01 to 2099-12.
// Every function except isPeriod() throws a RangeError when it is given anything else.

export const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const isPeriod = (text: string): boolean => /^20\d\d-(0[1-9]|1[0-2])$/.test(text);

/** The month is 1 to 12. */
export function parsePeriod(period: string): { year: number; month: number } {
  if (!isPeriod(period)) throw new RangeError(`"${period}" is not a month (YYYY-MM)`);
  return { year: Number(period.slice(0, 4)), month: Number(period.slice(5)) };
}

export function toPeriod(year: number, month: number): string {
  const period = `${year}-${String(month).padStart(2, '0')}`;
  parsePeriod(period);
  return period;
}

/** "August 2026", or "Aug 2026" when short. */
export function formatPeriod(period: string, style: 'long' | 'short' = 'long'): string {
  const { year, month } = parsePeriod(period);
  const name = monthNames[month - 1] as string;
  return `${style === 'short' ? name.slice(0, 3) : name} ${year}`;
}

/**
 * Several months as one phrase: "June 2026", "July and August 2026", "January to November 2026",
 * "November 2025 to February 2026" or "January, March to May and August 2026". They must be sorted.
 */
export function formatPeriods(periods: readonly string[]): string {
  const runs: [first: string, last: string][] = [];
  for (const period of periods) {
    const run = runs.at(-1);
    if (run && monthsBetween(run[1], period) === 1) run[1] = period;
    else runs.push([period, period]);
  }
  // A year is written once, after the last month in it.
  const parts = runs.flatMap(([first, last]) =>
    monthsBetween(first, last) === 1
      ? [[first], [last]]
      : first === last
        ? [[first]]
        : [[first, last]],
  );
  const flat = parts.flat();
  let position = 0;
  const texts = parts.map((part) =>
    part
      .map((period) => {
        const next = flat[++position];
        const name = formatPeriod(period);
        return next?.slice(0, 4) === period.slice(0, 4) ? name.slice(0, -5) : name;
      })
      .join(' to '),
  );
  const end = texts.pop() ?? '';
  return texts.length ? `${texts.join(', ')} and ${end}` : end;
}

const monthNumber = (period: string) => {
  const { year, month } = parsePeriod(period);
  return year * 12 + month - 1;
};

/** How many months `to` is after `from`. Negative when it is before. */
export const monthsBetween = (from: string, to: string): number =>
  monthNumber(to) - monthNumber(from);

/** For sort(): earlier months first. */
export const comparePeriods = (a: string, b: string): number => monthsBetween(b, a);

export function addMonths(period: string, count: number): string {
  const number = monthNumber(period) + count;
  return toPeriod(Math.floor(number / 12), (((number % 12) + 12) % 12) + 1);
}

export function daysInMonth(period: string): number {
  const { year, month } = parsePeriod(period);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Every month from the first to the last, both included. */
export function periodRange(from: string, to: string): string[] {
  const length = monthsBetween(from, to) + 1;
  if (length < 1) throw new RangeError(`${from} is after ${to}`);
  return Array.from({ length }, (_, index) => addMonths(from, index));
}

/** "2026-Q3" for "2026-08". */
export function quarterOf(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${year}-Q${Math.ceil(month / 3)}`;
}

/** The three months of a quarter written as YYYY-Qn. */
export function quarterPeriods(quarter: string): string[] {
  if (!/^20\d\d-Q[1-4]$/.test(quarter))
    throw new RangeError(`"${quarter}" is not a quarter (YYYY-Qn)`);
  const first = toPeriod(Number(quarter.slice(0, 4)), Number(quarter.slice(6)) * 3 - 2);
  return periodRange(first, addMonths(first, 2));
}

/**
 * The name of whole years, halves and quarters, "2025", "H1 2026" and "Q2 2026", and otherwise the
 * months as formatPeriods() writes them. The months must follow each other.
 */
export function spanName(months: readonly string[]): string {
  const { length } = months;
  const letter = { 3: 'Q', 6: 'H', 12: '' }[length];
  if (letter === undefined) return formatPeriods(months);
  const { year, month } = parsePeriod(months[0] as string);
  if ((month - 1) % length) return formatPeriods(months);
  return letter ? `${letter}${(month - 1) / length + 1} ${year}` : `${year}`;
}

/** Every whole quarter (3 months) or year (12 months) that these months lie in. */
export function wholeSpans(months: readonly string[], length: 3 | 12): string[][] {
  const starts = months.map((it) => addMonths(it, -((parsePeriod(it).month - 1) % length)));
  return [...new Set(starts)].map((start) => periodRange(start, addMonths(start, length - 1)));
}
