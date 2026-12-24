// Making a format takes far longer than using it, so each is made once.
const numberFormats = new Map<number, Intl.NumberFormat>();
let longDate: Intl.DateTimeFormat | undefined;

export function formatNumber(value: number, digits = 2): string {
  const known = numberFormats.get(digits);
  const format =
    known ??
    new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  if (!known) numberFormats.set(digits, format);
  return format.format(value);
}

const smallNumbers = 'no one two three four five six seven eight nine ten'.split(' ');

/** "five layers", "one layer" or "12 layers", for a noun whose plural ends in s. */
export const formatCount = (count: number, noun: string): string =>
  `${smallNumbers[count] ?? count} ${noun}${count === 1 ? '' : 's'}`;

/** "23 December 2026" for "2026-12-23". Throws a RangeError when the text is not a date. */
export const formatDate = (date: string): string =>
  (longDate ??= new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })).format(
    new Date(date),
  );

export type Currency = 'NGN' | 'USD';
const currencySigns: Record<Currency, string> = { NGN: '₦', USD: 'US$' };

/** "₦5,500", "US$10,500" or "₦0.50": the whole amount, the way all texts on the site write it. */
export const formatMoney = (amount: number, currency: Currency): string =>
  `${amount < 0 ? '-' : ''}${currencySigns[currency]}${formatNumber(Math.abs(amount), Number.isInteger(amount) ? 0 : 2)}`;

/** "₦5,500 to ₦10,000", or one amount when both are the same. */
export const formatMoneyRange = (low: number, high: number, currency: Currency): string =>
  low === high
    ? formatMoney(low, currency)
    : `${formatMoney(low, currency)} to ${formatMoney(high, currency)}`;

/** "₦2.5m" or "₦800k", where there is no room for more. Only for rounded amounts of 1,000 up. */
export const formatNaira = (amount: number): string =>
  amount >= 1_000_000 ? `₦${amount / 1_000_000}m` : `₦${amount / 1000}k`;

export const formatNairaRange = ([low, high]: readonly [low: number, high: number]): string =>
  `${formatNaira(low)}–${formatNaira(high)}`;
