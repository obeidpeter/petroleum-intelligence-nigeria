// The numbers on the upright axis of a chart.
import { formatNumber } from '../../../shared/format.ts';
import { withoutNoise } from '../../../shared/measures.ts';

export interface Scale {
  low: number;
  high: number;
  ticks: readonly { value: number; label: string }[];
}

interface Options {
  /** The last digit of the figures: 1 for counts, 0.01 for two decimal places. No step is smaller. */
  finest?: number;
  /** About how many steps the axis should have. */
  steps: number;
  /** True for an axis that has to show zero. */
  zero?: boolean;
  /** Stands after each number: "%". */
  suffix?: string;
}

/** An axis with round numbers round these values. */
export function makeScale(
  values: readonly number[],
  { steps, finest = 0, zero = false, suffix = '' }: Options,
): Scale {
  let least = zero ? 0 : Infinity;
  let most = zero ? 0 : -Infinity;
  for (const value of values) {
    if (value < least) least = value;
    if (value > most) most = value;
  }
  if (least > most) throw new RangeError('An axis needs at least one value');
  const step = roundStep(Math.max(finest, (most - least || Math.abs(most) || 1) / steps));
  // A little less than a whole step counts as one, because fractions are not exact.
  const first = Math.floor(least / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(most / step - 1e-9));
  const digits = decimalsOf(step);
  return {
    low: withoutNoise(first * step),
    high: withoutNoise(last * step),
    ticks: Array.from({ length: last - first + 1 }, (_, index) => {
      const value = withoutNoise((first + index) * step);
      return { value, label: formatNumber(value, digits) + suffix };
    }),
  };
}

/** The next larger number of 1, 2, 2.5, 5 or 10 times a power of ten. */
function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  const factor = [1, 2, 2.5, 5].find((item) => item * power >= least * (1 - 1e-9)) ?? 10;
  return withoutNoise(factor * power);
}

/** The decimal places that a step needs: none for 25, one for 2.5. */
function decimalsOf(step: number): number {
  let digits = 0;
  while (digits < 6 && Math.abs(step * 10 ** digits - Math.round(step * 10 ** digits)) > 1e-6)
    digits++;
  return digits;
}
