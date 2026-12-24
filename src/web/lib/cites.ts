// Turns the cites of a record into what the components of a source show.
import { longestAgo } from '../../shared/freshness.ts';
import type { CitedSource, ListedSource } from '../components/source/source.tsx';
import type { Site } from './site.ts';

/** How records name the place that supports them. */
export interface Cite {
  source: string;
  locator?: string | undefined;
}

/** For a line: the short name, the address and the place in the document. */
export function citedSource(site: Site, { source, locator }: Cite): CitedSource {
  const { shortLabel, url, link } = site.get('sources', source);
  return {
    id: source,
    name: shortLabel,
    url,
    link: link.status,
    ...(locator ? { locator } : {}),
  };
}

/** For a list of documents: the full title, and who published it and when. */
export function listedSource(site: Site, cite: Cite): ListedSource {
  const { title, publisher, published, checkedOn } = site.get('sources', cite.source);
  return {
    ...citedSource(site, cite),
    name: title,
    publisher,
    dated: describeDate(published),
    readOn: checkedOn,
  };
}

/** For figures from these sources: the day of the one that was opened longest ago. */
export const readOn = (site: Site, sources: readonly string[]): string =>
  longestAgo(sources.map((id) => site.get('sources', id).checkedOn)) ?? site.site.checkedOn;

/** A date alone says too little: "2000" becomes "Published 2000". */
const describeDate = (published: string): string =>
  /^(\d{1,2} )?(\p{Lu}\p{Ll}+ )?\d{4}$/u.test(published)
    ? `Published ${published}`
    : published.replace(/\.$/, '');
