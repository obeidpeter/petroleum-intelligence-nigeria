// Finds pages of this site by name. Accents, capitals, hyphens, plurals and small spelling mistakes
// do not matter. The entries come from the page modules and are prepared once.
import type { Findings } from '../../shared/rendering.ts';
import type { SearchEntry } from './page.ts';
import { firstCharacters } from './text.ts';

interface Options {
  /** Only entries of this kind. The spelling is then compared with their words alone. */
  kind?: string | undefined;
  /** How many entries there is room for. */
  most?: number | undefined;
}

export type Search = (words: string, options?: Options) => Findings<SearchEntry>;

interface Prepared {
  entry: SearchEntry;
  name: string;
  aliases: string[];
  /** The words of the name and the aliases, with a space before and after each. */
  names: string;
  /** All words, the text included. */
  all: string;
}

/** Words that say nothing about what is wanted. They are used only when there are no others. */
const fillers = new Set(
  'a an and are at by can do does for from get how i in is it me my of on or the to what where which with'.split(
    ' ',
  ),
);

/** Longer questions are cut here, so that nobody can keep the worker busy. */
const most = { letters: 100, words: 12 };

export function makeSearch(entries: readonly SearchEntry[]): Search {
  const prepared = entries.map((entry): Prepared => {
    const name = simplify(entry.name);
    const aliases = entry.aliases.map(simplify);
    const names = ` ${[name, ...aliases].join(' ')} `;
    return { entry, name, aliases, names, all: `${names}${simplify(entry.text)} ` };
  });
  const kinds = new Map<string | undefined, Index>([[undefined, toIndex(prepared)]]);
  for (const kind of new Set(entries.map((entry) => entry.kind)))
    kinds.set(kind, toIndex(prepared.filter(({ entry }) => entry.kind === kind)));

  return (words, { kind, most: count = Infinity } = {}) => {
    const { items, vocabulary } = kinds.get(kind) ?? toIndex([]);
    const phrase = simplify(firstCharacters(words, most.letters));
    if (!phrase) return { entries: [] };
    const written = phrase.split(' ').slice(0, most.words);
    const telling = written.filter((word) => !fillers.has(word));
    const read = new Map(written.map((word) => [word, correct(word, vocabulary)]));
    const wanted = (telling.length ? telling : written).map((word) => read.get(word) ?? word);
    const whole = written.map((word) => read.get(word) ?? word).join(' ');

    const found = items.flatMap((item, place) => {
      const rank = rankOf(item, whole, wanted);
      return rank === undefined ? [] : [{ item, place, rank }];
    });
    found.sort(
      (a, b) => a.rank - b.rank || a.item.name.length - b.item.name.length || a.place - b.place,
    );
    return {
      entries: found.slice(0, count).map(({ item }) => item.entry),
      ...(whole === written.join(' ') ? {} : { readAs: whole }),
    };
  };
}

/** Entries that are searched together, and every word that they have. */
interface Index {
  items: readonly Prepared[];
  vocabulary: ReadonlySet<string>;
}
const toIndex = (items: readonly Prepared[]): Index => ({
  items,
  vocabulary: new Set(items.flatMap(({ all }) => all.split(' '))),
});

/** The same name, the start of a name, an alias, words of the name, words of the text: 0 is best. */
function rankOf(
  { name, aliases, names, all }: Prepared,
  whole: string,
  wanted: readonly string[],
): number | undefined {
  const tight = whole.replaceAll(' ', '');
  const isSame = (text: string) => text === whole || text.replaceAll(' ', '') === tight;
  const starts = (text: string) =>
    text.startsWith(whole) || text.replaceAll(' ', '').startsWith(tight);
  if (isSame(name)) return 0;
  if (starts(name)) return 1;
  if (aliases.some(isSame)) return 2;
  if (aliases.some(starts)) return 3;

  // A word counts when it starts with what was typed, and a little more when it is the same.
  const share = (text: string, end = '') =>
    wanted.filter((word) => text.includes(` ${word}${end}`)).length / wanted.length;
  const exact = (text: string) => share(text, ' ') / 2;
  if (share(names) === 1) return 5 - exact(names);
  const inText = share(all);
  if (inText === 1) return 7 - exact(all) - share(names) / 2;
  // A long question seldom has every word on a page.
  return wanted.length > 2 && inText >= 0.6 ? 10 - inText - share(names) : undefined;
}

/** Lower-case words without accents and signs. A plural becomes the singular. */
function simplify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\p{Mark}'’]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map(singular)
    .join(' ');
}

function singular(word: string): string {
  if (word.length < 4 || /[^s]ss$|us$|is$/.test(word)) return word;
  return word.replace(/ies$/, 'y').replace(/s$/, '');
}

// ---------- Spelling ----------

/** The number of mistakes allowed in a word, by its length. */
const allowed = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** The word itself when some entry has it, and otherwise the closest word that one has. */
function correct(word: string, vocabulary: ReadonlySet<string>): string {
  if (vocabulary.has(word)) return word;
  let best = allowed(word);
  let closest = word;
  let distance = Infinity;
  for (const candidate of vocabulary) {
    // The reader may still be typing.
    if (candidate.startsWith(word)) return word;
    if (!best || Math.abs(candidate.length - word.length) > best) continue;
    // People seldom miss the first letter, and "rice" is not "price".
    if (candidate[0] !== word[0] || !/^\p{L}+$/u.test(word)) continue;
    const found = distanceWithin(word, candidate, best);
    if (found > best || found >= distance) continue;
    [best, distance, closest] = [found, found, candidate];
  }
  return closest;
}

/**
 * How many letters have to be added, left out, replaced or swapped with their neighbour. Stops
 * early, with a number above the limit, when there are more than the limit.
 */
function distanceWithin(a: string, b: string, limit: number): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const at = (cells: number[], index: number) => cells[index] ?? Infinity;
      let cost = Math.min(
        at(last, j) + 1,
        at(row, j - 1) + 1,
        at(last, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, at(beforeLast, j - 2) + 1);
      row.push(cost);
    }
    if (Math.min(...row) > limit) return limit + 1;
    [beforeLast, last] = [last, row];
  }
  return last[b.length] ?? Infinity;
}
