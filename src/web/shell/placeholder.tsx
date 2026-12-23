// Stands in for the header and the footer until they are designed.
import { formatDate } from '../../shared/format.ts';
import { SiteLink } from '../components/link/site-link.tsx';
import type { NavigationItem } from './navigation.ts';

export const Header = ({ navigation }: { navigation: readonly NavigationItem[] }) => (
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
      </ul>
    </nav>
  </header>
);

export const Footer = ({ checkedOn }: { checkedOn: string }) => (
  <footer class="page">
    <p>
      Petroleum Intelligence Nigeria is an independent reference. It is not a government site and
      has no link to any regulator. The publishers’ own documents are the official record.
    </p>
    <p>Sources checked {formatDate(checkedOn)}</p>
  </footer>
);
