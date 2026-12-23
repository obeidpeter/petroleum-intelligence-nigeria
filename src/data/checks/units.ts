// The units a series may have. A new one gets an entry here, so that a figure in the wrong unit or
// of the wrong size is noticed.
import type { Series } from '../schema.ts';

/** A way to show the headline figure: the value over the divisor, and over the days of its month. */
export type Display = Pick<Series['display'], 'unit' | 'divisor' | 'perDay'>;

interface Unit {
  quantity: Series['quantity'];
  displays: Display[];
  /** Well above what Nigeria can reach in a month, and below any figure off by a thousand. */
  largest: number;
}

export const units: Record<string, Unit> = {
  /** Thousands of barrels a day. */
  'kb/d': { quantity: 'rate', displays: [{ unit: 'm b/d', divisor: 1000 }], largest: 5000 },
  /** Millions of standard cubic feet in the month. */
  MMSCF: {
    quantity: 'volume',
    displays: [{ unit: 'Bscf/d', divisor: 1000, perDay: true }],
    largest: 1_000_000,
  },
};
