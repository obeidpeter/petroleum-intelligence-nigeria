import { linkAddress } from '../../shared/links.ts';
import { NextSteps } from '../components/link-list/link-list.tsx';
import { PageTop } from '../components/page-top/page-top.tsx';
import { SearchForm } from '../components/search-form/search-form.tsx';

/** Where most readers want to go, in the words of the thing that they look for. */
const mainPages = [
  { to: 'home', label: 'Newest national figures' },
  { to: 'map', label: 'Map of facilities' },
  { to: 'business', label: 'Business routes and permits' },
  { to: 'glossary', label: 'Glossary' },
  { to: 'ask', label: 'Ask' },
];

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
