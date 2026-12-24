// The sources of a chart, for its page, its files and its citation.
import { formatCitation, shownHere } from '../../../shared/citation.ts';
import { formatPeriodSpan } from '../../../shared/periods.ts';
import type { CitedSource } from '../source/source.tsx';
import { sourcesOf, spanOf, workedOut, type ChartFigures } from './figures.ts';

/** A source as a chart needs it. sourceForChart() makes one from the records. */
export interface ChartSource extends CitedSource {
  id: string;
  publisher: string;
  title: string;
  /** The day on which it was read: YYYY-MM-DD. */
  readOn: string;
}

/** The ones behind the figures of a chart, from a list with all that it may need. */
export function sourcesFor(
  figures: Pick<ChartFigures, 'measures'>,
  sources: readonly ChartSource[],
): ChartSource[] {
  const known = new Map(sources.map((source) => [source.id, source]));
  return sourcesOf(figures).flatMap((id) => known.get(id) ?? []);
}

/**
 * How the site works the figures of a chart out, as sentences. No publisher prints an index or a
 * change, so those are never handed on under its name alone.
 */
export const methodsOf = ({
  mode,
  measures,
}: Pick<ChartFigures, 'mode' | 'measures'>): string[] => [
  ...new Set(
    measures.flatMap(({ method }) => [
      ...(method ? [method] : []),
      ...(mode === 'value' ? [] : [workedOut]),
    ]),
  ),
];

/** A citation for each document. What is cited stands in the first one. */
export const citeAll = (sources: readonly ChartSource[], statement?: string): string[] =>
  sources.map(({ publisher, title, url, readOn }, index) =>
    formatCitation({
      ...{ publisher, title, url, readOn },
      ...(index === 0 && statement ? { statement } : {}),
    }),
  );

/** The citations for a chart with this title, which a reader opened on this day (YYYY-MM-DD). */
export const citeChart = (
  figures: ChartFigures,
  sources: readonly ChartSource[],
  { title, openedOn }: { title: string; openedOn: string },
): string[] => {
  const { first, last } = spanOf(figures);
  const statement = [`${title}, ${formatPeriodSpan(first, last)}`, ...methodsOf(figures)].join(
    '. ',
  );
  return [...citeAll(sourcesFor(figures, sources), statement), shownHere(openedOn)];
};
