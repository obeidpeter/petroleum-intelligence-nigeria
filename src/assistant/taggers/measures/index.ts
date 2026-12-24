// Finds the measures in a question. No measure is named here: the names come from the data, through
// the lexicon, and the derived measures from src/shared/measures.ts.
//
// The steps, in order:
//   1. every full name, side by side or with its words in another order
//   2. "crude and condensate separately" is two measures, not the one with that name
//   3. where names overlap, the longest stays; equally long ones mean that the words are ambiguous
//   4. words around a name that belong to it as well: "crude oil produced"
//   5. "oil excluding condensate" is crude oil
//   6. words further away decide between two names: "from the Central Bank figures", see apart.ts
//   7. what is left of names, such as "production" alone, stands for every measure it could mean
//   8. "share of gas sold locally" is the derived share, not its two parts
import type { Context, MeasureValue, Question, Span, Tagger, Token } from '../../contract.ts';
import { namesQuantity, rootOf } from '../../lexicon/roots.ts';
import { domesticPhrases } from '../../lexicon/synonyms.ts';
import { smallWords } from '../../lexicon/words.ts';
import { isPartOfWhole } from '../requests.ts';
import { range, spanOf } from '../span.ts';
import { decideApart } from './apart.ts';
import { excludingWords, includingWords, measureNames, type MeasureNames } from './names.ts';
import { addPartsOfNames } from './parts.ts';
import { findShares, shareWords } from './shares.ts';

/** Words that were taken for one measure, or for several when the name does not decide. */
export interface Reading {
  ids: string[];
  tokens: number[];
  /**
   * name: a full name, side by side. loose: a full name in another order. id: only the id, which
   * is a weak sign. part: words that occur in names.
   */
  by: 'name' | 'loose' | 'id' | 'part';
  /** Only a product, such as "gas", which means its production when nothing else is said. */
  bare?: true;
}

const confidence = { name: 1, loose: 0.9, id: 0.4, part: 0.4 };

const measureTagger: Tagger = {
  words: ['separately', 'respectively', 'individually', 'share', 'proportion', 'percentage'],

  tag(question, context) {
    const names = measureNames(context);
    const words = new Words(question);
    const found = [...fullNames(question, context, names), ...looseNames(words, names)].filter(
      // findShares() knows whether the words after "share of" are the part or the whole.
      ({ tokens: [at = 0] }) => !shareWords.has(words.text(at)) || words.text(at + 1) !== 'of',
    );
    let readings = chooseLongest(splitJointNames(found, words), names);
    readings = mergeNeighbours(
      readings.map((reading) => extend(reading, readings, words, names)),
      words,
    );
    readings = joinInAndExclusions(readings, words, context);
    readings = decideApart(readings, words, names, question, context);
    readings = findShares(addPartsOfNames(readings, words, names), words, context);
    return readings.map((reading) => toSpan(question, reading));
  },
};
export default measureTagger;

function toSpan(question: Question, { ids, tokens, by }: Reading): Span<'measure'> {
  const value: MeasureValue = { ids, ...(by === 'part' ? { partial: true } : {}) };
  return spanOf(question, 'measure', tokens, value, { confidence: confidence[by] });
}

/** The words of a question by what they are to a measure. */
export class Words {
  readonly tokens: readonly Token[];
  readonly roots: readonly string[];
  /** The number of the sentence that each token is in. */
  readonly #sentences: readonly number[];

  constructor({ tokens }: Question) {
    this.tokens = tokens;
    let sentence = 0;
    this.#sentences = tokens.map(({ index }) => (sentence += Number(this.startsSentence(index))));
    // "Shares" are stocks, and "please share" is a request. Neither is part of a name.
    this.roots = tokens.map(({ index, text }) =>
      text === 'shares' || (text === 'share' && !isPartOfWhole(tokens, index)) ? '' : rootOf(text),
    );
  }

