// Stands in for header.tsx and footer.tsx, with the same props, until they are designed.
import { formatDate } from '../../shared/format.ts';
import { SiteLink } from '../components/link/site-link.tsx';
import type { FooterLink, NavigationItem } from './navigation.ts';

interface HeaderProps {
  navigation: readonly NavigationItem[];
  /** False while the site has no search page. */
  canSearch: boolean;
}

export const Header = ({ navigation, canSearch }: HeaderProps) => (
  <header class="page">
    <p>
      <SiteLink to="home">Petroleum Intelligence Nigeria</SiteLink>
    </p>
    <nav aria-label="Main">
      <ul>
        {navigation.map(({ label, to, current }) => (
          <li key={to}>
            <SiteLink to={to} aria-current={current}>
              {label}
            </SiteLink>
          </li>
        ))}
        {canSearch && (
          <li>
            <SiteLink to="search">Search</SiteLink>
          </li>
        )}
      </ul>
    </nav>
  </header>
);

interface FooterProps {
  checkedOn: string;
  links: readonly FooterLink[];
}

export const Footer = ({ checkedOn, links }: FooterProps) => (
  <footer class="page">
    <p>
      Petroleum Intelligence Nigeria is an independent reference. It is not a government site and
      has no link to any regulator. The publishers’ own documents are the official record.
    </p>
    <ul>
      {links.map(({ label, to }) => (
        <li key={to}>
          <SiteLink to={to}>{label}</SiteLink>
        </li>
      ))}
    </ul>
    <p>Sources checked {formatDate(checkedOn)}</p>
  </footer>
);
