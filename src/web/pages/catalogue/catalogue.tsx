import { formatCount, formatDate } from '../../../shared/format.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { Downloads, type Download } from '../../components/downloads/downloads.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { ExternalLink } from '../../components/link/external-link.tsx';
import { FileLink, JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { MonthsLegend, MonthsStrip } from '../../components/months/months.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { StatusWord } from '../../components/status/status.tsx';
import { Table } from '../../components/table/table.tsx';
import { YearScale } from '../../components/year-scale/year-scale.tsx';
import { SourceLinks } from './parts.tsx';
import type { Calendar } from './calendar.ts';
import type { DatasetGroup, ListedDataset } from './groups.ts';

export interface CatalogueProps {
  groups: DatasetGroup[];
  calendar: Calendar;
  series: number;
  /** Measures that the site works out from the series. */
  derived: number;
  tables: number;
  /** The statuses that the strips show, in the order of the legend. */
  statuses: MonthStatus[];
  checkedOn: string;
  index: Download;
}

export const CataloguePage = (props: CatalogueProps) => {
  const { groups, calendar, series, derived, tables, statuses, checkedOn, index } = props;
  return (
    <>
      <PageTop
        title="Data catalogue"
        lede={`${formatCount(series, 'monthly series', 'monthly series')}, ${formatCount(derived, 'measure')} worked out from them and ${formatCount(tables, 'table')} about Nigerian oil, gas and fuel, each with its source, its terms and its files.`}
        side={{
          label: 'About the catalogue',
          content: (
            <Facts
              facts={[
                { term: 'Figures checked', value: formatDate(checkedOn) },
                {
                  term: 'Files',
                  value:
                    'CSV opens in a spreadsheet. JSON is for programs and has the terms with it.',
                },
              ]}
            />
          ),
        }}
      >
        <nav aria-label="Groups">
          <ul class="catalogue-jumps" role="list">
            {groups.map(({ id, title, datasets }) => (
              <li key={id}>
                <JumpLink to={id}>{title}</JumpLink> <small class="quiet">{datasets.length}</small>
              </li>
            ))}
          </ul>
        </nav>
        <div class="catalogue-legend">
          <MonthsLegend statuses={statuses} />
          <p class="note quiet">
            One block is one month. An empty place is a month that is not on record.
          </p>
        </div>
      </PageTop>
      {groups.map((group) => (
        <Group {...group} calendar={calendar} key={group.id} />
      ))}
      <Section id="more" title="More to take with you">
        <div class="catalogue-more">
          <Downloads files={[index]} />
          <NextSteps
            steps={[
              {
                to: 'explore',
                label: 'Compare figures before you take them',
                note: 'The explorer draws up to four measures together and saves what it shows.',
              },
              {
                to: 'sources',
                label: 'Look up a source',
                note: 'Every document behind the figures and the facts, with its terms.',
              },
              {
                to: 'guide/about-reuse',
                label: 'Use the data yourself',
                note: 'What the terms of the publishers mean for you.',
              },
              {
                to: 'guide/methods-left-out',
                label: 'What is not here, and why',
                note: 'Some figures are not published, and some may not be passed on.',
              },
            ]}
          />
        </div>
      </Section>
    </>
  );
};

function Group({ id, title, datasets, methods, calendar }: DatasetGroup & { calendar: Calendar }) {
  // A group that has only tables needs no years above it.
  const hasStrips = datasets.some(({ months }) => months);
  return (
    <Section
      id={id}
      title={title}
      side={
        methods.length > 0 && (
          <>
            <p class="note quiet">How it is worked out</p>
            <LinkList links={methods} />
          </>
        )
      }
      sideLabel={`${title}: how it is worked out`}
    >
      {hasStrips && (
        <div class="catalogue-years">
          <YearScale {...calendar} />
        </div>
      )}
      <div class="catalogue-list">
        <Table
          caption={`${title}: every series and table, with its months, its newest month and its files`}
          phones="brief"
          rows={datasets}
          rowId={(dataset) => dataset.id}
          columns={[
            {
              head: 'Dataset',
              cell: (dataset) => <SiteLink to={`catalogue/${dataset.id}`}>{dataset.name}</SiteLink>,
              below: ({ sources }) => <SourceLinks sources={sources} />,
            },
            {
              head: hasStrips ? 'Months on record' : 'What it covers',
              ...(hasStrips ? { headAs: <YearScale {...calendar} /> } : {}),
              cell: ({ months, covers }) =>
                months ? <MonthsStrip months={months} {...calendar} /> : covers,
              below: ({ months, covers }) => months && covers,
            },
            {
              head: 'Newest month',
              cell: ({ newest }) => newest?.when,
              below: ({ newest }) => newest?.status && <StatusWord status={newest.status} />,
              absent: 'No figures here',
            },
            { head: 'Files and terms', cell: Files, below: ({ use }) => use },
          ]}
        />
      </div>
    </Section>
  );
}

const Files = ({ name, files, url }: ListedDataset) =>
  files ? (
    <span class="catalogue-files">
      <FileLink href={files.csv} download aria-label={`CSV: ${name}`}>
        CSV
      </FileLink>
      <FileLink href={files.json} download aria-label={`JSON: ${name}`}>
        JSON
      </FileLink>
    </span>
  ) : (
    <ExternalLink href={url ?? ''} aria-label={`Open the publisher: ${name}`}>
      Open the publisher
    </ExternalLink>
  );