  text = (index: number): string => this.tokens[index]?.text ?? '';

  /** What a figure is about, or could be. */
  isProduct = (index: number): boolean =>
    /^(crude|oil|condensate|gas|petrol|diesel|fuel|lpg|aviation|kerosene|[cl]ng|ngl|bitumen|electricity)$/.test(
      this.text(index),
    );

  /** What is measured about it: "production", "price". */
  isQuantity = (index: number): boolean => namesQuantity(this.text(index));

  /** "Is" and "was": what follows says something about what stands before. */
  isVerb = (index: number): boolean => /^(is|are|was|were)$/.test(this.text(index));

  /** A new sentence starts at this token. */
  startsSentence = (index: number): boolean => /[.;:?!]/.test(this.tokens[index]?.gap ?? '');

  sameSentence = (a: number, b: number): boolean => this.#sentences[a] === this.#sentences[b];

  /** The name of one measure can go on after this word: "produce the most oil". */
  isPassable = (index: number): boolean => {
    const text = this.text(index);
    return comparingWords.has(text) || (smallWords.has(text) && !joiningWords.has(text));
  };
}

/** What stands on both sides of these belongs to different things. */
const joiningWords = new Set('and or with to from as into but then so'.split(' '));

const comparingWords = new Set(['most', 'least', 'more', 'less', 'highest', 'lowest']);

// ---------- Names ----------

function fullNames(question: Question, { lexicon }: Context, names: MeasureNames): Reading[] {
  const matches = lexicon
    .find(question, ['measure'])
    .filter(({ start, end }) =>
      range(start, end).every(
        (at) => question.tokens[at]?.text !== 'share' || isPartOfWhole(question.tokens, at),
      ),
    );
  const readings = matches.map(({ start, end, entries }): Reading => {
    const named = entries.filter((entry) => entry.by !== 'id');
    // An id of several words is as clear as a name.
    const byId = !named.length && end - start === 1;
    return {
      ids: names.sort((named.length ? named : entries).map((entry) => entry.id)),
      tokens: range(start, end),
      by: byId ? 'id' : 'name',
    };
  });
  question.tokens.forEach(({ text }, index) => {
    const ids = names.bare.get(text);
    const known = readings.find(({ tokens }) => tokens.length === 1 && tokens[0] === index);
    if (!ids || known?.by === 'name') return;
    if (known) Object.assign(known, { ids: [...ids], by: 'name', bare: true });
    else readings.push({ ids: [...ids], tokens: [index], by: 'name', bare: true });
  });
  return readings;
}

/** Names whose words are all there, in any order, with nothing but passable words between. */
function looseNames(words: Words, names: MeasureNames): Reading[] {
  const phrases = findPhrases(words, domesticPhrases);
  const readings: Reading[] = [];
  words.tokens.forEach((_, start) => {
    const root = words.roots[start] as string;
    // "What share of gas production was associated gas" names the whole, and then the part.
    const isShare = range(0, start).some((at) => shareWords.has(words.text(at)));
    for (const name of names.loose.get(root) ?? []) {
      const missing = new Set(name.roots);
      missing.delete(root);
      const tokens = [start];
      for (let at = start + 1; missing.size && at < words.tokens.length; at++) {
        if (words.startsSentence(at) || (isShare && words.isVerb(at))) break;
        const phrase = phrases.get(at);
        if (phrase) {
          if (missing.delete('domestic')) tokens.push(...range(at, at + phrase));
          at += phrase - 1;
        } else if (missing.delete(words.roots[at] as string)) tokens.push(at);
        else if (!words.isPassable(at)) break;
      }
      if (!missing.size) readings.push({ ids: [name.id], tokens, by: 'loose' });
    }
  });
  return readings;
}

