// Finds pages of this site by name. Accents, capitals, hyphens, plurals and small spelling mistakes
// do not matter. The entries come from the page modules and are prepared once.
import type { Findings } from '../../shared/rendering.ts';
import type { SearchEntry } from './page.ts';
import { resultKinds, type ResultKind } from './result-kinds.ts';
import { closest, likeness, pairsOf } from './spelling.ts';
import { firstCharacters } from './text.ts';
import { simplify, tellingWords } from './words.ts';

export interface Found extends Findings<SearchEntry> {
  /** How many of the first entries have exactly these words as their name or as another name. */
  named: number;
  /** True when no entry has all the words. Those that have some of them are here then. */
  partly: boolean;
  /** The words that were looked for, in the form of simplify() in words.ts. */
  words: readonly string[];
}

interface Options {
  /** Only entries of this kind. The spelling is then compared with their words alone. */
  kind?: ResultKind | undefined;
  /** How many entries there is room for. */
  most?: number | undefined;
}

export interface Search {
  (words: string, options?: Options): Found;
  /** Names that look like these words, for a reader who found nothing. */
  similar(words: string, most: number): string[];
}

interface Prepared {
  entry: SearchEntry;
  /** Its place in the list of entries. */
  place: number;
  /** The name and then the other names, each also without its spaces. */
  names: readonly { text: string; tight: string }[];
  /** The words of all names, with a space before and after each. */
  inNames: string;
  /** All words, the texts included. */
  inAll: string;
}

/** A question, ready to be compared with every entry. */
interface Wanted {
  phrase: string;
  /** The phrase, and the phrase without "what is", both without their spaces. */
  tight: readonly string[];
  words: readonly Word[];
}

interface Word {
  text: string;
  /** True when longer words that begin like it count too, because the reader is still typing. */
  open: boolean;
}

/** Longer questions are cut here, so that nobody can keep the worker busy. */
const most = { letters: 100, words: 12 };

/** How well an entry fits, from the same name to a part of the words. The lowest is the best. */
const ranks = {
  sameName: 0,
  sameAlias: 1,
  /** A document with this name. The subject of the document comes before it. */
  sameDocument: 1.5,
  nameBegins: 2,
  aliasBegins: 3,
  inNames: 4,
  /** In the middle of a word: "petrol" begins "petroleum". */
  nameBeginsLoosely: 5,
  aliasBeginsLoosely: 5.2,
  /** "How do I open a filling station" has the name of an entry in it. */
  insideQuestion: 5.5,
  inNamesLoosely: 6,
  inTexts: 8,
  inTextsLoosely: 10,
};

export function makeSearch(entries: readonly SearchEntry[]): Search {
  const prepared = entries.map(prepare);
  const all = toIndex(prepared);
  /** One for each kind that somebody has searched alone. */
  const ofKind = new Map<ResultKind, Index>();
  const indexOf = (kind: ResultKind | undefined): Index => {
    if (!kind) return all;
    const index = ofKind.get(kind) ?? toIndex(prepared.filter(({ entry }) => entry.kind === kind));
    ofKind.set(kind, index);
    return index;
  };
  /** Made for the first reader who finds nothing. */
  let pairs: (readonly [name: string, pairs: Set<string>])[] | undefined;

  function search(words: string, { kind, most: count = Infinity }: Options = {}): Found {
    const written = readWords(words);
    if (!written) return { entries: [], named: 0, partly: false, words: [] };
    const index = indexOf(kind);
    let result = look(correct(written, index.vocabulary), index);
    // Every word can be right and the name still be misspelt: "filing station".
    const isName = result.found.some(({ rank }) => rank < ranks.inTexts - 1);
    if (written.includes(' ') && !isName) {
      const name = closest(written, index.names().keys());
      if (name) result = look(name, index);
    }
    const { phrase, wanted, partly, found } = result;
    return {
      entries: found.slice(0, count).map(({ item }) => item.entry),
      named: found.filter(({ rank }) => rank <= ranks.sameDocument).length,
      partly: partly && found.length > 0,
      words: wanted.words.map(({ text }) => text),
      ...(phrase === written ? {} : { readAs: phrase }),
    };
  }

  function similar(words: string, count: number): string[] {
    const written = pairsOf(readWords(words));
    pairs ??= [...all.names()].map(([text, name]) => [name, pairsOf(text)] as const);
    const alike = pairs
      .map(([name, own]) => ({ name, likeness: likeness(written, own) }))
      .filter((item) => item.likeness >= 0.45)
      .sort((a, b) => b.likeness - a.likeness);
    return alike.slice(0, count).map(({ name }) => name);
  }

  return Object.assign(search, { similar });
}

