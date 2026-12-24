// Writes every page. The worker imports this file and no other one of src/web/.
import type { ComponentChildren } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { isId } from '../shared/ids.ts';
import { linkAddress } from '../shared/links.ts';
import { oncePer } from '../shared/once.ts';
import type { ClientFiles, PageOptions, PageResult, Pages, Problem } from '../shared/rendering.ts';
import { dateInLagos } from '../shared/today.ts';
import type { SiteData } from '../shared/types.ts';
import { IslandScripts } from './components/island/island.tsx';
import { NotFound, Redirect, type PageModule, type SearchEntry } from './lib/page.ts';
import { makeSearch, type Found } from './lib/search.ts';
import { makeSite } from './lib/site.ts';
import features from './pages/index.gen.ts';
import { Document } from './shell/document.tsx';
import { footerLinksFor, navigationFor } from './shell/navigation.ts';
import { NotFoundPage } from './shell/not-found.tsx';
import { ProblemPage } from './shell/problem.tsx';

/** Every type of page, by the name of its folder. Each has props of its own, which load() makes. */
export const pages: readonly PageModule<object>[] = Object.values(
  features as unknown as Record<string, PageModule<object>>,
);

const siteOf = oncePer(makeSite);

/** Everything that the site search can find. */
export const listEntries = (data: SiteData): SearchEntry[] =>
  pages.flatMap((page) => page.search?.(siteOf(data)) ?? []);
const searchOf = oncePer((data: SiteData) => makeSearch(listEntries(data)));

/**
 * Works out what every page needs, such as the words of the search, and what takes a page long the
 * first time. The worker does it when it starts, because the time for one answer is much shorter.
 */
export function prepare(data: SiteData): void {
  searchOf(data);
  for (const page of pages) page.prepare?.(siteOf(data));
}

/** Every address of each type of page, and some with a query, for the tests. */
export const listPages = (data: SiteData) =>
  pages.map(({ id, paths, addresses, examples }) => ({
    id,
    paths,
    addresses: addresses(siteOf(data)),
    examples: examples?.(siteOf(data)) ?? [],
  }));

/** What the site search finds, the best first. */
export const findEntries = (data: SiteData, words: string, most?: number): Found =>
  searchOf(data)(words, { most });

// ---------- Addresses ----------

interface Place {
  page: PageModule<object>;
  pattern: string;
  params: Record<string, string>;
  /** The one spelling of this address: lower case, without a slash at the end. */
  path: string;
}

/** Finds the page for a path in any spelling, or nothing when no page has this address. */
function findPlace(path: string): Place | undefined {
  const parts = simplify(path);
  if (!parts) return undefined;
  const places = pages.flatMap((page) =>
    page.paths.flatMap((pattern): Place[] => {
      const wanted = split(pattern);
      if (wanted.length !== parts.length) return [];
      const params: Record<string, string> = {};
      for (const [index, name] of wanted.entries()) {
        const part = parts[index] as string;
        if (!name.startsWith(':') && name !== part) return [];
        if (name.startsWith(':')) {
          if (!isId(part)) return [];
          params[name.slice(1)] = part;
        }
      }
      return [{ page, pattern, params, path: `/${parts.join('/')}` }];
    }),
  );
  // "/business/fees" is a page of its own and no record named "fees".
  const ids = ({ params }: Place) => Object.keys(params).length;
  return places.sort((a, b) => ids(a) - ids(b))[0];
}

export const findPage: Pages['findPage'] = (path) => {
  const place = findPlace(path);
  return place && { pattern: place.pattern, acceptsForm: place.page.acceptsForm === true };
};

const split = (path: string) => path.split('/').filter((part) => part);

/** The parts of a path as this site spells them, or nothing when it cannot be read. */
function simplify(path: string): string[] | undefined {
  try {
    const parts = split(decodeURIComponent(path).toLowerCase());
    return parts.join('/') === 'index.html' ? [] : parts;
  } catch {
    return undefined; // A lone "%", for example.
  }
}

// ---------- Pages ----------

/** What every page needs to know about the request. */
interface Visit {
  url: URL;
  data: SiteData;
  now: Date;
  files: ClientFiles;
}

/**
 * The page for an address. `now` decides which day it is; the page shows it, so the same address
 * gives the same HTML until midnight in Lagos.
 */
export function renderPage(
  url: URL,
  data: SiteData,
  now: Date,
  { files, form, sizeOf, ask }: PageOptions,
): PageResult {
  const visit = { url, data, now, files };
  const place = findPlace(url.pathname);
  if (!place) return { kind: 'not-found' };
  const { page, params, path } = place;
  if (path !== url.pathname) return { kind: 'redirect', to: path + url.search, permanent: true };

  const props = page.load({
    site: siteOf(data),
    params,
    query: url.searchParams,
    ...(form ? { form } : {}),
    today: dateInLagos(now),
    find: searchOf(data),
    fileSize(file) {
      const size = sizeOf?.(file);
      if (size === undefined) throw new RangeError(`This site has no file ${file}`);
      return size;
    },
    ask(question) {
      if (!ask) throw new RangeError('Nobody answers questions here');
      return ask(question);
    },
  });
  if (props instanceof NotFound) return { kind: 'not-found' };
  if (props instanceof Redirect)
    return { kind: 'redirect', to: linkAddress(props.to), permanent: false };
  return {
    kind: 'page',
    html: () => write(visit, page.head(props), <page.component {...props} />, page),
  };
}

/** The page for an address that does not exist. */
export function renderNotFound(
  url: URL,
  data: SiteData,
  now: Date,
  { files }: PageOptions,
): string {
  const head = {
    title: 'Page not found',
    description: 'There is no page of this site at this address.',
  };
  return write({ url, data, now, files }, head, <NotFoundPage exists={exists} />);
}

/** The page for a request that failed, or that was refused for a reason the reader may see. */
export function renderProblem(
  url: URL,
  data: SiteData,
  now: Date,
  { files }: PageOptions,
  problem: Problem,
): string {
  const head = { title: problem.title, description: problem.message };
  return write({ url, data, now, files }, head, <ProblemPage {...problem} />);
}

const exists = (path: string) => findPlace(path) !== undefined;
const canSearch = () => exists(linkAddress('search'));

function write(
  { url, data, now, files }: Visit,
  { title, description }: { title: string; description: string },
  content: ComponentChildren,
  { id = '', within, isWide }: Partial<PageModule<object>> = {},
): string {
  const { firstPaint, main, islands } = files;
  const own = files.pageStyles[id];
  const styles = own ? [files.styles, own] : [files.styles];
  return (
    '<!doctype html>' +
    renderToString(
      <IslandScripts.Provider value={islands}>
        <Document
          title={title}
          description={description}
          files={{ firstPaint, styles, main }}
          navigation={navigationFor(pages, url.pathname, within)}
          canSearch={canSearch()}
          footerLinks={footerLinksFor(exists)}
          today={dateInLagos(now)}
          checkedOn={data.site.checkedOn}
          address={url.href}
          isWide={isWide === true}
        >
          {content}
        </Document>
      </IslandScripts.Provider>,
    )
  );
}
