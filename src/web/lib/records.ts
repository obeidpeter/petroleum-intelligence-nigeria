// Finds records in the dataset. The build checks that every series and source named in the data
// exists.
import { isPublished } from '../../shared/observation.ts';
import type {
  Dataset,
  Metric,
  Observation,
  PublishedObservation,
  Source,
} from '../../shared/types.ts';

export const metricById = (dataset: Dataset, id: string): Metric => dataset.metrics[id] as Metric;

export const sourceFor = (dataset: Dataset, metric: Metric, row: Observation): Source =>
  dataset.sources[row.source || metric.source] as Source;

/**
 * The two latest published figures. A series with one figure has it twice. The series must have at
 * least one.
 */
export function latestFigures(metric: Metric): {
  previous: PublishedObservation;
  latest: PublishedObservation;
} {
  const rows = metric.rows.filter(isPublished);
  const latest = rows.at(-1) as PublishedObservation;
  return { previous: rows.at(-2) ?? latest, latest };
}
