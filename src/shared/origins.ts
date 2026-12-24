// Where the figures of a series or a table are from: its sources, and the files of the publishers
// that were read. The pages and the published files both take it from here, so they name the same.
import { seriesBehind } from './measures.ts';
import { shownMeasures } from './shown.ts';
import type { DeepReadonly, Entity, SiteData } from './types.ts';

type Release = DeepReadonly<Entity.Release>;
type Series = DeepReadonly<Entity.Series>;
type Table = DeepReadonly<Entity.Table>;
type Records = DeepReadonly<Pick<SiteData, 'releases' | 'series'>>;

export interface Origin {
  /** Ids. The first is the main one, and some can be there twice. */
  sources: string[];
  /** In the order of the records, each once. */
  releases: Release[];
}

/** The origin of figures from this source, or from these files of it and of others. */
export function originOf(
  { releases }: Pick<Records, 'releases'>,
  source: string,
  releaseIds: Iterable<string | undefined>,
): Origin {
  const ids = new Set(releaseIds);
  const own = releases.filter(({ id }) => ids.has(id));
  return { sources: [source, ...own.map((release) => release.source)], releases: own };
}

export const originOfSeries = (
  data: Pick<Records, 'releases'>,
  { source, observations }: Pick<Series, 'source' | 'observations'>,
): Origin =>
  originOf(
    data,
    source,
    observations.map(({ release }) => release),
  );

/** The same for a measure that the site works out from several series. */
export function originOfDerived(data: Records, id: string): Origin {
  const behind = seriesBehind(shownMeasures(data), id);
  return joinOrigins(
    data.series
      .filter((series) => behind.includes(series.id))
      .map((series) => originOfSeries(data, series)),
  );
}

const joinOrigins = (all: readonly Origin[]): Origin => ({
  sources: all.flatMap(({ sources }) => sources),
  releases: [
    ...new Map(all.flatMap(({ releases }) => releases).map((item) => [item.id, item])).values(),
  ],
});

/**
 * The same for a table. The series that its columns repeat come first, for the months it shows, and
 * the files of single columns last.
 */
export function originOfTable(
  data: Records,
  { source, release, rowReleases = [], columns, rows }: Omit<Table, 'id'>,
): Origin {
  const months = new Set(rows.map(([name]) => name));
  const beside = columns.flatMap(({ series: id }) => {
    const series = data.series.find((item) => item.id === id);
    if (!series) return [];
    const observations = series.observations.filter(({ period }) => months.has(period));
    return [originOfSeries(data, { source: series.source, observations })];
  });
  const own = originOf(data, source, [release, ...rowReleases]);
  const files = columns.flatMap(({ releases = [] }) => releases);
  // One by one, so that they come in the order of the columns.
  const others = files.map((id) => originOf(data, source, [id]));
  return joinOrigins([...beside, own, ...others]);
}
