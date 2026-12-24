// Finds the phrases of lexicon/filler.ts in a question.
import type { Token } from '../contract.ts';
import { figurePhrases, figureRequests, freePhrases, openingPhrases } from '../lexicon/filler.ts';
import { isActivity, namesQuantity } from '../lexicon/roots.ts';
import { figureWords, politeWords } from '../lexicon/words.ts';

/** A word, or a condition in brackets, that may be missing or not. */
interface Element {
  words: ReadonlySet<string>;
  isAny: boolean;
  condition?: string;
  isOptional: boolean;
}

interface Phrase {
  elements: readonly Element[];
  /** Only where a request starts. */
  opens: boolean;
  /** Only in a question that has a word for a figure. */
  needsFigure: boolean;
}

function parse(text: string): Element[] {
  return text.split(' ').map((part) => {
    const condition = /^\((.+)\)$/.exec(part)?.[1];
    const isOptional = part.endsWith('?');
    const plain = isOptional ? part.slice(0, -1) : part;
    return {
      words: new Set(condition ? [] : plain.split('|')),
      isAny: plain === '*',
      ...(condition ? { condition } : {}),
      isOptional,
    };
  });
}

/** The phrases by the words they can start with. */
const openers = new Map<string, Phrase[]>();
for (const [list, kind] of [
  [freePhrases, {}],
  [openingPhrases, { opens: true }],
  [figureRequests, { opens: true, needsFigure: true }],
  [figurePhrases, { needsFigure: true }],
] as const)
  for (const text of list) {
    const phrase = { opens: false, needsFigure: false, ...kind, elements: parse(text) };
    for (const word of firstWords(phrase.elements))
      openers.set(word, [...(openers.get(word) ?? []), phrase]);
  }

function firstWords(elements: readonly Element[]): Set<string> {
  const first = new Set<string>();
  for (const { words, condition, isOptional } of elements) {
    if (condition) continue;
    for (const word of words) first.add(word);
    if (!isOptional) break;
  }
  return first;
}

/** Words after which a request may start in the middle of a sentence. */
const restarts = (word: string) => politeWords.has(word) || /^(and|so|then|but)$/.test(word);

interface Given {
  tokens: readonly Token[];
  isUsed(index: number): boolean;
  /** The answer works something out from a figure, so the question is about one. */
  isCalculated: boolean;
  /** Whether a word may be left out at all, whatever phrase it is in. */
  mayBeFiller(token: Token): boolean;
  /** Whether a word may stand for "*". */
  isPlain(token: Token): boolean;
  /** Whether an answer may ignore the word anyway, such as "what". */
  isOptional(index: number): boolean;
}

/**
 * The words of a question that change nothing. True means that the reply mentions the word. Goes
 * from the start of the question to its end and takes the longest phrase that fits.
 */
export function findFiller(given: Given): Map<number, boolean> {
  const { tokens, isUsed, isOptional } = given;
  const found = new Map<number, boolean>();
  // An intent uses "how many" only for something that is counted, such as rigs.
  const hasFigure =
    given.isCalculated ||
    tokens.some(({ index, text }) => namesQuantity(text) || (text === 'many' && isUsed(index)));
  let isStart = true;
  for (let at = 0; at < tokens.length;) {
    const { text, gap } = tokens[at] as Token;
    if (endsPart(gap)) isStart = true;
    const fitting = isUsed(at) ? [] : (openers.get(text) ?? []);
    const best = longest(
      fitting
        .filter(({ opens, needsFigure }) => (isStart || !opens) && (hasFigure || !needsFigure))
        .map((phrase) => matchPhrase(phrase, at, given)),
    );
    if (!best) {
      if (!isOptional(at)) isStart = false;
      at++;
      continue;
    }
    // "What do I need" is no request, and "please, I need" is one.
    isStart &&= best.opens;
    for (; at < best.end; at++) {
      found.set(at, best.mentioned.includes(at));
      if (restarts((tokens[at] as Token).text)) isStart = true;
    }
  }
  return found;
}

interface Found {
  /** The index after the last word. */
  end: number;
  /** The words that "*" stood for. */
  mentioned: readonly number[];
  /** Whether the phrase is a request, after which another one may follow. */
  opens: boolean;
}

const longest = (all: readonly (Found | undefined)[]): Found | undefined =>
  all.reduce((best, item) => (item && item.end > (best?.end ?? 0) ? item : best), undefined);

const endsPart = (gap: string) => /[,.;:?!()-]/.test(gap);

function matchPhrase({ elements, opens }: Phrase, start: number, given: Given): Found | undefined {
  const { tokens, isUsed, mayBeFiller, isPlain } = given;
  const conditions: Record<string, (index: number) => boolean> = {
    used: isUsed,
    done: (index) => isUsed(index) && isActivity(tokens[index]?.text ?? ''),
    quantity: (index) => isUsed(index) && namesQuantity(tokens[index]?.text ?? ''),
    figure: (index) => figureWords.has(tokens[index]?.text ?? ''),
    word: (index) => index < tokens.length && !/[.;?!]/.test(tokens[index]?.gap ?? ''),
    way: (index) => {
      const isTrade = ({ text }: Token) => /^(ex|im)port/.test(text);
      const trade = tokens.slice(0, index + 1).findLast(isTrade) ?? tokens.find(isTrade);
      const wrong = { to: 'ex', from: 'im' }[tokens[index + 1]?.text as 'to'];
      return !wrong || !trade?.text.startsWith(wrong);
    },
    before: (index) => index >= 0 && !/[.;?!]/.test(tokens[index + 1]?.gap ?? ''),
    end: (index) => index >= tokens.length || endsPart(tokens[index]?.gap ?? ''),
  };
  const walk = (place: number, at: number): Found | undefined => {
    const element = elements[place];
    if (!element) return at > start ? { end: at, mentioned: [], opens } : undefined;
    const { condition, words, isAny, isOptional } = element;
    // Before the first word, a condition is about the word before the phrase.
    if (condition)
      return conditions[condition]?.(place ? at : at - 1) ? walk(place + 1, at) : undefined;
    const token = tokens[at];
    const fits =
      token !== undefined &&
      (at === start || !endsPart(token.gap)) &&
      !isUsed(at) &&
      mayBeFiller(token) &&
      (isAny ? isPlain(token) : words.has(token.text));
    const taken = fits ? walk(place + 1, at + 1) : undefined;
    return longest([
      taken && isAny ? { ...taken, mentioned: [at, ...taken.mentioned] } : taken,
      isOptional ? walk(place + 1, at) : undefined,
    ]);
  };
  return walk(0, start);
}
