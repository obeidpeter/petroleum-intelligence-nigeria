// The question as one line of text that patterns can be written for. Words of time get a short form
// of their own, in capital letters, and everything else stays a word:
//
//   M6x1  Q7x3  H1x6   some months of a year: its first month and how many. June, Q3, the first half
//   Y2026              a year
//   N3  O1             "three" and "3", "first" and "1st"
//   month, year, ...   units, always in the singular
//
// Between two words stands what separates them: a space, "," for a part of a sentence, ";" for a
// sentence, "-" and "/".
import { monthNames } from '../../../shared/periods.ts';
import type { Context, PeriodValue, Question, Token } from '../../contract.ts';
import { mayMatch } from '../../lexicon/anchors.ts';
import { measureWords } from '../../lexicon/names.ts';
import { attachedUnits } from '../../lexicon/synonyms.ts';
import { numberIn, placeIn } from '../numbers.ts';
import { figureWords } from '../../lexicon/words.ts';
import { countOf, type Months } from './months.ts';
import { hasWord } from '../span.ts';

/** What the rules make of words. */
export interface Meaning extends Months {
  value?: PeriodValue;
  /** "Last June": also before a June that the question names. */
  isLast?: boolean;
  /** "The whole of 2025" says more than "2025". */
  isWhole?: boolean;
  /**
   * So many months from another time in the question: "the month before". `size` is the length that
   * the other time must have, `length` the length of this one if it differs, as in "the previous
   * three months", and `alone` what it means when there is no other time.
   */
  by?: number;
  size?: number;
  alone?: Meaning;
  /** "Since June" and "June to August": the times, and the word before them. */
  of?: Item[];
  opener?: string | undefined;
  /** "June to date" and "June onwards". */
  isOpen?: boolean;
}

/** A word, or a time that the rules have read. */
export interface Item extends Meaning {
  gap: string;
  text: string;
  /** The first token, and the one after the last. */
  start: number;
  end: number;
  /** Tokens elsewhere that say its year. */
  extra?: number[];
}

/** What the rules need to know besides the words. */
export interface Today {
  /** The month of today, and the last one that a question without a year can be about. */
  now: number;
  limit: number;
  isFigure: (word: string) => boolean;
  hasMeasure: boolean;
}

/** A pattern, and what its words mean. Without a result, they stay as they are. */
export type Rule = readonly [
  RegExp,
  (
    match: RegExpExecArray,
    today: Today,
    /** Those of the match, and those of the whole line. */
    items: readonly Item[],
    line: readonly Item[],
  ) => string | (Meaning & { text: string }) | undefined,
];

/** Puts one item in the place of the words that each match of the rule covers. */
export function rewrite(
  items: readonly Item[],
  [pattern, make]: Rule,
  today: Today,
): readonly Item[] {
  const line = items.map(({ gap, text }) => gap + text).join('');
  const matches = mayMatch(pattern, line) ? [...line.matchAll(pattern)] : [];
  if (!matches.length) return items;
  let length = 0;
  const edges = new Map<number, number>();
  for (const [index, { gap, text }] of items.entries()) {
    edges.set((length += gap.length), index);
    edges.set((length += text.length), index + 1);
  }
  const result = [...items];
  for (const match of matches) {
    // A match has to start and end with whole items.
    const start = edges.get(match.index);
    const end = edges.get(match.index + match[0].length);
    if (start === undefined || !end) continue;
    const own = items.slice(start, end) as [Item, ...Item[]];
    const made = make(match, today, own, items);
    if (!made) continue;
    for (let index = start; index < end; index++) delete result[index];
    result[start] = {
      gap: own[0].gap,
      start: own[0].start,
      end: (own.at(-1) as Item).end,
      ...(typeof made === 'string' ? { text: made } : made),
    };
  }
  return result.filter(Boolean);
}

// ---------- From words to the line ----------

/** Months are known by name, by the first three letters, and by "sept". */
function monthOf(word: string): string | undefined {
  const index = monthNames.findIndex(
    (name) =>
      name.toLowerCase().startsWith(word) &&
      (/^(...|sept)$/.test(word) || word.length === name.length),
  );
  return index < 0 ? undefined : partOf(1, index + 1);
}

/** A number before one of these is an amount: "2000 barrels" is no year, "June 5 rigs" no day. */
const isUnit = (word = '') =>
  !/^(day|week|month|quarter|year)/.test(word) &&
  (attachedUnits.has(word) ||
    /^(barrel|bbl|lit|tonne|dollar|\w+illion|thousand|\w*watt|\w*scf|people|jobs|wells|rigs|blocks|companies|times)/.test(
      word,
    ));
