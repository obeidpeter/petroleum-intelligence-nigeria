// What a question about the calendar asks for: a day, a month, or whatever comes next.
import type { TaggedQuestion } from '../contract.ts';
import { addDays } from '../../shared/freshness.ts';
import { addMonths, daysInMonth, monthNames } from '../../shared/periods.ts';

export interface AskedTime {
  from: string;
  to: string;
  /** Set for a single day. */
  isDay?: true;
  /** The question names no year, so this is the next one of that name. */
  isGuess?: true;
  /** The words that say it, by index. */
  words: number[];
}

/** "The return for 2026", "the 2026 annual return", which is sent in the year after it. */
export const yearOfReturn = (words: string): string | undefined =>
  /\b(?:for|of|on|about|covering) (?:the )?(?:year )?(20\d\d)\b/.exec(words)?.[1] ??
  /\b(20\d\d) (?:annual|yearly)\b/.exec(words)?.[1];

export const anyMonth = monthNames.join('|');
export const dayInText = new RegExp(`\\b\\d{1,2} (${anyMonth})\\b`);
const padded = (number: number) => String(number).padStart(2, '0');

/** A deadline lies ahead, so "31 March" is the next one and not the last one. */
const nextOf = (month: number, now: string): string => {
  const year = Number(now.slice(0, 4));
  return `${month < Number(now.slice(5, 7)) ? year + 1 : year}-${padded(month)}`;
};
const wholeMonth = (month: string) => ({
  from: `${month}-01`,
  to: `${month}-${padded(daysInMonth(month))}`,
});

/** Beside one of these, "may" and "march" are months: "in May", "5 May", "by the end of March". */
const besideMonth =
  /^(in|of|on|by|for|from|to|until|till|before|after|since|this|next|last|and|or|20\d\d|\d{1,2}(st|nd|rd|th)?)$/;

/** Every day and month that the question names, read as one that lies ahead. */
export function timesNamed({ tokens }: TaggedQuestion, now: string): AskedTime[] {
  const word = (index: number) => tokens[index]?.text ?? '';
  const used = new Set<number>();
  return tokens.flatMap(({ index, text }): AskedTime[] => {
    const next = word(index + 1);
    if (/^(this|next|last)$/.test(text) && next === 'month')
      return [
        {
          ...wholeMonth(addMonths(now.slice(0, 7), { this: 0, next: 1, last: -1 }[text] ?? 0)),
          words: [index, index + 1],
        },
      ];
    const name = monthNames.findIndex((name) => name.toLowerCase() === text);
    if (name < 0) return [];
    // "We may file it late."
    if (/^(may|march)$/.test(text) && ![word(index - 1), next].some((it) => besideMonth.test(it)))
      return [];
    const year = [index + 1, index + 2].find((at) => /^20\d\d$/.test(word(at)));
    const month = year === undefined ? nextOf(name + 1, now) : `${word(year)}-${padded(name + 1)}`;
    const day = [index - 1, index - 2, index + 1].find(
      (at) => dayOf(word(at)) && at !== year && !used.has(at),
    );
    const words = [index, year ?? [], day ?? []].flat();
    const guess = year === undefined ? { isGuess: true as const } : {};
    for (const at of words) used.add(at);
    if (day === undefined) return [{ ...wholeMonth(month), ...guess, words }];
    const number = dayOf(word(day))!;
    const date = `${month}-${padded(number)}`;
    return number > daysInMonth(month)
      ? []
      : [{ from: date, to: date, isDay: true, ...guess, words }];
  });
}

/** The first day or month that the question names. */
export function askedTime(q: TaggedQuestion, now: string): AskedTime | undefined {
  const { tokens } = q;
  const [first] = timesNamed(q, now);
  if (first) return first;
  // "On the 15th": of this month, or of the next one when it is over.
  const day = tokens.find(({ text }) => /^\d{1,2}(st|nd|rd|th)$/.test(text) && dayOf(text));
  if (!day) return undefined;
  const number = dayOf(day.text)!;
  const month = now.slice(0, 7);
  const date = `${number < Number(now.slice(8)) ? addMonths(month, 1) : month}-${padded(number)}`;
  return { from: date, to: date, isDay: true, words: [day.index] };
}

const dayOf = (text: string): number | undefined => {
  const day = Number(/^(\d{1,2})(st|nd|rd|th)?$/.exec(text)?.[1]);
  return day >= 1 && day <= 31 ? day : undefined;
};

/** The next 30 days, for "what is coming up". */
export const comingUp = (now: string): AskedTime => ({
  from: now,
  to: addDays(now, 30),
  words: [],
});
