import type { SeriesView } from '../../src/assistant/contract.ts';
import { viewOf } from '../../src/assistant/engine/view.ts';
import { listMeasures, type Measure, type Quantity } from '../../src/shared/measures.ts';
import { addMonths } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';

interface Row {
  value: number | null;
  status?: Entity.Observation['status'];
}

/** A series with one figure for each month from the first one. */
export function makeView(
  quantity: Quantity,
  unit: string,
  first: string,
  rows: readonly (number | null | Row)[],
  id = 'test',
): SeriesView {
  const observations = rows.map((row, index): Entity.Observation => {
    const { value, status } =
      typeof row === 'object' && row ? row : { value: row, status: undefined };
    return {
      period: addMonths(first, index),
      value,
      status: status ?? (value === null ? 'missing' : 'reported'),
    };
  });
  const [measure] = listMeasures({
    series: [
      {
        id,
        name: `Test ${id}`,
        shortName: id,
        group: 'Test',
        aliases: [],
        unit,
        quantity,
        frequency: 'monthly',
        geography: 'NG',
        grain: 'national',
        source: 'test-source',
        description: 'A series for tests.',
        display: { unit, divisor: 1, digits: 2, order: 1 },
        cadence: { lagDays: 10 },
        observations,
      },
    ],
  });
  return viewOf(measure as Measure);
}