/** The length of the phrase that starts at a token, for each phrase in the question. */
function findPhrases({ tokens }: Words, phrases: readonly string[]): Map<number, number> {
  const found = new Map<number, number>();
  for (const phrase of phrases) {
    const parts = phrase.split(' ');
    tokens.forEach((_, start) => {
      if (parts.every((part, index) => tokens[start + index]?.text === part))
        found.set(start, Math.max(found.get(start) ?? 0, parts.length));
    });
  }
  return found;
}

// ---------- Choosing ----------

const splittingWords = new Set(['separately', 'respectively', 'individually']);

/**
 * "Crude and condensate" is the name of one measure, and also of two. After "between", or with a
 * word such as "separately", the two are meant.
 */
function splitJointNames(readings: Reading[], words: Words): Reading[] {
  const splitter = words.tokens.findIndex((token) => splittingWords.has(token.text));
  const named = readings
    .filter(({ by }) => by === 'name')
    .sort((a, b) => b.tokens.length - a.tokens.length);
  return readings.filter(({ tokens }) => {
    const middle = tokens.find((at) => words.text(at) === 'and') as number;
    // "Crude oil and condensate" has the name "oil and condensate" in it, and that is split as well.
    const left = named.find((item) => item.tokens.at(-1) === middle - 1);
    const right = named.find((item) => item.tokens[0] === middle + 1);
    if (!left || !right || left.ids.join() === right.ids.join()) return true;
    const [start = 0] = left.tokens;
    // "Between oil and condensate and crude oil" has its two sides already.
    if (splitter < 0)
      return (
        words.text(start - 1) !== 'between' || words.text((tokens.at(-1) as number) + 1) === 'and'
      );
    if (splitter > middle) right.tokens = [...new Set([...right.tokens, splitter])];
    else if (splitter < start) left.tokens.unshift(splitter);
    return false;
  });
}

/**
 * The longest names win. Two names of the same length that share a word, as in "domestic gas
 * production", become one reading with both measures.
 */
function chooseLongest(readings: Reading[], names: MeasureNames): Reading[] {
  const strength = { name: 0, loose: 1, id: 2, part: 3 };
  const chosen: Reading[] = [];
  for (const reading of readings.toSorted(
    (a, b) =>
      b.tokens.length - a.tokens.length ||
      strength[a.by] - strength[b.by] ||
      (a.tokens[0] as number) - (b.tokens[0] as number),
  )) {
    const rivals = chosen.filter((item) => sharesToken(item, reading));
    if (!rivals.length) chosen.push({ ...reading });
    const [rival] = rivals;
    if (
      rivals.length === 1 &&
      rival?.by === 'name' &&
      reading.by === 'name' &&
      rival.tokens.length === reading.tokens.length &&
      !reading.ids.some((id) => rival.ids.includes(id))
    ) {
      // What is used in the country is used by the country: "domestic petrol consumption".
      rival.ids = names
        .sort([...rival.ids, ...reading.ids])
        .filter(
          (id, _, all) =>
            !id.endsWith('supply-domestic') ||
            !all.includes(id.replace('supply-domestic', 'consumption')),
        );
      rival.tokens = [...new Set([...rival.tokens, ...reading.tokens])].sort((a, b) => a - b);
    }
  }
  return chosen;
}

const sharesToken = (a: Reading, b: Reading) => a.tokens.some((token) => b.tokens.includes(token));

