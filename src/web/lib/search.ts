// Finds pages of this site by name. Accents, capitals, hyphens, plurals and small spelling mistakes
// do not matter. The entries come from the page modules and are prepared once.
import type { Findings } from '../../shared/rendering.ts';
import type { SearchEntry } from './page.ts';
import { resultKinds, type ResultKind } from './result-kinds.ts';
import { closest, makeAlike, type Alike } from './spelling.ts';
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
  /** The name, the other names and the everyday words, each also without its spaces. */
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
  /** Where each entry has it, in the bits of `where`. */
  found: Uint8Array;
  /**
   * The bits that count for this word. While the reader is still typing it, or when no text has it,
   * longer words that begin like it count too.
   */
  loose: { inNames: number; inAll: number };
}

const where = { inNames: 1, beginsInNames: 2, inAll: 4, beginsInAll: 8 };

/** Longer questions are cut here, so that nobody can keep the worker busy. */
const most = { letters: 100, words: 12 };

/** How well an entry fits, from the same name to a part of the words. The lowest is the best. */
const ranks = {
  sameName: 0,
  sameAlias: 1,
  /** And a little more for each place further down in the list of these words. */
  sameEveryday: 1.2,
  /** A subject that the site does not have. What it has under the same name comes first. */
  sameSubject: 1.4,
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
  let alike: Alike | undefined;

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
    alike ??= makeAlike(all.names());
    return alike(readWords(words), count);
  }

  return Object.assign(search, { similar });
}

/** Entries that are searched together, with their words and names. */
interface Index {
  items: readonly Prepared[];
  shelf: Shelf;
  vocabulary: Vocabulary;
  /** Each name as it is written, by its simple form. Made for the first question that needs it. */
  names: () => ReadonlyMap<string, string>;
}

function toIndex(items: readonly Prepared[]): Index {
  let names: ReadonlyMap<string, string> | undefined;
  const shelf = toShelf(items);
  return {
    items,
    shelf,
    vocabulary: makeVocabulary(items, shelf.text),
    names: () => (names ??= namesOf(items)),
  };
}

/** The texts of all entries as one, because a single look through it is fast. */
interface Shelf {
  text: string;
  /** Where the names of each entry end, and where all of its text ends. */
  ends: readonly { names: number; all: number }[];
}

function toShelf(items: readonly Prepared[]): Shelf {
  let end = 0;
  return {
    text: items.map(({ inAll }) => inAll).join(''),
    ends: items.map(({ inNames, inAll }) => {
      const start = end;
      end += inAll.length;
      return { names: start + inNames.length, all: end };
    }),
  };
}

/** Marks every entry that has a word, or a longer one that begins like it. */
function mark({ text, ends }: Shelf, word: string): Uint8Array {
  const found = new Uint8Array(ends.length);
  let entry = 0;
  // Without the space before it, because nothing is slower to look for than a space.
  for (let at = text.indexOf(word); at >= 0;) {
    const isWord = text[at + word.length] === ' ';
    let next = at + 1;
    // Two letters begin too many words to say anything.
    if (text[at - 1] === ' ' && (isWord || word.length > 2)) {
      while (at >= (ends[entry]?.all ?? Infinity)) entry++;
      const { names, all } = ends[entry] ?? { names: 0, all: Infinity };
      const bits = isWord ? where.inAll | where.beginsInAll : where.beginsInAll;
      // The bits for the names are the ones before those for all texts.
      found[entry] = (found[entry] ?? 0) | bits | (at < names ? bits >> 2 : 0);
      // The names stand first, so nothing after the word itself says more.
      if (isWord) next = all;
    }
    at = text.indexOf(word, next);
  }
  return found;
}

