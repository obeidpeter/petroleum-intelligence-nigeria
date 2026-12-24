// Who comes here: a journalist, an analyst or a buyer who has the name of one refinery, field or
// depot and needs a fact about it with proof, often from a search engine and on a phone. They ask
// what it is, whether it runs, who runs it, where exactly it stands, and how sure that is. The first
// screen therefore says the kind, the status with its day and what the facility is, with the number
// of documents behind it and the last check beside that. Then come the facts one by one, each with
// its limits, and the table of the documents that anybody can open.
import { formatDate } from '../../../shared/format.ts';
import type { MapRecord } from '../../../shared/map-records.ts';
import { oncePer } from '../../../shared/once.ts';
import { toRecordDetails } from '../../../shared/record-details.ts';
import { describeStatus } from '../../components/layer-shape/shapes.ts';
import { filterRecords, type MapFilter } from '../../components/map/filter.ts';
import { mapRecords, recordMap } from '../../components/map/maps.ts';
import { citedSource } from '../../lib/cites.ts';
import { entriesOf } from '../../lib/entries.ts';
import { NotFound, Redirect, type PageModule, type PageRequest } from '../../lib/page.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { linkTerms } from '../../lib/term-links.ts';
import { firstSentence, toDescription, toTitle } from '../../lib/text.ts';
import { AssetPage, type AssetProps, type Document, type ListedRecord } from './asset.tsx';
import { missingOf, stepsFrom } from './leads.ts';
import { sectorWords } from './sector.ts';

type Asset = RecordOf<'assets'>;

/** So many others of its kind are named. The list of facilities has them all. */
const mostOthers = 8;

const byName = oncePer((site: Site) =>
  [...site.assets].sort((a, b) => a.name.localeCompare(b.name, 'en')),
);

function load({ site, params, today }: PageRequest): AssetProps | NotFound | Redirect {
  // The list of all facilities is a part of the map.
  if (!params['id']) return new Redirect('assets');
  const asset = site.find('assets', params['id']);
  if (!asset) return new NotFound();
  const layer = site.get('layers', asset.layer);
  const { capacity, owners } = toRecordDetails(asset, (id) => site.get('sources', id));
  const { operator, statusAsOf, location } = asset;
  const start = firstSentence(asset.description);
  const [what = [], more = []] = linkTerms(site, [
    start,
    asset.description.slice(start.length).trim(),
  ]);
  const documents = documentsOf(site, asset);
  return {
    id: asset.id,
    name: asset.name,
    aliases: otherNames(asset),
    description: asset.description,
    what,
    more,
    layer,
    status: asset.status,
    ...(statusAsOf ? { statusAsOf } : {}),
    geography: asset.geography,
    states: asset.states.map((id) => site.get('states', id)),
    isOffshore: asset.offshore,
    precision: asset.precision,
    precisionNote: asset.precisionNote,
    ...(asset.precision === 'corridor' ? {} : { point: asset.point }),
    ...(location.source ? { positionFrom: citedSource(site, { source: location.source }) } : {}),
    ...(operator ? { operator: { name: operator, count: countOf(site, operator) } } : {}),
    ...(owners ? { owners } : {}),
    ...(capacity ? { capacity } : {}),
    sector: { name: asset.sector, ...sectorWords(asset.sector, asset.layer) },
    documents,
    lastCheck: asset.lastVerified,
    nextCheck: asset.reviewBy,
    isDue: asset.reviewBy < today,
    map: recordMap(site, asset.id),
    missing: missingOf(site, asset),
    related: (asset.related ?? []).map((id) => toListed(site, site.get('assets', id))),
    others: othersOf(site, asset),
    citation: `Petroleum Intelligence Nigeria, record of ${asset.name}, checked on ${formatDate(asset.lastVerified)} against ${sourcesInText(documents)}, opened on ${formatDate(today)}.`,
    steps: stepsFrom(site, asset),
  };
}

