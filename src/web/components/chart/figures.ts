// The figures of a chart in the short form in which a page sends them to the browser, and the four
// ways to show them: as they are, as an index, and as a change from a month or a year earlier.
import { changeSince } from '../../../shared/change.ts';
import { statusWords } from '../../../shared/coverage.ts';
import {
  formatChange,
  formatIndex,
  formatNumber,
  formatPercentChange,
  formatQuantity,
} from '../../../shared/format.ts';
import { withoutNoise, type MeasureMonth, type MonthStatus } from '../../../shared/measures.ts';
import { oncePer } from '../../../shared/once.ts';
import { addMonths, monthsBetween, periodRange } from '../../../shared/periods.ts';
import { fromRuns, toRuns, type Runs } from '../../../shared/runs.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { lineOf, linesOf, type LineNumber } from '../line-key/lines.ts';

/** One measure with all of its months. Small enough to be a prop of an island. */
export interface ChartMeasure {
  id: string;
  name: string;
  /** For the end of its line, where there is little room. */
  shortName: string;
  unit: string;
  digits: number;
  line: LineNumber;
  /** The month of the first value: YYYY-MM. */
  start: string;
  /** One for each month. Null when there is no figure; the status says why. */
  values: readonly (number | null)[];
  statuses: Runs<MonthStatus>;
  /** The ids of the sources in the same way. Several are joined with a space. */
  sources: Runs<string>;
  /** How the site works the figures out, when the publisher does not print them like this. */
  method?: string;
  /**
   * True for a measure that has no line. The readout, the table and the files still have it, such as
   * condensate below the lines of crude oil and of both together.
   */
  noLine?: boolean;
}

/** One figure of a chart. */
export interface ChartMonth {
  /** YYYY-MM. */
  period: string;
  value: number | null;
  status: MonthStatus;
  /** Why there is no figure, in words. */
  why?: string;
  /** The ids of the sources of the figure. */
  sources: readonly string[];
}

/** What a chart needs to know about a measure of shownMeasures(). */
export type Charted = Pick<ShownMeasure, 'id' | 'name' | 'shortName' | 'unit' | 'digits'> &
  Partial<Pick<ShownMeasure, 'published' | 'formula'>> & { months: readonly MeasureMonth[] };

const perDay = 'Daily averages: the volume of the month divided by its days.';
export const workedOut = 'Calculated by this site from the published figures.';

/** Everything but the line, which can depend on the measures beside it. */
const packOnce = oncePer((measure: Charted): Omit<ChartMeasure, 'line'> => {
  const { id, name, shortName, unit, digits, published, formula, months } = measure;
  const [first] = months;
  const last = months.at(-1);
  if (!first || !last) throw new RangeError(`${id} has no months`);
  const known = new Map(months.map((month) => [month.period, month]));
  const values: (number | null)[] = [];
  const statuses: MonthStatus[] = [];
  const sources: string[] = [];
  for (const period of periodRange(first.period, last.period)) {
    const month = known.get(period);
    const value = month?.value ?? null;
    values.push(value === null || !published ? value : shorten(value));
    statuses.push(month?.status ?? 'missing');
    sources.push(value === null ? '' : (month?.sources.join(' ') ?? ''));
  }
  const method = published ? perDay : formula && workedOut;
  return {
    ...{ id, name, shortName, unit, digits },
    ...{ start: first.period, values, statuses: toRuns(statuses), sources: toRuns(sources) },
    ...(method ? { method } : {}),
  };
});

/** A measure for a chart, with the unit and the digits that it has on every page. */
export const toChartMeasure = (measure: Charted, line = lineOf(measure.id)): ChartMeasure => ({
  ...packOnce(measure),
  line,
});

/** The measures of one chart, each with its own line. See linesOf(). */
export function toChartMeasures(measures: readonly Charted[]): ChartMeasure[] {
  const lines = linesOf(measures.map(({ id }) => id));
  return measures.map((measure, index) => toChartMeasure(measure, lines[index]));
}

/** Seven digits of a calculated figure are more than any page shows, and keep the page small. */
const shorten = (value: number) => Number(value.toPrecision(7));

