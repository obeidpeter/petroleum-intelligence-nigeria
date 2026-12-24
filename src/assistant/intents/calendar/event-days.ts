// What the reply about an event of the calendar says of its day: when it is next due, whether that
// day has passed, and whether something is late.
import { capital, listOf } from '../../respond/words.ts';
import { nextDates, type EventDate } from '../../../shared/calendar.ts';
import { addDays } from '../../../shared/freshness.ts';
import { daysBetween } from '../../../shared/format.ts';
import { formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { dayText, inDays, sayIfInTime, whenText } from '../deadlines.ts';
import type { AskedTime } from '../dates.ts';
import type { OwnDay } from '../own-days.ts';

/** A date that has just passed is worth a word, because the visitor may have missed it. */
const isRecent = ({ lastSafeDay }: EventDate, now: string) => daysBetween(lastSafeDay, now) <= 45;

/** The date before today. */
const lastOf = (event: Entity.Event, now: string) =>
  nextDates(event, addDays(now, -400), 14).findLast(({ lastSafeDay }) => lastSafeDay < now);

/** "Due before 1 February 2027, so the last safe day was 31 January 2027, yesterday." */
function sayLast(event: Entity.Event, day: EventDate, now: string): string {
  const ago = daysBetween(day.lastSafeDay, now);
  const word = ago === 1 ? 'yesterday' : `${ago} days ago`;
  return event.deadline === 'before'
    ? `due before ${formatDate(day.date)}, so the last safe day was ${formatDate(day.lastSafeDay)}, ${word}`
    : `due ${event.deadline} ${formatDate(day.lastSafeDay)}, ${word}`;
}

export const isPlan = ({ kind, certainty }: Entity.Event) =>
  certainty === 'expected' && kind === 'licensing';

/** When the event is next, as whole sentences. The first one is the answer. */
function sayNext(
  event: Entity.Event,
  now: string,
  wantsNext: boolean,
  wantsEnd: boolean,
  /** The first day of the month that was asked for. */
  from = now,
): string {
  const [next] = nextDates(event, from);
  const last = lastOf(event, now);
  const passed = event.yearly && from === now && last && isRecent(last, now) ? last : undefined;
  if (!next) {
    const [only] = nextDates(event, event.date ?? now);
    if (only) return `${capital(whenText(event, only))}. That day has passed.`;
    return `${event.rule ?? 'The rule names no day'}. So no date is shown here.`;
  }
  if (wantsEnd && next.endDate)
    return `The last day is ${formatDate(next.endDate)}, ${inDays(daysBetween(now, next.endDate))}. The period ${next.date > now ? 'begins' : 'began'} on ${formatDate(next.date)}.${isPlan(event) ? ' These dates are planned.' : ''}`;
  const verb = isPlan(event) ? 'Planned for' : event.kind === 'licensing' ? '' : 'Due';
  const day = isPlan(event) ? dayText(next) : whenText(event, next);
  const left = next.endDate
    ? next.date > now
      ? `starts ${inDays(daysBetween(now, next.date))}`
      : `ends ${inDays(daysBetween(now, next.endDate))}`
    : inDays(daysBetween(now, next.lastSafeDay));
  const main = capital(`${verb} ${day}, ${next.endDate ? `which ${left}` : left}.`.trim());
  if (!passed || wantsNext) return main;
  return `This year’s day has passed: it was ${sayLast(event, passed, now)}. The next one: ${main[0]?.toLowerCase()}${main.slice(1)}`;
}

const eventNotes = (event: Entity.Event): string[] => [
  ...(event.rule ? [`${event.rule}.`] : []),
  ...(event.certainty === 'expected' && !isPlan(event)
    ? ['The calendar marks this date as not confirmed.']
    : []),
];

export interface DayAsked {
  now: string;
  /** The words of the question. */
  words: string;
  /** The day or month that it names. */
  asked: AskedTime | undefined;
  wantsNext: boolean;
  wantsEnd: boolean;
  /** The date that lies behind: "when was the last return due". */
  wantsLast: boolean;
}

const asksIfLate =
  /\b(was|is|are|were|am|be|too) (that |it |this |i |we |they |my \w+ )?(\w+ )?(late|in time|on time)\b|^(is|are|was|were) .*\b(late|on time)\b|\btoo late\b/;

export interface Day {
  text: string;
  /** "Yes, late. " */
  lead?: string;
  /** What the first line says after the name of the event. */
  scope?: string | undefined;
  line?: string | undefined;
  /** The whole first line, where the name of the event says less. */
  title?: string | undefined;
}

/** The first line for one or more events. Those with the same day share it. */
export function firstLine(events: readonly { title: string; day: Day | undefined }[]): string {
  const [first] = events;
  const lead = first?.day?.lead ?? '';
  const ends = events.map(({ day }) => [day?.scope, day?.line].join('|'));
  if (first?.day?.title) return `${lead}${first.day.title}`;
  if (new Set(ends).size === 1)
    return `${lead}${listOf(events.map(({ title }) => title))}${endOf(first?.day)}`;
  return `${lead}${events.map(({ title, day }) => `${title}${endOf(day)}`).join('; ')}`;
}
const endOf = (day: Day | undefined) =>
  `${day?.scope ?? ''}${day?.line === undefined ? '' : `: ${day.line}`}`;

/**
 * The day of an event for this question. `own` follows from a day of the visitor, and `ruled` from
 * the rule of the event. The line is there when the day is the whole answer.
 */
export function sayDay(
  event: Entity.Event,
  own: OwnDay | undefined,
  ruled: { day?: string } | undefined,
  { now, words, asked, wantsNext, wantsEnd, wantsLast }: DayAsked,
): Day {
  const { rule = '' } = event;
  const notes = eventNotes(event);
  const say = (text: string, line?: string, lead = ''): Day => ({
    // Without a day the rule is the answer, and is not said again as a note.
    text: `${lead}${text} ${notes.filter((note) => !text.startsWith(note)).join(' ')}`.trim(),
    line,
    lead,
  });
  const verdict = (isLate: boolean) => (isLate ? 'Yes, late. ' : 'No, not late. ');
  const isAsked = asksIfLate.test(words);
  if (own) {
    const lead = isAsked && own.isLate !== undefined ? verdict(own.isLate) : '';
    return { ...say(own.text, own.line, lead), scope: own.scope, title: own.title };
  }
  if (ruled?.day)
    return say(
      `Due by ${formatDate(ruled.day)}${ruled.day < now ? '. That day has passed' : `, ${inDays(daysBetween(now, ruled.day))}`}.`,
      `by ${formatDate(ruled.day)}`,
    );
  // The rule counts from a day that the question does not give.
  if (ruled && /accounting|licence|sale/.test(rule)) return { text: notes.join(' ') };
  if (!ruled && asked?.isDay) {
    const text = sayIfInTime(event, asked.from);
    const [first = ''] = text?.split(/\. /) ?? [];
    if (text)
      return say(
        text,
        first.replace(/\.$/, ''),
        isAsked ? verdict(first.includes('too late')) : '',
      );
  }
  const from = ruled || !asked || asked.from < now ? now : asked.from;
  const last = lastOf(event, now);
  if (wantsLast && last) {
    const line = sayLast(event, last, now);
    return say(`${capital(line)}. ${sayNext(event, now, true, false)}`, `last ${line}`);
  }
  const isPassed = last && event.yearly && from === now && !wantsNext && isRecent(last, now);
  const main = sayNext(event, now, wantsNext, wantsEnd, from);
  if (isPassed) return say(main, sayLast(event, last, now), isAsked ? verdict(true) : '');
  const [next] = nextDates(event, from);
  const isPlain = next && !/accounting|licence/.test(rule);
  const line =
    wantsEnd && next?.endDate ? `the last day is ${formatDate(next.endDate)}` : undefined;
  return say(main, isPlain ? (line ?? whenText(event, next)) : undefined);
}
