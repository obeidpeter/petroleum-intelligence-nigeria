import { formatDate } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Pager } from '../../components/pager/pager.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import { sourceKinds, sourceUses } from '../../lib/labels.ts';
import { quote } from '../../lib/query.ts';
import type { ListProps } from './list.ts';
import { filters } from './parameters.ts';

const countOf = (count: number) => `${count} ${count === 1 ? 'source' : 'sources'}`;

export function SourcesPage(props: ListProps) {
  const { q, kind, notices, found, total, checkedOn } = props;
  return (
    <>
      <PageTop
        title="Data and sources"
        lede={`${total} documents and web pages support this site. Each has a page that says what relies on it, what its terms allow and when it was read.`}
        side={{
          label: 'About the sources',
          content: (
            <Facts
              facts={[
                { term: 'Sources checked', value: formatDate(checkedOn) },
                {
                  term: 'Looking for the figures?',
                  value: <SiteLink to="catalogue">Data catalogue</SiteLink>,
                },
              ]}
            />
          ),
        }}
      >
        <AddressNotice notices={notices} />
      </PageTop>
      <Section
        id="list"
        title="Every source"
        side={
          <Facts
            facts={[
              ...Object.values(sourceUses).map(({ label, means }) => ({
                term: label,
                value: means,
              })),
              {
                term: 'Supports',
                value: 'How many series, tables, pages and records of this site rely on it.',
              },
            ]}
          />
        }
        sideLabel="What the columns mean"
      >
        <LiveForm
          results="sources"
          action={linkAddress('sources')}
          label="Filter the sources"
          count={q || kind ? `${found} of ${countOf(total)}` : countOf(total)}
          chosen={[q && quote(q), kind && sourceKinds[kind]]}
        >
          <FilterItem size="wide">
            <TextField
              id="sources-words"
              name="q"
              type="search"
              label="Title or publisher"
              value={q}
              longest={filters.q.longest}
            />
          </FilterItem>
          <FilterItem size="fit">
            <SelectField
              id="sources-kind"
              name="kind"
              label="Kind"
              value={kind}
              options={[
                { value: '', label: 'All kinds' },
                ...Object.entries(sourceKinds).map(([value, label]) => ({ value, label })),
              ]}
            />
          </FilterItem>
        </LiveForm>
        <div id="sources">
          <Documents {...props} />
        </div>
      </Section>
      <Section id="next" title="Where to go from here" hideTitle>
        <NextSteps
          steps={[
            {
              to: 'guide/about-checking',
              label: 'How figures are checked',
              note: 'From the file of the publisher to the page.',
            },
            {
              to: 'guide/methods-left-out',
              label: 'What the site leaves out, and why',
            },
            {
              to: 'guide/about-corrections',
              label: 'If you find a mistake',
            },
          ]}
        />
      </Section>
    </>
  );
}

/** What the filters change. */
function Documents(props: ListProps) {
  const { q, documents, readAs, found, from, before, next, part, parts } = props;
  if (!documents.length) return <NothingFound {...props} />;
  return (
    <>
      {readAs && (
        <p class="sources-hint">
          No source has “{q}”. These are for “{readAs}”.
        </p>
      )}
      <Table
        caption={
          q
            ? 'The sources that fit best come first'
            : 'The sources that support most of this site come first'
        }
        showCaption
        phones="brief"
        rows={documents}
        rowId={({ id }) => id}
        columns={[
          {
            head: 'Document',
            plain: true,
            cell: ({ id, title }) => <SiteLink to={`sources/${id}`}>{title}</SiteLink>,
            below: ({ publisher }) => publisher,
          },
          { head: 'Kind', small: true, cell: ({ kind }) => kind },
          { head: 'Use here', small: true, oneLine: true, cell: ({ use }) => use },
          {
            head: 'Supports',
            small: true,
            oneLine: true,
            cell: ({ supports }) => describeSupport(supports),
          },
        ]}
      />
      {parts > 1 && (
        <div class="sources-parts">
          <p class="note quiet">
            Sources {from} to {from + documents.length - 1} of {found}. This is page {part} of{' '}
            {parts}.
          </p>
          <Pager label="Pages of the list" before={before} next={next} />
        </div>
      )}
    </>
  );
}

const describeSupport = (count: number) =>
  count ? `${count} ${count === 1 ? 'entry' : 'entries'}` : 'Further reading';

const NothingFound = ({ q, kind, elsewhere }: ListProps) => (
  <Empty
    title={
      kind
        ? `No source of the kind “${sourceKinds[kind]}” matches “${q}”`
        : `No source matches “${q}”`
    }
    action={
      elsewhere ? (
        <LinkButton to="sources" query={{ q }}>
          Look in all kinds
        </LinkButton>
      ) : (
        <LinkButton to="search" query={{ q }}>
          Search the whole site
        </LinkButton>
      )
    }
  >
    <p>
      {elsewhere
        ? `${countOf(elsewhere)} of other kinds ${elsewhere === 1 ? 'does' : 'do'}.`
        : 'Try one word of the title, or the name of the publisher, such as NUPRC.'}
    </p>
  </Empty>
);
