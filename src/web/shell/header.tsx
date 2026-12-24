import { linkAddress } from '../../shared/links.ts';
import { FindBox } from '../components/find-box/find-box.tsx';
import { SiteLink } from '../components/link/site-link.tsx';
import { searchLabel } from '../components/search-form/search-form.tsx';
import type { NavigationItem } from './navigation.ts';

interface Props {
  navigation: readonly NavigationItem[];
  /** False while the site has no search page. */
  canSearch: boolean;
}

/**
 * The top of every page. It works without scripts: the menu is a <details> and the find box is a
 * form. src/web/client/parts/ adds the keyboard to the menu and the theme button.
 */
export const Header = ({ navigation, canSearch }: Props) => (
  <header class="header">
    <div class="page header-row">
      <SiteLink class="header-name" to="home">
        <Mark />
        <span>Petroleum Intelligence Nigeria</span>
      </SiteLink>
      <nav class="header-nav" aria-label="Main">
        <ul role="list">
          {navigation.map(({ label, to, place, current }) => (
            <li class={place === 'menu' ? 'header-more' : undefined} key={to}>
              <SiteLink to={to} aria-current={current}>
                {label}
              </SiteLink>
            </li>
          ))}
        </ul>
      </nav>
      <div class="header-tools">
        {canSearch && (
          <>
            <form
              class="header-find"
              role="search"
              aria-label="Find from any page"
              action={linkAddress('search')}
            >
              <FindBox id="header-find" label={searchLabel} placeholder="Figure, place or permit" />
            </form>
            <SiteLink class="button header-find-link" to="search">
              Find
            </SiteLink>
          </>
        )}
        <ThemeButton />
      </div>
      <details class="header-menu" data-menu>
        {/* The bar has no room for some pages. Then the button to them carries their mark. */}
        <summary
          class={
            navigation.some(({ place, current }) => place === 'menu' && current)
              ? 'button header-here'
              : 'button'
          }
        >
          Menu
        </summary>
        <div class="header-drawer">
          <nav aria-label="All pages">
            <ul role="list">
              {navigation.map(({ label, to, current }) => (
                <li key={to}>
                  <SiteLink to={to} aria-current={current}>
                    {label}
                  </SiteLink>
                </li>
              ))}
              {canSearch && !navigation.some(({ to }) => to === 'search') && (
                <li>
                  <SiteLink to="search">Search</SiteLink>
                </li>
              )}
            </ul>
          </nav>
          <ThemeButton />
        </div>
      </details>
    </div>
  </header>
);

/** Both names are in the page and the styles show one, so it is right before any script runs. */
const ThemeButton = () => (
  <button type="button" class="button header-theme" data-theme-button data-needs-script>
    <span class="header-to-dark">
      <span class="sr">Switch to the </span>Dark<span class="sr"> theme</span>
    </span>
    <span class="header-to-light">
      <span class="sr">Switch to the </span>Light<span class="sr"> theme</span>
    </span>
  </button>
);

const Mark = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path fill="currentColor" d="M2 1h3v9H2zM2 13h3v2H2z" />
    <path fill="none" stroke="currentColor" d="M2.5 10v3M4.5 10v3" />
    <circle cx="9.5" cy="5.5" r="3.25" fill="none" stroke="currentColor" stroke-width="2.5" />
  </svg>
);
