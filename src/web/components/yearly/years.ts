// The average of each year for some measures, for the table with a column for each of them.
import { averageOf, yearlyAverages, type Average } from '../../../shared/averages.ts';
import { parsePeriod } from '../../../shared/periods.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';

export interface YearRow {
  /** Absent for the row of the whole range. */
  year?: number;
  /** One for each measure, in their order. Undefined when it has no figure then. */
  averages: readonly (Average | undefined)[];
}

/**
 * A row for each year between two months, the newest first. A year counts with all of its months on
 * record, also those outside the range, so that an average is the same wherever it stands.
 */
export function yearRows(measures: readonly ShownMeasure[], from: string, to: string): YearRow[] {
  const [first, last] = [parsePeriod(from).year, parsePeriod(to).year];
  const all = measures.map(
    (measure) => new Map(yearlyAverages(measure).map((average) => [average.year, average])),
  );
  return Array.from({ length: last - first + 1 }, (_, index) => last - index)
    .filter((year) => all.some((years) => years.has(year)))
    .map((year) => ({ year, averages: all.map((years) => years.get(year)) }));
}

/** The averages of exactly the months from one to another. */
export const rangeRow = (measures: readonly ShownMeasure[], from: string, to: string): YearRow => ({
  averages: measures.map((measure) =>
    averageOf(
      measure,
      measure.months.filter(({ period }) => period >= from && period <= to),
    ),
  ),
});
