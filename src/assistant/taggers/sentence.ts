// What the taggers look at around a word.
import type { Context, Question } from '../contract.ts';
import { measureWords } from '../lexicon/names.ts';
import { namesQuantity } from '../lexicon/roots.ts';
import { bareProducts } from '../lexicon/synonyms.ts';
import { monthNames } from '../../shared/periods.ts';
import { figureWords, linkingWords, timeWords } from '../lexicon/words.ts';
import { numberIn, placeIn } from './numbers.ts';
import { breaks } from './phrases.ts';
import { range } from './span.ts';

const sets = new Map<string, ReadonlySet<string>>();
/** The words of a list such as "in|on|at". Every list is written once in the code. */
const listed = (list: string): ReadonlySet<string> => {
  let words = sets.get(list);
  if (!words) sets.set(list, (words = new Set(list.split('|'))));
  return words;
};

/** What a licence, a plant or a company has to do with a product, but no figure of it. */
const otherNouns =
  'licence|licences|permit|permits|fee|fees|penalty|penalties|levy|levies|royalty|royalties|tax|' +
  'taxes|plant|plants|station|stations|company|companies|business|businesses|cylinder|cylinders|' +
  'customer|customers|pipeline|pipelines|refinery|refineries|terminal|terminals|quota|return|' +
  'returns|certificate|investment|investor|investors|tanker|tankers|truck|trucks|tank|tanks|' +
  'shop|software|contract|contracts|worker|workers|vendor|vendors';
/** Words that may stand in the name of a figure and do not make one: "the daily volume of gas". */
const between =
  'the|our|nigeria|active|daily|monthly|average|total|combined|of|for|in|about|gross|net';
/** After one of these, or a preposition, the words before are complete: "the highest in 2026". */
const goesOn =
  'and|or|but|than|this|so|when|while|because|please|versus|we|did|do|does|has|have|is|was|except|excluding|without';
/** Words that end in a full stop without ending the sentence. */
const abbreviations = /^(excl|incl|vs|avg|ave|max|min|approx|prod|dom)$/i;

/** One sentence of a question. Outside of it there are no words. */
export class Sentence {
  readonly question: Question;
  readonly context: Context;
  readonly start: number;
  /** The index after the last word. */
  readonly end: number;

  constructor(question: Question, context: Context, start: number) {
    this.question = question;
    this.context = context;
    this.start = start;
    const { tokens } = question;
    const end = tokens.findIndex(
      ({ index, gap }) =>
        index > start &&
        /[.;?!]/.test(gap) &&
        !(gap.trim() === '.' && abbreviations.test(tokens[index - 1]?.surface ?? '')),
    );
    this.end = end < 0 ? tokens.length : end;
  }

  word(at: number): string {
    return at < this.start || at >= this.end ? '' : (this.question.tokens[at]?.text ?? '');
  }

  /** Whether the word is one of these: "in|on|at". */
  is(at: number, words: string): boolean {
    return listed(words).has(this.word(at));
  }

  /** The first of these words, from one index up to and without another. */
  find(words: string, from = this.start, to = this.end): number | undefined {
    return this.indexes(from, to).find((at) => this.is(at, words));
  }

  has(words: string): boolean {
    return this.find(words) !== undefined;
  }

  /** Whether nothing but these words stands between two indexes. */
  hasOnly(words: string, from: number, to: number): boolean {
    return range(from, to).every((at) => this.is(at, words));
  }

  indexes(from = this.start, to = this.end): number[] {
    return range(Math.max(from, this.start), Math.min(to, this.end));
  }

  /** The signs before the word. */
  gap(at: number): string {
    return this.question.tokens[at]?.gap ?? '';
  }

  /** 3 for "3" and "three". */
  number(at: number): number | undefined {
    return this.word(at) ? numberIn(this.question.tokens[at]) : undefined;
  }

  /** 2 for "second". */
  place(at: number): number | undefined {
    return this.word(at) ? placeIn(this.question.tokens[at]) : undefined;
  }

