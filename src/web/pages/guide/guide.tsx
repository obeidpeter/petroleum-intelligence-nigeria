import { formatList } from '../../../shared/format.ts';
import { Fold } from '../../components/fold/fold.tsx';
import { GroupedList, type Group } from '../../components/grouped-list/grouped-list.tsx';
import { LegalNote } from '../../components/legal-note/legal-note.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { authorities } from '../../lib/authorities.ts';

export interface GuideProps {
  /** The guides, each with its topics in groups. */
  parts: { id: string; title: string; intro: string; groups: Group[] }[];
  /** Which topics explain a section of the Act: "52", or "120 and 121" where they are the same. */
  sections: { numbers: string[]; topics: { to: string; label: string }[] }[];
  reviewedOn: string;
}

const bySection = 'Topics by section number';

export function GuidePage({ parts, sections, reviewedOn }: GuideProps) {
  const [act, ...others] = parts;
  const contents = [
    ...(act?.groups ?? []),
    ...(sections.length > 0 ? [{ id: 'sections', title: bySection }] : []),
    ...others,
  ];
  return (
    <>
      <PageTop
        title="Guide to the Petroleum Industry Act"
        lede="What the law says in plain words. The place in the Act or the regulation stands beside every paragraph, so you can open it and check."
        side={{
          label: 'About this guide',
          content: (
            <LegalNote
              law="The Act and the gazette are the law."
              decides={[authorities.nuprc, authorities.nmdpra]}
              reviewedOn={reviewedOn}
            />
          ),
        }}
      >
        <nav aria-label="On this page">
          <ul class="guide-contents" role="list">
            {contents.map(({ id, title }) => (
              <li key={id}>
                <JumpLink to={id}>{title}</JumpLink>
              </li>
            ))}
          </ul>
        </nav>
      </PageTop>
      {parts.map(({ id, title, intro, groups }) => (
        <Section key={id} id={id} title={title} intro={intro}>
          <GroupedList groups={groups} />
          {id === act?.id && sections.length > 0 && (
            <Fold id="sections" summary={bySection}>
              <dl class="guide-sections">
                {sections.map(({ numbers, topics }) => (
                  <div key={numbers[0]}>
                    <dt>{formatList(numbers)}</dt>
                    {topics.map(({ to, label }) => (
                      <dd key={to}>
                        <SiteLink to={to}>{label}</SiteLink>
                      </dd>
                    ))}
                  </div>
                ))}
              </dl>
            </Fold>
          )}
        </Section>
      ))}
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'calendar',
              label: 'See what is due next',
              note: 'Reports, levies and the licensing round, with the days left',
            },
            {
              to: 'business',
              label: 'Find the permits for a business',
              note: 'What to apply for, in order, with the official fees',
            },
            {
              to: 'glossary',
              label: 'Look up a word',
              note: 'Terms and authorities in plain words',
            },
          ]}
        />
      </Section>
    </>
  );
}
