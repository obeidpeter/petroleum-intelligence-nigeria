import { linkAddress } from '../../shared/links.ts';
import { NextSteps } from '../components/link-list/link-list.tsx';
import { PageTop } from '../components/page-top/page-top.tsx';
import { SearchForm } from '../components/search-form/search-form.tsx';
import { pageLabels } from '../lib/labels.ts';

/** Where most readers want to go. */
const mainPages = (['home', 'explore', 'map', 'business', 'glossary', 'ask'] as const).map(
  (to) => ({ to, label: pageLabels[to].full }),
);

interface Props {
  /** Tells whether this site has a page at an address. */
  exists: (path: string) => boolean;
}

/** The page for an address that does not exist. */
export const NotFoundPage = ({ exists }: Props) => (
  <PageTop
    title="There is no page at this address"
    lede="The address may have changed or been typed wrongly."
    side={{
      label: 'Main pages',
      content: <NextSteps steps={mainPages.filter(({ to }) => exists(linkAddress(to)))} />,
    }}
  >
    {exists(linkAddress('search')) && <SearchForm id="not-found-words" />}
  </PageTop>
);
