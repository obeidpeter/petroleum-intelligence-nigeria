import { statusWords } from '../../../shared/coverage.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { YearCoverage } from '../../components/average/average.tsx';
import { Downloads } from '../../components/downloads/downloads.tsx';
import { Facts, type Fact } from '../../components/facts/facts.tsx';
import { Figure } from '../../components/figure/figure.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { Island } from '../../components/island/island.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { MonthsLegend, MonthsStrip } from '../../components/months/months.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Sources } from '../../components/source/source.tsx';
import { StatusSummary } from '../../components/status/status.tsx';
import { Table, type Column } from '../../components/table/table.tsx';
import { YearScale } from '../../components/year-scale/year-scale.tsx';
import type {
  NoteRow,
  ReconciledProps,
  ReconciledRow,
  SeriesProps,
  WholeYearsProps,
} from './load-series.ts';
import { nameUses } from './dataset.ts';
import { FilesOfPublisher, Method, SourceLinks, TermsAndCitation } from './parts.tsx';
import { describeSum, type CheckedSum } from './sums.ts';

export const SeriesPage = (props: SeriesProps) => {
  const { id, name, shortName, group, lede, newest, freshness, units, unit, span, figures } = props;
  const { sources, rules, files, chart, volumes, notes, revisions, workedOut } = props;
  return (
    <>
      <PageTop
        title={name}
        place={{ above: [{ to: 'catalogue' }], here: shortName }}
        lede={lede}
        side={{
          label: workedOut ? 'About this measure' : 'About this series',
          content: (
            <Facts
              facts={[
                { term: 'Source', value: <SourceLinks sources={sources} /> },
                { term: 'On record', value: span ? `${span}: ${figures} months` : 'No month yet' },
                { term: 'Unit', value: unit },
                { term: 'Group', value: group },
                { term: 'Terms', value: nameUses(rules) },
              ]}
            />
          ),
        }}
      >
        <div class="catalogue-newest">
          {newest && <Figure {...newest} source={<SourceLinks sources={props.newestSources} />} />}
          <div class="catalogue-take">
            <Downloads files={files} />
          </div>
        </div>
        {freshness && <p class="prose">{freshness}</p>}
        {units.length > 0 && <p class="note quiet prose">{units.join(' ')}</p>}
      </PageTop>
      <Section id="months" title="Month by month">
        <Island of="chart/chart" when="visible" props={chart} />
        {volumes && (
          <div class="catalogue-volumes">
            <Fold summary={`The volumes as published, in ${volumes.unit}`}>
              <Table
                caption={`${name}, ${volumes.unit}, as the publisher prints it. The newest month is first.`}
                tight
                rows={volumes.rows}
                rowId={({ period }) => period}
                columns={[
                  { head: 'Month', cell: ({ period }) => formatPeriod(period) },
                  {
                    head: volumes.unit,
                    number: true,
                    cell: ({ volume, status }) => volume ?? <small>{statusWords[status]}</small>,
                  },
                ]}
              />
            </Fold>
          </div>
        )}
      </Section>
      <Method {...props} side={<Relations {...props} />}>
        {workedOut && <WorkedOut {...workedOut} />}
      </Method>
      <Months {...props} />
      {props.wholeYears && <WholeYears name={name} {...props.wholeYears} />}
      {props.reconciled && <AfterReconciliation {...props.reconciled} />}
      {notes.length > 0 && (
        <Section id="notes" title="Notes on single months">
          <NoteTable
            caption="What to know about single months"
            unit={props.noteUnit}
            head="Note"
            rows={notes}
          />
        </Section>
      )}
      {revisions.length > 0 && (
        <Section
          id="revisions"
          title="Figures that the publisher replaced"
          side={
            <p class="note">
              The site shows the newer figure and keeps the first one here.{' '}
              <SiteLink to="guide/methods-statuses">What revised means</SiteLink>
            </p>
          }
          sideLabel="About replaced figures"
        >
          <NoteTable
            caption="Months whose first figure was replaced"
            unit={props.noteUnit}
            head="What was replaced"
            rows={revisions}
          />
        </Section>
      )}
      <Sums sums={props.sums} own={id} />
      <FilesOfPublisher publisherFiles={props.publisherFiles} monthsHead="Months from it" />
      <TermsAndCitation rules={rules} citation={props.citation} />
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: `explore/${id}`,
              label: 'Compare it with other figures',
              note: 'As values, as an index or as a change, in the explorer.',
            },
            {
              to: `sources/${sources[0].id}`,
              label: 'Check the source',
              note: 'Who publishes it, what it covers and what it lacks.',
            },
            { to: 'catalogue', label: 'All series and tables' },
          ]}
        />
      </Section>
    </>
  );
};

