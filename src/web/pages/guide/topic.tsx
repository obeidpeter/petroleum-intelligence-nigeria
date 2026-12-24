import type { ComponentChildren } from 'preact';
import type { MonthStatus } from '../../../shared/measures.ts';
import type { Money } from '../../../shared/format.ts';
import { formatDate, formatMoney } from '../../../shared/format.ts';
import { CitedText, type CitedParagraph } from '../../components/cited-text/cited-text.tsx';
import { DatedList, type DatedItem } from '../../components/dated-list/dated-list.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { Figure } from '../../components/figure/figure.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { GroupedList, type Group } from '../../components/grouped-list/grouped-list.tsx';
import { LegalNote } from '../../components/legal-note/legal-note.tsx';
import { LinkList } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Pager, type PagerTarget } from '../../components/pager/pager.tsx';
import { Section } from '../../components/section/section.tsx';
import { Sources, type CitedSource } from '../../components/source/source.tsx';
import { Table } from '../../components/table/table.tsx';
import { feePlace } from '../../lib/fees.ts';

interface Link {
  to: string;
  label: string;
}

export interface FeeTable {
  id: string;
  title: string;
  /** The day it took effect. Left out when its start is not confirmed. */
  effectiveOn: string | undefined;
  source: CitedSource;
  rows: {
    id: string;
    item: string;
    amount: number | null;
    currency: Money['currency'];
    /** The amount as the schedule prints it. */
    printed: string;
    /** For an amount that is a rate. */
    per: string | undefined;
    note: string | undefined;
  }[];
}

/** The newest month of a measure that the topic is about. */
export interface TopicFigure {
  id: string;
  name: string;
  value: number;
  unit: string;
  digits: number;
  period: string;
  status: MonthStatus;
  sources: CitedSource[];
}

export interface TopicProps {
  title: string;
  summary: string;
  /** Where it stands: "Topic 13 of 34". */
  place: string;
  /** What decides in the end. Left out for the pages on how figures are read. */
  law: string | undefined;
  /** What the browser tab says after the title. */
  endings: readonly string[];
  decides: readonly { label: string; to?: string }[];
  reviewedOn: string;
  paragraphs: CitedParagraph[];
  fees: FeeTable[];
  dates: DatedItem[];
  figures: TopicFigure[];
  related: Link[];
  /** All topics of this guide. */
  topics: { count: number; groups: Group[] };
  before: PagerTarget | undefined;
  next: PagerTarget | undefined;
  today: string;
}

export function TopicPage(props: TopicProps) {
  const { title, summary, place, law, decides, reviewedOn, today } = props;
  const { paragraphs, fees, dates, figures, related, topics, before, next } = props;
  const pager = <Pager label="Topics before and after" before={before} next={next} />;
  const last = dates.length ? 'dates' : fees.length ? 'fees' : 'text';
  return (
    <>
      <PageTop
        place={{ above: [{ to: 'guide' }], here: place }}
        title={title}
        lede={summary}
        side={{
          label: 'About this text',
          content: law ? (
            <LegalNote law={law} decides={decides} reviewedOn={reviewedOn} />
          ) : (
            <p>Reviewed {formatDate(reviewedOn)}.</p>
          ),
        }}
      />
      <Section
        id="text"
        title={law ? 'What the law says' : 'How this site does it'}
        hideTitle
        sideLabel="Figures and related pages"
        side={
          (figures.length > 0 || related.length > 0) && (
            <Facts
              facts={[
                ...(figures.length
                  ? [{ term: 'On record', value: <Figures figures={figures} />, wide: true }]
                  : []),
                ...(related.length
                  ? [{ term: 'Related', value: <LinkList links={related} />, wide: true }]
                  : []),
              ]}
            />
          )
        }
      >
        <div class="guide-all">
          <Fold summary={`All ${topics.count} topics`}>
            <GroupedList groups={topics.groups} brief />
          </Fold>
        </div>
        <div class="guide-text">
          <CitedText paragraphs={paragraphs} />
        </div>
        {last === 'text' && pager}
      </Section>
      {fees.length > 0 && (
        <Section
          id="fees"
          title="Fees"
          side={
            <Facts
              facts={[
                {
                  term: 'The whole schedules',
                  value: (
                    <LinkList
                      links={fees.map(({ id, title: label }) => ({ to: `fees/${id}`, label }))}
                    />
                  ),
                  wide: true,
                },
              ]}
            />
          }
          sideLabel="The tables of official fees"
        >
          {fees.map((table) => (
            <Fees key={table.id} {...table} />
          ))}
          {last === 'fees' && pager}
        </Section>
      )}
      {dates.length > 0 && (
        <Section
          id="dates"
          title="Dates"
          intro="The next dates under the same rules. The calendar explains each of them."
          side={<LinkList links={[{ to: 'calendar', label: 'All dates in the calendar' }]} />}
          sideLabel="More dates"
        >
          <DatedList items={dates} today={today} />
          <div class="guide-after-list">{pager}</div>
        </Section>
      )}
    </>
  );
}

const Figures = ({ figures }: { figures: readonly TopicFigure[] }) => (
  <div class="guide-figures">
    {figures.map(({ id, name, sources, ...figure }) => (
      <Figure
        key={id}
        name={<SiteLink to={`explore/${id}`}>{name}</SiteLink>}
        {...figure}
        source={<Sources sources={sources} />}
      />
    ))}
  </div>
);

const Fees = ({ id: table, title, effectiveOn, source, rows }: FeeTable) => (
  <div class="guide-fees">
    <Table
      caption={title}
      showCaption
      columns={[
        {
          head: 'What the fee is for',
          cell: ({ id: row, item }) => (
            <SiteLink to="fees" place={feePlace({ table, row })}>
              {item}
            </SiteLink>
          ),
          below: ({ note }) => note,
        },
        { head: 'Amount', number: true, cell: amountOf },
      ]}
      rows={rows}
      rowId={(row) => row.id}
    />
    <p class="note">
      {effectiveOn
        ? `In force since ${formatDate(effectiveOn)}. `
        : 'The day on which these fees took effect is not confirmed. '}
      <Sources sources={[source]} />
    </p>
  </div>
);

/** A rate, or a line without a fee, stands as the schedule prints it. */
const amountOf = ({
  amount,
  currency,
  per,
  printed,
}: FeeTable['rows'][number]): ComponentChildren =>
  amount && !per ? formatMoney(amount, currency) : printed;
