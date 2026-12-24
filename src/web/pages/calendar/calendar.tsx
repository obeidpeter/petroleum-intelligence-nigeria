import type { ComponentChildren } from 'preact';
import { formatDate } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { DatedList, type DatedItem } from '../../components/dated-list/dated-list.tsx';
import { Downloads, type Download } from '../../components/downloads/downloads.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { SelectField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { LegalNote } from '../../components/legal-note/legal-note.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink } from '../../components/link/site-link.tsx';
import { LinkedText, type TextPart } from '../../components/linked-text/linked-text.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { CertaintyWord } from '../../components/status/status.tsx';
import { deciders } from '../../lib/authorities.ts';
import type { QueryNotice } from '../../lib/query.ts';
import { kindOptions, type DateKind } from './parameters.ts';

export interface Entry extends DatedItem {
  title: string;
  /** What to know about it, with links to the glossary. */
  text: readonly TextPart[];
}

export interface Month {
  /** YYYY-MM. */
  period: string;
  /** The first date of each event, with everything about it. */
  entries: Entry[];
  /** Later dates of events that come every month or quarter, by the last day in time. */
  again: { day: string; events: { id: string; title: string }[] }[];
}

export interface CalendarProps {
  kind: '' | DateKind;
  notices: readonly QueryNotice[];
  today: string;
  /** How many events are on record, and how many of them the filter leaves. */
  total: number;
  found: number;
  /** The next few dates. `first` is the id of the entry with everything about the event. */
  next: (Entry & { first: string })[];
  months: Month[];
  /** The events that come more often than once a year. */
  often: { term: string; events: { id: string; title: string }[] }[];
  /** Fixed dates that are more than a year away. */
  later: Entry[];
  /** Events that have no day, only a rule. */
  rules: Entry[];
  passed: Entry[];
  files: Omit<Download, 'format'>[];
  reviewedOn: string;
}

const countOf = (count: number) => `${count} ${count === 1 ? 'date' : 'dates'}`;

export function CalendarPage(props: CalendarProps) {
  const { kind, notices, total, found, reviewedOn } = props;
  return (
    <>
      <PageTop
        title="Calendar of dates"
        lede="What has to be filed, renewed, paid or decided next in Nigerian oil and gas, how many days are left, and the rule behind each date."
        side={{
          label: 'About this calendar',
          content: (
            <LegalNote
              law="The document named with each date is the law."
              decides={[deciders.nuprc, deciders.nmdpra, deciders.ncdmb, deciders.revenue]}
              reviewedOn={reviewedOn}
            />
          ),
        }}
      >
        <AddressNotice notices={notices} />
        <LiveForm
          results="dates"
          action={linkAddress('calendar')}
          label="Filter the calendar"
          count={kind ? `${found} of ${countOf(total)}` : countOf(total)}
          chosen={[kind && kindOptions[kind]]}
        >
          <FilterItem size="fit">
            <SelectField
              id="calendar-kind"
              name="kind"
              label="Kind of date"
              value={kind}
              options={Object.entries(kindOptions).map(([value, label]) => ({ value, label }))}
            />
          </FilterItem>
        </LiveForm>
      </PageTop>
      <div id="dates">
        <Results {...props} />
      </div>
      <Section id="next-steps" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'guide',
              label: 'Read the rules behind the dates',
              note: 'The Petroleum Industry Act in plain words, topic by topic',
            },
            {
              to: 'licensing',
              label: 'See the licensing round',
              note: 'The blocks on offer and the terms',
            },
            {
              to: 'business',
              label: 'Find the permits for a business',
              note: 'What to apply for, in order, with the official fees',
            },
          ]}
        />
      </Section>
    </>
  );
}

