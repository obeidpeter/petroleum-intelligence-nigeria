import { linkAddress } from '../../shared/links.ts';
import { json } from '../respond.ts';
import type { Handler } from '../router.ts';

/** As many as fit below the search field in the header. */
const most = 8;

/** The best results of the site search, for the suggestions in the header. */
export const find: Handler = ({ url, data, pages }) => {
  const { entries, readAs } = pages.findEntries(data, url.searchParams.get('q') ?? '');
  // Several rows of a fee table have one name and lead to one place. One of them is enough here.
  const results = new Map<string, { kind: string; name: string; text: string; href: string }>();
  for (const { kind, name, text, to, query, place } of entries) {
    const href = linkAddress(to, query, place);
    const key = `${href} ${name}`;
    if (!results.has(key)) results.set(key, { kind, name, text, href });
    if (results.size === most) break;
  }
  return json({ results: [...results.values()], ...(readAs ? { readAs } : {}) });
};
