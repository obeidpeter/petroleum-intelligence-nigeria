// Words, blocks and tables for figures that are set against each other.
import { perDay } from '../../shared/conversion.ts';
import { daysInMonth, formatPeriod, formatPeriods, isPeriod } from '../../shared/periods.ts';
import type { Block, Calculation, Cell, Column, SeriesView } from '../contract.ts';
import {
  compare,
  max,
  mean,
  min,
  stepsOf,
  sumVolume,
  trend,
  viewIn,
  type Change,
  type Step,
} from '../engine/index.ts';
import { calcOf, prose } from './blocks.ts';
import { changeText, figure, fromTo, listOf, textOf } from './words.ts';
import { unique } from '../../shared/unique.ts';

/** A change with its words. That of a percentage is in points, so that nobody takes it for a share. */
export const changeCalc = (label: string, text: string, change: Change): Block =>
  calcOf(label, text, change.unit === '%' ? { ...change, unit: 'percentage points' } : change);

/** The change between two months: "January to March 2026: up 5 kb/d (1.00%)." */
export const changeBlock = (label: string, from: string, to: string, change: Change): Block =>
  changeCalc(label, `${fromTo(from, to)}: ${changeText(change)}.`, change);

/** The same as one or two blocks, with the percentage first when that was asked for. */
export const changeBlocks = (
  label: string,
  from: string,
  to: string,
  change: Change,
  percentFirst: boolean,
): Block[] => [
  ...(percentFirst ? percentBlock(change, formatPeriod(from), formatPeriod(to)) : []),
  changeBlock(label, from, to, change),
];

const comparatives = { up: 'higher', down: 'lower', unchanged: 'the same' };

/** For "June was ...": "24.87 kb/d (1.62%) higher", "1.62% (24.87 kb/d) higher" or "the same". */
export function differenceText(change: Change, percentFirst = false): string {
  const { direction = 'unchanged' } = change;
  const size = changeText(change, { percentFirst }).replace(/^(up|down) /, '');
  return `${change.value ? `${size} ` : ''}${comparatives[direction]}`;
}

/**
 * Puts "yes" or "no" before an answer, or "not up" behind it, when the question has a direction. The
 * direction in a question is only what the visitor thinks.
 */
export function judged(
  words: string,
  { direction }: Change,
  { claim, isYesNo }: { claim?: 'up' | 'down' | undefined; isYesNo: boolean },
  [up, down] = ['up', 'down'],
): string {
  if (!claim) return words;
  if (isYesNo) return `${direction === claim ? 'yes' : 'no'}, ${words}`;
  return direction === claim ? words : `${words}, not ${claim === 'up' ? up : down}`;
}

/** The change in percent as a figure of its own. A change of a percentage is in points only. */
export function percentBlock({ percent, unit }: Change, earlier: string, later: string): Block[] {
  if (unit === '%') return [];
  if (percent === undefined || percent === null)
    return [prose('In percent', `${earlier} was 0, so there is no percentage.`)];
  if (!percent) return [];
  const size = figure(Math.abs(percent), '%', 2);
  const text = `${later} was ${size} ${percent < 0 ? 'lower' : 'higher'} than ${earlier}.`;
  return [{ type: 'calc', label: 'In percent', text, value: percent, unit: '%', digits: 2 }];
}

/**
 * At the same pace, the longer of two times has the larger volume. This gives the change per day,
 * and nothing where the days are equal or the measure is no volume.
 */
export function dailyChange(
  view: SeriesView,
  earlier: readonly string[],
  later: readonly string[],
): Block[] {
  const { unit, display, quantity } = view.measure;
  const [a = 0, b = 0] = [earlier, later].map((months) =>
    months.reduce((days, month) => days + daysInMonth(month), 0),
  );
  const daily = viewIn(view, display?.perDay ? display.unit : perDay(unit));
  if (quantity !== 'volume' || a === b || !daily) return [];
  const [from, to] = [mean(daily, earlier), mean(daily, later)];
  const change = compare(from, to);
  if (change.value === null) return [];
  const text = `${formatPeriods(earlier)} has ${a} days and ${formatPeriods(later)} has ${b}. Divided by the days, it went from ${textOf(from)} to ${textOf(to)}: ${changeText(change)}.`;
  return [calcOf('Per day', text, change)];
}

/** For three or more months of a volume. For two, dailyChange() has the figures. */
export const lengthNote = ({ measure }: SeriesView, months: readonly string[]): Block[] =>
  measure.quantity === 'volume' && months.length > 2
    ? [
        prose(
          'Length of the months',
          'These are volumes of whole months. At the same pace, a month of 31 days has more than one of 28 or 30.',
        ),
      ]
    : [];

