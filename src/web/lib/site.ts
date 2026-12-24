import type { DeepReadonly, SiteData } from '../../shared/types.ts';

/** The lists of records in SiteData, by their name: "sources", "assets" and so on. */
export type Kind = {
  [Name in keyof SiteData]: SiteData[Name] extends readonly { id: string }[] ? Name : never;
}[keyof SiteData];
export type RecordOf<Name extends Kind> = DeepReadonly<SiteData[Name][number]>;

/** The kinds of records that name their sources, and "boundary" for the shapes of the states. */
type CitingKind =
  | Extract<
      Kind,
      | 'series'
      | 'tables'
      | 'assets'
      | 'routes'
      | 'fees'
      | 'guide'
      | 'glossary'
      | 'calendar'
      | 'blocks'
    >
  | 'boundary';

/** A record that relies on a source. */
export interface Citation {
  kind: CitingKind;
  name: string;
  /** A site link to the page with the record. */
  to: string;
  /** The page or section of the source, when the record names one. */
  locator?: string;
}

/**
 * Every record, with the look-ups that several pages need. They are made once and serve every
 * request, so nothing in them can be changed: copy a list before you sort it.
 */
export interface Site extends DeepReadonly<SiteData> {
  /** The record that an address names, or undefined when there is none. */
  find<Name extends Kind>(kind: Name, id: string | undefined): RecordOf<Name> | undefined;
  /** The record that another record names. It exists, because the build checks every reference. */
  get<Name extends Kind>(kind: Name, id: string): RecordOf<Name>;
  /** What relies on a source, in the order of the pages. A record can appear with two locators. */
  citing(source: string): readonly Citation[];
  /** The map records that lie in a state. An offshore record lies in none. */
  inState(state: string): readonly RecordOf<'assets'>[];
}

export function makeSite(data: SiteData): Site {
  const byKind = new Map<string, Map<string, { id: string }>>();
  for (const [kind, records] of Object.entries(data))
    if (Array.isArray(records))
      byKind.set(kind, new Map((records as { id: string }[]).map((item) => [item.id, item])));
  const find = <Name extends Kind>(kind: Name, id: string | undefined) =>
    byKind.get(kind)?.get(id ?? '') as RecordOf<Name> | undefined;

  const citations = listCitations(data);
  const states = groupBy(
    data.assets.flatMap((asset) => asset.states.map((state) => [state, asset] as const)),
  );
  return {
    ...data,
    find,
    get(kind, id) {
      const record = find(kind, id);
      if (!record) throw new RangeError(`There is no "${id}" in ${kind}`);
      return record;
    },
    citing: (source) => citations.get(source) ?? [],
    inState: (state) => states.get(state) ?? [],
  };
}

function groupBy<Item>(pairs: readonly (readonly [string, Item])[]): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const [key, item] of pairs) {
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

interface Cite {
  source: string;
  locator?: string | undefined;
}

/** Everything that cites a source, by the id of the source. */
function listCitations(data: SiteData): Map<string, Citation[]> {
  const pairs: [string, Citation][] = [];
  const add = (
    kind: Citation['kind'],
    name: string,
    to: string,
    cites: readonly (Cite | undefined)[],
  ) => {
    const seen = new Set<string>();
    for (const cite of cites) {
      if (!cite) continue;
      const { source, locator } = cite;
      const key = `${source} ${locator ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push([source, { kind, name, to, ...(locator ? { locator } : {}) }]);
    }
  };
  const releases = new Map(data.releases.map((release) => [release.id, release.source]));
  const ofRelease = (id: string | undefined) => {
    const source = releases.get(id ?? '');
    return source ? { source } : undefined;
  };

  for (const { id, shortName: name, source, observations, annual = [] } of data.series)
    add('series', name, `catalogue/${id}`, [
      { source },
      ...observations.map(({ release }) => ofRelease(release)),
      ...annual,
    ]);
  for (const { id, title, source, release } of data.tables)
    add('tables', title, `catalogue/${id}`, [{ source }, ofRelease(release)]);
  for (const { id, name, evidence, capacity, location } of data.assets)
    add('assets', name, `assets/${id}`, [
      ...evidence,
      capacity && { source: capacity.source },
      location.source ? { source: location.source } : undefined,
    ]);
  for (const { id, name, sources, costs, permits, unconfirmed = [] } of data.routes)
    add('routes', name, `business/${id}`, [
      ...sources.map((source) => ({ source })),
      ...costs.map(({ source }) => (source ? { source } : undefined)),
      ...[...permits, ...unconfirmed].flatMap(({ cites }) => cites),
    ]);
  for (const { id, title, source } of data.fees) add('fees', title, `fees/${id}`, [{ source }]);
  for (const { id, title, paragraphs } of data.guide)
    add(
      'guide',
      title,
      `guide/${id}`,
      paragraphs.flatMap(({ cites }) => cites),
    );
  for (const { term, id, cites } of data.glossary) add('glossary', term, `glossary/${id}`, cites);
  for (const { id, title, cites } of data.calendar) add('calendar', title, `calendar/${id}`, cites);
  for (const { id, name, source } of data.blocks)
    add('blocks', name, `licensing/${id}`, [{ source }]);
  add('boundary', data.boundary.name, 'map', [
    { source: data.boundary.source },
    ...data.ground.madeFrom.map(({ source }) => ({ source })),
  ]);
  return groupBy(pairs);
}
