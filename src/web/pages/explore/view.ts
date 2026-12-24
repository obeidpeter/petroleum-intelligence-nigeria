// What the explorer shows for the measures and the months that a reader has chosen.
import type { ChartFigures } from '../../components/chart/figures.ts';
import { compareMeasures, type ComparedMeasure } from '../../components/comparison/rows.ts';
import { linesOf, type LineNumber } from '../../components/line-key/lines.ts';
import { addMonths, comparePeriods, monthsBetween, parsePeriod } from '../../../shared/periods.ts';
import { hasFigure, sharedMonths, type ShownMeasure } from '../../../shared/shown.ts';
import { headline, nameInText } from '../../../shared/words.ts';
import { toTitle } from '../../lib/text.ts';
import { simplify } from '../../lib/words.ts';
import type { Choice } from './choices.ts';
import { usualMeasures, type Against, type ExplorerValues } from './parameters.ts';

export interface Range {
  from: string;
  to: string;
  /** The first and the newest month that any of the measures has a figure for. */
  first: string;
  last: string;
  /**
   * Where the page begins when the reader has not chosen: the first month that all measures have,
   * so that a short record beside a long one does not shrink to a corner of the chart.
   */
  start: string;
  /** Where the months would begin and end if the reader left that one of the two open. */
  usual: { from: string; to: string };
  /** The reader chose a first month that is after the last one. */
  isTurned: boolean;
}

/** The months to show. Undefined when none of the measures has a figure at all. */
export function rangeOf(
  measures: readonly ShownMeasure[],
  { from, to }: Pick<ExplorerValues, 'from' | 'to'>,
): Range | undefined {
  const periods = measures
    .flatMap(({ months }) => {
      const figures = months.filter(hasFigure);
      return [...figures.slice(0, 1), ...figures.slice(-1)].map(({ period }) => period);
    })
    .sort();
  const first = periods[0];
  const last = periods.at(-1);
  if (!first || !last) return undefined;
  const start = sharedMonths(measures)[0] ?? first;
  // An open end never lies on the wrong side of the month that the reader chose.
  const usual = { from: to && to < start ? least(first, to) : start, to: greatest(last, from) };
  const ends = { first, last, start, usual };
  if (from && to)
    return { from: least(from, to), to: greatest(from, to), ...ends, isTurned: from > to };
  return { from: from || usual.from, to: to || usual.to, ...ends, isTurned: false };
}

/** Every month that any of the measures has. An end that the page takes on its own stays open. */
export const wholeRange = ({ first, start }: Range): Pick<ExplorerValues, 'from' | 'to'> => ({
  from: first === start ? '' : first,
  to: '',
});

const least = (a: string, b: string) => (a < b ? a : b);
const greatest = (a: string, b: string) => (a > b ? a : b);

/** The newest month of a range for which each measure has a figure. */
export interface NewestMonths {
  /** The newest one that all of them have. Undefined when they share none. */
  shared?: string;
  /** In the order of the measures. Those without a figure in the range are left out. */
  each: readonly { measure: ShownMeasure; period: string }[];
}

export function newestMonths(
  measures: readonly ShownMeasure[],
  { from, to }: Pick<Range, 'from' | 'to'>,
): NewestMonths {
  const isShown = (period: string) => period >= from && period <= to;
  const shared = sharedMonths(measures).filter(isShown).at(-1);
  return {
    ...(shared ? { shared } : {}),
    each: measures.flatMap((measure) => {
      const period = measure.months
        .filter((month) => hasFigure(month) && isShown(month.period))
        .at(-1)?.period;
      return period ? [{ measure, period }] : [];
    }),
  };
}

/** The month to read: the chosen one, or the newest that all measures have, or that any has. */
export function monthToRead(
  chosen: string,
  { from, to }: Range,
  { shared, each }: NewestMonths,
): string {
  if (chosen && chosen >= from && chosen <= to) return chosen;
  return (
    shared ??
    each
      .map(({ period }) => period)
      .sort()
      .at(-1) ??
    to
  );
}

/** The month to compare it with. Undefined when there is none, such as before the first one shown. */
export function monthToCompare(
  month: string,
  against: Against,
  { from }: Range,
): string | undefined {
  if (against === 'first') return month === from ? undefined : from;
  const step = against === 'yoy' ? 12 : 1;
  // The calendar of this site begins in January 2000.
  return monthsBetween('2000-01', month) < step ? undefined : addMonths(month, -step);
}

