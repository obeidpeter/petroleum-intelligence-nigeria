// The exact path accounts for every word of a question. One that reaches the language model has
// words left over, and the model proposes a reading that leaves them out. A list of allowed words
// cannot say whether that is right. After "what did we", "record" asks for a figure. After "a", it
// asks whether the figure was the highest ever.
//
// So each of these words has to be explained. The question, without its names, must read like one
// example of the proposed request. A word may be added to the example only when the exact path used
// it, reads nothing in it, or reads in it the calculation that the model proposes.
import { account } from '../../assistant/account/index.ts';
import type { Context, PeriodValue, Span, Token } from '../../assistant/contract.ts';
import { figureWords } from '../../assistant/lexicon/words.ts';
import { readAndTag } from '../../assistant/pipeline.ts';
import { spansOf } from '../../assistant/taggers/span.ts';
import { isPeriod } from '../../shared/periods.ts';
import { examples, leadIns, tails } from './examples.gen.ts';
import { sentence, wordsOf } from './slots.ts';

/** Why the exact path could not use a word. */
export interface Why {
  obstacle: 'time' | 'operation' | 'question' | 'dimension' | 'unknown';
  /** The calculation that the exact path reads in the word, such as "mean". */
  operation?: string;
  /** "No" and "not". */
  negates?: true;
  /** Written as the owner of something: "Total's". Then it is a name, whatever else it may mean. */
  owns?: true;
}

/**
 * Says why a word of the question was left over. Nothing for a word that the exact path used, or
 * that changes nothing.
 */
export type Left = (word: string) => Why | undefined;

/** What the exact path could not use in a question. */
export interface LeftOver {
  /**
   * In a question about this figure. The dates are used, and the words in which the exact path
   * read the same figure. Words in which it read another one are left over.
   */
  figure: (measure: string) => Left;
  /** In a question about a record. No figure is used, so a name of one is left over as well. */
  record: Left;
  /**
   * "How much was crude oil", "how much gas is there": without a word such as "production", the
   * exact path reads a question about a price, or about what lies in the ground.
   */
  asksPrice: boolean;
  /**
   * Whether the exact path read another figure for certain in the words of this name. In "when was
   * crude oil highest", it reads the price in "crude oil". In "produce including condensate" and
   * "the share of gas sold locally", the name has a word that it did not read as part of its
   * figure, so the words that are left decide.
   */
  readsAnother: (measure: string, name: string) => boolean;
  /**
   * The first and the last month of every time that the exact path read. Nothing when one of them
   * is open or counts from today, such as "from March 2025" and "last month".
   */
  times: readonly (readonly [first: string, last: string])[] | undefined;
}

const ends = (value: PeriodValue): readonly [string, string] | undefined =>
  value.form === 'month' && !value.relative
    ? [value.month, value.month]
    : value.form === 'span' && isPeriod(value.from) && isPeriod(value.to)
      ? [value.from, value.to]
      : undefined;