/** How the site gets the figures, with a link to both of the measures behind them. */
const WorkedOut = ({ kind, from, other }: NonNullable<SeriesProps['workedOut']>) => {
  const [first, second] = [from, other].map(({ id, name }) => (
    <SiteLink to={`catalogue/${id}`} key={id}>
      {name}
    </SiteLink>
  ));
  return (
    <p class="prose">
      For each month: {first} {kind === 'share' ? 'divided by' : 'minus'} {second}
      {kind === 'share' && ', in percent'}. The files have both of these figures beside the result.
      A month is only as final as the less final of the two.
    </p>
  );
};

/** What the months of a year give, beside the figure of the publisher's annual report. */
const WholeYears = ({ name, unit, rows, opposed }: WholeYearsProps & { name: string }) => (
  <Section
    id="whole-years"
    title="Whole years in the annual reports"
    intro={
      <>
        The publisher prints a figure of its own for each of these years in a later report. The
        charts, averages and files of this site follow the months.{' '}
        {opposed.length > 0 && <b>{opposed.join(' ')}</b>}
      </>
    }
  >
    <Table
      caption={`${name} in whole years, ${unit}, from the months and in the annual reports`}
      phones="stack"
      tight
      columns={[
        { head: 'Year', cell: ({ year }) => year },
        {
          head: `Average of the months, ${unit}`,
          number: true,
          cell: ({ months }) => months.figure,
          below: ({ months: { total, covered } }) => (
            <>
              <YearCoverage months={covered} />
              {total && <span class="catalogue-line">{total} in all</span>}
            </>
          ),
        },
        {
          head: `Annual report, ${unit}`,
          number: true,
          cell: ({ report }) => report.figure,
          below: ({ report: { total } }) => total && `${total} in all`,
        },
        {
          head: 'Difference',
          number: true,
          cell: ({ difference }) => difference,
          absent: 'Months are missing',
        },
        { head: 'Report', small: true, cell: ({ report }) => <Sources sources={report.cites} /> },
      ]}
      rows={rows}
      rowId={({ year }) => String(year)}
    />
  </Section>
);

/** Both official figures of each month in one table, in place of a note for every month. */
const AfterReconciliation = ({ table, report, span, unit, names, rows }: ReconciledProps) => {
  const [name = '', beside] = names;
  const column = (head: string, set: 'here' | 'after'): Column<ReconciledRow> => ({
    head,
    number: true,
    cell: ({ pairs }) => pairs[0]?.[set],
    // The small line has the other measure, so a phone needs no more than three columns.
    below: ({ pairs }) => beside && `${beside} ${pairs[1]?.[set] ?? 'without a figure'}`,
    absent: 'No figure',
  });
  const total = rows.find(({ isYear }) => isYear);
  return (
    <Section
      id="reconciled"
      title="The same months after reconciliation"
      intro={
        <>
          The {report} gives other figures for {span}. The charts, averages and files of this site
          keep those of the monthly table. All figures here are in {unit}. Both sets with all of
          their parts: <SiteLink to={`catalogue/${table.id}`}>{table.title}</SiteLink>.
        </>
      }
    >
      <div class="catalogue-reconciled">
        <Table
          caption={`${name} before and after reconciliation, ${unit}`}
          tight
          columns={[
            { head: 'Month', oneLine: true, cell: ({ when }) => when },
            column('Monthly table', 'here'),
            column('After reconciliation', 'after'),
          ]}
          rows={rows.filter((row) => row !== total)}
          rowId={({ when }) => when}
          {...(total ? { sum: total } : {})}
        />
      </div>
    </Section>
  );
};

