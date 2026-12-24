import { isPageName, linkAddress, type PageName } from '../../shared/links.ts';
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

/**
 * The pages with a place in the navigation, in order. `path` is the address of this page, and
 * `within` the page in the header that it belongs to when its address does not tell.
 */
export function navigationFor(
  pages: readonly Pick<PageModule<never>, 'id' | 'nav' | 'paths'>[],
  path: string,
  within?: PageName,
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
        : path.startsWith(`${start}/`) || id === within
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
  // The pages that have no place in the header come first.
  { label: pageLabels.catalogue.full, to: 'catalogue' },
  { label: pageLabels.states.full, to: 'states' },
  { label: pageLabels.fees.full, to: 'fees' },
  { label: pageLabels.changes.full, to: 'changes' },
  { label: pageLabels.sources.full, to: 'sources' },
  { label: pageLabels.about.full, to: 'about' },
  { label: 'Corrections', to: 'guide/about-corrections' },
];

/** The links at the end of every page, to the pages that exist. */
export const footerLinksFor = (exists: (path: string) => boolean): FooterLink[] =>
  footerLinks.filter(({ to }) => exists(linkAddress(to).split('#')[0] ?? ''));
