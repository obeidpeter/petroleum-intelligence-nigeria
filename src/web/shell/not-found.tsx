import { linkAddress } from '../../shared/links.ts';
import { SiteLink } from '../components/link/site-link.tsx';
import type { NavigationItem } from './navigation.ts';

interface Props {
  navigation: readonly NavigationItem[];
  /** False while the site has no search page. */
  canSearch: boolean;
}

/** The page for an address that does not exist. */
export function NotFoundPage({ navigation, canSearch }: Props) {
  return (
    <div class="row top">
      <div class="body flow">
        <h1>There is no page at this address</h1>
        <p class="lede">The address may have changed or been typed wrongly.</p>
        {canSearch && (
          <form class="search-form" role="search" action={linkAddress('search')}>
            <label class="sr" for="not-found-words">
              Find a figure, place, permit or term
            </label>
            <input
              class="field-input"
              id="not-found-words"
              name="q"
              type="search"
              placeholder="Find a figure, place, permit or term"
            />
            <button class="button button-main" type="submit">
              Search
            </button>
          </form>
        )}
      </div>
      <aside class="side" aria-label="Pages of this site">
        <ul class="not-found-links">
          <li>
            <SiteLink to="home">Start page</SiteLink>
          </li>
          {navigation.map(({ to, label }) => (
            <li key={to}>
              <SiteLink to={to}>{label}</SiteLink>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
