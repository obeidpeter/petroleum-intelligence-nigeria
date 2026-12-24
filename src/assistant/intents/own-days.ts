// What a day of the visitor means for a deadline. "Issued on 5 August" is no day to send something:
// it is the start of a licence. "The return for November" is about a month that is over, and "filed
// on 16 December" says when it was sent.
import { nextDates } from '../../shared/calendar.ts';
import { addDays } from '../../shared/freshness.ts';
import { daysBetween } from '../../shared/format.ts';
import { formatDate, formatCount } from '../../shared/format.ts';
import { addMonths, daysInMonth, formatPeriod, monthsBetween } from '../../shared/periods.ts';
import type { Entity } from '../../shared/types.ts';
import type { TaggedQuestion } from '../contract.ts';
import { wordsOf } from '../taggers/span.ts';
import { anyMonth, yearOfReturn, timesNamed, type AskedTime } from './dates.ts';

/** The words that say what the day is. */
export const saysOwnDay = (text: string): boolean =>
  [issued, formed, sent].some((it) => it.test(text)) ||
  /^(first|new|newly|operating|operation|has|not|gone|out|yet|too|about|dates)$/.test(text);

/** What follows from a day of the visitor. */
export interface OwnDay {
  /** After the name of the event, in the first line of the reply: " for 2027", "due by 1 May". */
  scope?: string;
  line?: string;
  /** Or the whole first line. */
  title?: string;
  text: string;
  /** Too late, or in time. Undefined when nothing has to be sent by a day. */
  isLate?: boolean;
}

const monthName = anyMonth.toLowerCase();
const issued =
  /\b(issued|granted|dated|dates (from|back)|got|obtained|received|renewed|gave|given|approved|collected)\b/;
const formed = /\b(incorporated|registered|formed|founded|established|set up)\b/;
const sent = /\b(filed|sent|paid|submitted|made|gave|handed|reported|delivered|did)\b/;
/** The return, the levy or the sales of a month. */
const isForMonth = new RegExp(
  `\\b(for|of|about|covering) (the )?(month of )?(${monthName})\\b|\\b(${monthName}) (20\\d\\d )?(sales?|production|royalt|returns?|lev|logs?|report|payment)`,
);
/** A yearly report on the year that is over. */
const onYearBefore =
  /\byear before\b|of each calendar year|after each calendar year|end of the accounting period|ends on 31 December/;

