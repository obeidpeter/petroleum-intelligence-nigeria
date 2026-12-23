import { linkAddress } from '../../shared/links.ts';
import { json } from '../respond.ts';
import type { Handler } from '../router.ts';

/** As many as fit below the search field in the header. */
const most = 8;

/** The best results of the site search, for the suggestions in the header. */
export const find: Handler = ({ url, data, pages }) => {
  const { entries, readAs } = pages.findEntries(data, url.searchParams.get('q') ?? '', most);
  return json({
    results: entries.map(({ kind, name, text, to }) => ({
      kind,
      name,
      text,
      href: linkAddress(to),
    })),
    ...(readAs ? { readAs } : {}),
  });
};
