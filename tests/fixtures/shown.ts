// Made-up measures as the pages show them, for tests of what the pages say about them.
import type { MeasureData, Quantity } from '../../src/shared/measures.ts';
import { addMonths } from '../../src/shared/periods.ts';
import { shownMeasures, type ShownMeasure } from '../../src/shared/shown.ts';
import type { Entity } from '../../src/shared/types.ts';

type Row = number | null | Partial<Entity.Observation>;

interface Made {
  id: string;
  /** The month of the first row. */
  from: string;
  rows: readonly Row[];
  unit?: string;
  quantity?: Quantity;
  digits?: number;
  /** Shown as a daily average in another unit. */
  perDay?: { unit: string; divisor: number };
  shortName?: string;
  /** What a report gives for whole years, in the unit of the rows. */
  annual?: Readonly<Record<number, number>>;
}

const makeSeries = (made: Made, order: number): Entity.Series => {
  const { id, from, rows, unit = 'kb/d', quantity = 'rate', digits = 2, perDay } = made;
  const { shortName = `Test ${id}`, annual } = made;
  return {
    ...{ id, shortName, unit, quantity },
    name: `${shortName} in full`,
    group: 'Test',
    aliases: [],
    frequency: 'monthly',
    geography: 'NG',
    grain: 'national',
    source: 'test-source',
    description: 'A series for tests.',
    display: perDay
      ? { ...perDay, perDay: true, digits, order }
      : { unit, divisor: 1, digits, order },
    cadence: { lagDays: 10 * order },
    ...(annual && {
      annual: Object.entries(annual).map(([year, value]) => ({
        ...{ year: Number(year), value, source: `report-${year}`, locator: `Table of ${id}` },
      })),
    }),
    observations: rows.map((row, index): Entity.Observation => {
      const own = typeof row === 'object' && row ? row : { value: row };
      const { value = null } = own;
      return {
        status: value === null ? 'missing' : 'reported',
        ...own,
        period: addMonths(from, index),
        value,
      };
    }),
  };
};

/** The measures of these series, with the ones that are derived from them. */
export const makeAllShown = (made: readonly Made[]): ReadonlyMap<string, ShownMeasure> =>
  shownMeasures({
    series: made.map((item, index) => makeSeries(item, index + 1)),
  } satisfies MeasureData);

export function makeShown(made: Omit<Made, 'id'>): ShownMeasure {
  const id = 'test';
  const measure = makeAllShown([{ id, ...made }]).get(id);
  if (!measure) throw new Error('There is no such measure');
  return measure;
}
