// A page that only test builds have. It hands the records of every page that is not built yet to the
// search, so that the search can be tried and tested with everything that it will find. A result on
// a page that does not exist leads to the page that says so. Once every page is built, this one has
// nothing left to hand over and can go.
import pages from '../../../../src/web/pages/index.gen.ts';
import { entriesOf } from '../../../../src/web/lib/entries.ts';
import type { PageModule } from '../../../../src/web/lib/page.ts';
import { kindsOn, linkAddress, pageNames } from '../../../../src/shared/links.ts';
import { AwaitedPage } from './awaited.tsx';

const modules = () => Object.values(pages as unknown as Record<string, PageModule<object>>);

/** The pages of links.ts that nobody has built. */
const awaited = () =>
  pageNames.filter((name) => {
    const address = linkAddress(kindsOn(name).length ? `${name}/x` : name).replace(/[?#].*/, '');
    return !modules().some(({ paths }) =>
      paths.some((path) => path.replace(':id', 'x') === address),
    );
  });

export default {
  id: 'awaited',
  paths: ['/awaited'],
  load: () => ({ names: awaited() }),
  head: () => ({
    title: 'Pages that are not built yet',
    description: 'A page that only test builds have, with the names of the pages still to come.',
  }),
  component: AwaitedPage,
  addresses: () => ['/awaited'],
  search: (site) => awaited().flatMap((name) => entriesOf(site, name)),
} satisfies PageModule<{ names: readonly string[] }>;