/** Only the months that a chart needs, so that a page does not send the others. */
export function cutMeasure(
  measure: ChartMeasure,
  from: string,
  to: string,
  mode: ChartMode = 'value',
): ChartMeasure {
  const { start, values, statuses, sources } = measure;
  const first = Math.max(0, monthsBetween(start, from) - monthsBack(mode));
  const end = Math.max(first, monthsBetween(start, to) + 1);
  if (first >= values.length) return measure;
  const cut = <Value extends string>(runs: Runs<Value>) => toRuns(fromRuns(runs).slice(first, end));
  return {
    ...measure,
    start: addMonths(start, first),
    values: values.slice(first, end),
    statuses: cut(statuses),
    sources: cut(sources),
  };
}

/** The first and the last month that have a figure, in any of the measures. */
export function monthsWithFigures(
  measures: readonly ChartMeasure[],
): { first: string; last: string } | undefined {
  const ends = measures.flatMap(({ start, values }) => {
    const places = values.flatMap((value, index) => (value === null ? [] : [index]));
    const [first] = places;
    const last = places.at(-1);
    return first === undefined || last === undefined
      ? []
      : [addMonths(start, first), addMonths(start, last)];
  });
  const [first, last] = [ends.sort()[0], ends.at(-1)];
  return first && last ? { first, last } : undefined;
}

// ---------- The ways to show them ----------

/** As published, as an index, or as a change from a year or from a month earlier. */
export type ChartMode = 'value' | 'index' | 'yoy' | 'mom';

/** One measure as the chart shows it. */
export interface PlottedMeasure extends Pick<
  ChartMeasure,
  'id' | 'name' | 'shortName' | 'line' | 'method'
> {
  /** The unit of what is shown: "%" for a change, or nothing for an index. */
  unit: string;
  noLine: boolean;
  /** Decimal places of the figures as published. */
  digits: number;
  /** One for each month of the chart. */
  months: readonly ChartMonth[];
  /** "1,716.74", "103.4" or "+7.4%": the number as every part of the chart writes it. */
  write: (value: number) => string;
  /** The same with the unit: "1,716.74 kb/d". */
  writeFull: (value: number) => string;
  /** The number for a file, without rounding what the publisher printed. */
  toFile: (value: number) => number;
}

export interface ChartFigures {
  mode: ChartMode;
  /** Every month of the chart. */
  periods: readonly string[];
  measures: readonly PlottedMeasure[];
  /** The ones with a line, for each unit: every unit has a plot of its own. */
  plots: readonly { unit: string; measures: readonly PlottedMeasure[] }[];
  /**
   * The month that is 100 in an index: the first one that all measures have. Undefined when they
   * share none, and then an index has no figures.
   */
  base?: string;
}

/** What a chart shows of these measures from the first to the last month, both included. */
export function showMeasures(
  measures: readonly ChartMeasure[],
  from: string,
  to: string,
  mode: ChartMode = 'value',
): ChartFigures {
  const periods = periodRange(from, to);
  const read = measures.map(reader);
  const base =
    mode === 'index'
      ? periods.find((period) => read.every((month) => month(period).value))
      : undefined;
  const shown = measures.map((measure, index): PlottedMeasure => {
    const month = read[index] as Reader;
    const { id, name, shortName, line, digits, method, noLine = false } = measure;
    return {
      ...{ id, name, shortName, line, digits, noLine },
      ...writers(measure, mode),
      ...(method ? { method } : {}),
      months: periods.map((period) => {
        if (mode === 'value') return month(period);
        if (mode === 'index') return asIndex(month(period), base ? month(base) : undefined);
        const before = earlier(period, stepOf[mode]);
        return asChange(measure, month(period), before ? month(before) : undefined);
      }),
    };
  });
  const drawn = shown.filter(({ noLine }) => !noLine);
  return {
    ...{ mode, periods, measures: shown },
    plots: [...new Set(drawn.map(({ unit }) => unit))].map((unit) => ({
      unit,
      measures: drawn.filter((measure) => measure.unit === unit),
    })),
    ...(base ? { base } : {}),
  };
}

/**
 * The first and the last month that have a figure. A chart can go on after them, for the months
 * that are not published yet, and nobody may read or cite those as figures.
 */