const ago = (days: number) => (days === 1 ? 'yesterday' : `${days} days ago`);
/** "Due by 14 December 2026, 9 days ago", "due by 14 January 2027, in 22 days". */
export const dueText = (day: string, now: string, word = 'by'): string => {
  const left = daysBetween(now, day);
  return left < 0
    ? `${word} ${formatDate(day)}, ${ago(-left)}`
    : `${word} ${formatDate(day)}, ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`}`;
};

/** The same day so many months later, or the last one of a shorter month. */
export const monthsAfter = (date: string, count: number): string => {
  const month = addMonths(date.slice(0, 7), count);
  return `${month}-${String(Math.min(Number(date.slice(8)), daysInMonth(month))).padStart(2, '0')}`;
};

/** Undefined when the question names no day, or one that says when something is to be sent. */
export function ownDay(event: Entity.Event, q: TaggedQuestion, now: string): OwnDay | undefined {
  const words = wordsOf(q);
  const times = timesNamed(q, now);
  const { rule = '', text } = event;
  const [first] = times;

  // ---------- A new company
  const [, months] = /newly incorporated company has (\d+) months/.exec(text) ?? [];
  if (months && first && formed.test(words)) {
    const day = lastPast(first, now);
    const due = monthsAfter(day.to, Number(months));
    return {
      line: `due by ${formatDate(due)} for a company formed ${sayTime(day)}`,
      text: `Due ${dueText(due, now)}. A newly incorporated company has ${months} months from the ${day.isDay ? `day it was formed, ${formatDate(day.from)}` : `day it was formed. This is counted from the last day of ${formatPeriod(day.from.slice(0, 7))}`}.`,
    };
  }

  // ---------- A licence that has been issued
  if (/before the licence ends/.test(rule) && first && issued.test(words) && !isLease.test(words)) {
    const day = lastPast(first, now);
    const isPermit = /\bpermits?\b/.test(words) && !/\blicen[cs]es?\b/.test(words);
    const start = day.from;
    const end = isPermit ? monthsAfter(start, 12) : `${start.slice(0, 4)}-12-31`;
    const due = addDays(end, -30);
    const by = `apply to renew ${dueText(due, now)}`;
    const isTooShort = due < start;
    return {
      title: `A ${isPermit ? 'service permit' : 'licence'} issued ${sayTime(day)} ends ${isPermit && !day.isDay ? 'a year later' : `on ${formatDate(end)}`}${isTooShort ? '' : `. Apply to renew by ${formatDate(due)}`}`,
      text: isPermit
        ? `A service permit ends one year after its date of issue${day.isDay ? `, on ${formatDate(end)}` : ''}. ${day.isDay ? `At least 30 days before that means: ${by}.` : 'The application to renew is due at least 30 days before.'}`
        : `It ends on ${formatDate(end)}, the last day of the year of issue, unless the licence says otherwise. ${isTooShort ? `The day to apply for renewal, ${formatDate(due)}, lies before the day of issue, so ask NMDPRA what applies.` : `At least 30 days before that means: ${by}.`}`,
    };
  }

  // ---------- The month, or the year, that a return is for
  const done = times.find((time) => time.isDay && sent.test(words));
  const about = isForMonth.test(words)
    ? times.find((time) => time !== done && !time.isDay)
    : undefined;
  const year = yearOfReturn(words);
  if (about) {
    const month = monthMeant(about, done?.from ?? now, words);
    const days = daysFor(event, month);
    if (!days.length) return undefined;
    const [due = '', other] = days;
    if (other)
      return {
        scope: ` for ${formatPeriod(month)}`,
        line: `due by ${formatDate(due)} or ${formatDate(other)}`,
        text: `The rule names the 30th of each month, and not the month that the report is about. For ${formatPeriod(month)} that is ${formatDate(due)} or, after the month is over, ${formatDate(other)}.`,
      };
    return judged(due, done, now, formatPeriod(month));
  }
  if (year && !times.length && onYearBefore.test(`${rule} ${text}`)) {
    const [next] = nextDates(event, `${Number(year) + 1}-01-01`);
    return next && judged(next.lastSafeDay, undefined, now, year);
  }
  return undefined;
}

const isLease = /\b(lease|prospecting|exploration|mining)\b/;

function judged(due: string, done: AskedTime | undefined, now: string, scope: string): OwnDay {
  const line = { scope: ` for ${scope}`, line: `due by ${formatDate(due)}` };
  if (!done) return { ...line, text: `Due ${dueText(due, now)}, for ${scope}.`, isLate: due < now };
  const late = daysBetween(due, done.from);
  return {
    ...line,
    text: `For ${scope} it was due by ${formatDate(due)}. ${formatDate(done.from)} is ${late > 0 ? `${formatCount(late, 'day')} late` : 'in time'}.`,
    isLate: late > 0,
  };
}

/** A month without a year is the last one before a day, unless it lies nearer ahead. */
function monthMeant(time: AskedTime, before: string, words: string): string {
  const month = time.from.slice(0, 7);
  if (!time.isGuess) return month;
  const own = before.slice(0, 7);
  let last = month;
  while (last > own) last = addMonths(last, -12);
  const isAhead =
    monthsBetween(last, own) > 6 &&
    !/\b(was|were|did|late|has not|have not|filed|paid)\b/.test(words);
  return isAhead ? addMonths(last, 12) : last;
}

/** The deadlines for a return about a month. */
function daysFor(event: Entity.Event, month: string): string[] {
  const { rule = '', monthly, yearly } = event;
  const dayIn = (own: string) =>
    `${own}-${String(Math.min(monthly?.day ?? 1, daysInMonth(own))).padStart(2, '0')}`;
  if (monthly && /following month|after the sale|end of each/.test(rule))
    return [dayIn(addMonths(month, 1))];
  if (monthly && /^By the \d+th of each month$/.test(rule))
    return [dayIn(month), dayIn(addMonths(month, 1))];
  // The accounting period has the month in it.
  const [next] =
    yearly && onYearBefore.test(rule)
      ? nextDates(event, `${Number(month.slice(0, 4)) + 1}-01-01`)
      : [];
  return next ? [next.lastSafeDay] : [];
}

const sayTime = ({ from, isDay }: AskedTime) =>
  isDay ? `on ${formatDate(from)}` : `in ${formatPeriod(from.slice(0, 7))}`;

/** Something that has happened did so before today. */
function lastPast(time: AskedTime, now: string): AskedTime {
  if (!time.isGuess || time.from <= now) return time;
  return { ...time, from: monthsAfter(time.from, -12), to: monthsAfter(time.to, -12) };
}