/** "June 2026 kbpd", "exports in 2025 barrels", "2021 percent": the unit stands after the year. */
export const isYearAt = (tokens: readonly Token[], at: number): boolean => {
  const [before = '', , after] = [-1, 0, 1].map((step) => tokens[at + step]?.text);
  return (
    /^(19|20)\d\d$/.test(tokens[at]?.surface ?? '') &&
    (monthOf(before) !== undefined || /^(in|since|during)$/.test(before) || after === 'percent')
  );
};
/** And after one of these: "₦2025", "OML 118", "PIA 2021". */
const beforeAmounts = /^(naira|[op][mp]l|block|section|number|no|act|pia|law)$/;
function textOf(tokens: readonly Token[], at: number): string {
  const { text, surface, gap: sign } = tokens[at] as Token;
  const next = tokens[at + 1];
  const before = tokens[at - 1]?.text ?? '';
  // "May 2026, barrels a day" is a year.
  const after = next?.gap.includes(',') ? undefined : next?.text;
  // "May" and "march" are verbs as well, see rules.ts.
  if (/^(may|march)$/.test(text)) return text;
  const month = monthOf(text);
  if (month) return month;
  if (/^(19|20)\d\d$/.test(text)) {
    const isYear = isYearAt(tokens, at);
    // "Oil above 2000" is most likely an amount, and no figure here is as old as that year.
    if (text === '2000' && !isYear) return isUnit(after) ? text : 'Y1900';
    const isOther = surface.includes(',') || beforeAmounts.test(before);
    return isOther || (isUnit(after) && !isYear) ? text : `Y${text}`;
  }
  if (/^\d\d$/.test(text) && sign.endsWith("'")) return `Y20${text}`;
  const isCount = /^\d{1,3}$/.test(text) && !isUnit(after);
  const count = isCount ? Number(text) : numberIn({ text });
  if (count) return `N${count}`;
  const place = placeIn({ text });
  if (place) return `O${place}`;

  // Written as one word: "nov26", "q2", "2q26", "2026h1", "fy2025".
  const [, early, name = '', late] =
    /^(20\d\d)?([a-z]+\d?|\d[a-z])((?:20)?\d\d)?$/.exec(text) ?? [];
  const digits = (early ?? late)?.slice(-2);
  const own = /^(q[1-4]|[1-4]q|h[12]|[12]h)$/.test(name)
    ? partOf(name.includes('q') ? 3 : 6, Number(/\d/.exec(name)?.[0]))
    : monthOf(name);
  if (own) return digits ? `${own} Y20${digits}` : own;
  if (name === 'fy' && digits) return `Y20${digits}`;
  return text.replace(/^(day|week(end)?|month|quarter|year|decade)s$/, '$1');
}

/** The third quarter: `partOf(3, 3)`. */
export const partOf = (size: number, place: number) =>
  `${{ 1: 'M', 3: 'Q', 6: 'H' }[size]}${place * size - size + 1}x${size}`;

export function readLine({ tokens }: Question, { lexicon, now }: Context): [Item[], Today] {
  const items: Item[] = [];
  for (const [at, { text, gap: raw }] of tokens.entries()) {
    const last = items.at(-1);
    // The full stop of "Nov. 2026" ends no sentence.
    const isShort = /^M/.test(last?.text ?? '') && (raw[1] || /^\d/.test(text));
    const sign = isShort ? raw.replace('.', '') : raw;
    // "2025's output".
    if (last && text === 's' && sign === "'") {
      last.end++;
      continue;
    }
    const gap = /[.;?!]/.test(sign)
      ? ';'
      : /[,:()]/.test(sign)
        ? ','
        : /^[-/]$/.test(sign)
          ? sign
          : ' ';
    items.push({ gap: last ? gap : '', text: textOf(tokens, at), start: at, end: at + 1 });
  }
  const month = countOf(now.slice(0, 7));
  // "Is the December figure out yet?" is about the month that is not over, not one a year back.
  const isAwaited = hasWord(tokens, /^(yet|still|unpublished|unreleased|awaited|pending)$/);
  const measures = measureWords(lexicon);
  return [
    items,
    {
      now: month,
      limit: isAwaited ? month : month - 1,
      isFigure: (word) => measures.has(word) || figureWords.has(word),
      hasMeasure: tokens.some(({ text }) => measures.has(text)),
    },
  ];
}