type RelationProps = Pick<SeriesProps, 'total' | 'parts' | 'derived' | 'tables'>;

/** The series and tables that this one belongs with. */
const Relations = ({ total, parts, derived, tables }: RelationProps) => {
  const list = (term: string, items: readonly { id: string; name: string }[]): Fact[] =>
    items.length
      ? [
          {
            term,
            value: (
              <ul class="catalogue-related" role="list">
                {items.map(({ id, name }) => (
                  <li key={id}>
                    <SiteLink to={`catalogue/${id}`}>{name}</SiteLink>
                  </li>
                ))}
              </ul>
            ),
          },
        ]
      : [];
  const facts = [
    { term: 'Covers', value: 'Nigeria as a whole, month by month' },
    ...list('Part of', total ? [total] : []),
    ...list('Its parts', parts),
    ...list('Worked out from it', derived),
    ...list('Also in the table', tables),
  ];
  return <Facts facts={facts} />;
};

/** Which months are there, how final they are, and why others are not. */
const Months = ({ months, calendars, absences }: SeriesProps) => (
  <Section id="coverage" title="Which months are there">
    <div class="flow">
      {calendars.map((calendar) => (
        <div class="catalogue-strip" key={calendar.from}>
          <YearScale {...calendar} />
          <MonthsStrip
            months={months.filter(({ period }) => period >= calendar.from && period <= calendar.to)}
            {...calendar}
          />
        </div>
      ))}
      <MonthsLegend statuses={[...new Set(months.map(({ status }) => status))]} />
      <p class="prose">
        The figures are <StatusSummary months={months} />.
      </p>
      {absences.length > 0 && <p class="prose">{absences.join(' ')}</p>}
    </div>
  </Section>
);

const NoteTable = ({
  caption,
  unit,
  head,
  rows,
}: {
  caption: string;
  unit: string;
  head: string;
  rows: readonly NoteRow[];
}) => (
  <Table
    caption={caption}
    phones="brief"
    rows={rows}
    rowId={({ months, text }) => `${months} ${text}`}
    columns={[
      // The month and its year stay together.
      { head: 'Month', cell: ({ months }) => months.replace(/ (?=\d{4})/g, '\u00a0') },
      {
        head: `Figure now, ${unit}`,
        cell: ({ figure, unit: own }) => (
          <>
            {figure}
            {own && <span class="catalogue-unit"> {own}</span>}
          </>
        ),
      },
      { head, cell: ({ text }) => text },
    ]}
  />
);

const Sums = ({ sums, own }: { sums: readonly CheckedSum[]; own: string }) =>
  sums.length > 0 && (
    <Section
      id="sums"
      title="Sums that were checked"
      side={
        <p class="note">
          Every time the site is built, the parts are added up and compared with the total that the
          publisher prints. <SiteLink to="guide/about-checking">How figures are checked</SiteLink>
        </p>
      }
      sideLabel="How the sums are checked"
    >
      <div class="catalogue-sums">
        {sums.map((sum) => (
          <div key={sum.title}>
            <h3>{sum.title}</h3>
            <p>
              <Name item={sum.total} own={own} />
              {' = '}
              {sum.parts.map((part, index) => (
                <span key={part.id}>
                  {index > 0 && ' + '}
                  <Name item={part} own={own} />
                </span>
              ))}
            </p>
            <p class="prose">{describeSum(sum)}</p>
            {sum.exceptions.length > 0 && (
              <ul class="catalogue-exceptions" role="list">
                {sum.exceptions.map(({ month, note }) => (
                  <li key={month}>
                    <b>{month}</b>: {note}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Section>
  );

const Name = ({ item: { id, name }, own }: { item: CheckedSum['total']; own: string }) =>
  id === own ? <b>{name}</b> : <SiteLink to={`catalogue/${id}`}>{name}</SiteLink>;
