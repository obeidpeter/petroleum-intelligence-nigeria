// Which time a question is about. Months are read as "June 2026" or "last month", in every usual
// spelling, and with everything that people say around them. What looks like time and cannot be
// read becomes an "unread" period, which stops an answer about figures.
//
//   line.ts     writes the question as one line, in which every word of time has a short form
//   rules.ts    says what the words mean, as patterns for that line
//   years.ts    finds the year of a month that has none next to it
//   months.ts   says what the engine calls the months
//   this file   puts them together
//
// What each phrase means is listed in tests/unit/assistant/taggers/periods.phrases.ts.
import { monthNames } from '../../../shared/periods.ts';
import type { PeriodValue, Tagger } from '../../contract.ts';
import { range, spanOf } from '../span.ts';
import { readLine, rewrite, type Item, type Meaning, type Today } from './line.ts';
import { lastOf, nameMonths, sideOf, spanBetween, unread, type Months } from './months.ts';
import { comparing, rules } from './rules.ts';
import { settleYears, type Between, type Time } from './years.ts';

export default {
  // Those that no other list has.
  words: [...monthNames, 'onwards', 'between', 'preceding', 'corresponding'],

  tag(q, ctx) {
    const [items, today] = readLine(q, ctx);
    const line = rules.reduce<readonly Item[]>((left, rule) => rewrite(left, rule, today), items);
    const between: Between = (start, end = Infinity) =>
      line
        .filter((item) => item.start >= start && item.start <= end)
        .map((item) => item.gap + (item.start < end ? item.text : ''))
        .join('')
        .replace(/ the(?= )/g, '');
    const times = line
      .filter(({ text }) => /^[A-DF-Z]$/.test(text))
      .map((item): Time => ({ ...item, of: item.of ?? [item] }));
    return readingsOf(times, between, today).map(({ tokens, value }) =>
      spanOf(q, 'period', tokens, value),
    );
  },
} satisfies Tagger;

// ---------- From times to months ----------

/** To see whether two values are the same. */
const textOf = (value: PeriodValue) => JSON.stringify({ ...value, relative: 0 });

interface Reading {
  tokens: number[];
  value: PeriodValue;
}

function readingsOf(all: readonly Time[], between: Between, today: Today): Reading[] {
  const times = settleYears(all, between, today);
  const result: Reading[] = [];
  for (const [index, time] of times.entries()) {
    const { start, end, opener, of } = time;
    const [first] = of as [Item];
    const value = valueAt(times, index, between);
    // "The two quarters" are the times before it, or the months of the last one.
    const before = times[index - 1]?.of;
    const months = before && lastOf(before.at(-1) as Item) + 1 - (before[0]?.first ?? 0);
    const { by = 0, size = 1 } = first;
    const isBack = first.text === 'B' && !!months && [0, index, months / size].includes(by);
    // "The figures from June": the word before says nothing about when.
    const isOutside = opener === 'from' && /^(month|before-latest)$/.test(value.form);
    const tokens = [
      ...range(isOutside ? first.start : start, end),
      ...of.flatMap(({ extra = [] }) => extra),
    ];
    // "Last month, November" is said twice.
    const last = isBack
      ? result.at(-1)
      : result.find((other) => textOf(other.value) === textOf(value));
    if (last) last.tokens.push(...tokens);
    else result.push({ tokens, value });
  }
  return result;
}

/** The words that open a time at one end. */
const onSides = /^(since|after|until|before)$/;
const endOf = (first: Item, end: Item) => (end.text === 'S' ? shiftFrom(first, end) : end);

function valueAt(times: readonly Time[], index: number, between: Between): PeriodValue {
  const { start, opener = '', isOpen, of } = times[index] as Time;
  const [first, last] = of as [Item, Item?];
  const lost = of.find(({ text }) => text === 'X');
  if (lost) return lost.value as PeriodValue;
  if (first.value) return last || onSides.test(opener) ? unread : first.value;
  const before = between(0, start);
  if (first.text === 'S' && !last) return shifted(times, index, before + opener);
  if (first.first === undefined) return unread;
  if (last?.value) return sideOf(first, 'since');
  if (last) return spanBetween(first, endOf(first, last));
  // "The figures from June" are those of June, and in "is July up from June" June is compared.
  const isSource =
    / (figure|data|number|report)s? $/.test(before) ||
    (times.length > 1 && RegExp(` ${comparing} `).test(before));
  const side = isOpen || (opener === 'from' && !isSource) ? 'since' : opener;
  const own = nameMonths(first);
  if (side === 'thru' && own.form === 'span')
    return { ...own, because: `"Through" was read as the months of ${own.label} alone.` };
  if (!onSides.test(side)) return own;
  // "In 2026, after June" does not go on in 2027.
  return first.extra ? unread : sideOf(first, side);
}

/** So many months from another time. Nothing if their lengths do not fit: "June and the quarter before". */
function shiftFrom(anchor: Months, { by = 0, size, length, first }: Meaning): Months | undefined {
  const { first: own = 0, length: last = 1, name } = anchor;
  if (size && size < 12 && size !== last) return undefined;
  if (length) return { first: by < 0 ? own + by : own + last, length };
  return { first: first ? first + (own % 12) : own + by, length: last, name };
}

/** What is counted from the time before it, or else from the one after it. */
function shifted(times: readonly Time[], index: number, before: string): PeriodValue {
  const shift = times[index]?.of[0] as Item;
  const isAnchor = ({ of: [item] }: Time) => /[DWTVAX]/.test(item?.text ?? '');
  const anchor = times.slice(0, index).findLast(isAnchor) ?? times.slice(index + 1).find(isAnchor);
  const { by = 0, size = 1, length, first, alone } = shift;
  // "Is oil up from the month before?" is about the latest month and the one before it.
  const isCompared = / (than|from|against|versus|with|to|during|on)( in| for| of)* ?\w*$/.test(
    before,
  );
  if (anchor ? anchor.of[0]?.text === 'V' : isCompared)
    return by < 0 && size !== 3 && !length && !first
      ? { form: 'before-latest', months: -by }
      : unread;
  if (!anchor) return alone?.value ?? nameMonths(alone);
  const [from, to] = [anchor.of[0], anchor.of.at(-1)] as [Item, Item];
  if (from.first === undefined || to.first === undefined || anchor.isOpen) return unread;
  // From its first to its last month, when it has two ends.
  const months = from === to ? from : { first: from.first, length: lastOf(to) - from.first + 1 };
  return nameMonths(shiftFrom(months, shift));
}
