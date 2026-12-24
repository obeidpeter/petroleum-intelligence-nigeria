import type { ComponentType } from 'preact';
import type { PageName, Query } from '../../shared/links.ts';
import type { ResultKind } from './result-kinds.ts';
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
  /** The page in the header that this one belongs to. The header marks it. */
  within?: PageName;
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
  /**
   * Works out what the first answer would otherwise wait for, such as a map that is the same on
   * every day. The worker does it when it starts, so it counts against the limit for that.
   */
  prepare?(site: Site): void;
  /**
   * For a page that fills the window, such as the map: it has no gutters, and ordinary parts of it
   * stand in an element with the class "page".
   */
  isWide?: true;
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
  /**
   * Answers a question about the records, for the page /ask. The answer is an AskResponse of
   * src/assistant/contract.ts. It is typed as anything at all, because the page reads it like
   * something that came from elsewhere: components/answer/read.ts does that.
   */
  ask: (question: string) => unknown;
  /** The size in bytes of a file that this site serves, such as "/data/v1/series/gas.csv". */
  fileSize: (path: string) => number;
}

/** Something that the site search finds. entriesOf() in entries.ts makes them for every record. */
export interface SearchEntry {
  /** What it is. The results are grouped by it. */
  kind: ResultKind;
  name: string;
  /** Other names that a reader may type. */
  aliases: readonly string[];
  /** What people call it in everyday speech. Of two entries with one word, the lower place is first. */
  everyday?: { words: readonly string[]; place: number } | undefined;
  /** A site link, such as "glossary/condensate". */
  to: string;
  /** What follows the "?" in its address. */
  query?: Query;
  /** What it is or says, in a sentence or two. */
  text: string;
  /** Longer texts of its page. They are searched, and shown when only they have the words. */
  more?: readonly string[];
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
