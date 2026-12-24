// Which addresses the records in data/ have, whether or not the page that shows them is built.
import { kindsOn, linkAddress, pageNames } from '../../../src/shared/links.ts';
import { listMeasures } from '../../../src/shared/measures.ts';
import type { SiteData } from '../../../src/shared/types.ts';
import { origin } from './site.ts';

/** Tells whether an address of the site leads to a page, and to a record if it names one. */
export function placesOf(data: SiteData): (address: URL) => boolean {
  const known = new Set<string>();
  /** The names after the "?" that hold the ids of records: "/map asset". */
  const named = new Set<string>();
  const add = (link: string) => {
    const { pathname, searchParams, hash } = new URL(linkAddress(link), origin);
    known.add(pathname + hash);
    for (const [name, value] of searchParams) {
      named.add(`${pathname} ${name}`);
      for (const id of value.split(',')) known.add(`${pathname} ${name} ${id}`);
    }
  };
  for (const page of pageNames) {
    add(page);
    for (const kind of kindsOn(page)) {
      // The explorer also shows the measures that are worked out from two series.
      const records = kind === 'series' ? listMeasures(data) : data[kind];
      for (const { id } of records) add(`${page}/${id}`);
    }
  }
  // No record links to a change, but the feed and the start page do.
  for (const { id } of data.changes) known.add(`${linkAddress('changes')}#${id}`);
  return ({ pathname, searchParams, hash }) =>
    // "#q=gas" is a question for the assistant and no place on its page.
    known.has(hash.startsWith('#q=') ? pathname : pathname + hash) &&
    [...searchParams].every(
      ([name, value]) =>
        !named.has(`${pathname} ${name}`) ||
        value.split(',').every((id) => known.has(`${pathname} ${name} ${id}`)),
    );
}
