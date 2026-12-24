// Words for titles, for the line that says how a question was read, and for figures. Every intent
// uses these, so that all answers sound alike.
import { formatNumber } from '../../shared/format.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Calculation, OperationValue, PeriodValue, SeriesView } from '../contract.ts';
import type { Change } from '../engine/index.ts';
import { formatPeriod, formatPeriods } from '../../shared/periods.ts';

/** "a", "a and b", "a, b and c", and "oil and condensate, and gas". */
export function listOf(items: readonly string[], joint = 'and'): string {
  const last = items.at(-1) ?? '';
  const comma = items.length === 2 && items.some((item) => item.includes(' and ')) ? ',' : '';
  return items.length > 1 ? `${items.slice(0, -1).join(', ')}${comma} ${joint} ${last}` : last;
}

/**
 * The name of a measure inside a sentence: "crude oil", but "LPG supply" and "Bonny Light". Only
 * for measures. The names of places, companies and terms keep their capital: "Bonga field".
 */
export const nameInText = ({ shortName }: Pick<Measure, 'shortName'>): string =>
  /^\p{Lu}(?=[\p{Ll}-]*(?: \P{Lu}| \p{Lu}{2}| ?$))/u.test(shortName)
    ? shortName[0]?.toLowerCase() + shortName.slice(1)
    : shortName;

export const upperFirst = (text: string): string => (text[0]?.toUpperCase() ?? '') + text.slice(1);

/** "Is" or "are" after the name of a measure: "petrol imports are", "gas is". */
export const isOrAre = (name: string): string => (/(port|rig|sale)s$/.test(name) ? 'are' : 'is');

/** "1,687.71 kb/d", "38.2%", "17 rigs", "1 rig", "US$87.93 a barrel". */
export function figure(value: number, unit: string, digits: number): string {
  const [, per] = /^US\$(?:\/(.+))?$/.exec(unit) ?? [];
  const number = formatNumber(Math.abs(value), digits);
  const sign = value < 0 ? '-' : '';
  if (unit.startsWith('US$')) return `${sign}US$${number}${per ? ` a ${per}` : ''}`;
  const name = number === '1' && /^(rigs|days)$/.test(unit) ? unit.slice(0, -1) : unit;
  return `${sign}${number}${unit === '%' ? '' : ' '}${name}`;
}

/** The result of a calculation as text. Throws for one without a result, see sayResult(). */
export function resultText({ value, unit, digits }: Calculation): string {
  if (value === null) throw new RangeError('This calculation has no result');
  return figure(value, unit, digits);
}

/**
 * The words for a result, or the sentence that says why there is none. A month that is missing is
 * no mistake, so use this wherever one can be: sayResult(compare(may, june), changeText).
 */
export const sayResult = <Result extends Calculation>(
  result: Result,
  say: (result: Result) => string = resultText,
): string => (result.value === null ? (result.refusal ?? 'There is no result.') : say(result));

/**
 * "up 18.66 kb/d (1.12%)", "down 5 rigs (12.50%)" or "unchanged". With the percentage first, when
 * that was asked for: "up 1.12% (18.66 kb/d)". Throws for a change without a result, such as one from
 * a month that is not published, see sayResult().
 */
export function changeText(
  { value, unit, digits, direction, percent }: Change,
  { percentFirst = false }: { percentFirst?: boolean } = {},
): string {
  if (value === null) throw new RangeError('This calculation has no result');
  if (value === 0 || !direction || direction === 'unchanged') return 'unchanged';
  // A change of a percentage is in percentage points. "5%" could mean a twentieth of it.
  const size =
    unit === '%'
      ? `${formatNumber(Math.abs(value), digits)} percentage points`
      : figure(Math.abs(value), unit, digits);
  if (unit === '%' || percent === undefined) return `${direction} ${size}`;
  const share = figure(Math.abs(percent), '%', 2);
  return percentFirst ? `${direction} ${share} (${size})` : `${direction} ${size} (${share})`;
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
  if (period?.form === 'before-latest' && period.months === 1)
    return `${names}, the month before the latest published one`;
  if (period?.form === 'span' && period.label) return `${period.label} (${names})`;
  const isAll = months[0] === view.first && months.at(-1) === view.latest;
  return !period && isAll && months.length > 1 ? `${names}, every month on this site` : names;
}

/** "Oil and condensate, November 2026." The first line of almost every answer about figures. */
export const headline = (subject: string, period: string): string =>
  `${upperFirst(subject)}${period ? `, ${period}` : ''}`;

const operationNames: Record<Exclude<OperationValue['name'], 'unsupported'>, string> = {
  compare: 'Comparison of',
  difference: 'Change in',
  'largest-change': 'Largest change in',
  max: 'Highest',
  min: 'Lowest',
  rank: 'Ranking of',
  mean: 'Average',
  sum: 'Total',
  range: 'Range of',
  trend: 'Trend of',
  share: 'Share of',
  ratio: 'Ratio of',
  threshold: 'Months above or below a figure for',
  parts: 'Parts of',
  list: 'All months of',
};

/** "Average crude oil, January to June 2026": what was worked out, of what, and for which months. */
export const operationHeadline = (
  operation: Exclude<OperationValue['name'], 'unsupported'>,
  measures: readonly Pick<Measure, 'shortName'>[],
  period: string,
): string => headline(`${operationNames[operation]} ${listOf(measures.map(nameInText))}`, period);

/**
 * "Bonga, map record" or "LPG distribution, business route: permits": which record the reply is
 * about, and which part of it. The noun is that of the kind, see src/shared/kinds.ts.
 */
export const recordHeadline = (name: string, noun: string, part?: string): string =>
  `${name}, ${noun}${part ? `: ${part}` : ''}`;

/** A complete question about one figure. The assistant understands it as it is. */
export const questionFor = (measure: Pick<Measure, 'shortName'>, month?: string): string =>
  month
    ? `What is the figure for ${nameInText(measure)} in ${formatPeriod(month)}?`
    : `What is the latest figure for ${nameInText(measure)}?`;

/** The same for the change of a month against the one before it, or against a year before. */
export const changeQuestionFor = (
  measure: Pick<Measure, 'shortName'>,
  month: string,
  against: 'month-before' | 'year-before' = 'month-before',
): string =>
  against === 'month-before'
    ? `How did ${nameInText(measure)} change in ${formatPeriod(month)}?`
    : `What was the year-on-year change in ${nameInText(measure)} for ${formatPeriod(month)}?`;
