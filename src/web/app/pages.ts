import features from '../pages/index.gen.ts';
import { navigationGroups, type Page } from './page.ts';

const groupOrder = (page: Page) => navigationGroups.findIndex(({ id }) => id === page.group);

/** Every page, in the order of the navigation. */
export const pages: readonly Page[] = Object.values<Page>(features).sort(
  (a, b) => groupOrder(a) - groupOrder(b) || a.order - b.order,
);

/** Shown for the bare address and for an address that no page has. */
export const homePage = pages[0] as Page;