export function spanOf({ periods, measures }: ChartFigures): { first: string; last: string } {
  const known = periods.filter((_, index) =>
    measures.some(({ months }) => (months[index]?.value ?? null) !== null),
  );
  const shown = known.length ? known : periods;
  return { first: shown[0] ?? '', last: shown.at(-1) ?? '' };
}

/** The ids of the sources behind the figures of a chart, in the order of its measures. */
export const sourcesOf = ({ measures }: Pick<ChartFigures, 'measures'>): string[] =>
  unique(measures.flatMap(({ months }) => months.flatMap((month) => month.sources)));

const unique = <Value>(values: readonly Value[]): Value[] => [...new Set(values)];

type Reader = (period: string) => ChartMonth;

/** Finds the months of a measure, also those before its first and after its last one. */
function reader(measure: ChartMeasure): Reader {
  const { start, values } = measure;
  const statuses = fromRuns(measure.statuses);
  const sources = fromRuns(measure.sources);
  return (period) => {
    const index = monthsBetween(start, period);
    if (index < 0) return withoutFigure(period, 'before the first month on record');
    const status = statuses[index] ?? 'not_yet_published';
    const value = values[index] ?? null;
    if (value === null) {
      const reason = status === 'not_yet_published' ? status : 'missing';
      return { ...withoutFigure(period, statusWords[reason]), status: reason };
    }
    return { period, value, status, sources: sources[index]?.split(' ') ?? [] };
  };
}

const withoutFigure = (period: string, why: string): ChartMonth => ({
  ...{ period, value: null, status: 'missing', why, sources: [] },
});

const stepOf = { yoy: 12, mom: 1 };
/** How many months before its first one a chart needs. */
const monthsBack = (mode: ChartMode): number =>
  mode === 'yoy' || mode === 'mom' ? stepOf[mode] : 0;

/** periods.ts knows no month before January 2000. */
const earlier = (period: string, months: number) =>
  monthsBetween('2000-01', period) < months ? undefined : addMonths(period, -months);

function asIndex(month: ChartMonth, base: ChartMonth | undefined): ChartMonth {
  if (month.value === null) return month;
  if (!base?.value) return withoutFigure(month.period, 'no month that all measures share');
  return {
    ...month,
    value: withoutNoise((month.value / base.value) * 100),
    status: leastFinal(month.status, base.status),
    sources: unique([...month.sources, ...base.sources]),
  };
}

function asChange(
  { unit }: ChartMeasure,
  now: ChartMonth,
  before: ChartMonth | undefined,
): ChartMonth {
  if (now.value === null) return now;
  const { period } = now;
  const change = before && changeSince([before, now], period, monthsBetween(before.period, period));
  if (!change) return withoutFigure(period, 'no figure to compare');
  const value = unit === '%' ? change.by : change.percent;
  if (value === undefined) return withoutFigure(period, 'the earlier figure is zero');
  return {
    ...{ period, value, status: leastFinal(now.status, before.status) },
    sources: unique([...now.sources, ...before.sources]),
  };
}

/** A result is only as final as the least final figure in it. */
const leastFinal = (...both: readonly MonthStatus[]): MonthStatus =>
  (['provisional', 'revised'] as const).find((status) => both.includes(status)) ?? 'reported';

/** The difference of two shares is not a percentage of anything. */
const points = 'percentage points';

function writers(
  { unit, digits, method }: ChartMeasure,
  mode: ChartMode,
): Pick<PlottedMeasure, 'unit' | 'write' | 'writeFull' | 'toFile'> {
  const round = (places: number) => (value: number) => Number(value.toFixed(places));
  if (mode === 'index')
    return { unit: '', write: formatIndex, writeFull: formatIndex, toFile: round(2) };
  if (mode === 'value') {
    const write = (value: number) => formatNumber(value, digits);
    return {
      ...{ unit, write },
      writeFull: (value) => formatQuantity(value, unit, digits),
      toFile: method ? round(digits + 2) : (value) => value,
    };
  }
  const isShare = unit === '%';
  const write = isShare ? (value: number) => formatChange(value, 1) : formatPercentChange;
  return {
    ...{ unit: isShare ? points : '%', write },
    writeFull: isShare ? (value) => `${write(value)} ${points}` : write,
    toFile: round(2),
  };
}
