import { formatCount, formatDate } from '../../../shared/format.ts';
import { upperFirst } from '../../../shared/words.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { Citation } from '../../components/citation/citation.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { ExternalLink } from '../../components/link/external-link.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { PublisherFiles } from '../../components/publisher-files/publisher-files.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import { Terms } from '../../components/terms/terms.tsx';
import { countEntries } from './list.ts';
import type { SourceProps } from './load-source.ts';

export const SourcePage = (props: SourceProps) => {
  const { title, shortLabel, publisher, kind, dated, period, readOn, url, host } = props;
  const { catalogue, link, linkDay, isOpen, about, facts, rule, citation, files } = props;
  return (
    <>
      <PageTop
        title={title}
        place={{ above: [{ to: 'sources' }], here: shortLabel }}
        lede={publisher}
        side={{
          label: 'About this source',
          content: (
            <Facts
              facts={[
                { term: 'Kind', value: kind },
                { term: 'Date', value: dated },
                ...(period ? [{ term: 'Covers', value: period }] : []),
                ...(readOn ? [{ term: 'Read for this site', value: formatDate(readOn) }] : []),
                { term: linkDay.term, value: formatDate(linkDay.day) },
                { term: 'What this site does with it', value: rule.use },
              ]}
            />
          ),
        }}
      >
        <p>
          <LinkButton href={url} main={isOpen}>
            Open the source
          </LinkButton>{' '}
          <span class="sources-host quiet">{host}</span>
        </p>
        <p class="note prose">
          {link}
          {catalogue && (
            <>
              {' '}
              <ExternalLink href={catalogue}>
                All issues and later versions at the publisher
              </ExternalLink>
            </>
          )}
        </p>
      </PageTop>
      <Supports {...props} />
      <Section
        id="about"
        title="About its content"
        side={facts.length > 0 && <Facts facts={facts} />}
        sideLabel="Area, units and issues"
      >
        <div class="flow">
          {about.map(({ title: part, text }) => (
            <div key={part}>
              <h3>{part}</h3>
              <p class="prose">{text}</p>
            </div>
          ))}
        </div>
      </Section>
      {files.length > 0 && (
        <Section
          id="files"
          title="Files that were read"
          side={
            <p class="note">
              The checksum (SHA-256) belongs to the file that was read. If the file at the address
              gives another one, the publisher has changed it since.
            </p>
          }
          sideLabel="What the checksum is for"
        >
          <PublisherFiles
            caption="Files of this source that figures were read from"
            monthsHead="Covers"
            files={files}
          />
        </Section>
      )}
      <Section id="terms" title={citation ? 'Terms and citation' : 'Terms'}>
        <div class="flow">
          <Terms rules={[rule]} />
          {citation && <Citation id="source-citation" text={citation} />}
        </div>
      </Section>
      <Next {...props} />
    </>
  );
};

/** As many entries of a kind show at once when there are other kinds. */
const mostOpen = 12;

const Supports = ({ supports, count }: SourceProps) => (
  <Section
    id="supports"
    title="What it supports on this site"
    intro={
      count
        ? `${upperFirst(countEntries(count))} of this site ${count === 1 ? 'relies' : 'rely'} on it.${supports.some(({ items }) => items.some(({ places }) => places)) ? ' Where an entry names the place in the source, it is given here.' : ''}`
        : 'No figure or text of this site relies on it. It is here for further reading.'
    }
  >
    {count > 0 && (
      <div class="sources-supports">
        {supports.map((group) => {
          const { kind, label, items } = group;
          // Next to other kinds a long list would hide what comes after it.
          return items.length > mostOpen && supports.length > 1 ? (
            <Fold summary={`${label}: ${countEntries(items.length)}`} key={kind}>
              <Entries {...group} />
            </Fold>
          ) : (
            <div key={kind}>
              <h3>{label}</h3>
              <Entries {...group} />
            </div>
          );
        })}
      </div>
    )}
  </Section>
);

const Entries = ({ kind, label, items }: SourceProps['supports'][number]) =>
  items.some(({ places }) => places) ? (
    <Table
      caption={`${label}: what relies on this source, and the place in it`}
      phones="brief"
      tight
      rows={items}
      rowId={({ to }) => `${kind} ${to}`}
      columns={[
        {
          head: 'Entry',
          plain: true,
          cell: ({ to, label: name }) => <SiteLink to={to}>{name}</SiteLink>,
        },
        {
          head: 'Place in the source',
          small: true,
          cell: ({ places }) => places || undefined,
          absent: 'Not named',
        },
      ]}
    />
  ) : (
    <LinkList columns={items.length > 8 ? 2 : 1} links={items} />
  );

const Next = ({ publisher, siblings, dataset }: SourceProps) => (
  <Section id="next" title="Where to go from here" hideTitle>
    <NextSteps
      steps={[
        ...(dataset ? [{ ...dataset, note: 'Every month, with its notes and its files.' }] : []),
        ...(siblings
          ? [
              {
                to: 'sources',
                query: { q: publisher },
                label: `${upperFirst(formatCount(siblings, 'more source'))} of this publisher`,
                note: publisher,
              },
            ]
          : []),
        { to: 'sources', label: 'All sources' },
        {
          to: 'guide/about-checking',
          label: 'How figures are checked',
        },
      ]}
    />
  </Section>
);
