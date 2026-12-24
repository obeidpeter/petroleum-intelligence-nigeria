// Which year a month belongs to when the year stands elsewhere, or nowhere. In this order:
//
// 1. A year with only ordinary words between: "In 2025, what was oil production in June?".
// 2. The next month with a year, or else the one before: "June and July 2025".
// 3. The latest year in which all of them are over: "October, November and December".
//
// Months that follow each other may cross the end of a year: "November, December and January".
import { range } from '../span.ts';
import type { Item, Today } from './line.ts';
import { lastOf, unread } from './months.ts';
import { comparing, joint } from './rules.ts';

/** One time, or two with a word before them. */
export type Time = Item & { of: Item[] };
/** The words between two tokens, with what separates them and without "the". */
export type Between = (start: number, end?: number) => string;

// Patterns for the words between two times.
const isJoined = RegExp(`;|compar|^[ ,-]+${joint} | ${joint}( (in|for|of|average|total))* $`);
const isList = /^[ ,-]+((and|or|then|in) )*$/;
const leftOut =
  /[ ,-](exclud\w+|except|without|minus|less|but|not|besides|barring|other than|leaving out|exception of) /;
/** "In June as a percentage of 2025": the month is in that year, which is also a time itself. */
const isShare = /\b(share|proportion|fraction|percent\w*) of /;
const isRepeating = RegExp(`^(,|[ ,]+((${joint}|${comparing}|from) )+)$`);

/** "The 2025 average", "the 2025 monthly mean". */
const averaged = /^[ -]((annual|yearly|monthly|daily) )?(average|avg|mean)\b/;

const isUndated = (item?: Item): item is Item & { first: number } => item?.text === 'P';
const dayIn = (item: Item & { first: number }, year: number) => {
  item.first += year;
  item.text = 'D';
};

const lose = (item: Item) => Object.assign(item, { text: 'X', value: unread });

/** Fills in every year. Returns the times that are left, without the years that others took. */
export function settleYears(times: readonly Time[], between: Between, { limit }: Today): Time[] {
  const items = times.flatMap(({ of }) => of);
  const ownerOf = (item?: Item) => times.find(({ of }) => of.includes(item as Item));
  const words = (a?: Item, b?: Item) => (a && b ? between(a.end, b.start) : ';');
  const isLoneYear = (item?: Item): item is Item & { first: number } => {
    const { opener = 'from', isOpen, of } = ownerOf(item) ?? {};
    const isFree = item?.text === 'W' && !item.isWhole && of?.length === 1 && !isOpen;
    return isFree && /^(from|during|thru)$/.test(opener);
  };

  const taken = new Set<Item>();
  for (const [index, year] of items.entries()) {
    if (year.text !== 'W') continue;
    const [previous, next] = [items[index - 1], items[index + 1]];
    const [before, after] = [words(previous, year), words(year, next)];
    const isLone = isLoneYear(year);
    if (isUndated(previous) && isShare.test(before)) {
      dayIn(previous, year.first as number);
      continue;
    }
    const isBehind = isUndated(previous) && !isJoined.test(before);
    // "2025 without June and July": a year that keeps its own meaning. So does the one in "what
    // share of the gas of 2025 was flared in June".
    const isWhole = isShare.test(between(0, year.start)) && /[a-z]{4}/.test(after);
    const keeps = !isBehind && (leftOut.test(after) || isWhole);
    const month = isBehind ? previous : next;
    if (!isUndated(month) || !(keeps || (isLone && (isBehind || !isJoined.test(after))))) continue;
    dayIn(month, year.first as number);
    if (keeps) continue;
    const { start, end } = ownerOf(year) as Time;
    month.extra = range(start, end);
    if (isBehind) month.end = end;
    taken.add(year);
    // "2025 and 2026 for June" are two Junes.
    if (isLoneYear(previous) && isList.test(before)) lose(previous);
  }

  const left = times.filter(({ of: [first] }) => !taken.has(first as Item));
  const months = left.flatMap(({ of }) => of).filter(({ text }) => /[PDT]/.test(text));
  /** 12 when `b` follows `a` over the end of a year. */
  const step = (a: Item, b: Item): number => {
    const [one, two] = [(a.first as number) % 12, (b.first as number) % 12];
    const gap = words(a, b);
    // "January compared with December" is the December before it.
    if (one === 0 && two === 11 && RegExp(comparing).test(gap)) return -12;
    const isRun = (lastOf(a) + 1) % 12 === two && isList.test(gap);
    return one > two && (isRun || ownerOf(a) === ownerOf(b)) ? 12 : 0;
  };
  const yearOf = ({ first = 0 }: Item) => first - (first % 12);
  let offset = 0;
  const offsets = new Map(
    months.map((b, index) => [b, (offset += index && step(months[index - 1] as Item, b))]),
  );
  const at = (item: Item) => offsets.get(item) as number;
  const known = months.filter((item) => !isUndated(item));
  const last = Math.max(...months.map((item) => lastOf(item) + at(item)));
  for (const [index, item] of months.entries()) {
    if (!isUndated(item)) continue;
    // The next one with a year, or else the one before.
    const other = known.find((one) => months.indexOf(one) > index) ?? known.at(-1);
    const year = other ? yearOf(other) - at(other) : 12 * Math.floor((limit - last) / 12);
    const isLate = other && lastOf(other) <= limit && year + at(item) + lastOf(item) > limit;
    dayIn(item, year + at(item) - (isLate ? 12 : 0));
  }
  for (const item of months)
    if (item.isLast && months.some((other) => other !== item && other.first === item.first))
      (item.first as number) -= 12;

  // "June 2025 and 2026" are two Junes, and "higher in June than the 2025 average" is about a year.
  // After a list, it could be either.
  for (const [index, time] of left.entries()) {
    const [year] = time.of;
    const before = left[index - 1];
    const month = before?.of.at(-1);
    if (!isLoneYear(year) || !before || month?.text !== 'D') continue;
    const gap = words(month, year);
    const isAverage = RegExp(comparing).test(gap) && averaged.test(between(year.end));
    if (!isRepeating.test(gap) || isAverage) continue;
    const own = month.first as number;
    const { start, end } = year;
    const by = year.first - yearOf(month);
    if (left.slice(0, index).some(({ of }) => ((of.at(-1)?.first ?? own) - own) % 12)) lose(year);
    else
      time.of = before.of.map((item) => ({
        ...item,
        start,
        end,
        extra: [],
        first: (item.first as number) + by,
      }));
  }
  return left;
}
