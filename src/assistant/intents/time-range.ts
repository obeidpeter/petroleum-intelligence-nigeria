// A stretch of days that a question about deadlines names: "today", "next week", "between January
// and March", "before the end of the year", "in the next 14 days". A week starts on Monday.
import { addDays } from '../../shared/freshness.ts';
import { formatDate } from '../../shared/format.ts';
import { addMonths, daysInMonth, formatPeriod } from '../../shared/periods.ts';
import type { TaggedQuestion } from '../contract.ts';
import { timesNamed, type AskedTime } from './dates.ts';

export interface TimeRange extends AskedTime {
  /** "31 December 2026", "January to March 2027", for a title: "In the calendar for …". */
  label: string;
}

const lastDay = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
const quarterNames = ['first', 'second', 'third', 'fourth'];

export function rangeAsked(q: TaggedQuestion, now: string): TimeRange | undefined {
  const { tokens } = q;
  /** The words of a pattern that stands in the question, by index. */
  const find = (pattern: RegExp) => {
    let text = '';
    const starts = tokens.map((token) => {
      const start = text.length;
      text += `${token.text} `;
      return start;
    });
    const match = pattern.exec(text);
    return (
      match && {
        parts: match,
        words: starts.flatMap((start, at) =>
          start >= match.index && start < match.index + match[0].length ? [at] : [],
        ),
      }
    );
  };
  const between = (from: string, to: string, words: number[], label?: string): TimeRange => ({
    from,
    to,
    words,
    label: label ?? (from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`),
  });
  const month = now.slice(0, 7);
  const year = now.slice(0, 4);

  const near = find(/\b(today|tomorrow|yesterday)\b/);
  if (near) {
    const day = addDays(now, { today: 0, tomorrow: 1, yesterday: -1 }[near.parts[1]!] ?? 0);
    return { ...between(day, day, near.words), isDay: true };
  }
  const week = find(/\b(this|next|last|coming) week\b/);
  if (week) {
    const monday = addDays(now, -((new Date(now).getUTCDay() + 6) % 7));
    const from = addDays(monday, { next: 7, coming: 7, last: -7 }[week.parts[1]!] ?? 0);
    return between(from, addDays(from, 6), week.words);
  }
  const ahead = find(
    /\b(?:in|within|for|over)? ?(?:the )?(?:next|coming) (\w+) (day|week|month)s\b/,
  );
  const count = ahead && tokens[ahead.words.at(-2)!]?.number;
  if (ahead && count && count <= 366) {
    const to =
      ahead.parts[2] === 'month'
        ? `${addMonths(month, count)}${now.slice(7, 8)}${String(Math.min(Number(now.slice(8)), daysInMonth(addMonths(month, count)))).padStart(2, '0')}`
        : addDays(now, count * (ahead.parts[2] === 'week' ? 7 : 1));
    return between(now, to, ahead.words);
  }
  const quarter = find(
    /\b(this|next|last|first|second|third|fourth|q[1-4]) quarter(?: of)?(?: (20\d\d))?|\bq[1-4] (20\d\d)\b/,
  );
  if (quarter) {
    const [, name = quarter.parts[0]!.slice(0, 2), of = quarter.parts[3]] = quarter.parts;
    const own = Math.floor((Number(month.slice(5)) - 1) / 3);
    const at = /^q/.test(name) ? Number(name[1]) - 1 : quarterNames.indexOf(name);
    const start =
      at >= 0
        ? `${of ?? (at < own ? Number(year) + 1 : year)}-${String(at * 3 + 1).padStart(2, '0')}`
        : addMonths(
            `${year}-${String(own * 3 + 1).padStart(2, '0')}`,
            { next: 3, last: -3 }[name] ?? 0,
          );
    const end = addMonths(start, 2);
    return between(
      `${start}-01`,
      lastDay(end),
      quarter.words,
      `${formatPeriod(start)} to ${formatPeriod(end)}`,
    );
  }
  const ending = find(
    /\b(?:before|by|until|till) (?:the )?end of (?:the |this )?(week|month|year)\b/,
  );
  if (ending) {
    const to =
      ending.parts[1] === 'year'
        ? `${year}-12-31`
        : ending.parts[1] === 'month'
          ? lastDay(month)
          : addDays(now, (7 - new Date(now).getUTCDay()) % 7);
    return between(now, to, ending.words);
  }
  const past = find(/\blast month\b/);
  if (past) {
    const own = addMonths(month, -1);
    return between(`${own}-01`, lastDay(own), past.words, formatPeriod(own));
  }

  const [first, second] = timesNamed(q, now);
  if (first && second) {
    const joined = find(/\b(between|from) .* (and|to|until|till) |\b(to|until|till|through|thru) /);
    if (!joined) return undefined;
    // "Between January and March 2027": the year is said once.
    const from =
      first.isGuess && !second.isGuess
        ? `${Number(second.from.slice(0, 4)) - (first.from.slice(5) > second.from.slice(5) ? 1 : 0)}${first.from.slice(4)}`
        : first.from;
    const label =
      first.isDay || second.isDay
        ? undefined
        : `${formatPeriod(from.slice(0, 7))} to ${formatPeriod(second.from.slice(0, 7))}`;
    return second.to < from
      ? undefined
      : between(from, second.to, [...joined.words, ...first.words, ...second.words], label);
  }
  if (first) {
    const until = find(/\b(by|until|till|before) (?:the )?\d/);
    if (first.isDay && until && first.from >= now)
      return between(now, until.parts[1] === 'before' ? addDays(first.from, -1) : first.from, [
        ...until.words,
        ...first.words,
      ]);
    return {
      ...first,
      label: first.isDay ? formatDate(first.from) : formatPeriod(first.from.slice(0, 7)),
    };
  }
  const whole = find(/\b(?:this|next|last) year\b|\b(?:in|during|for|of) (20\d\d)\b/);
  if (!whole) return undefined;
  const own =
    whole.parts[1] ??
    String(Number(year) + (/next/.test(whole.parts[0]) ? 1 : /last/.test(whole.parts[0]) ? -1 : 0));
  return between(`${own}-01-01`, `${own}-12-31`, whole.words, own);
}
