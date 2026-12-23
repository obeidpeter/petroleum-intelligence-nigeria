import { isPageName, linkAddress } from '../../shared/links.ts';
import { pageLabels } from '../lib/labels.ts';
import type { PageModule } from '../lib/page.ts';

export interface NavigationItem {
  label: string;
  /** A site link, such as "glossary". */
  to: string;
  /** "bar" always stands in the header. "menu" joins it on wide screens, and all are in the menu. */
  place: 'bar' | 'menu';
  /** "page" on the page itself, "true" on a page below it. */
  current?: 'page' | 'true';
}

/** The pages with a place in the navigation, in order. `path` is the address of this page. */
export function navigationFor(
  pages: readonly Pick<PageModule<never>, 'id' | 'nav' | 'paths'>[],
  path: string,
): NavigationItem[] {
  return pages
    .flatMap(({ id, nav, paths: [start = '/'] }) => (nav ? { ...nav, id, start } : []))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
    .map(({ id, place, start }) => ({
      label: shortLabel(id),
      to: id,
      place,
      ...(path === start
        ? { current: 'page' as const }
        : path.startsWith(`${start}/`)
          ? { current: 'true' as const }
          : {}),
    }));
}

function shortLabel(id: string): string {
  if (!isPageName(id)) throw new RangeError(`src/web/lib/labels.ts has no name for the page ${id}`);
  return pageLabels[id].short;
}

export interface FooterLink {
  label: string;
  /** A site link, such as "sources". */
  to: string;
}

const footerLinks: readonly FooterLink[] = [
  { label: pageLabels.about.full, to: 'about' },
  { label: pageLabels.sources.full, to: 'sources' },
  { label: pageLabels.changes.full, to: 'changes' },
  { label: 'Corrections', to: 'guide/about-corrections' },
];

/** The links at the end of every page, to the pages that exist. */
export const footerLinksFor = (exists: (path: string) => boolean): FooterLink[] =>
  footerLinks.filter(({ to }) => exists(linkAddress(to).split('#')[0] ?? ''));
