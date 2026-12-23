import type { ComponentType } from 'preact';
import type { Search } from './search.ts';
import type { Site } from './site.ts';

/** The default export of src/web/pages/<id>/index.ts: one type of page. */
export interface PageModule<Props> {
  /** The name of the folder. */
  id: string;
  /** Address patterns, such as "/glossary" and "/glossary/:id". A part with a colon is an id. */
  paths: readonly string[];
  /**
   * Its place in the header and the menu, under the short name in labels.ts. Left out for a page
   * that is reached in another way.
   */
  nav?: { order: number; place: 'bar' | 'menu' };
  /**
   * Works out what the page shows, and nothing more: the props of an island are sent to the
   * browser. It reads no clock and gives the same result for the same request.
   */
  load(request: PageRequest): Props | NotFound | Redirect;
  /** A title of at most 65 characters and a description of at most 160, true for this address. */
  head(props: Props): { title: string; description: string };
  component: ComponentType<Props>;
  /** Every address of this type. The tests open all of them. */
  addresses(site: Site): readonly string[];
  /**
   * Addresses with a query, for a page that reads one: each parameter at least once, with a value
   * that changes the page. The tests open them like the others and measure their time and size.
   */
  examples?(site: Site): readonly string[];
  /** What the site search finds on these pages. */
  search?(site: Site): readonly SearchEntry[];
  /** Only for a page that also answers a form sent with POST. */
  acceptsForm?: true;
}

export interface PageRequest {
  site: Site;
  /** The ids in the address: { id: "condensate" } for "/glossary/condensate". */
  params: Readonly<Record<string, string>>;
  /** What follows the "?" in the address. Read it with readQuery() from query.ts. */
  query: URLSearchParams;
  /** The fields of a form that was sent with POST. Only for a page with `acceptsForm`. */
  form?: URLSearchParams;
  /** The date in Lagos, as YYYY-MM-DD. */
  today: string;
  /** The site search, for the page with its results. */
  find: Search;
  /** The size in bytes of a file that this site serves, such as "/data/v1/series/gas.csv". */
  fileSize: (path: string) => number;
}

export interface SearchEntry {
  /** What it is, in the words of a reader: "Term", "Map record". Results are grouped by it. */
  kind: string;
  name: string;
  /** Other names that a reader may type. */
  aliases: readonly string[];
  /** A site link, such as "glossary/condensate". */
  to: string;
  /** A sentence about it. */
  text: string;
}

/** What load() returns when there is no such record. The reader gets the not-found page. */
export class NotFound {
  readonly found = false;
}

/** What load() returns to send the reader to another page of this site. */
export class Redirect {
  /** A site link, such as "guide/pia-overview". */
  readonly to: string;
  constructor(to: string) {
    this.to = to;
  }
}