/** Entries that are searched together, with their words and names. */
interface Index {
  items: readonly Prepared[];
  vocabulary: Vocabulary;
  /** Each name as it is written, by its simple form. Made for the first question that needs it. */
  names: () => ReadonlyMap<string, string>;
}

function toIndex(items: readonly Prepared[]): Index {
  let names: ReadonlyMap<string, string> | undefined;
  return {
    items,
    vocabulary: makeVocabulary(items),
    names: () => (names ??= namesOf(items)),
  };
}

/**
 * Each simple form as an entry writes it. "Condensate" and "condensates" have the same one, and the
 * name of an entry is kept before another name, in whatever order the pages come.
 */
function namesOf(items: readonly Prepared[]): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const keep = (text: string | undefined, written: string | undefined) => {
    if (text && written && !names.has(text)) names.set(text, written);
  };
  for (const item of items) keep(item.names[0]?.text, item.entry.name);
  for (const { entry, names: own } of items)
    entry.aliases.forEach((alias, at) => keep(own[at + 1]?.text, alias));
  return names;
}

/** Everything that has these words, the best first. */
function look(phrase: string, { items, vocabulary }: Index) {
  const written = phrase.split(' ');
  const telling = tellingWords(written);
  const wanted: Wanted = {
    phrase,
    tight: [written.join(''), telling.join('')],
    words: telling.map((text) => ({
      text,
      open: text.length > 2 && (text === written.at(-1) || !vocabulary.has(text)),
    })),
  };
  const found = rankAll(items, (item) => rankOf(item, wanted));
  if (!found.some(({ rank }) => rank !== ranks.insideQuestion))
    return { phrase, wanted, partly: true, found: findSome(items, wanted) };
  // Once an entry has the word itself, the longer words in other texts are something else.
  const isClear = found.some(({ rank }) => rank <= ranks.inNames || isInTexts(rank));
  return {
    phrase,
    wanted,
    partly: false,
    found: isClear ? found.filter(({ rank }) => rank <= ranks.inTexts) : found,
  };
}

/** At most twelve simple words of what somebody has typed. */
const readWords = (words: string): string =>
  simplify(firstCharacters(words, most.letters)).split(' ').slice(0, most.words).join(' ');

function prepare(entry: SearchEntry, place: number): Prepared {
  const names = [entry.name, ...entry.aliases].map((name) => {
    const text = simplify(name);
    return { text, tight: text.replaceAll(' ', '') };
  });
  const inNames = ` ${names.map(({ text }) => text).join(' ')} `;
  const inAll = `${inNames}${simplify([entry.text, ...(entry.more ?? [])].join(' '))} `;
  return { entry, place, names, inNames, inAll };
}

// ---------- Order ----------

interface Ranked {
  item: Prepared;
  rank: number;
}

/** The more of the words the names have, the better: up to one rank. */
const isInTexts = (rank: number) => rank >= ranks.inTexts - 1 && rank <= ranks.inTexts;

const isNamed = ({ rank }: Ranked) => rank <= ranks.sameDocument;
/** Readers look for a document less often than for anything else. */
const isLate = (ranked: Ranked) => ranked.item.entry.kind === 'Source' && !isNamed(ranked);

const kinds = Object.keys(resultKinds);

/**
 * The entries that have a rank, the best first. Of two equal ones, the shorter name is first, and of
 * two with one name, the kind that stands first in result-kinds.ts.
 */
function rankAll(
  items: readonly Prepared[],
  rank: (item: Prepared) => number | undefined,
): Ranked[] {
  const ranked = items.flatMap((item) => {
    const own = rank(item);
    return own === undefined ? [] : [{ item, rank: own }];
  });
  const length = ({ item }: Ranked) => item.names[0]?.text.length ?? 0;
  return ranked.sort(
    (a, b) =>
      Number(isLate(a)) - Number(isLate(b)) ||
      a.rank - b.rank ||
      length(a) - length(b) ||
      kinds.indexOf(a.item.entry.kind) - kinds.indexOf(b.item.entry.kind) ||
      a.item.place - b.item.place,
  );
}

