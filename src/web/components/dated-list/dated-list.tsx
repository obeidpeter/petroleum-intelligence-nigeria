import type { ComponentChildren } from 'preact';
import type { EventDate } from '../../../shared/calendar.ts';
import { formatDate, formatDateRange, formatDaysAway } from '../../../shared/format.ts';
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
  /** What to know about it, such as who has to act. */
  note?: ComponentChildren;
  /** Left out for something that has already happened. */
  certainty?: 'confirmed' | 'expected';
  /** An entry without a source is not listed. */
  sources: ComponentChildren;
  /** For the one or two entries that many readers must not miss. */
  important?: boolean;
}

interface Props {
  items: readonly DatedItem[];
  /** Today in Lagos. With it, each date of the calendar says how far away it is. */
  today?: string;
}

/** Next dates, or what changed: the date, what happens, and the source. */
export const DatedList = ({ items, today }: Props) => (
  <ol class="dated-list" role="list">
    {items.map(({ id, when, time, title, note, certainty, sources, important }) => (
      <li id={id} class={important ? 'dated-list-important' : undefined} key={id}>
        <p class="dated-list-when">
          {describeWhen(when)}
          {time && <span class="dated-list-time">{time}</span>}
        </p>
        <div>
          <p class="dated-list-title">{title}</p>
          {note && <p>{note}</p>}
          {today && typeof when !== 'string' && <DaysAway when={when} today={today} />}
          <p class="dated-list-about">
            {certainty && (
              <>
                <CertaintyWord certainty={certainty} />.{' '}
              </>
            )}
            {sources}
          </p>
        </div>
      </li>
    ))}
  </ol>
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
