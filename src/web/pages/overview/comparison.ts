import { isPublished } from '../../../shared/observation.ts';
import type { Metric, PublishedObservation } from '../../../shared/types.ts';
import type { Memory } from '../../lib/memory.ts';
import { latestFigures } from '../../lib/records.ts';

/** What the visitor chose above the chart. */
export interface Comparison {
  metric: string;
  geography: 'Nigeria' | 'state';
  /** The months to compare. Undefined until the visitor or the assistant has chosen them. */
  start?: string | undefined;
  end?: string | undefined;
  /** Whether the briefing is shown. */
  briefing: boolean;
}

/** The assistant writes here too, to open the chart that goes with its answer. */
export const comparison: Memory<Comparison> = {
  current: { metric: 'combined', geography: 'Nigeria', briefing: false },
};

export interface Pair {
  start: PublishedObservation;
  end: PublishedObservation;
}

/** The figures to compare. A month without one gives way to one of the two latest. */
export function comparedFigures(
  metric: Metric,
  { start, end }: Pick<Comparison, 'start' | 'end'>,
): Pair {
  const { previous, latest } = latestFigures(metric);
  const find = (period: string | undefined) =>
    metric.rows.filter(isPublished).find((row) => row.period === period);
  return { start: find(start) ?? previous, end: find(end) ?? latest };
}
