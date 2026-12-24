import { Fragment, type ComponentChildren } from 'preact';
import { formatDate, formatLocator } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { ExternalLink } from '../link/external-link.tsx';
import { SiteLink } from '../link/site-link.tsx';

/** A place in a public document. Every page names its sources in this form. */
export interface CitedSource {
  /** The id of its record in data/sources/. Then the site has a page about it. */
  id?: string | undefined;
  /** The short name of the document, or its title. */
  name: string;
  url: string;
  /** Where in the document: "Section 111(4)" or "Page 2, row ABO". */
  locator?: string | undefined;
  /** What the last check of the address found. */
  link?: LinkStatus | undefined;
}

type LinkStatus = Entity.Source['link']['status'];

interface LinkProps extends CitedSource {
  /** In one line with others, where a finger needs the room between the lines. */
  isOneOfMany?: boolean;
}

const linkNotes: Record<LinkStatus, string> = {
  ok: '',
  dead: ' (this address no longer works)',
  unreachable: ' (the address did not answer when it was last checked)',
  // The page is most likely there, so the line of a source stays as it is. Its own page says more.
  'by-hand': '',
};

/** One source with its locator. */
export const SourceLink = ({ name, url, locator, link = 'ok', isOneOfMany }: LinkProps) => (
  <span class={isOneOfMany ? 'source source-of-many' : 'source'}>
    <ExternalLink href={url}>{name}</ExternalLink>
    {locator && `, ${formatLocator(locator)}`}
    {linkNotes[link]}
  </span>
);

/** The sources of a sentence, a fee or a date, in one line. */
export const Sources = ({ sources }: { sources: readonly CitedSource[] }) => (
  <>
    {sources.map((source, index) => (
      <Fragment key={index}>
        {index > 0 && '; '}
        <SourceLink {...source} isOneOfMany={sources.length > 1} />
      </Fragment>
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

/**
 * The documents behind a record or a page, one below the other. The name leads to the document, and
 * "About this source" to the page of this site that says what else relies on it and on what terms.
 */
export const SourceList = ({ sources }: { sources: readonly ListedSource[] }) => (
  <ul class="source-list" role="list">
    {sources.map(({ publisher, supports, dated, readOn, ...source }, index) => (
      <li key={index}>
        <p>
          <SourceLink {...source} />
        </p>
        {supports && <p>{supports}</p>}
        <p class="source-about">
          {publisher}. {dated ?? 'No date on the document'}
          {readOn && `. Read on ${formatDate(readOn)}`}
          {source.id && (
            <>
              . <SiteLink to={`sources/${source.id}`}>About this source</SiteLink>
            </>
          )}
        </p>
      </li>
    ))}
  </ul>
);