/** Adds nearby words that are part of the names of the same measure: "crude ... produce". */
function extend(
  reading: Reading,
  all: readonly Reading[],
  words: Words,
  names: MeasureNames,
): Reading {
  const [id, ...others] = reading.ids;
  const vocabulary = names.vocabulary.get(id ?? '');
  if (!vocabulary || others.length) return reading;
  const taken = new Set(all.flatMap((item) => item.tokens));
  const isShare = reading.tokens.some((at) => shareWords.has(words.text(at)));
  const added: number[] = [];
  const walk = (from: number, step: 1 | -1) => {
    for (let at = from + step; words.tokens[at]; at += step) {
      if (taken.has(at) || words.startsSentence(step > 0 ? at : at + 1)) return;
      // "What percentage of domestic gas is produced" is about a part of domestic gas.
      if (isShare && words.isVerb(at)) return;
      if (words.isPassable(at)) continue;
      if (!vocabulary.has(words.roots[at] as string)) return;
      added.push(at);
    }
  };
  walk(reading.tokens[0] as number, -1);
  walk(reading.tokens.at(-1) as number, 1);
  if (!added.length) return reading;
  const tokens = [...reading.tokens, ...added].sort((a, b) => a - b);
  // "Combined production": an id with another word of the same measure is a name.
  return { ...reading, tokens, by: reading.by === 'id' ? 'loose' : reading.by };
}

/** "Combined oil" and "crude oil only" name one measure twice. */
function mergeNeighbours(readings: Reading[], words: Words): Reading[] {
  const merged: Reading[] = [];
  for (const reading of readings.toSorted(
    (a, b) => (a.tokens[0] as number) - (b.tokens[0] as number),
  )) {
    const before = merged.at(-1);
    const [end = 0, start = 0] = [before?.tokens.at(-1), reading.tokens[0]];
    const between = range(end + 1, start);
    if (
      before &&
      before.ids.join() === reading.ids.join() &&
      start > end &&
      between.every(words.isPassable) &&
      !range(end + 1, start + 1).some((at) => words.tokens[at]?.gap)
    ) {
      before.tokens = [...before.tokens, ...reading.tokens];
      before.by = 'name';
    } else merged.push(reading);
  }
  return merged;
}

/**
 * "Oil excluding condensate" is crude oil, and "crude including condensate" is oil and condensate.
 * Follows from the formula of a derived measure: condensate is the combined figure minus crude.
 * "Crude oil minus condensate" takes a part from another part, which is a calculation of its own.
 */
function joinInAndExclusions(
  readings: readonly Reading[],
  words: Words,
  { measures }: Context,
): Reading[] {
  const formulas = [...measures.values()].flatMap(({ measure: { id, formula } }) =>
    formula?.kind === 'difference' ? [{ whole: formula.from, parts: [formula.minus, id] }] : [],
  );
  const result: Reading[] = [];
  for (const reading of readings) {
    const before = result.at(-1);
    const [end = 0, start = 0] = [before?.tokens.at(-1), reading.tokens[0]];
    const between = range(end + 1, start);
    const isNot = (at: number) => words.text(at) === 'not';
    const cue = between.find(
      (at) =>
        !isNot(at) && (excludingWords.has(words.text(at)) || includingWords.has(words.text(at))),
    );
    // "Compare crude with condensate" names two things.
    const isCompared =
      cue !== undefined &&
      words.text(cue) === 'with' &&
      range(0, cue).some((at) => /^compar/.test(words.text(at)) && words.sameSentence(at, cue));
    // "June crude without May crude" leaves out a month and no product.
    const isJoined =
      cue !== undefined &&
      !isCompared &&
      between.every(
        (at) => at === cue || isNot(at) || (words.isPassable(at) && words.text(at) !== 'may'),
      );
    const [id, other] = [before?.ids.join(), reading.ids.join()];
    const meant = !isJoined
      ? undefined
      : formulas.flatMap(({ whole, parts }) => {
          if (id !== whole && !parts.includes(id ?? '')) return [];
          if (other === undefined || !parts.includes(other)) return [];
          if (words.text(cue) === 'minus' && id !== whole) return [];
          const isIncluded = includingWords.has(words.text(cue)) && !between.some(isNot);
          if (isIncluded) return id === other ? [] : [whole];
          return parts.filter((part) => part !== other);
        })[0];
    if (before && meant) {
      before.ids = [meant];
      before.tokens = [...before.tokens, ...between, ...reading.tokens];
      before.by = 'name';
    } else result.push(reading);
  }
  return result;
}
