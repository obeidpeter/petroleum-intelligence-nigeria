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
  licensing: [],
  calendar: [],
  glossary: ['glossary'],
  catalogue: ['series', 'tables'],
  sources: ['sources'],
  changes: [],
  about: [],
  ask: [],
} as const;

export type PageName = keyof typeof pages;
export type LinkedKind = (typeof pages)[PageName][number];

export interface SiteLink {
  page: PageName;
  /** The record that the page shows. Without it, the link leads to the page itself. */
  id?: string;
}

const isPage = (name: string): name is PageName => Object.hasOwn(pages, name);

/** The kinds of record that an id on this page can name. */
export const kindsOn = (page: PageName): readonly LinkedKind[] => pages[page];

/** Reads "page" or "page/id". Returns undefined for anything else, https addresses included. */
export function parseSiteLink(link: string): SiteLink | undefined {
  const [page = '', id, ...rest] = link.split('/');
  if (!isPage(page) || rest.length) return undefined;
  if (id === undefined) return { page };
  return isId(id) && pages[page].length ? { page, id } : undefined;
}

/**
 * Where each page is today: its address, and whether that address takes the id of a record. The
 * pages that do not exist yet lead to the closest one that does.
 */
const addresses: Record<PageName, { path: string; takesId?: true }> = {
  home: { path: 'overview' },
  explore: { path: 'overview' },
  map: { path: 'atlas', takesId: true },
  states: { path: 'atlas' },
  assets: { path: 'atlas', takesId: true },
  business: { path: 'founders', takesId: true },
  fees: { path: 'founders' },
  guide: { path: 'sources' },
  licensing: { path: 'sources' },
  calendar: { path: 'sources' },
  glossary: { path: 'sources' },
  catalogue: { path: 'sources' },
  sources: { path: 'sources' },
  changes: { path: 'sources' },
  about: { path: 'sources' },
  ask: { path: 'assistant' },
};

/** The address for a link in the data. An https address is returned as it is. */
export function linkAddress(link: string): string {
  if (link.startsWith('https://')) return link;
  const parsed = parseSiteLink(link);
  if (!parsed) throw new RangeError(`"${link}" is not a page of this site or an https address`);
  const { path, takesId } = addresses[parsed.page];
  return takesId && parsed.id ? `#${path}/${parsed.id}` : `#${path}`;
}
