import { formatDate } from '../../../shared/format.ts';
import { Facts } from '../../components/facts/facts.tsx';
import { FileLink, JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import type { Entity } from '../../../shared/types.ts';

type Kind = Entity.Change['kind'];

export interface ChangeEntry {
  /** The feed links to the entry by it. */
  id: string;
  title: string;
  kind: Kind;
  text: string;
  /** `page` says where a link leads, because a topic can have the name of a series. */
  links: { to: string; label: string; page: string }[];
}

export interface ChangesProps {
  /** The newest day first. */
  days: { date: string; changes: ChangeEntry[] }[];
  /** The newest corrections, because a figure that somebody has used may be another one now. */
  corrections: Pick<ChangeEntry, 'id' | 'title'>[];
  newest?: string;
  shown: number;
  total: number;
}

const kinds: Readonly<Record<Kind, string>> = {
  data: 'New figures',
  correction: 'Correction',
  content: 'New content',
  site: 'About the site',
};

export const ChangesPage = ({ days, corrections, newest, shown, total }: ChangesProps) => (
  <>
    <PageTop
      title="What changed"
      lede={`New figures, corrections and new content, the newest first.${newest ? ` The last change was on ${formatDate(newest)}.` : ''}`}
      side={{
        label: 'Corrections and the feed',
        content: (
          <Facts
            facts={[
              {
                term: 'Corrections',
                value: corrections.length ? (
                  <ul class="changes-corrections" role="list">
                    {corrections.map(({ id, title }) => (
                      <li key={id}>
                        <JumpLink to={id}>{title}</JumpLink>
                      </li>
                    ))}
                  </ul>
                ) : (
                  'None among these changes'
                ),
              },
              {
                term: 'Follow the changes',
                value: (
                  <>
                    <FileLink href="/feed.xml">Feed of changes</FileLink>. Put its address into a
                    feed reader.
                  </>
                ),
              },
            ]}
          />
        ),
      }}
    />
    {days.map(({ date, changes }) => (
      <Section id={`day-${date}`} title={formatDate(date)} key={date}>
        <ol class="changes-list" role="list">
          {changes.map(({ id, title, kind, text, links }) => (
            <li id={id} key={id}>
              <p class={kind === 'correction' ? 'changes-kind changes-correction' : 'changes-kind'}>
                {kinds[kind]}
              </p>
              <div class="changes-entry">
                <h3>{title}</h3>
                <p class="prose">{text}</p>
              </div>
              {links.length > 0 && (
                <ul class="changes-links" role="list">
                  {links.map(({ to, label, page }) => (
                    <li key={to}>
                      <SiteLink to={to}>{label}</SiteLink> <small class="quiet">{page}</small>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </Section>
    ))}
    {!days.length && (
      <Section id="none" title="No changes yet">
        <p>Nothing has changed since the site began.</p>
      </Section>
    )}
    <Section id="next" title="Where to go from here" hideTitle>
      {shown < total && (
        <p class="changes-rest">
          These are the newest {shown} of {total} changes.{' '}
          <FileLink href="/feed.xml">The feed has all of them</FileLink>.
        </p>
      )}
      <NextSteps
        steps={[
          {
            to: 'catalogue',
            label: 'See which months are there now',
            note: 'Every series and table with its newest month.',
          },
          {
            to: 'guide/methods-statuses',
            label: 'When a publisher changes a figure',
            note: 'The page of each series keeps the first figure and names the document that replaced it.',
          },
          { to: 'guide/about-corrections', label: 'If you find a mistake' },
        ]}
      />
    </Section>
  </>
);
