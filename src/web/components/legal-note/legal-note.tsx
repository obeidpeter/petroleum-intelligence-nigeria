import { Fragment, type ComponentChildren } from 'preact';
import { formatDate } from '../../../shared/format.ts';
import { SiteLink } from '../link/site-link.tsx';

interface Props {
  /** What counts here: "The Act and the gazette are the law." */
  law: ComponentChildren;
  /** Who decides in a case, when `law` does not say it. Each leads to what it does, if elsewhere. */
  decides?: readonly { label: string; to?: string }[];
  /** The day of the last review: YYYY-MM-DD. Left out where `children` tell another day. */
  reviewedOn?: string;
  /** More paragraphs about the page, such as when the dates were read. */
  children?: ComponentChildren;
}

/**
 * Stands in the margin at the top of every page about the law, permits or fees: that it is no
 * advice, who decides, and when the text was last compared with its documents.
 */
export const LegalNote = ({ law, decides = [], reviewedOn, children }: Props) => (
  <div class="legal-note">
    <p>
      General information, not legal advice. {law}{' '}
      <SiteLink to="guide/about-no-advice">What that means</SiteLink>
    </p>
    {decides.length > 0 && (
      <p>
        Who decides:{' '}
        {decides.map(({ label, to }, index) => (
          <Fragment key={label}>
            {index > 0 && ', '}
            {to ? <SiteLink to={to}>{label}</SiteLink> : label}
          </Fragment>
        ))}
        .
      </p>
    )}
    {reviewedOn && <p>Reviewed {formatDate(reviewedOn)}.</p>}
    {children}
  </div>
);
