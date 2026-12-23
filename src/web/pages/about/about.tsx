import { formatDate } from '../../../shared/format.ts';
import { ExternalLink } from '../../components/link/external-link.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';

export interface AboutProps {
  sections: {
    id: string;
    title: string;
    summary: string;
    paragraphs: {
      text: string;
      cites: { title: string; url: string; locator: string | undefined }[];
    }[];
    related: { to: string; label: string }[];
  }[];
  /** How to cite this page if it is opened today. */
  citation: string;
  reviewedOn: string | undefined;
  /** Where readers report a mistake. Absent while there is no public address. */
  contact: { label: string; url: string } | undefined;
}

export function AboutPage({ sections, citation, reviewedOn, contact }: AboutProps) {
  const [purpose] = sections;
  return (
    <>
      <div class="row top">
        <div class="body flow">
          <h1>About this reference</h1>
          {purpose && <p class="lede">{purpose.summary}</p>}
          <nav aria-label="On this page">
            <ol class="links about-contents">
              {sections.map(({ id, title }) => (
                <li key={id}>
                  <JumpLink to={id}>{title}</JumpLink>
                </li>
              ))}
            </ol>
          </nav>
        </div>
        <aside class="side flow" aria-label="About this page">
          {reviewedOn && <p>Reviewed {formatDate(reviewedOn)}.</p>}
          {contact && (
            <p>
              Report an error: <ExternalLink href={contact.url}>{contact.label}</ExternalLink>
            </p>
          )}
        </aside>
      </div>
      {sections.map((section) => (
        <Section key={section.id} {...section}>
          {section.id === 'about-citing' && (
            <div class="about-citation">
              <p id="about-citation">{citation}</p>
              <button
                type="button"
                class="btn"
                data-copy="#about-citation"
                data-with-address
                data-needs-script
              >
                Copy this citation
              </button>
              <span role="status" />
            </div>
          )}
        </Section>
      ))}
    </>
  );
}

function Section({
  id,
  title,
  summary,
  paragraphs,
  related,
  children,
}: AboutProps['sections'][number] & { children: preact.ComponentChildren }) {
  const heading = `${id}-title`;
  return (
    <section class="sec row" id={id} aria-labelledby={heading}>
      <div class="body flow prose">
        <h2 id={heading}>{title}</h2>
        <p class="lede">{summary}</p>
        {paragraphs.map(({ text, cites }) => (
          <div key={text}>
            <p>{text}</p>
            {cites.length > 0 && (
              <ul class="about-sources">
                {cites.map(({ title, url, locator }) => (
                  <li key={`${url} ${locator}`}>
                    <ExternalLink href={url}>{title}</ExternalLink>
                    {locator && `, ${locator}`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {children}
      </div>
      {related.length > 0 && (
        <aside class="side" aria-label={`Related to: ${title}`}>
          <ul class="links">
            {related.map(({ to, label }) => (
              <li key={to}>
                <SiteLink to={to}>{label}</SiteLink>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </section>
  );
}
