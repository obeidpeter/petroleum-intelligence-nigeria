// The sources of a chart, for its page, its files and its citation.
import { formatCitation, shownHere } from '../../../shared/citation.ts';
import { formatPeriodSpan } from '../../../shared/periods.ts';
import type { CitedSource } from '../source/source.tsx';
import { sourcesOf, type ChartFigures } from './figures.ts';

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

/** How the site works the figures of a chart out, as sentences. */
export const methodsOf = ({ measures }: Pick<ChartFigures, 'measures'>): string[] => [
  ...new Set(measures.flatMap(({ method }) => method ?? [])),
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
  const { periods } = figures;
  const span = formatPeriodSpan(periods[0] ?? '', periods.at(-1) ?? '');
  const statement = [`${title}, ${span}`, ...methodsOf(figures)].join('. ');
  return [...citeAll(sourcesFor(figures, sources), statement), shownHere(openedOn)];
};
