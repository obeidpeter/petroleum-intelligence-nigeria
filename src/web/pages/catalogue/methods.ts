// Finds the topics of the guide that say how a series or a table is worked out. No record names
// them, but the topics link to what they are about and name the documents behind it.
import type { RecordOf, Site } from '../../lib/site.ts';

export interface Method {
  to: string;
  label: string;
}

/** What this file needs to know of a series, a table or a measure that the site works out. */
export interface MethodSubject {
  id: string;
  source: string;
  partOf?: string | undefined;
}

export function methodsOf(site: Site, { id, source, partOf }: MethodSubject): Method[] {
  const topics = site.guide.filter(({ guide }) => guide === 'methods');
  const names = [id, ...totalsOf(site, partOf)];
  const pages = names.flatMap((name) => [`explore/${name}`, `catalogue/${name}`]);
  const about = topics.filter(({ related = [] }) => related.some((link) => pages.includes(link)));
  if (about.length) return about.slice(0, 3).map(toMethod);
  // The ones about its source come next, and then the ones that only mention it.
  const near = topics.filter(({ related = [] }) => related.includes(`sources/${source}`));
  const others = topics.filter(({ paragraphs }) =>
    paragraphs.some(({ cites }) => cites.some((cite) => cite.source === source)),
  );
  return [...new Set([...near, ...others])].slice(0, 2).map(toMethod);
}

const toMethod = ({ id, title }: RecordOf<'guide'>): Method => ({
  to: `guide/${id}`,
  label: title,
});

/** The series that a part belongs to, and the ones that those belong to. */
function totalsOf(site: Site, id: string | undefined): string[] {
  const total = site.find('series', id);
  return total ? [total.id, ...totalsOf(site, total.partOf)] : [];
}
