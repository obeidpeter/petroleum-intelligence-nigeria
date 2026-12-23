import { kindsOn, parseSiteLink, type PageName } from '../../shared/links.ts';
import type { Site } from './site.ts';

const pageLabels: Record<PageName, string> = {
  home: 'Start page',
  explore: 'Explore the figures',
  map: 'Map of facilities',
  states: 'States',
  assets: 'List of facilities',
  business: 'Business routes and permits',
  fees: 'Official fees',
  guide: 'Guide to the Petroleum Industry Act',
  licensing: 'Licensing round',
  calendar: 'Calendar of dates',
  glossary: 'Glossary',
  catalogue: 'Data catalogue',
  sources: 'Data and sources',
  changes: 'What changed',
  about: 'About this site',
  ask: 'Ask a question',
  search: 'Search',
};

/** The text for a site link that a record gives without one: the name of the page or the record. */
export function linkLabel(site: Site, link: string): string {
  const parsed = parseSiteLink(link);
  if (!parsed) throw new RangeError(`"${link}" is not a page of this site`);
  const { page, id } = parsed;
  if (id === undefined) return pageLabels[page];
  for (const kind of kindsOn(page)) {
    const record = site.find(kind, id);
    if (!record) continue;
    if ('name' in record) return record.name;
    if ('title' in record) return record.title;
    if ('term' in record) return record.term;
    return record.label;
  }
  throw new RangeError(`There is no record for "${link}"`);
}
