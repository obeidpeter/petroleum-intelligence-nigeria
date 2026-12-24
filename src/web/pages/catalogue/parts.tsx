// The parts that the pages of a series and of a table share.
import { Fragment, type ComponentChildren } from 'preact';
import { Citation } from '../../components/citation/citation.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { LinkedText } from '../../components/linked-text/linked-text.tsx';
import { LinkList } from '../../components/link-list/link-list.tsx';
import { PublisherFiles } from '../../components/publisher-files/publisher-files.tsx';
import { Section } from '../../components/section/section.tsx';
import { Terms } from '../../components/terms/terms.tsx';
import type { DatasetFiles, DatasetText, NamedSources } from './dataset.ts';

/** The sources as links, for a fact or the second line of a cell. */
export const SourceLinks = ({ sources }: { sources: readonly NamedSources[number][] }) => (
  <>
    {sources.map(({ id, label }, index) => (
      <Fragment key={id}>
        {index > 0 && ', '}
        <SiteLink to={`sources/${id}`}>{label}</SiteLink>
      </Fragment>
    ))}
  </>
);

/** What is counted and how. `children` are facts that only one kind of dataset has. */
export const Method = ({
  method,
  methods,
  side,
  children,
}: Pick<DatasetText, 'method' | 'methods'> & {
  side?: ComponentChildren;
  children?: ComponentChildren;
}) => (
  <Section id="method" title="What is counted, and how" side={side}>
    <div class="flow">
      {method.map((parts, index) => (
        <p class="prose" key={index}>
          <LinkedText parts={parts} />
        </p>
      ))}
      {children}
      {methods.length > 0 && (
        <div>
          <h3>In the guide</h3>
          <LinkList links={methods} />
        </div>
      )}
    </div>
  </Section>
);

export const FilesOfPublisher = ({
  publisherFiles,
  monthsHead,
}: Pick<DatasetFiles, 'publisherFiles'> & { monthsHead: string }) =>
  publisherFiles.length > 0 && (
    <Section
      id="publisher-files"
      title="Files of the publisher"
      side={
        <p class="note">
          The checksum (SHA-256) belongs to the file that was read. If the file at the address gives
          another one, the publisher has changed it since.
        </p>
      }
      sideLabel="What the checksum is for"
    >
      <PublisherFiles
        caption="The files that the figures were read from"
        monthsHead={monthsHead}
        files={publisherFiles}
      />
    </Section>
  );

export const TermsAndCitation = ({
  rules,
  citation,
}: Pick<DatasetText, 'rules'> & { citation?: string }) => (
  <Section id="terms" title={citation ? 'Terms and citation' : 'Terms'}>
    <div class="flow">
      <Terms rules={rules} />
      {citation && <Citation id="dataset-citation" text={citation} withAddress />}
    </div>
  </Section>
);