/** Finds a word in every entry. */
function findWord(text: string, isLast: boolean, { shelf }: Index): Word {
  const found = mark(shelf, text);
  const isOpen = text.length > 2 && (isLast || !found.some((bits) => bits & where.inAll));
  return {
    text,
    found,
    loose: isOpen
      ? { inNames: where.beginsInNames, inAll: where.beginsInAll }
      : { inNames: where.inNames, inAll: where.inAll },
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
    listNames(entry).forEach((written, at) => keep(own[at]?.text, written));
  return names;
}

/** Everything that has these words, the best first. */
function look(phrase: string, index: Index) {
  const { items } = index;
  const written = phrase.split(' ');
  const telling = tellingWords(written);
  const wanted: Wanted = {
    phrase,
    tight: [written.join(''), telling.join('')],
    words: telling.map((text) => findWord(text, text === written.at(-1), index)),
  };
  const found = rankAll(items, (item, at) => rankOf(item, at, wanted));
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

/** Everything that an entry is called. */
export const listNames = ({ name, aliases, everyday }: SearchEntry): string[] => [
  ...[name, ...aliases],
  ...(everyday?.words ?? []),
];

function prepare(entry: SearchEntry, place: number): Prepared {
  const names = listNames(entry).map((name) => {
    const text = simplify(name);
    return { text, tight: text.replaceAll(' ', '') };
  });
  const [own = [], others = []] = isSubject(entry) ? [names.slice(0, 1), names.slice(1)] : [names];
  const inNames = ` ${own.map(({ text }) => text).join(' ')} `;
  const texts = simplify([entry.text, ...(entry.more ?? [])].join(' '));
  const inAll = `${inNames}${[...others.map(({ text }) => text), texts].join(' ')} `;
  return { entry, place, names, inNames, inAll };
}

/**
 * The other names of a subject that the site does not have are phrases, such as "offshore jobs". One
 * word of them does not mean the subject.
 */
const isSubject = ({ kind }: SearchEntry) => kind === 'Not on this site';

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
  rank: (item: Prepared, at: number) => number | undefined,
): Ranked[] {
  const ranked: Ranked[] = [];
  for (const [at, item] of items.entries()) {
    const own = rank(item, at);
    if (own !== undefined) ranked.push({ item, rank: own });
  }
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

function rankOf(
  { entry, names: all }: Prepared,
  at: number,
  { phrase, tight, words }: Wanted,
): number | undefined {
  const has = ({ found }: Word, bit: number) => ((found[at] ?? 0) & bit) !== 0;
  const same = all.findIndex((name) => tight.includes(name.tight));
  if (same >= 0) {
    if (isSubject(entry)) return ranks.sameSubject;
    if (entry.kind === 'Source') return ranks.sameDocument;
    // Several amounts have the name of one permit, so the name does not say which is meant.
    if (entry.kind === 'Fee') return ranks.nameBegins;
    const { aliases, everyday } = entry;
    if (everyday && same > aliases.length) return ranks.sameEveryday + everyday.place / 1000;
    return same ? ranks.sameAlias : ranks.sameName;
  }
  const names =
    isSubject(entry) && words.length < 2
      ? all.filter(({ text }, place) => !place || !text.includes(' '))
      : all;
  // A single letter is the start of a name, and no word of a text.
  if (phrase.length < 2)
    return names[0]?.text.startsWith(phrase) ? ranks.nameBeginsLoosely : undefined;
  const begins = names.findIndex(({ text }) => text.startsWith(`${phrase} `));
  if (begins >= 0 && !(begins && isSubject(entry)))
    return begins ? ranks.aliasBegins : ranks.nameBegins;
  if (words.every((word) => has(word, where.inNames))) return ranks.inNames;

  // "gasfla" begins "gas flaring" while it is typed without its space.
  const [first = ''] = tight;
  const beginsLoosely = names.findIndex((name) =>
    first.length > 3 ? name.tight.startsWith(first) : name.text.startsWith(phrase),
  );
  if (beginsLoosely >= 0) return beginsLoosely ? ranks.aliasBeginsLoosely : ranks.nameBeginsLoosely;
  if (words.length > 1 && isInside(names, phrase, words)) return ranks.insideQuestion;
  if (words.every((word) => has(word, word.loose.inNames))) return ranks.inNamesLoosely;

  if (!words.every((word) => has(word, word.loose.inAll))) return undefined;
  const share = words.filter((word) => has(word, word.loose.inNames)).length / words.length;
  const isExact = words.every((word) => has(word, where.inAll));
  // Something that the site has comes before a subject that only mentions the words.
  const isLess = isSubject(entry) && !share;
  return (isExact ? ranks.inTexts : ranks.inTextsLoosely) - share + Number(isLess);
}

/** True when the question has a whole name in it, and little beside it. */
function isInside(names: Prepared['names'], phrase: string, words: readonly Word[]): boolean {
  // This runs for every name on the site. Nearly all of them end at the first look.
  const isIn = (text: string) => phrase.includes(text) && ` ${phrase} `.includes(` ${text} `);
  return names.some(({ text }) => {
    if (!isIn(text) || !text.includes(' ')) return false;
    const covered = words.filter((word) => ` ${text} `.includes(` ${word.text} `)).length;
    return covered >= words.length / 2;
  });
}

/**
 * The entries with some of the words, for when none has all of them. A rare word says more than a
 * common one, so "dangote price" finds Dangote before every price.
 */
function findSome(items: readonly Prepared[], { phrase, words }: Wanted): Ranked[] {
  if (words.length < 2) return [];
  const weights = words.map((word) => {
    const count = word.found.reduce((sum, bits) => sum + (bits & word.loose.inAll ? 1 : 0), 0);
    return { word, weight: count && Math.log(1 + items.length / count) };
  });
  const total = weights.reduce((sum, { weight }) => sum + weight, 0);
  if (!total) return [];
  const share = (at: number, part: keyof Word['loose']) =>
    weights.reduce(
      (sum, { word: { found, loose }, weight }) =>
        sum + ((found[at] ?? 0) & loose[part] ? weight : 0),
      0,
    ) / total;
  return rankAll(items, ({ names }, at) => {
    const [named, any] = [share(at, 'inNames'), share(at, 'inAll')];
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
function makeVocabulary(items: readonly Prepared[], text: string): Vocabulary {
  let words: ReadonlySet<string> | undefined;
  // The words of the names come first: of two equally close spellings, a name is meant.
  const listWords = () =>
    new Set([...items.flatMap(({ inNames }) => inNames.split(' ')), ...text.split(' ')]);
  return {
    has: (word) => words?.has(word) ?? text.includes(` ${word} `),
    hasBeginning: (word) => text.includes(` ${word}`),
    closest: (word) => closest(word, (words ??= listWords())),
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
