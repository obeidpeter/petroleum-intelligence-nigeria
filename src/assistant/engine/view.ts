import type { Measure } from '../../shared/measures.ts';
import { oncePer } from '../../shared/once.ts';
import type { Point, PublishedStatus, SeriesView } from '../contract.ts';

/** The published figures of a measure, by month. */
export const viewOf = oncePer((measure: Measure): SeriesView => {
  const points = new Map<string, Point>();
  for (const { period: month, value, status, sources, note, revisionNote } of measure.months)
    if (value !== null)
      points.set(month, {
        month,
        value,
        status: status as PublishedStatus,
        sources,
        ...(note ? { note } : {}),
        ...(revisionNote ? { revisionNote } : {}),
      });
  const months = [...points.keys()].sort();
  const [first, latest] = [months[0], months.at(-1)];
  return {
    measure,
    points,
    months,
    ...(first && latest ? { first, latest } : {}),
  };
});