/** Without the names that differ only in capitals and signs. They are there for the search. */
function otherNames({ name, aliases }: Asset): string[] {
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
  const known = new Set([plain(name)]);
  return aliases.filter((alias) => !known.has(plain(alias)) && known.add(plain(alias)));
}

const toListed = (site: Site, asset: Asset): ListedRecord => ({
  id: asset.id,
  name: asset.name,
  geography: asset.geography,
  status: asset.status,
  precision: asset.precision,
  layer: site.get('layers', asset.layer),
});

/** "NMDPRA factsheet", or "NMDPRA factsheet and 2 other sources": the main source stands first. */
function sourcesInText([main, ...rest]: readonly Document[]): string {
  if (!rest.length) return main?.name ?? '';
  return `${main?.name} and ${rest.length === 1 ? 'one other source' : `${rest.length} other sources`}`;
}

/**
 * The evidence of a record. Some records name the source of the position or of the capacity in its
 * own place only, and a reader who wants proof needs those as well.
 */
function documentsOf(site: Site, { evidence, location, capacity }: Asset): Document[] {
  const known = new Set(evidence.map(({ source }) => source));
  const rest = [
    ...(capacity ? [{ source: capacity.source, supports: 'The capacity' }] : []),
    ...(location.source
      ? [{ source: location.source, supports: 'The position of the mark on the map' }]
      : []),
  ].filter(({ source }) => !known.has(source));
  return [...evidence, ...rest].map(({ supports, ...cite }) => {
    const { publisher, published } = site.get('sources', cite.source);
    const date = 'date' in cite ? cite.date : undefined;
    return {
      ...citedSource(site, { source: cite.source }),
      id: cite.source,
      ...('locator' in cite && cite.locator ? { locator: cite.locator } : {}),
      publisher,
      supports,
      date: date ? formatDate(date) : published,
    };
  });
}

/** How many facilities the list shows for these filters. */
const inList = (site: Site, filter: MapFilter): readonly MapRecord[] => {
  const { records, layers } = mapRecords(site);
  return filterRecords(records, filter, { layers, states: site.states });
};

/** The number under this operator, when the list has no others with these words. */
function countOf(site: Site, operator: string): number {
  const found = inList(site, { q: operator });
  return found.every((record) => record.operator === operator) ? found.length : 1;
}

/** Others of its kind in the same states, or at sea for one at sea. */
function othersOf(site: Site, asset: Asset): AssetProps['others'] {
  const { layer, states, related = [] } = asset;
  const near = byName(site).filter(
    (other) =>
      other.id !== asset.id &&
      other.layer === layer &&
      (states.length ? states.some((state) => other.states.includes(state)) : other.offshore),
  );
  // The connected ones stand on the page already.
  const found = near.filter(({ id }) => !related.includes(id));
  const records = found.slice(0, mostOthers).map((other) => toListed(site, other));
  // All of the kind are more use than a list that this page has already.
  const [state] = found.length > records.length && states.length < 2 ? states : [];
  const q = found.length > records.length && !states.length ? 'offshore' : '';
  return {
    records,
    isOnlyOne: !near.length,
    all: {
      count: inList(site, { layers: [layer], state, q }).length,
      query: { layers: layer, ...(state ? { state } : {}), ...(q ? { q } : {}) },
      isNear: Boolean(state ?? q),
    },
  };
}

function head({ name, layer, status, statusAsOf, geography, description }: AssetProps) {
  return {
    title: toTitle(name, ': status, operator and sources', ': status and sources', ': status'),
    description: toDescription(
      `${layer.singular}, ${geography}. ${describeStatus(status, statusAsOf)}. ${description}`,
    ),
  };
}

export default {
  id: 'assets',
  paths: ['/assets', '/assets/:id'],
  within: 'map',
  load,
  head,
  component: AssetPage,
  addresses: ({ assets }) => assets.map(({ id }) => `/assets/${id}`),
  search: (site) => entriesOf(site, 'assets'),
} satisfies PageModule<AssetProps>;