/** Other official figures for a measure, as reconciledFigures() has them, in words. */
export interface OtherFigures {
  /** The table on record that has both sets. */
  table: { id: string; title: string };
  /** The document that gives them. */
  report: string;
  /** The averages of whole years: "1,615.34 kb/d". */
  years: readonly { year: number; figure: string }[];
  /** The months whose note says only what the table says. */
  told: readonly string[];
}
/** By the id of the measure. */
export type AllOthers = Readonly<Record<string, OtherFigures>>;

export interface NotedMonth {
  measure: string;
  /** In order. The months in a row with the same text are one entry. */
  periods: readonly string[];
  text: string;
  /** The table that has the figures the note is about. */
  table?: OtherFigures['table'];
}

/**
 * What the records say about the months shown, the newest first. With `others`, the notes that a
 * table on record says in full become one that leads to it.
 */
export function notesOn(
  measures: readonly ShownMeasure[],
  periods: readonly string[],
  others: AllOthers = {},
): NotedMonth[] {
  const shown = new Set(periods);
  return measures
    .flatMap((measure) => {
      const other = Object.hasOwn(others, measure.id) ? others[measure.id] : undefined;
      const inTable = `After reconciliation, the ${other?.report} gives other figures.`;
      const months = new Map<string, string[]>();
      for (const { period, note, revisionNote } of measure.months)
        if (shown.has(period))
          for (const text of [other?.told.includes(period) ? inTable : note, revisionNote])
            if (text) months.set(text, [...(months.get(text) ?? []), period]);
      return [...months].map(([text, own]): NotedMonth => ({
        measure: measure.shortName,
        periods: own,
        text,
        ...(other && text === inTable ? { table: other.table } : {}),
      }));
    })
    .sort((a, b) => comparePeriods(b.periods.at(-1) ?? '', a.periods.at(-1) ?? ''));
}

/** The measures whose name, meaning or other names have all of these words, or their beginnings. */
export function findChoices(choices: readonly Choice[], asked: string): readonly Choice[] {
  const words = simplify(asked).split(' ').filter(Boolean);
  if (!words.length) return choices;
  return choices.filter(({ name, group, words: others, about }) => {
    const own = ` ${simplify(`${name} ${group} ${others} ${about}`)}`;
    return words.every((word) => own.includes(` ${word}`));
  });
}

/** Every year that has one of the months from one to the other: [2024, 2025, 2026]. */
export function yearsBetween(from: string, to: string): number[] {
  const [first, last] = [parsePeriod(from).year, parsePeriod(to).year];
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** "Oil and condensate, crude oil": the measures as a title. */
export const titleOf = (measures: readonly Pick<ShownMeasure, 'shortName'>[]): string =>
  headline(measures.map(nameInText).join(', '), '');

/** The title of the page, for the tab and for search engines. */
export const pageTitleOf = (chosen: readonly Choice[]): string =>
  chosen.length && chosen.map(({ id }) => id).join() !== usualMeasures.join()
    ? toTitle(titleOf(chosen), ' by month')
    : 'Explore Nigeria’s oil, gas and fuel figures';

/** False when no month shown has a figure in this way, such as an index without a first month. */
export const hasSomething = ({ measures }: ChartFigures): boolean =>
  measures.some(({ months }) => months.some(({ value }) => value !== null));

/** Everything that depends on the measures, the range and the month. */
export interface Compared {
  month: string;
  /** The month that the page takes when the reader has not chosen one. */
  usual: string;
  newest: NewestMonths;
  against?: string | undefined;
  rows: ComparedMeasure[];
  lines: LineNumber[];
}

export function compare(
  measures: readonly ShownMeasure[],
  values: Pick<ExplorerValues, 'month' | 'with'>,
  range: Range,
  today: string,
): Compared {
  const newest = newestMonths(measures, range);
  const month = monthToRead(values.month, range, newest);
  const against = monthToCompare(month, values.with, range);
  return {
    ...{ month, against, newest },
    usual: monthToRead('', range, newest),
    rows: compareMeasures(measures, { month, against, today }),
    lines: linesOf(measures.map(({ id }) => id)),
  };
}
