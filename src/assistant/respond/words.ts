// Words for titles, for the line that says how a question was read, and for figures. Every intent
// uses these, so that all answers sound alike.
import { formatNumber } from '../../shared/format.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Calculation, OperationValue, PeriodValue, Point, SeriesView } from '../contract.ts';
import { monthsAskedFor, type Change, type Group } from '../engine/index.ts';
import { formatPeriod, formatPeriods } from '../../shared/periods.ts';
import { isActivity } from '../lexicon/roots.ts';
import { quantityWords } from '../lexicon/words.ts';
import { unique } from '../../shared/unique.ts';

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
  lowerFirst(shortName);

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

export const capital = (text: string): string => (text[0]?.toUpperCase() ?? '') + text.slice(1);

/**
 * For a label in the middle of a sentence: "mining lease" and "domestic LPG", but "LPG refilling
 * plant" and "National Data Repository".
 */
export const lowerFirst = (text: string): string =>
  /^\p{Lu}(?=[\p{Ll}-]*(?:,| \P{Lu}| \p{Lu}{2}| ?$))/u.test(text)
    ? (text[0]?.toLowerCase() ?? '') + text.slice(1)
    : text;

/** "Is" or "are" after the name of a measure: "petrol imports are", "gas is". */
export const isOrAre = (name: string): string => (/(port|rig|sale)s$/.test(name) ? 'are' : 'is');

/** One way to write each unit, whatever a source or a question calls it. */
const spelling: Readonly<Record<string, string>> = {
  'thousand barrels a day': 'kb/d',
  'mb/d': 'million barrels a day',
};

/** "1,687.71 kb/d", "38.2%", "17 rigs", "1 rig", "US$87.93 a barrel". */
export function figure(value: number, unit: string, digits: number): string {
  const [, per] = /^US\$(?:\/(.+))?$/.exec(unit) ?? [];
  const number = formatNumber(Math.abs(value), digits);
  const sign = value < 0 ? '-' : '';
  if (unit.startsWith('US$')) return `${sign}US$${number}${per ? ` a ${per}` : ''}`;
  const own = spelling[unit] ?? unit;
  const name =
    number === '1' && /^(rigs|days|barrels|litres|tonnes)$/.test(own) ? own.slice(0, -1) : own;
  return `${sign}${number}${unit === '%' ? '' : ' '}${name}`;
}

/** A figure of the question, the way it was written: "1.75 million barrels a day", "40". */
export const amountText = (value: number, unit = ''): string =>
  figure(value, unit, Math.min(4, String(value).split('.')[1]?.length ?? 0)).trim();

/** The figure of one month: "1,735.40 kb/d in June 2026". */
export const monthText = (
  { unit, digits }: Pick<Measure, 'unit' | 'digits'>,
  { month, value }: Pick<Point, 'month' | 'value'>,
): string => `${figure(value, unit, digits)} in ${formatPeriod(month)}`;

const ordinals = 'second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');

/** "highest", "second highest", "12th lowest". */
export function placeText(place: number, order: 'highest' | 'lowest'): string {
  if (place === 1) return order;
  const ending = place % 100 > 10 && place % 100 < 14 ? 0 : place % 10;
  return `${ordinals[place - 2] ?? `${place}${['th', 'st', 'nd', 'rd'][ending] ?? 'th'}`} ${order}`;
}

/** The result of a calculation as text. Throws for one without a result, see sayResult(). */
export function textOf({ value, unit, digits }: Calculation): string {
  if (value === null) throw new RangeError('This calculation has no result');
  return figure(value, unit, digits);
}

/** An average of monthly volumes says so, because it is no average of days. */
export const averageText = (result: Calculation, { measure }: SeriesView): string =>
  `${textOf(result)}${measure.quantity === 'volume' ? ' a month' : ''}`;

/** "1,389.81 kb/d in September 2025". With several equal months, it names all of them. */
export const placedText = ({ measure, points }: SeriesView, months: readonly string[]): string =>
  `${monthText(measure, points.get(months[0] ?? '') as Point)}${months.length > 1 ? ` (also in ${listOf(months.slice(1).map((month) => formatPeriod(month)))})` : ''}`;

/**
 * The words for a result, or the sentence that says why there is none. A month that is missing is
 * no mistake, so use this wherever one can be: sayResult(compare(may, june), changeText).
 */
export const sayResult = <Result extends Calculation>(
  result: Result,
  say: (result: Result) => string = textOf,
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
  const isOpen = !period || period.form === 'all';
  return isOpen && isAll && months.length > 1 ? `${names}, every month on this site` : names;
}

/**
 * The name of a quarter or a year when all or nothing of it is published, and otherwise the months
 * that are: "2025", but "January to November 2026".
 */
export function groupText({ label, months, size }: Group, { points }: SeriesView): string {
  const used = months.filter((month) => points.has(month));
  const isWhole = months.length === size && (used.length === size || !used.length);
  return label && isWhole ? label : formatPeriods(used.length ? used : months);
}

/** A period after the name of a measure: "in 2025", "since June 2026", "in the last 6 months". */
export function whenText(period: PeriodValue): string {
  if (period.form === 'month') return `in ${formatPeriod(period.month)}`;
  if (period.form === 'last') return `in the last ${period.count} months`;
  if (period.form !== 'span') return '';
  const { from, to, label } = period;
  if (label && /\d$/.test(label)) return `in ${label}`;
  if (from === 'first') return `until ${formatPeriod(to)}`;
  return to === 'latest'
    ? `since ${formatPeriod(from)}`
    : `from ${formatPeriod(from)} to ${formatPeriod(to)}`;
}

/** All times of a question, as they were read: "2025 (January to December 2025) without June 2025". */
export function periodsText(
  periods: readonly (PeriodValue | undefined)[],
  without: readonly PeriodValue[],
  view: SeriesView,
): string {
  const monthsOf = (values: typeof periods) =>
    formatPeriods(unique(values.flatMap((value) => monthsAskedFor(value, view))).sort());
  const text = periods.every((period) => period?.form === 'month')
    ? monthsOf(periods)
    : listOf(periods.map((period) => periodText(period, monthsAskedFor(period, view), view)));
  return `${text}${without.length ? ` without ${monthsOf(without)}` : ''}`;
}

/** "Rivers State", where the records say "Rivers", so that nobody thinks of water. */
export const stateText = (name: string): string =>
  /Territory$/.test(name) ? name : `${name} State`;

/** "Oil and condensate, November 2026." The first line of almost every answer about figures. */
export const headline = (subject: string, period: string): string =>
  `${capital(subject)}${period ? `, ${period}` : ''}`;

/** "June" next to "July 2026", and "June 2025" next to "July 2026". */
export const monthBeside = (month: string, other: string): string =>
  formatPeriod(month).slice(0, month.slice(0, 4) === other.slice(0, 4) ? -5 : undefined);

/** "June to July 2026", "June 2025 to June 2026". */
export const fromTo = (from: string, to: string): string =>
  `${monthBeside(from, to)} to ${formatPeriod(to)}`;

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

/** For a figure that no publisher gives, in the words of the question. */
export const noFigureFor = (words: string): string => `This site has no figure for "${words}"`;
