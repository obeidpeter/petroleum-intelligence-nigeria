// What a chart says in words: the sentence above it, the notes below it, and what a screen reader
// hears for a month.
import { statusWords } from '../../../shared/coverage.ts';
import { formatList } from '../../../shared/format.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod, formatPeriods, formatPeriodSpan } from '../../../shared/periods.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { upperFirst } from '../../../shared/words.ts';
import {
  spanOf,
  type ChartFigures,
  type ChartMode,
  type ChartMonth,
  type PlottedMeasure,
} from './figures.ts';
import type { Frame } from './plan.ts';

type Figure = ChartMonth & { value: number };
const hasFigure = (month: ChartMonth): month is Figure => month.value !== null;

const modeWords: Record<Exclude<ChartMode, 'value'>, string> = {
  index: 'index',
  yoy: 'change from the same month a year earlier',
  mom: 'change from the month before',
};

/** "Oil and condensate, Crude oil": what a chart shows, for a caption or a file. */
export const namesOf = ({ measures }: Pick<ChartFigures, 'measures'>): string =>
  measures.map(({ name }) => name).join(', ');

/** "Bscf/d, billion standard cubic feet a day": a unit above its plot, where there are several. */
export const nameUnit = (unit: string): string =>
  spellOutUnit(unit) === unit ? unit : `${unit}, ${spellOutUnit(unit)}`;

/**
 * "Crude oil, kb/d", "Crude oil, index (February 2024 = 100)" or "Crude oil, change from the month
 * before, %": what the numbers of a measure are, for a file that is read without its chart.
 */
export function nameFigures(
  { mode, base }: Pick<ChartFigures, 'mode' | 'base'>,
  { name, unit }: Pick<PlottedMeasure, 'name' | 'unit'>,
): string {
  const about = {
    value: unit,
    index: base ? `index (${formatPeriod(base)} = 100)` : modeWords.index,
    yoy: `${modeWords.yoy}, ${unit}`,
    mom: `${modeWords.mom}, ${unit}`,
  };
  return [name, about[mode]].filter(Boolean).join(', ');
}

/** "January 2024 to November 2026, change from the month before" */
export function describeRange(figures: ChartFigures): string {
  const { mode } = figures;
  const { first, last } = spanOf(figures);
  const span = formatPeriodSpan(first, last);
  return mode === 'value' ? span : `${span}, ${modeWords[mode]}`;
}

/** The place of the month that a chart shows first: the newest one that all measures have. */
export function newestMonth({ periods, measures }: ChartFigures): number {
  const newestWith = (fits: (index: number) => boolean) =>
    periods.reduce((newest, _, index) => (fits(index) ? index : newest), -1);
  const isThere = (index: number) => (measure: PlottedMeasure) =>
    (measure.months[index]?.value ?? null) !== null;
  const shared = newestWith((index) => measures.every(isThere(index)));
  const any = shared < 0 ? newestWith((index) => measures.some(isThere(index))) : shared;
  return any < 0 ? periods.length - 1 : any;
}

/** "1,716.74 kb/d", or why there is no figure: "not published yet". */
export const sayMonth = (measure: PlottedMeasure, index: number): string => {
  const month = measure.months[index];
  if (!month) return statusWords.missing;
  return month.value === null
    ? (month.why ?? statusWords[month.status])
    : measure.writeFull(month.value);
};

/** The status that all of them have in a month, or undefined when they differ. */
export function sharedStatus(
  measures: readonly PlottedMeasure[],
  index: number,
): MonthStatus | undefined {
  const [first, ...others] = measures.map(({ months }) => months[index]);
  if (!first) return undefined;
  // Two reasons for a missing figure can have one status, so the words decide.
  return others.every((month) => month?.status === first.status && month.why === first.why)
    ? first.status
    : undefined;
}

/** For a screen reader: "November 2026, provisional. Oil and condensate: 1,716.74 kb/d." */
export function speakMonth({ periods, measures }: ChartFigures, index: number): string {
  const shared = sharedStatus(measures, index);
  const month = formatPeriod(periods[index] ?? '');
  return [
    shared && measures.some(({ months }) => months[index]?.value !== null)
      ? `${month}, ${statusWords[shared]}`
      : month,
    ...measures.map((measure) => {
      const { value, status } = measure.months[index] ?? {};
      const own = shared || value === null || !status ? '' : `, ${statusWords[status]}`;
      return `${measure.name}: ${sayMonth(measure, index)}${own}`;
    }),
  ].join('. ');
}

