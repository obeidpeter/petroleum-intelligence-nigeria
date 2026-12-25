// What the worker and src/web/render.tsx agree on. The worker imports that file and no other one of
// src/web/, and its own types come from here, because the worker is checked without JSX.
import type { Query } from './links.ts';
import type { SiteData } from './types.ts';

/** The files of the browser, under the names that the build gave them. */
export interface ClientFiles {
  /** Sets the theme before the first paint. */
  firstPaint: string;
  /** The styles of every page. */
  styles: string;
  /** The styles that only one type of page needs, by its id. Not every page has some. */
  pageStyles: Readonly<Record<string, string>>;
  /** The script of every page, and then the files that it needs at once. */
  main: readonly string[];
  /** The scripts of each island, by the name of the island. */
  islands: Readonly<Record<string, readonly string[]>>;
}

export interface PageOptions {
  files: ClientFiles;
  /** The size in bytes of a file that the site serves, or undefined when there is no such file. */
  sizeOf?: ((path: string) => number | undefined) | undefined;
  /** The fields that were sent with POST. Only for a page that accepts a form. */
  form?: URLSearchParams | undefined;
  /** Answers a question, for the page where readers ask. */
  ask?: ((question: string) => unknown) | undefined;
}

export type PageResult =
  /** The HTML is written only when it is asked for: a current copy needs none. */
  | { kind: 'page'; html: () => string }
  /** No page or no record has this address. renderNotFound() writes the page that says so. */
  | { kind: 'not-found' }
  /** `to` is always a path of this site. Permanent for another spelling of the same address. */
  | { kind: 'redirect'; to: string; permanent: boolean };

/** What the reader is told about a request that failed or was refused. */
export interface Problem {
  title: string;
  message: string;
  /** Names the line in the log that belongs to an error. */
  requestId?: string | undefined;
  /** The path of the page whose form was sent, such as "/ask". */
  form?: string | undefined;
}

export interface PageAddress {
  /** The pattern of the address, such as "/glossary/:id". */
  pattern: string;
  acceptsForm: boolean;
}

export interface Findings<Entry> {
  /** The best first. */
  entries: Entry[];
  /** The words as they were read, when a spelling mistake was corrected. */
  readAs?: string;
}

/** What the suggestions show of an entry, and where it leads. */
export interface FoundEntry {
  kind: string;
  name: string;
  text: string;
  /** A site link, with the filters that belong to it. */
  to: string;
  query?: Query;
}

/** The functions of src/web/render.tsx that the worker calls. */
export interface Pages {
  /** What kind of page has this path, in any spelling, or undefined when there is none. */
  findPage(path: string): PageAddress | undefined;
  /** `now` decides which day it is, and nothing else. */
  renderPage(url: URL, data: SiteData, now: Date, options: PageOptions): PageResult;
  renderNotFound(url: URL, data: SiteData, now: Date, options: PageOptions): string;
  renderProblem(
    url: URL,
    data: SiteData,
    now: Date,
    options: PageOptions,
    problem: Problem,
  ): string;
  /** What the site search finds. */
  findEntries(data: SiteData, words: string): Findings<FoundEntry>;
  /** Every page type with its canonical addresses. */
  listPages(data: SiteData): readonly { addresses: readonly string[] }[];
}
