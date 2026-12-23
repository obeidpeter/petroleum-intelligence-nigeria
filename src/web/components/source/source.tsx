import type { ComponentChildren } from 'preact';
import { formatDate, formatLocator } from '../../../shared/format.ts';
import { ExternalLink } from '../link/external-link.tsx';

/** A place in a public document. Every page names its sources in this form. */
export interface CitedSource {
  /** The short name of the document, or its title. */
  name: string;
  url: string;
  /** Where in the document: "Section 111(4)" or "Page 2, row ABO". */
  locator?: string | undefined;
  /** What the last check of the address found. */
  link?: 'ok' | 'dead' | 'unreachable' | undefined;
}

const linkNotes = {
  ok: '',
  dead: ' (this address no longer works)',
  unreachable: ' (the address did not answer when it was last checked)',
};

/** One source with its locator. */
export const SourceLink = ({ name, url, locator, link = 'ok' }: CitedSource) => (
  <span class="source">
    <ExternalLink href={url}>{name}</ExternalLink>
    {locator && `, ${formatLocator(locator)}`}
    {linkNotes[link]}
  </span>
);

/** The sources of a sentence, a fee or a date, in one line. */
export const Sources = ({ sources }: { sources: readonly CitedSource[] }) => (
  <>
    {sources.map((source, index) => (
      <span key={`${source.url} ${source.locator}`}>
        {index > 0 && '; '}
        <SourceLink {...source} />
      </span>
    ))}
  </>
);

export interface ListedSource extends CitedSource {
  publisher: string;
  /** What it says that matters here. */
  supports?: ComponentChildren;
  /** The date on the document, in words. Left out when it has none. */
  dated?: string | undefined;
  /** The day on which it was read: YYYY-MM-DD. */
  readOn?: string | undefined;
}

/** The documents behind a record or a page, one below the other. */
export const SourceList = ({ sources }: { sources: readonly ListedSource[] }) => (
  <ul class="source-list" role="list">
    {sources.map(({ publisher, supports, dated, readOn, ...source }) => (
      <li key={`${source.url} ${source.locator}`}>
        <p>
          <SourceLink {...source} />
        </p>
        {supports && <p>{supports}</p>}
        <p class="source-about">
          {publisher}. {dated ?? 'No date on the document'}
          {readOn && `. Read on ${formatDate(readOn)}`}
        </p>
      </li>
    ))}
  </ul>
);