/** What the filter changes. */
function Results(props: CalendarProps) {
  const { kind, today, next, months, often, later, rules, passed, files } = props;
  return (
    <>
      <Section
        id="next"
        title="Next dates"
        sideLabel="How to read a date, and files for your calendar"
        side={
          <>
            <HowToRead />
            <Files files={files} />
          </>
        }
      >
        {next.length ? (
          <DatedList today={today} items={next.map(toShort)} />
        ) : (
          <Empty
            title="No date of this kind lies ahead"
            action={kind && <LinkButton to="calendar">Show all kinds</LinkButton>}
          >
            <p>
              {rules.length
                ? 'Some are set by a rule alone, and stand below.'
                : 'New dates appear here when a document sets them.'}
            </p>
          </Empty>
        )}
      </Section>
      {months.length > 0 && (
        <Section
          id="year"
          title="The year ahead, month by month"
          sideLabel="What comes more than once a year"
          side={often.length > 0 && <Often groups={often} />}
        >
          <nav aria-label="Months">
            <ul class="calendar-months" role="list">
              {months.map(({ period }) => (
                <li key={period}>
                  <JumpLink to={`month-${period}`}>{formatPeriod(period, 'short')}</JumpLink>
                </li>
              ))}
              {later.length > 0 && (
                <li>
                  <JumpLink to="later">Later</JumpLink>
                </li>
              )}
            </ul>
          </nav>
          {months.map(({ period, entries, again }) => (
            <MonthPart key={period} id={`month-${period}`} title={formatPeriod(period)}>
              {entries.length > 0 && <DatedList items={entries.map(toItem)} today={today} />}
              {again.length > 0 && <Again dates={again} />}
            </MonthPart>
          ))}
          {later.length > 0 && (
            <MonthPart id="later" title="More than a year away">
              <DatedList items={later.map(toItem)} today={today} />
            </MonthPart>
          )}
        </Section>
      )}
      {rules.length > 0 && (
        <Section
          id="rules"
          title="Set by a rule, without a day"
          intro="No calendar can show these. Work out your own day from the rule."
        >
          <DatedList items={rules.map(toItem)} />
        </Section>
      )}
      {passed.length > 0 && (
        <Section id="passed" title="Dates that have passed">
          <DatedList items={passed.map(toItem)} />
        </Section>
      )}
    </>
  );
}

const HowToRead = () => (
  <Facts
    facts={[
      {
        term: 'How sure a day is',
        value: (
          <>
            <p>
              <CertaintyWord certainty="confirmed" />: a document sets the day.
            </p>
            <p>
              <CertaintyWord certainty="expected" />: the day can still change, or the document
              leaves a doubt. The text says which.
            </p>
          </>
        ),
      },
      {
        term: 'A rule that says “before”',
        value:
          'The day before is the last one in time. The entry names it and stands in its month.',
      },
    ]}
  />
);

const Files = ({ files }: Pick<CalendarProps, 'files'>) => (
  <div class="calendar-files">
    <Facts
      facts={[
        {
          term: 'For your own calendar (.ics)',
          value: <Downloads files={files.map((file) => ({ ...file, format: 'iCalendar' }))} />,
          wide: true,
        },
        {
          term: 'Before you rely on it',
          value: 'A file is a copy. It does not change in your calendar when a date changes here.',
          wide: true,
        },
      ]}
    />
  </div>
);

const Often = ({ groups }: { groups: CalendarProps['often'] }) => (
  <Facts
    facts={[
      {
        term: 'More than once a year',
        value: 'The first entry explains each of these. The later months only name it.',
        wide: true,
      },
      ...groups.map(({ term, events }) => ({
        term,
        value: (
          <ul class="calendar-often" role="list">
            {events.map(({ id, title }) => (
              <li key={id}>
                <JumpLink to={id}>{title}</JumpLink>
              </li>
            ))}
          </ul>
        ),
        wide: true,
      })),
    ]}
  />
);

const MonthPart = ({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ComponentChildren;
}) => (
  <div class="calendar-month" id={id}>
    <h3>{title}</h3>
    {children}
  </div>
);

/** What comes again, short. The margin has the way back to the entries that explain it. */
const Again = ({ dates }: { dates: Month['again'] }) => (
  <>
    <h4 class="calendar-again-title">Again, by the last day in time</h4>
    <dl class="calendar-again">
      {dates.map(({ day, events }) => (
        <div key={day}>
          <dt>{formatDate(day)}</dt>
          {events.map(({ id, title }) => (
            <dd key={id}>{title}</dd>
          ))}
        </div>
      ))}
    </dl>
  </>
);

const toItem = ({ text, ...entry }: Entry): DatedItem => ({
  ...entry,
  note: <LinkedText parts={text} />,
});

/** For the list at the top: the day, what it is and whom it concerns. The entry below says more. */
const toShort = ({ first, id, title, ...entry }: CalendarProps['next'][number]): DatedItem => ({
  ...{ id: `next-${id}`, when: entry.when, sources: [] },
  title: <JumpLink to={first}>{title}</JumpLink>,
  ...(entry.who ? { who: entry.who } : {}),
  ...(entry.kind ? { kind: entry.kind } : {}),
  ...(entry.certainty ? { certainty: entry.certainty } : {}),
  ...(entry.late ? { late: entry.late } : {}),
  ...(entry.important ? { important: true } : {}),
});
