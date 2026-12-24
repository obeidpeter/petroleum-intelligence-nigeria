// What the publications share. A publication is a folder here with an index.ts whose default export
// makes files that the site serves under /data/v1/.
import {
  originOf as readOrigin,
  originOfDerived as readOriginOfDerived,
  originOfTable as readOriginOfTable,
  type Origin,
} from '../../shared/origins.ts';
import { isPeriod } from '../../shared/periods.ts';
import type { Entity, SiteData } from '../../shared/types.ts';

/** Where the files are on the site. */
export const publishedAt = '/data/v1/';

/**
 * Makes files by their path under /data/v1/, such as "series/gas.csv". The path sets the type: a
 * text for .csv, .ics and .xml, and for .json and .geojson an object with the credit and the rule of
 * its figures.
 */
export type Publication = (data: SiteData) => Record<string, string | JsonFile>;

/** The credit is null when the file holds no figures. With figures it needs both. */
export type JsonFile = { credit: string | null; rule?: Credit['rule'] } & Record<string, unknown>;

export interface Credit {
  /** How the publisher wants to be named, or its name. */
  credit: string;
  /** What may be done with the figures: aggregates (national figures) or publish (single rows). */
  rule: Exclude<Entity.Source['terms']['policy'], 'link'>;
  sources: Pick<Entity.Source, 'id' | 'title' | 'publisher' | 'url' | 'checkedOn'>[];
}

/** The terms of a source do not allow what a publication wants to publish. */
export class TermsError extends Error {
  override name = 'TermsError';
}

/**
 * The credit for figures from these sources. Every file with figures needs it, and it is refused
 * when a source does not allow the figures. "aggregates" are national or zone figures, averages,
 * rankings and shares. "rows" have one row for each company, place, licence or incident.
 */
export function creditFor(
  data: Pick<SiteData, 'sources'>,
  ids: Iterable<string>,
  content: 'aggregates' | 'rows',
): Credit {
  const sources = [...new Set(ids)].map((id) => {
    const source = data.sources.find((item) => item.id === id);
    if (!source) throw new TermsError(`There is no source "${id}"`);
    return source;
  });
  if (!sources.length) throw new TermsError('Published figures need a source');
  for (const { id, terms } of sources)
    if (terms.policy === 'link' || (content === 'rows' && terms.policy !== 'publish'))
      throw new TermsError(
        `The terms policy of "${id}" is "${terms.policy}", which does not allow ${content === 'rows' ? 'single rows' : 'figures'}`,
      );
  return {
    credit: [...new Set(sources.map(({ terms }) => terms.attribution))].join('; '),
    // The strictest rule counts for the whole file.
    rule: sources.some(({ terms }) => terms.policy === 'aggregates') ? 'aggregates' : 'publish',
    sources: sources.map(({ id, title, publisher, url, checkedOn }) => ({
      id,
      title,
      publisher,
      url,
      checkedOn,
    })),
  };
}

/** The sources and the files that a series or a table is from. */
export const originOf = (...asked: Parameters<typeof readOrigin>) =>
  toPublished(readOrigin(...asked));

/** The same for a table, with those of the series that it repeats. */
export const originOfTable = (...asked: Parameters<typeof readOriginOfTable>) =>
  toPublished(readOriginOfTable(...asked));

/** The same for a measure that the site works out. */
export const originOfDerived = (...asked: Parameters<typeof readOriginOfDerived>) =>
  toPublished(readOriginOfDerived(...asked));

const toPublished = ({ sources, releases }: Origin) => ({
  sources,
  releases: releases.map(
    ({ id, source, title, fileUrl, sha256, retrievedOn, publisherDate, covers }) => ({
      ...{ id, source, title, fileUrl, sha256, retrievedOn },
      ...(publisherDate === undefined ? {} : { publisherDate }),
      covers,
    }),
  ),
});

/** The last columns of every CSV file: where a figure is from and when that was checked. */
export const originColumns = ['source', 'source_url', 'checked_on'];

/** The cells for these columns: the file of the publisher when it is known, or else the source. */
export function originCells(data: SiteData, sourceId: string, releaseId?: string): string[] {
  const release = data.releases.find(({ id }) => id === releaseId);
  const source = data.sources.find(({ id }) => id === (release?.source ?? sourceId));
  if (!source) throw new TermsError(`There is no source "${sourceId}"`);
  return [
    `${source.publisher}, ${release?.title ?? source.title}`,
    release?.fileUrl ?? source.url,
    release?.retrievedOn ?? source.checkedOn,
  ];
}

/**
 * The same cells for one row of a table. A row with figures of several publishers or files names
 * each of them, in the order of the columns, and the earliest day of a check.
 */
export function originCellsOfRow(data: SiteData, table: Entity.Table, index: number): string[] {
  const { columns, rows, source, release, rowReleases } = table;
  const own = originCells(data, source, rowReleases?.[index] ?? release);
  const row = rows[index] ?? [];
  const cells = columns.flatMap(({ series: id, releases }, column) => {
    if (column === 0 || row[column] == null) return [];
    if (releases) return releases.map((file) => originCells(data, source, file));
    const series = data.series.find((item) => item.id === id);
    if (!series) return [own];
    const month = series.observations.find(({ period }) => period === row[0]);
    return [originCells(data, series.source, month?.release)];
  });
  return joinCells(cells.length ? cells : [own]);
}

/** The same cells for a figure with several origins: each is named once, and the earliest day. */
export function joinCells(all: readonly string[][]): string[] {
  const different = [...new Map(all.map((item) => [item.join(), item])).values()];
  const joined = (at: number) => different.map((item) => item[at] ?? '');
  return [joined(0).join('; '), joined(1).join('; '), joined(2).toSorted()[0] ?? ''];
}

/** The day or the months that a row of a table is for. */
export function monthsOfRow(data: SiteData, table: Entity.Table, index: number): string {
  const name = table.rows[index]?.[0];
  if (typeof name === 'string' && isPeriod(name)) return name;
  // A row with a file of its own is for the months of that file.
  const own = table.rowReleases?.[index];
  const covers = data.releases.find(({ id }) => id === own)?.covers ?? table.covers;
  return covers ? `${covers.from} to ${covers.to}` : (table.asOf ?? '');
}

/** The addresses of the files of a series, of a measure that the site works out, or of a table. */
export const fileLinks = (folder: 'series' | 'derived' | 'tables', id: string) => ({
  json: `${publishedAt}${folder}/${id}.json`,
  csv: `${publishedAt}${folder}/${id}.csv`,
});
