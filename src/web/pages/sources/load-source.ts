// The page of one source.
import { formatCitation } from '../../../shared/citation.ts';
import { formatLocator } from '../../../shared/format.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import type { PublisherFile } from '../../components/publisher-files/publisher-files.tsx';
import { ruleOf } from '../../components/terms/rules.ts';
import type { SourceRule } from '../../components/terms/terms.tsx';
import { listedSource } from '../../lib/cites.ts';
import { linkStates, recordLabels, sourceKinds } from '../../lib/labels.ts';
import { NotFound } from '../../lib/page.ts';
import type { Citation, RecordOf, Site } from '../../lib/site.ts';
import { supportsOf } from './list.ts';

export interface SourceProps {
  title: string;
  shortLabel: string;
  publisher: string;
  kind: string;
  /** "Published 14 December 2026", or what is known about its date. */
  dated: string;
  period?: string;
  /** Left out when the address gave nothing on the day of the check. */
  readOn?: string;
  url: string;
  /** "nuprc.gov.ng" */
  host: string;
  /** The page of the publisher that lists this document and its later versions. */
  catalogue?: string;
  /** What the last check of the link found. */
  link: string;
  /** The day of the last check. By hand it is the day on which a person last opened the link. */
  linkDay: { term: string; day: string };
  /** False for an address that does not work, which is no longer the first thing to try. */
  isOpen: boolean;
  /** Everything on this site that relies on it, by its kind. */
  supports: { kind: Citation['kind']; label: string; items: Support[] }[];
  count: number;
  /** What it covers, how it is made and what it lacks. */
  about: { title: string; text: string }[];
  /** Its area, its units and how often a new one comes. */
  facts: { term: string; value: string }[];
  rule: SourceRule;
  /** Left out for a document that was not read. */
  citation?: string;
  files: PublisherFile[];
  /** How many more documents of this publisher there are. */
  siblings: number;
  /** The dataset to look at next, when figures come from this source. */
  dataset?: { to: string; label: string };
}

interface Support {
  to: string;
  label: string;
  /** The places in the source: "section 111(4); section 113". */
  places: string;
}

export function loadSource(site: Site, id: string): SourceProps | NotFound {
  const source = site.find('sources', id);
  if (!source) return new NotFound();
  const { title, shortLabel, publisher, publisherId, kind, url, catalogue, checkedOn } = source;
  const { period, coverage, geography, units, method, frequency, gaps } = source;
  const supports = groupSupports(site.citing(id));
  const [first] = supports.flatMap(({ kind: of, items }) =>
    of === 'series' || of === 'tables' ? items : [],
  );
  const fact = (term: string, value: string | undefined) => (value ? [{ term, value }] : []);
  return {
    ...{ title, shortLabel, publisher, url },
    kind: sourceKinds[kind],
    dated: listedSource(site, { source: id }).dated ?? '',
    ...(period ? { period } : {}),
    ...(wasRead(source) ? { readOn: checkedOn } : {}),
    host: new URL(url).hostname.replace(/^www\./, ''),
    ...(catalogue && catalogue !== url ? { catalogue } : {}),
    link: [linkStates[source.link.status], source.link.note].filter(Boolean).join(' '),
    linkDay: {
      term: source.link.status === 'by-hand' ? 'Link last opened' : 'Link last checked',
      day: source.link.checkedOn,
    },
    isOpen: source.link.status !== 'dead',
    supports,
    count: supportsOf(site, id),
    about: [
      ...(coverage ? [{ title: 'What is in it', text: coverage }] : []),
      ...(method ? [{ title: 'How it is made and used', text: method }] : []),
      { title: 'What to keep in mind', text: gaps },
    ],
    facts: [
      ...fact('Area', geography),
      ...fact('Units', units),
      ...fact('How often', frequency),
      ...fact('Newer issues', source.ended ? 'No newer issue comes under this title' : ''),
    ],
    rule: ruleOf(source),
    ...(wasRead(source)
      ? { citation: formatCitation({ publisher, title, url, readOn: checkedOn }) }
      : {}),
    files: newestFirst(site.releases.filter((release) => release.source === id)).map((release) =>
      publisherFile(release),
    ),
    siblings: site.sources.filter((other) => other.publisherId === publisherId).length - 1,
    ...(first ? { dataset: { to: first.to, label: first.label } } : {}),
  };
}

/** An address that gave nothing on the day of the check was not read that day either. */
const wasRead = ({ link, checkedOn }: RecordOf<'sources'>) =>
  link.status === 'ok' || link.status === 'by-hand' || link.checkedOn > checkedOn;

/** The records by their kind, each once with all of its places in the source. */
function groupSupports(citations: readonly Citation[]): SourceProps['supports'] {
  const kinds = Object.keys(recordLabels) as Citation['kind'][];
  return kinds.flatMap((kind) => {
    const items = new Map<string, { label: string; places: string[] }>();
    for (const { kind: own, name, to, locator } of citations) {
      if (own !== kind) continue;
      const item = items.get(to) ?? { label: name, places: [] };
      if (locator) item.places.push(formatLocator(locator));
      items.set(to, item);
    }
    if (!items.size) return [];
    const list = [...items].map(([to, { label, places }]) => ({
      to,
      label,
      places: places.join('; '),
    }));
    return [{ kind, label: recordLabels[kind], items: list }];
  });
}
