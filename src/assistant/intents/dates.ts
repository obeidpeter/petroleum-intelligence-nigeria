// What a question about the calendar asks for: a day, a month, or whatever comes next.
import type { TaggedQuestion } from '../contract.ts';
import { addDays } from '../../shared/calendar.ts';
import { addMonths, daysInMonth, monthNames } from '../../shared/periods.ts';

export interface AskedTime {
  from: string;
  to: string;
  /** Set for a single day. */
  isDay?: true;
  /** The words that say it, by index. */
  words: number[];
}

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

/** The day or the month that the question names, read as one that lies ahead. */
export function askedTime({ tokens }: TaggedQuestion, now: string): AskedTime | undefined {
  const word = (index: number) => tokens[index]?.text ?? '';
  for (const { index, text } of tokens) {
    const next = word(index + 1);
    if (/^(this|next)$/.test(text) && next === 'month')
      return {
        ...wholeMonth(addMonths(now.slice(0, 7), text === 'next' ? 1 : 0)),
        words: [index, index + 1],
      };
    const name = monthNames.findIndex((name) => name.toLowerCase() === text);
    if (name >= 0) {
      const year = [index + 1, index + 2].find((at) => /^20\d\d$/.test(word(at)));
      const month =
        year === undefined ? nextOf(name + 1, now) : `${word(year)}-${padded(name + 1)}`;
      const day = [index - 1, index - 2, index + 1].find((at) => dayOf(word(at)) && at !== year);
      const words = [index, year ?? [], day ?? []].flat();
      if (day === undefined) return { ...wholeMonth(month), words };
      const number = dayOf(word(day))!;
      if (number > daysInMonth(month)) return undefined;
      const date = `${month}-${padded(number)}`;
      return { from: date, to: date, isDay: true, words };
    }
  }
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
