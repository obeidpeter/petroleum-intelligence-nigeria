// For intents that answer in words, such as "who regulates filling stations". No tagger knows the
// words of their subjects. Such an intent lists the words that ask for an answer and those that may
// stand next to them, and claims the ones it finds. Word accounting then makes sure that nothing
// else was said, so "who regulates electricity" is not answered like "who regulates".
import { account } from '../account/index.ts';
import type { Question, Score, TaggedQuestion } from '../contract.ts';
import { rootOf } from '../lexicon/roots.ts';
import { confidence } from './confidence.ts';

/** Words without their endings. */
export type Words = ReadonlySet<string>;

/**
 * "regulates", "regulated" and "regulating" are one word here. It is only used to look up a word
 * in a list, so what is left of it need not be a word.
 */
function stemIn(word: string): string {
  const root = rootOf(word);
  const short = root.replace(/(?:ing|ed|e)$/, '');
  return short.length > 2 ? short : root;
}

const wordCache = new Map<string, Words>();

/** "licence permit approve" as a set. One form of a word is enough. */
export function oneOf(...lists: readonly string[]): Words {
  const text = lists.join(' ');
  const list = wordCache.get(text) ?? new Set(text.split(/\s+/).filter(Boolean).map(stemIn));
  wordCache.set(text, list);
  return list;
}

/** Words that say nothing about a subject. Negations and question words are not among them. */
export const smallWords = oneOf(
  'a an the is are was were be been being do does did done don of for in on at to from with by and or',
  'i we my our me us you your it its that this these there then so am one please now currently still',
  'can could should would will must may go fit want need like have has had get take',
  'nigeria nigerian here exactly actually really just',
);

/** What may stand around a subject, by what is asked about it. */
export const asking = oneOf('who whom which what when where why how many all list name show');
export const describing = oneOf(
  'tell about explain describe define definition role function duty job mandate power responsibility purpose task work stand meaning mean full regulate regulator responsible charge say more brief short',
);
export const versusWords = oneOf(
  'compare comparison versus difference different differ diff same similar match between distinguish differentiate',
);

/** The words of a question. A name may stand for the words it is made of. */
export interface Said {
  /** "who regulates nuprc", also for the full name. */
  text: string;
  has(...lists: readonly Words[]): boolean;
  /** The places of the words that are in one of the lists. */
  places(...lists: readonly Words[]): number[];
}

export function saidIn({ tokens }: Question, names: ReadonlyMap<number, string> = new Map()): Said {
  const terms = tokens.map(({ text, index }) => names.get(index) ?? text);
  const stems = terms.map(stemIn);
  const places = (...lists: readonly Words[]) =>
    tokens
      .filter(({ index }) => lists.some((list) => list.has(stems[index] ?? '')))
      .map(({ index }) => index);
  return {
    text: terms.filter((term, at) => !names.has(at) || term !== terms[at - 1]).join(' '),
    has: (...lists) => places(...lists).length > 0,
    places,
  };
}

/** What makes a question fit an answer. */
export interface Cue {
  /** Of every list one word has to be there. */
  asks: readonly string[];
  /** For what depends on the order of the words. It looks at Said.text. */
  test?: RegExp;
  /** Further words that the answer takes into account. */
  knows?: string;
}

/** The entries of a table that fit a question, in order, each with all the words it knows. */
export const fitsTo = <Entry extends Cue>(
  table: readonly Entry[],
  said: Said,
): { entry: Entry; knows: Words }[] =>
  table
    .filter(
      ({ asks, test }) =>
        asks.every((list) => said.has(oneOf(list))) && (test?.test(said.text) ?? true),
    )
    .map((entry) => ({ entry, knows: oneOf(...entry.asks, entry.knows ?? '') }));

/**
 * The first candidate that leaves no word of the question out, or else the first one with a weak
 * score. That one can only say which word was not understood, and must not stand in the way of an
 * intent that understands them all.
 */
export function firstUnderstood<Candidate>(
  question: TaggedQuestion,
  candidates: readonly Candidate[],
  scoreOf: (candidate: Candidate) => Score,
): { candidate: Candidate; score: Score } | undefined {
  const all = candidates.map((candidate) => ({ candidate, score: scoreOf(candidate) }));
  const [first] = all;
  return (
    all.find(({ score }) => isUnderstood(question, score)) ??
    (first && { ...first, score: { ...first.score, score: confidence.weak } })
  );
}

/** Whether a reply that claims these words would leave nothing out. */
export const isUnderstood = (
  question: TaggedQuestion,
  claim: Pick<Score, 'uses' | 'words'>,
): boolean => account(question, claim).blocking.length === 0;