  /** "May" is missing from the words for time, because it is more often a verb. */
  isTime(at: number): boolean {
    return timeWords.has(this.word(at)) || this.word(at) === 'may';
  }

  /** "H1", "Q3" and "2025": a time that is no word for one. */
  isSpan(at: number): boolean {
    return /^(h[12]|q[1-4]|20\d\d)$/.test(this.word(at));
  }

  /** "Which month", "the best months". "Last month" and "the month of June" are time. */
  isMonthSought(at: number): boolean {
    const isNamed = monthNames.some((name) => name.toLowerCase() === this.word(at + 2));
    return (
      this.is(at, 'month|months') &&
      this.gap(at) !== '-' &&
      !this.is(
        at - 1,
        'last|next|this|previous|past|coming|per|each|every|by|a|whole|same|recent',
      ) &&
      !this.is(at + 1, 'ago|earlier|later|before|on|over|to') &&
      !(this.is(at + 1, 'of') && isNamed) &&
      !(this.number(at - 1) !== undefined && this.isTime(at - 2))
    );
  }

  /** A word such as "licence" or "plant". */
  isOther(at: number): boolean {
    return this.is(at, otherNouns);
  }

  /** "Crude", "production", "stock": part of the name of a figure, and not only "number". */
  isMeasured(at: number): boolean {
    const word = this.word(at);
    if (!word || figureWords.has(word) || this.isOther(at)) return false;
    return (
      measureWords(this.context.lexicon).has(word) ||
      namesQuantity(word) ||
      Object.hasOwn(bareProducts, word)
    );
  }

  /** The "to" in "gas to power" and "crude to refineries": part of the name of a figure. */
  isInName(at: number): boolean {
    const words = ` ${this.word(at)} ${this.word(at + 1)} `;
    return [...this.context.measures.values()].some(({ measure }) =>
      `${measure.shortName.toLowerCase()} `.includes(words),
    );
  }

  /**
   * The sentence speaks of a figure, and not of a licence, a plant or a price. Only the price of
   * crude oil is a figure as well.
   */
  isAboutFigures(): boolean {
    return (
      this.indexes().some((at) => this.isMeasured(at)) &&
      !this.has(otherNouns) &&
      !this.has('cost|costs|capital') &&
      (!this.has('price|prices') || this.has('crude|oil|bonny'))
    );
  }

  /** "Crude oil production" and "the volume of gas" start here, but not "gas plant". */
  startsFigure(at: number): boolean {
    // "Associated gas production", "Bonny Light price"
    let isFound = this.context.lexicon
      .find(this.question, ['measure'])
      .some(({ start }) => start === at);
    let index = at;
    for (; index < this.end && (index === at || !breaks(this.gap(index))); index++)
      if (this.isMeasured(index)) isFound = true;
      else if (!figureWords.has(this.word(index)) && !this.is(index, between)) break;
    return isFound && !(this.isOther(index) && !breaks(this.gap(index)));
  }

  /** Nothing more of the same phrase follows: the sentence ends, or goes on with "in" or "since". */
  isClosed(at: number): boolean {
    return (
      at >= this.end ||
      breaks(this.gap(at)) ||
      linkingWords.has(this.word(at)) ||
      timeWords.has(this.word(at)) ||
      this.is(at, goesOn)
    );
  }

  /** Between two words, a new part of the sentence starts. */
  isSplit(from: number, to: number): boolean {
    return range(from + 1, to + 1).some(
      (at) => breaks(this.gap(at)) || this.is(at, 'when|after|because|if|before|while|but'),
    );
  }
}

/** The sentences of a question. */
export function sentencesOf(question: Question, context: Context): Sentence[] {
  const sentences: Sentence[] = [];
  for (let start = 0; start < question.tokens.length;) {
    const sentence = new Sentence(question, context, start);
    sentences.push(sentence);
    start = sentence.end;
  }
  return sentences;
}
