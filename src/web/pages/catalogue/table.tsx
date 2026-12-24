import { formatCount, formatDate } from '../../../shared/format.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Downloads } from '../../components/downloads/downloads.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table, type Column } from '../../components/table/table.tsx';
import type { TableProps } from './load-table.ts';
import { nameUses } from './dataset.ts';
import { FilesOfPublisher, Method, SourceLinks, TermsAndCitation } from './parts.tsx';

type Row = TableProps['rows'][number];

export const TablePage = (props: TableProps) => {
  const { name, shortName, group, lede, time, isOneDay, checkedOn, sources, rules, files } = props;
  const { columns, rows, last, units, notes, repeats } = props;
  const shown = columns.map(({ head, number }, at): Column<Row> => ({
    head,
    number,
    cell: (row) => row[at],
    absent: 'No figure',
  }));
  return (
    <>
      <PageTop
        title={name}
        place={{ above: [{ to: 'catalogue' }], here: shortName }}
        lede={lede}
        side={{
          label: 'About this table',
          content: (
            <Facts
              facts={[
                {
                  term: sources.length > 1 ? 'Sources' : 'Source',
                  value: <SourceLinks sources={sources} />,
                },
                { term: isOneDay ? 'As of' : 'Covers', value: time },
                { term: 'Group', value: group },
                { term: 'Terms', value: nameUses(rules) },
                { term: 'Checked', value: formatDate(checkedOn) },
              ]}
            />
          ),
        }}
      >
        <div class="catalogue-take">
          <Downloads files={files} />
        </div>
      </PageTop>
      <Section
        id="table"
        title="The whole table"
        intro={`${upperFirst(formatCount(rows.length, 'row'))}${last ? ` and ${last.kind === 'total' ? 'their total' : 'the whole year'}` : ''}, ${isOneDay ? 'as of ' : ''}${time}.${units.length ? ` ${units.join(' ')}` : ''}`}
        side={
          notes.length > 0 && (
            <ul class="catalogue-notes" role="list">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )
        }
        sideLabel="Notes on the table"
      >
        <Table
          caption={`${name}, ${isOneDay ? 'as of ' : ''}${time}`}
          tight={rows.length > 12}
          columns={shown as [Column<Row>, ...Column<Row>[]]}
          rows={rows}
          {...(last && { sum: last.row })}
          rowId={([first]) => first ?? ''}
        />
      </Section>
      <Method {...props}>
        {repeats.length > 0 && (
          <p class="prose">
            {repeats.map(({ column, id, name: series }, index) => (
              <span key={id}>
                {index > 0 && ' '}
                The column “{column}” repeats the series{' '}
                <SiteLink to={`catalogue/${id}`}>{series}</SiteLink>.
              </span>
            ))}
          </p>
        )}
      </Method>
      <FilesOfPublisher publisherFiles={props.publisherFiles} monthsHead="Covers" />
      <TermsAndCitation rules={rules} citation={props.citation} />
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: `sources/${sources[0].id}`,
              label: 'Check the source',
              note: 'Who publishes it, what it covers and what it lacks.',
            },
            {
              to: 'guide/about-citing',
              label: 'Cite this table',
              note: 'The publisher comes first, then this site and the day.',
            },
            { to: 'catalogue', label: 'All series and tables' },
          ]}
        />
      </Section>
    </>
  );
};
