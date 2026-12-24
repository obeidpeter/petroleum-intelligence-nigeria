// How a total is made up in one month, such as where the gas went: each part with its share, and
// what is left over.
import { formatList, formatShare } from './format.ts';
import { withoutNoise, type MonthStatus } from './measures.ts';
import type { ShownMeasure, ShownMonth } from './shown.ts';
import { nameInText } from './words.ts';

export interface Part {
  measure: ShownMeasure;
  /** In the unit of the total. Null when the month has no figure, and the status says why. */
  value: number | null;
  /** Of the total, in percent. */
  percent: number | null;
  status: MonthStatus;
}

export interface Breakdown {
  period: string;
  total: ShownMeasure;
  /** The figure of the total. The parts and the rest have its unit and its digits. */
  value: number;
  status: MonthStatus;
  /** In the order in which they were given. */
  parts: Part[];
  /**
   * The total minus all parts that have a figure. It is below zero when the parts come to more. The
   * publisher rounds each figure, so a very small rest means nothing.
   */
  rest: { value: number; percent: number };
}

/** Undefined when the total has no figure for the month. The parts have the unit of the total. */
export function breakDown(
  total: ShownMeasure,
  parts: readonly ShownMeasure[],
  period: string,
): Breakdown | undefined {
  const monthOf = ({ months }: ShownMeasure) => months.find((month) => month.period === period);
  // The figures as published, because pages show a small volume in another unit than its total.
  const unitOf = ({ published, unit }: ShownMeasure) => published?.unit ?? unit;
  const volumeOf = (month: ShownMonth | undefined) => month?.published ?? month?.value ?? null;
  const whole = monthOf(total);
  const volume = volumeOf(whole);
  if (!whole || whole.value === null || !volume) return undefined;
  const { value: shown, status } = whole;
  const toShown = (amount: number) => withoutNoise((amount / volume) * shown);
  const toPercent = (amount: number) => withoutNoise((amount / volume) * 100);

  let rest = volume;
  const list = parts.map((measure): Part => {
    if (unitOf(measure) !== unitOf(total))
      throw new RangeError(`${measure.id} is not in the unit of ${total.id}`);
    const month = monthOf(measure);
    const amount = volumeOf(month);
    rest = withoutNoise(rest - (amount ?? 0));
    return {
      measure,
      value: amount === null ? null : toShown(amount),
      percent: amount === null ? null : toPercent(amount),
      status: month?.status ?? 'not_yet_published',
    };
  });
  return {
    period,
    total,
    value: shown,
    status,
    parts: list,
    rest: { value: toShown(rest), percent: toPercent(rest) },
  };
}

/**
 * The parts with their shares, the largest first: "gas exports 37.7%, field use of gas 27.9% and gas
 * flared 7.5%". Parts without a figure are left out. A page can have its own names for them.
 */
export const describeParts = (
  parts: readonly Part[],
  nameOf: (measure: ShownMeasure) => string = nameInText,
): string =>
  formatList(
    parts
      .flatMap(({ measure, percent }) => (percent === null ? [] : [{ measure, percent }]))
      .sort((a, b) => b.percent - a.percent)
      .map(({ measure, percent }) => `${nameOf(measure)} ${formatShare(percent)}`),
  );