/**
 * The newest figure of each measure with its highest and lowest months: "Crude oil: 1,522.42 kb/d
 * in November 2026, provisional. Highest in June 2026 at 1,555.22 kb/d, …". Three or more measures
 * get the months only, because the figures would bury them. Empty when there are no figures.
 */
export function summarize(figures: ChartFigures): string {
  const { measures, mode, base } = figures;
  const drawn = measures.filter(({ noLine }) => !noLine);
  if (!drawn.some(({ months }) => months.some(hasFigure))) return '';
  const own = drawn.map((measure) => {
    const { name, writeFull, months } = measure;
    const present = months.filter(hasFigure);
    const newest = present.at(-1);
    if (!newest) return `${name}: ${reasonsFor(measure)}.`;
    const values = present.map(({ value }) => value);
    const [most, least] = [Math.max(...values), Math.min(...values)];
    const at = (value: number) => {
      const same = present.filter((month) => month.value === value).map(({ period }) => period);
      return `in ${same.length > 3 ? `${same.length} months` : formatPeriods(same)}`;
    };
    const isShort = drawn.length > 2;
    const now = `${name}: ${writeFull(newest.value)} in ${formatPeriod(newest.period)}, ${statusWords[newest.status]}.`;
    if (present.length < 3 || most === least) return now;
    if (isShort) return `${name}: highest ${at(most)}, lowest ${at(least)}.`;
    return `${now} Highest ${at(most)} at ${writeFull(most)}, lowest ${at(least)} at ${writeFull(least)}.`;
  });
  const about = {
    value: [],
    index: base ? [`Index, 100 in ${formatPeriod(base)}.`] : [],
    yoy: [`${upperFirst(modeWords.yoy)}.`],
    mom: [`${upperFirst(modeWords.mom)}.`],
  };
  return [...about[mode], ...own].join(' ');
}

/** What a reader has to know to read the lines right, as sentences. */
export function notesFor(figures: ChartFigures, frames: readonly Frame[]): string[] {
  if (!frames.length) return [];
  return [...noteOnMode(figures), ...noteOnAxes(figures, frames), ...notesOnGaps(figures)];
}

function noteOnMode({ mode, base, measures }: ChartFigures): string[] {
  if (mode === 'yoy' || mode === 'mom') return ['The strong line is zero: no change.'];
  if (mode !== 'index' || !base) return [];
  const all = measures.length > 1 ? ', the first month that all of them have' : '';
  return [`Every line is 100 in ${formatPeriod(base)}${all}.`];
}

/** Whether an axis of the frames starts above zero, so that a chart can offer to change it. */
export const startsAboveZero = (frames: readonly Frame[]): boolean =>
  frames.some(({ scale }) => scale.low > 0);

function noteOnAxes({ mode }: ChartFigures, frames: readonly Frame[]): string[] {
  if (mode === 'yoy' || mode === 'mom') return [];
  const starts = frames.flatMap(({ scale, measures: [measure] }) => {
    const [tick] = scale.ticks;
    if (scale.low <= 0 || !tick || !measure) return [];
    // The unit of a share stands at the number already.
    return [measure.unit && measure.unit !== '%' ? `${tick.label} ${measure.unit}` : tick.label];
  });
  const axis = frames.length > 1 ? 'axes start' : 'axis starts';
  if (!starts.length) return [`The ${axis} at zero.`];
  if (starts.length === frames.length)
    return [`The ${axis} at ${formatList([...new Set(starts)])}, not at zero.`];
  return [`Not every axis starts at zero: ${formatList(starts)}.`];
}

/** Why a measure has no figure at all: "before the first month on record". */
export const reasonsFor = ({ months }: PlottedMeasure): string =>
  formatList([...new Set(months.map(({ why }) => why ?? statusWords.missing))]);

function notesOnGaps(figures: ChartFigures): string[] {
  const drawn = figures.measures.filter(({ noLine }) => !noLine);
  return drawn.flatMap((measure) => {
    const { months, name } = measure;
    if (!months.some(hasFigure)) return `${name} has no line: ${reasonsFor(measure)}.`;
    const present = months.filter(hasFigure).map(({ period }) => period);
    const [first = '', last = ''] = [present[0], present.at(-1)];
    // What is still to come after the last figure has its own line in the chart.
    const gaps = months.filter(
      ({ period, value, status }) =>
        value === null && period > first && (period < last || status === 'missing'),
    );
    if (!gaps.length) return [];
    const reasons = [...new Set(gaps.map(({ why }) => why ?? statusWords.missing))];
    return reasons.map((reason) => {
      const periods = gaps.filter(({ why }) => (why ?? statusWords.missing) === reason);
      return `${name}: ${reason} for ${formatPeriods(periods.map(({ period }) => period))}.`;
    });
  });
}
