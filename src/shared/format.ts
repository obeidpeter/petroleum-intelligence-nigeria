export const formatNumber = (value: number, digits = 2): string =>
  value.toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const smallNumbers = 'no one two three four five six seven eight nine ten'.split(' ');

/** "five layers", "one layer" or "12 layers", for a noun whose plural ends in s. */
export const formatCount = (count: number, noun: string): string =>
  `${smallNumbers[count] ?? count} ${noun}${count === 1 ? '' : 's'}`;

/** "23 December 2026" for "2026-12-23". Throws a RangeError when the text is not a date. */
export const formatDate = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

/** "₦2.5m" or "₦800k". Meant for the rounded amounts in the business routes. */
export const formatNaira = (amount: number): string =>
  amount >= 1_000_000 ? `₦${amount / 1_000_000}m` : `₦${amount / 1000}k`;

export const formatNairaRange = ([low, high]: readonly [low: number, high: number]): string =>
  `${formatNaira(low)}–${formatNaira(high)}`;
