import { linkAddress } from '../../shared/links.ts';
import type { PageModule } from '../lib/page.ts';

export interface NavigationItem {
  label: string;
  /** A site link, such as "glossary". */
  to: string;
  /** "bar" stands in the header where there is room. All of them stand in the menu. */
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
    .map(({ label, id, place, start }) => ({
      label,
      to: id,
      place,
      ...(path === start
        ? { current: 'page' as const }
        : path.startsWith(`${start}/`)
          ? { current: 'true' as const }
          : {}),
    }));
}

export interface FooterLink {
  label: string;
  /** A site link, such as "sources". */
  to: string;
}

const footerLinks: readonly FooterLink[] = [
  { label: 'About and method', to: 'about' },
  { label: 'Data and sources', to: 'sources' },
  { label: 'What changed', to: 'changes' },
  { label: 'Report an error', to: 'guide/about-corrections' },
];

/** The links at the end of every page, to the pages that exist. */
export const footerLinksFor = (exists: (path: string) => boolean): FooterLink[] =>
  footerLinks.filter(({ to }) => exists(linkAddress(to).split('#')[0] ?? ''));
