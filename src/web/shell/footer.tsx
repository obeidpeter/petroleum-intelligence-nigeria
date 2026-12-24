import { formatDate } from '../../shared/format.ts';
import { TextButton } from '../components/button/button.tsx';
import { SiteLink } from '../components/link/site-link.tsx';
import type { FooterLink } from './navigation.ts';

export const boundaryCredit = 'geoBoundaries (GRID3), CC BY 4.0';

interface Props {
  /** The day on which the sources were last checked: YYYY-MM-DD. */
  checkedOn: string;
  links: readonly FooterLink[];
}

/** The end of every page: what the site is, what it is not, and when its sources were checked. */
export const Footer = ({ checkedOn, links }: Props) => (
  <footer class="page footer">
    <div class="sec row">
      <div class="body">
        <p>
          Petroleum Intelligence Nigeria is an independent reference. It is not a government site
          and has no link to any regulator. The publishers’ own documents are the official record.
        </p>
        <ul class="footer-links" role="list">
          {links.map(({ label, to }) => (
            <li key={to}>
              <SiteLink to={to}>{label}</SiteLink>
            </li>
          ))}
          <li>
            <TextButton needsScript data-print>
              Print this page
            </TextButton>
          </li>
        </ul>
      </div>
      <div class="side">
        <p>
          Sources checked <b>{formatDate(checkedOn)}</b>
        </p>
        <p class="quiet">Boundaries: {boundaryCredit}</p>
      </div>
    </div>
  </footer>
);
