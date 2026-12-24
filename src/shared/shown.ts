// Measures as the pages show them. Gas is published as the volume of a month. Months differ in
// length, so pages show the daily average and keep the published volume beside it. Whatever a page
// draws, compares or averages starts from these, so a measure has the same unit and the same name on
// every page, and measures of one kind have one unit.
import { slowest, type Cadence } from './freshness.ts';
import {
  inputsOf,
  listMeasures,
  withoutNoise,
  type AnnualFigure,
  type Measure,
  type MeasureData,
  type MeasureMonth,
} from './measures.ts';
import { oncePer } from './once.ts';
import { daysInMonth, daysInYear } from './periods.ts';
import { dailyAverage, dailyUnitOf, pageUnitOf, type PageUnit } from './units.ts';

/** How an average over several months is worked out. Whoever shows one says which kind it is. */
export type AverageKind =
  /** A daily rate: each month counts by its days. */
  | 'by-days'
  /** A volume: the total divided by the days. */
  | 'volume-by-days'
  /** A share that this site works out: the total of the part divided by the total of the whole. */
  | 'total-by-total'
  /** Each month counts the same, such as for a price or a number of rigs. */
  | 'simple';

export interface ShownMonth extends MeasureMonth {
  /** How much the month counts in an average. */
  weight: number;
  /** The figure that the publisher prints, when `value` is worked out from it. */
  published?: number;
}

/** A month that has a figure. */
export type FigureMonth = ShownMonth & { value: number };

/** The figure of a report for a whole year. */
export interface ShownYear extends AnnualFigure {
  /** The total that the report prints, when `value` is worked out from it. */
  published?: number;
}

export interface ShownMeasure extends Measure {
  /** The one name that a reader sees: the short one on record. The long one is among the aliases. */
  name: string;
  months: readonly ShownMonth[];
  /** In the unit of the months. */
  annual?: readonly ShownYear[];
  averageKind: AverageKind;
  /** The unit of the volumes that the publisher prints, when the pages show daily averages. */
  published?: { unit: string; digits: number };
  /**
   * The unit in which the publisher prints this daily rate, when the pages use one that is not the
   * same. A figure of the pages is that of the publisher times the factor.
   */
  printed?: { unit: string; digits: number; factor: number };
  /** How long after the end of a month its figure comes. */
  cadence: Cadence;
}

/** Every measure by its id: the series in their order, then the derived ones. */
export const shownMeasures = oncePer((data: MeasureData): ReadonlyMap<string, ShownMeasure> => {
  const measures = new Map(listMeasures(data).map((measure) => [measure.id, measure]));
  const cadences = new Map(data.series.map(({ id, cadence }) => [id, cadence]));
  // A derived month needs both of its figures, so it comes with the later one.
  const cadenceOf = (id: string): Cadence => {
    const formula = measures.get(id)?.formula;
    if (formula) return slowest(inputsOf(formula).map(cadenceOf));
    return cadences.get(id) ?? { lagDays: 0 };
  };
  return new Map(
    [...measures].map(([id, measure]) => [
      id,
      { ...withOneName(toShown(measure, measures), measures), cadence: cadenceOf(id) },
    ]),
  );
});

const withOneName = <Named extends Measure>(
  measure: Named,
  measures: ReadonlyMap<string, Measure>,
): Named => {
  const { name, shortName, aliases, months, formula } = measure;
  /** A note on a figure that is worked out begins with the measure that it comes from. */
  const inputs = formula ? inputsOf(formula).flatMap((id) => measures.get(id) ?? []) : [];
  const rename = (text: string) =>
    inputs.reduce((all, own) => all.replaceAll(`${own.name}: `, `${own.shortName}: `), text);
  return {
    ...measure,
    name: shortName,
    aliases: [...new Set([name, ...aliases])],
    months: months.map((month) => (month.note ? { ...month, note: rename(month.note) } : month)),
  };
};

function toShown(
  measure: Measure,
  measures: ReadonlyMap<string, Measure>,
): Omit<ShownMeasure, 'cadence'> {
  const { months, annual, unit, digits, quantity, formula, display } = measure;
  if (formula?.kind === 'share') {
    const whole = measures.get(formula.whole);
    const sizes = new Map(
      whole?.months.map(({ period, value }) => [
        period,
        (value ?? 0) * (whole.quantity === 'rate' ? daysInMonth(period) : 1),
      ]),
    );
    return {
      ...measure,
      // A second decimal would say more than the figures behind the share do.
      digits: 1,
      averageKind: 'total-by-total',
      months: months.map((month) => ({ ...month, weight: sizes.get(month.period) ?? 0 })),
    };
  }
  const daily = quantity === 'volume' && (display?.perDay ? display : dailyUnitOf(unit));
  if (daily)
    return {
      ...measure,
      unit: daily.unit,
      quantity: 'rate',
      digits: daily.digits,
      averageKind: 'volume-by-days',
      published: { unit, digits },
      months: months.map((month) => ({
        ...month,
        weight: daysInMonth(month.period),
        ...(month.value === null
          ? {}
          : {
              value: withoutNoise(dailyAverage(month.value, month.period) / daily.divisor),
              published: month.value,
            }),
      })),
      ...(annual && {
        annual: annual.map((year) => ({
          ...year,
          value: withoutNoise(year.value / daysInYear(year.year) / daily.divisor),
          published: year.value,
        })),
      }),
    };
  const isRate = quantity === 'rate';
  const own = isRate ? pageUnitOf(unit) : undefined;
  return {
    ...measure,
    ...(own ? inPageUnit(measure, own) : {}),
    averageKind: isRate ? 'by-days' : 'simple',
    months: months.map(({ value, ...month }) => ({
      ...month,
      value: value === null || !own ? value : withoutNoise(value * own.factor),
      weight: isRate ? daysInMonth(month.period) : 1,
    })),
    ...(annual &&
      own && {
        annual: annual.map((year) => ({ ...year, value: withoutNoise(year.value * own.factor) })),
      }),
  };
}

function inPageUnit({ unit: from, digits }: Measure, { unit, factor, isShort }: PageUnit) {
  if (isShort) return { unit };
  // Thousands of thousands need three decimals less, so nothing looks more exact than it is.
  const fewer = Math.round(Math.log10(factor));
  return {
    unit,
    digits: Math.max(0, digits - fewer),
    printed: { unit: from, digits, factor },
  };
}

export const hasFigure = (month: ShownMonth): month is FigureMonth => month.value !== null;

/** The months in which every one of the measures has a figure, in order. */
export function sharedMonths(measures: readonly Pick<ShownMeasure, 'months'>[]): string[] {
  const [first, ...others] = measures.map(
    ({ months }) => new Set(months.filter(hasFigure).map(({ period }) => period)),
  );
  return first ? [...first].filter((period) => others.every((periods) => periods.has(period))) : [];
}
