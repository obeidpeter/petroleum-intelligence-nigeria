// The list of all sources: which ones the filters leave, in which order, and which part is shown.
import { formatCount } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import type { PagerTarget } from '../../components/pager/pager.tsx';
import { sourceKinds, sourceUses } from '../../lib/labels.ts';
import type { PageRequest } from '../../lib/page.ts';
import { readQuery, writeQuery, type QueryNotice } from '../../lib/query.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { simplify } from '../../lib/words.ts';
import { filters, part } from './parameters.ts';

type Source = RecordOf<'sources'>;
type Kind = Source['kind'];

export interface ListedDocument {
  id: string;
  title: string;
  publisher: string;
  kind: string;
  /** What this site does with it. */
  use: string;
  /** How many pages and records rely on it. */
  supports: number;
}

export interface ListProps {
  q: string;
  kind: '' | Kind;
  notices: QueryNotice[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs?: string;
  documents: ListedDocument[];
  /** The place of the first one that is shown, counted from 1. */
  from: number;
  found: number;
  total: number;
  /** How many more match in other kinds. */
  elsewhere: number;
  part: number;
  parts: number;
  before?: PagerTarget;
  next?: PagerTarget;
  checkedOn: string;
}

/** So many are short enough to read on a phone, and leave room in the page for twice the data. */
const most = 50;

interface Weighed {
  source: Source;
  supports: number;
}

/** Every source, the ones that support most of this site first. */
const byWeight = oncePer((site: Site): readonly Weighed[] =>
  site.sources
    .map((source) => ({ source, supports: supportsOf(site, source.id) }))
    .sort((a, b) => b.supports - a.supports || a.source.title.localeCompare(b.source.title, 'en')),
);

/** "129 entries": the series, tables, pages and records that rely on a source. */
export const countEntries = (count: number): string => formatCount(count, 'entry', 'entries');

/** How many pages and records rely on a source. One with several places in it counts once. */
export const supportsOf = (site: Site, id: string): number =>
  new Set(site.citing(id).map(({ to }) => to)).size;

export function loadList({ site, query, find }: PageRequest): ListProps {
  const { values, notices } = readQuery(query, { ...filters, part });
  const { q, kind } = values;
  const { matching, readAs } = look(site, q, find);
  const found = matching.filter(({ source }) => !kind || source.kind === kind);
  const parts = Math.max(1, Math.ceil(found.length / most));
  const shown = Math.min(values.part, parts);
  const start = (shown - 1) * most;
  const linkTo = (number: number): PagerTarget => ({
    to: 'sources',
    query: writeQuery({ q, kind, part: number }, { ...filters, part }),
    label: `Sources ${(number - 1) * most + 1} to ${Math.min(number * most, found.length)}`,
  });
  return {
    q,
    kind,
    notices: [
      ...notices,
      ...(shown < values.part
        ? [
            {
              name: 'part',
              text: `The link asks for page ${values.part} of the list, which has ${parts}. This is the last one.`,
            },
          ]
        : []),
    ],
    ...(found.length && readAs ? { readAs } : {}),
    documents: found.slice(start, start + most).map(({ source, supports }) => ({
      id: source.id,
      title: source.title,
      publisher: source.publisher,
      kind: sourceKinds[source.kind],
      use: sourceUses[source.terms.policy].label,
      supports,
    })),
    from: start + 1,
    found: found.length,
    total: site.sources.length,
    elsewhere: matching.length - found.length,
    part: shown,
    parts,
    ...(shown > 1 ? { before: linkTo(shown - 1) } : {}),
    ...(shown < parts ? { next: linkTo(shown + 1) } : {}),
    checkedOn: site.site.checkedOn,
  };
}

interface Matching {
  matching: readonly Weighed[];
  readAs?: string;
}

/** The sources for these words, the best first. The whole name of a publisher finds all of its own. */
function look(site: Site, q: string, find: PageRequest['find']): Matching {
  const all = byWeight(site);
  if (!q) return { matching: all };
  const wanted = simplify(q);
  const isPublisher = ({ publisher, publisherId }: Source) =>
    simplify(publisher) === wanted || simplify(publisherId) === wanted;
  const { entries, readAs } = find(q, { kind: 'Source' });
  const places = new Map(entries.map(({ to }, index) => [to, index]));
  const placeOf = ({ id }: Source) => places.get(`sources/${id}`) ?? places.size;
  const own = all.filter(({ source }) => isPublisher(source));
  const matching = all
    .filter(
      ({ source }) =>
        places.has(`sources/${source.id}`) || own.some((item) => item.source === source),
    )
    .sort((a, b) => placeOf(a.source) - placeOf(b.source));
  return { matching, ...(readAs && !own.length ? { readAs } : {}) };
}