function rankOf(item: Prepared, { phrase, tight, words }: Wanted): number | undefined {
  const { entry, names, inNames, inAll } = item;
  const same = names.findIndex((name) => tight.includes(name.tight));
  if (same >= 0) {
    if (entry.kind === 'Source') return ranks.sameDocument;
    // Several amounts have the name of one permit, so the name does not say which is meant.
    if (entry.kind === 'Fee') return ranks.nameBegins;
    return same ? ranks.sameAlias : ranks.sameName;
  }
  // A single letter is the start of a name, and no word of a text.
  if (phrase.length < 2)
    return names[0]?.text.startsWith(phrase) ? ranks.nameBeginsLoosely : undefined;
  const begins = names.findIndex(({ text }) => text.startsWith(`${phrase} `));
  if (begins >= 0) return begins ? ranks.aliasBegins : ranks.nameBegins;
  if (words.every((word) => hasWord(inNames, word))) return ranks.inNames;

  // "gasfla" begins "gas flaring" while it is typed without its space.
  const [first = ''] = tight;
  const beginsLoosely = names.findIndex((name) =>
    first.length > 3 ? name.tight.startsWith(first) : name.text.startsWith(phrase),
  );
  if (beginsLoosely >= 0) return beginsLoosely ? ranks.aliasBeginsLoosely : ranks.nameBeginsLoosely;
  if (words.length > 1 && isInside(names, phrase, words)) return ranks.insideQuestion;
  if (words.every((word) => hasLoosely(inNames, word))) return ranks.inNamesLoosely;

  const share = words.filter((word) => hasLoosely(inNames, word)).length / words.length;
  if (words.every((word) => hasWord(inAll, word))) return ranks.inTexts - share;
  if (words.every((word) => hasLoosely(inAll, word))) return ranks.inTextsLoosely - share;
  return undefined;
}

const hasWord = (text: string, word: Word) => text.includes(` ${word.text} `);
const hasLoosely = (text: string, word: Word) =>
  word.open ? text.includes(` ${word.text}`) : hasWord(text, word);

/** True when the question has a whole name in it, and little beside it. */
const isInside = (names: Prepared['names'], phrase: string, words: readonly Word[]) =>
  names.some(({ text }) => {
    if (!text.includes(' ') || !` ${phrase} `.includes(` ${text} `)) return false;
    const covered = words.filter((word) => hasWord(` ${text} `, word)).length;
    return covered >= words.length / 2;
  });

/**
 * The entries with some of the words, for when none has all of them. A rare word says more than a
 * common one, so "dangote price" finds Dangote before every price.
 */
function findSome(items: readonly Prepared[], { phrase, words }: Wanted): Ranked[] {
  if (words.length < 2) return [];
  const weights = words.map((word) => {
    const count = items.filter(({ inAll }) => hasLoosely(inAll, word)).length;
    return { word, weight: count && Math.log(1 + items.length / count) };
  });
  const total = weights.reduce((sum, { weight }) => sum + weight, 0);
  if (!total) return [];
  const share = (text: string) =>
    weights.reduce((sum, { word, weight }) => sum + (hasLoosely(text, word) ? weight : 0), 0) /
    total;
  return rankAll(items, ({ names, inNames, inAll }) => {
    const [named, any] = [share(inNames), share(inAll)];
    // Below every other rank, so that nothing here counts as a name.
    if (isInside(names, phrase, words)) return 18 - named - any;
    return named >= 0.4 || any >= 0.6 ? 20 - named - any : undefined;
  });
}

// ---------- Spelling ----------

interface Vocabulary {
  has(word: string): boolean;
  /** True when a word begins like this. */
  hasBeginning(word: string): boolean;
  /** The nearest word, when one is near enough. */
  closest(word: string): string | undefined;
}

/** The words of all entries. A list of them is made only for the first word that is not there. */
function makeVocabulary(items: readonly Prepared[]): Vocabulary {
  // The words of the names come first: of two equally close spellings, a name is meant.
  const text = [...items.map(({ inNames }) => inNames), ...items.map(({ inAll }) => inAll)].join(
    '',
  );
  let words: ReadonlySet<string> | undefined;
  return {
    has: (word) => text.includes(` ${word} `),
    hasBeginning: (word) => text.includes(` ${word}`),
    closest: (word) => closest(word, (words ??= new Set(text.split(' ')))),
  };
}

function correct(phrase: string, vocabulary: Vocabulary): string {
  const words = phrase.split(' ');
  return words
    .map((word, at) => {
      // A number or a code such as "2a127" is right or wrong, and nothing is close to it.
      if (vocabulary.has(word) || !/^\p{L}+$/u.test(word)) return word;
      // The reader may still be typing the last one.
      if (at === words.length - 1 && vocabulary.hasBeginning(word)) return word;
      return vocabulary.closest(word) ?? word;
    })
    .join(' ');
}
