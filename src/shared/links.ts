// Links between pages of this site, as the files in data/ write them: a page, or a page and the
// record it shows ("map/bonny"). Only this file knows the addresses, so a page can move without a
// change to the data.
import { isId } from './ids.ts';

/** Each page with the kinds of record it can show. A page without kinds takes no id. */
const pages = {
  home: [],
  explore: ['series'],
  map: ['assets', 'layers'],
  states: ['states'],
  assets: ['assets'],
  business: ['routes'],
  fees: ['fees'],
  guide: ['guide'],
  licensing: ['blocks'],
  calendar: ['calendar'],
  glossary: ['glossary'],
  catalogue: ['series', 'tables'],
  sources: ['sources'],
  changes: [],
  about: [],
  ask: [],
  search: [],
} as const;

export type PageName = keyof typeof pages;
export type LinkedKind = (typeof pages)[PageName][number];

export interface SiteLink {
  page: PageName;
  /** The record that the page shows. Without it, the link leads to the page itself. */
  id?: string;
}

/** Every page that a link can name, in this order. */
export const pageNames = Object.keys(pages) as readonly PageName[];

export const isPageName = (name: string): name is PageName => Object.hasOwn(pages, name);

/** The kinds of record that an id on this page can name. */
export const kindsOn = (page: PageName): readonly LinkedKind[] => pages[page];

/** Reads "page" or "page/id". Returns undefined for anything else, https addresses included. */
export function parseSiteLink(link: string): SiteLink | undefined {
  const [page = '', id, ...rest] = link.split('/');
  if (!isPageName(page) || rest.length) return undefined;
  if (id === undefined) return { page };
  return isId(id) && pages[page].length ? { page, id } : undefined;
}

/** The layers of the map. An id after "map/" names one of them or a record. */
export const mapLayers: readonly string[] = [
  'field',
  'terminal',
  'processing',
  'lng',
  'cng',
  'pipeline',
  'refinery',
  'depot',
  'power',
];
/** The layers that "map/gas" shows. */
export const gasLayers: readonly string[] = ['processing', 'lng', 'cng'];

/** What the map shows for a business route, as a list: assets, layers, "gas" or "all". */
export const mapTargets = ({
  atlasTarget,
}: {
  atlasTarget: string | readonly string[];
}): readonly string[] => [atlasTarget].flat();

/** The part of an address after the "?", by name. A list becomes one value with commas. */
export type Query = Readonly<Record<string, string | number | readonly string[] | undefined>>;

interface Address {
  path: string;
  query?: Query;
  /** The id of an element on the page. */
  hash?: string | undefined;
}

/** Where each page is. Every address has one spelling: lower case, without a slash at the end. */
const addresses: Record<PageName, (id?: string) => Address> = {
  home: () => ({ path: '/' }),
  explore: (id) => ({ path: '/explore', query: { s: id } }),
  map: (id) => ({ path: '/map', ...(id ? { query: mapQuery(id) } : {}) }),
  states: (id) => ({ path: below('/states', id) }),
  // The list of records is a view of the map.
  assets: (id) => (id ? { path: `/assets/${id}` } : { path: '/map', query: { view: 'list' } }),
  business: (id) => ({ path: below('/business', id) }),
  fees: (id) => ({ path: '/business/fees', hash: id }),
  // The sections about this site stand together on one page.
  guide: (id) =>
    id?.startsWith('about-') ? { path: '/about', hash: id } : { path: below('/guide', id) },
  licensing: (id) => ({ path: '/licensing', hash: id }),
  calendar: (id) => ({ path: '/calendar', hash: id }),
  glossary: (id) => ({ path: below('/glossary', id) }),
  catalogue: (id) => ({ path: below('/catalogue', id) }),
  sources: (id) => ({ path: below('/sources', id) }),
  changes: () => ({ path: '/changes' }),
  about: () => ({ path: '/about' }),
  ask: () => ({ path: '/ask' }),
  search: () => ({ path: '/search' }),
};

const below = (path: string, id: string | undefined) => (id ? `${path}/${id}` : path);

/** "all" and "gas" are views of the map that a business route can name. */
function mapQuery(id: string): Query {
  if (id === 'all') return {};
  if (id === 'gas') return { layers: gasLayers };
  return mapLayers.includes(id) ? { layers: id } : { asset: id };
}

/**
 * The address for a link in the data, with more values after the "?" if there are any, and with the
 * id of an element on that page. An https address is returned as it is.
 */
export function linkAddress(link: string, query: Query = {}, place?: string): string {
  if (link.startsWith('https://')) return link;
  const parsed = parseSiteLink(link);
  if (!parsed) throw new RangeError(`"${link}" is not a page of this site or an https address`);
  const { path, query: own, hash = place } = addresses[parsed.page](parsed.id);
  return path + queryText({ ...own, ...query }) + (hash ? `#${hash}` : '');
}

/** "?s=crude,gas&from=2025-01", or nothing. Empty values are left out. */
export function queryText(query: Query): string {
  const parts = Object.entries(query).flatMap(([name, value]) => {
    const text = typeof value === 'object' ? value.join(',') : String(value ?? '');
    // A comma may stand in an address as it is, and is easier to read.
    return text ? `${name}=${encodeURIComponent(text).replaceAll('%2C', ',')}` : [];
  });
  return parts.length ? `?${parts.join('&')}` : '';
}
