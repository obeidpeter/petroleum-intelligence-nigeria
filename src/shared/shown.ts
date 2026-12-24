// Measures as the pages show them. Gas is published as the volume of a month. Months differ in
// length, so pages show the daily average and keep the published volume beside it. Whatever a page
// draws, compares or averages starts from these, so a measure has the same unit on every page.
import { slowest, type Cadence } from './freshness.ts';
import {
  inputsOf,
  listMeasures,
  withoutNoise,
  type Measure,
  type MeasureData,
  type MeasureMonth,
} from './measures.ts';
import { oncePer } from './once.ts';
import { daysInMonth } from './periods.ts';
import { dailyAverage } from './units.ts';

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

export interface ShownMeasure extends Measure {
  months: readonly ShownMonth[];
  averageKind: AverageKind;
  /** The unit that the publisher uses, when the pages use another one. */
  published?: { unit: string; digits: number };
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
      { ...toShown(measure, measures), cadence: cadenceOf(id) },
    ]),
  );
});

function toShown(
  measure: Measure,
  measures: ReadonlyMap<string, Measure>,
): Omit<ShownMeasure, 'cadence'> {
  const { months, unit, digits, quantity, formula, display } = measure;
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
  if (quantity === 'volume' && display?.perDay)
    return {
      ...measure,
      unit: display.unit,
      quantity: 'rate',
      digits: display.digits,
      averageKind: 'volume-by-days',
      published: { unit, digits },
      months: months.map((month) => ({
        ...month,
        weight: daysInMonth(month.period),
        ...(month.value === null
          ? {}
          : {
              value: withoutNoise(dailyAverage(month.value, month.period) / display.divisor),
              published: month.value,
            }),
      })),
    };
  const isRate = quantity === 'rate';
  return {
    ...measure,
    averageKind: isRate ? 'by-days' : 'simple',
    months: months.map((month) => ({ ...month, weight: isRate ? daysInMonth(month.period) : 1 })),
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
