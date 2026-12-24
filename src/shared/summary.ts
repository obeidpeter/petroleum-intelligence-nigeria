// What several pages say about one measure: its newest figure, how far that is from earlier ones, the
// lowest and the highest month, the average of each year, and the months without a figure.
import { yearlyAverages, type YearAverage } from './averages.ts';
import { compareMonths, type Comparison } from './change.ts';
import { absencesOf, type Absence } from './coverage.ts';
import { freshnessOf, type Freshness } from './freshness.ts';
import {
  addMonths,
  formatPeriod,
  formatPeriods,
  formatPeriodSpan,
  monthsBetween,
} from './periods.ts';
import { hasFigure, type FigureMonth, type ShownMeasure, type ShownMonth } from './shown.ts';
import { amountsInWords, explainUnit } from './words.ts';
import { formatQuantity } from './format.ts';

export interface Extreme {
  value: number;
  /** The month with this figure, or all of them when several are equal, in order. */
  periods: string[];
}

/** The part of a summary that describeCourse() needs. */
export interface Course {
  measure: ShownMeasure;
  /** The months that it is about, in order, also those without a figure. */
  months: readonly ShownMonth[];
  /** The newest month with a figure. This and the two below are absent when no month has one. */
  newest?: FigureMonth;
  lowest?: Extreme;
  highest?: Extreme;
}

export interface Summary extends Course {
  /**
   * The newest month against the one before it. This and the next one are absent when no month has a
   * figure, or when the other month is before 2000, where the calendar of this site begins.
   */
  monthBefore?: Comparison;
  /** The newest month against the same month a year earlier. */
  yearBefore?: Comparison;
  /**
   * When the next month comes. It is about the newest month of all, whatever the range, and
   * absent when no month in the range has a figure.
   */
  freshness?: Freshness;
  /** The newest year first. */
  years: YearAverage[];
  /** The months without a figure, by reason. */
  absences: Absence[];
  notes: MonthNote[];
}

/** What a record says about some of its months. */
export interface MonthNote {
  /** A revision says which figure was replaced, and by which document. */
  kind: 'note' | 'revision';
  /** The months with this text, in order. */
  periods: string[];
  text: string;
}

/** Which months to look at. Without a range, all of them. */
export interface MonthRange {
  from?: string;
  to?: string;
}

/** The newest, the lowest and the highest figure. For a page that shows nothing else of a summary. */
export function courseOf(measure: ShownMeasure, { from = '', to = '9' }: MonthRange = {}): Course {
  const months = measure.months.filter(({ period }) => period >= from && period <= to);
  const figures = months.filter(hasFigure);
  const newest = figures.at(-1);
  if (!newest) return { measure, months };
  const [lowest, highest] = [extremeOf(figures, Math.min), extremeOf(figures, Math.max)];
  return { measure, months, newest, lowest, highest };
}

/** Today is a date (YYYY-MM-DD). */
export function summarise(measure: ShownMeasure, today: string, range?: MonthRange): Summary {
  const { months: all, cadence } = measure;
  const course = courseOf(measure, range);
  const { months, newest } = course;
  // A month that was left out has come out all the same, so the next one is expected.
  const latest = all.filter(({ status }) => status !== 'not_yet_published').at(-1);
  const compareWith = (monthsBefore: number) =>
    newest && monthsBetween('2000-01', newest.period) >= monthsBefore
      ? compareMonths(all, addMonths(newest.period, -monthsBefore), newest.period)
      : undefined;
  const [monthBefore, yearBefore] = [compareWith(1), compareWith(12)];
  return {
    ...course,
    ...(newest && latest
      ? {
          ...(monthBefore ? { monthBefore } : {}),
          ...(yearBefore ? { yearBefore } : {}),
          freshness: freshnessOf(latest.period, cadence, today),
        }
      : {}),
    years: yearlyAverages(measure, months),
    absences: absencesOf(
      all,
      today,
      months.map(({ period }) => period),
    ),
    notes: [...notesIn(months, 'note'), ...notesIn(months, 'revision')],
  };
}

function extremeOf(figures: readonly FigureMonth[], pick: (a: number, b: number) => number) {
  const value = figures.map((month) => month.value).reduce((a, b) => pick(a, b));
  return {
    value,
    periods: figures.filter((month) => month.value === value).map(({ period }) => period),
  };
}

