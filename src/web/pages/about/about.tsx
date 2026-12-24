import { formatDate } from '../../../shared/format.ts';
import { Citation } from '../../components/citation/citation.tsx';
import { CitedText, type CitedParagraph } from '../../components/cited-text/cited-text.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { LinkList } from '../../components/link-list/link-list.tsx';
import { ExternalLink } from '../../components/link/external-link.tsx';
import { JumpLink } from '../../components/link/site-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';

interface Link {
  to: string;
  label: string;
}

export interface AboutProps {
  sections: {
    id: string;
    title: string;
    summary: string;
    paragraphs: CitedParagraph[];
    related: Link[];
  }[];
  /** The sections of the guide on how each kind of figure is collected. */
  methods: Link[];
  /** How to cite this page if it is opened today. */
  citation: string;
  reviewedOn: string | undefined;
  checkedOn: string;
  /** Absent while there is no public address. Then the page does not speak of one. */
  contact: { label: string; url: string } | undefined;
}

export function AboutPage(props: AboutProps) {
  const { sections, methods, citation, reviewedOn, checkedOn, contact } = props;
  // What the site is for stands at the top of the page, so its section does not repeat it.
  const [purpose] = sections;
  return (
    <>
      <PageTop
        title="About this site"
        lede={purpose?.summary}
        side={{
          label: 'About this page',
          content: (
            <Facts
              facts={[
                { term: 'Sources checked', value: formatDate(checkedOn) },
                ...(reviewedOn ? [{ term: 'Text reviewed', value: formatDate(reviewedOn) }] : []),
                ...(contact
                  ? [
                      {
                        term: 'Contact',
                        value: <ExternalLink href={contact.url}>{contact.label}</ExternalLink>,
                      },
                    ]
                  : []),
              ]}
            />
          ),
        }}
      >
        <nav aria-label="On this page">
          <ol class="about-contents" role="list">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <JumpLink to={id}>{title}</JumpLink>
              </li>
            ))}
          </ol>
        </nav>
      </PageTop>
      {sections.map((section) => (
        <Section
          key={section.id}
          id={section.id}
          title={section.title}
          intro={section === purpose ? undefined : section.summary}
          sideLabel={`Related to: ${section.title}`}
          side={
            section.related.length > 0 && (
              <Facts
                facts={[
                  { term: 'Related', value: <LinkList links={section.related} />, wide: true },
                ]}
              />
            )
          }
        >
          <CitedText paragraphs={section.paragraphs} />
          {section.id === 'about-checking' && methods.length > 0 && (
            <div class="about-more">
              <h3>Methods</h3>
              <LinkList links={methods} columns={2} />
            </div>
          )}
          {section.id === 'about-citing' && (
            <div class="about-more">
              <h3>This page</h3>
              <Citation id="about-citation" text={citation} withAddress />
            </div>
          )}
        </Section>
      ))}
    </>
  );
}
