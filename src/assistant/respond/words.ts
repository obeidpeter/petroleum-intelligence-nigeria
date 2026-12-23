// Words for titles, for the line that says how a question was read, and for figures. Every intent
// uses these, so that all answers sound alike.
import { formatNumber } from '../../shared/format.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Calculation, PeriodValue, SeriesView } from '../contract.ts';
import type { Change } from '../engine/index.ts';
import { formatPeriod, formatPeriods } from '../../shared/periods.ts';

/** "a", "a and b", "a, b and c". */
export function listOf(items: readonly string[], joint = 'and'): string {
  const last = items.at(-1) ?? '';
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} ${joint} ${last}` : last;
}

/** For use inside a sentence: "gross gas production", but "LPG supply" and "Bonny Light". */
export const lowerFirst = (name: string): string =>
  /^\p{Lu}(?=\p{Ll}*(?: \P{Lu}| ?$))/u.test(name) ? name[0]?.toLowerCase() + name.slice(1) : name;

export const upperFirst = (text: string): string => (text[0]?.toUpperCase() ?? '') + text.slice(1);

/** "1,687.71 kb/d", "38.2%", "17 rigs". */
export const figure = (value: number, unit: string, digits: number): string =>
  `${formatNumber(value, digits)}${unit === '%' ? '' : ' '}${unit}`;

/** The result of a calculation as text. Only for one that has a result. */
export function resultText({ value, unit, digits }: Calculation): string {
  if (value === null) throw new RangeError('This calculation has no result');
  return figure(value, unit, digits);
}

/** "up 18.66 kb/d (1.12%)", "down 5.00 rigs" or "unchanged". */
export function changeText({ value, unit, digits, direction, percent }: Change): string {
  if (value === null) throw new RangeError('This calculation has no result');
  if (value === 0 || !direction || direction === 'unchanged') return 'unchanged';
  // A change of a percentage is in percentage points. "5%" could mean a twentieth of it.
  const size =
    unit === '%'
      ? `${formatNumber(Math.abs(value), digits)} percentage points`
      : figure(Math.abs(value), unit, digits);
  const share =
    unit === '%' || percent === undefined ? '' : ` (${figure(Math.abs(percent), '%', 2)})`;
  return `${direction} ${size}${share}`;
}

/**
 * A period in words for a measure: "November 2026, the latest month", "January to June 2026". For
 * a period without a month in it, such as "ever", it names the months that this means.
 */
export function periodText(
  period: PeriodValue | undefined,
  months: readonly string[],
  view: SeriesView,
): string {
  const names = formatPeriods(months);
  if (period?.form === 'latest') return `${names}, the latest published month`;
  if (period?.form === 'span' && period.label) return `${period.label} (${names})`;
  const isAll = months[0] === view.first && months.at(-1) === view.latest;
  return !period && isAll && months.length > 1 ? `${names}, every month on this site` : names;
}

/** "Oil and condensate, November 2026." The first line of almost every answer about figures. */
export const headline = (subject: string, period: string): string =>
  `${upperFirst(subject)}${period ? `, ${period}` : ''}`;

/** A complete question about one figure. The assistant understands it as it is. */
export const questionFor = ({ name }: Measure, month?: string): string =>
  month
    ? `What is the figure for ${lowerFirst(name)} in ${formatPeriod(month)}?`
    : `What is the latest figure for ${lowerFirst(name)}?`;
