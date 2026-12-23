import type { Observation, PublishedObservation } from './types.ts';

export const isPublished = (row: Observation | undefined): row is PublishedObservation =>
  row !== undefined && row.value !== null;
