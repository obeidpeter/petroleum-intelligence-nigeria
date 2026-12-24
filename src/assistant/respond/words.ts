// Words for titles, for the line that says how a question was read, and for figures. Every intent
// uses these, so that all answers sound alike.
import { formatNumber } from '../../shared/format.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Calculation, OperationValue, PeriodValue, SeriesView } from '../contract.ts';
import type { Change } from '../engine/index.ts';
import { formatPeriod, formatPeriods } from '../../shared/periods.ts';
import { isActivity } from '../lexicon/roots.ts';
import { quantityWords } from '../lexicon/words.ts';

/** "a", "a and b", "a, b and c". */
export function listOf(items: readonly string[], joint = 'and'): string {
  const last = items.at(-1) ?? '';
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} ${joint} ${last}` : last;
}

/**
 * The name of a measure inside a sentence: "crude oil", but "LPG supply" and "Bonny Light". Only
 * for measures. The names of places, companies and terms keep their capital: "Bonga field".
 */
export const nameInText = ({ shortName }: Pick<Measure, 'shortName'>): string =>
  /^\p{Lu}(?=\p{Ll}*(?: \P{Lu}| ?$))/u.test(shortName)
    ? shortName[0]?.toLowerCase() + shortName.slice(1)
    : shortName;

/**
 * The name with what is measured, for a sentence in which "crude oil fell" could be its price or its
 * stock: "crude oil production", "domestic gas sales", "petrol stock".
 */
export function measureInText(measure: Pick<Measure, 'name' | 'shortName' | 'group'>): string {
  const saysWhat = (name: string) =>
    !/[,(]/.test(name) &&
    name
      .toLowerCase()
      .split(' ')
      .some((word) => isActivity(word) || quantityWords.has(word));
  const { name, shortName, group } = measure;
  if (saysWhat(shortName)) return nameInText(measure);
  if (saysWhat(name)) return nameInText({ shortName: name });
  const isOutput = group === 'Oil production' && !shortName.includes('(');
  return `${nameInText(measure)}${isOutput ? ' production' : ''}`;
}

/** The sentences of a note or a paragraph from the data, each with its full stop. */
export const sentencesOf = (text: string): string[] => text.split(/(?<=\.) (?=\p{Lu})/u);

export const upperFirst = (text: string): string => (text[0]?.toUpperCase() ?? '') + text.slice(1);

/** "1,687.71 kb/d", "38.2%", "17 rigs", "US$87.93 a barrel". */
export function figure(value: number, unit: string, digits: number): string {
  const [, per] = /^US\$(?:\/(.+))?$/.exec(unit) ?? [];
  const number = formatNumber(Math.abs(value), digits);
  const sign = value < 0 ? '-' : '';
  if (unit.startsWith('US$')) return `${sign}US$${number}${per ? ` a ${per}` : ''}`;
  return `${sign}${number}${unit === '%' ? '' : ' '}${unit}`;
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
 * "up 18.66 kb/d (1.12%)", "down 5.00 rigs" or "unchanged". Throws for a change without a result,
 * such as one from a month that is not published, see sayResult().
 */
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
  if (period?.form === 'before-latest' && period.months === 1)
    return `${names}, the month before the latest published one`;
  if (period?.form === 'span' && period.label) return `${period.label} (${names})`;
  const isAll = months[0] === view.first && months.at(-1) === view.latest;
  return !period && isAll && months.length > 1 ? `${names}, every month on this site` : names;
}

/** "Rivers State", where the records say "Rivers", so that nobody thinks of water. */
export const stateText = (name: string): string =>
  /Territory$/.test(name) ? name : `${name} State`;

/** "Oil and condensate, November 2026." The first line of almost every answer about figures. */
export const headline = (subject: string, period: string): string =>
  `${upperFirst(subject)}${period ? `, ${period}` : ''}`;

/** "June to August 2026" and "December 2025 to January 2026", also for two months side by side. */
export const fromTo = (from: string, to: string): string =>
  `${from.slice(0, 4) === to.slice(0, 4) ? formatPeriod(from).slice(0, -5) : formatPeriod(from)} to ${formatPeriod(to)}`;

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
