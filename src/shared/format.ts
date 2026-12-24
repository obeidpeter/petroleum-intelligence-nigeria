// How numbers, amounts and dates are written. There is one function for each kind of number, so that
// a table, a chart and a sentence never write the same figure in two ways.
import { daysInMonth } from './periods.ts';

// ---------- Numbers ----------

/** Making a formatter takes longer than writing a hundred numbers with it, so each is kept. */
const numberFormats = new Map<string, Intl.NumberFormat>();

function writeNumber(value: number, least: number, most: number): string {
  const key = `${least} ${most}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: least,
      maximumFractionDigits: most,
    });
    numberFormats.set(key, format);
  }
  return format.format(value);
}

/** "1,716.74". A negative number has a real minus sign, as wide as the plus. */
export function formatNumber(value: number, digits = 2): string {
  const text = writeNumber(Math.abs(value), digits, digits);
  // -0.001 is written as 0.00.
  return value < 0 && /[1-9]/.test(text) ? `−${text}` : text;
}

/** "1,716.74 kb/d", "7.5%", "31 rigs". Only the percent sign stands close to the number. */
export const formatQuantity = (value: number, unit: string, digits: number): string =>
  `${formatNumber(value, digits)}${unit === '%' ? '' : ' '}${unit}`;

/** A share of a whole, in percent: "7.5%". */
export const formatShare = (percent: number, digits = 1): string =>
  formatQuantity(percent, '%', digits);

/** An index, where the first month is 100: "103.4". */
export const formatIndex = (value: number): string => formatNumber(value, 1);

/** A difference between two figures, with its sign: "+29.03", "−0.5", "0.00". */
export function formatChange(difference: number, digits: number): string {
  const text = formatNumber(difference, digits);
  return difference > 0 && /[1-9]/.test(text) ? `+${text}` : text;
}

/** The same difference as a part of the earlier figure: "+1.7%", "−7.3%". */
export const formatPercentChange = (percent: number): string => `${formatChange(percent, 1)}%`;

const smallNumbers = 'no one two three four five six seven eight nine ten'.split(' ');

/** "five layers", "one layer" or "12 layers". Give the plural when it is not the noun with an s. */
export const formatCount = (count: number, noun: string, plural = `${noun}s`): string =>
  `${smallNumbers[count] ?? count} ${count === 1 ? noun : plural}`;

/** The size of a file to download: "312 bytes", "48 KB", "1.3 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  // 999,600 bytes would round to "1,000 KB".
  if (bytes < 999_500) return `${formatNumber(bytes / 1000, 0)} KB`;
  return `${formatNumber(bytes / 1_000_000, 1)} MB`;
}

const scales: readonly (readonly [size: number, name: string])[] = [
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
];

/**
 * A figure of any size with all of its digits and no more: "273 million", "43,500", "0.00629". It
 * is for a result that is already rounded to what is known. A published figure has formatNumber().
 */
export function formatAnySize(value: number): string {
  const size = Math.abs(value);
  if (size > 0 && size < 1e-12) return 'less than 0.000000000001';
  const [scale, name] = scales.find(([least]) => size >= least) ?? [1, ''];
  const text = writeNumber(size / scale, 0, 12);
  return `${value < 0 ? '−' : ''}${text}${name && ` ${name}`}`;
}

// ---------- Amounts of money ----------

const signs = { NGN: '₦', USD: 'US$' };

export interface Money {
  currency: keyof typeof signs;
  low: number;
  high: number;
}

/** "₦41,000", "US$10,500" or "US$0.50". */
export function formatMoney(amount: number, currency: Money['currency']): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const text = formatNumber(amount, digits);
  return text.startsWith('−') ? `−${signs[currency]}${text.slice(1)}` : signs[currency] + text;
}

/** "₦5,500", or "₦2,000 to ₦5,000" when the low and the high amount differ. */
export function formatMoneyRange(amount: Money): string;
export function formatMoneyRange(low: number, high: number, currency: Money['currency']): string;
export function formatMoneyRange(
  first: Money | number,
  last?: number,
  sign: Money['currency'] = 'NGN',
): string {
  const { currency, low, high } =
    typeof first === 'object' ? first : { currency: sign, low: first, high: last ?? first };
  return low === high
    ? formatMoney(low, currency)
    : `${formatMoney(low, currency)} to ${formatMoney(high, currency)}`;
}

/** "₦2.5m" or "₦800k", where there is no room for more. Only for rounded amounts of 1,000 up. */
export const formatNaira = (amount: number): string =>
  amount >= 1_000_000 ? `₦${amount / 1_000_000}m` : `₦${amount / 1000}k`;

export const formatNairaRange = ([low, high]: readonly [low: number, high: number]): string =>
  `${formatNaira(low)}–${formatNaira(high)}`;

// ---------- Dates ----------

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** The dates written so far. The records have a few hundred, and a page repeats many of them. */
const writtenDates = new Map<string, string>();

/** "23 December 2026" for "2026-12-23". Throws a RangeError when the text is not a date. */
export function formatDate(date: string): string {
  const text = writtenDates.get(date) ?? dateFormat.format(new Date(date));
  writtenDates.set(date, text);
  return text;
}

/**
 * Several days in a row: "11 to 13 January 2027", "28 January to 2 February 2027" or
 * "30 December 2026 to 2 January 2027". One day is written once.
 */
export function formatDateRange(from: string, to: string = from): string {
  if (from > to) throw new RangeError(`${from} is after ${to}`);
  const [start, end] = [formatDate(from), formatDate(to)];
  if (from === to) return end;
  const [day, month, year] = start.split(' ');
  if (from.slice(0, 7) === to.slice(0, 7)) return `${day} to ${end}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${day} ${month} to ${end}`;
  return `${day} ${month} ${year} to ${end}`;
}

/** How many days `to` is after `from`. Negative when it is before. */
export function daysBetween(from: string, to: string): number {
  const [start, end] = [from, to].map((date) => {
    const [year = '', month = '', day = ''] = date.split('-');
    if (!/^\d\d$/.test(day) || Number(day) < 1 || Number(day) > daysInMonth(`${year}-${month}`))
      throw new RangeError(`"${date}" is not a date (YYYY-MM-DD)`);
    return Date.UTC(Number(year), Number(month) - 1, Number(day));
  }) as [number, number];
  return (end - start) / 86_400_000;
}

/** How far a day is from today, both as YYYY-MM-DD: "in 23 days", "tomorrow", "12 days ago". */
export function formatDaysAway(date: string, today: string): string {
  const days = daysBetween(today, date);
  switch (days) {
    case 0:
      return 'today';
    case 1:
      return 'tomorrow';
    case -1:
      return 'yesterday';
  }
  const count = formatNumber(Math.abs(days), 0);
  return days > 0 ? `in ${count} days` : `${count} days ago`;
}

// ---------- Words around them ----------

/** "a", "a and b" or "a, b and c". */
export function formatList(items: readonly string[], joint: 'and' | 'or' = 'and'): string {
  const last = items.at(-1) ?? '';
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} ${joint} ${last}` : last;
}

/**
 * The place in a source, for use after its name: "page 2, row ABO" for "Page 2, row ABO". A name
 * keeps its capital: "Table 21", "Second Schedule" and "LPG plant" are left as they are.
 */
export const formatLocator = (locator: string): string =>
  /^(Pages?|Sections?|Regulations?|Paragraphs?|Items?|Entry|Entries|Rows?|Rule|Steps?|Articles?|Chapters?|Schedules?|Notes?|Interpretation|Introduction)\b/.test(
    locator,
  )
    ? locator.charAt(0).toLowerCase() + locator.slice(1)
    : locator;
