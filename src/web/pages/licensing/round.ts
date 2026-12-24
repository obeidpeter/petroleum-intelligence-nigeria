// Where a licensing round stands on a day, from the dates of the calendar. A page that a reader
// opens after a deadline must not say that something is open, so nothing here is written by hand.
import { nextDates, type EventDate } from '../../../shared/calendar.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

type Event = RecordOf<'calendar'>;

/** One date of a round. */
export interface RoundDate extends EventDate {
  event: Event;
  /** What happens, without the name of the round: "Registration closes". */
  name: string;
}

/** The two dates that bidders act by. The calendar has no field for that, so the ids say it. */
export type Task = 'apply' | 'bid';
const endings: Readonly<Record<Task, string>> = {
  apply: 'registration-closes',
  bid: 'bid-submission',
};

export interface Round {
  /** "2026" */
  name: string;
  /** Every date, the first one first. */
  dates: readonly RoundDate[];
  over: readonly RoundDate[];
  /** What goes on today: a deadline that is still ahead, or a period that has begun. */
  now: readonly RoundDate[];
  /** What comes after today and has not begun. */
  ahead: readonly RoundDate[];
  /** The date that each task of a bidder ends on, and whether it is over. */
  tasks: Readonly<Partial<Record<Task, RoundDate & { isOver: boolean }>>>;
}

/** The rounds that have blocks on this site, the newest first. */
export const roundsOf = (site: Site): string[] =>
  [...new Set(site.blocks.map(({ round }) => round))].sort().reverse();

export function roundOn(site: Site, name: string, today: string): Round {
  const start = `licensing-round-${name}-`;
  const dates = site.calendar
    .filter(({ id }) => id.startsWith(start))
    .flatMap((event) => {
      // From its own day on, so that a date that has passed is there as well.
      const [when] = nextDates(event, event.date ?? today, 1);
      return when ? [{ ...when, event, name: nameOf(event) }] : [];
    })
    .sort(
      (a, b) =>
        compare(a.date, b.date) ||
        compare(a.lastSafeDay, b.lastSafeDay) ||
        compare(a.event.id, b.event.id),
    );
  const over = dates.filter(({ lastSafeDay }) => lastSafeDay < today);
  const left = dates.filter((date) => !over.includes(date));
  // Before a deadline the thing can be done, unless something else has to happen first.
  const isOpen = ({ event, date }: RoundDate) =>
    event.deadline !== 'on' && !left.some((other) => other.date > today && other.date < date);
  const now = left.filter((date) => date.date <= today || isOpen(date));
  const taskOf = (task: Task) => {
    const found = dates.find(({ event }) => event.id === start + endings[task]);
    return found && { [task]: { ...found, isOver: over.includes(found) } };
  };
  return {
    name,
    dates,
    over,
    now,
    ahead: left.filter((date) => !now.includes(date)),
    tasks: { ...taskOf('apply'), ...taskOf('bid') },
  };
}

/** "Registration closes" for "2026 licensing round: registration closes". */
function nameOf({ title }: Event): string {
  const name = title.slice(title.indexOf(': ') + 1).trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
