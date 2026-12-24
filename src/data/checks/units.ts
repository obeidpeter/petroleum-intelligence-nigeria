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

/** Shown in the unit that it is stored in. */
const asStored = (unit: string): Display => ({ unit, divisor: 1 });

export const units: Record<string, Unit> = {
  /** Thousands of barrels a day. */
  'kb/d': {
    quantity: 'rate',
    displays: [{ unit: 'm b/d', divisor: 1000 }, asStored('kb/d')],
    largest: 5000,
  },
  /** Millions of barrels a day. */
  'mb/d': { quantity: 'rate', displays: [asStored('mb/d')], largest: 5 },
  /** Millions of standard cubic feet in the month. */
  MMSCF: {
    quantity: 'volume',
    displays: [
      { unit: 'Bscf/d', divisor: 1000, perDay: true },
      /** For volumes that would be nought in billions. */
      { unit: 'MMSCF/d', divisor: 1, perDay: true },
      asStored('MMSCF'),
    ],
    largest: 1_000_000,
  },
  /** Billions of standard cubic feet a day. */
  'Bscf/d': { quantity: 'rate', displays: [asStored('Bscf/d')], largest: 50 },
  'million litres a day': {
    quantity: 'rate',
    displays: [asStored('million litres a day')],
    largest: 500,
  },
  'thousand tonnes a day': {
    quantity: 'rate',
    displays: [asStored('thousand tonnes a day')],
    largest: 100,
  },
  /** How long a stock would last. */
  days: { quantity: 'days', displays: [asStored('days')], largest: 1000 },
  rigs: { quantity: 'count', displays: [asStored('rigs')], largest: 500 },
  'US$/barrel': { quantity: 'price', displays: [asStored('US$/barrel')], largest: 500 },
};
