import type { ComponentChildren } from 'preact';
import type { EventDate } from '../../../shared/calendar.ts';
import { formatDate, formatDateRange, formatDaysAway } from '../../../shared/format.ts';
import { SiteLink } from '../link/site-link.tsx';
import { Sources, type CitedSource } from '../source/source.tsx';
import { CertaintyWord } from '../status/status.tsx';

export interface DatedItem {
  /** Links lead to the entry by it: "calendar/annual-return" leads to #annual-return. */
  id: string;
  /**
   * One day (YYYY-MM-DD), a date of the calendar, or words for an event that has only a rule:
   * "Within 60 days after the end of the year".
   */
  when: string | Pick<EventDate, 'date' | 'endDate' | 'lastSafeDay'>;
  /** The time of the day, when a document names one: "4.30 pm". */
  time?: string;
  title: ComponentChildren;
  /** Who has to act: "Licensees and lessees". */
  who?: string;
  /** What to know about it. */
  note?: ComponentChildren;
  /** How the day is set, when there is a day as well: "Within 21 days of the end of each month". */
  rule?: string;
  /** What kind of date it is, for a list with several kinds: "Report or return". */
  kind?: string;
  /** Left out for something that has already happened. */
  certainty?: 'confirmed' | 'expected';
  /** Every entry has a source, or links to pages of this site that name theirs. */
  sources: readonly CitedSource[];
  links?: readonly { to: string; label: string }[];
  /** For the one or two entries that many readers must not miss. */
  important?: boolean;
}

interface Props {
  items: readonly DatedItem[];
  /** Today in Lagos. With it, each date of the calendar says how far away it is. */
  today?: string;
}

/**
 * Next dates, or what changed: the date, what happens, and the source. datedItems() in
 * src/web/lib/dates.ts makes the entries from events of the calendar.
 */
export const DatedList = ({ items, today }: Props) => (
  <ol class="dated-list" role="list">
    {items.map((item) => {
      const { id, when, time, title, who, note, rule, important } = item;
      return (
        <li id={id} class={important ? 'dated-list-important' : undefined} key={id}>
          <p class="dated-list-when">
            {describeWhen(when)}
            {time && <span class="dated-list-time">{time}</span>}
          </p>
          <div class="dated-list-entry">
            <p class={note ? 'dated-list-title dated-list-name' : 'dated-list-title'}>{title}</p>
            {today && typeof when !== 'string' && <DaysAway when={when} today={today} />}
            {who && <p class="dated-list-who">For: {who}</p>}
            {note && <p>{note}</p>}
            {rule && <p class="dated-list-rule">How the day is set: {rule}</p>}
            <About {...item} />
          </div>
        </li>
      );
    })}
  </ol>
);

/** The kind, how certain it is, and where that is written. */
const About = ({ kind, certainty, sources, links = [] }: DatedItem) => (
  <p class="dated-list-about">
    {kind && `${kind}. `}
    {certainty && (
      <>
        <CertaintyWord certainty={certainty} />.{' '}
      </>
    )}
    <Sources sources={sources} />
    {links.map(({ to, label }, index) => (
      <span key={to}>
        {(index > 0 || sources.length > 0) && '; '}
        <SiteLink to={to}>{label}</SiteLink>
      </span>
    ))}
  </p>
);

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);

function describeWhen(when: DatedItem['when']): string {
  if (typeof when === 'string') return isDate(when) ? formatDate(when) : when;
  return formatDateRange(when.date, when.endDate);
}

/** "in 23 days". A rule that says "before" has its last day earlier, and that is the day to know. */
function DaysAway({
  when: { date, endDate, lastSafeDay },
  today,
}: {
  when: Exclude<DatedItem['when'], string>;
  today: string;
}) {
  const last = endDate ?? date;
  if (lastSafeDay < last)
    return (
      <p class="dated-list-away">
        Last day: {formatDate(lastSafeDay)}, {formatDaysAway(lastSafeDay, today)}
      </p>
    );
  // An event of several days that has begun is counted to its end.
  const hasBegun = endDate !== undefined && date <= today && today <= endDate;
  return (
    <p class="dated-list-away">
      {hasBegun
        ? `Under way. The last day is ${formatDaysAway(endDate, today)}`
        : inFull(date, today)}
    </p>
  );
}

const inFull = (date: string, today: string) => {
  const text = formatDaysAway(date, today);
  return text.charAt(0).toUpperCase() + text.slice(1);
};
