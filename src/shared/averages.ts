// Averages over several months. Months count by their days, by the size of the whole or all alike,
// see AverageKind. The result says which, and which months are in it.
import { withoutNoise } from './measures.ts';
import { parsePeriod } from './periods.ts';
import {
  hasFigure,
  type AverageKind,
  type FigureMonth,
  type ShownMeasure,
  type ShownYear,
} from './shown.ts';

const kinds: Record<AverageKind, string> = {
  'by-days': 'Average of the months, each weighted by its days',
  'volume-by-days': 'The volume divided by the days',
  'total-by-total': 'The total of the part divided by the total of the whole',
  simple: 'Simple average of the monthly figures',
};

/** The words for a kind, for the method beside a figure or in the margin of a table. */
export const averageWords = (kind: AverageKind): string => kinds[kind];

export interface Average {
  value: number;
  unit: string;
  digits: number;
  kind: AverageKind;
  /** The months in it. Those without a figure are left out. */
  months: readonly FigureMonth[];
  /** The volume in the unit of the publisher, when the average is worked out from volumes. */
  total?: { value: number; unit: string; digits: number };
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The average of some months, or of all of them. Undefined when none has a figure. */
export function averageOf(
  { unit, digits, quantity, averageKind: kind, published, months: all }: ShownMeasure,
  months = all,
): Average | undefined {
  const counted = months.filter(hasFigure);
  const weight = sum(counted.map((month) => month.weight));
  if (!weight) return undefined;
  return {
    value: withoutNoise(sum(counted.map((month) => month.value * month.weight)) / weight),
    unit,
    // An average of whole things is seldom whole: 39.2 rigs.
    digits: quantity === 'count' ? Math.max(1, digits) : digits,
    kind,
    months: counted,
    ...(published
      ? {
          total: {
            ...published,
            value: withoutNoise(sum(counted.map((month) => month.published ?? 0))),
          },
        }
      : {}),
  };
}

export interface YearAverage extends Average {
  year: number;
  /** False when a month of the year has no figure. The table then says which months are in it. */
  isWhole: boolean;
}

/** The average of each year that has a figure, the newest year first. */
export function yearlyAverages(measure: ShownMeasure, months = measure.months): YearAverage[] {
  const years = new Map<number, FigureMonth[]>();
  for (const month of months.filter(hasFigure)) {
    const { year } = parsePeriod(month.period);
    years.set(year, [...(years.get(year) ?? []), month]);
  }
  return [...years]
    .sort(([a], [b]) => b - a)
    .flatMap(([year, own]) => {
      const average = averageOf(measure, own);
      return average ? [{ ...average, year, isWhole: own.length === 12 }] : [];
    });
}

/** A year for which the publisher has two figures: that of its months, and that of a later report. */
export interface TwoFigures {
  year: number;
  months: YearAverage;
  report: ShownYear;
}

/** The years with a second figure that a reader can tell from the first, the newest year first. */
export function yearsWithTwoFigures(measure: ShownMeasure): TwoFigures[] {
  const { annual, digits } = measure;
  if (!annual) return [];
  const reports = new Map(annual.map((report) => [report.year, report]));
  return yearlyAverages(measure).flatMap((months) => {
    const report = reports.get(months.year);
    const isOther = report && report.value.toFixed(digits) !== months.value.toFixed(digits);
    return isOther ? [{ year: months.year, months, report }] : [];
  });
}

/** Two years in a row between which the months go one way and the reports the other. */
export interface OpposedYears {
  from: number;
  to: number;
  /** What the reports do. */
  reports: 'up' | 'down';
}

/** The oldest first. Only whole years count, because the reports have no others. */
export function opposedYears(measure: ShownMeasure): OpposedYears[] {
  const { annual = [], digits } = measure;
  const own = new Map(
    yearlyAverages(measure).flatMap(({ year, isWhole, value }) => (isWhole ? [[year, value]] : [])),
  );
  /** As far as a reader sees it: 1 for more, −1 for less, and 0 for the same figure. */
  const step = (before: number, now: number) =>
    Math.sign(Number(now.toFixed(digits)) - Number(before.toFixed(digits)));
  return annual.flatMap(({ year: to, value }): OpposedYears[] => {
    const from = to - 1;
    const before = annual.find(({ year }) => year === from);
    const [first, second] = [own.get(from), own.get(to)];
    if (!before || first === undefined || second === undefined) return [];
    const reports = step(before.value, value);
    if (step(first, second) * reports !== -1) return [];
    return [{ from, to, reports: reports > 0 ? 'up' : 'down' }];
  });
}

/** "From 2024 to 2025 the figure rises in the annual reports and falls in the months." */
export const describeOpposed = ({ from, to, reports }: OpposedYears): string =>
  `From ${from} to ${to} the figure ${reports === 'up' ? 'rises' : 'falls'} in the annual reports and ${reports === 'up' ? 'falls' : 'rises'} in the months.`;
