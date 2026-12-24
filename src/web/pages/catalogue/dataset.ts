// What the pages of a series and of a table have in common.
import { shownHere } from '../../../shared/citation.ts';
import type { Origin } from '../../../shared/origins.ts';
import { citeAll } from '../../components/chart/citing.ts';
import { sourceForChart } from '../../components/chart/chart-props.ts';
import type { Download } from '../../components/downloads/downloads.tsx';
import type { TextPart } from '../../components/linked-text/linked-text.tsx';
import type { PublisherFile } from '../../components/publisher-files/publisher-files.tsx';
import { rulesOf } from '../../components/terms/rules.ts';
import type { SourceRule } from '../../components/terms/terms.tsx';
import type { PageRequest } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { linkTerms } from '../../lib/term-links.ts';
import { firstSentence } from '../../lib/text.ts';
import { methodsOf, type Method, type MethodSubject } from './methods.ts';

/** One source for each publisher of the figures, the main one first. */
export type NamedSources = [
  main: { id: string; label: string },
  ...others: { id: string; label: string }[],
];

/** What is said about a dataset also when its figures may not be shown. */
export interface DatasetText {
  id: string;
  name: string;
  /** For the path above the title. */
  shortName: string;
  group: string;
  /** What is counted, in a sentence. */
  lede: string;
  /** The description from its beginning when it is longer than the lede, then the method. */
  method: TextPart[][];
  methods: Method[];
  sources: NamedSources;
  /** The address of the main source. */
  url: string;
  rules: SourceRule[];
}

/** What only a dataset with figures has. */
export interface DatasetFiles {
  files: Download[];
  publisherFiles: PublisherFile[];
  citation: string;
}

/** A series, a table, or a measure that the site works out. */
interface Dataset extends MethodSubject {
  group: string;
  description: string;
  method?: string | undefined;
}

export function textOf(
  site: Site,
  dataset: Dataset,
  names: Pick<DatasetText, 'name' | 'shortName'>,
  { sources }: Origin,
): DatasetText {
  const { id, group, description, method, source } = dataset;
  const lede = firstSentence(description);
  // The whole of it, because the middle of a text says little to a reader who came to this heading.
  const isLonger = description.length > lede.length;
  return {
    ...{ id, ...names, group, lede },
    method: linkTerms(
      site,
      [isLonger ? description : '', method ?? ''].filter((text) => text),
    ),
    methods: methodsOf(site, dataset),
    sources: nameSources(site, source, sources),
    url: site.get('sources', source).url,
    rules: rulesOf(site, sources),
  };
}

export function nameSources(site: Site, main: string, ids: readonly string[]): NamedSources {
  const nameOf = (id: string) => ({ id, label: site.get('sources', id).shortLabel });
  const publisherOf = (id: string) => site.get('sources', id).publisherId;
  const known = new Set([publisherOf(main)]);
  const others = ids.filter((id) => {
    const isNew = !known.has(publisherOf(id));
    known.add(publisherOf(id));
    return isNew;
  });
  return [nameOf(main), ...others.map(nameOf)];
}

/** "Facts and totals cited; Used with credit": what the terms allow, in a few words. */
export const nameUses = (rules: readonly SourceRule[]): string =>
  [...new Set(rules.map(({ use }) => use))].join('; ');

/**
 * A citation of every document, with what is cited in the first one and what each of them gives, and
 * of this site.
 */
export const citationOf = (
  { site, today }: Pick<PageRequest, 'site' | 'today'>,
  { sources }: Origin,
  statement: string,
  given: ReadonlyMap<string, string> = new Map(),
): string =>
  [
    ...[...new Set(sources)].flatMap((source, index) => {
      const statements = [index === 0 ? statement : '', given.get(source) ?? ''].filter(Boolean);
      return citeAll([sourceForChart(site, source)], statements.join('. '));
    }),
    shownHere(today),
  ].join(' ');