/** Reads the question as the exact path does and keeps what it would have to leave out. */
export function leftOver(question: string, ctx: Context): LeftOver {
  const q = readAndTag(question, ctx);
  const typed = ({ surface }: Token) => wordsOf(surface);
  const asked = new Set(wordsOf(sentence(question)));
  const split = (uses: readonly Span[]) => {
    const { blocking } = account(q, { uses });
    const why = new Map<string, Why>();
    const stopped = new Set<Token>();
    for (const { tokens, obstacle } of blocking)
      for (const token of tokens) {
        stopped.add(token);
        const own = q.spans.filter((span) => !span.optional && span.tokens.includes(token.index));
        const operation = own.flatMap((span) =>
          span.type === 'operation' ? [span.value.name] : [],
        )[0];
        const owns = /[’']s$/i.test(token.surface) || undefined;
        const reason: Why = {
          obstacle,
          ...(operation ? { operation } : {}),
          ...(own.some((span) => span.type === 'polarity') ? { negates: true as const } : {}),
          ...(owns && { owns }),
        };
        // Twice in a question, a word may stand for two things. Then nothing is known about it.
        for (const word of typed(token)) {
          const before = why.get(word);
          why.set(
            word,
            before ? { obstacle: 'unknown', ...((before.owns ?? owns) && { owns: true }) } : reason,
          );
        }
      }
    const fine = new Set(q.tokens.filter((token) => !stopped.has(token)).flatMap(typed));
    // A word that the exact path does not have as its own is left over too.
    const left: Left = (word) =>
      why.get(word) ?? (fine.has(word) ? undefined : { obstacle: 'unknown' });
    return { blocking, left };
  };
  // "On record" and "ever" are every month to the exact path. That is no date that a question
  // names, so these words are left over as well.
  const times = spansOf(q, 'period').filter(
    ({ value }) => value.form !== 'unread' && value.form !== 'all',
  );
  const names = spansOf(q, 'measure');
  const read = times.map((span) => ends(span.value));
  const known = new Map<string, Left>();
  const record = split([]).left;
  // "What does the terminal handle and how much?" To the exact path, the second question may be
  // left out next to the first. In a question about a record, it asks for something more.
  const asks = new Set(
    spansOf(q, 'question').flatMap(({ tokens }) => tokens.flatMap((at) => typed(q.tokens[at]!))),
  );
  return {
    figure(measure) {
      let left = known.get(measure);
      if (!left) {
        const own = names.filter(
          ({ value }) => !value.partial && value.ids.length === 1 && value.ids[0] === measure,
        );
        left = split([...times, ...own]).left;
        known.set(measure, left);
      }
      return left;
    },
    record: (word) => record(word) ?? (asks.has(word) ? { obstacle: 'question' } : undefined),
    readsAnother(measure, name) {
      const words = wordsOf(name);
      return names.some(({ value, tokens }) => {
        if (value.partial || value.ids.length !== 1 || value.ids[0] === measure) return false;
        const read = new Set(tokens.flatMap((at) => typed(q.tokens[at]!)));
        // It put the question in other words first, or it read all the words of the name.
        return [...read].some((word) => !asked.has(word)) || words.every((word) => read.has(word));
      });
    },
    asksPrice: split([...times, ...names]).blocking.some(
      ({ span }) => span?.type === 'question' && span.value.word === 'how-much-is',
    ),
    times: read.every((item) => item !== undefined) ? read : undefined,
  };
}

const slot = /^(?:metric|period|facility|venture|entry|tariff)$/;

/** The requests about a figure. The others are about a record. */
const figures = new Set('point zero change percent high low mean sum chart file brief'.split(' '));

/** The calculation of the exact path that each request stands for. */
const calculation: Readonly<Record<string, string>> = {
  mean: 'mean',
  sum: 'sum',
  high: 'max',
  low: 'min',
  chart: 'trend',
};

function classes(lines: readonly string[]): Readonly<Record<string, string>> {
  return Object.fromEntries(
    lines.flatMap((line) => {
      const [first, ...rest] = line.split(' ') as [string, ...string[]];
      return rest.map((word) => [word, first]);
    }),
  );
}
/**
 * Words that the model learnt for a request without a new example: train.py swaps them when it
 * multiplies the examples (`alternatives`). And "is" asks nothing else than "was".
 */
const same = classes([
  'did do does',
  'was is are were',
  'have has had',
  'recorded reported shown published',
  'report table records',
  'figure level number value',
  'volume amount quantity',
  'we nigeria country nation',
  'tell show give',
  'change movement difference',
  'calculate compute',
  'company firm business',
  'operates runs manages',
  'official national',
  'definition meaning',
  'supplied delivered',
  'required needed',
  'charge cost fee',
  'permits approvals licences',
  'this that',
  'rented leased',
]);
/**
 * In a question about a figure, "average" may stand where an example has "mean". Not the other way
 * round: "what did flaring average" is no example for "what does flaring mean".
 */
const alsoInFigures: Readonly<Record<string, string>> = { average: 'mean' };
/**
 * One paragraph says who issues the service permits of every part of the industry. So these words
 * may stand for each other in a question about it: the reply is the same.
 */
const sameForIssuer = classes([
  'issues gives grants',
  'permit permits licence licences',
  'regulator body authority agency',
  'upstream midstream downstream',
  'contractors contractor suppliers providers work',
]);

/** Words without a meaning of their own before a name. train.py leaves "the" out or writes "our". */
const article = /^(?:the|our)$/;
/** An example may have one of these before a name, and the question another or none. */
const plain = /^(?:in|for|of|on|at|during|over|about|across|within|throughout|covering)$/;
/** Words that only say that a figure is in the records. */
const reporting = /^(?:recorded|listed)$/;

/**
 * Examples that may ask for something else here. Of exports and deliveries, "where did they end up"
 * asks for the destination. What a terminal can hold is its storage, and the record has what
 * passes through it in a day.
 */
const otherSense = new Set(['where did metric end up in period', 'what volume can facility hold']);

/**
 * Further wordings that were checked by hand: each asks for the same as the examples of its
 * request. They are not training data. A new one needs no new weights, only a test that the model
 * proposes this request for it.
 */
export const reviewed: Readonly<Record<string, string>> = {
  point:
    'what did metric come to in period|what does the record show for metric in period|what does your record show for metric in period|how many metric did the report show for period|how many did metric last in period|metric stood where in period|is metric for period on record',
  zero: 'any metric recorded for period',
  low: 'in which month of period did metric bottom out|when was metric at its minimum in period|from period to period when was metric at its minimum',
  sum: 'total up metric for period',
  chart: 'put metric for period on a graph|show how the metric moved through period in a chart',
  file: 'i want to download metric for period|send the metric data for period as a spreadsheet',
  capacity: 'what crude processing capacity does facility claim for its refinery',
  operator:
    'who is the operator behind facility|whose responsibility is facility|i need the name of the operator of facility',
  function: 'facility what is its role',
  precision: 'how exact is the map position of facility|can i trust the map marker for facility',
  startup: 'what is a sensible startup budget for venture',
  working:
    'how much working capital should i plan for a rented venture|what working capital should i set aside for venture',
  meaning: 'what counts as entry|in plain words what is entry',
  contrast: 'why is entry listed separately from entry',
  fee: 'what does the nmdpra fee schedule charge to tariff',
};

/** A polite start that is no example of its own: "can you work out" is "work out". */
const starts = leadIns + '|can you|could you|would you|will you';
/**
 * train.py also ends examples in "on the platform". Here that may be a platform at sea, and no
 * figure of the site is by platform.
 */
const finishes = tails
  .split('|')
  .filter((tail) => tail !== 'on the platform')
  .join('|');

interface Word {
  /** As it is compared. */
  word: string;
  /** As it was written: "work out" for "calculate". */
  typed: string;
  /** A word of an example that it may also stand for. */
  also?: string | undefined;
}
/** The words of an example, without its names. */
interface Taught {
  words: readonly string[];
  /** May be left out: "in" before a name. */
  optional: readonly boolean[];
}

/** The words of a wording as they are compared, with the names still in their places. */
function compared(text: string, task: string): Word[] {
  const own = task === 'issuer' ? sameForIssuer : {};
  const also = figures.has(task) ? alsoInFigures : {};
  const words = text.split(' ').filter(Boolean);
  const result: Word[] = [];
  for (let at = 0; at < words.length; at++) {
    const typed = words[at]!;
    if (typed === 'work' && words[at + 1] === 'out') {
      result.push({ word: 'calculate', typed: 'work out' });
      at++;
    } else if (!article.test(typed))
      result.push({ word: own[typed] ?? same[typed] ?? typed, typed, also: also[typed] });
  }
  return result;
}

const taught = new Map<string, Taught[]>();
/** The examples of a request and its reviewed wordings. */
function taughtFor(task: string): Taught[] {
  let found = taught.get(task);
  if (!found) {
    const forms = [...(examples[task] ?? '').split('|'), ...(reviewed[task] ?? '').split('|')];
    found = forms
      .filter((form) => form && !otherSense.has(form))
      .flatMap((form) => {
        const all = compared(form, task);
        // "Purpose of the terminal?" asks the same as "what is the purpose of the terminal".
        const opens = all[0]?.word === 'what' && all[1]?.word === 'was';
        return (opens ? [all, all.slice(2)] : [all]).map((own) => {
          const words: string[] = [];
          const optional: boolean[] = [];
          own.forEach(({ word, typed }, at) => {
            if (slot.test(typed)) return;
            words.push(word);
            optional.push(plain.test(word) && slot.test(own[at + 1]?.typed ?? ''));
          });
          return { words, optional };
        });
      });
    taught.set(task, found);
  }
  return found;
}

/** Whether the words of the question are those of the example, with nothing added that counts. */
function matches(asked: readonly Word[], free: readonly boolean[], example: Taught): boolean {
  const want = example.words;
  const memo = new Map<number, boolean>();
  const from = (i: number, j: number): boolean => {
    const key = i * 64 + j;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const result =
      (i === asked.length && j === want.length) ||
      (i < asked.length &&
        j < want.length &&
        (asked[i]!.word === want[j] || asked[i]!.also === want[j]) &&
        from(i + 1, j + 1)) ||
      (i < asked.length && free[i]! && from(i + 1, j)) ||
      (j < want.length && example.optional[j]! && from(i, j + 1));
    memo.set(key, result);
    return result;
  };
  return from(0, 0);
}

function explained(task: string, text: string, left: Left): boolean {
  const isFigure = figures.has(task);
  const all = compared(text, task);
  const asked: Word[] = [];
  const free: boolean[] = [];
  // Whether a word says what is proposed: the calculation, or "no" for a figure of zero.
  let said = task === 'point';
  all.forEach((item, at) => {
    if (slot.test(item.typed)) return;
    asked.push(item);
    free.push(
      (plain.test(item.word) && slot.test(all[at + 1]?.typed ?? '')) ||
        item.typed.split(' ').every((own) => {
          const why = left(own);
          // "The data on the refinery" is not the refinery. Next to a figure, "data" adds nothing.
          if (!why) return isFigure || !figureWords.has(own);
          // Only a figure is worked out. In a question about a record, no word is free for that.
          if (!isFigure) return false;
          const says =
            (why.operation !== undefined && why.operation === calculation[task]) ||
            (why.negates === true && task === 'zero');
          said ||= says;
          return says || (why.obstacle === 'unknown' && reporting.test(item.word));
        }),
    );
  });
  // A name of an owner is explained by nothing: no figure and no record here is by company.
  if (asked.some(({ typed }) => typed.split(' ').some((own) => left(own)?.owns))) return false;
  // No example is needed where the exact path used every word or reads nothing in it, as long as
  // one of them says what is proposed. A briefing, a file and a comparison always need one.
  if (isFigure && said && free.every(Boolean)) return true;
  return taughtFor(task).some((example) => matches(asked, free, example));
}

/**
 * Whether a word of the question is written as the owner of something: "Total's". Such a word is a
 * name, and nothing here is by company. So the question asks for something that the site does not
 * have, which is more than a word that could not be confirmed.
 */
export const namesOwner = (text: string, left: Left): boolean =>
  text.split(' ').some((word) => !slot.test(word) && left(word)?.owns === true);

const without = (text: string, phrases: string, atEnd: boolean): string[] => {
  const result = [text];
  for (const phrase of phrases.split('|'))
    if (atEnd ? text.endsWith(' ' + phrase) : text.startsWith(phrase + ' '))
      result.push(atEnd ? text.slice(0, -phrase.length - 1) : text.slice(phrase.length + 1));
  return result;
};

/**
 * Whether every word that the exact path could not use is explained by the proposed request. `text`
 * is the question with "metric", "period" and the like in place of the names. An example may itself
 * start or end in the words that the training puts around it, so the text is tried with them too.
 */
export function standsAsTaught(task: string, text: string, left: Left): boolean {
  return without(text, starts, false)
    .flatMap((rest) => without(rest, finishes, true))
    .some((rest) => explained(task, rest, left));
}