function notesIn(months: readonly ShownMonth[], kind: MonthNote['kind']): MonthNote[] {
  const byText = new Map<string, string[]>();
  for (const { period, note, revisionNote } of months) {
    const text = kind === 'note' ? note : revisionNote;
    if (text) byText.set(text, [...(byText.get(text) ?? []), period]);
  }
  return [...byText].map(([text, periods]) => ({ kind, periods, text }));
}

/** "June and July 2026: …" */
export const describeNote = ({ periods, text }: MonthNote): string =>
  `${formatPeriods(periods)}: ${text}`;

// ---------- The course of the figures in words ----------

/**
 * What a line shows, for the sentence beside a chart: "Every month from August to November 2026 was
 * above the same month a year earlier. The lowest month was March 2024, with 1,438.13 kb/d, and the
 * highest was January 2025, with 1,737.48 kb/d."
 */
export function describeCourse(course: Course): string {
  const { measure, newest, lowest, highest } = course;
  if (!newest || !lowest || !highest) return 'No month has a figure.';
  // A figure with a short unit is written as in the table and the chart beside the sentence, so that
  // a reader finds it there. Rigs and dollars need no other words.
  const ends = [lowest.value, highest.value];
  const [low = '', high = ''] = explainUnit(measure)
    ? ends.map((value) => formatQuantity(value, measure.unit, measure.digits))
    : amountsInWords(ends, measure);
  if (lowest.value === highest.value)
    return lowest.periods.length > 1
      ? `Every month has the same figure, ${low}.`
      : `Only ${formatPeriod(newest.period)} has a figure, ${low}.`;
  return [
    ...describeRun(course, newest.period),
    `The lowest ${placeOf(lowest, low, 'month')}, and the highest ${placeOf(highest, high)}.`,
  ].join(' ');
}

/** More months than this with the same figure are counted and not named. */
const mostNamed = 3;

/** "month was March 2024, with 22 rigs", "were June and July 2025, with 43 rigs". */
function placeOf({ periods }: Extreme, amount: string, noun?: string): string {
  const isPlural = periods.length > 1;
  if (periods.length > mostNamed) return `figure was ${amount}, in ${periods.length} months`;
  return [
    ...(noun ? [isPlural ? `${noun}s` : noun] : []),
    isPlural ? 'were' : 'was',
    `${formatPeriods(periods)}, with ${amount}`,
  ].join(' ');
}

/** The newest months that all lie on the same side of the same month a year earlier. */
function describeRun({ measure, months }: Course, newest: string): string[] {
  const values = new Map(measure.months.map(({ period, value }) => [period, value]));
  const start = measure.months[0]?.period ?? newest;
  /** 1 for above, −1 for below, and 0 when both are equal or one of them has no figure. */
  const sideOf = (period: string) => {
    if (monthsBetween(start, period) < 12) return 0;
    const [now, before] = [values.get(period) ?? null, values.get(addMonths(period, -12)) ?? null];
    return now === null || before === null ? 0 : Math.sign(now - before);
  };
  const side = sideOf(newest);
  if (!side) return [];
  let first = newest;
  while (first > (months[0]?.period ?? newest) && sideOf(addMonths(first, -1)) === side)
    first = addMonths(first, -1);
  const where = `${side > 0 ? 'above' : 'below'} the same`;
  const names = formatPeriodSpan(first, newest);
  // A note can give another figure for a month, with which it would lie on the other side.
  const run = months.filter(({ period }) => period >= first && period <= newest);
  const isNoted = run.every(({ note }) => note);
  switch (monthsBetween(first, newest)) {
    case 0:
      return [
        `${names} was ${where} month a year earlier.`,
        ...(isNoted ? ['See the note on this month.'] : []),
      ];
    case 1:
      return [
        `${names} were ${where} months a year earlier.`,
        ...(isNoted ? ['See the notes on these months.'] : []),
      ];
    default:
      return [
        `Every month from ${names} was ${where} month a year earlier.`,
        ...(isNoted ? ['See the notes on these months.'] : []),
      ];
  }
}
