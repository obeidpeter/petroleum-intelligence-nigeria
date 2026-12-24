// Writes a file for calendar programs in the form of RFC 5545. All entries take whole days, which
// have no time zone, so a date is the same day for a reader in Lagos and in London.

export interface CalendarEntry {
  /** Never changes, so that a program replaces an entry that it already has. */
  uid: string;
  /** The day on which the entry was last checked: YYYY-MM-DD. */
  stamp: string;
  /** The first and the last day. */
  from: string;
  to: string;
  /** How it comes round, as the value of an RRULE. */
  rule?: string | undefined;
  title: string;
  text: string;
  /** False when the day is only expected. */
  confirmed: boolean;
}

export const toCalendar = (name: string, entries: readonly CalendarEntry[]): string =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Petroleum Intelligence Nigeria//Calendar of dates//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    // Not in the standard, but the programs name the calendar after it.
    `X-WR-CALNAME:${escape(name)}`,
    ...entries.flatMap(toLines),
    'END:VCALENDAR',
  ]
    .map((line) => `${fold(line)}\r\n`)
    .join('');

const toLines = ({ uid, stamp, from, to, rule, title, text, confirmed }: CalendarEntry) => [
  'BEGIN:VEVENT',
  `UID:${escape(uid)}`,
  `DTSTAMP:${compact(stamp)}T000000Z`,
  `DTSTART;VALUE=DATE:${compact(from)}`,
  // The first day after the event.
  `DTEND;VALUE=DATE:${compact(dayAfter(to))}`,
  ...(rule ? [`RRULE:${rule}`] : []),
  `SUMMARY:${escape(title)}`,
  `DESCRIPTION:${escape(text)}`,
  `STATUS:${confirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
  // A date to remember does not make the reader busy for the whole day.
  'TRANSP:TRANSPARENT',
  'END:VEVENT',
];

const compact = (date: string) => date.replaceAll('-', '');

function dayAfter(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** The most bytes that a line may have, without its end. */
const longest = 75;

/** Breaks a long line. Each further one starts with a space, and no letter is cut in two. */
function fold(line: string): string {
  let folded = '';
  let length = 0;
  for (const sign of line) {
    const size = Buffer.byteLength(sign);
    if (length + size > longest) {
      folded += '\r\n ';
      length = 1;
    }
    folded += sign;
    length += size;
  }
  return folded;
}