export interface TimeRow {
  /** A month as "2026-06", or the name of a year or a quarter. */
  name: string;
  value: number | null;
  /** On the row before it. */
  change?: Change | undefined;
  /** The published months in it, when these are not all. */
  part?: string | undefined;
}

/** A row for each time. The columns for changes and for months are there when a row has them. */
export function timesTable(
  label: string,
  { measure }: SeriesView,
  rows: readonly TimeRow[],
  { unit, digits }: Pick<Calculation, 'unit' | 'digits'> = measure,
): Block {
  const number = (name: string, own = unit, decimals = digits): Column => ({
    label: name,
    kind: 'number',
    unit: own,
    digits: decimals,
  });
  const isPercent = unit === '%';
  const [hasChange, hasPart] = [rows.some(({ change }) => change), rows.some(({ part }) => part)];
  return {
    type: 'table',
    label,
    columns: [
      { label: 'Time', kind: isPeriod(rows[0]?.name ?? '') ? 'month' : 'text' },
      number(measure.shortName),
      ...(hasChange ? [number('Change', isPercent ? 'percentage points' : unit)] : []),
      ...(hasChange && !isPercent ? [number('In percent', '%', 2)] : []),
      ...(hasPart ? [{ label: 'Months' }] : []),
    ],
    rows: rows.map(({ name, value, change, part }): Cell[] => [
      name,
      value,
      ...(hasChange ? [change?.value ?? null] : []),
      ...(hasChange && !isPercent ? [change?.percent ?? null] : []),
      ...(hasPart ? [part ?? 'All'] : []),
    ]),
  };
}

/** The change of each month on the one before it, see steps() in engine/. */
export const stepsTable = (label: string, view: SeriesView, list: readonly Step[]): Block =>
  timesTable(
    label,
    view,
    list.map((change) => ({ name: change.to.month, value: change.to.value, change })),
  );

/** The figures by month, or the average of every year where the months are too many to read. */
export function overTime(view: SeriesView, months: readonly string[]): Block {
  const { first = '', latest = '', points } = view;
  const shown = unique(months)
    .sort()
    .filter((month) => month >= first && month <= latest);
  if (shown.length <= 24)
    return timesTable(
      'By month',
      view,
      shown.map((name) => ({ name, value: points.get(name)?.value ?? null })),
    );
  const years = unique(shown.map((month) => month.slice(0, 4)));
  return timesTable(
    'Monthly average of each year',
    view,
    years.map((name) => {
      const { value, used } = mean(
        view,
        shown.filter((month) => month.startsWith(name)),
      );
      return { name, value, part: used.length < 12 ? formatPeriods(used) : undefined };
    }),
  );
}

const timesText = (count: number): string =>
  count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`;

/** How often a figure rose and fell: "up 6 times and down once, and unchanged twice". */
export const countText = (count: number, rises: number, falls: number): string =>
  `up ${timesText(rises)} and down ${timesText(falls)}${count > rises + falls ? `, and unchanged ${timesText(count - rises - falls)}` : ''}`;

/** "Higher in 10 of 12 months, and not in November and December 2025", as an answer to "every month?" */
export function everyMonthText(
  word: string,
  months: readonly string[],
  without: readonly string[],
): string {
  const [all, not] = [months.length, without.length];
  return not === all
    ? `no, ${word} in none of the ${all} months`
    : not
      ? `no, ${word} in ${all - not} of ${all} months, and not in ${formatPeriods(without)}`
      : `yes, ${word} in each of the ${all} months`;
}

/** The highest and the lowest of these months. */
export const extremes = (view: SeriesView, months: readonly string[]): Block[] =>
  [max(view, months), min(view, months)].map((result, index) => {
    const names = listOf(result.months.map((month) => formatPeriod(month)));
    return calcOf(index ? 'Lowest' : 'Highest', `${names}: ${textOf(result)}.`, result);
  });

/** The highest and the lowest month, how often the figure rose, the latest step, and a table. */
export function movement(view: SeriesView, months: readonly string[]): Block[] {
  const { rises, falls, points } = trend(view, months);
  const table = overTime(view, months);
  if (points.length < 3) return [table];
  const [last] = view.latest && months.includes(view.latest) ? stepsOf(view, [view.latest]) : [];
  const recent = last
    ? ` The latest step, ${fromTo(last.from.month, last.to.month)}: ${changeText(last)}.`
    : '';
  const text = `From one published month to the next it went ${countText(points.length - 1, rises, falls)}.${recent}`;
  return [
    ...extremes(view, months),
    prose('Ups and downs', text),
    table,
    ...lengthNote(view, months),
  ];
}

/** The total next to months that are set against each other, or why there is none. */
export function totalBlock(view: SeriesView, months: readonly string[]): Block {
  const total = sumVolume(view, months);
  const text = total.refusal ?? `${formatPeriods(total.used)}: ${textOf(total)}.`;
  return calcOf('Total', text, total);
}
