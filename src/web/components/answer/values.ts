// How the values in an answer are written. The assistant gives a number, its unit and its digits.
import type { Cell, Column } from '../../../assistant/contract.ts';
import { formatMoney, formatNumber, formatQuantity, type Money } from '../../../shared/format.ts';
import { formatPeriod, isPeriod } from '../../../shared/periods.ts';
import { amountInWords } from '../../../shared/words.ts';

const currencies: Readonly<Record<string, Money['currency']>> = {
  naira: 'NGN',
  NGN: 'NGN',
  US$: 'USD',
  USD: 'USD',
};

const currencyOf = (unit: string) =>
  Object.hasOwn(currencies, unit) ? currencies[unit] : undefined;

/** As many decimals as the number has, when the answer does not say how many to show. */
export const digitsOf = (value: number): number =>
  Math.min(10, /\.(\d+)$/.exec(String(value))?.[1]?.length ?? 0);

/** The unit of a price that is written in words, as in the title of an answer. */
const priceUnit = 'US$/barrel';

/** "1,716.74 kb/d", "US$27.90 a barrel", "₦5,500", "7.5%" or "31". */
export function writeValue(value: number, unit = '', digits = digitsOf(value)): string {
  const currency = currencyOf(unit);
  if (currency) return formatMoney(value, currency);
  if (unit === priceUnit) return amountInWords(value, { unit, digits });
  return unit ? formatQuantity(value, unit, digits) : formatNumber(value, digits);
}

/** An amount of money has no figure where none is stated. A month without a figure is another thing. */
export const isMoney = ({ kind, unit = '' }: Column): boolean =>
  kind === 'number' && currencyOf(unit) !== undefined;

/** Units whose sign stands at every number, such as "₦5,500" and "7.5%". */
const isSign = (unit: string) => unit === '%' || currencyOf(unit) !== undefined;

/** The head of a column names the unit, unless it stands in every cell or in the name: "Rigs". */
export const writeHead = ({ label, unit = '' }: Column): string =>
  !unit || isSign(unit) || label.toLowerCase().includes(unit.toLowerCase())
    ? label
    : `${label}, ${unit}`;

/** Null where there is nothing to show. */
export function writeCell(cell: Cell, { kind, unit = '', digits }: Column): string | null {
  if (cell === null) return null;
  if (typeof cell === 'number')
    return kind === 'month' ? String(cell) : writeValue(cell, isSign(unit) ? unit : '', digits);
  return isPeriod(cell) ? formatPeriod(cell) : cell;
}
