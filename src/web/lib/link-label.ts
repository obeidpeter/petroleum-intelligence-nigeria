import { kindsOn, parseSiteLink } from '../../shared/links.ts';
import { pageLabels } from './labels.ts';
import type { Site } from './site.ts';

/** The text for a site link that a record gives without one: the name of the page or the record. */
export function linkLabel(site: Site, link: string): string {
  const parsed = parseSiteLink(link);
  if (!parsed) throw new RangeError(`"${link}" is not a page of this site`);
  const { page, id } = parsed;
  if (id === undefined) return pageLabels[page].full;
  for (const kind of kindsOn(page)) {
    const record = site.find(kind, id);
    if (!record) continue;
    // A measure has one name on every page, and it is the short one.
    if ('shortName' in record) return record.shortName;
    if ('name' in record) return record.name;
    if ('title' in record) return record.title;
    if ('term' in record) return record.term;
    return record.label;
  }
  throw new RangeError(`There is no record for "${link}"`);
}
