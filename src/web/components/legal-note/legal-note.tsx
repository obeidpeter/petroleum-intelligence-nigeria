import { Fragment, type ComponentChildren } from 'preact';
import { formatDate } from '../../../shared/format.ts';
import { SiteLink } from '../link/site-link.tsx';

interface Props {
  /** What counts as the law here: "The Act and the gazette are the law." */
  law: ComponentChildren;
  /** Who decides in a case. Each leads to what it does. */
  decides: readonly { label: string; to: string }[];
  /** The day of the last review: YYYY-MM-DD. */
  reviewedOn: string;
}

/**
 * Stands in the margin at the top of every page that explains the law: that it is no advice, who
 * decides, and when the text was last compared with its documents.
 */
export const LegalNote = ({ law, decides, reviewedOn }: Props) => (
  <div class="legal-note">
    <p>General information, not legal advice. {law}</p>
    {decides.length > 0 && (
      <p>
        Who decides:{' '}
        {decides.map(({ label, to }, index) => (
          <Fragment key={to}>
            {index > 0 && ', '}
            <SiteLink to={to}>{label}</SiteLink>
          </Fragment>
        ))}
        .
      </p>
    )}
    <p>Reviewed {formatDate(reviewedOn)}.</p>
  </div>
);
